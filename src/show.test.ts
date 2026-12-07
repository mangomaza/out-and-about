import { describe, expect, it } from 'vitest'
import type { Kind, Place } from './place.ts'
import { roundsOf } from './ranking.ts'
import { inGroup } from './show.ts'

const here = { lat: -31.95, lon: 115.86 }

// Straight north of here, since 0.009 degrees of latitude is about 1 km
const place = (kind: Kind, km: number): Place => ({
  id: `${kind}-${km}`,
  kind,
  name: `${kind} ${km} km away`,
  lat: here.lat + km * 0.009,
  lon: here.lon,
})

const park = place('park', 0.2)
const cafe1 = place('cafe', 0.3)
const cafe2 = place('cafe', 0.4)
const cafe3 = place('cafe', 0.5)
const bar1 = place('bar', 0.6)
const bar2 = place('bar', 0.7)
const iceCream = place('dessert', 0.8)
const museum = place('museum', 0.9)
const event = place('event', 1)
const everything = [
  park,
  cafe1,
  cafe2,
  cafe3,
  bar1,
  bar2,
  iceCream,
  museum,
  event,
]

describe('inGroup', () => {
  it('keeps everything for All kinds', () => {
    expect(inGroup(everything, 'all')).toEqual(everything)
  })

  it('keeps only the chosen group', () => {
    expect(inGroup(everything, 'culture')).toEqual([museum])
    expect(inGroup(everything, 'events')).toEqual([event])
    expect(inGroup(everything, 'outdoors')).toEqual([park])
  })

  it('puts restaurants with food and drink, art, zoos and aquariums with culture and markets with events', () => {
    const restaurant = place('restaurant', 1.1)
    const art = place('art', 1.2)
    const zoo = place('zoo', 1.3)
    const aquarium = place('aquarium', 1.4)
    const market = place('market', 1.5)
    const all = [restaurant, art, zoo, aquarium, market]
    expect(inGroup(all, 'food and drink')).toEqual([restaurant])
    expect(inGroup(all, 'culture')).toEqual([art, zoo, aquarium])
    expect(inGroup(all, 'events')).toEqual([market])
    expect(inGroup(all, 'outdoors')).toEqual([])
  })

  it('has no rounds for Saved, which lists the saved picks instead', () => {
    expect(inGroup(everything, 'saved')).toEqual([])
  })
})

describe('the rounds with a group chosen', () => {
  const rounds = roundsOf(inGroup(everything, 'food and drink'), here, 'walk')

  it('only has picks from that group', () => {
    expect(rounds.flat()).toHaveLength(6)
    expect(rounds.flat()).not.toContain(park)
    expect(rounds.flat()).not.toContain(museum)
  })

  it('still takes 4 a round with at most 2 of a kind, closest first', () => {
    expect(rounds[0]).toEqual([cafe1, cafe2, bar1, iceCream])
    expect(rounds[1]).toEqual([cafe3, bar2])
  })
})
