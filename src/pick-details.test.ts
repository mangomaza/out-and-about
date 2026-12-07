import { describe, expect, it } from 'vitest'
import type { Event } from './event.ts'
import type { Photo, Place } from './place.ts'
import {
  appleMapsUrl,
  describePick,
  describeShown,
  describeSunset,
  googleMapsUrl,
  kindLabel,
  photoCredit,
  shareData,
  type CreditPart,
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

describe('describeSunset', () => {
  const sunset = new Date('2026-12-06T19:12:00+08:00')

  it("puts the sunset time on a lookout's card", () => {
    expect(describePick(0.5, 'walk', describeSunset('lookout', sunset))).toBe(
      '0.5 km · ~8 min walk · sunset 7:12 pm',
    )
  })

  it("leaves a park's card as it is", () => {
    expect(describePick(0.5, 'walk', describeSunset('park', sunset))).toBe(
      '0.5 km · ~8 min walk',
    )
  })

  it('says nothing on a beach when the sunset is not coming up', () => {
    expect(describeSunset('beach', undefined)).toBeUndefined()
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

  it("goes to a walking trail's start rather than searching for its name", () => {
    const trail: Place = {
      id: 'relation/3',
      kind: 'walk',
      name: "Eagle's View Walk Trail",
      lat: -31.8654,
      lon: 116.08663,
      suburb: 'Kalamunda',
      walk: { km: 15, loop: true, start: [-31.88297, 116.09215] },
    }
    expect(googleMapsUrl(trail)).toBe(
      'https://www.google.com/maps/search/?api=1&query=-31.88297,116.09215',
    )
    expect(appleMapsUrl(trail)).toBe(
      "https://maps.apple.com/place?coordinate=-31.88297,116.09215&name=Eagle's%20View%20Walk%20Trail",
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

describe('maps links for an event', () => {
  const market: Event = {
    id: 'test:1',
    kind: 'event',
    name: 'Latin Market',
    start: '2026-12-13T00:00:00+08:00',
    end: '2026-12-14T00:00:00+08:00',
    allDay: true,
    venue: 'Wellington Square',
    lat: -31.9535,
    lon: 115.8728,
    price: 'unknown',
    source: 'test',
    credit: 'Test data',
  }

  it('searches for the venue, since the event itself is not on a map', () => {
    expect(googleMapsUrl(market)).toBe(
      'https://www.google.com/maps/search/?api=1&query=Wellington%20Square%2C%20Western%20Australia',
    )
    expect(appleMapsUrl(market)).toBe(
      'https://maps.apple.com/search?query=Wellington%20Square%2C%20Western%20Australia&center=-31.9535,115.8728',
    )
  })

  it('goes by position when there is no venue', () => {
    expect(googleMapsUrl({ ...market, venue: '' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=-31.9535,115.8728',
    )
  })
})

describe('photoCredit', () => {
  const photo: Photo = {
    src: 'photos/abc-960.jpg',
    width: 960,
    height: 640,
    author: 'J Smith',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Kings_Park.jpg',
  }
  const text = (parts: CreditPart[]) =>
    parts.map((part) => (typeof part === 'string' ? part : part.text)).join('')
  const links = (parts: CreditPart[]) =>
    parts.flatMap((part) => (typeof part === 'string' ? [] : [part.href]))

  it('names the author and the licence', () => {
    const credit = photoCredit(photo)
    expect(text(credit)).toBe('Photo: J Smith, CC BY-SA 4.0')
    expect(links(credit)).toEqual([photo.source, photo.licenceUrl])
  })

  it('gives just the licence when there is no author', () => {
    const publicDomain = {
      ...photo,
      author: undefined,
      licence: 'Public domain',
      licenceUrl: undefined,
    }
    expect(text(photoCredit(publicDomain))).toBe('Photo: Public domain')
    expect(links(photoCredit(publicDomain))).toEqual([photo.source])
  })
})

describe('shareData', () => {
  it("sends the place's name with the link its card opens", () => {
    const url = googleMapsUrl(kingsPark)
    expect(shareData(kingsPark.name, url)).toEqual({
      title: 'Kings Park',
      text: 'Kings Park',
      url: 'https://www.google.com/maps/search/?api=1&query=Kings%20Park%2C%20West%20Perth%2C%20Western%20Australia',
    })
  })
})

describe('describeShown', () => {
  it('reads out the names on the screen in a short line', () => {
    expect(
      describeShown(['Cottesloe Beach', 'Civic Gardens', 'Freshwaters']),
    ).toBe('Showing Cottesloe Beach, Civic Gardens and Freshwaters.')
  })

  it('reads out a single pick on its own', () => {
    expect(describeShown(['Kings Park'])).toBe('Showing Kings Park.')
  })
})
