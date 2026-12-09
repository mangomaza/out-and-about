import { describe, expect, it } from 'vitest'
import type { Event } from '../src/event.ts'
import {
  collectEvents,
  countBySource,
  outOfCapitals,
  sameName,
  similarNames,
  upcomingEvents,
  withoutDuplicates,
  type EventSource,
} from './events.ts'

function event(id: string, start: string, end: string): Event {
  return {
    id,
    kind: 'event',
    name: id,
    start,
    end,
    allDay: false,
    venue: 'Wellington Square',
    lat: -31.956,
    lon: 115.873,
    price: 'unknown',
    source: 'test',
    credit: 'Test data',
  }
}

const now = new Date('2026-12-06T09:00:00+08:00')

describe('upcomingEvents', () => {
  it('drops events that have ended and keeps ones that are on now', () => {
    const ended = event(
      'ended',
      '2026-12-05T10:00:00+08:00',
      '2026-12-06T08:00:00+08:00',
    )
    const onNow = event(
      'on now',
      '2026-12-06T08:00:00+08:00',
      '2026-12-06T12:00:00+08:00',
    )
    expect(upcomingEvents([ended, onNow], now).map(({ id }) => id)).toEqual([
      'on now',
    ])
  })

  it('only keeps the next 10 days', () => {
    const inNine = event(
      'nine days',
      '2026-12-15T10:00:00+08:00',
      '2026-12-15T12:00:00+08:00',
    )
    const inEleven = event(
      'eleven days',
      '2026-12-17T10:00:00+08:00',
      '2026-12-17T12:00:00+08:00',
    )
    expect(upcomingEvents([inNine, inEleven], now).map(({ id }) => id)).toEqual(
      ['nine days'],
    )
  })

  it('drops events with no position', () => {
    const nowhere = {
      ...event(
        'nowhere',
        '2026-12-06T10:00:00+08:00',
        '2026-12-06T12:00:00+08:00',
      ),
      lat: Number.NaN,
    }
    expect(upcomingEvents([nowhere], now)).toEqual([])
  })

  it('puts the soonest first', () => {
    const later = event(
      'later',
      '2026-12-08T10:00:00+08:00',
      '2026-12-08T12:00:00+08:00',
    )
    const sooner = event(
      'sooner',
      '2026-12-07T10:00:00+08:00',
      '2026-12-07T12:00:00+08:00',
    )
    expect(upcomingEvents([later, sooner], now).map(({ id }) => id)).toEqual([
      'sooner',
      'later',
    ])
  })
})

describe('collectEvents', () => {
  const working: EventSource = {
    name: 'Working',
    fetchEvents: async () => [
      event('market', '2026-12-06T10:00:00+08:00', '2026-12-06T14:00:00+08:00'),
    ],
  }
  const broken: EventSource = {
    name: 'Broken',
    fetchEvents: () => Promise.reject(new Error('answered 503 Unavailable')),
  }

  it("keeps the other sources' events when one fails, and says which", async () => {
    const result = await collectEvents([broken, working], fetch, now)
    expect(result.events.map(({ id }) => id)).toEqual(['market'])
    expect(result.failures).toEqual([
      { source: 'Broken', reason: 'answered 503 Unavailable' },
    ])
  })

  it('counts by reader even when event IDs differ and a reader is empty', async () => {
    const empty: EventSource = { name: 'Empty', fetchEvents: async () => [] }
    const result = await collectEvents([working, empty, broken], fetch, now)
    expect(result.events[0].source).not.toBe(working.name)
    expect(result.counts).toEqual({ Working: 1, Empty: 0, Broken: 0 })
  })

  it('gives an empty list when every source fails', async () => {
    const result = await collectEvents([broken], fetch, now)
    expect(result.events).toEqual([])
    expect(result.failures).toHaveLength(1)
  })

  it('takes a name out of capitals as it comes in', async () => {
    const shouting: EventSource = {
      name: 'Visit Perth',
      fetchEvents: async () => [
        {
          ...event(
            'film',
            '2026-12-06T18:30:00+08:00',
            '2026-12-06T20:00:00+08:00',
          ),
          name: 'FREE FESTIVE FLICKS FOR KIDS | ABOMINABLE',
        },
      ],
    }
    const result = await collectEvents([shouting], fetch, now)
    expect(result.events.map(({ name }) => name)).toEqual([
      'Free Festive Flicks for Kids | Abominable',
    ])
  })
})

