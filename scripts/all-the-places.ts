import { distanceKm } from '../src/distance.ts'
import type { Kind, Place, Suburb } from '../src/place.ts'
import type { Fetcher } from './events.ts'
import {
  isInPerth,
  isSameName,
  round,
  nearestSuburb,
  normalisedName,
} from './places.ts'
import { zipMembers } from './zip.ts'

const LATEST = 'https://data.alltheplaces.xyz/runs/latest.json'
const SPIDERS = new Map<string, [Kind, string]>([
  ['muffin_break_au', ['cafe', 'Muffin Break']],
  ['jamaica_blue_au', ['cafe', 'Jamaica Blue']],
  ['the_coffee_club_au', ['cafe', 'The Coffee Club']],
  ['starbucks_au', ['cafe', 'Starbucks']],
  ['zarraffas_coffee_au', ['cafe', "Zarraffa's Coffee"]],
  ['gloria_jeans_au', ['cafe', "Gloria Jean's"]],
  ['chatime_au', ['dessert', 'Chatime']],
  ['mad_mex_au', ['restaurant', 'Mad Mex']],
  ['tgi_fridays_au', ['restaurant', 'TGI Fridays']],
  ['alh_hotels_au', ['bar', '']],
  ['australian_venue_company_au', ['bar', '']],
])

interface Feature {
  geometry?: { type: string; coordinates: number[] }
  properties: Record<string, string>
}
interface Branch extends Place {
  brand: string
}

const SERVO =
  /\b(servo|service station|petrol station|fuel|BP|Ampol|Caltex|Shell|Puma|7[ -]?eleven|United Petroleum|Coles Express)\b/i

function branchOf(
  spider: string,
  { geometry, properties }: Feature,
  suburbs: Suburb[],
): Branch | undefined {
  if (geometry?.type !== 'Point') return
  const [lon, lat] = geometry.coordinates
  if (
    !Number.isFinite(lon) ||
    !Number.isFinite(lat) ||
    !isInPerth({ lat, lon })
  )
    return
  const { ref, amenity, opening_hours } = properties
  if (
    !ref ||
    amenity === 'fast_food' ||
    amenity === 'fuel' ||
    SERVO.test(
      [
        properties.name,
        properties.brand,
        properties.branch,
        properties['addr:full'],
        properties['addr:street'],
        properties.operator,
      ].join(' '),
    )
  )
    return
  const source = SPIDERS.get(spider)
  if (!source) return
  const [kind, chain] = source
  // The two pub operators list individually named venues, and their brand is the operator's
  // ("ALH Hotels"), which no pub's name has, so they match on the venue's name. A chain
  // branch takes the brand, like OSM names them, since some spiders name a branch by its
  // suburb ("Canning Vale" for a Zarraffa's)
  const name = chain || properties.name || properties.brand
  if (!name) return
  const branch: Branch = {
    id: `atp/${spider}/${ref}`,
    kind,
    name,
    brand: chain || name,
    lat: round(lat),
    lon: round(lon),
    suburb: nearestSuburb({ lat, lon }, suburbs),
  }
  if (opening_hours) branch.openingHours = opening_hours
  if (kind === 'dessert') branch.treat = 'bubble tea'
  return branch
}

export async function fetchChains(
  fetcher: Fetcher,
  suburbs: Suburb[],
): Promise<Branch[]> {
  const signal = AbortSignal.timeout(120_000)
  const latest = await fetcher(LATEST, { signal })
  if (!latest.ok)
    throw new Error('All the Places returned HTTP ' + latest.status)
  const { output_url } = (await latest.json()) as { output_url: string }
  if (!output_url) throw new Error('No All the Places output_url')
  const wanted = new Set(
    [...SPIDERS.keys()].map((spider) => 'output/' + spider + '.geojson'),
  )
  const branches: Branch[] = []
  for await (const { name, data } of zipMembers(
    output_url,
    wanted,
    fetcher,
    signal,
  )) {
    const spider = name.slice('output/'.length, -'.geojson'.length)
    const { features } = JSON.parse(data.toString('utf8')) as {
      features: Feature[]
    }
    for (const feature of features) {
      const branch = branchOf(spider, feature, suburbs)
      if (branch) branches.push(branch)
    }
    wanted.delete(name)
  }
  if (wanted.size)
    console.warn(
      '::warning::Missing All the Places members: ' + [...wanted].join(', '),
    )
  return branches
}

export function withChainHours(places: Place[], branches: Branch[]): Place[] {
  const result = [...places]
  for (const { brand, ...branch } of branches) {
    const key = normalisedName(brand)
    let match = -1
    let closest = 0.12
    for (const [index, place] of places.entries()) {
      if (place.kind !== branch.kind) continue
      const km = distanceKm(branch, place)
      if (km > closest) continue
      const matches =
        branch.kind === 'bar'
          ? isSameName(place.name, branch.name)
          : normalisedName(place.name).includes(key)
      if (matches) {
        match = index
        closest = km
      }
    }
    if (match === -1) result.push(branch)
    else if (!result[match].openingHours && branch.openingHours) {
      result[match] = { ...result[match], openingHours: branch.openingHours }
    }
  }
  return result
}
