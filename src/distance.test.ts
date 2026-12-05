import { describe, expect, it } from 'vitest'
import { distanceKm } from './distance.ts'

const perthStation = { lat: -31.9523, lon: 115.8613 }
const fremantleStation = { lat: -32.0569, lon: 115.7439 }

describe('distanceKm', () => {
  it('is zero from a place to itself', () => {
    expect(distanceKm(perthStation, perthStation)).toBe(0)
  })

  it('measures Perth to Fremantle as the crow flies', () => {
    expect(distanceKm(perthStation, fremantleStation)).toBeCloseTo(16.06, 1)
  })

  it('measures a degree of latitude as about 111 km', () => {
    const north = { lat: -31, lon: 115 }
    const south = { lat: -32, lon: 115 }
    expect(distanceKm(north, south)).toBeCloseTo(111.2, 1)
  })

  it('gives the same distance in either direction', () => {
    expect(distanceKm(fremantleStation, perthStation)).toBe(
      distanceKm(perthStation, fremantleStation),
    )
  })
})