describe('outOfCapitals', () => {
  it('turns a name in nothing but capitals into title case', () => {
    expect(outOfCapitals('FREE FESTIVE FLICKS FOR KIDS | ABOMINABLE')).toBe(
      'Free Festive Flicks for Kids | Abominable',
    )
    expect(outOfCapitals('12 FILMS HEART')).toBe('12 Films Heart')
  })

  it('keeps the acronyms that turn up in event names', () => {
    expect(outOfCapitals('16 DAYS IN WA DRUMMING CIRCLE')).toBe(
      '16 Days in WA Drumming Circle',
    )
    expect(outOfCapitals('SUNDAY MUSIC AT WFAC: BLAK CHRISTMAS')).toBe(
      'Sunday Music at WFAC: Blak Christmas',
    )
    expect(outOfCapitals('RPYC CRAWLEY CHRISTMAS MARKETS (ECU)')).toBe(
      'RPYC Crawley Christmas Markets (ECU)',
    )
  })

  it('keeps AFL and a word with a number in it, like a show called LIGHTBOX27', () => {
    expect(outOfCapitals('AFL GRAND FINAL LIVE SITE')).toBe(
      'AFL Grand Final Live Site',
    )
    expect(outOfCapitals('LIGHTBOX27 IN 3D')).toBe('LIGHTBOX27 in 3D')
  })

  it('starts each part of the name with a capital, even a small word', () => {
    expect(outOfCapitals('FESTIVE FLICKS | THE GRINCH')).toBe(
      'Festive Flicks | The Grinch',
    )
    expect(outOfCapitals('THE GRINCH: A MUSICAL')).toBe('The Grinch: A Musical')
  })

  it('leaves a name with any lower case as the source wrote it', () => {
    expect(outOfCapitals('Return of the GODZ')).toBe('Return of the GODZ')
    expect(outOfCapitals('PIAZZA Walls x NO MORE BLANK WALLS')).toBe(
      'PIAZZA Walls x NO MORE BLANK WALLS',
    )
  })
})

