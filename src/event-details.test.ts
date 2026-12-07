import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { distanceKm } from './distance.ts'
import type { Event } from './event.ts'
import { describeEvent, eventLabel } from './event-details.ts'

function event(overrides: Partial<Event> = {}): Event {
  return {
    id: 'test:1',
    kind: 'event',
    name: 'Brass on the Grass',
    start: '2026-12-09T19:30:00+08:00',
    end: '2026-12-09T21:00:00+08:00',
    allDay: false,
    venue: 'Victoria Gardens',
    lat: -31.953,
    lon: 115.88,
    price: 'unknown',
    source: 'test',
    credit: 'Test data',
    ...overrides,
  }
}

const allDay = (first: string, dayAfterLast: string, price: Event['price']) =>
  event({
    allDay: true,
    start: `${first}T00:00:00+08:00`,
    end: `${dayAfterLast}T00:00:00+08:00`,
    price,
  })

// A Wednesday
const wednesday6pm = new Date('2026-12-09T18:00:00+08:00')

const KM = 1.4

// Just the time part, since every line ends with the same venue and distance
const when = (detail: string) =>
  detail.replace(' · Victoria Gardens · 1.4 km', '')

describe('describeEvent', () => {
  it('gives the time for later today, then the venue and distance', () => {
    expect(describeEvent(event(), KM, wednesday6pm)).toBe(
      '7:30 pm · Victoria Gardens · 1.4 km',
    )
  })

  it('gives the day and an on-the-hour time for later in the week', () => {
    const saturdayMorning = event({
      start: '2026-12-12T10:00:00+08:00',
      end: '2026-12-12T12:00:00+08:00',
    })
    expect(when(describeEvent(saturdayMorning, KM, wednesday6pm))).toBe(
      'Sat 10 am',
    )
  })

  it('says when it finishes once it has started', () => {
    const going = event({
      start: '2026-12-09T16:30:00+08:00',
      end: '2026-12-09T20:30:00+08:00',
    })
    expect(when(describeEvent(going, KM, wednesday6pm))).toBe('On till 8:30 pm')
  })

  it('says when it started, not when it finishes, when the end is a guess', () => {
    const going = event({
      start: '2026-12-09T17:00:00+08:00',
      end: '2026-12-09T19:00:00+08:00',
      endGuessed: true,
    })
    expect(when(describeEvent(going, KM, wednesday6pm))).toBe('Started 5 pm')
  })

  it('says started for a guessed end that is midnight too', () => {
    const going = event({
      start: '2026-12-09T17:30:00+08:00',
      end: '2026-12-10T00:00:00+08:00',
      endGuessed: true,
    })
    expect(when(describeEvent(going, KM, wednesday6pm))).toBe('Started 5:30 pm')
  })

  it('still gives the start time before it has started when the end is a guess', () => {
    const later = event({ endGuessed: true })
    expect(when(describeEvent(later, KM, wednesday6pm))).toBe('7:30 pm')
  })

  it('says midnight for one that runs to the end of the day', () => {
    for (const end of [
      '2026-12-09T23:59:00+08:00',
      '2026-12-10T00:00:00+08:00',
    ]) {
      const going = event({ start: '2026-12-09T17:00:00+08:00', end })
      expect(when(describeEvent(going, KM, wednesday6pm))).toBe(
        'On till midnight',
      )
    }
  })

  it('says on now when it finishes more than a day away', () => {
    const going = event({
      start: '2026-12-09T17:00:00+08:00',
      end: '2026-12-11T17:00:00+08:00',
    })
    expect(when(describeEvent(going, KM, wednesday6pm))).toBe('On now')
  })

  it('says today for a day-only event, since the time is unknown', () => {
    expect(
      when(
        describeEvent(
          allDay('2026-12-08', '2026-12-11', 'free'),
          KM,
          wednesday6pm,
        ),
      ),
    ).toBe('Today')
  })

  it('gives just the day for a day-only event later in the week', () => {
    expect(
      when(
        describeEvent(
          allDay('2026-12-12', '2026-12-13', 'unknown'),
          KM,
          wednesday6pm,
        ),
      ),
    ).toBe('Sat')
  })

  it('adds the date a week or more out, so it reads as next week', () => {
    expect(
      when(
        describeEvent(
          allDay('2026-12-16', '2026-12-17', 'unknown'),
          KM,
          wednesday6pm,
        ),
      ),
    ).toBe('Wed 16 Dec')
  })

  it("says how long a season's on for, with no made-up day or time", () => {
    const skyVista = {
      ...allDay('2026-12-12', '2026-12-14', 'unknown'),
      onUntil: '2027-01-31',
    }
    expect(when(describeEvent(skyVista, KM, wednesday6pm))).toBe(
      'On till 31 Jan',
    )
  })

  it('reads noon as 12 pm', () => {
    const lunch = event({ start: '2026-12-12T12:00:00+08:00' })
    expect(when(describeEvent(lunch, KM, wednesday6pm))).toBe('Sat 12 pm')
  })

  it('leaves the venue out when the source has none', () => {
    expect(describeEvent(event({ venue: '' }), KM, wednesday6pm)).toBe(
      '7:30 pm · 1.4 km',
    )
  })

  it('says here when you are standing at it, the same as a place', () => {
    // A free film at Northbridge Piazza on 12 Dec, from Northbridge's point on the suburb list
    const film = event({
      start: '2026-12-12T18:30:00+08:00',
      end: '2026-12-12T20:00:00+08:00',
      venue: 'Northbridge Piazza',
      lat: -31.94772,
      lon: 115.85725,
    })
    const northbridge = { lat: -31.94785, lon: 115.85755 }
    expect(
      describeEvent(
        film,
        distanceKm(northbridge, film),
        new Date('2026-12-12T18:40:00+08:00'),
      ),
    ).toBe('On till 8 pm · Northbridge Piazza · here')
  })
})

describe('eventLabel', () => {
  it('says free in the label', () => {
    expect(eventLabel(event({ price: 'free' }))).toBe('Event · Free')
  })

  it('shows a real price as from $X', () => {
    expect(eventLabel(event({ price: 'paid', priceFrom: 25 }))).toBe(
      'Event · from $25',
    )
    expect(eventLabel(event({ price: 'paid', priceFrom: 12.5 }))).toBe(
      'Event · from $12.50',
    )
  })

  it("says Paid when there's no amount", () => {
    expect(eventLabel(event({ price: 'paid' }))).toBe('Event · Paid')
  })

  it("says nothing about the price when it's not known", () => {
    expect(eventLabel(event())).toBe('Event')
  })

  it('leads with the type when the event has one', () => {
    expect(
      eventLabel(event({ type: 'live music', price: 'paid', priceFrom: 25 })),
    ).toBe('Live music · from $25')
    expect(eventLabel(event({ type: 'kids', price: 'free' }))).toBe(
      'Kids · Free',
    )
    expect(eventLabel(event({ type: 'comedy' }))).toBe('Comedy')
  })

  it("says Event for a type this copy of the app doesn't know", () => {
    const fromANewerFile = JSON.parse(
      '{"type": "nightlife", "price": "free"}',
    ) as Partial<Event>
    expect(eventLabel(event(fromANewerFile))).toBe('Event · Free')
  })
})

describe('describeEvent on a phone set to another timezone', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/London')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('still shows Perth time', () => {
    expect(describeEvent(event(), KM, wednesday6pm)).toBe(
      '7:30 pm · Victoria Gardens · 1.4 km',
    )
  })
})
