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

interface Fake {
  // Wikidata id to its image, or null for an item with none. An id that isn't here doesn't exist.
  images: Record<string, string | null>
  // A thumbnail's status when it isn't 200
  thumbs?: Record<string, number>
}

function fakeWikimedia({ images, thumbs = {} }: Fake) {
  const asked: { url: string; init: RequestInit }[] = []
  const fetcher = async (url: string, init: RequestInit) => {
    asked.push({ url, init })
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
    const status = thumbs[title] ?? 200
    return status === 200
      ? new Response(`photo of ${title}`, {
          headers: { 'Content-Type': 'image/jpeg' },
        })
      : new Response('Not here', { status })
  }
  return { asked, fetcher }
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
    const { asked, fetcher } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg', Q2: 'Kings.jpg', Q3: null },
    })

    await updatePhotos([place('Q1'), place('Q2'), place('Q3')], folder, fetcher)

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
    const { asked, fetcher } = fakeWikimedia({ images: { Q2: 'Kings.jpg' } })
    await updatePhotos([place('Q2')], await dataFolder(), fetcher)
    for (const { init } of asked) {
      expect(init.headers).toMatchObject({
        'User-Agent': expect.stringContaining('github.com/mangomaza'),
      })
    }
  })

  it("leaves out a photo that won't download and keeps the rest", async () => {
    const folder = await dataFolder()
    const { fetcher } = fakeWikimedia({
      images: { Q1: 'Cottesloe.jpg', Q2: 'Kings.jpg' },
      thumbs: { 'Kings.jpg': 404 },
    })

    await updatePhotos([place('Q1'), place('Q2')], folder, fetcher)

    expect(Object.keys(await manifestIn(folder))).toEqual(['Q1'])
    expect(await photosIn(folder)).toEqual(['cottesloe-960.jpg'])
  })

  it('carries on without a Wikidata item that has been deleted', async () => {
    const folder = await dataFolder()
    const { fetcher } = fakeWikimedia({ images: { Q1: 'Cottesloe.jpg' } })

    await updatePhotos([place('Q404'), place('Q1')], folder, fetcher)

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

  it("stops and keeps last week's photos when Wikimedia asks it to slow down", async () => {
    const folder = await dataFolder(LAST_WEEK)
    const { fetcher } = fakeWikimedia({
      images: { Q2: 'Kings.jpg' },
      thumbs: { 'Kings.jpg': 429 },
    })

    await updatePhotos([place('Q2')], folder, fetcher)

    expect(await read(folder, 'photos.json')).toBe(LAST_WEEK['photos.json'])
    expect(await photosIn(folder)).toEqual(['cottesloe-960.jpg'])
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^::warning::/))
  })
})
