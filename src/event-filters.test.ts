import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Event } from './event.ts'
import {
  isFree,
  isInRange,
  isOnNowOrLaterToday,
  isOnThisWeekend,
  isOnTonight,
  startsLater,
  thisWeekend,
  tonight,
  weekendName,
} from './event-filters.ts'

const kingsPark = { lat: -31.96, lon: 115.83 }

function event(overrides: Partial<Event> = {}): Event {
  return {
    id: 'test:1',
    kind: 'event',
    name: 'Brass on the Grass',
    start: '2026-12-09T19:30:00+08:00',
    end: '2026-12-09T21:00:00+08:00',
    allDay: false,
    venue: 'Victoria Gardens',
    lat: kingsPark.lat,
    lon: kingsPark.lon,
    price: 'unknown',
    source: 'test',
    credit: 'Test data',
    ...overrides,
  }
}

const allDay = (first: string, dayAfterLast: string) =>
  event({
    allDay: true,
    start: `${first}T00:00:00+08:00`,
    end: `${dayAfterLast}T00:00:00+08:00`,
  })

// 6 Dec 2026 is a Sunday, so the 9th is a Wednesday and the 12th and 13th are the weekend
const wednesday6pm = new Date('2026-12-09T18:00:00+08:00')

describe('isOnNowOrLaterToday', () => {
  it("counts one that's already started and still going", () => {
    const going = event({
      start: '2026-12-09T17:00:00+08:00',
      end: '2026-12-09T21:00:00+08:00',
    })
    expect(isOnNowOrLaterToday(going, wednesday6pm)).toBe(true)
  })

  it('counts one starting later tonight', () => {
    expect(isOnNowOrLaterToday(event(), wednesday6pm)).toBe(true)
  })

  it("leaves a listing that only gives its days out of the small hours, when it's still last night", () => {
    const market = allDay('2026-12-12', '2026-12-13')
    expect(
      isOnNowOrLaterToday(market, new Date('2026-12-12T02:10:00+08:00')),
    ).toBe(false)
    expect(
      isOnNowOrLaterToday(market, new Date('2026-12-12T05:00:00+08:00')),
    ).toBe(true)
    expect(
      isOnNowOrLaterToday(market, new Date('2026-12-12T23:00:00+08:00')),
    ).toBe(true)
  })

  it('still counts a late show in the small hours', () => {
    const late = event({
      start: '2026-12-12T01:00:00+08:00',
      end: '2026-12-12T04:00:00+08:00',
      price: 'free',
    })
    expect(
      isOnNowOrLaterToday(late, new Date('2026-12-12T02:10:00+08:00')),
    ).toBe(true)
  })

  it('leaves out one that finished earlier today', () => {
    const finished = event({
      start: '2026-12-09T10:00:00+08:00',
      end: '2026-12-09T17:00:00+08:00',
    })
    expect(isOnNowOrLaterToday(finished, wednesday6pm)).toBe(false)
  })

  it('leaves out one that starts tomorrow morning', () => {
    const tomorrow = event({
      start: '2026-12-10T09:00:00+08:00',
      end: '2026-12-10T11:00:00+08:00',
    })
    expect(isOnNowOrLaterToday(tomorrow, wednesday6pm)).toBe(false)
  })

  it('counts a day-only event until half an hour before midnight', () => {
    const today = allDay('2026-12-09', '2026-12-10')
    expect(
      isOnNowOrLaterToday(today, new Date('2026-12-09T23:30:00+08:00')),
    ).toBe(true)
    expect(
      isOnNowOrLaterToday(today, new Date('2026-12-09T23:40:00+08:00')),
    ).toBe(false)
  })

  it('leaves out one that finishes in under half an hour', () => {
    // Scitech shuts at 4 pm
    const oceans = event({
      start: '2026-12-09T09:30:00+08:00',
      end: '2026-12-09T16:00:00+08:00',
    })
    expect(
      isOnNowOrLaterToday(oceans, new Date('2026-12-09T15:58:00+08:00')),
    ).toBe(false)
    expect(
      isOnNowOrLaterToday(oceans, new Date('2026-12-09T15:30:00+08:00')),
    ).toBe(true)
  })

  it('leaves out a show once it has been going a quarter of an hour', () => {
    const comedy = event({
      start: '2026-12-07T20:00:00+08:00',
      end: '2026-12-07T21:00:00+08:00',
    })
    expect(
      isOnNowOrLaterToday(comedy, new Date('2026-12-07T20:10:00+08:00')),
    ).toBe(true)
    expect(
      isOnNowOrLaterToday(comedy, new Date('2026-12-07T20:20:00+08:00')),
    ).toBe(false)
  })

  it('keeps a free event under four hours after it starts, since you can wander in', () => {
    // The City of Perth's Christmas carollers, 6 to 9 pm
    const carollers = event({
      start: '2026-12-08T18:00:00+08:00',
      end: '2026-12-08T21:00:00+08:00',
      price: 'free',
    })
    expect(
      isOnNowOrLaterToday(carollers, new Date('2026-12-08T18:30:00+08:00')),
    ).toBe(true)
  })

  it('keeps a market or exhibition you can drop in on after it starts', () => {
    const market = event({
      start: '2026-12-09T16:00:00+08:00',
      end: '2026-12-09T21:00:00+08:00',
    })
    expect(isOnNowOrLaterToday(market, wednesday6pm)).toBe(true)
    const allDayPermit = allDay('2026-12-09', '2026-12-10')
    expect(isOnNowOrLaterToday(allDayPermit, wednesday6pm)).toBe(true)
  })

  it("goes by Perth's day when UTC is still on yesterday", () => {
    // 7 am Wednesday in Perth is 11 pm Tuesday in UTC
    const earlyMorning = new Date('2026-12-08T23:00:00Z')
    const lunchtime = event({
      start: '2026-12-09T12:00:00+08:00',
      end: '2026-12-09T14:00:00+08:00',
    })
    expect(isOnNowOrLaterToday(lunchtime, earlyMorning)).toBe(true)
  })
})

