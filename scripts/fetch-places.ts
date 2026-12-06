import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Place } from '../src/place.ts'
import { OVERPASS_URLS, fetchFromAny } from './overpass.ts'
import {
  type OverpassElement,
  PERTH_BBOX,
  buildQuery,
  facilitiesIn,
  seaIslandsIn,
  suburbsIn,
  toJsonLines,
  toPlaces,
} from './places.ts'

// Well under the ~2,500 a full pull gets, so a cut-short response never replaces good data
const MIN_PLACES = 1000

async function main(outputPath: string) {
  const elements = await fetchFromAny(
    buildQuery(PERTH_BBOX),
    OVERPASS_URLS,
    fetch,
  )
  const places = toPlaces(elements)
  if (places.length < MIN_PLACES) {
    throw new Error(
      `Only ${places.length} places came back, so nothing was written`,
    )
  }

  // The suburbs go in as Overpass gives them, and the trim tidies them for the picker (ADR-016)
  const suburbs = suburbsIn(elements)
  const facilities = facilitiesIn(elements)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(
    outputPath,
    toJsonLines(places, suburbs, facilities, new Date().toISOString()),
  )

  console.log(
    `Wrote ${places.length} places and ${suburbs.length} suburbs to ${outputPath} (${countBy(places, 'kind')})`,
  )
  console.log(
    `and ${facilities.length} playgrounds, dog parks, toilets and barbecues for the trim to match (${countBy(facilities, 'facility')})`,
  )
  // Nothing else needs them, so a mistake in their part of the query would only empty the cards'
  // facilities lines (ADR-024)
  if (facilities.length === 0) {
    console.log(
      '::warning::No playgrounds, dog parks, toilets or barbecues came back, so check that part of the query',
    )
  }
  logCoastChecks(elements, places)
}

function countBy<Item>(items: Item[], key: keyof Item): string {
  const counts = new Map<unknown, number>()
  for (const item of items) {
    counts.set(item[key], (counts.get(item[key]) ?? 0) + 1)
  }
  return [...counts].map(([value, count]) => `${value}: ${count}`).join(', ')
}

// Both come from the query's coastline set, so a mistake there empties them quietly and the
// pull still has plenty of places. Penguin Island's places would ship and the beaches between
// Two Rocks and Safety Bay would go.
function logCoastChecks(elements: OverpassElement[], places: Place[]) {
  const islandNames = new Set(
    seaIslandsIn(elements).map(
      (island) => island.tags?.name ?? `${island.type}/${island.id}`,
    ),
  )
  const unnamedBeaches = places.filter((place) => place.unnamed).length
  console.log(`Sea islands: ${[...islandNames].join(', ')}`)
  console.log(`Unnamed coastal beaches: ${unnamedBeaches}`)
  if (islandNames.size === 0 || unnamedBeaches === 0) {
    // A GitHub Actions annotation, so it shows on the run's summary
    console.log(
      '::warning::No sea islands or no unnamed beaches came back, so check the coastline part of the query',
    )
  }
}

const outputPath = process.argv[2]
if (!outputPath) {
  console.error('Usage: node scripts/fetch-places.ts <output.json>')
  process.exit(1)
}
await main(outputPath)