describe('withoutDuplicates', () => {
  // A permit for the whole of Sunday at Wellington Square
  const permit: Event = {
    ...event(
      'city-of-perth:EV-2026/412:2026-12-13',
      '2026-12-13T00:00:00+08:00',
      '2026-12-14T00:00:00+08:00',
    ),
    name: 'Latin Market',
    allDay: true,
    source: 'city-of-perth',
  }
  // Eventfinda's listing, pinned about 110 m away on the other side of the square
  const listing: Event = {
    ...event(
      'eventfinda:401122:2026-12-13T10:00',
      '2026-12-13T10:00:00+08:00',
      '2026-12-13T16:00:00+08:00',
    ),
    name: 'Perth Latin Market 2026',
    lat: -31.957,
    lon: 115.873,
    source: 'eventfinda',
    url: 'https://www.eventfinda.com.au/2026/perth-latin-market/perth',
  }

  it("keeps Eventfinda's copy of the same event on the same day in the same spot", () => {
    expect(withoutDuplicates([permit, listing])).toEqual([listing])
  })

  it('only drops the days Eventfinda lists, and keeps the rest of the permit', () => {
    // The permit's for Saturday and Sunday, and Eventfinda only lists the Saturday
    const weekend: Event = {
      ...permit,
      name: 'Perth Latin Market',
      start: '2026-12-12T00:00:00+08:00',
      end: '2026-12-14T00:00:00+08:00',
      id: 'city-of-perth:EV-2026/412:2026-12-12',
      onUntil: '2026-12-13',
    }
    const saturday: Event = {
      ...listing,
      name: 'Latin Market',
      start: '2026-12-12T11:00:00+08:00',
      end: '2026-12-12T17:00:00+08:00',
    }
    expect(withoutDuplicates([weekend, saturday])).toEqual([
      {
        ...weekend,
        id: 'city-of-perth:EV-2026/412:2026-12-12:2026-12-13',
        start: '2026-12-13T00:00:00+08:00',
        end: '2026-12-14T00:00:00+08:00',
      },
      saturday,
    ])
  })

  it('splits a permit around a listed day in the middle', () => {
    const threeDays: Event = {
      ...permit,
      start: '2026-12-12T00:00:00+08:00',
      end: '2026-12-15T00:00:00+08:00',
    }
    const sunday: Event = {
      ...listing,
      start: '2026-12-13T10:00:00+08:00',
      end: '2026-12-13T16:00:00+08:00',
    }
    expect(
      withoutDuplicates([threeDays, sunday]).map(({ id, start, end }) => [
        id,
        start,
        end,
      ]),
    ).toEqual([
      [threeDays.id, '2026-12-12T00:00:00+08:00', '2026-12-13T00:00:00+08:00'],
      [
        `${threeDays.id}:2026-12-14`,
        '2026-12-14T00:00:00+08:00',
        '2026-12-15T00:00:00+08:00',
      ],
      [sunday.id, sunday.start, sunday.end],
    ])
  })

  it('keeps both on different days', () => {
    const nextWeek = {
      ...listing,
      start: '2026-12-20T10:00:00+08:00',
      end: '2026-12-20T16:00:00+08:00',
    }
    expect(withoutDuplicates([permit, nextWeek])).toHaveLength(2)
  })

  it('keeps both when they are more than about 200 m apart', () => {
    const acrossTown = { ...listing, lat: -31.951, lon: 115.86 }
    expect(withoutDuplicates([permit, acrossTown])).toHaveLength(2)
  })

  it('keeps both when the names are different', () => {
    const concert = { ...listing, name: 'Christmas Concert in the Square' }
    expect(withoutDuplicates([permit, concert])).toEqual([permit, concert])
  })

  // Visit Perth's page for the same market, with its Saturday and Sunday sessions
  const visitPerthSession = (day: string): Event => ({
    ...event(
      `visit-perth:perth-latin-market:${day}T09:00`,
      `${day}T09:00:00+08:00`,
      `${day}T15:00:00+08:00`,
    ),
    name: 'Perth Latin Market',
    lat: -31.9565,
    lon: 115.8735,
    price: 'free',
    source: 'visit-perth',
    url: 'https://www.visitperth.com/events/perth-latin-market/',
  })

  it("keeps Eventfinda's copy over Visit Perth's, and Visit Perth's sessions on other days", () => {
    const saturday = visitPerthSession('2026-12-12')
    const sunday = visitPerthSession('2026-12-13')
    // Eventfinda's copy says nothing about price, so it takes Visit Perth's free
    expect(withoutDuplicates([saturday, sunday, listing])).toEqual([
      saturday,
      { ...listing, price: 'free' },
    ])
  })

  it("takes a permit's days off for a Visit Perth session too", () => {
    const sunday = visitPerthSession('2026-12-13')
    expect(withoutDuplicates([permit, sunday])).toEqual([sunday])
  })

  it('only keeps Eventfinda when all three list the same day', () => {
    const sunday = visitPerthSession('2026-12-13')
    expect(withoutDuplicates([permit, sunday, listing])).toEqual([
      { ...listing, price: 'free' },
    ])
  })

  it('keeps the first of two Visit Perth pages for the same session', () => {
    // Two pages for one free film at Northbridge Piazza on 12 Dec
    const film = {
      ...event(
        'visit-perth:free-festive-flicks-for-kids-abominable:2026-12-12T18:30',
        '2026-12-12T18:30:00+08:00',
        '2026-12-12T20:00:00+08:00',
      ),
      name: 'FREE FESTIVE FLICKS FOR KIDS | ABOMINABLE',
      source: 'visit-perth',
    }
    const sameFilm = {
      ...film,
      id: 'visit-perth:free-festive-flicks-for-kids:2026-12-12T18:30',
      name: 'FREE FESTIVE FLICKS FOR KIDS',
    }
    expect(withoutDuplicates([film, sameFilm])).toEqual([film])
  })

  it('keeps the same one of two pages for a session whichever order they come in', () => {
    // Fremantle's Sunday Music and its Blak Christmas page are one concert on 13 Dec, and the
    // listing's order can change between runs, which would change the id a saved pick has
    const concert = {
      ...event(
        'fremantle:sunday-music-wfac:2026-12-13T14:00',
        '2026-12-13T14:00:00+08:00',
        '2026-12-13T16:00:00+08:00',
      ),
      name: 'Sunday Music at WFAC',
      source: 'fremantle',
    }
    const christmas = {
      ...concert,
      id: 'fremantle:sunday-music-at-wfac-blak-christmas:2026-12-13T14:00',
      name: 'Sunday Music at WFAC: Blak Christmas',
    }
    expect(withoutDuplicates([concert, christmas])).toEqual(
      withoutDuplicates([christmas, concert]),
    )
  })

  it('keeps two different shows at one venue from the same source', () => {
    // Two Eventfinda gigs at Milk Bar on the same night, both run by the Jazz Club of WA
    const gig = (name: string, start: string, end: string) => ({
      ...event(name, start, end),
      name,
      venue: 'Milk Bar',
      source: 'eventfinda',
    })
    const early = gig(
      'AJ Hix and Rhythm Six | The Jazz Club of WA',
      '2026-12-12T19:30:00+08:00',
      '2026-12-12T22:00:00+08:00',
    )
    const late = gig(
      "Swingin' at the Savoy | The Jazz Club of WA",
      '2026-12-12T21:00:00+08:00',
      '2026-12-12T23:30:00+08:00',
    )
    expect(withoutDuplicates([early, late])).toEqual([early, late])
  })

  it('keeps two films at one cinema on at the same time', () => {
    const film = (name: string) => ({
      ...event(name, '2026-12-12T18:00:00+08:00', '2026-12-12T23:30:00+08:00'),
      name,
      venue: 'Lotterywest Films',
      source: 'visit-perth',
    })
    const horses = film('Guided by Horses at Lotterywest Films')
    const minotaur = film('Minotaur at Lotterywest Films')
    expect(withoutDuplicates([horses, minotaur])).toEqual([horses, minotaur])
  })

  it('keeps two FRINGE WORLD shows in different rooms of one venue at the same time', () => {
    const show = (id: string, name: string) => ({
      ...event(id, '2027-02-07T18:00:00+08:00', '2027-02-07T19:00:00+08:00'),
      name,
      venue: 'MC Hub @ Chelsea Social Bar/Restaurant (Murray St, CBD)',
      source: 'fringe-world',
    })
    const office = show('fringe-world:2270101', 'The Office Comedy Show')
    const dark = show('fringe-world:2270102', '100% Dark Comedy Show')
    expect(withoutDuplicates([office, dark])).toEqual([office, dark])
  })

  // The real pair from 7 Dec: Visit Perth has the film from when the doors open, at a pin 280 m
  // from the festival's own point for Somerville Auditorium
  const horsesFromVisitPerth: Event = {
    ...event(
      'visit-perth:guided-by-horses-at-lotterywest-films:2026-12-08T18:00',
      '2026-12-08T18:00:00+08:00',
      '2026-12-08T23:30:00+08:00',
    ),
    name: 'Guided by Horses at Lotterywest Films',
    type: 'film',
    venue: 'Lotterywest Films',
    lat: -31.97891,
    lon: 115.81807,
    source: 'visit-perth',
    url: 'https://www.visitperth.com/events/guided-by-horses-at-lotterywest-films/',
  }
  const horsesFromFestival: Event = {
    ...event(
      'perth-festival:guided-by-horses:2026-12-08T20:00',
      '2026-12-08T20:00:00+08:00',
      '2026-12-09T00:00:00+08:00',
    ),
    name: 'Guided by Horses',
    type: 'film',
    venue: 'Somerville Auditorium',
    lat: -31.97709,
    lon: 115.82013,
    price: 'paid',
    priceFrom: 25,
    source: 'perth-festival',
    url: 'https://www.perthfestival.com.au/program/season-2027/guided-by-horses',
  }

  it("keeps the festival's copy of a film over Visit Perth's, though Visit Perth pins it 280 m away", () => {
    expect(
      withoutDuplicates([horsesFromVisitPerth, horsesFromFestival]),
    ).toEqual([horsesFromFestival])
  })

  it("keeps the festival's copy over Eventfinda's too", () => {
    const fromEventfinda = {
      ...horsesFromFestival,
      id: 'eventfinda:412345:2026-12-08T20:00',
      name: 'Guided by Horses | Lotterywest Films',
      source: 'eventfinda',
    }
    expect(withoutDuplicates([fromEventfinda, horsesFromFestival])).toEqual([
      horsesFromFestival,
    ])
  })

  it('keeps the type and price from a copy that goes when the one that stays has none', () => {
    // Joost Klein on 9 Dec 2026, the Astor's own night at 8 pm and Eventfinda's copy of it
    const fromAstor: Event = {
      ...event(
        'astor-theatre:joost-klein',
        '2026-12-09T20:00:00+08:00',
        '2026-12-09T23:00:00+08:00',
      ),
      name: 'Joost Klein',
      venue: 'Astor Theatre',
      price: 'unknown',
      source: 'astor-theatre',
    }
    const fromEventfinda: Event = {
      ...fromAstor,
      id: 'eventfinda:420001:2026-12-09T20:00',
      type: 'live music',
      price: 'paid',
      priceFrom: 89.9,
      source: 'eventfinda',
    }
    expect(withoutDuplicates([fromEventfinda, fromAstor])).toEqual([
      { ...fromAstor, type: 'live music', price: 'paid', priceFrom: 89.9 },
    ])
  })

  it('takes a real end from a copy that goes when the one that stays has a guessed end', () => {
    // The Astor's night has no end yet, so it's on till midnight, and Eventfinda's copy says 11 pm
    const fromAstor: Event = {
      ...event(
        'astor-theatre:joost-klein',
        '2026-12-09T20:00:00+08:00',
        '2026-12-10T00:00:00+08:00',
      ),
      name: 'Joost Klein',
      venue: 'Astor Theatre',
      endGuessed: true,
      source: 'astor-theatre',
    }
    const fromEventfinda: Event = {
      ...fromAstor,
      id: 'eventfinda:420001:2026-12-09T20:00',
      end: '2026-12-09T23:00:00+08:00',
      source: 'eventfinda',
    }
    delete fromEventfinda.endGuessed
    const [kept] = withoutDuplicates([fromEventfinda, fromAstor])
    expect(kept.id).toBe('astor-theatre:joost-klein')
    expect(kept.end).toBe('2026-12-09T23:00:00+08:00')
    expect(kept).not.toHaveProperty('endGuessed')
  })

  it("keeps a guessed end when the copy that goes has one too, or isn't the same session", () => {
    const fromAstor: Event = {
      ...event(
        'astor-theatre:joost-klein',
        '2026-12-09T20:00:00+08:00',
        '2026-12-10T00:00:00+08:00',
      ),
      name: 'Joost Klein',
      venue: 'Astor Theatre',
      endGuessed: true,
      source: 'astor-theatre',
    }
    const alsoGuessed: Event = {
      ...fromAstor,
      id: 'eventfinda:420001:2026-12-09T20:00',
      source: 'eventfinda',
    }
    expect(withoutDuplicates([alsoGuessed, fromAstor])).toEqual([fromAstor])
    // Starts at 9 pm, so it's another session that only overlaps
    const lateShow: Event = {
      ...alsoGuessed,
      start: '2026-12-09T21:00:00+08:00',
      end: '2026-12-09T23:00:00+08:00',
    }
    delete lateShow.endGuessed
    expect(withoutDuplicates([lateShow, fromAstor])).toEqual([fromAstor])
  })

  it("doesn't change a type or price the copy that stays already has", () => {
    const fromFestival = {
      ...horsesFromFestival,
      type: 'film' as const,
      price: 'paid' as const,
    }
    const fromEventfinda: Event = {
      ...horsesFromFestival,
      id: 'eventfinda:412345:2026-12-08T20:00',
      type: 'theatre',
      price: 'free',
      source: 'eventfinda',
    }
    expect(withoutDuplicates([fromEventfinda, fromFestival])).toEqual([
      fromFestival,
    ])
  })

  it("keeps two of one venue's gigs in different rooms at the same time, even when their names share a tour", () => {
    // The Rosemount's Oztix list on 12 Dec 2026, with the front bar 43 m from the band room
    const chats: Event = {
      ...event(
        'rosemount:251305',
        '2026-12-12T20:00:00+08:00',
        '2026-12-13T00:00:00+08:00',
      ),
      name: 'The Chats Australia Tour 2026',
      venue: 'Rosemount Hotel',
      source: 'rosemount',
    }
    const alexandria: Event = {
      ...chats,
      id: 'rosemount:251472',
      name: 'Alexandria "The Fool: Chapter 0" Australia Tour',
      venue: 'Rosemount Hotel (Four5Nine Bar)',
    }
    expect(withoutDuplicates([chats, alexandria])).toEqual([chats, alexandria])
  })

  it('keeps a different film at the same cinema the same night', () => {
    const minotaur = {
      ...horsesFromVisitPerth,
      id: 'visit-perth:minotaur-at-lotterywest-films:2026-12-08T18:00',
      name: 'Minotaur at Lotterywest Films',
    }
    expect(withoutDuplicates([minotaur, horsesFromFestival])).toEqual([
      minotaur,
      horsesFromFestival,
    ])
  })

  it("keeps two of the festival's shows at one venue the same night, and drops Visit Perth's copy of each", () => {
    const atTheEmbassy = (
      id: string,
      name: string,
      start: string,
      source: string,
    ): Event => ({
      ...event(id, start, '2027-02-13T00:00:00+08:00'),
      name,
      venue: 'The Embassy',
      lat: -31.95485,
      lon: 115.86049,
      source,
    })
    const early = atTheEmbassy(
      'perth-festival:ali-bodycoat-the-embassy-big-band:2027-02-12T18:00',
      'Ali Bodycoat & The Embassy Big Band',
      '2027-02-12T18:00:00+08:00',
      'perth-festival',
    )
    const late = atTheEmbassy(
      'perth-festival:salty-brine:2027-02-12T21:30',
      'Salty Brine',
      '2027-02-12T21:30:00+08:00',
      'perth-festival',
    )
    const earlyCopy = {
      ...atTheEmbassy(
        'visit-perth:ali-bodycoat:2027-02-12T18:00',
        'Ali Bodycoat & The Embassy Big Band at The Embassy',
        '2027-02-12T18:00:00+08:00',
        'visit-perth',
      ),
      lat: -31.95632,
      lon: 115.85899,
    }
    const lateCopy = {
      ...earlyCopy,
      id: 'visit-perth:salty-brine:2027-02-12T21:30',
      name: 'Salty Brine at The Embassy',
      start: '2027-02-12T21:30:00+08:00',
    }
    expect(withoutDuplicates([earlyCopy, lateCopy, early, late])).toEqual([
      early,
      late,
    ])
  })

  it('only reaches past 200 m for two sources with the very same name', () => {
    const market = (id: string, name: string, source: string): Event => ({
      ...event(id, '2026-12-11T16:30:00+08:00', '2026-12-11T21:30:00+08:00'),
      name,
      source,
    })
    const twilight = market(
      'visit-perth:twilight-food-market:2026-12-11T16:30',
      'Twilight Food Market',
      'visit-perth',
    )
    // About 280 m away, like the two pins for Somerville Auditorium
    const along = { lat: -31.95418, lon: 115.87506 }
    const hawkers = {
      ...market(
        'eventfinda:1:2026-12-11T16:30',
        'Twilight Hawkers Market',
        'eventfinda',
      ),
      ...along,
    }
    const sameSource = {
      ...twilight,
      id: 'visit-perth:twilight-food-market-2:2026-12-11T16:30',
      ...along,
    }
    const halfAKilometreOn = {
      ...market(
        'eventfinda:2:2026-12-11T16:30',
        'Twilight Food Market',
        'eventfinda',
      ),
      lat: -31.951,
      lon: 115.873,
    }
    expect(withoutDuplicates([twilight, hawkers])).toHaveLength(2)
    expect(withoutDuplicates([twilight, sameSource])).toHaveLength(2)
    expect(withoutDuplicates([twilight, halfAKilometreOn])).toHaveLength(2)
  })

  it("keeps a Visit Perth session that's on at a different time from Eventfinda's", () => {
    const morning = {
      ...visitPerthSession('2026-12-13'),
      start: '2026-12-13T07:00:00+08:00',
      end: '2026-12-13T09:30:00+08:00',
    }
    expect(withoutDuplicates([morning, listing])).toEqual([morning, listing])
  })

  // Eventfinda had Joost Klein at the Astor at 5 pm on 7 Dec, which is the Astor's 8 pm on Sydney's
  // clock, and pinned it 22 m from the Astor's point (ADR-048)
  const joostFromAstor: Event = {
    ...event(
      'astor-theatre:joost-klein-world-tour',
      '2026-12-08T20:00:00+08:00',
      '2026-12-08T22:45:00+08:00',
    ),
    name: 'Joost Klein – World Tour',
    venue: 'Astor Theatre',
    lat: -31.93409,
    lon: 115.8721,
    price: 'paid',
    source: 'astor-theatre',
  }
  const joostFromEventfinda: Event = {
    ...event(
      'eventfinda:402609:2026-12-08T17:00',
      '2026-12-08T17:00:00+08:00',
      '2026-12-08T23:59:59+08:00',
    ),
    name: 'Joost Klein',
    type: 'live music',
    venue: 'Astor Theatre',
    lat: -31.9342,
    lon: 115.8723,
    source: 'eventfinda',
  }

  it("keeps a venue's own copy of its show over Eventfinda's, since the venue has the real time", () => {
    const shipped = { ...joostFromAstor, type: 'live music' }
    expect(withoutDuplicates([joostFromEventfinda, joostFromAstor])).toEqual([
      shipped,
    ])
    expect(withoutDuplicates([joostFromAstor, joostFromEventfinda])).toEqual([
      shipped,
    ])
  })

  // Visit Perth's quiz at Stories, and Dux Nuts' copy of the same night pinned 25 m away
  const storiesFromVisitPerth: Event = {
    ...event(
      'visit-perth:quiz-night-at-stories:2026-12-08T18:00',
      '2026-12-08T18:00:00+08:00',
      '2026-12-08T21:00:00+08:00',
    ),
    name: 'Quiz Night at Stories',
    type: 'quiz',
    venue: 'Stories Pourhouse',
    lat: -31.95061,
    lon: 115.85844,
    price: 'free',
    source: 'visit-perth',
  }
  const storiesFromDuxNuts: Event = {
    ...event(
      'dux-nuts:6010:2026-12-08T18:30',
      '2026-12-08T18:30:00+08:00',
      '2026-12-08T20:30:00+08:00',
    ),
    name: 'Quiz night at Stories',
    type: 'quiz',
    venue: 'Stories Pourhouse',
    lat: -31.95066,
    lon: 115.85868,
    price: 'free',
    source: 'dux-nuts',
  }

  it("keeps the trivia company's copy of a quiz over Visit Perth's, since it has the real start", () => {
    expect(
      withoutDuplicates([storiesFromVisitPerth, storiesFromDuxNuts]),
    ).toEqual([storiesFromDuxNuts])
  })

  it('keeps two quiz nights at different pubs a few doors apart', () => {
    // Quiz Meisters at the Sandbar and Dux Nuts at the Galway Hooker, both on the Esplanade
    const sandbar: Event = {
      ...event(
        'quizmeisters:wa-sandbar:2026-12-08T19:00',
        '2026-12-08T19:00:00+08:00',
        '2026-12-08T21:00:00+08:00',
      ),
      name: 'Quiz night at Sandbar',
      type: 'quiz',
      venue: 'The Sandbar',
      lat: -31.8946,
      lon: 115.75654,
      source: 'quizmeisters',
    }
    const galway: Event = {
      ...sandbar,
      id: 'dux-nuts:6017:2026-12-08T19:30',
      name: 'Quiz night at The Galway Hooker',
      start: '2026-12-08T19:30:00+08:00',
      end: '2026-12-08T21:30:00+08:00',
      venue: 'The Galway Hooker',
      lat: -31.8953,
      lon: 115.7562,
      source: 'dux-nuts',
    }
    expect(withoutDuplicates([sandbar, galway])).toEqual([sandbar, galway])
  })
})

