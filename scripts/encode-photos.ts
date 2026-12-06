import { mkdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import type { Place } from '../src/place.ts'
import {
  type PhotosFile,
  WEBP_QUALITY,
  shippedFile,
  stripHeight,
} from './photos.ts'

// Only the shipped places' photos go in the site, re-encoded from the data branch's JPEGs to WebP
// and cropped to the strip the card shows (ADR-011). sharp is only needed here, since the pull job never runs npm ci. A
// file sharp can't read gets a warning and its places ship without a photo, so they get their scene
// like any other place without one instead of failing the deploy.
export async function encodePhotos(
  places: Place[],
  photos: PhotosFile['photos'],
  from: string,
  to: string,
  log: (line: string) => void = console.log,
) {
  const started = performance.now()
  await rm(join(to, 'photos'), { recursive: true, force: true })
  await mkdir(join(to, 'photos'), { recursive: true })
  const shipped = new Set(places.flatMap(({ photo }) => photo?.src ?? []))
  const files = new Set(
    Object.values(photos)
      .map(({ file }) => file)
      .filter((file) => shipped.has(`photos/${shippedFile(file)}`)),
  )
  const failed = new Set<string>()
  let before = 0
  let after = 0
  for (const file of files) {
    const source = join(from, 'photos', file)
    try {
      const image = sharp(source)
      const { width = 0 } = await image.metadata()
      const { size } = await image
        .resize({ width, height: stripHeight(width), position: 'centre' })
        .webp({ quality: WEBP_QUALITY })
        .toFile(join(to, 'photos', shippedFile(file)))
      before += (await stat(source)).size
      after += size
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      // A GitHub Actions annotation, so it shows on the run's summary
      log(
        `::warning::Couldn't encode photos/${file}, so its places ship without a photo: ${reason}`,
      )
      failed.add(`photos/${shippedFile(file)}`)
    }
  }
  const seconds = (performance.now() - started) / 1000
  return {
    places: places.map((place) =>
      place.photo && failed.has(place.photo.src)
        ? { ...place, photo: undefined }
        : place,
    ),
    files: files.size - failed.size,
    before,
    after,
    seconds,
  }
}