describe('thisWeekend', () => {
  it('is the coming Saturday and Sunday on a weekday', () => {
    const { start, end } = thisWeekend(wednesday6pm)
    expect(start.toISOString()).toBe('2026-12-11T16:00:00.000Z')
    expect(end.toISOString()).toBe('2026-12-13T16:00:00.000Z')
  })

  it("is the weekend you're in on a Sunday", () => {
    const { start } = thisWeekend(new Date('2026-12-13T15:00:00+08:00'))
    expect(start.toISOString()).toBe('2026-12-11T16:00:00.000Z')
  })

  it('is the next Saturday and Sunday from 6 pm on a Sunday', () => {
    const { start, end } = thisWeekend(new Date('2026-12-13T18:00:00+08:00'))
    expect(start.toISOString()).toBe('2026-12-18T16:00:00.000Z')
    expect(end.toISOString()).toBe('2026-12-20T16:00:00.000Z')
  })
})

describe('weekendName', () => {
  it('is this weekend through to Sunday afternoon', () => {
    expect(weekendName(wednesday6pm)).toBe('This weekend')
    expect(weekendName(new Date('2026-12-12T21:00:00+08:00'))).toBe(
      'This weekend',
    )
    expect(weekendName(new Date('2026-12-13T17:59:00+08:00'))).toBe(
      'This weekend',
    )
  })

  it('is next weekend from 6 pm on a Sunday', () => {
    expect(weekendName(new Date('2026-12-13T18:00:00+08:00'))).toBe(
      'Next weekend',
    )
    expect(weekendName(new Date('2026-12-13T23:30:00+08:00'))).toBe(
      'Next weekend',
    )
  })
})

