import { describe, expect, it } from 'vitest'
import { afterFor, describeAfter } from './after.ts'
import type { WeeklyHours } from './hours.ts'
import type { Kind, Place } from './place.ts'

// Given as Perth time
const perth = (dateAndTime: string) => new Date(`${dateAndTime}:00+08:00`)
const fridayEvening = perth('2026-12-11T18:30')
const mondayMorning = perth('2026-12-07T10:00')

const now = { when: 'now', freeOnly: false, withKids: false } as const
const tonight = { when: 'tonight', freeOnly: false, withKids: false } as const
const weekend = { when: 'weekend', freeOnly: false, withKids: false } as const

const everyDay = (open: number, close: number): WeeklyHours =>
  Array.from({ length: 7 }, () => [[open, close]])

const weekendOnly = (
  saturday: [number, number],
  sunday: [number, number],
): WeeklyHours => [[], [], [], [], [], [saturday], [sunday]]

// Noon to 10 pm
const lateNights = everyDay(720, 1320)
// 7 am to 3 pm
const mornings = everyDay(420, 900)
// 7 am to 7 pm, so half an hour left on Friday at 6:30
const shutsAtSeven = everyDay(420, 1140)

const beach: Place = {
  id: 'way/1',
  kind: 'beach',
  name: 'Cottesloe Beach',
  lat: -31.99,
  lon: 115.75,
  suburb: 'Cottesloe',
}

// Somewhere this far north of the beach
const metresAway = (
  metres: number,
  kind: Kind,
  name: string,
  hours?: WeeklyHours,
): Place => ({
  id: `node/${name}`,
  kind,
  name,
  lat: beach.lat + metres / 111_195,
  lon: beach.lon,
  suburb: 'Cottesloe',
  hours,
})

const gelare = metresAway(200, 'dessert', 'Gelare', lateNights)
const pub = metresAway(400, 'bar', 'Cottesloe Hotel', lateNights)

describe('afterFor, now', () => {
  it('suggests the nearest open café, ice cream shop or bar', () => {
    expect(afterFor(beach, [pub, gelare], [], now, fridayEvening)).toEqual({
      place: gelare,
      km: expect.closeTo(0.2, 3),
      opening: 'till 10 pm',
    })
  })

  it('goes as far as about a 10 minute walk and no further', () => {
    const nearEnough = metresAway(640, 'cafe', 'Near enough', lateNights)
    const tooFar = metresAway(700, 'cafe', 'Too far', lateNights)
    expect(afterFor(beach, [nearEnough], [], now, fridayEvening)?.place).toBe(
      nearEnough,
    )
    expect(afterFor(beach, [tooFar], [], now, fridayEvening)).toBeUndefined()
  })

  it('skips somewhere that shuts within the hour', () => {
    const closing = metresAway(100, 'cafe', 'Closing', shutsAtSeven)
    expect(afterFor(beach, [closing, pub], [], now, fridayEvening)?.place).toBe(
      pub,
    )
  })

  it('skips somewhere that is shut', () => {
    const breakfast = metresAway(100, 'cafe', 'Breakfast', mornings)
    expect(afterFor(beach, [breakfast], [], now, fridayEvening)).toBeUndefined()
  })

  it('skips a place that is already one of the picks on screen', () => {
    expect(
      afterFor(beach, [gelare, pub], [beach.id, gelare.id], now, fridayEvening)
        ?.place,
    ).toBe(pub)
  })

  it('only ever suggests cafés, ice cream shops, bars and restaurants', () => {
    const museum = metresAway(100, 'museum', 'Museum', lateNights)
    const park = metresAway(50, 'park', 'Park')
    expect(
      afterFor(beach, [museum, park], [], now, fridayEvening),
    ).toBeUndefined()
  })

  it('gives nothing under a café, a museum, an event, a zoo or a market', () => {
    for (const kind of [
      'cafe',
      'museum',
      'event',
      'zoo',
      'aquarium',
      'market',
      'restaurant',
    ] as const) {
      expect(
        afterFor({ ...beach, kind }, [gelare], [], now, fridayEvening),
      ).toBeUndefined()
    }
  })

  it('gives something under every outdoor kind and public art', () => {
    for (const kind of ['park', 'walk', 'lookout', 'beach', 'art'] as const) {
      expect(
        afterFor({ ...beach, kind }, [gelare], [], now, fridayEvening)?.place,
      ).toBe(gelare)
    }
  })

  it('says all night for somewhere that is open round the clock', () => {
    const allNight = metresAway(100, 'cafe', 'All night', everyDay(0, 1440))
    expect(afterFor(beach, [allNight], [], now, fridayEvening)?.opening).toBe(
      'all night',
    )
  })

  it('gives nothing with Free only on', () => {
    expect(
      afterFor(beach, [gelare], [], { ...now, freeOnly: true }, fridayEvening),
    ).toBeUndefined()
  })
})

