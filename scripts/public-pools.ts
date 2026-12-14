import { distanceKm, type LatLon } from '../src/distance.ts'
import type { Point } from '../src/place.ts'
import {
  isInsideRing,
  isInPerth,
  joinRings,
  round,
  type OverpassElement,
} from './places.ts'

type Tags = Record<string, string>

// Some multi-sport sites have no swimming tag at all. Get their outlines and
// look for pools inside them, including unnamed pools. Keep residential and
// hotel outlines separate from the school and zoo exclusions for other kinds.
export const poolQuery = `(way[building~"^(apartments|hotel|dormitory)$"];
 relation[building~"^(apartments|hotel|dormitory)$"];
 way[tourism~"^(hotel|motel|resort|apartment)$"];
 relation[tourism~"^(hotel|motel|resort|apartment)$"];);
out geom;
(nwr[leisure~"^(sports_centre|sports_hall|stadium|fitness_centre|water_park)$"][name];
 nwr[sport~"(^|;)swimming(;|$)"][name];
 nwr[swimming_pool=yes][name];
 nwr[amenity=swimming_pool][name];
 nwr[name~"aquatic|swimming pool|beach pool|cockburn arc|recquatic|leisurefit booragoon|beatty park|state swim|leisureplex|aqualife|aquamotion|aqua jetty|swan active|tyzack|perth hpc|challenge stadium|hbf stadium|perth high performance|leisure (world|centre)|craigie leisure|bayswater waves",i][!highway];);
out geom meta;
(nwr[leisure=swimming_pool][name];
 nwr[leisure=swimming_pool][!name][access!=private];);
out center;`

export function ringsOf({ geometry, members }: OverpassElement) {
  const ways = geometry
    ? [geometry]
    : (members ?? [])
        .filter((member) => member.role !== 'inner')
        .map((member) => member.geometry ?? [])
  return joinRings(
    ways.map((way) => way.map(({ lat, lon }): Point => [lat, lon])),
  )
}

function position({ lat, lon, center, bounds }: OverpassElement) {
  if (lat !== undefined && lon !== undefined) return { lat, lon }
  if (center) return center
  if (bounds)
    return {
      lat: (bounds.minlat + bounds.maxlat) / 2,
      lon: (bounds.minlon + bounds.maxlon) / 2,
    }
}

function accommodation(tags: Tags) {
  return (
    /^(apartments|hotel|dormitory|residential|house)$/.test(tags.building) ||
    /^(hotel|motel|resort|apartment)$/.test(tags.tourism)
  )
}

// Both Armadale outlines have access=no and no website in OSM. The City
// publishes public pool hours at https://active.armadale.wa.gov.au/opening-hours
function councilHours(id: string, tags: Tags) {
  if (
    ['way/496112813', 'way/1467807327'].includes(id) &&
    tags.name === 'Armadale Aquatic Centre'
  )
    return true
  const council =
    /^(public|council|government|municipal)$/.test(tags['operator:type']) ||
    /\b(city of|shire of|town of|council)\b/i.test(tags.operator) ||
    /\.wa\.gov\.au\b/i.test(tags.website || tags['contact:website'])
  return (
    council &&
    Boolean(tags.website || tags['contact:website'] || tags.opening_hours)
  )
}

function excluded(id: string, tags: Tags) {
  if (tags.access === 'no' && !councilHours(id, tags)) return true
  return (
    /^(private|members|members_only|permit|residents)$/.test(tags.access) ||
    tags.membership === 'required' ||
    /^(closed|off)$/i.test(tags.opening_hours?.trim()) ||
    tags.training === 'sport' ||
    accommodation(tags) ||
    /^(school|kindergarten|childcare)$/.test(tags.amenity) ||
    /\b(school|college|lessons?|academy|hotel|motel|resort|apartments?|swim club|swimming club|learn to swim|state swim|kirby swim|carlile swim|swimply|swimland|library|car park|cafe)\b/i.test(
      [tags.name, tags.operator, tags.brand].join(' '),
    )
  )
}

