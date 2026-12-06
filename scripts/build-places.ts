import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import type { Place, Suburb } from '../src/place.ts'
import { isNeverOpen, placesWithHours, weeklyHours } from './opening-hours.ts'
import {
  type PhotosFile,
  WEBP_QUALITY,
  shippedFile,
  withPhotos,
} from './photos.ts'
import { shippedPlaces, shippedSuburbs } from './places.ts'
import { SKIPPED_PHOTOS } from './skipped-photos.ts'

// Well under the ~1,000 a trim ships, so a filter rule that matches far too much fails the deploy
// instead of going live as "Nothing within 15 km" everywhere
const MIN_SHIPPED = 500

interface PlacesFile {
  generated: string
  attribution: string
  places: Place[]
  // Only in a pull from after the picker went in, and the app hides the picker without them
  suburbs?: Suburb[]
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

// Only the shipped places' photos go in the site, re-encoded from the data branch's JPEGs to WebP
// at the same size (ADR-011). sharp is only needed here, since the pull job never runs npm ci.
async function encodePhotos(
  places: Place[],
  photos: PhotosFile['photos'],
  from: string,
  to: string,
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
  let before = 0
  let after = 0
  for (const file of files) {
    const source = join(from, 'photos', file)
    const { size } = await sharp(source)
      .webp({ quality: WEBP_QUALITY })
      .toFile(join(to, 'photos', shippedFile(file)))
    before += (await stat(source)).size
    after += size
  }
  const seconds = (performance.now() - started) / 1000
  return { files: files.size, before, after, seconds }
}

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1)

async function main(inputPath: string, outputPath: string) {
  const raw = JSON.parse(await readFile(inputPath, 'utf8')) as PlacesFile
  if (!Array.isArray(raw.places)) {
    throw new Error(`${inputPath} has no places list`)
  }

  // npm run build-places sets TZ to Perth, so today is Perth's today
  const today = new Date()
  logHours(raw.places, today)
  const photos = await readPhotos(join(dirname(inputPath), 'photos.json'))
  const places = withPhotos(
    shippedPlaces(placesWithHours(raw.places, today)),
    photos,
    SKIPPED_PHOTOS,
  )
  if (places.length < MIN_SHIPPED) {
    throw new Error(
      `Only ${places.length} of ${raw.places.length} places passed the trim, so nothing was written`,
    )
  }
  const suburbs = shippedSuburbs(raw.suburbs ?? [])
  const text = JSON.stringify({ ...raw, places, suburbs })
  await writeFile(outputPath, text)
  const encoded = await encodePhotos(
    places,
    photos,
    dirname(inputPath),
    dirname(outputPath),
  )
  console.log(
    `Shipped ${places.length} of ${raw.places.length} places to ${outputPath} (${Math.round(text.length / 1024)} KB, ${countByKind(places)})`,
  )
  console.log(`Shipped ${suburbs.length} suburbs for the picker`)
  console.log(
    `${places.filter(({ photo }) => photo).length} of them have a photo. ` +
      `${encoded.files} files went from ${megabytes(encoded.before)} MB of JPEG to ` +
      `${megabytes(encoded.after)} MB of WebP in ${encoded.seconds.toFixed(1)} s`,
  )
}

function countByKind(places: Place[]): string {
  const counts = new Map<string, number>()
  for (const place of places) {
    counts.set(place.kind, (counts.get(place.kind) ?? 0) + 1)
  }
  return [...counts].map(([kind, count]) => `${kind}: ${count}`).join(', ')
}

// The trim drops these, and a jump in either means a change in opening_hours.js or in how
// people tag hours, so it's worth seeing on every deploy (ADR-012)
function logHours(places: Place[], today: Date) {
  const tags = places.flatMap(({ openingHours }) =>
    openingHours ? [openingHours] : [],
  )
  const weeks = tags.map((tag) => weeklyHours(tag, today))
  const unreadable = weeks.filter((week) => week === undefined).length
  const shut = weeks.filter((week) => week && isNeverOpen(week)).length
  console.log(
    `Opening hours: dropped ${unreadable} of ${tags.length} it couldn't read and ${shut} shut all week`,
  )
}

const [inputPath, outputPath] = process.argv.slice(2)
if (!inputPath || !outputPath) {
  console.error('Usage: node scripts/build-places.ts <raw.json> <shipped.json>')
  process.exit(1)
}
await main(inputPath, outputPath)
