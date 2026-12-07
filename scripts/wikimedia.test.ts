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
  // Wikidata id to the item's Commons category
  categories?: Record<string, string>
  // A Commons category, or a name the search asks for, to the files it finds, all taken at the pin
  files?: Record<string, string[]>
  // A category's or a search's answers in turn, with the last one repeating, when it isn't a 200
  searches?: Record<string, (number | Response)[]>
  // How long each category or search answer takes
  takes?: number
}

// The fake clock starts here, and moves on with every wait and every answer that takes a while
const START = Date.parse('2026-12-14T02:00:00Z')
const TODAY = '2026-12-14'
const daysAgo = (days: number) =>
  new Date(START - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

const nextOf = <T>(answers: T[]) =>
  answers.length > 1 ? answers.shift() : answers[0]

// The pages of a category or search answer, with the details checkPhoto needs and a location
const filePages = (titles: string[]) =>
  titles.map((title) => ({
    title: `File:${title}`,
    imageinfo: [fileInfo(title)],
    coordinates: [{ lat: -31.96, lon: 115.83 }],
  }))

function fakeWikimedia({
  images,
  thumbs = {},
  categories = {},
  files = {},
  searches = {},
  takes = 0,
}: Fake) {
  const asked: { url: string; init: RequestInit }[] = []
  // Requests and waits in the order they happened
  const events: string[] = []
  let time = START
  const now = () => time
  const sleep = async (ms: number) => {
    events.push(`wait ${ms}`)
    time += ms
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
          const claim = (value: string) => [
            { rank: 'normal', mainsnak: { datavalue: { value } } },
          ]
          const P18 = image ? claim(image) : []
          const P373 = categories[id] ? claim(categories[id]) : []
          return [id, { claims: { P18, P373 } }]
        }),
      )
      return Response.json({ entities })
    }
    if (url.startsWith('https://commons.wikimedia.org/') && !init.method) {
      time += takes
      const params = new URL(url).searchParams
      const asking =
        params.get('gcmtitle')?.replace('Category:', '') ??
        params.get('gsrsearch')?.split(' nearcoord:')[0] ??
        ''
      const answer = nextOf(searches[asking] ?? [200])
      if (answer instanceof Response) return answer
      if (answer !== 200) return new Response('Oops', { status: answer })
      const pages = filePages(files[asking] ?? [])
      return Response.json(pages.length > 0 ? { query: { pages } } : {})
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
    const answer = nextOf(thumbs[title] ?? [200])
    if (answer instanceof Response) return answer
    return answer === 200
      ? new Response(`photo of ${title}`, {
          headers: { 'Content-Type': 'image/jpeg' },
        })
      : new Response('Not here', { status: answer })
  }
  return { asked, events, fetcher, sleep, now }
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
      { sleep },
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
    await updatePhotos([place('Q2')], await dataFolder(), fetcher, { sleep })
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

    await updatePhotos([place('Q1'), place('Q2')], folder, fetcher, { sleep })

    expect(Object.keys(await manifestIn(folder))).toEqual(['Q1'])
    expect(await photosIn(folder)).toEqual(['cottesloe-960.jpg'])
  })

  it('carries on without a Wikidata item that has been deleted', async () => {
    const folder = await dataFolder()
    const { fetcher, sleep } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg' },
    })

    await updatePhotos([place('Q404'), place('Q1')], folder, fetcher, { sleep })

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
      { sleep },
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

    await updatePhotos([place('Q2')], folder, fetcher, { sleep })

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
      { sleep },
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

    await updatePhotos([place('Q1'), place('Q2')], folder, fetcher, { sleep })

    expect(events).not.toContain('wait 3600000')
    expect(await manifestIn(folder)).toEqual({})
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^::warning::/))
  })
})

const beach = (id: string, name: string): Place => ({
  id,
  kind: 'beach',
  name,
  lat: -31.96,
  lon: 115.83,
})

