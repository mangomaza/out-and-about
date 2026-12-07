import { describe, expect, it } from 'vitest'
import { distanceKm } from '../distance.ts'
import type { Event } from '../event.ts'
import type { Place } from '../place.ts'
import { describePin, rangeBounds } from './pins.ts'

const northbridge = { lat: -31.9478, lon: 115.8575 }
// Thursday 10 Dec 2026, 6:30 pm in Perth
const now = new Date('2026-12-10T18:30:00+08:00')

const russellSquare: Place = {
  id: 'way/2',
  kind: 'park',
  name: 'Russell Square',
  lat: -31.9455,
  lon: 115.8635,
  suburb: 'Northbridge',
}

const gig: Event = {
  id: 'test:1',
  kind: 'event',
  name: 'Brass on the Grass',
  start: '2026-12-10T19:30:00+08:00',
  end: '2026-12-10T21:00:00+08:00',
  allDay: false,
  venue: 'Russell Square',
  lat: -31.9455,
  lon: 115.8635,
  price: 'free',
  url: 'https://example.com/brass',
  source: 'test',
  credit: 'Test data',
}

describe('describePin', () => {
  it('says what a place is and how far it is for the mode', () => {
    const pin = describePin(russellSquare, northbridge, 'walk', 'now', now)
    expect(pin.label).toBe('Park')
    expect(pin.detail).toBe('0.6 km · ~10 min walk')
  })

  it('sends a place to the maps, like its card', () => {
    const pin = describePin(russellSquare, northbridge, 'walk', 'now', now)
    expect(pin.href).toContain('google.com/maps/search')
    expect(pin.href).toContain('Russell%20Square')
  })

  it("opens an event's listing, with its price and time", () => {
    const pin = describePin(gig, northbridge, 'walk', 'now', now)
    expect(pin.href).toBe('https://example.com/brass')
    expect(pin.label).toBe('Event · Free')
    expect(pin.detail).toContain('7:30 pm')
  })

  it('colours the label like the kind on its card', () => {
    const bar: Place = { ...russellSquare, kind: 'bar' }
    expect(describePin(bar, northbridge, 'walk', 'now', now).colour).toBe(
      'var(--kind-food)',
    )
  })
})

describe('rangeBounds', () => {
  it('reaches the walk range north, south, east and west', () => {
    const [[west, south], [east, north]] = rangeBounds(northbridge, 2)
    const { lat, lon } = northbridge
    for (const edge of [
      { lat: north, lon },
      { lat: south, lon },
      { lat, lon: east },
      { lat, lon: west },
    ]) {
      expect(distanceKm(northbridge, edge)).toBeCloseTo(2, 1)
    }
  })
})
