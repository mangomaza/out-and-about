import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type { Place } from '../src/place.ts'
import {
  type Claim,
  type FileInfo,
  PHOTO_WIDTH,
  type StoredPhoto,
  checkPhoto,
  imageOf,
  toPhotoLines,
} from './photos.ts'

type Fetcher = (url: string, init: RequestInit) => Promise<Response>
type Sleeper = (ms: number) => Promise<unknown>

// The same as the Overpass one. Wikimedia's policy wants the app's name and a way to reach it.
const HEADERS = {
  'User-Agent': 'out-and-about (https://github.com/mangomaza/out-and-about)',
}
// The most ids or titles either API takes in one call without a bot account
const BATCH = 50
const TIMEOUT_MS = 30_000
// Wikimedia's robot policy asks for one or two downloads at a time. Flat out, a GitHub runner got
// about 15 a second and a 429 after roughly 110, and a second apart stays well under the 200 a
// minute its API docs give a bot that names itself.
const PAUSE_MS = 1_000
// Waits for a 429 in one run, before the downloads stop until the next one
const RETRIES = 3
// What Wikimedia's docs say to wait when a 429 has no Retry-After
const DEFAULT_WAIT_MS = 5_000
// A 429 that asks for longer than this stops the downloads, so the step fits its timeout
const MAX_WAIT_MS = 60_000

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php'
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php'

