import { describe, expect, it } from 'vitest'
import type { Kind, Place } from './place.ts'
import { pickPlaces, roundsOf } from './ranking.ts'

const here = { lat: -31.95, lon: 115.86 }

// Straight north of here, since 0.009 degrees of latitude is about 1 km
const place = (kind: Kind, km: number): Place => ({
  id: `${kind}-${km}`,
  kind,
  name: `${kind} ${km} km away`,
  lat: here.lat + km * 0.009,
  lon: here.lon,
})

describe('pickPlaces', () => {
  const park1 = place('park', 1)
  const park2 = place('park', 2.5)
  const park3 = place('park', 3.5)
  const beach4 = place('beach', 4)
  const beach5 = place('beach', 5)
  const lookout6 = place('lookout', 6)
  const walk7 = place('walk', 7)

  it('only picks places within 2 km on a walk', () => {
    expect(pickPlaces([park1, beach4], here, 'walk', 0)).toEqual([park1])
  })

  it('reaches out to 15 km for a drive', () => {
    expect(pickPlaces([park1, beach4], here, 'drive', 0)).toEqual([
      park1,
      beach4,
    ])
  })

  it('picks the closest of each kind, closest first', () => {
    const places = [walk7, park2, lookout6, beach4, park1]
    expect(pickPlaces(places, here, 'drive', 0)).toEqual([
      park1,
      beach4,
      lookout6,
      walk7,
    ])
  })

  it('shuffles to the next closest of each kind', () => {
    const lookout8 = place('lookout', 8)
    const places = [park1, park2, beach4, beach5, lookout6, lookout8]
    expect(pickPlaces(places, here, 'drive', 1)).toEqual([
      park2,
      beach5,
      lookout8,
    ])
  })

  it('tops up to 3 with the next closest when kinds are missing', () => {
    const places = [park1, park2, park3, beach4]
    expect(pickPlaces(places, here, 'drive', 0)).toEqual([park1, park2, beach4])
  })

  it('never picks more than 2 of a kind', () => {
    const places = [park1, park2, park3]
    expect(pickPlaces(places, here, 'drive', 0)).toEqual([park1, park2])
  })

  it('starts over once every kind has run out', () => {
    const places = [park1, park2, beach4, beach5, lookout6]
    expect(pickPlaces(places, here, 'drive', 2)).toEqual([
      park1,
      beach4,
      lookout6,
    ])
  })

  it('picks nothing when nothing is in range', () => {
    expect(pickPlaces([beach4], here, 'walk', 0)).toEqual([])
  })

  it('never shows the same park twice before the rounds start over', () => {
    const park4 = place('park', 4.5)
    const parks = [park1, park2, park3, park4]
    expect(pickPlaces(parks, here, 'drive', 0)).toEqual([park1, park2])
    expect(pickPlaces(parks, here, 'drive', 1)).toEqual([park3, park4])
  })

  it('tops up from further down the line, not from places already shown', () => {
    const park4 = place('park', 4.5)
    const places = [park1, park2, park3, park4, beach4]
    expect(pickPlaces(places, here, 'drive', 1)).toEqual([park3, park4])
  })

  it('wraps back to the first round after a short last round', () => {
    const places = [park1, park2, park3]
    expect(pickPlaces(places, here, 'drive', 2)).toEqual([park1, park2])
  })
})

describe('roundsOf', () => {
  const park1 = place('park', 1)
  const park2 = place('park', 2.5)
  const park3 = place('park', 3.5)

  it('ends the rounds once every kind has run out', () => {
    expect(roundsOf([park1, park2, park3], here, 'drive')).toEqual([
      [park1, park2],
      [park3],
    ])
  })

  it('has no rounds when nothing is in range', () => {
    expect(roundsOf([place('beach', 4)], here, 'walk')).toEqual([])
  })
})
