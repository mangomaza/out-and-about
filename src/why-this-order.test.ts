import { describe, expect, it } from 'vitest'
import type { Kind, Place } from './place.ts'
import { roundsOf, type Conditions } from './ranking.ts'
import { describeOrder } from './why-this-order.ts'

const here = { lat: -31.95, lon: 115.86 }
const sunset = new Date('2026-12-11T19:12:00+08:00')

// Straight north of here, since 0.009 degrees of latitude is about 1 km
const place = (kind: Kind, km: number): Place => ({
  id: `${kind}-${km}`,
  kind,
  name: `${kind} ${km} km away`,
  lat: here.lat + km * 0.009,
  lon: here.lon,
})

// The line for a round the way the ranking really makes it
function lineFor(places: Place[], conditions: Conditions, round = 0): string {
  const rounds = roundsOf(places, here, 'walk', conditions)
  const kinds = rounds[round % rounds.length].map(({ kind }) => kind)
  return describeOrder(kinds, conditions, round % rounds.length, sunset)
}

describe('describeOrder', () => {
  const park = place('park', 0.1)
  const park2 = place('park', 0.3)
  const cafe = place('cafe', 0.4)
  const cafe2 = place('cafe', 0.5)
  const museum = place('museum', 0.8)
  const beach = place('beach', 1.4)

  it('says closest first, and that the kinds take turns when there are a few', () => {
    expect(lineFor([park, cafe, museum], 'usual')).toBe(
      'A mix of kinds, closest first',
    )
    expect(lineFor([park, park2], 'usual')).toBe('Closest first')
  })

  it('says the next of each kind after a Shuffle', () => {
    const places = [park, park2, cafe, cafe2, museum, place('museum', 1)]
    expect(lineFor(places, 'usual', 1)).toBe(
      'The next of each kind, closest first',
    )
    const parks = [1, 2, 3].map((km) => place('park', km / 10))
    expect(lineFor(parks, 'usual', 1)).toBe('The next closest')
  })

  it('gives the sunset time when the sunset put a beach or lookout up top', () => {
    expect(lineFor([park, cafe, beach], 'sunset')).toBe(
      'Closest first, with sunset spots up top since the sun sets at 7:12 pm',
    )
  })

  it("doesn't mention the sunset when there's no beach or lookout to put up top", () => {
    expect(lineFor([park, cafe, museum], 'sunset')).toBe(
      'A mix of kinds, closest first',
    )
  })

  it('says the outdoor spots went last in the rain', () => {
    expect(lineFor([park, cafe, museum], 'wet')).toBe(
      "Rain's likely, so outdoor spots go last",
    )
  })

  it('says the outdoor spots went last in the dark', () => {
    expect(lineFor([park, cafe, museum], 'dark')).toBe(
      "It's dark, so outdoor spots go last",
    )
  })

  it("doesn't mention the dark when everything's outdoors", () => {
    expect(lineFor([park, place('beach', 0.5)], 'dark')).toBe(
      'A mix of kinds, closest first',
    )
  })

  it('counts public art, the zoo and markets as outdoors in the rain', () => {
    const art = place('art', 0.2)
    const zoo = place('zoo', 0.6)
    const market = place('market', 0.7)
    expect(lineFor([art, cafe, museum], 'wet')).toBe(
      "Rain's likely, so outdoor spots go last",
    )
    expect(lineFor([art, zoo, market], 'wet')).toBe(
      'A mix of kinds, closest first',
    )
  })

  it("doesn't mention the rain when every pick is outdoors or none are", () => {
    expect(lineFor([park, park2], 'wet')).toBe('Closest first')
    expect(lineFor([cafe, museum], 'wet')).toBe('A mix of kinds, closest first')
  })

  it('says the beach and then the museum go first on a hot day', () => {
    expect(lineFor([cafe, park, museum, beach], 'hot')).toBe(
      "It's a hot one, so the beach goes first, then the museum",
    )
    expect(lineFor([cafe, beach], 'hot')).toBe(
      "It's a hot one, so the beach goes first",
    )
    expect(lineFor([cafe, museum], 'hot')).toBe(
      "It's a hot one, so the museum goes first",
    )
  })

  it('names what went up for the cool, the aquarium included', () => {
    const aquarium = place('aquarium', 0.9)
    const gallery = place('gallery', 1.1)
    expect(lineFor([cafe, park, aquarium], 'hot')).toBe(
      "It's a hot one, so the aquarium goes first",
    )
    expect(lineFor([cafe, beach, aquarium], 'hot')).toBe(
      "It's a hot one, so the beach goes first, then the aquarium",
    )
    expect(lineFor([cafe, museum, gallery], 'hot')).toBe(
      "It's a hot one, so the museum and the gallery go first",
    )
    expect(
      lineFor(
        [cafe, museum, place('museum', 1.2), place('beach', 1.6), beach],
        'hot',
      ),
    ).toBe("It's a hot one, so beaches go first, then the museum")
  })

  it("doesn't mention the heat when it changed nothing about the order", () => {
    expect(lineFor([cafe, cafe2], 'hot')).toBe('Closest first')
  })
})
