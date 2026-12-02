import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import {
  PERTH_BBOX,
  buildQuery,
  toJsonLines,
  toPlaces,
  type OverpassElement,
} from './places.ts'

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter'
// Well under the ~2,500 a full pull gets, so a cut-short response never replaces good data
const MIN_PLACES = 1000

async function fetchElements(query: string): Promise<OverpassElement[]> {
  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent':
        'out-and-about (https://github.com/mangomaza/out-and-about)',
    },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(240_000),
  })
  if (!response.ok) {
    throw new Error(
      `Overpass answered ${response.status} ${response.statusText}`,
    )
  }
  const body = (await response.json()) as {
    elements?: OverpassElement[]
    remark?: string
  }
  // Overpass reports a timeout or memory limit as a remark next to partial results
  if (body.remark) throw new Error(`Overpass stopped early: ${body.remark}`)
  if (!Array.isArray(body.elements))
    throw new Error('Overpass sent no elements')
  return body.elements
}

async function main(outputPath: string) {
  const elements = await fetchElements(buildQuery(PERTH_BBOX))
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
