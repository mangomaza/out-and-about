import { distanceKm } from '../src/distance.ts'
import type { Point, Walk } from '../src/place.ts'

// Ways a route marks as a side trip or another way round, which aren't the walk itself
export const SIDE_TRIP_ROLES = [
  'alternative',
  'excursion',
  'approach',
  'connection',
]

// Byford Sculptures Trail is mapped as one 10 m way, which says nothing about how long it is
const MIN_KM = 0.1
// A trail that comes out shorter than this is nearly always one that's only partly drawn, like the
// Kokoda Track Memorial Walk at 0.2 km, so it gets no line rather than a wrong one
const SHORTEST_WALK_KM = 0.5
// Eagle's View and Little Eagle both stop 61 m short of closing, at the car park they start from
const CLOSES_KM = 0.1
// Ends further apart than this share of the length are two different places, so the walk goes
// from one to the other. Closer than that but not touching, like Banksia Hill Loop's 419 m gap in
// 2.2 km, could just as well be a loop with a piece missing.
const APART_SHARE = 0.25
// Cockatoo's tag says 17.5 km and its ways add up to 13.7, so some of it isn't mapped and its shape
// can't be read off the ways
const MAPPED_SHARE = 0.15
// About four minutes' walk, the most a car park can be from the trail and still count as its own
const PARKING_KM = 0.3

const kmBetween = ([fromLat, fromLon]: Point, [toLat, toLon]: Point) =>
  distanceKm({ lat: fromLat, lon: fromLon }, { lat: toLat, lon: toLon })

const lengthOf = (way: Point[]) =>
  way
    .slice(1)
    .reduce((total, point, index) => total + kmBetween(way[index], point), 0)

const KM_PER_MILE = 1.609

// OpenStreetMap's distance tag is in km unless it says otherwise, like "17.5", "2.5 km" or "800 m"
export function taggedKm(distance: string | undefined): number | undefined {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(km|m|mi)?\s*$/i.exec(distance ?? '')
  if (!match) return undefined
  const value = Number(match[1])
  const unit = (match[2] ?? 'km').toLowerCase()
  const km =
    unit === 'm' ? value / 1000 : unit === 'mi' ? value * KM_PER_MILE : value
  return km > 0 ? km : undefined
}

const keyOf = ([lat, lon]: Point) => `${lat},${lon}`

// The places a walker can't carry on from: a way's end that no other way joins, or an odd number
// do, like the end of a spur. One that lands partway along another way is a junction, not an end.
// They come in the route's own order, which is usually from its start.
export function endsOf(ways: Point[][]): Point[] {
  const middles = new Set(ways.flatMap((way) => way.slice(1, -1).map(keyOf)))
  const wayEnds = ways.flatMap((way) => [way[0], way[way.length - 1]])
  const times = new Map<string, number>()
  for (const end of wayEnds) {
    times.set(keyOf(end), (times.get(keyOf(end)) ?? 0) + 1)
  }
  const seen = new Set<string>()
  return wayEnds.filter((end) => {
    const key = keyOf(end)
    const isNew = !seen.has(key)
    seen.add(key)
    return isNew && (times.get(key) ?? 0) % 2 === 1 && !middles.has(key)
  })
}

// True for a loop and false for one way, or nothing when the mapping can't say. That's a route
// whose ways don't add up to its distance tag, one with spurs or in pieces, or one with a gap that
// could be either. A route tagged roundtrip=yes with its ends far apart is out and back, or else a
// loop with a piece missing, so that says nothing either.
function loopOf(
  ends: Point[],
  mappedKm: number,
  km: number,
  roundtrip: string | undefined,
): boolean | undefined {
  if (Math.abs(mappedKm - km) > km * MAPPED_SHARE) return undefined
  if (ends.length === 0) return true
  if (ends.length !== 2) return undefined
  const gap = kmBetween(ends[0], ends[1])
  if (gap <= CLOSES_KM) return true
  if (roundtrip === 'yes') return undefined
  return gap > mappedKm * APART_SHARE ? false : undefined
}

// The end, or the point of a loop, nearest a car park, when there's one close enough. Otherwise the
// first end, or where a loop's first way starts. Nearly every trail in Perth has a car park by one
// end, so the card doesn't bother saying so.
function startOf(ways: Point[][], ends: Point[], carParks: Point[]): Point {
  const candidates = ends.length > 0 ? ends : ways.flat()
  let nearest: { point: Point; km: number } | undefined
  for (const point of candidates) {
    for (const carPark of carParks) {
      const km = kmBetween(point, carPark)
      if (!nearest || km < nearest.km) nearest = { point, km }
    }
  }
  return nearest && nearest.km <= PARKING_KM ? nearest.point : candidates[0]
}

// A walking trail's length, shape and start, from its route's ways (ADR-027). The length is the
// distance tag when there is one, since the ways can leave bits out, and nothing comes back when
// the ways are too short to say anything.
export function walkOf(
  ways: Point[][],
  tags: Record<string, string>,
  carParks: Point[],
): Walk | undefined {
  const lines = ways.filter((way) => way.length > 1)
  const mappedKm = lines.reduce((total, way) => total + lengthOf(way), 0)
  if (mappedKm < MIN_KM) return undefined
  const km = taggedKm(tags.distance) ?? mappedKm
  if (km < SHORTEST_WALK_KM) return undefined
  const ends = endsOf(lines)
  const loop = loopOf(ends, mappedKm, km, tags.roundtrip)
  const walk: Walk = {
    km: Math.round(km * 10) / 10,
    start: startOf(lines, ends, carParks),
  }
  if (loop !== undefined) walk.loop = loop
  return walk
}
