import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WeeklyHours } from './hours.ts'
import type { Kind, Place } from './place.ts'
import type { Event } from './event.ts'
import type { SunTimes } from './sun.ts'
import {
  conditionsFor,
  describeOpening,
  eventsFor,
  isFree,
  isSunsetSoon,
  placesFor,
} from './switches.ts'
import type { Forecast, Hour } from './weather.ts'

// Monday 7 Dec 2026, given as Perth time
const perth = (dateAndTime: string) => new Date(`${dateAndTime}:00+08:00`)
const mondayMorning = perth('2026-12-07T10:00')
// Monday's sunrise and sunset in Perth
const sun: SunTimes = {
  sunrise: perth('2026-12-07T05:03'),
  sunset: perth('2026-12-07T19:12'),
}

const weekdays = (open: number, close: number): WeeklyHours => [
  [[open, close]],
  [[open, close]],
  [[open, close]],
  [[open, close]],
  [[open, close]],
  [],
  [],
]

const place = (kind: Kind, extra: Partial<Place> = {}): Place => ({
  id: `${kind}/${extra.name ?? kind}`,
  kind,
  name: extra.name ?? kind,
  lat: -31.95,
  lon: 115.86,
  ...extra,
})

const park = place('park')
// 7 am to 3 pm on weekdays
const cafe = place('cafe', { hours: weekdays(420, 900) })
// Shuts at 10:15 on weekdays, so a quarter of an hour after Monday morning
const closingCafe = place('cafe', {
  name: 'Closing',
  hours: weekdays(420, 615),
})
const freeMuseum = place('museum', {
  free: true,
  hours: [[], [], [], [], [], [[600, 960]], [[600, 960]]],
})
const paidGallery = place('gallery', {
  hours: [[], [], [], [], [], [[600, 960]], []],
})

describe('placesFor, now', () => {
  const now = { when: 'now', freeOnly: false } as const

  it('keeps outdoor places, which have no hours', () => {
    expect(placesFor([park], now, mondayMorning, sun)).toEqual([park])
  })

  it('keeps a café that is open for a while yet', () => {
    expect(placesFor([cafe], now, mondayMorning, sun)).toEqual([cafe])
  })

  it('leaves out a café that shuts within half an hour', () => {
    expect(placesFor([closingCafe], now, mondayMorning, sun)).toEqual([])
  })

  it('leaves out a café that is shut', () => {
    expect(placesFor([cafe], now, perth('2026-12-07T19:00'), sun)).toEqual([])
  })

  it('goes by Perth time when the phone is somewhere else', () => {
    // 7:30 on Monday morning in Perth, while it's still Sunday in UTC and the café's shut all day
    expect(
      placesFor([cafe], now, new Date('2026-12-06T23:30:00Z'), sun),
    ).toEqual([cafe])
  })
})

describe('placesFor, this weekend', () => {
  const weekend = { when: 'weekend', freeOnly: false } as const

  it('keeps places open on Saturday or Sunday and outdoor ones', () => {
    expect(
      placesFor(
        [park, cafe, freeMuseum, paidGallery],
        weekend,
        mondayMorning,
        sun,
      ),
    ).toEqual([park, freeMuseum, paidGallery])
  })

  it('drops what has already shut for the weekend by Sunday', () => {
    expect(
      placesFor([paidGallery], weekend, perth('2026-12-13T12:00'), sun),
    ).toEqual([])
  })

  it('keeps places open next weekend from Sunday evening', () => {
    expect(
      placesFor([paidGallery], weekend, perth('2026-12-13T19:00'), sun),
    ).toEqual([paidGallery])
  })
})

describe('placesFor, tonight', () => {
  const tonight = { when: 'tonight', freeOnly: false } as const
  const at2pm = perth('2026-12-07T14:00')
  const shutsAtFour = place('cafe', {
    name: 'Shuts at four',
    hours: weekdays(420, 960),
  })
  // 5 pm to midnight on weekdays
  const bar = place('bar', { hours: weekdays(1020, 1440) })

  it('leaves out the cafés that shut at 4 and keeps the bars, planning from the afternoon', () => {
    expect(placesFor([park, shutsAtFour, bar], tonight, at2pm, sun)).toEqual([
      park,
      bar,
    ])
  })

  it('keeps a café open for the first hour of the evening', () => {
    const tillSeven = place('cafe', { hours: weekdays(420, 1140) })
    expect(placesFor([tillSeven], tonight, at2pm, sun)).toEqual([tillSeven])
  })

  it('looks from now once the evening has started', () => {
    expect(placesFor([bar], tonight, perth('2026-12-07T23:15'), sun)).toEqual(
      [],
    )
    expect(placesFor([bar], tonight, perth('2026-12-07T21:00'), sun)).toEqual([
      bar,
    ])
  })

  it('leaves Free only to the free places, the same as Now', () => {
    const freeTonight = { when: 'tonight', freeOnly: true } as const
    expect(placesFor([park, bar], freeTonight, at2pm, sun)).toEqual([park])
  })
})

