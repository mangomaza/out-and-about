import {
  copyFile,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Place } from '../src/place.ts'
import { type PhotosFile, withPhotos } from './photos.ts'
import { shippedPlaces } from './places.ts'
import { SKIPPED_PHOTOS } from './skipped-photos.ts'

// Well under the ~1,000 a trim ships, so a filter rule that matches far too much fails the deploy
// instead of going live as "Nothing within 15 km" everywhere
const MIN_SHIPPED = 500

interface PlacesFile {
  generated: string
  attribution: string
  places: Place[]
}

// photos.json only turns up on the data branch after the first pull that fetches photos, and a
// local copy of the data might not have it either. The places ship without photos then.
async function readPhotos(path: string): Promise<PhotosFile['photos']> {
  try {
    const { photos } = JSON.parse(await readFile(path, 'utf8')) as PhotosFile
    if (typeof photos !== 'object') throw new Error(`${path} has no photos`)
    return photos
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    console.log(`No ${path}, so the places ship without photos`)
    return {}
  }
}

// Only the shipped places' photos go in the site. Their src is relative, so it's the same path
// under the raw data's folder and under the shipped places' folder.
async function copyPhotos(places: Place[], from: string, to: string) {
  await rm(join(to, 'photos'), { recursive: true, force: true })
  await mkdir(join(to, 'photos'), { recursive: true })
  const sources = new Set(places.flatMap(({ photo }) => photo?.src ?? []))
  let bytes = 0
  for (const src of sources) {
    await copyFile(join(from, src), join(to, src))
    bytes += (await stat(join(to, src))).size
  }
  return { files: sources.size, bytes }
}

async function main(inputPath: string, outputPath: string) {
  const raw = JSON.parse(await readFile(inputPath, 'utf8')) as PlacesFile
  if (!Array.isArray(raw.places)) {
    throw new Error(`${inputPath} has no places list`)
  }

  const photos = await readPhotos(join(dirname(inputPath), 'photos.json'))
  const places = withPhotos(shippedPlaces(raw.places), photos, SKIPPED_PHOTOS)
  if (places.length < MIN_SHIPPED) {
    throw new Error(
      `Only ${places.length} of ${raw.places.length} places passed the trim, so nothing was written`,
    )
  }
  const text = JSON.stringify({ ...raw, places })
  await writeFile(outputPath, text)
  const copied = await copyPhotos(
    places,
    dirname(inputPath),
    dirname(outputPath),
  )
  console.log(
    `Shipped ${places.length} of ${raw.places.length} places to ${outputPath} (${Math.round(text.length / 1024)} KB)`,
  )
  console.log(
    `${places.filter(({ photo }) => photo).length} of them have a photo, ${copied.files} files in ${Math.round(copied.bytes / 1024 / 1024)} MB`,
  )
}

const [inputPath, outputPath] = process.argv.slice(2)
if (!inputPath || !outputPath) {
  console.error('Usage: node scripts/build-places.ts <raw.json> <shipped.json>')
  process.exit(1)
}
await main(inputPath, outputPath)
