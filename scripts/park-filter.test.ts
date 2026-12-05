import { describe, expect, it } from 'vitest'
import type { Place, Point } from '../src/place.ts'
import { isGoodPark, parkHectares } from './park-filter.ts'

// A closed ring with its top left corner at lat, lon. 0.001 degrees is about 110 m by 95 m in Perth.
const square = (lat: number, lon: number, size: number): Point[] => [
  [lat, lon],
  [lat, lon + size],
  [lat - size, lon + size],
  [lat - size, lon],
  [lat, lon],
]

const small = square(-31.95, 115.86, 0.001) // about 1 hectare
const big = square(-31.95, 115.86, 0.004) // about 17 hectares

const park = (outline: Point[][], links: Partial<Place> = {}): Place => ({
  id: 'way/1',
  kind: 'park',
  name: 'Test Park',
  lat: -31.95,
  lon: 115.86,
  outline,
  ...links,
})

describe('parkHectares', () => {
  it('measures a small square park', () => {
    expect(parkHectares([small])).toBeCloseTo(1.05, 1)
  })

  it('gives the same size whichever way the outline runs', () => {
    expect(parkHectares([[...small].reverse()])).toBeCloseTo(
      parkHectares([small]),
    )
  })

  it('adds up a park that comes in separate pieces', () => {
    const otherPiece = square(-31.9, 115.8, 0.001)
    expect(parkHectares([small, otherPiece])).toBeCloseTo(2.1, 1)
  })

  it('is zero for a park with no outline', () => {
    expect(parkHectares([])).toBe(0)
  })
})

describe('isGoodPark', () => {
  it('keeps a park bigger than the threshold', () => {
    expect(isGoodPark(park([big]))).toBe(true)
  })

  it('drops a small park with no Wikipedia or Wikidata link', () => {
    expect(isGoodPark(park([small]))).toBe(false)
  })

  it('drops a park under 3 hectares, like a reserve named after its street', () => {
    const streetReserve = square(-31.95, 115.86, 0.0016) // about 2.7 hectares
    expect(isGoodPark(park([streetReserve]))).toBe(false)
  })

  it('keeps a small park that has a Wikipedia link', () => {
    expect(isGoodPark(park([small], { wikipedia: 'en:Test Park' }))).toBe(true)
  })

  it('keeps a small park that has a Wikidata link', () => {
    expect(isGoodPark(park([small], { wikidata: 'Q1' }))).toBe(true)
  })
})