describe('placesFor, tonight, on a London clock', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/London')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("goes by Perth's evening", () => {
    const tonight = { when: 'tonight', freeOnly: false } as const
    const shutsAtFour = place('cafe', { hours: weekdays(420, 960) })
    const bar = place('bar', { hours: weekdays(1020, 1440) })
    // 2 pm on Monday in Perth, 6 am in London
    const at2pm = new Date('2026-12-07T06:00:00Z')
    expect(placesFor([shutsAtFour, bar], tonight, at2pm, sun)).toEqual([bar])
    expect(describeOpening(bar, 'tonight', at2pm)).toBe(
      'from 5 pm, till midnight',
    )
  })
})

describe('free only', () => {
  it('keeps outdoor places and museums and galleries tagged free', () => {
    const weekend = { when: 'weekend', freeOnly: true } as const
    expect(
      placesFor([park, freeMuseum, paidGallery], weekend, mondayMorning, sun),
    ).toEqual([park, freeMuseum])
  })

  it('counts every outdoor place as free and a café as not', () => {
    expect(isFree(place('beach'))).toBe(true)
    expect(isFree(cafe)).toBe(false)
  })

  it('counts public art as free, and never a zoo, an aquarium, a market or a restaurant', () => {
    expect(isFree(place('art'))).toBe(true)
    for (const kind of ['zoo', 'aquarium', 'market', 'restaurant'] as const) {
      expect(isFree(place(kind, { hours: weekdays(540, 1020) }))).toBe(false)
    }
  })
})

describe('placesFor, restaurants', () => {
  const now = { when: 'now', freeOnly: false } as const
  const tonight = { when: 'tonight', freeOnly: false } as const
  // 11 am to 10 pm on weekdays
  const restaurant = place('restaurant', { hours: weekdays(660, 1320) })

  it('leaves them out of Now before 5 pm, even when they are open', () => {
    expect(
      placesFor([restaurant], now, perth('2026-12-07T12:00'), sun),
    ).toEqual([])
    expect(
      placesFor([restaurant], now, perth('2026-12-07T16:59'), sun),
    ).toEqual([])
  })

  it('keeps them in Now from 5 pm while they are open', () => {
    expect(
      placesFor([restaurant], now, perth('2026-12-07T17:00'), sun),
    ).toEqual([restaurant])
    expect(
      placesFor([restaurant], now, perth('2026-12-07T21:45'), sun),
    ).toEqual([])
  })

  it('keeps them for Tonight, even when planning from the morning', () => {
    expect(placesFor([restaurant], tonight, mondayMorning, sun)).toEqual([
      restaurant,
    ])
  })

  it("leaves the rest of Now's places alone in the morning", () => {
    expect(placesFor([park, cafe], now, mondayMorning, sun)).toEqual([
      park,
      cafe,
    ])
  })
})

