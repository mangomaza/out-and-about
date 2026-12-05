import type { Place, Point } from '../src/place.ts'

// ADR-003
const MIN_HECTARES = 2
const METRES_PER_DEGREE = (6_371_000 * Math.PI) / 180

// Flattens the ring around its first point, which is close enough at the size of a park,
// then takes the shoelace area. It's signed by direction, hence the abs.
function ringSquareMetres(ring: Point[]): number {
  const [originLat, originLon] = ring[0]
  const lonScale = Math.cos((originLat * Math.PI) / 180)
  const flat = ring.map(([lat, lon]) => [
    (lon - originLon) * METRES_PER_DEGREE * lonScale,
    (lat - originLat) * METRES_PER_DEGREE,
  ])

  let twiceArea = 0
  for (let i = 0; i < flat.length; i++) {
    const [east, north] = flat[i]
    const [nextEast, nextNorth] = flat[(i + 1) % flat.length]
    twiceArea += east * nextNorth - nextEast * north
  }
  return Math.abs(twiceArea) / 2
}

export function parkHectares(outline: Point[][]): number {
  const squareMetres = outline.reduce(
    (total, ring) => total + ringSquareMetres(ring),
    0,
  )
  return squareMetres / 10_000
}

export function isGoodPark(place: Place): boolean {
  const isLinked = Boolean(place.wikipedia || place.wikidata)
  return isLinked || parkHectares(place.outline ?? []) > MIN_HECTARES
}