async function askApi(
  url: string,
  init: RequestInit,
  fetcher: Fetcher,
): Promise<unknown> {
  const response = await fetcher(url, {
    ...init,
    headers: { ...HEADERS, ...init.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new Error(`${new URL(url).host} answered ${response.status}`)
  }
  return response.json()
}

function batches<T>(items: T[]): T[][] {
  const result: T[][] = []
  for (let start = 0; start < items.length; start += BATCH) {
    result.push(items.slice(start, start + BATCH))
  }
  return result
}

interface EntitiesAnswer {
  entities?: Record<string, { claims?: { P18?: Claim[] } }>
  error?: { code: string; id?: string; info: string }
}

// One deleted item fails the whole call, so that id comes out and the rest get asked again
async function imagesFor(
  ids: string[],
  fetcher: Fetcher,
): Promise<Map<string, string>> {
  const params = new URLSearchParams({
    action: 'wbgetentities',
    ids: ids.join('|'),
    props: 'claims',
    format: 'json',
    formatversion: '2',
  })
  const body = (await askApi(
    `${WIKIDATA_API}?${params}`,
    {},
    fetcher,
  )) as EntitiesAnswer
  if (body.error?.code === 'no-such-entity' && body.error.id) {
    const rest = ids.filter((id) => id !== body.error?.id)
    return rest.length > 0 ? imagesFor(rest, fetcher) : new Map()
  }
  if (body.error || !body.entities) {
    throw new Error(`Wikidata said ${body.error?.info ?? 'nothing'}`)
  }
  const images = new Map<string, string>()
  for (const [id, entity] of Object.entries(body.entities)) {
    const image = imageOf(entity.claims?.P18)
    if (image) images.set(id, image)
  }
  return images
}

interface QueryAnswer {
  continue?: unknown
  query?: {
    normalized?: { from: string; to: string }[]
    pages: { title: string; imageinfo?: Omit<FileInfo, 'title'>[] }[]
  }
}

async function filesFor(
  titles: string[],
  fetcher: Fetcher,
): Promise<Map<string, FileInfo>> {
  // POST, since 50 long file names can be too much for a URL
  const body = (await askApi(
    COMMONS_API,
    {
      method: 'POST',
      body: new URLSearchParams({
        action: 'query',
        titles: titles.map((title) => `File:${title}`).join('|'),
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|size|sha1|mime',
        iiurlwidth: String(PHOTO_WIDTH),
        iiextmetadatafilter: 'Artist|License|LicenseShortName|LicenseUrl',
        format: 'json',
        formatversion: '2',
      }),
    },
    fetcher,
  )) as QueryAnswer
  // Files past the cut would come back without their info and look like they had none
  if (body.continue) throw new Error('Commons cut its answer short')
  if (!body.query) throw new Error('Commons sent no files')

  const renamed = new Map(
    (body.query.normalized ?? []).map(({ from, to }) => [to, from]),
  )
  const files = new Map<string, FileInfo>()
  for (const page of body.query.pages) {
    const info = page.imageinfo?.[0]
    const asked = (renamed.get(page.title) ?? page.title).replace(/^File:/, '')
    if (info) files.set(asked, { ...info, title: page.title })
  }
  return files
}

interface Found {
  photos: Map<string, { photo: StoredPhoto; url: string }>
  withImage: number
  dropped: Map<string, number>
}

async function findPhotos(ids: string[], fetcher: Fetcher): Promise<Found> {
  const images = new Map<string, string>()
  for (const batch of batches(ids)) {
    for (const [id, image] of await imagesFor(batch, fetcher)) {
      images.set(id, image)
    }
  }
  const files = new Map<string, FileInfo>()
  for (const batch of batches([...new Set(images.values())])) {
    for (const [title, info] of await filesFor(batch, fetcher)) {
      files.set(title, info)
    }
  }

  const photos: Found['photos'] = new Map()
  const dropped = new Map<string, number>()
  for (const [id, image] of images) {
    const info = files.get(image)
    const checked = info ? checkPhoto(info) : { dropped: 'not on Commons' }
    if ('dropped' in checked) {
      dropped.set(checked.dropped, (dropped.get(checked.dropped) ?? 0) + 1)
    } else {
      photos.set(id, checked)
    }
  }
  return { photos, withImage: images.size, dropped }
}

// Retry-After is in seconds or an HTTP date
function waitOf(response: Response): number {
  const value = response.headers.get('retry-after') ?? ''
  if (/^\d+$/.test(value)) return Number(value) * 1000
  const at = Date.parse(value)
  return Number.isNaN(at) ? DEFAULT_WAIT_MS : Math.max(0, at - Date.now())
}

interface Wanted {
  url: string
  title: string
}

interface Downloads {
  saved: Set<string>
  missed: string[]
  // Why the downloads stopped early, if they did
  stopped?: string
}

// One at a time with a pause between. A 429 gets the wait its Retry-After asks for, a few times a
// run, and then the downloads stop until next week. A fetch that throws stops them too. Either
// way, each photo is saved as soon as it's down, so what worked is kept and the set builds up
// over a few runs. Any other bad answer is about one file, which waits for next week.
async function downloadAll(
  wanted: Map<string, Wanted>,
  folder: string,
  fetcher: Fetcher,
  sleep: Sleeper,
): Promise<Downloads> {
  const saved = new Set<string>()
  const missed: string[] = []
  let retriesLeft = RETRIES
  for (const [file, { url, title }] of wanted) {
    let bytes: Uint8Array | undefined
    try {
      let response: Response
      for (;;) {
        await sleep(PAUSE_MS)
        response = await fetcher(url, {
          headers: HEADERS,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (response.status !== 429) break
        const wait = waitOf(response)
        if (retriesLeft === 0 || wait > MAX_WAIT_MS) {
          return { saved, missed, stopped: `${title} answered 429` }
        }
        retriesLeft -= 1
        console.log(`Wikimedia asked for a ${wait / 1000} s wait`)
        await sleep(wait)
      }
      if (
        response.ok &&
        response.headers.get('content-type') === 'image/jpeg'
      ) {
        bytes = new Uint8Array(await response.arrayBuffer())
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      return { saved, missed, stopped: `${title} failed: ${reason}` }
    }
    if (!bytes) {
      missed.push(title)
      continue
    }
    await writeFile(join(folder, file), bytes)
    saved.add(file)
  }
  return { saved, missed }
}

async function filesIn(folder: string): Promise<string[]> {
  try {
    return await readdir(folder)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

const count = (counts: Map<string, number>) =>
  [...counts].map(([reason, times]) => `${times} ${reason}`).join(', ')

// Resolves every place's photo again and writes photos.json and photos/ in `folder`, downloading
// only the files that aren't there yet and deleting the ones nothing uses any more. The API calls
// are all or nothing: when one fails, last week's photos stay just as they were.
export async function updatePhotos(
  places: Place[],
  folder: string,
  fetcher: Fetcher,
  sleep: Sleeper = pause,
): Promise<void> {
  const photosFolder = join(folder, 'photos')
  const have = new Set(await filesIn(photosFolder))
  const ids = [
    ...new Set(
      places.flatMap(({ wikidata }) =>
        wikidata && /^Q\d+$/.test(wikidata) ? [wikidata] : [],
      ),
    ),
  ]

  let found: Found
  try {
    found = await findPhotos(ids, fetcher)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    // A GitHub Actions annotation, so it shows on the run's summary
    console.log(
      `::warning::Wikimedia failed (${reason}), so the photos stay as they were`,
    )
    return
  }

  const wanted = new Map<string, Wanted>()
  for (const { photo, url } of found.photos.values()) {
    if (!have.has(photo.file)) {
      wanted.set(photo.file, { url, title: photo.title })
    }
  }
  await mkdir(photosFolder, { recursive: true })
  const { saved, missed, stopped } = await downloadAll(
    wanted,
    photosFolder,
    fetcher,
    sleep,
  )

  const photos: Record<string, StoredPhoto> = {}
  for (const [id, { photo }] of found.photos) {
    if (have.has(photo.file) || saved.has(photo.file)) photos[id] = photo
  }
  const used = new Set(Object.values(photos).map(({ file }) => file))
  const unused = [...have].filter((file) => !used.has(file))
  for (const file of unused) await rm(join(photosFolder, file))
  await writeFile(
    join(folder, 'photos.json'),
    toPhotoLines(photos, new Date().toISOString()),
  )

  console.log(
    `${ids.length} Wikidata items, ${found.withImage} with an image, ` +
      `${found.photos.size} with a photo (dropped: ${count(found.dropped) || 'none'})`,
  )
  console.log(
    `Downloaded ${saved.size} photos and deleted ${unused.length} nobody uses, ` +
      `so ${Object.keys(photos).length} have one`,
  )
  for (const title of missed) {
    console.log(`Couldn't download ${title}, so it waits for next week`)
  }
  if (stopped) {
    const left = wanted.size - saved.size - missed.length
    console.log(
      `::warning::The downloads stopped early (${stopped}), so ${left} photos wait for the next run`,
    )
  }
}