describe('describeOpening', () => {
  it('says when a café closes for Now', () => {
    expect(describeOpening(cafe, 'now', mondayMorning)).toBe('open till 3 pm')
  })

  it('says the weekend hours for This weekend', () => {
    expect(describeOpening(paidGallery, 'weekend', mondayMorning)).toBe(
      'Sat 10 am to 4 pm',
    )
  })

  it("says next weekend's hours on a Sunday night", () => {
    expect(
      describeOpening(paidGallery, 'weekend', perth('2026-12-13T19:00')),
    ).toBe('Sat 10 am to 4 pm')
  })

  it('says nothing for an outdoor place', () => {
    expect(describeOpening(park, 'now', mondayMorning)).toBeUndefined()
    expect(describeOpening(park, 'tonight', mondayMorning)).toBeUndefined()
  })

  it('says when a café open into the evening shuts, for Tonight', () => {
    const tillNine = place('cafe', { hours: weekdays(420, 1260) })
    expect(describeOpening(tillNine, 'tonight', mondayMorning)).toBe(
      'till 9 pm',
    )
  })

  it('says when a bar opens and shuts, for Tonight', () => {
    const bar = place('bar', { hours: weekdays(1200, 1560) })
    expect(describeOpening(bar, 'tonight', mondayMorning)).toBe(
      'from 8 pm, till 2 am',
    )
  })

  it("says a café that's shut all evening is shut tonight", () => {
    expect(describeOpening(cafe, 'tonight', mondayMorning)).toBe('shut tonight')
  })

  it('says when a shut café opens next', () => {
    expect(describeOpening(cafe, 'now', perth('2026-12-07T19:00'))).toBe(
      'shut now, opens Tue 7 am',
    )
  })

  it("says a café that's shut all weekend is shut this weekend", () => {
    expect(describeOpening(cafe, 'weekend', mondayMorning)).toBe(
      'shut this weekend',
    )
  })

  it('says next weekend from a Sunday night', () => {
    expect(describeOpening(cafe, 'weekend', perth('2026-12-13T19:00'))).toBe(
      'shut next weekend',
    )
  })
})

describe('placesFor after dark', () => {
  const now = { when: 'now', freeOnly: false } as const
  const trail = place('walk')
  const beach = place('beach')
  const lookout = place('lookout')

  it('leaves walking trails out from half an hour after sunset', () => {
    expect(
      placesFor(
        [park, trail, beach, lookout],
        now,
        perth('2026-12-07T19:42'),
        sun,
      ),
    ).toEqual([park, beach, lookout])
  })

  it('keeps them for the half hour after sunset', () => {
    expect(placesFor([trail], now, perth('2026-12-07T19:41'), sun)).toEqual([
      trail,
    ])
  })

  it('leaves them out in the small hours', () => {
    expect(placesFor([trail], now, perth('2026-12-07T04:30'), sun)).toEqual([])
  })

  it('brings them back at sunrise', () => {
    expect(placesFor([trail], now, perth('2026-12-07T05:03'), sun)).toEqual([
      trail,
    ])
  })

  it('keeps them at midday', () => {
    expect(placesFor([trail], now, perth('2026-12-07T12:00'), sun)).toEqual([
      trail,
    ])
  })

  it('keeps them for Tonight from a summer afternoon, since the evening starts in daylight', () => {
    const tonight = { when: 'tonight', freeOnly: false } as const
    expect(placesFor([trail], tonight, perth('2026-12-07T14:00'), sun)).toEqual(
      [trail],
    )
  })

  it('leaves them out of Tonight once the evening starts after dark', () => {
    const tonight = { when: 'tonight', freeOnly: false } as const
    // Sunset at 5:20 pm in June, so it's dark by 6
    const winter: SunTimes = {
      sunrise: perth('2027-06-21T07:16'),
      sunset: perth('2027-06-21T17:20'),
    }
    expect(
      placesFor([park, trail], tonight, perth('2027-06-21T14:00'), winter),
    ).toEqual([park])
    expect(placesFor([trail], tonight, perth('2026-12-07T21:00'), sun)).toEqual(
      [],
    )
  })

  it('keeps them for This weekend, whatever the time', () => {
    const weekend = { when: 'weekend', freeOnly: false } as const
    expect(placesFor([trail], weekend, perth('2026-12-07T21:45'), sun)).toEqual(
      [trail],
    )
  })
})

