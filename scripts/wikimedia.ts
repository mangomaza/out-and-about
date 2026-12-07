import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type { Kind, Place, Point } from '../src/place.ts'
import {
  type FoundFile,
  pickFromCategory,
  pickNearby,
  searchFor,
} from './photo-search.ts'
import {
  type Claim,
  type FileInfo,
  type Lookup,
  type LookupsFile,
  PHOTO_WIDTH,
  type StoredPhoto,
  type UsablePhoto,
  checkPhoto,
  imageOf,
  toLookupLines,
  toPhotoLines,
} from './photos.ts'
import { placesThatShip } from './places.ts'
import { SKIPPED_PHOTOS } from './skipped-photos.ts'

type Fetcher = (url: string, init: RequestInit) => Promise<Response>
type Sleeper = (ms: number) => Promise<unknown>
type Clock = () => number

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
// Wikimedia's robot policy asks for a 5 second wait after an API call that took over a second
const SLOW_MS = 1_000
const AFTER_SLOW_MS = 5_000
// The photo search stops starting new lookups this long after the step starts, which leaves 5 of
// the step's 20 minutes for the last one and its download, a 429 wait and writing the files. What
// it found is kept, so the lookups fill up over a few runs (ADR-029).
const SEARCH_BUDGET_MS = 15 * 60_000
// Commons keeps getting new photos, so a place with none gets looked at again after about three
// months. A photo that's been found gets looked up again once a year, for a file that's been
// deleted or a credit that's changed, and stays if it's still the pick.
const RECHECK_NONE_DAYS = 90
const RECHECK_FOUND_DAYS = 365
const DAY_MS = 24 * 60 * 60 * 1000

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

interface Entity {
  claims?: { P18?: Claim[]; P373?: Claim[] }
  sitelinks?: { commonswiki?: { title: string } }
}

interface EntitiesAnswer {
  entities?: Record<string, Entity>
  error?: { code: string; id?: string; info: string }
}

interface Item {
  image?: string
  category?: string
}

// The item's Commons category (P373), which is a plain text claim like P18, or else the category
// its Commons sitelink goes to. The photo search looks in it first (ADR-029).
function categoryOf(entity: Entity): string | undefined {
  const sitelink = entity.sitelinks?.commonswiki?.title
  return (
    imageOf(entity.claims?.P373) ??
    (sitelink?.startsWith('Category:')
      ? sitelink.slice('Category:'.length)
      : undefined)
  )
}

