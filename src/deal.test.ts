import { describe, expect, it } from 'vitest'
import { roundsToDeal } from './deal.ts'
import { countNew } from './deck.ts'
import type { Event } from './event.ts'
import { mapPicks } from './map/map-picks.ts'
import { keyOf } from './pick-key.ts'
import type { Place } from './place.ts'
import { sunTimes } from './sun.ts'
import { wideningsFor, type Choices } from './widen.ts'

const here = { lat: -31.9478, lon: 115.8575 }
// Thursday 10 Dec 2026, 1 pm in Perth
const now = new Date('2026-12-10T13:00:00+08:00')
const sun = sunTimes(now, here)

const place = (id: string, kind: Place['kind'], lat: number): Place => ({
  id,
  kind,
  name: id,
  lat,
  lon: 115.8575,
})

const places = [
  place('park', 'park', -31.946),
  place('cafe', 'cafe', -31.948),
  place('bar', 'bar', -31.949),
]

const gig: Event = {
  id: 'test:1',
  kind: 'event',
  name: 'Brass on the Grass',
  start: '2026-12-10T17:30:00+08:00',
  end: '2026-12-10T19:00:00+08:00',
  allDay: false,
  venue: 'Russell Square',
  lat: -31.9455,
  lon: 115.8635,
  price: 'free',
  source: 'test',
  credit: 'Test data',
}

const everything: Choices = {
  mode: 'walk',
  when: 'now',
  freeOnly: false,
  mood: 'all',
  withKids: false,
}

const dealt = (choices: Choices) =>
  roundsToDeal(choices, {
    places,
    events: [gig],
    here,
    now,
    sun,
    forecast: undefined,
  })
    .flat()
    .map(({ id }) => id)
    .sort()

describe('roundsToDeal', () => {
  it('finds eight events from Armadale on Tuesday evening only at 25 km', () => {
    const armadale = { lat: -32.153, lon: 116.015 }
    const tuesday = new Date('2026-12-15T19:30:00+08:00')
    const events = [18.7, 19, 20, 21, 22, 23, 24, 24.99, 25.01].map((km) => ({
      ...gig,
      id: `gig-${km}`,
      name: `Show ${km}`,
      start: '2026-12-15T20:00:00+08:00',
      end: '2026-12-15T22:00:00+08:00',
      lat: armadale.lat + km / 111.195,
      lon: armadale.lon,
    }))
    const data = {
      places: [],
      events,
      here: armadale,
      now: tuesday,
      sun: sunTimes(tuesday, armadale),
      forecast: undefined,
    }
    const deck = (choices: Choices) => roundsToDeal(choices, data).flat()
    for (const mode of ['walk', 'drive'] as const) {
      const choices = { ...everything, mode, mood: 'whats on' } as const
      const current = deck(choices)
      expect(current).toEqual([])
      const buttons = wideningsFor(choices, (wider) =>
        countNew(deck(wider), current, keyOf),
      )
      expect(buttons).toMatchObject([{ widening: '25 km', count: 8 }])
      const wider = buttons[0].choices
      expect(deck(wider)).toEqual(events.slice(0, 8))
      expect(mapPicks('picks', wider, data, new Set(), undefined)).toEqual(
        deck(wider),
      )
    }
  })

  it("counts just the extra places at the end of Drive's deck", () => {
    const choices: Choices = { ...everything, mode: 'drive', mood: 'fresh air' }
    const parks = [0.01, 0.1, 0.2, 0.3].map((offset) =>
      place(`park-${offset}`, 'park', here.lat + offset),
    )
    const deck = (wanted: Choices) =>
      roundsToDeal(wanted, {
        places: parks,
        events: [],
        here,
        now,
        sun,
        forecast: undefined,
      }).flat()
    const current = deck(choices)
    expect(current).toEqual(parks.slice(0, 2))
    const buttons = wideningsFor(choices, (wider) =>
      countNew(deck(wider), current, keyOf),
    )
    expect(buttons).toMatchObject([{ widening: '25 km', count: 1 }])
    expect(deck(buttons[0].choices)).toEqual(parks.slice(0, 3))
  })

  it('deals the events in with the places', () => {
    expect(dealt(everything)).toEqual(['bar', 'cafe', 'park', 'test:1'])
  })

  it("keeps only the chosen mood's kinds", () => {
    expect(dealt({ ...everything, mood: 'coffee' })).toEqual(['cafe'])
  })

  it('leaves out what the switches rule out', () => {
    expect(dealt({ ...everything, freeOnly: true })).toEqual(['park', 'test:1'])
  })

  it('puts a gig at 5:30 under the places for Now, but not for Tonight', () => {
    const rightHere = { ...gig, lat: here.lat, lon: here.lon }
    const firstRound = (when: Choices['when']) =>
      roundsToDeal(
        { ...everything, when },
        { places, events: [rightHere], here, now, sun, forecast: undefined },
      )[0].map(({ id }) => id)
    expect(firstRound('now').at(-1)).toBe('test:1')
    expect(firstRound('tonight')[0]).toBe('test:1')
  })
})