describe('isSunsetSoon', () => {
  it('is on from an hour and a half before sunset for Now', () => {
    expect(isSunsetSoon('now', perth('2026-12-07T17:42'), sun)).toBe(true)
    expect(isSunsetSoon('now', perth('2026-12-07T18:15'), sun)).toBe(true)
  })

  it('is not on yet a minute earlier', () => {
    expect(isSunsetSoon('now', perth('2026-12-07T17:41'), sun)).toBe(false)
  })

  it('is over once the sun is down', () => {
    expect(isSunsetSoon('now', perth('2026-12-07T19:12'), sun)).toBe(false)
  })

  it('is never on at midday', () => {
    expect(isSunsetSoon('now', perth('2026-12-07T12:00'), sun)).toBe(false)
  })

  it('is on for Tonight from the afternoon when the sun goes down in the evening', () => {
    expect(isSunsetSoon('tonight', perth('2026-12-07T14:00'), sun)).toBe(true)
    expect(isSunsetSoon('tonight', perth('2026-12-07T18:30'), sun)).toBe(true)
  })

  it('is over for Tonight once the sun is down', () => {
    expect(isSunsetSoon('tonight', perth('2026-12-07T19:30'), sun)).toBe(false)
  })

  it('is never on for Tonight in winter, when the sun goes down before 6', () => {
    const winter: SunTimes = {
      sunrise: perth('2027-06-21T07:16'),
      sunset: perth('2027-06-21T17:20'),
    }
    expect(isSunsetSoon('tonight', perth('2027-06-21T14:00'), winter)).toBe(
      false,
    )
  })

  it('is never on for This weekend, which is not about a time of day', () => {
    expect(isSunsetSoon('weekend', perth('2026-12-07T18:15'), sun)).toBe(false)
  })
})

// Monday's forecast from midnight, the same every hour
function allDay(hour: Partial<Hour>): Forecast {
  const { temperature = 24, rainChance = 0, code = 0 } = hour
  return {
    name: 'Perth CBD',
    lat: -31.9523,
    lon: 115.8613,
    temperature: Array(24).fill(temperature),
    rainChance: Array(24).fill(rainChance),
    code: Array(24).fill(code),
    startsAt: perth('2026-12-07T00:00').getTime(),
  }
}

describe('conditionsFor', () => {
  const mild = allDay({})
  const wet = allDay({ rainChance: 80, code: 63 })
  const hot = allDay({ temperature: 38 })
  const beforeSunset = perth('2026-12-07T18:15')
  const afternoon = perth('2026-12-07T14:00')

  it('is the sunset an hour before it, the same as with no forecast', () => {
    expect(conditionsFor('now', beforeSunset, sun, mild)).toBe('sunset')
    expect(conditionsFor('now', beforeSunset, sun)).toBe('sunset')
  })

  it('is wet when rain is likely, so a wet sunset gets no boost', () => {
    expect(conditionsFor('now', beforeSunset, sun, wet)).toBe('wet')
  })

  it('is hot on a 38° afternoon', () => {
    expect(conditionsFor('now', afternoon, sun, hot)).toBe('hot')
  })

  it('goes with the sunset over the heat at the end of a hot afternoon', () => {
    expect(conditionsFor('now', perth('2026-12-07T17:50'), sun, hot)).toBe(
      'sunset',
    )
  })

  it('changes nothing on a mild afternoon', () => {
    expect(conditionsFor('now', afternoon, sun, mild)).toBe('usual')
  })

  it("changes nothing when the forecast doesn't cover the hour", () => {
    const tuesday: SunTimes = {
      sunrise: perth('2026-12-08T05:03'),
      sunset: perth('2026-12-08T19:13'),
    }
    expect(conditionsFor('now', perth('2026-12-08T14:00'), tuesday, wet)).toBe(
      'usual',
    )
  })

  it('is dark from half an hour after sunset until sunrise', () => {
    expect(conditionsFor('now', perth('2026-12-07T21:00'), sun, mild)).toBe(
      'dark',
    )
    expect(conditionsFor('now', perth('2026-12-07T21:00'), sun)).toBe('dark')
    expect(conditionsFor('now', perth('2026-12-07T04:30'), sun, mild)).toBe(
      'dark',
    )
  })

  it("isn't dark yet in the half hour after the sun goes down", () => {
    expect(conditionsFor('now', perth('2026-12-07T19:30'), sun, mild)).toBe(
      'usual',
    )
  })

  it('goes with the rain over the dark, since both put the outdoors last', () => {
    expect(conditionsFor('now', perth('2026-12-07T21:00'), sun, wet)).toBe(
      'wet',
    )
  })

  it('goes with the dark over the heat on a hot night', () => {
    expect(conditionsFor('now', perth('2026-12-07T21:00'), sun, hot)).toBe(
      'dark',
    )
  })

  it('is dark for Tonight once the evening it looks from is', () => {
    expect(conditionsFor('tonight', perth('2026-12-07T21:00'), sun, mild)).toBe(
      'dark',
    )
  })

  it('ranks Tonight for the sunset from the afternoon', () => {
    expect(conditionsFor('tonight', afternoon, sun, mild)).toBe('sunset')
  })

  it('goes by the forecast for 6 pm for Tonight, not the hour it is now', () => {
    const wetEvening: Forecast = {
      ...mild,
      rainChance: mild.rainChance.map((_, hour) => (hour >= 18 ? 80 : 0)),
      code: mild.code.map((_, hour) => (hour >= 18 ? 63 : 0)),
    }
    expect(conditionsFor('now', afternoon, sun, wetEvening)).toBe('usual')
    expect(conditionsFor('tonight', afternoon, sun, wetEvening)).toBe('wet')
  })

  it('never makes Tonight hot, since the heat rule stops at 6 pm', () => {
    const after: SunTimes = { ...sun, sunset: perth('2026-12-07T17:00') }
    expect(conditionsFor('tonight', afternoon, after, hot)).not.toBe('hot')
  })

  it('never changes This weekend, whatever the weather', () => {
    expect(conditionsFor('weekend', afternoon, sun, wet)).toBe('usual')
    expect(conditionsFor('weekend', afternoon, sun, hot)).toBe('usual')
  })
})

