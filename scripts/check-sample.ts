import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { toPerthIso } from '../src/perth-time.ts'
import { FREE_ANY_TIME, GROUP_OF, type Place } from '../src/place.ts'

const LIVE = 'https://mangomaza.github.io/out-and-about/places.json'
const GROUPS = ['food', 'outdoor', 'culture'] as const
type Group = (typeof GROUPS)[number]
type Source = 'osm' | 'atp'
interface SampleRow extends Pick<
  Place,
  'id' | 'kind' | 'name' | 'lat' | 'lon'
> {
  group: Group
  source: Source
}

function groupOf({ kind }: Place): Group {
  if (FREE_ANY_TIME.includes(kind)) return 'outdoor'
  return GROUP_OF[kind] === 'food and drink' ? 'food' : 'culture'
}
const sourceOf = (id: string): Source => (id.startsWith('atp/') ? 'atp' : 'osm')

// A seeded shuffle by id gives the same sample even if the pull changes order.
export function checkSample(
  places: Place[],
  live: Place[],
  seed: string,
  previousCsv?: string,
): SampleRow[] {
  const seen = new Set(live.map((place) => place.id))
  // The food windows were fitted on the first draw. Outdoor and culture
  // still need every new place, including ones already checked (ADR-063).
  const previous = new Set(
    previousCsv === undefined ? [] : sampleRows(previousCsv).map(([id]) => id),
  )
  const fresh = places.filter((place) => {
    if (place.kind === 'event' || seen.has(place.id)) return false
    if (previous.has(place.id) && groupOf(place) === 'food') return false
    seen.add(place.id)
    return true
  })
  return GROUPS.flatMap((group) =>
    fresh
      .filter((place) => groupOf(place) === group)
      .map((place) => ({
        place,
        key: createHash('sha256')
          .update(seed + ':' + place.id)
          .digest('hex'),
      }))
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(0, 100)
      .map(({ place: { id, kind, name, lat, lon } }) => ({
        id,
        kind,
        name,
        lat,
        lon,
        group,
        source: sourceOf(id),
      })),
  )
}

const header = 'id,group,kind,name,source,lat,lon,verdict'
const quote = (value: string) =>
  /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value

export function sampleCsv(rows: SampleRow[]): string {
  const lines = rows.map(({ id, group, kind, name, source, lat, lon }) =>
    [quote(id), group, kind, quote(name), source, lat, lon, ''].join(','),
  )
  return [header, ...lines].join('\n') + '\n'
}

// Names can have commas, doubled quotes and even line breaks.
function csvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && char === ',') {
      row.push(field)
      field = ''
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (row.length || field) rows.push([...row, field])
      row = []
      field = ''
    } else field += char
  }
  if (quoted) throw new Error('Unclosed quote in sample')
  if (row.length || field) rows.push([...row, field])
  return rows
}

function sampleRows(csv: string) {
  const [columns, ...rows] = csvRows(csv.replace(/^\uFEFF/, ''))
  if (columns?.join(',') !== header)
    throw new Error('Expected a check-sample CSV')
  if (rows.some((row) => row.length !== columns.length || !row[0]))
    throw new Error('Invalid sample row')
  return rows
}

export function tally(csv: string) {
  const rows = sampleRows(csv)
  const counts: Record<string, { realOpen: number; total: number }> = {}
  let checked = 0
  for (const row of rows) {
    const [, group, , , source, , , verdict] = row
    if (
      !GROUPS.some((name) => name === group) ||
      !['osm', 'atp'].includes(source)
    )
      throw new Error('Invalid sample row')
    if (!verdict.trim()) continue
    checked++
    for (const key of [group, source]) {
      const count = (counts[key] ??= { realOpen: 0, total: 0 })
      count.total++
      if (verdict.trim() === 'real_open') count.realOpen++
    }
  }
  return { counts, checked, drawn: rows.length }
}

function placesOf(file: unknown): Place[] {
  if (
    !file ||
    typeof file !== 'object' ||
    !('places' in file) ||
    !Array.isArray(file.places)
  )
    throw new Error('Missing places list')
  return file.places
}

async function main(args: string[]) {
  if (args[0] === '--tally') {
    if (!args[1])
      throw new Error(
        'Usage: npm run check-sample -- --tally checks/<date>.csv',
      )
    const { counts, checked, drawn } = tally(await readFile(args[1], 'utf8'))
    console.log(`Checked ${checked} of ${drawn} drawn`)
    for (const [name, { realOpen, total }] of Object.entries(counts)) {
      console.log(
        `${name}: ${realOpen}/${total} real_open (${((100 * realOpen) / total).toFixed(1)}%)`,
      )
    }
    return
  }
  let previousCsv: string | undefined
  if (args[0] === '--exclude-food') {
    if (!args[1])
      throw new Error(
        'Usage: npm run check-sample -- --exclude-food checks/<date>.csv',
      )
    previousCsv = await readFile(args[1], 'utf8')
    args = args.slice(2)
  }
  const places = placesOf(
    JSON.parse(await readFile(args[0] ?? 'public/places.json', 'utf8')),
  )
  const response = await fetch(LIVE, { signal: AbortSignal.timeout(30000) })
  if (!response.ok)
    throw new Error('Live places returned HTTP ' + response.status)
  const date = toPerthIso(new Date()).slice(0, 10)
  const sample = checkSample(
    places,
    placesOf(await response.json()),
    date,
    previousCsv,
  )
  const path = 'checks/' + date + '.csv'
  await mkdir('checks', { recursive: true })
  await writeFile(path, sampleCsv(sample), { flag: 'wx' })
  console.log(`Wrote ${sample.length} places to ${path}`)
}

if (import.meta.main) await main(process.argv.slice(2))
