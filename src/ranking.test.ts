import { describe, expect, it } from 'vitest'
import type { Event } from './event.ts'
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
    const walk9 = place('walk', 9)
    const places = [park1, park2, beach4, beach5, lookout6, lookout8]
    expect(pickPlaces([...places, walk7, walk9], here, 'drive', 1)).toEqual([
      park2,
      beach5,
      lookout8,
      walk9,
    ])
  })

  it('fills a round up to 4 with the next of each kind in turn', () => {
    const places = [park1, park2, park3, beach4, beach5, lookout6]
    expect(pickPlaces(places, here, 'drive', 0)).toEqual([
      park1,
      park2,
      beach4,
      lookout6,
    ])
  })

  it('stops short of 4 rather than show a third of a kind', () => {
    const places = [park1, park2, park3, beach4]
    expect(pickPlaces(places, here, 'drive', 0)).toEqual([park1, park2, beach4])
  })

  it('never picks more than 2 of a kind', () => {
    const places = [park1, park2, park3]
    expect(pickPlaces(places, here, 'drive', 0)).toEqual([park1, park2])
  })

  it('starts over once every kind has run out', () => {
    const places = [park1, park2, beach4, beach5, lookout6]
    expect(pickPlaces(places, here, 'drive', 1)).toEqual([beach5])
    expect(pickPlaces(places, here, 'drive', 2)).toEqual([
      park1,
      park2,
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

describe('pickPlaces across groups', () => {
  const park1 = place('park', 1)
  const park2 = place('park', 2.5)
  const beach4 = place('beach', 4)
  const cafe6 = place('cafe', 6)
  const museum8 = place('museum', 8)

  it('gives every group a slot before any group gets a second', () => {
    const places = [park1, park2, beach4, cafe6, museum8]
    expect(pickPlaces(places, here, 'drive', 0)).toEqual([
      park1,
      beach4,
      cafe6,
      museum8,
    ])
  })

  it('keeps an outdoor place in the round when cafés and bars are closer', () => {
    const nearby = [
      place('cafe', 0.1),
      place('cafe', 0.2),
      place('bar', 0.3),
      place('bar', 0.4),
      place('dessert', 0.5),
    ]
    const park = place('park', 1.9)
    expect(pickPlaces([...nearby, park], here, 'walk', 0)).toContain(park)
  })

  it('takes turns between kinds inside a group, so a far bar comes before a second café', () => {
    const cafes = [place('cafe', 0.1), place('cafe', 0.2), place('cafe', 0.3)]
    const bar = place('bar', 1.5)
    const dessert = place('dessert', 1.8)
    expect(pickPlaces([...cafes, bar, dessert], here, 'walk', 0)).toEqual([
      cafes[0],
      cafes[1],
      bar,
      dessert,
    ])
  })

  it('gives events a slot of their own', () => {
    const event: Event = {
      id: 'event-3',
      kind: 'event',
      name: 'Twilight market',
      start: '2026-12-12T17:00:00+08:00',
      end: '2026-12-12T21:00:00+08:00',
      allDay: false,
      venue: 'Forrest Place',
      lat: here.lat + 3 * 0.009,
      lon: here.lon,
      price: 'free',
      source: 'test',
      credit: '',
    }
    expect(
      pickPlaces([park1, park2, cafe6, museum8, event], here, 'drive', 0),
    ).toEqual([park1, event, cafe6, museum8])
  })

  it('shows every place in range once before it starts over', () => {
    const places = [
      ...[0.2, 0.5, 0.9, 1.3, 1.7].map((km) => place('park', km)),
      ...[0.3, 1.1].map((km) => place('beach', km)),
      place('lookout', 1.6),
      ...[0.1, 0.4, 0.6, 0.8, 1.2].map((km) => place('cafe', km)),
      ...[0.7, 1.4].map((km) => place('bar', km)),
      place('gallery', 1.9),
    ]
    const shown = roundsOf(places, here, 'walk').flat()
    expect(shown).toHaveLength(places.length)
    expect(new Set(shown).size).toBe(places.length)
  })
})

describe('pickPlaces before sunset', () => {
  const sunsetSoon = 'sunset'
  const cafe = place('cafe', 0.1)
  const museum = place('museum', 0.2)
  const park = place('park', 0.3)
  const walk = place('walk', 0.4)
  const lookout = place('lookout', 1.2)
  const beach = place('beach', 1.5)
  const market: Event = {
    id: 'event-0.6',
    kind: 'event',
    name: 'Twilight market',
    start: '2026-12-06T17:00:00+08:00',
    end: '2026-12-06T21:00:00+08:00',
    allDay: false,
    venue: 'Forrest Place',
    lat: here.lat + 0.6 * 0.009,
    lon: here.lon,
    price: 'free',
    source: 'test',
    credit: '',
  }

  // A café, a museum and an event take three of the four slots, so outdoors only gets one
  it('puts the beach first an hour before sunset', () => {
    const places = [cafe, museum, park, beach, market]
    expect(pickPlaces(places, here, 'walk', 0, sunsetSoon)).toEqual([
      beach,
      cafe,
      museum,
      market,
    ])
  })

  it('gives the slot to the closer park the rest of the day', () => {
    const places = [cafe, museum, park, beach, market]
    expect(pickPlaces(places, here, 'walk', 0)).toEqual([
      cafe,
      museum,
      park,
      market,
    ])
  })

  it('takes the closer of a lookout and a beach first', () => {
    const places = [cafe, museum, park, beach, lookout, market]
    expect(pickPlaces(places, here, 'walk', 0, sunsetSoon)).toContain(lookout)
    expect(pickPlaces(places, here, 'walk', 1, sunsetSoon)).toContain(beach)
  })

  it('leaves the park and the walk for the next round', () => {
    const places = [cafe, museum, park, walk, lookout, beach]
    expect(pickPlaces(places, here, 'walk', 0, sunsetSoon)).toEqual([
      lookout,
      beach,
      cafe,
      museum,
    ])
    expect(pickPlaces(places, here, 'walk', 1, sunsetSoon)).toEqual([
      park,
      walk,
    ])
  })

  it('still lets the kinds take turns, so three beaches never push the park out', () => {
    const beaches = [0.5, 0.6, 0.7].map((km) => place('beach', km))
    expect(pickPlaces([park, ...beaches], here, 'walk', 0, sunsetSoon)).toEqual(
      [beaches[0], beaches[1], park],
    )
  })
})

describe('pickPlaces after dark', () => {
  const park = place('park', 0.1)
  const art = place('art', 0.15)
  const cafe = place('cafe', 0.4)
  const bar = place('bar', 0.6)
  const museum = place('museum', 0.8)

  it('puts the park under the bar and the café, even though it is closer', () => {
    expect(pickPlaces([park, cafe, bar], here, 'walk', 0, 'dark')).toEqual([
      cafe,
      bar,
      park,
    ])
  })

  it('gives a spare slot to a bar before a second outdoor place', () => {
    expect(
      pickPlaces([park, art, cafe, bar, museum], here, 'walk', 0, 'dark'),
    ).toEqual([cafe, bar, museum, park])
  })
})

describe('pickPlaces in the rain', () => {
  const wet = 'wet'
  const park = place('park', 0.1)
  const beach = place('beach', 0.2)
  const cafe = place('cafe', 0.4)
  const bar = place('bar', 0.6)
  const museum = place('museum', 0.8)
  const market: Event = {
    id: 'event-0.3',
    kind: 'event',
    name: 'Twilight market',
    start: '2026-12-11T17:00:00+08:00',
    end: '2026-12-11T21:00:00+08:00',
    allDay: false,
    venue: 'Forrest Place',
    lat: here.lat + 0.3 * 0.009,
    lon: here.lon,
    price: 'free',
    source: 'test',
    credit: '',
  }

  it('puts the park under the café and the museum, even though it is closer', () => {
    expect(pickPlaces([park, cafe, museum], here, 'walk', 0, wet)).toEqual([
      cafe,
      museum,
      park,
    ])
  })

  it('leaves an event where its distance puts it, since it might be inside', () => {
    expect(
      pickPlaces([park, cafe, museum, market], here, 'walk', 0, wet),
    ).toEqual([market, cafe, museum, park])
  })

  it('gives a spare slot to a bar before a second outdoor place', () => {
    const places = [park, beach, cafe, bar, museum]
    expect(pickPlaces(places, here, 'walk', 0, wet)).toEqual([
      cafe,
      bar,
      museum,
      park,
    ])
    expect(pickPlaces(places, here, 'walk', 0)).toEqual([
      park,
      beach,
      cafe,
      museum,
    ])
  })
})

describe('pickPlaces in the rain, with the new kinds', () => {
  const art = place('art', 0.1)
  const zoo = place('zoo', 0.2)
  const aquarium = place('aquarium', 0.3)
  const museum = place('museum', 0.4)
  const market = place('market', 0.5)
  const event = place('event', 0.6)

  it('puts public art and the zoo under the aquarium and the museum', () => {
    const [first] = roundsOf([art, zoo, aquarium, museum], here, 'walk', 'wet')
    expect(first).toEqual([aquarium, museum, art, zoo])
  })

  it('puts a market under an event, since most are stalls out in the open', () => {
    expect(roundsOf([market, event], here, 'walk', 'wet', true)[0]).toEqual([
      event,
      market,
    ])
  })
})

describe('pickPlaces on a hot afternoon', () => {
  const hot = 'hot'
  const cafe = place('cafe', 0.1)
  const park = place('park', 0.2)
  const gallery = place('gallery', 0.9)
  const beach = place('beach', 1.4)
  const market: Event = {
    id: 'event-0.5',
    kind: 'event',
    name: 'Twilight market',
    start: '2026-12-11T17:00:00+08:00',
    end: '2026-12-11T21:00:00+08:00',
    allDay: false,
    venue: 'Forrest Place',
    lat: here.lat + 0.5 * 0.009,
    lon: here.lon,
    price: 'free',
    source: 'test',
    credit: '',
  }
  // One slot a group, so outdoors only gets one
  const places = [cafe, park, gallery, beach, market]

  it('gives the outdoors slot to the beach over a closer park', () => {
    expect(pickPlaces(places, here, 'walk', 0)).toContain(park)
    expect(pickPlaces(places, here, 'walk', 0, hot)).toContain(beach)
    expect(pickPlaces(places, here, 'walk', 0, hot)).not.toContain(park)
  })

  it('counts the aquarium as cool like a gallery, and public art and the zoo as not', () => {
    const art = place('art', 0.1)
    const zoo = place('zoo', 0.2)
    const aquarium = place('aquarium', 0.9)
    expect(roundsOf([art, zoo, aquarium], here, 'walk', hot, true)[0]).toEqual([
      aquarium,
      art,
      zoo,
    ])
  })

  it('puts the beach on top, then the gallery, then the rest closest first', () => {
    expect(pickPlaces(places, here, 'walk', 0, hot)).toEqual([
      beach,
      gallery,
      cafe,
      market,
    ])
  })
})

describe('pickPlaces in mild weather', () => {
  it('gives the same rounds as before the weather came in', () => {
    const places = [
      ...[0.2, 0.5, 0.9].map((km) => place('park', km)),
      place('beach', 1.1),
      place('walk', 1.3),
      ...[0.1, 0.4].map((km) => place('cafe', km)),
      place('museum', 1.9),
    ]
    expect(roundsOf(places, here, 'walk', 'usual')).toEqual(
      roundsOf(places, here, 'walk'),
    )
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

  it('fills a round with one kind when the select narrows it to one group', () => {
    const events = [1, 2, 3, 4, 5].map((km) => place('event', km))
    expect(roundsOf(events, here, 'drive', 'usual', true)).toEqual([
      events.slice(0, 4),
      events.slice(4),
    ])
  })

  it('still mixes the kinds in a group before filling up', () => {
    const cafes = [1, 2, 3].map((km) => place('cafe', km))
    const bar = place('bar', 5)
    expect(roundsOf([...cafes, bar], here, 'drive', 'usual', true)).toEqual([
      [cafes[0], cafes[1], cafes[2], bar],
    ])
  })

  describe('with a test for what starts later', () => {
    const at = (name: string, km: number, later: boolean): Event => ({
      id: name,
      kind: 'event',
      name,
      start: later ? '2026-12-12T16:00:00+08:00' : '2026-12-12T10:00:00+08:00',
      end: '2026-12-12T21:00:00+08:00',
      allDay: false,
      venue: name,
      lat: here.lat + km * 0.009,
      lon: here.lon,
      price: 'free',
      source: 'test',
      credit: '',
    })
    const isLater = (pick: { start?: string }) =>
      pick.start === '2026-12-12T16:00:00+08:00'

    it('puts an event that starts later under a place you can go to now, even when it is closer', () => {
      const market = at('Twilight market', 0.3, true)
      const park = place('park', 1.5)
      expect(
        roundsOf([market, park], here, 'walk', 'usual', false, isLater)[0],
      ).toEqual([park, market])
    })

    it("gives the events' slots to ones on now before closer ones later", () => {
      const later1 = at('later 1', 1, true)
      const later2 = at('later 2', 2, true)
      const onNow = at('on now', 5, false)
      expect(
        roundsOf(
          [later1, later2, onNow],
          here,
          'drive',
          'usual',
          false,
          isLater,
        )[0],
      ).toEqual([onNow, later1])
    })
  })
})

it('takes cafés with real hours before closer ones with only the usual window, closest first in each set', () => {
  const listed: Place = {
    ...place('cafe', 1.5),
    hours: [[[420, 900]], [], [], [], [], [], []],
  }
  const near = place('cafe', 0.2)
  const far = place('cafe', 0.5)
  for (const oneGroup of [true, false]) {
    expect(
      roundsOf([far, near, listed], here, 'walk', 'usual', oneGroup).flat(),
    ).toEqual([listed, near, far])
  }
})