describe('afterFor, restaurants', () => {
  const restaurant = metresAway(150, 'restaurant', 'Il Lido', lateNights)

  it('suggests a restaurant for dinner from 5 pm', () => {
    expect(
      afterFor(beach, [gelare, restaurant], [], now, fridayEvening)?.place,
    ).toBe(restaurant)
  })

  it('never suggests one before 5 pm for Now, even when it is open', () => {
    expect(
      afterFor(beach, [gelare, restaurant], [], now, perth('2026-12-11T15:00'))
        ?.place,
    ).toBe(gelare)
  })

  it('suggests one for Tonight and This weekend, which go from 7 pm', () => {
    const fridayAfternoon = perth('2026-12-11T14:00')
    expect(
      afterFor(beach, [restaurant], [], tonight, fridayAfternoon)?.place,
    ).toBe(restaurant)
    expect(
      afterFor(beach, [restaurant], [], weekend, fridayAfternoon)?.place,
    ).toBe(restaurant)
  })
})

describe('afterFor, with kids', () => {
  // Russell Square and what's round it in Northbridge, from the 7 Dec data
  const russellSquare: Place = {
    id: 'way/469596137',
    kind: 'park',
    name: 'Russell Square',
    lat: -31.94611,
    lon: 115.8555,
    suburb: 'Northbridge',
    facilities: ['playground', 'shade', 'drinking_water'],
  }
  const curate: Place = {
    id: 'node/6923875324',
    kind: 'bar',
    name: 'Curate',
    lat: -31.94847,
    lon: 115.85834,
    suburb: 'Northbridge',
    hours: [
      [[390, 1380]],
      [[390, 1380]],
      [[390, 1380]],
      [[390, 1380]],
      [[390, 1440]],
      [[420, 1500]],
      [],
    ],
  }
  const floraAndFauna: Place = {
    id: 'node/4810730422',
    kind: 'cafe',
    name: 'Flora and Fauna',
    lat: -31.94654,
    lon: 115.8597,
    suburb: 'Northbridge',
    hours: [[], ...everyDay(480, 840).slice(1)],
  }
  const cucciniGelato: Place = {
    id: 'node/13113183792',
    kind: 'dessert',
    name: 'Cuccini Gelato',
    lat: -31.9475,
    lon: 115.86046,
    suburb: 'Northbridge',
    hours: everyDay(720, 1320),
  }
  const nearby = [curate, floraAndFauna, cucciniGelato]
  const saturdayMorning = perth('2026-12-12T10:30')
  const withKids = { ...now, withKids: true }

  it('never suggests a bar or a café, which With kids leaves out', () => {
    expect(
      afterFor(russellSquare, nearby, [], now, saturdayMorning)?.place,
    ).toBe(curate)
    expect(
      afterFor(russellSquare, nearby, [], withKids, saturdayMorning),
    ).toBeUndefined()
  })

  it('never suggests a restaurant either', () => {
    const restaurant = metresAway(150, 'restaurant', 'Il Lido', lateNights)
    expect(
      afterFor(beach, [restaurant], [], withKids, fridayEvening),
    ).toBeUndefined()
  })

  it('still suggests ice cream', () => {
    expect(
      afterFor(russellSquare, nearby, [], withKids, perth('2026-12-12T14:00'))
        ?.place,
    ).toBe(cucciniGelato)
  })
})

