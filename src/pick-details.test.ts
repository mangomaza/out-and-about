import { describe, expect, it } from 'vitest'
import type { Place } from './place.ts'
import {
  appleMapsUrl,
  describePick,
  googleMapsUrl,
  kindLabel,
} from './pick-details.ts'

const kingsPark: Place = {
  id: 'way/1',
  kind: 'park',
  name: 'Kings Park',
  lat: -31.96,
  lon: 115.83,
}

describe('describePick', () => {
  it('describes a park 1.4 km away on foot', () => {
    expect(describePick(1.4, 'walk')).toBe('1.4 km · ~22 min walk')
  })

  it('rounds a long drive to whole kilometres', () => {
    expect(describePick(12.3, 'drive')).toBe('12 km · ~24 min drive')
  })

  it('never says less than a minute', () => {
    expect(describePick(0.05, 'drive')).toBe('0.1 km · ~1 min drive')
  })
})

describe('describePick near the edges', () => {
  it('shows just under 10 km as 10 km', () => {
    expect(describePick(9.97, 'drive')).toBe('10 km · ~19 min drive')
  })

  it('says here when you are standing in it', () => {
    expect(describePick(0.02, 'walk')).toBe('here')
  })
})

describe('kindLabel', () => {
  it('calls a walk a walking trail, so it is not mixed up with Walk mode', () => {
    expect(kindLabel('walk')).toBe('Walking trail')
  })
})

describe('maps links', () => {
  it('opens Google Maps at the place', () => {
    expect(googleMapsUrl(kingsPark)).toBe(
      'https://www.google.com/maps/search/?api=1&query=-31.96,115.83',
    )
  })

  it('opens Apple Maps at the place with its name on the pin', () => {
    expect(appleMapsUrl(kingsPark)).toBe(
      'https://maps.apple.com/?ll=-31.96,115.83&q=Kings%20Park',
    )
  })
})
