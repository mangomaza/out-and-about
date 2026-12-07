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
      'photos/good-960-4x3-720-q35.webp',
      undefined,
    ])
    expect(encoded.files).toBe(1)
    expect(await readdir(join(to, 'photos'))).toEqual([
      'good-960-4x3-720-q35.webp',
    ])
    expect(lines).toEqual([
      expect.stringMatching(
        /^::warning::Couldn't encode photos\/broken-960\.jpg/,
      ),
    ])
  })

  it('crops a photo to 4:3 from its middle and shrinks it to 720 wide', async () => {
    const from = await mkdtemp(join(tmpdir(), 'out-and-about-encode-'))
    const to = await mkdtemp(join(tmpdir(), 'out-and-about-site-'))
    await mkdir(join(from, 'photos'))
    await sharp({
      create: { width: 960, height: 480, channels: 3, background: '#3a7d44' },
    })
      .jpeg()
      .toFile(join(from, 'photos', 'big-960.jpg'))
    const photos = { Q1: { ...stored('big-960.jpg'), width: 960, height: 480 } }
    const places = withPhotos([place('way/1', 'Q1')], photos, new Set())

    const encoded = await encodePhotos(places, photos, from, to, () => {})

    const { width, height } = await sharp(
      join(to, 'photos', 'big-960-4x3-720-q35.webp'),
    ).metadata()
    expect({ width, height }).toEqual({ width: 720, height: 540 })
    expect(encoded.places[0].photo).toMatchObject({ width: 720, height: 540 })
  })
})
