import { describe, expect, it } from 'vitest'
import type { Place, Suburb } from '../src/place.ts'
import {
  type QuizNight,
  clockOf,
  monthlyOf,
  placeFor,
  quizEvents,
  sessionsOf,
  suburbIn,
} from './trivia.ts'

const SUBURBS: Suburb[] = [
  { name: 'Perth', lat: -31.95589, lon: 115.86059 },
  { name: 'West Perth', lat: -31.94913, lon: 115.84228 },
  { name: 'Fremantle', lat: -32.05501, lon: 115.74593 },
  { name: 'Applecross', lat: -32.01465, lon: 115.83686 },
  { name: 'Hillarys', lat: -31.80714, lon: 115.74056 },
]

function place(name: string, lat: number, lon: number, kind = 'bar'): Place {
  return { id: `node/${name}`, kind, name, lat, lon } as Place
}

const CLANCYS_FREO = place("Clancy's Fish Pub", -32.05473, 115.74714)
const GROSVENOR = place('Grosvenor Hotel', -31.95606, 115.86808)

function night(overrides: Partial<QuizNight> = {}): QuizNight {
  return {
    key: 'stories',
    venue: 'Stories',
    suburb: 'Perth',
    weekday: 2,
    time: '18:30',
    price: 'unknown',
    url: 'https://duxnuts.com.au/venues/',
    ...overrides,
  }
}

// Monday 7 Dec, a bit after 8 pm
const now = new Date('2026-12-07T20:15:00+08:00')

describe('clockOf', () => {
  it('reads the times each company writes', () => {
    expect(clockOf('Quiz starts 7:00pm')).toBe('19:00')
    expect(clockOf('Quiz starts 7:30 pm')).toBe('19:30')
    expect(clockOf('Weekly @ 7.30pm')).toBe('19:30')
    expect(clockOf('Every Monday @ 7pm')).toBe('19:00')
    expect(clockOf('6:00pm')).toBe('18:00')
    expect(clockOf('12:30pm')).toBe('12:30')
    expect(clockOf('Every Monday')).toBeUndefined()
  })
})

describe('monthlyOf', () => {
  it.each([
    ['First Wednesday of the month', 1, 3],
    ['First Wednesday of the Month', 1, 3],
    ['Last Tuesday of each month', 'last', 2],
    ['Last Thursday of the Month', 'last', 4],
    ['SECOND Monday of each month', 2, 1],
    ['Third Friday of month', 3, 5],
    ['Fourth Saturday of the month', 4, 6],
  ])('reads %s', (text, week, weekday) => {
    expect(monthlyOf(text)).toEqual({ week, weekday })
  })

  it.each(['Fortnightly @ 7pm', 'Every 2nd Thursday', 'Every Monday'])(
    'leaves out %s',
    (text) => {
      expect(monthlyOf(text)).toBeUndefined()
    },
  )
})

describe('suburbIn', () => {
  it("finds the app's suburb in a bit of an address, the longest one first", () => {
    expect(suburbIn('West Perth', SUBURBS)?.name).toBe('West Perth')
    expect(suburbIn('Perth CBD', SUBURBS)?.name).toBe('Perth')
    expect(suburbIn('Hillarys Boat Harbour', SUBURBS)?.name).toBe('Hillarys')
    expect(suburbIn('FREMANTLE', SUBURBS)?.name).toBe('Fremantle')
    expect(suburbIn('Broome', SUBURBS)).toBeUndefined()
  })
})

