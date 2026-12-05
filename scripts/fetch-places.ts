import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { OVERPASS_URLS, fetchFromAny } from './overpass.ts'
import { PERTH_BBOX, buildQuery, toJsonLines, toPlaces } from './places.ts'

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

  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, toJsonLines(places, new Date().toISOString()))

  const counts = new Map<string, number>()
  for (const place of places) {
    counts.set(place.kind, (counts.get(place.kind) ?? 0) + 1)
  }
  const summary = [...counts]
    .map(([kind, count]) => `${kind}: ${count}`)
    .join(', ')
  console.log(`Wrote ${places.length} places to ${outputPath} (${summary})`)
}

const outputPath = process.argv[2]
if (!outputPath) {
  console.error('Usage: node scripts/fetch-places.ts <output.json>')
  process.exit(1)
}
await main(outputPath)
