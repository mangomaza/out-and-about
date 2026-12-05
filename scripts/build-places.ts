import { readFile, writeFile } from 'node:fs/promises'
import type { Place } from '../src/place.ts'
import { isNeverOpen, weeklyHours } from './opening-hours.ts'
import { shippedPlaces } from './places.ts'

// Well under the ~1,000 a trim ships, so a filter rule that matches far too much fails the deploy
// instead of going live as "Nothing within 15 km" everywhere
const MIN_SHIPPED = 500

interface PlacesFile {
  generated: string
  attribution: string
  places: Place[]
}

async function main(inputPath: string, outputPath: string) {
  const raw = JSON.parse(await readFile(inputPath, 'utf8')) as PlacesFile
  if (!Array.isArray(raw.places)) {
    throw new Error(`${inputPath} has no places list`)
  }

  // npm run build-places sets TZ to Perth, so today is Perth's today
  const today = new Date()
  logHours(raw.places, today)
  const places = shippedPlaces(raw.places, today)
  if (places.length < MIN_SHIPPED) {
    throw new Error(
      `Only ${places.length} of ${raw.places.length} places passed the trim, so nothing was written`,
    )
  }
  const text = JSON.stringify({ ...raw, places })
  await writeFile(outputPath, text)
  console.log(
    `Shipped ${places.length} of ${raw.places.length} places to ${outputPath} (${Math.round(text.length / 1024)} KB, ${countByKind(places)})`,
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