// One deleted item fails the whole call, so that id comes out and the rest get asked again
async function itemsFor(
  ids: string[],
  fetcher: Fetcher,
): Promise<Map<string, Item>> {
  const params = new URLSearchParams({
    action: 'wbgetentities',
    ids: ids.join('|'),
    props: 'claims|sitelinks',
    sitefilter: 'commonswiki',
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
    return rest.length > 0 ? itemsFor(rest, fetcher) : new Map()
  }
  if (body.error || !body.entities) {
    throw new Error(`Wikidata said ${body.error?.info ?? 'nothing'}`)
  }
  const items = new Map<string, Item>()
  for (const [id, entity] of Object.entries(body.entities)) {
    items.set(id, {
      image: imageOf(entity.claims?.P18),
      category: categoryOf(entity),
    })
  }
  return items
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
  photos: Map<string, UsablePhoto>
  withImage: number
  dropped: Map<string, number>
  // Wikidata id to the item's Commons category, for the photo search
  categories: Map<string, string>
}

async function findPhotos(ids: string[], fetcher: Fetcher): Promise<Found> {
  const images = new Map<string, string>()
  const categories = new Map<string, string>()
  for (const batch of batches(ids)) {
    for (const [id, { image, category }] of await itemsFor(batch, fetcher)) {
      if (image) images.set(id, image)
      if (category) categories.set(id, category)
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
  return { photos, withImage: images.size, dropped, categories }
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

// The photo search's half (ADR-029). It looks for a photo on Commons for each shipped place that
// has no Wikidata photo, keeps what it found or didn't in photo-lookups.json on the data branch,
// and only looks again when a place is new or due a recheck. Nothing it finds ships until it's
// been checked by eye and put in checked-photos.ts.

// A shipped place with its outline from the raw pull, and its Wikidata item's Commons category
interface SearchPlace extends Place {
  category?: string
}

// Why the search stopped for this run, as opposed to a place it couldn't look up
class Stopped extends Error {}

type Getter = (url: string) => Promise<Response>

// One request at a time, a second after the last answer, or five seconds after one that took over
// a second, as Wikimedia's robot policy asks. A 429 gets the wait its Retry-After asks for a few
// times a run, and then the search stops until the next one. A bot that names itself gets 200
// requests a minute, so this is well under, and the research's 429s at about 9 a minute were the
// 10 a minute Wikimedia gives a client that doesn't say who it is.
function politely(fetcher: Fetcher, sleep: Sleeper, now: Clock): Getter {
  let gap = PAUSE_MS
  let retriesLeft = RETRIES
  return async (url) => {
    for (;;) {
      await sleep(gap)
      const started = now()
      const response = await fetcher(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      gap = now() - started > SLOW_MS ? AFTER_SLOW_MS : PAUSE_MS
      if (response.status !== 429) return response
      const wait = waitOf(response)
      if (retriesLeft === 0 || wait > MAX_WAIT_MS) {
        throw new Stopped(`${new URL(url).host} answered 429`)
      }
      retriesLeft -= 1
      console.log(`Wikimedia asked for a ${wait / 1000} s wait`)
      await sleep(wait)
    }
  }
}

interface FilesAnswer {
  error?: { info: string }
  query?: {
    pages: {
      title: string
      imageinfo?: Omit<FileInfo, 'title'>[]
      coordinates?: { lat: number; lon: number }[]
    }[]
  }
}

// One call: the generator finds the files, and the same answer carries each one's licence, size,
// thumbnail link, description, categories and where it was taken
async function filesFrom(
  get: Getter,
  generator: Record<string, string>,
): Promise<FoundFile[]> {
  const params = new URLSearchParams({
    action: 'query',
    ...generator,
    prop: 'imageinfo|coordinates',
    iiprop: 'url|size|mime|sha1|extmetadata',
    iiurlwidth: String(PHOTO_WIDTH),
    iiextmetadatafilter:
      'Artist|License|LicenseShortName|LicenseUrl|Categories|ImageDescription|ObjectName',
    colimit: 'max',
    format: 'json',
    formatversion: '2',
  })
  const response = await get(`${COMMONS_API}?${params}`)
  if (!response.ok) throw new Error(`Commons answered ${response.status}`)
  const body = (await response.json()) as FilesAnswer
  if (body.error) throw new Error(`Commons said ${body.error.info}`)
  return (body.query?.pages ?? []).flatMap(
    ({ title, imageinfo, coordinates }) => {
      const info = imageinfo?.[0]
      const at = coordinates?.[0]
      const coords: Point | undefined = at && [at.lat, at.lon]
      return info ? [{ ...info, title, coords }] : []
    },
  )
}

// The place's own Commons category first, and then one search for files that name it and were
// taken near it or inside its outline, which is where the by-eye check found the most right photos
async function lookUp(
  place: SearchPlace,
  get: Getter,
  avoid: Set<string>,
  previous: string | undefined,
): Promise<UsablePhoto | undefined> {
  if (place.category) {
    const files = await filesFrom(get, {
      generator: 'categorymembers',
      gcmtitle: `Category:${place.category}`,
      gcmtype: 'file',
      // The most Commons makes thumbnail links for in one answer
      gcmlimit: '50',
    })
    const picked = pickFromCategory(place, files, avoid, previous)
    if (picked) return picked
  }
  const files = await filesFrom(get, {
    generator: 'search',
    gsrsearch: searchFor(place),
    gsrnamespace: '6',
    gsrlimit: '20',
  })
  return pickNearby(place, files, avoid, previous)
}

async function download(
  { photo, url }: UsablePhoto,
  folder: string,
  get: Getter,
): Promise<boolean> {
  const response = await get(url)
  if (!response.ok || response.headers.get('content-type') !== 'image/jpeg') {
    return false
  }
  await writeFile(
    join(folder, photo.file),
    new Uint8Array(await response.arrayBuffer()),
  )
  return true
}

async function readLookups(folder: string): Promise<Record<string, Lookup>> {
  try {
    const text = await readFile(join(folder, 'photo-lookups.json'), 'utf8')
    return (JSON.parse(text) as LookupsFile).lookups
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw error
  }
}

// Cafés, ice cream shops and restaurants don't get searched. Nearly every file near one is the
// street or the building it's in, and the research found a right photo for about 5 of 273 cafés,
// for about 280 lookups, a whole run's worth (ADR-029, ADR-034).
const NOT_SEARCHED: ReadonlySet<Kind> = new Set([
  'cafe',
  'dessert',
  'restaurant',
])

// Shipped places whose Wikidata item has no photo that passes, or one that's on the skip list
function placesToSearch(
  places: Place[],
  found: Found,
  skipped: Set<string>,
): SearchPlace[] {
  return placesThatShip(places).flatMap((place) => {
    if (NOT_SEARCHED.has(place.kind)) return []
    const fromWikidata = place.wikidata
      ? found.photos.get(place.wikidata)?.photo
      : undefined
    if (
      fromWikidata &&
      !skipped.has(fromWikidata.title) &&
      !skipped.has(place.id)
    ) {
      return []
    }
    const category = place.wikidata && found.categories.get(place.wikidata)
    return [category ? { ...place, category } : place]
  })
}

// A new place, one whose photo has gone on the skip list or gone missing, and one whose last look
// is old enough. New places go first, then the ones that have waited longest.
function dueForALook(
  places: SearchPlace[],
  last: Record<string, Lookup>,
  onDisk: Set<string>,
  skipped: Set<string>,
  today: number,
): SearchPlace[] {
  const isDue = (lookup: Lookup | undefined) => {
    if (!lookup || lookup.failed) return true
    const { photo, checked } = lookup
    if (photo && (skipped.has(photo.title) || !onDisk.has(photo.file))) {
      return true
    }
    const days = photo ? RECHECK_FOUND_DAYS : RECHECK_NONE_DAYS
    return today - Date.parse(checked) >= days * DAY_MS
  }
  const lastLook = (place: Place) => last[place.id]?.checked ?? ''
  return places
    .filter((place) => isDue(last[place.id]))
    .sort((a, b) => lastLook(a).localeCompare(lastLook(b)))
}

interface SearchRun {
  get: Getter
  now: Clock
  deadline: number
  folder: string
  // Files in photos/, which grows as the search downloads more
  onDisk: Set<string>
  // Commons files no place should get from the search: the skip list and the Wikidata photos
  avoid: Set<string>
}

interface Searched {
  done: Map<string, Lookup>
  // Why it stopped before it ran out of places or time, if it did
  stopped?: string
}

// Looks the places up in turn until it runs out of them or out of time, downloading each new photo
// as it's found. A 429 that won't let up stops the search, and so does anything else that goes
// wrong, but that place goes to the back of the queue, so one place can never hold the rest up.
async function searchCommons(
  due: SearchPlace[],
  last: Record<string, Lookup>,
  run: SearchRun,
): Promise<Searched> {
  const done = new Map<string, Lookup>()
  const today = new Date(run.now()).toISOString().slice(0, 10)
  for (const place of due) {
    if (run.now() >= run.deadline) return { done }
    try {
      const previous = last[place.id]?.photo?.title
      const picked = await lookUp(place, run.get, run.avoid, previous)
      if (picked && !run.onDisk.has(picked.photo.file)) {
        if (!(await download(picked, run.folder, run.get))) {
          console.log(
            `Couldn't download ${picked.photo.title}, so ${place.name} waits for the next run`,
          )
          continue
        }
        run.onDisk.add(picked.photo.file)
      }
      done.set(place.id, { checked: today, photo: picked?.photo })
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      if (!(error instanceof Stopped)) {
        done.set(place.id, { checked: today, failed: true })
      }
      return { done, stopped: `${place.name}: ${reason}` }
    }
  }
  return { done }
}

interface Options {
  sleep?: Sleeper
  now?: Clock
  // Photos that pass the rules but don't show the place (skipped-photos.ts)
  skipped?: Set<string>
}

// Resolves every place's Wikidata photo again, looks on Commons for the places without one that
// are due a look, and writes photos.json, photo-lookups.json and photos/ in `folder`, downloading
// only the files that aren't there yet and deleting the ones nothing uses any more. The Wikidata
// calls are all or nothing: when one fails, last week's photos stay just as they were.
export async function updatePhotos(
  places: Place[],
  folder: string,
  fetcher: Fetcher,
  { sleep = pause, now = Date.now, skipped = SKIPPED_PHOTOS }: Options = {},
): Promise<void> {
  const deadline = now() + SEARCH_BUDGET_MS
  const photosFolder = join(folder, 'photos')
  const have = new Set(await filesIn(photosFolder))
  const lastLookups = await readLookups(folder)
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

  const onDisk = new Set([...have, ...saved])
  const toSearch = placesToSearch(places, found, skipped)
  const due = dueForALook(toSearch, lastLookups, onDisk, skipped, now())
  const avoid = new Set([
    ...skipped,
    ...[...found.photos.values()].map(({ photo }) => photo.title),
  ])
  // When the downloads stop early, Wikimedia's already said 429 too often or isn't answering
  const searched: Searched = stopped
    ? { done: new Map(), stopped: 'the downloads stopped first' }
    : await searchCommons(due, lastLookups, {
        get: politely(fetcher, sleep, now),
        now,
        deadline,
        folder: photosFolder,
        onDisk,
        avoid,
      })
  const lookups: Record<string, Lookup> = {}
  for (const place of toSearch) {
    const lookup = searched.done.get(place.id) ?? lastLookups[place.id]
    if (lookup && (!lookup.photo || onDisk.has(lookup.photo.file))) {
      lookups[place.id] = lookup
    }
  }

  const used = new Set([
    ...Object.values(photos).map(({ file }) => file),
    ...Object.values(lookups).flatMap(({ photo }) => photo?.file ?? []),
  ])
  const unused = [...onDisk].filter((file) => !used.has(file))
  for (const file of unused) await rm(join(photosFolder, file))
  const generated = new Date(now()).toISOString()
  await writeFile(join(folder, 'photos.json'), toPhotoLines(photos, generated))
  await writeFile(
    join(folder, 'photo-lookups.json'),
    toLookupLines(lookups, generated),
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
  logSearch(toSearch.length, due.length, searched, lookups)
}

function logSearch(
  places: number,
  due: number,
  { done, stopped }: Searched,
  lookups: Record<string, Lookup>,
) {
  const foundNow = [...done.values()].filter(({ photo }) => photo).length
  const withPhoto = Object.values(lookups).filter(({ photo }) => photo).length
  const left = due - done.size
  console.log(
    `Searched Commons for ${done.size} of the ${due} places due a look and found ${foundNow} photos. ` +
      `${withPhoto} of the ${places} places without a Wikidata photo have one from the search, ` +
      `and each ships once it's checked by eye (scripts/checked-photos.ts)`,
  )
  if (stopped) {
    console.log(
      `::warning::The photo search stopped early (${stopped}), so ${left} places wait for the next run`,
    )
  } else if (left > 0) {
    console.log(`Out of time, so ${left} places wait for the next run`)
  }
}
