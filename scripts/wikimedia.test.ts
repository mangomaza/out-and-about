import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Place } from '../src/place.ts'
import { updatePhotos } from './wikimedia.ts'

const place = (wikidata: string): Place => ({
  id: `way/${wikidata}`,
  kind: 'park',
  name: wikidata,
  lat: -31.96,
  lon: 115.83,
  wikidata,
})

const thumbOf = (title: string) => `https://upload.wikimedia.org/${title}`

// Each file's sha1 is just its name in lower case, so Cottesloe.jpg is saved as cottesloe-960.jpg
function fileInfo(title: string) {
  return {
    mime: 'image/jpeg',
    width: 4000,
    height: 3000,
    sha1: title.replace('.jpg', '').toLowerCase(),
    thumburl: thumbOf(title),
    thumbwidth: 960,
    thumbheight: 720,
    descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}`,
    extmetadata: {
      License: { value: 'cc-by-sa-4.0' },
      LicenseShortName: { value: 'CC BY-SA 4.0' },
      LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
      Artist: { value: '<a href="/wiki/User:Evad37">Evad37</a>' },
    },
  }
}

const tooMany = (retryAfter?: string) =>
  new Response('Slow down', {
    status: 429,
    headers: retryAfter ? { 'Retry-After': retryAfter } : {},
  })

interface Fake {
  // Wikidata id to its image, or null for an item with none. An id that isn't here doesn't exist.
  images: Record<string, string | null>
  // A thumbnail's answers in turn, with the last one repeating, when it isn't just a 200
  thumbs?: Record<string, (number | Response)[]>
}

function fakeWikimedia({ images, thumbs = {} }: Fake) {
  const asked: { url: string; init: RequestInit }[] = []
  // Requests and waits in the order they happened
  const events: string[] = []
  const sleep = async (ms: number) => {
    events.push(`wait ${ms}`)
  }
  const fetcher = async (url: string, init: RequestInit) => {
    asked.push({ url, init })
    events.push(url)
    if (url.startsWith('https://www.wikidata.org/')) {
      const ids = new URL(url).searchParams.get('ids')?.split('|') ?? []
      const gone = ids.find((id) => !(id in images))
      if (gone) {
        return Response.json({
          error: { code: 'no-such-entity', id: gone, info: 'Not found' },
        })
      }
      const entities = Object.fromEntries(
        ids.map((id) => {
          const image = images[id]
          const P18 = image
            ? [{ rank: 'normal', mainsnak: { datavalue: { value: image } } }]
            : []
          return [id, { claims: { P18 } }]
        }),
      )
      return Response.json({ entities })
    }
    if (url.startsWith('https://commons.wikimedia.org/')) {
      const titles =
        new URLSearchParams(String(init.body)).get('titles')?.split('|') ?? []
      const pages = titles.map((title) => ({
        title,
        imageinfo: [fileInfo(title.replace('File:', ''))],
      }))
      return Response.json({ query: { pages } })
    }
    const title = url.replace(thumbOf(''), '')
    const answers = thumbs[title] ?? [200]
    const answer = answers.length > 1 ? answers.shift() : answers[0]
    if (answer instanceof Response) return answer
    return answer === 200
      ? new Response(`photo of ${title}`, {
          headers: { 'Content-Type': 'image/jpeg' },
        })
      : new Response('Not here', { status: answer })
  }
  return { asked, events, fetcher, sleep }
}

async function dataFolder(files: Record<string, string> = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'out-and-about-photos-'))
  await mkdir(join(folder, 'photos'))
  for (const [path, text] of Object.entries(files)) {
    await writeFile(join(folder, path), text)
  }
  return folder
}

const read = (folder: string, path: string) =>
  readFile(join(folder, path), 'utf8')

const photosIn = async (folder: string) =>
  (await readdir(join(folder, 'photos'))).sort()

const manifestIn = async (folder: string) =>
  JSON.parse(await read(folder, 'photos.json')).photos

const LAST_WEEK = {
  'photos.json': '{"generated":"last week","photos":{}}',
  'photos/cottesloe-960.jpg': 'old photo',
}

describe('updatePhotos', () => {
  let log: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  })

  it('downloads new photos, keeps the ones it has and deletes the ones nothing uses', async () => {
    const folder = await dataFolder({
      ...LAST_WEEK,
      'photos/bold-960.jpg': 'not used any more',
    })
    const { asked, fetcher, sleep } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg', Q2: 'Kings.jpg', Q3: null },
    })

    await updatePhotos(
      [place('Q1'), place('Q2'), place('Q3')],
      folder,
      fetcher,
      sleep,
    )

    expect(Object.keys(await manifestIn(folder))).toEqual(['Q1', 'Q2'])
    expect((await manifestIn(folder)).Q2).toMatchObject({
      file: 'kings-960.jpg',
      author: 'Evad37',
    })
    expect(await photosIn(folder)).toEqual([
      'cottesloe-960.jpg',
      'kings-960.jpg',
    ])
    expect(await read(folder, 'photos/cottesloe-960.jpg')).toBe('old photo')
    expect(asked.map(({ url }) => url)).not.toContain(thumbOf('Cottesloe.jpg'))
  })

  it("names the app on every request, as Wikimedia's policy asks", async () => {
    const { asked, fetcher, sleep } = fakeWikimedia({
      images: { Q2: 'Kings.jpg' },
    })
    await updatePhotos([place('Q2')], await dataFolder(), fetcher, sleep)
    for (const { init } of asked) {
      expect(init.headers).toMatchObject({
        'User-Agent': expect.stringContaining('github.com/mangomaza'),
      })
    }
  })

  it("leaves out a photo that won't download and keeps the rest", async () => {
    const folder = await dataFolder()
    const { fetcher, sleep } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg', Q2: 'Kings.jpg' },
      thumbs: { 'Kings.jpg': [404] },
    })

    await updatePhotos([place('Q1'), place('Q2')], folder, fetcher, sleep)

    expect(Object.keys(await manifestIn(folder))).toEqual(['Q1'])
    expect(await photosIn(folder)).toEqual(['cottesloe-960.jpg'])
  })

  it('carries on without a Wikidata item that has been deleted', async () => {
    const folder = await dataFolder()
    const { fetcher, sleep } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg' },
    })

    await updatePhotos([place('Q404'), place('Q1')], folder, fetcher, sleep)

    expect(Object.keys(await manifestIn(folder))).toEqual(['Q1'])
  })

  it("keeps last week's photos when Wikimedia is down", async () => {
    const folder = await dataFolder(LAST_WEEK)
    const down = () => Promise.reject(new TypeError('fetch failed'))

    await updatePhotos([place('Q1'), place('Q2')], folder, down)

    expect(await read(folder, 'photos.json')).toBe(LAST_WEEK['photos.json'])
    expect(await photosIn(folder)).toEqual(['cottesloe-960.jpg'])
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^::warning::Wikimedia failed \(fetch failed\)/),
    )
  })

  it('waits a second before each download, so they go one at a time', async () => {
    const { events, fetcher, sleep } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg', Q2: 'Kings.jpg' },
    })

    await updatePhotos(
      [place('Q1'), place('Q2')],
      await dataFolder(),
      fetcher,
      sleep,
    )

    const downloads = events.filter((event) => event.startsWith(thumbOf('')))
    expect(downloads).toHaveLength(2)
    for (const download of downloads) {
      expect(events[events.indexOf(download) - 1]).toBe('wait 1000')
    }
  })

  it('waits as long as a 429 asks and then tries again', async () => {
    const folder = await dataFolder()
    const { events, fetcher, sleep } = fakeWikimedia({
      images: { Q2: 'Kings.jpg' },
      thumbs: { 'Kings.jpg': [tooMany('7'), 200] },
    })

    await updatePhotos([place('Q2')], folder, fetcher, sleep)

    expect(events).toContain('wait 7000')
    expect(Object.keys(await manifestIn(folder))).toEqual(['Q2'])
    expect(log).not.toHaveBeenCalledWith(expect.stringMatching(/^::warning::/))
  })

  it("keeps what it downloaded when Wikimedia won't stop saying 429, and leaves the rest for the next run", async () => {
    const folder = await dataFolder(LAST_WEEK)
    const { asked, events, fetcher, sleep } = fakeWikimedia({
      images: {
        Q1: 'Cottesloe.jpg',
        Q2: 'Swan.jpg',
        Q3: 'Kings.jpg',
        Q4: 'Bold.jpg',
      },
      thumbs: { 'Kings.jpg': [tooMany()] },
    })

    await updatePhotos(
      [place('Q1'), place('Q2'), place('Q3'), place('Q4')],
      folder,
      fetcher,
      sleep,
    )

    expect(Object.keys(await manifestIn(folder))).toEqual(['Q1', 'Q2'])
    expect(await photosIn(folder)).toEqual([
      'cottesloe-960.jpg',
      'swan-960.jpg',
    ])
    // Five seconds when a 429 doesn't say, three times, and then it gives up
    expect(events.filter((event) => event === 'wait 5000')).toHaveLength(3)
    expect(asked.map(({ url }) => url)).not.toContain(thumbOf('Bold.jpg'))
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(
        /^::warning::The downloads stopped early \(Kings.jpg answered 429\), so 2 photos wait/,
      ),
    )
  })

  it('stops straight away when a 429 asks for a longer wait than the step has', async () => {
    const folder = await dataFolder()
    const { events, fetcher, sleep } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg', Q2: 'Kings.jpg' },
      thumbs: { 'Cottesloe.jpg': [tooMany('3600')] },
    })

    await updatePhotos([place('Q1'), place('Q2')], folder, fetcher, sleep)

    expect(events).not.toContain('wait 3600000')
    expect(await manifestIn(folder)).toEqual({})
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^::warning::/))
  })
})
