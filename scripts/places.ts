import type { Kind, Place, Point } from '../src/place.ts'
import { isGoodPark } from './park-filter.ts'

// Joondalup in the north to Rockingham in the south, and out to the hills
export const PERTH_BBOX = {
  south: -32.4,
  west: 115.7,
  north: -31.6,
  east: 116.2,
}

interface LatLon {
  lat: number
  lon: number
}

interface OverpassMember {
  type: 'node' | 'way' | 'relation'
  role: string
  geometry?: LatLon[]
}

export interface OverpassElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: LatLon
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number }
  geometry?: LatLon[]
  members?: OverpassMember[]
  tags?: Record<string, string>
}

export function buildQuery(bbox: typeof PERTH_BBOX): string {
  const box = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`
  // Parks and nature reserves come out with their full outline for the size filter,
  // everything else just needs a point
  return `[out:json][timeout:180][bbox:${box}];
(way[leisure=park][name];relation[leisure=park][name];
way[leisure=nature_reserve][name];relation[leisure=nature_reserve][name];);
out geom;
(node[tourism=viewpoint][name];
node[natural=beach][name];way[natural=beach][name];relation[natural=beach][name];
relation[route~"^(hiking|foot|walking)$"][name];);
out center;`
}

function kindOf(tags: Record<string, string>): Kind | undefined {
  if (tags.leisure === 'park') return 'park'
  // Bushland reserves like Bold Park are where people go for a walk (ADR-003)
  if (tags.leisure === 'nature_reserve') return 'walk'
  if (tags.tourism === 'viewpoint') return 'lookout'
  if (tags.natural === 'beach') return 'beach'
  if (['hiking', 'foot', 'walking'].includes(tags.route ?? '')) return 'walk'
  return undefined
}

const round = (value: number) => Math.round(value * 1e5) / 1e5

const toPoint = ({ lat, lon }: LatLon): Point => [round(lat), round(lon)]

function positionOf(element: OverpassElement): LatLon | undefined {
  if (element.lat !== undefined && element.lon !== undefined) {
    return { lat: element.lat, lon: element.lon }
  }
  if (element.center) return element.center
  if (element.bounds) {
    const { minlat, minlon, maxlat, maxlon } = element.bounds
    return { lat: (minlat + maxlat) / 2, lon: (minlon + maxlon) / 2 }
  }
  return undefined
}

const samePoint = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]

// A multipolygon's outer edge can be split across several ways, in any order and direction
export function joinRings(segments: Point[][]): Point[][] {
  const remaining = segments.filter((segment) => segment.length > 1)
  const rings: Point[][] = []

  for (let first = remaining.shift(); first; first = remaining.shift()) {
    const ring = [...first]
    while (!samePoint(ring[0], ring[ring.length - 1])) {
      const end = ring[ring.length - 1]
      const next = remaining.findIndex(
        (segment) =>
          samePoint(segment[0], end) ||
          samePoint(segment[segment.length - 1], end),
      )
      if (next === -1) break
      const [segment] = remaining.splice(next, 1)
      const forwards = samePoint(segment[0], end) ? segment : segment.reverse()
      ring.push(...forwards.slice(1))
    }
    if (samePoint(ring[0], ring[ring.length - 1])) rings.push(ring)
  }
  return rings
}

function outlineOf(element: OverpassElement): Point[][] {
  if (element.geometry) return joinRings([element.geometry.map(toPoint)])
  const outerWays = (element.members ?? []).filter(
    (member) => member.type === 'way' && member.role !== 'inner',
  )
  return joinRings(outerWays.map((way) => (way.geometry ?? []).map(toPoint)))
}

export function toPlace(element: OverpassElement): Place | undefined {
  const tags = element.tags ?? {}
  const kind = kindOf(tags)
  const position = positionOf(element)
  if (!kind || !tags.name || !position) return undefined

  const place: Place = {
    id: `${element.type}/${element.id}`,
    kind,
    name: tags.name,
    lat: round(position.lat),
    lon: round(position.lon),
  }
  if (tags.wikipedia) place.wikipedia = tags.wikipedia
  if (tags.wikidata) place.wikidata = tags.wikidata
  if (tags.leisure === 'park' || tags.leisure === 'nature_reserve') {
    place.outline = outlineOf(element)
  }
  return place
}

export function toPlaces(elements: OverpassElement[]): Place[] {
  return elements
    .map(toPlace)
    .filter((place) => place !== undefined)
    .sort((a, b) => a.id.localeCompare(b.id))
}

const isInPerth = ({ lat, lon }: Place) =>
  lat >= PERTH_BBOX.south &&
  lat <= PERTH_BBOX.north &&
  lon >= PERTH_BBOX.west &&
  lon <= PERTH_BBOX.east

// Parks always get it, and so do nature reserves, which come in as walks with an outline
const needsSizeCheck = (place: Place) =>
  place.kind === 'park' || place.outline !== undefined

// What the app gets from the raw pull. Overpass puts a route at the centre of the whole thing,
// so a long trail that only starts in Perth (the Bibbulmun lands near Albany) is no use as a walk.
// The size filter needs the outlines, so it runs before they're dropped.
export function shippedPlaces(places: Place[]): Place[] {
  return places
    .filter((place) => place.kind !== 'walk' || isInPerth(place))
    .filter((place) => !needsSizeCheck(place) || isGoodPark(place))
    .map((place) => {
      const shipped = { ...place }
      delete shipped.outline
      return shipped
    })
}

// One place per line, so each week's commit on the data branch shows what changed
export function toJsonLines(places: Place[], generated: string): string {
  const lines = places.map((place) => JSON.stringify(place)).join(',\n')
  return `{"generated":"${generated}","attribution":"© OpenStreetMap contributors, ODbL","places":[\n${lines}\n]}\n`
}
