import { mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import { encodePhotos } from './encode-photos.ts'
import { type StoredPhoto, withPhotos } from './photos.ts'

const stored = (file: string): StoredPhoto => ({
  title: `${file}.jpg`,
  file,
  width: 4,
  height: 4,
  author: 'Evad37',
  licence: 'CC BY-SA 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  source: `https://commons.wikimedia.org/wiki/File:${file}`,
})

const place = (id: string, wikidata: string): Place => ({
  id,
  kind: 'park',
  name: id,
  lat: -31.96,
  lon: 115.85,
  wikidata,
})

describe('encodePhotos', () => {
  it("ships a place without its photo when sharp can't read the file, and warns", async () => {
    const from = await mkdtemp(join(tmpdir(), 'out-and-about-encode-'))
    const to = await mkdtemp(join(tmpdir(), 'out-and-about-site-'))
    await mkdir(join(from, 'photos'))
    await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#3a7d44' },
    })
      .jpeg()
      .toFile(join(from, 'photos', 'good-960.jpg'))
    // Not a JPEG at all, like an error page saved under a photo's name
    await writeFile(join(from, 'photos', 'broken-960.jpg'), 'not a jpeg')
    const photos = { Q1: stored('good-960.jpg'), Q2: stored('broken-960.jpg') }
    const places = withPhotos(
      [place('way/1', 'Q1'), place('way/2', 'Q2')],
      photos,
      new Set(),
    )

    const lines: string[] = []
    const encoded = await encodePhotos(places, photos, from, to, (line) =>
      lines.push(line),
    )

    expect(encoded.places.map(({ photo }) => photo?.src)).toEqual([
      'photos/good-960-9x2-q30.webp',
      undefined,
    ])
    expect(encoded.files).toBe(1)
    expect(await readdir(join(to, 'photos'))).toEqual(['good-960-9x2-q30.webp'])
    expect(lines).toEqual([
      expect.stringMatching(
        /^::warning::Couldn't encode photos\/broken-960\.jpg/,
      ),
    ])
  })

  it('crops a photo to the strip from its middle that the card shows', async () => {
    const from = await mkdtemp(join(tmpdir(), 'out-and-about-encode-'))
    const to = await mkdtemp(join(tmpdir(), 'out-and-about-site-'))
    await mkdir(join(from, 'photos'))
    await sharp({
      create: { width: 90, height: 60, channels: 3, background: '#3a7d44' },
    })
      .jpeg()
      .toFile(join(from, 'photos', 'wide-960.jpg'))
    const photos = { Q1: { ...stored('wide-960.jpg'), width: 90, height: 60 } }
    const places = withPhotos([place('way/1', 'Q1')], photos, new Set())

    const encoded = await encodePhotos(places, photos, from, to, () => {})

    const { width, height } = await sharp(
      join(to, 'photos', 'wide-960-9x2-q30.webp'),
    ).metadata()
    expect({ width, height }).toEqual({ width: 90, height: 20 })
    expect(encoded.places[0].photo).toMatchObject({ width: 90, height: 20 })
  })
})
