import { describe, expect, it } from 'vitest'
import { distanceKm } from '../distance.ts'
import type { Event } from '../event.ts'
import type { Place } from '../place.ts'
import { describePin, pinTap, rangeBounds } from './pins.ts'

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

  it('gives directions the way the switch says, like the deck', () => {
    const walk = describePin(russellSquare, northbridge, 'walk', 'now', now)
    expect(walk.href).toContain('google.com/maps/dir/')
    expect(walk.href).toContain('Russell%20Square')
    expect(walk.href).toContain('travelmode=walking')
    expect(walk.opens).toBe('Google Maps')
    const drive = describePin(russellSquare, northbridge, 'drive', 'now', now)
    expect(drive.href).toContain('travelmode=driving')
  })

  it('has train and bus directions too', () => {
    const pin = describePin(russellSquare, northbridge, 'walk', 'now', now)
    expect(pin.transit).toContain('travelmode=transit')
    expect(pin.transit).toContain('Russell%20Square')
  })

  it("opens an event's listing, with its price and time", () => {
    const pin = describePin(gig, northbridge, 'walk', 'now', now)
    expect(pin.href).toBe('https://example.com/brass')
    expect(pin.opens).toBe('its listing')
    expect(pin.label).toBe('Event · Free')
    expect(pin.detail).toContain('7:30 pm')
  })

  it('says what a sweet treat sells, like on its card', () => {
    const doughnuts: Place = {
      ...russellSquare,
      kind: 'dessert',
      treat: 'doughnuts',
    }
    expect(describePin(doughnuts, northbridge, 'walk', 'now', now).label).toBe(
      'Doughnuts',
    )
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

describe('pinTap', () => {
  const group = {
    geometry: { type: 'Point' as const, coordinates: [115.86, -31.94] },
    properties: { cluster_id: 12, point_count: 8 },
  }
  const pin = {
    geometry: { type: 'Point' as const, coordinates: [115.85, -31.95] },
    properties: { id: 'way/2' },
  }
  const gap = ([lon]: [number, number]) => Math.abs(lon - 115.85)

  it('finds the group and its centre when tapped', () => {
    expect(pinTap([group], gap)).toEqual({
      type: 'cluster',
      id: 12,
      center: [115.86, -31.94],
    })
  })

  it('finds the pin when tapped', () => {
    expect(pinTap([pin], gap)).toEqual({ type: 'pin', id: 'way/2' })
  })

  it('picks the closest when a group and a pin are under the finger', () => {
    expect(pinTap([group, pin], gap)).toEqual({ type: 'pin', id: 'way/2' })
    expect(
      pinTap([pin, group], ([lon]) => Math.abs(lon - 115.86)),
    ).toMatchObject({
      type: 'cluster',
      id: 12,
    })
  })

  it('finds nothing when the tap misses', () => {
    expect(pinTap([], gap)).toBeUndefined()
  })
})
