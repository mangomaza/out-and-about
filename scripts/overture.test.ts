import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import { overturePlaces, type OvertureRow } from './overture.ts'
import { shippedPlaces } from './places.ts'

const here = { lat: -31.9, lon: 115.9 }
const suburbs = [{ ...here, name: 'Morley' }]
const cafe: OvertureRow = {
  ...here,
  id: 'abc',
  name: 'The Bean & Co.',
  category: 'coffee_shop',
  confidence: 0.92,
  operating_status: 'open',
  datasets: ['Overture', 'meta'],
}
const osm = (metres: number, kind: Place['kind'] = 'cafe'): Place => ({
  ...here,
  lat: here.lat + metres / 111195,
  id: 'node/1',
  kind,
  name: 'Bean Co',
})

describe('Overture', () => {
  it('keeps a 0.92 café from meta with its suburb and no hours', () => {
    expect(overturePlaces([cafe], [], suburbs)).toStrictEqual([
      {
        ...here,
        name: cafe.name,
        id: 'overture/abc',
        kind: 'cafe',
        suburb: 'Morley',
      },
    ])
  })
  it.each([
    { confidence: 0.85 },
    { datasets: ['Overture', 'Foursquare'] },
    { datasets: ['foursquare'] },
    { category: 'museum' },
    { category: 'walk' },
    { operating_status: 'closed' },
    { name: 'Noodle Box Armadale' },
    { name: 'Luxa Accountants' },
    { name: 'The Hungry Jack’s Morley' },
    { name: 'City Pty. Ltd.' },
    { name: 'Perth Swim School' },
    { name: '  ' },
  ])('leaves out %j', (change) => {
    expect(overturePlaces([{ ...cafe, ...change }], [], suburbs)).toEqual([])
  })
  it('accepts 90% and a missing status when another dataset backs Foursquare', () => {
    expect(
      overturePlaces(
        [
          {
            ...cafe,
            confidence: 0.9,
            operating_status: null,
            datasets: ['Foursquare', 'Meta'],
          },
        ],
        [],
        suburbs,
      ),
    ).toHaveLength(1)
  })
  it('matches by kind and normalised name within 150 m', () => {
    expect(overturePlaces([cafe], [osm(100)], suburbs)).toEqual([])
    expect(
      overturePlaces([cafe], [osm(200), osm(50, 'bar')], suburbs),
    ).toHaveLength(1)
  })
  it('drops The Wild Fig Cafe 33 m from The Wild Fig even when another café is closer', () => {
    const row = { ...cafe, name: 'The Wild Fig Cafe' }
    const original = { ...osm(33), id: 'node/2', name: 'The Wild Fig' }
    expect(overturePlaces([row], [osm(10), original], suburbs)).toEqual([])
    expect(
      overturePlaces(
        [row],
        [
          { ...original, kind: 'bar' },
          { ...osm(200), name: 'The Wild Fig' },
        ],
        suburbs,
      ),
    ).toHaveLength(1)
  })

  it.each(['park', 'beach'] as const)(
    'uses 250 m for a %s and keeps a point outside that distance through the trim',
    (kind) => {
      const row = { ...cafe, category: kind, name: 'Bean Co' }
      expect(overturePlaces([row], [osm(200, kind)], suburbs)).toEqual([])
      const original = { ...osm(300, kind), wikidata: 'Q1' }
      const extra = overturePlaces([row], [original], suburbs)
      expect(shippedPlaces([original, ...extra])).toHaveLength(2)
    },
  )
})
