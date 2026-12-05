import { describe, expect, it } from 'vitest'
import type { Place } from './place.ts'
import { appleMapsUrl, describePick, googleMapsUrl } from './pick-details.ts'

const kingsPark: Place = {
  id: 'way/1',
  kind: 'park',
  name: 'Kings Park',
  lat: -31.96,
  lon: 115.83,
}

describe('describePick', () => {
  it('describes a park 1.4 km away on foot', () => {
    expect(describePick('park', 1.4, 'walk')).toBe(
      'Park · 1.4 km · ~22 min walk',
    )
  })

  it('rounds a long drive to whole kilometres', () => {
    expect(describePick('beach', 12.3, 'drive')).toBe(
      'Beach · 12 km · ~24 min drive',
    )
  })

  it('never says less than a minute', () => {
    expect(describePick('walk', 0.05, 'drive')).toBe(
      'Walking trail · 0.1 km · ~1 min drive',
    )
  })
})

describe('describePick near the edges', () => {
  it('shows just under 10 km as 10 km', () => {
    expect(describePick('beach', 9.97, 'drive')).toBe(
      'Beach · 10 km · ~19 min drive',
    )
  })

  it('says here when you are standing in it', () => {
    expect(describePick('park', 0.02, 'walk')).toBe('Park · here')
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
