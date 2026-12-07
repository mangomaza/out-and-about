import { describe, expect, it } from 'vitest'
import { roundsToDeal } from './deal.ts'
import type { Event } from './event.ts'
import type { Place } from './place.ts'
import { sunTimes } from './sun.ts'
import type { Choices } from './widen.ts'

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