const lookupsIn = async (folder: string) =>
  JSON.parse(await read(folder, 'photo-lookups.json')).lookups

const lastLookups = (lookups: object) => ({
  'photo-lookups.json': JSON.stringify({ generated: 'last week', lookups }),
})

// What each category or search call asked for, in order
const searchesIn = (asked: { url: string }[]) =>
  asked.flatMap(({ url }) => {
    const params = new URL(url).searchParams
    return (
      params.get('gcmtitle') ??
      params.get('gsrsearch')?.split(' nearcoord:')[0] ??
      []
    )
  })

const found = (title: string) => ({
  title,
  file: `${title.replace('.jpg', '').toLowerCase()}-960.jpg`,
  width: 960,
  height: 720,
  author: 'Evad37',
  licence: 'CC BY-SA 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  source: `https://commons.wikimedia.org/wiki/File:${title}`,
})

describe('the photo search', () => {
  let log: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  })

  it('looks in the Commons category of a place with no Wikidata photo, and keeps what it finds with the day it looked', async () => {
    const folder = await dataFolder()
    const { asked, fetcher, sleep, now } = fakeWikimedia({
      images: { Q5: null },
      categories: { Q5: 'Hyde Park, Perth' },
      files: { 'Hyde Park, Perth': ['IMG 2041.jpg'] },
    })

    await updatePhotos([place('Q5')], folder, fetcher, { sleep, now })

    expect(await lookupsIn(folder)).toEqual({
      'way/Q5': { checked: TODAY, photo: found('IMG 2041.jpg') },
    })
    expect(await photosIn(folder)).toEqual(['img 2041-960.jpg'])
    expect(await manifestIn(folder)).toEqual({})
    expect(searchesIn(asked)).toEqual(['Category:Hyde Park, Perth'])
    for (const { init } of asked) {
      expect(init.headers).toMatchObject({
        'User-Agent': expect.stringContaining('github.com/mangomaza'),
      })
    }
  })

  it('searches by name near a place with no category, and remembers the places where it found nothing', async () => {
    const folder = await dataFolder()
    const { asked, fetcher, sleep, now } = fakeWikimedia({
      images: {},
      files: {
        'Coogee Beach': ['Coogee Beach jetty.jpg', 'Woodman Point.jpg'],
        'Ngurra Beach': ['Coogee Beach jetty.jpg'],
      },
    })

    await updatePhotos(
      [beach('node/1', 'Coogee Beach'), beach('node/2', 'Ngurra Beach')],
      folder,
      fetcher,
      { sleep, now },
    )

    expect(await lookupsIn(folder)).toEqual({
      'node/1': { checked: TODAY, photo: found('Coogee Beach jetty.jpg') },
      'node/2': { checked: TODAY },
    })
    expect(searchesIn(asked)).toEqual(['Coogee Beach', 'Ngurra Beach'])
    expect(await photosIn(folder)).toEqual(['coogee beach jetty-960.jpg'])
  })

  it('only looks up the places that are new or due another look, new ones first', async () => {
    const folder = await dataFolder({
      ...lastLookups({
        'node/1': { checked: daysAgo(1) },
        'node/2': { checked: daysAgo(100) },
        'node/3': { checked: daysAgo(100), photo: found('Gamma Beach.jpg') },
      }),
      'photos/gamma beach-960.jpg': 'found last time',
    })
    const { asked, fetcher, sleep, now } = fakeWikimedia({ images: {} })

    await updatePhotos(
      [
        beach('node/1', 'Alpha Beach'),
        beach('node/2', 'Bravo Beach'),
        beach('node/3', 'Gamma Beach'),
        beach('node/4', 'Delta Beach'),
      ],
      folder,
      fetcher,
      { sleep, now },
    )

    expect(searchesIn(asked)).toEqual(['Delta Beach', 'Bravo Beach'])
    expect(await lookupsIn(folder)).toEqual({
      'node/1': { checked: daysAgo(1) },
      'node/2': { checked: TODAY },
      'node/3': { checked: daysAgo(100), photo: found('Gamma Beach.jpg') },
      'node/4': { checked: TODAY },
    })
    expect(await photosIn(folder)).toEqual(['gamma beach-960.jpg'])
  })

  it('leaves alone a place with a Wikidata photo, unless that photo is on the skip list', async () => {
    const { asked, fetcher, sleep, now } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg', Q2: 'Kings sign.jpg' },
    })

    await updatePhotos(
      [place('Q1'), place('Q2')],
      await dataFolder(),
      fetcher,
      {
        sleep,
        now,
        skipped: new Set(['Kings sign.jpg']),
      },
    )

    expect(searchesIn(asked)).toEqual(['Q2'])
  })

  it('looks again when the photo it found goes on the skip list, and takes the next one', async () => {
    const folder = await dataFolder({
      ...lastLookups({
        'node/1': {
          checked: daysAgo(1),
          photo: found('Coogee Beach sign.jpg'),
        },
      }),
      'photos/coogee beach sign-960.jpg': 'a sign',
    })
    const { fetcher, sleep, now } = fakeWikimedia({
      images: {},
      files: {
        'Coogee Beach': ['Coogee Beach sign.jpg', 'Coogee Beach jetty.jpg'],
      },
    })

    await updatePhotos([beach('node/1', 'Coogee Beach')], folder, fetcher, {
      sleep,
      now,
      skipped: new Set(['Coogee Beach sign.jpg']),
    })

    expect(await lookupsIn(folder)).toEqual({
      'node/1': { checked: TODAY, photo: found('Coogee Beach jetty.jpg') },
    })
    expect(await photosIn(folder)).toEqual(['coogee beach jetty-960.jpg'])
  })

  it('stops starting lookups when its time is up, and keeps what it found', async () => {
    const folder = await dataFolder()
    const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo']
    const { asked, fetcher, sleep, now } = fakeWikimedia({
      images: {},
      takes: 6 * 60_000,
    })

    await updatePhotos(
      names.map((name, index) => beach(`node/${index}`, `${name} Beach`)),
      folder,
      fetcher,
      { sleep, now },
    )

    // 15 minutes in, the third had started and the fourth hadn't
    expect(searchesIn(asked)).toHaveLength(3)
    expect(Object.keys(await lookupsIn(folder))).toEqual([
      'node/0',
      'node/1',
      'node/2',
    ])
    expect(log).toHaveBeenCalledWith(
      'Out of time, so 2 places wait for the next run',
    )
    expect(log).not.toHaveBeenCalledWith(expect.stringMatching(/^::warning::/))
  })

  it('waits five seconds after an answer that took over a second, and a second otherwise', async () => {
    const waitsBeforeSearches = async (takes: number) => {
      const { events, fetcher, sleep, now } = fakeWikimedia({
        images: {},
        takes,
      })
      await updatePhotos(
        [beach('node/1', 'Alpha Beach'), beach('node/2', 'Bravo Beach')],
        await dataFolder(),
        fetcher,
        { sleep, now },
      )
      return events.flatMap((event, index) =>
        event.includes('gsrsearch') ? [events[index - 1]] : [],
      )
    }

    expect(await waitsBeforeSearches(1_500)).toEqual(['wait 1000', 'wait 5000'])
    expect(await waitsBeforeSearches(500)).toEqual(['wait 1000', 'wait 1000'])
  })

  it('waits as long as a 429 asks, and after three stops for the run and keeps what it found', async () => {
    const folder = await dataFolder()
    const { events, fetcher, sleep, now } = fakeWikimedia({
      images: {},
      files: { 'Alpha Beach': ['Alpha Beach.jpg'] },
      searches: { 'Bravo Beach': [tooMany('7')] },
    })

    await updatePhotos(
      [
        beach('node/1', 'Alpha Beach'),
        beach('node/2', 'Bravo Beach'),
        beach('node/3', 'Charlie Beach'),
      ],
      folder,
      fetcher,
      { sleep, now },
    )

    expect(events.filter((event) => event === 'wait 7000')).toHaveLength(3)
    // Bravo Beach goes first next time, since the 429 wasn't about it
    expect(await lookupsIn(folder)).toEqual({
      'node/1': { checked: TODAY, photo: found('Alpha Beach.jpg') },
    })
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(
        /^::warning::The photo search stopped early \(Bravo Beach: commons.wikimedia.org answered 429\), so 2 places wait/,
      ),
    )
  })

  it('puts a place whose lookup fails at the back of the queue, and stops for the run', async () => {
    const folder = await dataFolder()
    const { asked, fetcher, sleep, now } = fakeWikimedia({
      images: {},
      searches: { 'Alpha Beach': [500] },
    })

    await updatePhotos(
      [beach('node/1', 'Alpha Beach'), beach('node/2', 'Bravo Beach')],
      folder,
      fetcher,
      { sleep, now },
    )

    expect(searchesIn(asked)).toEqual(['Alpha Beach'])
    expect(await lookupsIn(folder)).toEqual({
      'node/1': { checked: TODAY, failed: true },
    })
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(
        /^::warning::The photo search stopped early \(Alpha Beach: Commons answered 500\)/,
      ),
    )
  })

  it('tries a place whose last lookup failed again on the next run, after the new ones', async () => {
    const folder = await dataFolder(
      lastLookups({ 'node/1': { checked: daysAgo(1), failed: true } }),
    )
    const { asked, fetcher, sleep, now } = fakeWikimedia({ images: {} })

    await updatePhotos(
      [beach('node/1', 'Alpha Beach'), beach('node/2', 'Bravo Beach')],
      folder,
      fetcher,
      { sleep, now },
    )

    expect(searchesIn(asked)).toEqual(['Bravo Beach', 'Alpha Beach'])
    expect(await lookupsIn(folder)).toEqual({
      'node/1': { checked: TODAY },
      'node/2': { checked: TODAY },
    })
  })

  it("doesn't search cafés or ice cream shops", async () => {
    const folder = await dataFolder()
    const { asked, fetcher, sleep, now } = fakeWikimedia({ images: {} })

    await updatePhotos(
      [
        beach('node/1', 'Alpha Beach'),
        { ...beach('node/2', 'Corner Café'), kind: 'cafe' },
        { ...beach('node/3', 'Gelato Bar'), kind: 'dessert' },
      ],
      folder,
      fetcher,
      { sleep, now },
    )

    expect(searchesIn(asked)).toEqual(['Alpha Beach'])
  })

  it("forgets a place that's gone and deletes its photo", async () => {
    const folder = await dataFolder({
      ...lastLookups({
        'node/9': { checked: daysAgo(1), photo: found('Gone Beach.jpg') },
      }),
      'photos/gone beach-960.jpg': 'nobody uses this',
    })
    const { fetcher, sleep, now } = fakeWikimedia({ images: {} })

    await updatePhotos([beach('node/1', 'Alpha Beach')], folder, fetcher, {
      sleep,
      now,
    })

    expect(await lookupsIn(folder)).toEqual({ 'node/1': { checked: TODAY } })
    expect(await photosIn(folder)).toEqual([])
  })

  it('leaves the search for the next run when the downloads stopped early', async () => {
    const folder = await dataFolder()
    const { asked, fetcher, sleep, now } = fakeWikimedia({
      images: { Q1: 'Kings.jpg' },
      thumbs: { 'Kings.jpg': [tooMany('3600')] },
    })

    await updatePhotos(
      [place('Q1'), beach('node/1', 'Alpha Beach')],
      folder,
      fetcher,
      { sleep, now },
    )

    expect(searchesIn(asked)).toEqual([])
    expect(await lookupsIn(folder)).toEqual({})
  })
})