const sportsSite = /^(sports_centre|sports_hall|fitness_centre|stadium)$/
const aquaticName =
  /\b(aquatic(s)? (recreation |and recreation |leisure )?cent(re|er)|beach pool|cockburn arc|recquatic|leisurefit booragoon|leisureplex|aqualife|aquamotion|aqua jetty|swan active|terry tyzack|perth hpc|challenge stadium|hbf stadium|perth high performance centre|beatty park leisure centre|craigie leisure centre|fremantle leisure centre|leisure world|bayswater waves)\b/i

function isVenue(tags: Tags, containsPool: boolean) {
  if (
    tags.highway ||
    tags.shop ||
    tags.public_transport ||
    tags.amenity === 'parking'
  )
    return false
  if (
    /\b(lap|wading|toddler|training|diving|hydrotherapy|kids) pool\b/i.test(
      tags.name,
    )
  )
    return false
  if (tags.leisure === 'water_park' || aquaticName.test(tags.name)) return true
  if (tags.leisure === 'swimming_pool' || tags.amenity === 'swimming_pool') {
    return (
      tags.access !== 'customers' &&
      !/^pool$/i.test(tags.name) &&
      Boolean(
        tags.access === 'yes' ||
        tags.fee ||
        tags.opening_hours ||
        tags.website ||
        /\b(aquatic|centre|heated pool)\b/i.test(tags.name),
      )
    )
  }
  const swimming =
    tags.sport?.split(';').includes('swimming') || tags.swimming_pool === 'yes'
  // A stadium with a pool somewhere on site (the WACA) is a ground, not a
  // pool, unless its name says aquatic or it is tagged for swimming.
  return Boolean(
    (sportsSite.test(tags.leisure) ||
      /\b(leisure|aquatic|recreation|swim(ming)?)\b/i.test(tags.name)) &&
    (swimming || containsPool),
  )
}

const inside = (point: LatLon, rings: Point[][]) =>
  rings.some((ring) => isInsideRing([point.lat, point.lon], ring))

export function publicPools(elements: OverpassElement[], blocked: Point[][]) {
  const lodging = elements
    .filter(({ tags }) => tags && accommodation(tags))
    .flatMap(ringsOf)
  const pools = elements.flatMap((element) => {
    if (
      element.tags?.leisure !== 'swimming_pool' ||
      excluded(`${element.type}/${element.id}`, element.tags)
    )
      return []
    const point = position(element)
    return point && !inside(point, blocked) && !inside(point, lodging)
      ? [point]
      : []
  })
  const sites = elements.flatMap((element) => {
    const { tags = {}, type, id } = element
    const key = `${type}/${id}`
    if (!tags.name?.trim() || excluded(key, tags)) return []
    const pin = position(element)
    if (!pin || !isInPerth(pin)) return []
    const rings = ringsOf(element)
    const containsPool =
      tags.leisure !== 'stadium' &&
      sportsSite.test(tags.leisure) &&
      pools.some((pool) => inside(pool, rings))
    if (
      !isVenue(tags, containsPool) ||
      inside(pin, blocked) ||
      inside(pin, lodging)
    )
      return []
    const place = {
      id: key,
      kind: 'Pool' as const,
      name: tags.name.trim(),
      lat: round(pin.lat),
      lon: round(pin.lon),
      suburb: tags['addr:suburb'],
    }
    const priority =
      tags.leisure === 'swimming_pool'
        ? 0
        : containsPool
          ? 3
          : sportsSite.test(tags.leisure)
            ? 2
            : 1
    return [{ place, rings, priority }]
  })
  // A site can have a centre node, a building and several separate tanks.
  // Prefer the enclosing centre even when its pin is well away from the pool.
  sites.sort(
    (a, b) => b.priority - a.priority || a.place.id.localeCompare(b.place.id),
  )
  const kept: typeof sites = []
  for (const site of sites) {
    if (
      kept.some(
        (other) =>
          inside(site.place, other.rings) ||
          distanceKm(site.place, other.place) <= 0.15,
      )
    )
      continue
    kept.push(site)
  }
  return kept.map((site) => site.place)
}