describe('placesFor on a hot afternoon', () => {
  const trail = place('walk')
  const beach = place('beach')
  const afternoon = perth('2026-12-07T14:00')

  it('leaves walking trails out of Now', () => {
    const now = { when: 'now', freeOnly: false } as const
    expect(placesFor([park, trail, beach], now, afternoon, sun, 'hot')).toEqual(
      [park, beach],
    )
  })

  it('keeps them in any other weather', () => {
    const now = { when: 'now', freeOnly: false } as const
    expect(placesFor([trail], now, afternoon, sun, 'wet')).toEqual([trail])
    expect(placesFor([trail], now, afternoon, sun, 'usual')).toEqual([trail])
  })

  it('keeps them for This weekend', () => {
    const weekend = { when: 'weekend', freeOnly: false } as const
    expect(placesFor([trail], weekend, afternoon, sun, 'hot')).toEqual([trail])
  })
})

describe('eventsFor', () => {
  const event = (
    name: string,
    start: string,
    end: string,
    price: Event['price'],
  ): Event => ({
    id: `test:${name}`,
    kind: 'event',
    name,
    start: `${start}:00+08:00`,
    end: `${end}:00+08:00`,
    allDay: false,
    venue: 'Wellington Square',
    lat: -31.95,
    lon: 115.87,
    price,
    source: 'test',
    credit: 'Test data',
  })
  const tonight = event(
    'Tonight',
    '2026-12-07T18:00',
    '2026-12-07T21:00',
    'free',
  )
  const saturday = event(
    'Saturday',
    '2026-12-12T10:00',
    '2026-12-12T14:00',
    'free',
  )
  const paidSaturday = event(
    'Paid',
    '2026-12-12T20:00',
    '2026-12-12T23:00',
    'paid',
  )
  const notSure = event(
    'Not sure',
    '2026-12-07T18:00',
    '2026-12-07T21:00',
    'unknown',
  )
  const names = (events: Event[]) => events.map(({ name }) => name)
  const all = [tonight, saturday, paidSaturday, notSure]

  it("keeps what's on later today for Now", () => {
    expect(
      names(eventsFor(all, { when: 'now', freeOnly: false }, mondayMorning)),
    ).toEqual(['Tonight', 'Not sure'])
  })

  it('keeps what is on at the weekend for This weekend', () => {
    expect(
      names(
        eventsFor(all, { when: 'weekend', freeOnly: false }, mondayMorning),
      ),
    ).toEqual(['Saturday', 'Paid'])
  })

  it("keeps what's on this evening for Tonight", () => {
    const afternoon = event(
      'Afternoon',
      '2026-12-07T12:00',
      '2026-12-07T15:00',
      'free',
    )
    expect(
      names(
        eventsFor(
          [...all, afternoon],
          { when: 'tonight', freeOnly: false },
          mondayMorning,
        ),
      ),
    ).toEqual(['Tonight', 'Not sure'])
  })

  it("leaves out anything that isn't surely free for Free only", () => {
    expect(
      names(eventsFor(all, { when: 'now', freeOnly: true }, mondayMorning)),
    ).toEqual(['Tonight'])
    expect(
      names(eventsFor(all, { when: 'weekend', freeOnly: true }, mondayMorning)),
    ).toEqual(['Saturday'])
  })

  // Scitech's Oceans has a session most days, each with the same listing link
  const oceans = (start: string, end: string): Event => ({
    ...event('Oceans', start, end, 'paid'),
    id: `test:oceans:${start}`,
    venue: 'Scitech',
    url: 'https://www.eventfinda.com.au/2026/oceans-the-world-beneath-the-waves/perth',
  })

  it('shows a listing with sessions on Saturday and Sunday once, on Saturday', () => {
    const sunday = oceans('2026-12-13T09:30', '2026-12-13T16:00')
    const saturday = oceans('2026-12-12T09:30', '2026-12-12T16:00')
    const kept = eventsFor(
      [sunday, saturday, paidSaturday],
      { when: 'weekend', freeOnly: false },
      mondayMorning,
    )
    expect(kept.map(({ id }) => id)).toEqual([saturday.id, paidSaturday.id])
  })

  it('moves on to the next session when the one on now is nearly over', () => {
    // Hudsons Circus, with shows at 1 pm and 4 pm on a Saturday
    const circus = (start: string, end: string): Event => ({
      ...event('Hudsons Circus', start, end, 'paid'),
      id: `test:circus:${start}`,
      url: 'https://www.eventfinda.com.au/2026/hudsons-circus/perth',
    })
    const matinee = circus('2026-12-12T13:00', '2026-12-12T15:00')
    const afternoon = circus('2026-12-12T16:00', '2026-12-12T18:00')
    for (const when of ['now', 'weekend'] as const) {
      const kept = eventsFor(
        [matinee, afternoon],
        { when, freeOnly: false },
        perth('2026-12-12T14:58'),
      )
      expect(kept.map(({ id }) => id)).toEqual([afternoon.id])
    }
  })

  it('shows a permit on twice today once, on the session that comes first', () => {
    const lunch = event(
      'Busking',
      '2026-12-07T12:00',
      '2026-12-07T14:00',
      'free',
    )
    const evening = {
      ...event('Busking', '2026-12-07T17:00', '2026-12-07T19:00', 'free'),
      id: 'test:Busking later',
    }
    const elsewhere = {
      ...event('Busking', '2026-12-07T17:00', '2026-12-07T19:00', 'free'),
      id: 'test:Busking elsewhere',
      venue: 'Forrest Place',
    }
    const kept = eventsFor(
      [evening, lunch, elsewhere],
      { when: 'now', freeOnly: false },
      mondayMorning,
    )
    expect(kept.map(({ id }) => id)).toEqual([lunch.id, elsewhere.id])
  })
})