describe('isOnThisWeekend', () => {
  it("looks at next weekend on a Sunday night, and leaves tonight's to Now", () => {
    const sundayNight = new Date('2026-12-13T19:00:00+08:00')
    const nextSaturday = event({
      start: '2026-12-19T19:30:00+08:00',
      end: '2026-12-19T21:00:00+08:00',
    })
    const tonight = event({
      start: '2026-12-13T20:00:00+08:00',
      end: '2026-12-13T22:00:00+08:00',
    })
    expect(isOnThisWeekend(nextSaturday, sundayNight)).toBe(true)
    expect(isOnThisWeekend(tonight, sundayNight)).toBe(false)
  })

  it('counts Saturday and Sunday from a Wednesday', () => {
    expect(
      isOnThisWeekend(allDay('2026-12-12', '2026-12-13'), wednesday6pm),
    ).toBe(true)
    expect(
      isOnThisWeekend(allDay('2026-12-13', '2026-12-14'), wednesday6pm),
    ).toBe(true)
  })

  it('leaves out Friday night and Monday', () => {
    const fridayNight = event({
      start: '2026-12-11T19:00:00+08:00',
      end: '2026-12-11T23:00:00+08:00',
    })
    expect(isOnThisWeekend(fridayNight, wednesday6pm)).toBe(false)
    expect(
      isOnThisWeekend(allDay('2026-12-14', '2026-12-15'), wednesday6pm),
    ).toBe(false)
  })

  it('counts something that runs from Friday into Saturday', () => {
    expect(
      isOnThisWeekend(allDay('2026-12-11', '2026-12-13'), wednesday6pm),
    ).toBe(true)
  })

  it("drops Saturday's events once it's Sunday", () => {
    const sunday = new Date('2026-12-13T10:00:00+08:00')
    expect(isOnThisWeekend(allDay('2026-12-12', '2026-12-13'), sunday)).toBe(
      false,
    )
    expect(isOnThisWeekend(allDay('2026-12-13', '2026-12-14'), sunday)).toBe(
      true,
    )
  })

  it('leaves out a Saturday show that finishes in under half an hour', () => {
    const saturdayAt258 = new Date('2026-12-12T14:58:00+08:00')
    const matinee = event({
      start: '2026-12-12T13:00:00+08:00',
      end: '2026-12-12T15:00:00+08:00',
    })
    expect(isOnThisWeekend(matinee, saturdayAt258)).toBe(false)
  })

  it('leaves out a Saturday show that started half an hour ago', () => {
    const circus = event({
      start: '2026-12-12T16:00:00+08:00',
      end: '2026-12-12T18:00:00+08:00',
    })
    expect(isOnThisWeekend(circus, new Date('2026-12-12T16:30:00+08:00'))).toBe(
      false,
    )
  })

  it("leaves out next weekend when it's Saturday", () => {
    const saturday = new Date('2026-12-12T09:00:00+08:00')
    expect(isOnThisWeekend(allDay('2026-12-19', '2026-12-20'), saturday)).toBe(
      false,
    )
  })
})

describe('on a phone set to another timezone', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('still goes by Perth time', () => {
    expect(isOnNowOrLaterToday(event(), wednesday6pm)).toBe(true)
    expect(
      isOnThisWeekend(allDay('2026-12-12', '2026-12-13'), wednesday6pm),
    ).toBe(true)
  })
})

describe('tonight', () => {
  const perth = (time: string) => new Date(`${time}:00+08:00`)

  it('is 6 pm to midnight from earlier in the day', () => {
    expect(tonight(perth('2026-12-09T14:00'))).toEqual({
      start: perth('2026-12-09T18:00'),
      end: perth('2026-12-10T00:00'),
    })
  })

  it('starts from now once it is past 6 pm', () => {
    expect(tonight(perth('2026-12-09T21:15'))).toEqual({
      start: perth('2026-12-09T21:15'),
      end: perth('2026-12-10T00:00'),
    })
  })

  it('is only the last few minutes near midnight', () => {
    expect(tonight(perth('2026-12-09T23:50'))).toEqual({
      start: perth('2026-12-09T23:50'),
      end: perth('2026-12-10T00:00'),
    })
  })

  it("is this evening after midnight, not last night's", () => {
    expect(tonight(perth('2026-12-10T00:30')).start).toEqual(
      perth('2026-12-10T18:00'),
    )
  })
})