describe('sessionsOf', () => {
  it('gives one session per matching day in the next 10 days, two hours each', () => {
    expect(sessionsOf(night(), now)).toEqual([
      {
        start: new Date('2026-12-08T18:30:00+08:00'),
        end: new Date('2026-12-08T20:30:00+08:00'),
      },
      {
        start: new Date('2026-12-15T18:30:00+08:00'),
        end: new Date('2026-12-15T20:30:00+08:00'),
      },
    ])
  })

  it('finds monthly dates across a year end in Perth and still keeps weekly dates', () => {
    const acrossNewYear = new Date('2026-12-28T00:00:00+08:00')
    const starts = (overrides: Partial<QuizNight>) =>
      sessionsOf(night(overrides), acrossNewYear).map(({ start }) => start)

    expect(starts({ weekday: 3, week: 1 })).toEqual([
      new Date('2027-01-06T18:30:00+08:00'),
    ])
    expect(starts({ weekday: 2, week: 'last' })).toEqual([
      new Date('2026-12-29T18:30:00+08:00'),
    ])
    expect(starts({ weekday: 2 })).toEqual([
      new Date('2026-12-29T18:30:00+08:00'),
      new Date('2027-01-05T18:30:00+08:00'),
    ])
  })

  it('keeps the fourth Tuesday when there is a fifth that month', () => {
    expect(
      sessionsOf(night({ week: 4 }), new Date('2026-12-21T08:00:00+08:00')).map(
        ({ start }) => start,
      ),
    ).toEqual([new Date('2026-12-22T18:30:00+08:00')])
  })

  it("keeps tonight's while it's still on and drops it once it's over", () => {
    const monday = night({ weekday: 1, time: '18:30' })
    expect(sessionsOf(monday, now)[0].start).toEqual(
      new Date('2026-12-07T18:30:00+08:00'),
    )
    const early = night({ weekday: 1, time: '18:00' })
    expect(sessionsOf(early, now)[0].start).toEqual(
      new Date('2026-12-14T18:00:00+08:00'),
    )
  })

  it('skips the days a special takes over, and waits for a night that comes back later', () => {
    expect(
      sessionsOf(night({ except: ['2026-12-08'] }), now).map(({ start }) =>
        start.toISOString(),
      ),
    ).toEqual(['2026-12-15T10:30:00.000Z'])
    expect(
      sessionsOf(night({ from: '2026-12-10' }), now).map(({ start }) =>
        start.toISOString(),
      ),
    ).toEqual(['2026-12-15T10:30:00.000Z'])
  })

  it('gives a one-off its own day only', () => {
    const special = night({ weekday: undefined, on: '2026-12-10' })
    expect(sessionsOf(special, now)).toEqual([
      {
        start: new Date('2026-12-10T18:30:00+08:00'),
        end: new Date('2026-12-10T20:30:00+08:00'),
      },
    ])
  })
})

describe('placeFor', () => {
  const where = { places: [CLANCYS_FREO, GROSVENOR], suburbs: SUBURBS }

  it("uses the app's own place when the name agrees and it's near the suburb", () => {
    expect(
      placeFor(night({ venue: 'The Grosvenor', suburb: 'Perth' }), where),
    ).toEqual({
      by: 'places',
      venue: { name: 'Grosvenor Hotel', lat: -31.95606, lon: 115.86808 },
    })
  })

  it("doesn't take a place with the same name in another suburb", () => {
    expect(
      placeFor(
        night({ venue: 'Clancy’s Fish Pub', suburb: 'Applecross' }),
        where,
      ),
    ).toEqual({
      by: 'table',
      venue: { name: "Clancy's Fish Pub", lat: -32.01336, lon: 115.84841 },
    })
  })

  it("goes to the table for a venue that isn't one of the places", () => {
    expect(
      placeFor(night({ venue: 'Stories', suburb: 'Perth' }), where),
    ).toEqual({
      by: 'table',
      venue: expect.objectContaining({ name: 'Stories Pourhouse' }),
    })
  })

  it("says a venue whose suburb isn't one of the app's is outside Perth", () => {
    expect(
      placeFor(night({ venue: 'Divers Tavern', suburb: 'Broome' }), where),
    ).toBe('outside')
  })

  it("goes by the table alone when there's no places file", () => {
    expect(
      placeFor(night({ venue: 'Stories', suburb: 'Perth' }), {
        places: [],
        suburbs: [],
      }),
    ).toEqual({
      by: 'table',
      venue: expect.objectContaining({ name: 'Stories Pourhouse' }),
    })
  })
})

describe('quizEvents', () => {
  it('makes a quiz event per session, at the venue, linking to the company', () => {
    const venue = { name: 'Stories', lat: -31.9505, lon: 115.8584 }
    const company = {
      id: 'dux-nuts',
      name: 'Dux Nuts',
      credit: 'Quiz nights from Dux Nuts',
    }
    expect(quizEvents(company, night(), venue, now)[0]).toEqual({
      id: 'dux-nuts:stories:2026-12-08T18:30',
      kind: 'event',
      name: 'Quiz night at Stories',
      type: 'quiz',
      start: '2026-12-08T18:30:00+08:00',
      end: '2026-12-08T20:30:00+08:00',
      endGuessed: true,
      allDay: false,
      venue: 'Stories',
      lat: -31.9505,
      lon: 115.8584,
      price: 'unknown',
      url: 'https://duxnuts.com.au/venues/',
      source: 'dux-nuts',
      credit: 'Quiz nights from Dux Nuts',
    })
  })
})
