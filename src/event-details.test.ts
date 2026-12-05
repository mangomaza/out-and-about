import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Event } from './event.ts'
import { describeEvent } from './event-details.ts'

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

describe('describeEvent', () => {
  it('gives the price and the time for later today', () => {
    expect(describeEvent(event({ price: 'free' }), wednesday6pm)).toBe(
      'Free · 7:30 pm',
    )
  })

  it('gives the day and an on-the-hour time for later in the week', () => {
    const saturdayMorning = event({
      start: '2026-12-12T10:00:00+08:00',
      end: '2026-12-12T12:00:00+08:00',
    })
    expect(describeEvent(saturdayMorning, wednesday6pm)).toBe('Sat 10 am')
  })

  it('shows a real price as from $X', () => {
    const gig = event({
      price: 'paid',
      priceFrom: 25,
      start: '2026-12-12T20:00:00+08:00',
      end: '2026-12-12T23:00:00+08:00',
    })
    expect(describeEvent(gig, wednesday6pm)).toBe('from $25 · Sat 8 pm')
    expect(describeEvent({ ...gig, priceFrom: 12.5 }, wednesday6pm)).toBe(
      'from $12.50 · Sat 8 pm',
    )
  })

  it("says Paid when there's no amount", () => {
    expect(describeEvent(event({ price: 'paid' }), wednesday6pm)).toBe(
      'Paid · 7:30 pm',
    )
  })

  it('says on now once it has started', () => {
    const going = event({ start: '2026-12-09T17:00:00+08:00' })
    expect(describeEvent(going, wednesday6pm)).toBe('On now')
    expect(describeEvent({ ...going, price: 'free' }, wednesday6pm)).toBe(
      'Free · on now',
    )
  })

  it('says today for a day-only event, since the time is unknown', () => {
    expect(
      describeEvent(
        allDay('2026-12-09', '2026-12-10', 'unknown'),
        wednesday6pm,
      ),
    ).toBe('Today')
    expect(
      describeEvent(allDay('2026-12-08', '2026-12-11', 'free'), wednesday6pm),
    ).toBe('Free · today')
  })

  it('gives just the day for a day-only event later in the week', () => {
    expect(
      describeEvent(
        allDay('2026-12-12', '2026-12-13', 'unknown'),
        wednesday6pm,
      ),
    ).toBe('Sat')
  })

  it('adds the date a week or more out, so it reads as next week', () => {
    expect(
      describeEvent(
        allDay('2026-12-16', '2026-12-17', 'unknown'),
        wednesday6pm,
      ),
    ).toBe('Wed 16 Dec')
  })

  it("says how long a season's on for, with no made-up day or time", () => {
    const skyVista = {
      ...allDay('2026-12-12', '2026-12-14', 'unknown'),
      onUntil: '2027-01-31',
    }
    expect(describeEvent(skyVista, wednesday6pm)).toBe('On till 31 Jan')
    expect(describeEvent({ ...skyVista, price: 'free' }, wednesday6pm)).toBe(
      'Free · on till 31 Jan',
    )
  })

  it('reads noon as 12 pm', () => {
    const lunch = event({ start: '2026-12-12T12:00:00+08:00' })
    expect(describeEvent(lunch, wednesday6pm)).toBe('Sat 12 pm')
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
    expect(describeEvent(event({ price: 'free' }), wednesday6pm)).toBe(
      'Free · 7:30 pm',
    )
  })
})