describe('isOnTonight', () => {
  const at2pm = new Date('2026-12-09T14:00:00+08:00')

  it('counts one starting this evening', () => {
    expect(isOnTonight(event(), at2pm)).toBe(true)
  })

  it('counts one that started in the afternoon and runs into the evening', () => {
    const market = event({
      start: '2026-12-09T16:30:00+08:00',
      end: '2026-12-09T21:30:00+08:00',
    })
    expect(isOnTonight(market, at2pm)).toBe(true)
  })

  it('leaves out one that finishes before the evening has half an hour of it', () => {
    const afternoon = event({
      start: '2026-12-09T13:00:00+08:00',
      end: '2026-12-09T18:20:00+08:00',
    })
    expect(isOnTonight(afternoon, at2pm)).toBe(false)
  })

  it('leaves out one that starts after midnight', () => {
    const late = event({
      start: '2026-12-10T00:30:00+08:00',
      end: '2026-12-10T03:00:00+08:00',
    })
    expect(isOnTonight(late, at2pm)).toBe(false)
  })

  it('still drops a show from the real now once it has been going a quarter of an hour', () => {
    const show = event({
      start: '2026-12-09T19:30:00+08:00',
      end: '2026-12-09T21:00:00+08:00',
      price: 'paid',
    })
    expect(isOnTonight(show, new Date('2026-12-09T19:40:00+08:00'))).toBe(true)
    expect(isOnTonight(show, new Date('2026-12-09T19:50:00+08:00'))).toBe(false)
  })

  it('counts a day-only event on today', () => {
    expect(isOnTonight(allDay('2026-12-09', '2026-12-10'), at2pm)).toBe(true)
    expect(isOnTonight(allDay('2026-12-10', '2026-12-11'), at2pm)).toBe(false)
  })
})

describe('tonight on a London clock', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/London')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("is still Perth's evening", () => {
    // 2 pm in Perth is 6 am in London
    const at2pm = new Date('2026-12-09T06:00:00Z')
    expect(tonight(at2pm)).toEqual({
      start: new Date('2026-12-09T10:00:00Z'),
      end: new Date('2026-12-09T16:00:00Z'),
    })
    expect(isOnTonight(event(), at2pm)).toBe(true)
  })
})

describe('isInRange', () => {
  // About 1.1 km per 0.01 degrees of latitude
  const away = (km: number) =>
    event({ lat: kingsPark.lat - km / 111.2, lon: kingsPark.lon })

  it('takes events within 2 km on Walk', () => {
    expect(isInRange(away(1.5), kingsPark, 'walk')).toBe(true)
    expect(isInRange(away(5), kingsPark, 'walk')).toBe(false)
  })

  it('takes events within 15 km on Drive', () => {
    expect(isInRange(away(5), kingsPark, 'drive')).toBe(true)
    expect(isInRange(away(20), kingsPark, 'drive')).toBe(false)
  })

  it('takes events out to 25 km on the longer drive', () => {
    expect(isInRange(away(20), kingsPark, 'long drive')).toBe(true)
    expect(isInRange(away(26), kingsPark, 'long drive')).toBe(false)
  })
})

describe('isFree', () => {
  it('only counts events the source says are free', () => {
    expect(isFree(event({ price: 'free' }))).toBe(true)
    expect(isFree(event({ price: 'paid', priceFrom: 25 }))).toBe(false)
  })

  it("leaves out events where the price isn't known", () => {
    expect(isFree(event({ price: 'unknown' }))).toBe(false)
  })
})

describe('startsLater', () => {
  const now = new Date('2026-12-09T17:00:00+08:00')

  it('counts an event that starts more than an hour from now as later', () => {
    expect(startsLater(event(), now)).toBe(true)
    expect(
      startsLater(event({ start: '2026-12-09T18:00:00+08:00' }), now),
    ).toBe(false)
  })

  it("doesn't count one that's already on, a day-long one or a place", () => {
    expect(
      startsLater(event({ start: '2026-12-09T16:00:00+08:00' }), now),
    ).toBe(false)
    expect(startsLater(allDay('2026-12-09', '2026-12-10'), now)).toBe(false)
    const park = {
      id: 'way/1',
      kind: 'park',
      name: 'Hyde Park',
      lat: 0,
      lon: 0,
    }
    expect(startsLater(park, now)).toBe(false)
  })
})