describe('afterFor, this weekend', () => {
  // 4 pm to 11 pm on Saturday and Sunday
  const weekendBar = metresAway(
    300,
    'bar',
    'Weekend bar',
    weekendOnly([960, 1380], [960, 1380]),
  )

  it('goes by the hour from 7 pm on Saturday and Sunday', () => {
    expect(
      afterFor(beach, [weekendBar], [], weekend, mondayMorning)?.opening,
    ).toBe('Sat and Sun till 11 pm')
  })

  it('skips somewhere only open in the daytime', () => {
    const brunch = metresAway(100, 'cafe', 'Brunch', mornings)
    expect(
      afterFor(beach, [brunch], [], weekend, mondayMorning),
    ).toBeUndefined()
  })

  it('needs the whole hour from 7 pm', () => {
    const early = metresAway(
      100,
      'cafe',
      'Early',
      weekendOnly([960, 1170], [960, 1170]),
    )
    expect(afterFor(beach, [early], [], weekend, mondayMorning)).toBeUndefined()
  })

  it('only gives the first evening when Sunday shuts earlier', () => {
    const lateSaturday = metresAway(
      100,
      'bar',
      'Late Saturday',
      weekendOnly([960, 1380], [960, 1260]),
    )
    expect(
      afterFor(beach, [lateSaturday], [], weekend, mondayMorning)?.opening,
    ).toBe('Sat till 11 pm')
  })

  it('leaves Saturday out once Saturday evening has started', () => {
    expect(
      afterFor(beach, [weekendBar], [], weekend, perth('2026-12-12T20:00'))
        ?.opening,
    ).toBe('Sun till 11 pm')
  })

  it('looks at next weekend from Sunday evening, like the switch', () => {
    const saturdayOnly = metresAway(
      100,
      'bar',
      'Saturday only',
      weekendOnly([960, 1380], [0, 0]),
    )
    expect(
      afterFor(beach, [saturdayOnly], [], weekend, perth('2026-12-13T17:00')),
    ).toBeUndefined()
    expect(
      afterFor(beach, [saturdayOnly], [], weekend, perth('2026-12-13T19:00'))
        ?.opening,
    ).toBe('Sat till 11 pm')
  })
})

describe('afterFor, tonight', () => {
  const fridayAfternoon = perth('2026-12-11T14:00')
  // Noon to 7:30 pm, so half an hour from 7
  const shutsAtHalfSeven = everyDay(720, 1170)
  // 7 am to 8 pm, so the hour from 7 and no more
  const shutsAtEight = everyDay(420, 1200)

  it('goes by the hour from 7 pm when planning from the afternoon', () => {
    expect(afterFor(beach, [pub], [], tonight, fridayAfternoon)?.opening).toBe(
      'till 10 pm',
    )
  })

  it('needs the whole hour from 7 pm', () => {
    const early = metresAway(100, 'cafe', 'Early', shutsAtHalfSeven)
    const justEnough = metresAway(150, 'cafe', 'Just enough', shutsAtEight)
    expect(
      afterFor(beach, [early, justEnough], [], tonight, fridayAfternoon),
    ).toEqual({
      place: justEnough,
      km: expect.closeTo(0.15, 3),
      opening: 'till 8 pm',
    })
  })

  it('skips somewhere that only opens later in the evening', () => {
    const late = metresAway(100, 'bar', 'Late', everyDay(1260, 1560))
    expect(
      afterFor(beach, [late], [], tonight, fridayAfternoon),
    ).toBeUndefined()
  })

  it('goes from the start of the evening once that is after 7 pm', () => {
    expect(
      afterFor(beach, [gelare], [], tonight, perth('2026-12-11T21:30')),
    ).toBeUndefined()
    expect(
      afterFor(beach, [gelare], [], tonight, perth('2026-12-11T20:30'))
        ?.opening,
    ).toBe('till 10 pm')
  })

  it('gives nothing with Free only on', () => {
    expect(
      afterFor(
        beach,
        [gelare],
        [],
        { ...tonight, freeOnly: true },
        fridayAfternoon,
      ),
    ).toBeUndefined()
  })
})