describe('places with no listed hours', () => {
  it.each([
    ['cafe', '08T10:00', true],
    ['cafe', '08T15:00', false],
    ['cafe', '12T09:30', true],
    ['cafe', '12T08:30', false],
    ['restaurant', '11T20:30', true],
    ['restaurant', '08T20:30', false],
    ['restaurant', '08T12:30', false],
    ['market', '12T09:30', true],
    ['market', '08T09:30', false],
    ['bar', '11T22:30', true],
    ['bar', '13T22:30', false],
    ['dessert', '11T11:30', false],
    ['gallery', '11T16:30', false],
    ['museum', '11T09:30', false],
    ['zoo', '11T09:30', true],
    ['aquarium', '11T08:30', false],
  ] as const)('uses the usual window for %s on Dec %s', (kind, time, open) => {
    const result = placesFor(
      [place(kind)],
      { when: 'now', freeOnly: false },
      perth('2026-12-' + time),
      sun,
    )
    expect(result).toHaveLength(open ? 1 : 0)
  })

  it.each(['now', 'tonight', 'weekend'] as const)(
    'never quotes guessed hours for %s',
    (when) => {
      expect(describeOpening(place('cafe'), when, mondayMorning)).toBe(
        'Hours not listed',
      )
    },
  )

  it('uses the window for Tonight and This weekend without overriding real hours', () => {
    const market = place('market')
    const bar = place('bar')
    const picks = [market, bar, cafe]
    expect(
      placesFor(
        picks,
        { when: 'tonight', freeOnly: false },
        mondayMorning,
        sun,
      ),
    ).toEqual([bar])
    expect(
      placesFor(
        picks,
        { when: 'weekend', freeOnly: false },
        mondayMorning,
        sun,
      ),
    ).toEqual([market, bar])
  })
})