describe('similarNames', () => {
  it("doesn't match two names on their venue's words alone", () => {
    expect(
      similarNames(
        'Guided by Horses at Lotterywest Films',
        'Minotaur at Lotterywest Films',
        ['Lotterywest Films'],
      ),
    ).toBe(false)
  })

  it('still matches a name that is only its venue', () => {
    expect(
      similarNames('Perth Town Hall Open Day', 'Perth Town Hall', [
        'Perth Town Hall',
      ]),
    ).toBe(true)
  })

  it('matches the same name with extra words, a year or different capitals', () => {
    expect(similarNames('Brass on the Grass', 'BRASS ON THE GRASS 2026')).toBe(
      true,
    )
    expect(
      similarNames(
        'Twilight Food Market',
        'Twilight Food Market at Forrest Place',
      ),
    ).toBe(true)
  })

  it("doesn't match names that only share one word", () => {
    expect(similarNames('Christmas Concert', 'Christmas Market')).toBe(false)
  })
})

describe('sameName', () => {
  const cinemas = ['Lotterywest Films', 'Somerville Auditorium']

  it("matches names that are word for word the same once the venue's left out", () => {
    expect(
      sameName(
        'Guided by Horses at Lotterywest Films',
        'Guided by Horses',
        cinemas,
      ),
    ).toBe(true)
    expect(sameName('Brass on the Grass', 'BRASS ON THE GRASS 2026')).toBe(true)
  })

  it("doesn't match names that are only alike", () => {
    expect(sameName('Twilight Food Market', 'Twilight Hawkers Market')).toBe(
      false,
    )
    expect(sameName('Comedy Night', 'Late Night Comedy')).toBe(false)
    expect(
      sameName('Minotaur at Lotterywest Films', 'Guided by Horses', cinemas),
    ).toBe(false)
  })
})

describe('countBySource', () => {
  it('counts what each source gave: kept, with a time, with a price, free and with a type', () => {
    const permitDay = {
      ...event('cop', '2026-12-13T00:00:00+08:00', '2026-12-14T00:00:00+08:00'),
      allDay: true,
      source: 'city-of-perth',
    }
    const gig = {
      ...event('gig', '2026-12-12T20:00:00+08:00', '2026-12-12T23:00:00+08:00'),
      source: 'eventfinda',
      price: 'paid' as const,
      priceFrom: 25,
      type: 'live music' as const,
    }
    const picnic = {
      ...event(
        'picnic',
        '2026-12-13T10:00:00+08:00',
        '2026-12-13T12:00:00+08:00',
      ),
      source: 'eventfinda',
      price: 'free' as const,
    }
    expect(countBySource([permitDay, gig, picnic])).toEqual([
      {
        source: 'city-of-perth',
        kept: 1,
        timed: 0,
        priced: 0,
        free: 0,
        typed: 0,
      },
      {
        source: 'eventfinda',
        kept: 2,
        timed: 2,
        priced: 1,
        free: 1,
        typed: 1,
      },
    ])
  })
})
