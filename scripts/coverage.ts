import { readFile, writeFile } from 'node:fs/promises'
import { distanceKm } from '../src/distance.ts'
import { GROUP_OF, type Kind, type Place, type Suburb } from '../src/place.ts'
import { RANGE_KM, type Mode } from '../src/ranking.ts'

const kinds = (Object.keys(GROUP_OF) as Kind[]).filter(
  (kind) => kind !== 'event',
)
type PlaceKind = (typeof kinds)[number]
interface Coverage {
  byKind: Record<PlaceKind, Record<Mode, number>>
  medianKinds: number
}

export function coverageOf(places: Place[], suburbs: Suburb[]): Coverage {
  const byKind = Object.fromEntries(
    kinds.map((kind) => [kind, { walk: 0, drive: 0 }]),
  ) as Coverage['byKind']
  const counts = suburbs
    .map((suburb) => {
      const walk = new Set<Kind>()
      const drive = new Set<Kind>()
      for (const place of places) {
        const km = distanceKm(suburb, place)
        if (km <= RANGE_KM.walk) walk.add(place.kind)
        if (km <= RANGE_KM.drive) drive.add(place.kind)
      }
      for (const kind of kinds) {
        if (!walk.has(kind)) byKind[kind].walk++
        if (!drive.has(kind)) byKind[kind].drive++
      }
      return walk.size
    })
    .sort((a, b) => a - b)
  const middle = Math.floor(counts.length / 2)
  const medianKinds =
    counts.length === 0
      ? 0
      : counts.length % 2
        ? counts[middle]
        : (counts[middle - 1] + counts[middle]) / 2
  return { byKind, medianKinds }
}

export function coverageDrops(
  current: Coverage,
  previous?: Coverage,
): string[] {
  const drops: string[] = []
  for (const kind of kinds) {
    const before = previous?.byKind[kind]
    if (!before) continue
    for (const mode of ['walk', 'drive'] as const) {
      const count = current.byKind[kind][mode]
      if (count - before[mode] > 20)
        drops.push(
          `${kind} within ${RANGE_KM[mode]} km: ${before[mode]} to ${count} suburbs with none`,
        )
    }
  }
  return drops
}

export async function readCoverage(path: string) {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as Coverage & {
      drops: string[]
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

if (import.meta.main) {
  const [input = 'public/places.json', output = 'data/coverage.json'] =
    process.argv.slice(2)
  const { places, suburbs } = JSON.parse(await readFile(input, 'utf8')) as {
    places: Place[]
    suburbs: Suburb[]
  }
  const coverage = coverageOf(places, suburbs)
  console.log(
    `Suburbs with none within ${RANGE_KM.walk} km (walk) and ${RANGE_KM.drive} km (drive)`,
  )
  console.table(coverage.byKind)
  console.log(
    `Median kinds within ${RANGE_KM.walk} km: ${coverage.medianKinds}`,
  )
  const drops = coverageDrops(coverage, await readCoverage(output))
  await writeFile(
    output,
    JSON.stringify({ ...coverage, drops }, null, 2) + '\n',
  )
}
