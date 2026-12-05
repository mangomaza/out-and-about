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
  suburb: 'West Perth',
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

  it('adds when a café closes', () => {
    expect(describePick(0.4, 'walk', 'open till 10 pm')).toBe(
      '0.4 km · ~6 min walk · open till 10 pm',
    )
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

  it('names the new kinds', () => {
    expect(
      (['cafe', 'dessert', 'bar', 'museum', 'gallery', 'event'] as const).map(
        kindLabel,
      ),
    ).toEqual(['Café', 'Ice cream', 'Bar', 'Museum', 'Gallery', 'Event'])
  })
})

describe('maps links', () => {
  it('searches Google Maps for the name and suburb', () => {
    expect(googleMapsUrl(kingsPark)).toBe(
      'https://www.google.com/maps/search/?api=1&query=Kings%20Park%2C%20West%20Perth%2C%20Western%20Australia',
    )
  })

  it('searches Apple Maps for the name and suburb around the place', () => {
    expect(appleMapsUrl(kingsPark)).toBe(
      'https://maps.apple.com/search?query=Kings%20Park%2C%20West%20Perth%2C%20Western%20Australia&center=-31.96,115.83',
    )
  })

  it('goes by position for a beach whose name was made up from its suburb', () => {
    const beach: Place = {
      id: 'way/2',
      kind: 'beach',
      name: 'Safety Bay Beach',
      lat: -32.31,
      lon: 115.71,
      suburb: 'Safety Bay',
      unnamed: true,
    }
    expect(googleMapsUrl(beach)).toBe(
      'https://www.google.com/maps/search/?api=1&query=-32.31,115.71',
    )
    expect(appleMapsUrl(beach)).toBe(
      'https://maps.apple.com/place?coordinate=-32.31,115.71&name=Safety%20Bay%20Beach',
    )
  })

  it('goes by position when no suburb was found', () => {
    expect(googleMapsUrl({ ...kingsPark, suburb: undefined })).toBe(
      'https://www.google.com/maps/search/?api=1&query=-31.96,115.83',
    )
  })

  it('keeps an ampersand in a name from breaking the link', () => {
    const cafe: Place = {
      ...kingsPark,
      kind: 'cafe',
      name: 'Bread & Butter',
      suburb: 'Mount Lawley',
    }
    expect(googleMapsUrl(cafe)).toBe(
      'https://www.google.com/maps/search/?api=1&query=Bread%20%26%20Butter%2C%20Mount%20Lawley%2C%20Western%20Australia',
    )
  })
})
