import { describe, expect, it } from 'vitest'
import type { Event } from './event.ts'
import { keyOf, pickFor } from './pick-key.ts'
import type { Place } from './place.ts'

const perth = (dateAndTime: string) => new Date(`${dateAndTime}:00+08:00`)

const kingsPark: Place = {
  id: 'way/4242',
  kind: 'park',
  name: 'Kings Park',
  lat: -31.96,
  lon: 115.83,
}

// One Visit Perth listing with a session every night, the way the deploy splits it
const URL = 'https://www.visitperth.com/events/the-show'
const session = (day: string): Event => ({
  id: `visit-perth:the-show:${day}T19:30`,
  kind: 'event',
  name: 'The Show',
  start: `${day}T19:30:00+08:00`,
  end: `${day}T21:30:00+08:00`,
  allDay: false,
  venue: 'His Majesty’s Theatre',
  lat: -31.9535,
  lon: 115.8555,
  price: 'paid',
  url: URL,
  source: 'visit-perth',
  credit: 'Events from Visit Perth',
})
const [monday, tuesday, , , , saturday] = [
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
].map(session)
const week = [saturday, tuesday, monday]

const mondayAfternoon = perth('2026-12-07T15:00')

describe('keyOf', () => {
  it('holds on to a place by its id', () => {
    expect(keyOf(kingsPark)).toBe('way/4242')
  })

  it('holds on to an event by its listing, the same for every session', () => {
    expect(keyOf(monday)).toBe(URL)
    expect(keyOf(saturday)).toBe(keyOf(monday))
  })

  it('goes by the name and venue for an event with no link', () => {
    const permit = { ...monday, url: undefined, venue: 'Forrest Place' }
    expect(keyOf(permit)).toBe('The Show at Forrest Place')
  })
})

describe('pickFor', () => {
  it('finds a place by its id', () => {
    expect(pickFor('way/4242', [kingsPark], week, 'now', mondayAfternoon)).toBe(
      kingsPark,
    )
  })

  it("shows a listing as its soonest session that hasn't ended", () => {
    expect(pickFor(URL, [], week, 'now', mondayAfternoon)).toBe(monday)
    expect(pickFor(URL, [], week, 'now', perth('2026-12-07T22:00'))).toBe(
      tuesday,
    )
  })

  it('shows the session the switch is looking at when there is one', () => {
    expect(pickFor(URL, [], week, 'weekend', mondayAfternoon)).toBe(saturday)
  })

  it("falls back to the soonest session when none is on for the switch's time", () => {
    expect(pickFor(URL, [], [tuesday], 'weekend', mondayAfternoon)).toBe(
      tuesday,
    )
  })

  it('finds the rest of a show from an old session id, after that session has gone', () => {
    expect(
      pickFor(
        monday.id,
        [],
        [tuesday, saturday],
        'now',
        perth('2026-12-08T10:00'),
      ),
    ).toBe(tuesday)
  })

  it("finds an old permit's split days by their permit", () => {
    const permit: Event = {
      ...monday,
      id: 'city-of-perth:EV-2026/327:2026-12-12:2026-12-13',
      start: '2026-12-13T00:00:00+08:00',
      end: '2026-12-14T00:00:00+08:00',
      allDay: true,
      url: undefined,
      venue: 'Forrest Place',
    }
    expect(
      pickFor(
        'city-of-perth:EV-2026/327:2026-12-12',
        [],
        [permit],
        'now',
        mondayAfternoon,
      ),
    ).toBe(permit)
  })

  it("has nothing for a key that isn't in the data, or a listing that's all over", () => {
    expect(pickFor('way/9', [kingsPark], week, 'now', mondayAfternoon)).toBe(
      undefined,
    )
    expect(
      pickFor(URL, [], [monday], 'now', perth('2026-12-07T22:00')),
    ).toBeUndefined()
  })
})
