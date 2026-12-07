import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { FACILITIES, type Place, type Suburb } from '../src/place.ts'
import { encodePhotos } from './encode-photos.ts'
import {
  isOpenRoundTheClock,
  isNeverOpen,
  placesWithHours,
  weeklyHours,
} from './opening-hours.ts'
import { CHECKED_PHOTOS } from './checked-photos.ts'
import {
  type Lookup,
  type StoredPhoto,
  uncheckedPhotos,
  withFoundPhotos,
  withPhotos,
} from './photos.ts'
import { type FacilityPoint, shippedPlaces, shippedSuburbs } from './places.ts'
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
  // Only in a pull from after the facilities went in, and the cards just go without them (ADR-024)
  facilities?: FacilityPoint[]
}

// photos.json and photo-lookups.json only turn up on the data branch after the first pull that
// makes them, and a local copy of the data might not have them either. The places ship without
// those photos then.
async function readEntries<Entry>(
  path: string,
  key: string,
): Promise<Record<string, Entry>> {
  try {
    const file = JSON.parse(await readFile(path, 'utf8')) as Record<
      string,
      unknown
    >
    if (typeof file[key] !== 'object' || file[key] === null) {
      throw new Error(`${path} has no ${key}`)
    }
    return file[key] as Record<string, Entry>
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    console.log(`No ${path}, so the places ship without those photos`)
    return {}
  }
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
  const photos = await readEntries<StoredPhoto>(
    join(dirname(inputPath), 'photos.json'),
    'photos',
  )
  const lookups = await readEntries<Lookup>(
    join(dirname(inputPath), 'photo-lookups.json'),
    'lookups',
  )
  // A Wikidata photo first, and then one the search found, once it's been checked by eye (ADR-029)
  const trimmed = withFoundPhotos(
    withPhotos(
      shippedPlaces(placesWithHours(raw.places, today), raw.facilities),
      photos,
      SKIPPED_PHOTOS,
    ),
    lookups,
    CHECKED_PHOTOS,
    SKIPPED_PHOTOS,
  )
  if (trimmed.length < MIN_SHIPPED) {
    throw new Error(
      `Only ${trimmed.length} of ${raw.places.length} places passed the trim, so nothing was written`,
    )
  }
  // Encoded first, so a photo that fails comes off its places before they're written. The two
  // files' keys never clash, since one goes by Wikidata id and the other by place id.
  const found = Object.fromEntries(
    Object.entries(lookups).flatMap(([id, { photo }]) =>
      photo ? [[id, photo]] : [],
    ),
  )
  const encoded = await encodePhotos(
    trimmed,
    { ...photos, ...found },
    dirname(inputPath),
    dirname(outputPath),
  )
  const { places } = encoded
  const suburbs = shippedSuburbs(raw.suburbs ?? [])
  // The raw facilities stay behind, since the places carry what they got
  const { generated, attribution } = raw
  const text = JSON.stringify({ generated, attribution, places, suburbs })
  await writeFile(outputPath, text)
  console.log(
    `Shipped ${places.length} of ${raw.places.length} places to ${outputPath} (${Math.round(text.length / 1024)} KB, ${countByKind(places)})`,
  )
  console.log(`Shipped ${suburbs.length} suburbs for the picker`)
  logFacilities(places, raw.facilities?.length ?? 0)
  logOutdoorDetails(places)
  console.log(
    `${places.filter(({ photo }) => photo).length} of them have a photo. ` +
      `${encoded.files} files went from ${megabytes(encoded.before)} MB of JPEG to ` +
      `${megabytes(encoded.after)} MB of WebP in ${encoded.seconds.toFixed(1)} s`,
  )
  logFoundPhotos(places, lookups)
}

// The search's photos that ship, and the ones still waiting for a look with npm run photo-sheet
function logFoundPhotos(places: Place[], lookups: Record<string, Lookup>) {
  const ids = new Set(places.map(({ id }) => id))
  const shipping = places.filter(
    ({ id, photo }) => photo && photo.source === lookups[id]?.photo?.source,
  ).length
  const waiting = uncheckedPhotos(
    lookups,
    CHECKED_PHOTOS,
    SKIPPED_PHOTOS,
  ).filter(({ placeId }) => ids.has(placeId)).length
  console.log(
    `${shipping} photos found by the search ship, and ${waiting} more wait for a check by eye`,
  )
}

function countByKind(places: Place[]): string {
  const counts = new Map<string, number>()
  for (const place of places) {
    counts.set(place.kind, (counts.get(place.kind) ?? 0) + 1)
  }
  return [...counts].map(([kind, count]) => `${kind}: ${count}`).join(', ')
}

// A drop here after a pull means OpenStreetMap or the query changed, and it's how many parks and
// beaches get a facilities line on their card (ADR-024)
function logFacilities(places: Place[], pulled: number) {
  const outdoors = places.filter(
    ({ kind }) => kind === 'park' || kind === 'beach',
  )
  const withAny = outdoors.filter(({ facilities }) => facilities)
  const counts = FACILITIES.map(
    (code) =>
      `${code}: ${withAny.filter(({ facilities }) => facilities?.includes(code)).length}`,
  )
  console.log(
    `Facilities: ${withAny.length} of ${outdoors.length} parks and beaches got some of the ${pulled} pulled (${counts.join(', ')})`,
  )
}

// How many walks get a length line and beaches the sea's forecast, which only a pull from after
// they went in has (ADR-027, ADR-028)
function logOutdoorDetails(places: Place[]) {
  const walks = places.filter(({ kind }) => kind === 'walk')
  const beaches = places.filter(({ kind }) => kind === 'beach')
  console.log(
    `Walks: ${walks.filter(({ walk }) => walk).length} of ${walks.length} have a length. ` +
      `Beaches: ${beaches.filter(({ sea }) => sea).length} of ${beaches.length} are on the sea`,
  )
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
  const allHours = weeks.filter(
    (week) => week && isOpenRoundTheClock(week),
  ).length
  console.log(
    `Opening hours: dropped ${unreadable} of ${tags.length} it couldn't read, ${shut} shut all week and ${allHours} open round the clock or all day with no times`,
  )
}

const [inputPath, outputPath] = process.argv.slice(2)
if (!inputPath || !outputPath) {
  console.error('Usage: node scripts/build-places.ts <raw.json> <shipped.json>')
  process.exit(1)
}
await main(inputPath, outputPath)