describe('describeAfter', () => {
  it('writes the line and what VoiceOver reads for it', () => {
    expect(
      describeAfter({ place: gelare, km: 0.2, opening: 'till 10 pm' }),
    ).toEqual({
      name: 'Gelare',
      kind: 'ice cream',
      detail: '200 m · till 10 pm',
      label:
        'After this, Gelare, ice cream, 200 metres, open till 10 pm, in Google Maps',
    })
  })

  it('cuts a long name short at a word, with the whole name still read out', () => {
    const named = (name: string) =>
      describeAfter({
        place: { ...pub, name },
        km: 0.1,
        opening: 'till 10:30 pm',
      })
    expect(named('James Parker Sushi & Sake').name).toBe('James Parker…')
    expect(named('James Parker Sushi & Sake').label).toContain(
      'James Parker Sushi & Sake',
    )
    expect(named('The Brass Monkey').name).toBe('The Brass Monkey')
    expect(named('Northbridge Brewing Company').name).toBe('Northbridge…')
    expect(named('Gelatissimo-Northbridge').name).toBe('Gelatissimo-Nort…')
  })

  it('reads the weekend evenings as part of the sentence', () => {
    expect(
      describeAfter({ place: pub, km: 0.4, opening: 'Sat and Sun till 11 pm' })
        .label,
    ).toBe(
      'After this, Cottesloe Hotel, bar, 400 metres, open Sat and Sun till 11 pm, in Google Maps',
    )
  })

  it('rounds to the nearest 50 m and never says less than 50', () => {
    const at = (km: number) =>
      describeAfter({ place: pub, km, opening: 'till 10 pm' }).detail
    expect(at(0.234)).toBe('250 m · till 10 pm')
    expect(at(0.01)).toBe('50 m · till 10 pm')
  })

  it('calls a pub a pub', () => {
    const pub = {
      ...metresAway(150, 'bar', 'The Brisbane', lateNights),
      pub: true as const,
    }
    expect(
      describeAfter({ place: pub, km: 0.15, opening: 'till 11 pm' }).kind,
    ).toBe('pub')
  })

  it('says what a restaurant serves, keeping the capital on where it is from', () => {
    const kind = (cuisine: string) =>
      describeAfter({
        place: {
          ...metresAway(150, 'restaurant', 'Nahm', lateNights),
          cuisine,
        },
        km: 0.15,
        opening: 'till 10 pm',
      }).kind
    expect(kind('Thai')).toBe('Thai')
    expect(kind('pizza')).toBe('pizza')
  })

  it('says what a sweet treat sells rather than ice cream', () => {
    const bubbleTea = {
      ...metresAway(150, 'dessert', 'T4 Tea For U', lateNights),
      treat: 'bubble tea',
    }
    const line = describeAfter({
      place: bubbleTea,
      km: 0.15,
      opening: 'till 9 pm',
    })
    expect(line.kind).toBe('bubble tea')
    expect(line.label).toBe(
      'After this, T4 Tea For U, bubble tea, 150 metres, open till 9 pm, in Google Maps',
    )
  })

  it('names a café in lower case', () => {
    const cafe = metresAway(100, 'cafe', 'Kiosk', lateNights)
    expect(
      describeAfter({ place: cafe, km: 0.1, opening: 'till 10 pm' }).kind,
    ).toBe('café')
  })
})

it('never recommends a bar on its usual hours alone', () => {
  const unlisted = metresAway(50, 'bar', 'Unlisted')
  for (const switches of [now, tonight, weekend]) {
    expect(
      afterFor(beach, [unlisted, pub], [], switches, fridayEvening)?.place,
    ).toBe(pub)
  }
})
