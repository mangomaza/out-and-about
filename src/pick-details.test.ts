import { describe, expect, it } from 'vitest'
import type { Event } from './event.ts'
import type { Photo, Place } from './place.ts'
import {
  appleDirectionsUrl,
  describePick,
  describeSunset,
  googleDirectionsUrl,
  googleMapsUrl,
  openFor,
  kindLabel,
  photoCredit,
  placeLabel,
  shareData,
  shareUrlFor,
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
    expect(describePick(20, 'drive')).toBe('20 km · ~39 min drive')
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

describe('placeLabel', () => {
  const sweet = (treat?: string): Place => ({
    ...kingsPark,
    kind: 'dessert',
    treat,
  })

  it('names a sweet treat by what it sells, so bubble tea is not ice cream', () => {
    expect(placeLabel(sweet('bubble tea'))).toBe('Bubble tea')
    expect(placeLabel(sweet('crêpes'))).toBe('Crêpes')
  })

  it('calls a pub a pub', () => {
    const bar: Place = { ...kingsPark, kind: 'bar' }
    expect(placeLabel({ ...bar, pub: true })).toBe('Pub')
    expect(placeLabel(bar)).toBe('Bar')
  })

  it('names a restaurant by what it serves when it says', () => {
    const restaurant = (cuisine?: string): Place => ({
      ...kingsPark,
      kind: 'restaurant',
      cuisine,
    })
    expect(placeLabel(restaurant('Thai'))).toBe('Thai')
    expect(placeLabel(restaurant('fish and chips'))).toBe('Fish and chips')
    expect(placeLabel(restaurant())).toBe('Restaurant')
  })

  it('still calls an ice cream shop ice cream, and anything else by its kind', () => {
    expect(placeLabel(sweet())).toBe('Ice cream')
    expect(placeLabel(kingsPark)).toBe('Park')
  })
})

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

describe('maps search', () => {
  it('searches Google Maps for the name and suburb', () => {
    expect(googleMapsUrl(kingsPark)).toBe(
      'https://www.google.com/maps/search/?api=1&query=Kings%20Park%2C%20West%20Perth%2C%20Western%20Australia',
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
    expect(googleDirectionsUrl(trail, 'walk')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=-31.88297,116.09215&travelmode=walking',
    )
    expect(appleDirectionsUrl(trail, 'walk')).toBe(
      'https://maps.apple.com/?daddr=-31.88297,116.09215&dirflg=w',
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

  it('searches for an event by its venue, since the event itself is not on a map', () => {
    expect(googleMapsUrl(market)).toBe(
      'https://www.google.com/maps/search/?api=1&query=Wellington%20Square%2C%20Western%20Australia',
    )
    expect(googleMapsUrl({ ...market, venue: '' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=-31.9535,115.8728',
    )
  })
})

describe('directions', () => {
  it('gets Google Maps directions to the name and suburb, the way the switch says', () => {
    expect(googleDirectionsUrl(kingsPark, 'walk')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=Kings%20Park%2C%20West%20Perth%2C%20Western%20Australia&travelmode=walking',
    )
    expect(googleDirectionsUrl(kingsPark, 'drive')).toMatch(
      /&travelmode=driving$/,
    )
  })

  it('gets directions by train or bus', () => {
    expect(googleDirectionsUrl(kingsPark, 'transit')).toMatch(
      /&travelmode=transit$/,
    )
    expect(appleDirectionsUrl(kingsPark, 'transit')).toMatch(/&dirflg=r$/)
  })

  it('gets Apple Maps directions to the same place', () => {
    expect(appleDirectionsUrl(kingsPark, 'walk')).toBe(
      'https://maps.apple.com/?daddr=Kings%20Park%2C%20West%20Perth%2C%20Western%20Australia&dirflg=w',
    )
    expect(appleDirectionsUrl(kingsPark, 'drive')).toMatch(/&dirflg=d$/)
  })

  it('goes to the position when a search could land anywhere', () => {
    const nowhere = { ...kingsPark, suburb: undefined }
    expect(googleDirectionsUrl(nowhere, 'walk')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=-31.96,115.83&travelmode=walking',
    )
    expect(appleDirectionsUrl(nowhere, 'drive')).toBe(
      'https://maps.apple.com/?daddr=-31.96,115.83&dirflg=d',
    )
  })

  it("goes to an event's venue", () => {
    expect(googleDirectionsUrl(market, 'transit')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=Wellington%20Square%2C%20Western%20Australia&travelmode=transit',
    )
  })

  it('never says where the phone is', () => {
    for (const url of [
      googleDirectionsUrl(kingsPark, 'walk'),
      appleDirectionsUrl(kingsPark, 'walk'),
    ]) {
      expect(url).not.toMatch(/origin=|saddr=/)
    }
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

  it('names the author and the licence, and says the colours are changed', () => {
    const credit = photoCredit(photo)
    expect(text(credit)).toBe('Photo: J Smith, CC BY-SA 4.0, colours changed')
    expect(links(credit)).toEqual([photo.source, photo.licenceUrl])
  })

  it('gives just the licence when there is no author', () => {
    const publicDomain = {
      ...photo,
      author: undefined,
      licence: 'Public domain',
      licenceUrl: undefined,
    }
    expect(text(photoCredit(publicDomain))).toBe(
      'Photo: Public domain, colours changed',
    )
    expect(links(photoCredit(publicDomain))).toEqual([photo.source])
  })
})

const show: Event = {
  id: 'eventfinda:1:2026-12-12T19:00',
  kind: 'event',
  name: 'Carols by Candlelight',
  start: '2026-12-12T19:00:00+08:00',
  end: '2026-12-12T21:00:00+08:00',
  allDay: false,
  venue: 'Supreme Court Gardens',
  lat: -31.957,
  lon: 115.861,
  price: 'paid',
  url: 'https://www.eventfinda.com.au/2026/carols/perth',
  source: 'eventfinda',
  credit: 'Powered by Eventfinda',
}

describe('openFor', () => {
  it('opens directions to a place, walking or driving the way the switch says', () => {
    expect(openFor(kingsPark, 'drive')).toEqual({
      href: googleDirectionsUrl(kingsPark, 'drive'),
      opens: 'Google Maps',
    })
  })

  it("opens an event's listing, or directions to its venue when it has none", () => {
    expect(openFor(show, 'walk')).toEqual({
      href: show.url,
      opens: 'its listing',
    })
    expect(openFor({ ...show, url: undefined }, 'walk')).toEqual({
      href: googleDirectionsUrl(show, 'walk'),
      opens: 'Google Maps',
    })
  })
})

describe('shareUrlFor', () => {
  it('sends a search for the place, not directions from where I am', () => {
    expect(shareUrlFor(kingsPark)).toBe(googleMapsUrl(kingsPark))
  })

  it("sends an event's listing, or a search for its venue", () => {
    expect(shareUrlFor(show)).toBe(show.url)
    expect(shareUrlFor({ ...show, url: undefined })).toBe(googleMapsUrl(show))
  })
})

describe('shareData', () => {
  it("sends the place's name with its link", () => {
    const url = googleMapsUrl(kingsPark)
    expect(shareData(kingsPark.name, url)).toEqual({
      title: 'Kings Park',
      text: 'Kings Park',
      url: 'https://www.google.com/maps/search/?api=1&query=Kings%20Park%2C%20West%20Perth%2C%20Western%20Australia',
    })
  })
})
