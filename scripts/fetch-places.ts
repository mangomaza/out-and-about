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
    `and ${facilities.length} facilities for the trim to match (${countBy(facilities, 'facility')})`,
  )
  // Nothing else needs them, so a mistake in their part of the query would only empty the cards'
  // facilities lines (ADR-024)
  if (facilities.length === 0) {
    console.log(
      '::warning::No playgrounds, toilets, taps or the rest came back, so check that part of the query',
    )
  }
  logCoastChecks(elements, places)
  logWalks(places)
}

// The same goes for the trails' ways, which only the walks' card lines and maps links need
// (ADR-027)
function logWalks(places: Place[]) {
  const walks = places.flatMap(({ walk }) => (walk ? [walk] : []))
  const loops = walks.filter(({ loop }) => loop === true).length
  const oneWay = walks.filter(({ loop }) => loop === false).length
  console.log(
    `Walking trails with a length: ${walks.length}, ${loops} of them loops and ${oneWay} one way`,
  )
  if (walks.length === 0) {
    console.log(
      "::warning::No walking trail got a length, so check the routes' part of the query",
    )
  }
}

function countBy<Item>(items: Item[], key: keyof Item): string {
  const counts = new Map<unknown, number>()
  for (const item of items) {
    counts.set(item[key], (counts.get(item[key]) ?? 0) + 1)
  }
  return [...counts].map(([value, count]) => `${value}: ${count}`).join(', ')
}

// All three come from the query's coastline set, so a mistake there empties them quietly and the
// pull still has plenty of places. Penguin Island's places would ship, the beaches between Two
// Rocks and Safety Bay would go and the rest would lose the sea's forecast.
function logCoastChecks(elements: OverpassElement[], places: Place[]) {
  const islandNames = new Set(
    seaIslandsIn(elements).map(
      (island) => island.tags?.name ?? `${island.type}/${island.id}`,
    ),
  )
  const unnamedBeaches = places.filter((place) => place.unnamed).length
  const seaBeaches = places.filter((place) => place.sea && !place.unnamed)
  console.log(`Sea islands: ${[...islandNames].join(', ')}`)
  console.log(`Unnamed coastal beaches: ${unnamedBeaches}`)
  console.log(`Named beaches on the sea: ${seaBeaches.length}`)
  if (
    islandNames.size === 0 ||
    unnamedBeaches === 0 ||
    seaBeaches.length === 0
  ) {
    // A GitHub Actions annotation, so it shows on the run's summary
    console.log(
      '::warning::No sea islands, unnamed beaches or beaches on the sea came back, so check the coastline part of the query',
    )
  }
}

const outputPath = process.argv[2]
if (!outputPath) {
  console.error('Usage: node scripts/fetch-places.ts <output.json>')
  process.exit(1)
}
await main(outputPath)
