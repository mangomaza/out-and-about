import { describe, expect, it } from 'vitest'
import {
  CREDIT,
  cityOfPerth,
  daysOn,
  isForThePublic,
  tidyName,
  toEvents,
  typeOf,
  venueOf,
  type Permit,
} from './city-of-perth.ts'

// The layer stores every day at 7:10 am UTC, which is 3:10 pm in Perth
const storedDay = (day: string) => Date.parse(`${day}T07:10:00Z`)

function permit(attributes: Partial<Permit['attributes']> = {}): Permit {
  return {
    attributes: {
      PERMIT_NUM: 'EVI-2026/187',
      EVT_DESC: 'Brass on the Grass 2026',
      PROPERTY_ADDRESS:
        '"FORESHORE & VICTORIA GARDENS"\r10 Royal Street\rEAST PERTH WA  6004   ',
      EVT_START: storedDay('2026-12-06'),
      EVT_FINISH: storedDay('2026-12-06'),
      SCHEDULE: null,
      EVT_STYLE: 'Community,Concert,Food and drink',
      PUBLIC_PRIVATE: 'Public',
      EVT_STATUS: 'Approved subject to condition adherence',
      ...attributes,
    },
    geometry: { x: 115.87996166096357, y: -31.953004247310613 },
  }
}

describe('isForThePublic', () => {
  it('keeps public concerts, markets and sport', () => {
    expect(isForThePublic(permit())).toBe(true)
    expect(
      isForThePublic(
        permit({
          EVT_DESC: 'Twilight Food Market 26.27',
          EVT_STYLE: 'Family function,Community,Street appeal,Food and drink',
        }),
      ),
    ).toBe(true)
    expect(
      isForThePublic(
        permit({
          EVT_DESC: 'Tennis Ball Social Cricket',
          EVT_STYLE: 'Sporting',
        }),
      ),
    ).toBe(true)
  })

  it('drops permits marked private', () => {
    const hensParty = permit({
      EVT_DESC: "Ella's Hens Party",
      EVT_STYLE: 'Family function',
      PUBLIC_PRIVATE: 'Private',
    })
    expect(isForThePublic(hensParty)).toBe(false)
  })

  it("drops postponed permits, even when they're public", () => {
    expect(isForThePublic(permit({ EVT_STATUS: 'Postponed' }))).toBe(false)
  })

  it('drops work functions marked public', () => {
    const rooftop = permit({
      EVT_DESC: 'Rooftop Events 2026/27',
      EVT_STYLE: 'Work function,Community,Food and drink',
    })
    expect(isForThePublic(rooftop)).toBe(false)
  })

  it('drops promotions and flyer handouts', () => {
    const flyers = permit({
      EVT_DESC: 'Hospital Expansion Project',
      EVT_STYLE: 'Exhibition/ Promotion,Flyer distribution',
    })
    expect(isForThePublic(flyers)).toBe(false)
  })

  it("drops stalls, outreach, consultations, junior games and shops that aren't an outing", () => {
    for (const name of [
      'Islam Australia Literature Table',
      'Community Christmas Outreach Stall',
      "Christ's Divine Restoration Ministries Homeless BBQ",
      'Community Pop Up Engagements 2026/2027',
      'Old Court House Law Museum - Light pole wraps in Stirling Gardens',
      'Wembley District Junior Cricket Club matches for season 2026/27',
      'Rugby World Cup Merchandise & Ticketing Store',
    ]) {
      expect(isForThePublic(permit({ EVT_DESC: name }))).toBe(false)
    }
  })
})

describe('daysOn', () => {
  it('is the one day for a one-day permit, even when the schedule pencils in another', () => {
    expect(
      daysOn('2026-12-06', '2026-12-06', 'Please also hold 13/12/26.'),
    ).toEqual(['2026-12-06'])
  })

  it('is every day of a short festival with no days listed', () => {
    expect(daysOn('2027-01-13', '2027-01-17', null)).toEqual([
      '2027-01-13',
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
    ])
  })

  it('takes the days a schedule lists', () => {
    expect(
      daysOn(
        '2026-12-05',
        '2026-12-13',
        '05/12/2026 \r06/12/2026 \r12/12/2026',
      ),
    ).toEqual(['2026-12-05', '2026-12-06', '2026-12-12'])
  })

  it('keeps a short run to the weekdays its schedule names', () => {
    // Fri 11 to Sun 13 Dec
    expect(daysOn('2026-12-11', '2026-12-13', 'Fridays 5pm-9pm')).toEqual([
      '2026-12-11',
    ])
  })

  it('takes listed days over the rest of a short run', () => {
    expect(daysOn('2027-02-17', '2027-02-18', '18/02/2027 5pm-11pm')).toEqual([
      '2027-02-18',
    ])
  })

  it('reads written-out days, two-digit years and dates with no year', () => {
    expect(
      daysOn(
        '2026-11-15',
        '2026-12-13',
        'Sunday 15 November 2026 \rSunday 13 December 2026\reach event running 1 day',
      ),
    ).toEqual(['2026-11-15', '2026-12-13'])
    expect(
      daysOn('2027-12-26', '2028-01-01', '26/12/27, 31/12/27, 1/1/28'),
    ).toEqual(['2027-12-26', '2027-12-31', '2028-01-01'])
    expect(
      daysOn(
        '2026-12-27',
        '2027-01-01',
        'Three Dates Penciled - 27/12, 31/12 or 1/1',
      ),
    ).toEqual(['2026-12-27', '2026-12-31', '2027-01-01'])
    expect(
      daysOn(
        '2027-02-12',
        '2027-03-12',
        'Friday 12 February and 12 March 2027',
      ),
    ).toEqual(['2027-02-12', '2027-03-12'])
  })

  it('reads "20 & 21 December" as two days', () => {
    expect(
      daysOn(
        '2026-12-20',
        '2026-12-21',
        'Two Day Event, 20 & 21 December 2026',
      ),
    ).toEqual(['2026-12-20', '2026-12-21'])
  })

  it('takes every Friday for "Fridays" and ignores the season it spans', () => {
    const fridays = daysOn(
      '2026-10-02',
      '2026-10-31',
      'Fridays \r02/10/2026 - 30/04/2026',
    )
    expect(fridays).toEqual([
      '2026-10-02',
      '2026-10-09',
      '2026-10-16',
      '2026-10-23',
      '2026-10-30',
    ])
  })

  it('reads every day of a list, with or without weekdays, ordinals or the full month', () => {
    // A real permit's schedule on 6 Dec 2026, which used to come out as just the Monday
    expect(
      daysOn(
        '2027-09-24',
        '2027-09-27',
        'Friday 24th, Saturday 25th and Monday 27th September 2027',
      ),
    ).toEqual(['2027-09-24', '2027-09-25', '2027-09-27'])
    expect(
      daysOn(
        '2026-12-12',
        '2026-12-13',
        'Saturday 12th & Sunday 13th December',
      ),
    ).toEqual(['2026-12-12', '2026-12-13'])
    expect(
      daysOn(
        '2026-12-01',
        '2026-12-31',
        'Sat 12 and Sun 13 December, 10am-4pm',
      ),
    ).toEqual(['2026-12-12', '2026-12-13'])
    expect(
      daysOn('2026-12-01', '2026-12-31', '11, 12 and 13 December 2026'),
    ).toEqual(['2026-12-11', '2026-12-12', '2026-12-13'])
    expect(
      daysOn('2026-12-01', '2026-12-31', 'Fri 11 Dec, Sat 12 Dec'),
    ).toEqual(['2026-12-11', '2026-12-12'])
  })

  it('takes every day of a range of up to a week', () => {
    expect(daysOn('2026-12-12', '2026-12-13', '12-13 December 2026')).toEqual([
      '2026-12-12',
      '2026-12-13',
    ])
    expect(daysOn('2026-12-01', '2026-12-31', '12th - 13th December')).toEqual([
      '2026-12-12',
      '2026-12-13',
    ])
    expect(
      daysOn('2026-12-01', '2026-12-31', 'Saturday 12 - Sunday 13 December'),
    ).toEqual(['2026-12-12', '2026-12-13'])
    expect(
      daysOn(
        '2027-02-08',
        '2027-02-17',
        'Monday 8th February - Friday 12th February\rMonday 15th February - Wednesday 17th February',
      ),
    ).toEqual([
      '2027-02-08',
      '2027-02-09',
      '2027-02-10',
      '2027-02-11',
      '2027-02-12',
      '2027-02-15',
      '2027-02-16',
      '2027-02-17',
    ])
  })

  it('leaves out the bump in and bump out days', () => {
    expect(
      daysOn(
        '2026-12-01',
        '2026-12-31',
        'Bump in 1/12, event 5/12 - 6/12, bump out 7/12',
      ),
    ).toEqual(['2026-12-05', '2026-12-06'])
    // A real schedule, on a permit that takes in the bump days too
    expect(
      daysOn(
        '2027-03-30',
        '2027-04-02',
        'Bump in Tuesday 30 March, event on 31 March and 1 April, bump out on 2 April.',
      ),
    ).toEqual(['2027-03-31', '2027-04-01'])
  })

  it('takes every Friday for "Every Friday" or "Each Friday", and both days for "Every Saturday and Sunday"', () => {
    const fridays = [
      '2026-10-02',
      '2026-10-09',
      '2026-10-16',
      '2026-10-23',
      '2026-10-30',
    ]
    expect(
      daysOn('2026-10-02', '2026-10-31', 'Every Friday 5pm - 9pm'),
    ).toEqual(fridays)
    expect(daysOn('2026-10-02', '2026-10-31', 'Each Friday night')).toEqual(
      fridays,
    )
    expect(
      daysOn('2026-10-01', '2026-10-14', 'Every Saturday and Sunday'),
    ).toEqual(['2026-10-03', '2026-10-04', '2026-10-10', '2026-10-11'])
  })

  it("can't tell for a season with no days in its schedule", () => {
    expect(
      daysOn('2026-10-23', '2027-01-31', 'OPEN: \r23/10/2026 - 27/11/2026'),
    ).toBeUndefined()
    expect(
      daysOn(
        '2027-10-01',
        '2027-11-13',
        'Event/activation will be active from 1 October - 13 November 2027.',
      ),
    ).toBeUndefined()
  })
})

describe('tidyName', () => {
  it('takes the year or season off the end and the start', () => {
    expect(tidyName('Brass on the Grass 2026')).toBe('Brass on the Grass')
    expect(tidyName('Twilight Food Market 26.27')).toBe('Twilight Food Market')
    expect(tidyName('Live on Langley 2026/27')).toBe('Live on Langley')
    expect(tidyName('2026 Alinta Energy Christmas Pageant')).toBe(
      'Alinta Energy Christmas Pageant',
    )
    expect(
      tidyName(
        'Wembley District Junior Cricket Club matches for season 2026/27',
      ),
    ).toBe('Wembley District Junior Cricket Club matches')
  })

  it('keeps a name that is only a year', () => {
    expect(tidyName('2027')).toBe('2027')
  })
})

describe('venueOf', () => {
  it("uses the site's name, out of capitals", () => {
    expect(
      venueOf(
        '"FORREST PLACE - WALK WAY"\r419 Wellington Street\rPERTH WA  6000',
      ),
    ).toBe('Forrest Place - Walk Way')
    expect(
      venueOf('"UNIVERSITY OF WA"\r35 Stirling Highway\rCRAWLEY WA  6009'),
    ).toBe('University of WA')
  })

  it('uses the street when the site is only "event site" or "reserve"', () => {
    expect(
      venueOf('"KIOSK EVENT SITE"\rMurray Street Mall\rPERTH WA  6000'),
    ).toBe('Murray Street Mall')
    expect(venueOf('"FORESHORE"\r153 Riverside Drive\rPERTH WA  6000')).toBe(
      'Riverside Drive',
    )
  })

  it('falls back to the City of Perth with no address', () => {
    expect(venueOf(null)).toBe('City of Perth')
  })
})

describe('typeOf', () => {
  it('goes by the sport, music festival or concert box, in that order', () => {
    expect(typeOf('Tennis Ball Social Cricket', 'Sporting')).toBe('sport')
    expect(
      typeOf('Brass on the Grass', 'Community,Concert,Food and drink'),
    ).toBe('live music')
    expect(
      typeOf('Fringe World Festival', 'Concert,Music festival,Food and drink'),
    ).toBe('festival')
  })

  it('goes by the name before the food and drink box, which a food stall is enough for', () => {
    expect(typeOf('Latin Market', 'Community,Food and drink')).toBe('market')
    expect(typeOf('Hawker Nights', 'Food and drink')).toBe('food and drink')
  })

  it("gives nothing when the boxes and the name don't say", () => {
    expect(
      typeOf('Northbridge Activation Programme', 'Community'),
    ).toBeUndefined()
    expect(
      typeOf(
        'SkyVista at Langley Park – Spring, Christmas & Summer',
        'Unspecified',
      ),
    ).toBeUndefined()
    expect(typeOf('Something On', null)).toBeUndefined()
  })
})

describe('toEvents', () => {
  it("makes a day-only event in Perth time, with the City of Perth's credit", () => {
    expect(toEvents([permit()])).toEqual([
      {
        id: 'city-of-perth:EVI-2026/187:2026-12-06',
        kind: 'event',
        name: 'Brass on the Grass',
        type: 'live music',
        start: '2026-12-06T00:00:00+08:00',
        end: '2026-12-07T00:00:00+08:00',
        allDay: true,
        venue: 'Foreshore & Victoria Gardens',
        lat: -31.953,
        lon: 115.87996,
        price: 'unknown',
        source: 'city-of-perth',
        credit: CREDIT,
      },
    ])
  })

  it('makes one event per run of days in a row', () => {
    const stall = permit({
      EVT_DESC: 'Christmas Carols',
      EVT_START: storedDay('2026-12-05'),
      EVT_FINISH: storedDay('2026-12-13'),
      SCHEDULE: '05/12/2026 \r06/12/2026 \r12/12/2026 \r13/12/2026',
    })
    expect(toEvents([stall]).map(({ start, end }) => [start, end])).toEqual([
      ['2026-12-05T00:00:00+08:00', '2026-12-07T00:00:00+08:00'],
      ['2026-12-12T00:00:00+08:00', '2026-12-14T00:00:00+08:00'],
    ])
  })

  it('leaves out private permits and ones with no position', () => {
    const noPosition = { ...permit(), geometry: null }
    expect(
      toEvents([permit({ PUBLIC_PRIVATE: 'Private' }), noPosition]),
    ).toEqual([])
  })

  it('only counts a season with no days listed on its weekends, and keeps its last day', () => {
    const skyVista = permit({
      EVT_DESC:
        'SkyVista at Langley Park – Spring, Christmas & Summer Season 26/27',
      EVT_START: storedDay('2026-12-02'),
      EVT_FINISH: storedDay('2026-12-19'),
      SCHEDULE: 'OPEN: \r23/10/2026 - 27/11/2026',
    })
    const events = toEvents([skyVista])
    expect(events.map(({ start, end }) => [start, end])).toEqual([
      ['2026-12-05T00:00:00+08:00', '2026-12-07T00:00:00+08:00'],
      ['2026-12-12T00:00:00+08:00', '2026-12-14T00:00:00+08:00'],
      ['2026-12-19T00:00:00+08:00', '2026-12-20T00:00:00+08:00'],
    ])
    expect(events.map(({ onUntil }) => onUntil)).toEqual([
      '2026-12-19',
      '2026-12-19',
      '2026-12-19',
    ])
  })
})

describe('cityOfPerth.fetchEvents', () => {
  const answering = (response: Response) => async () => response

  it('turns the layer into events', async () => {
    const body = JSON.stringify({ features: [permit()] })
    const events = await cityOfPerth.fetchEvents(answering(new Response(body)))
    expect(events.map(({ name }) => name)).toEqual(['Brass on the Grass'])
  })

  it('fails on an error status', async () => {
    const down = new Response('busy', {
      status: 503,
      statusText: 'Unavailable',
    })
    await expect(cityOfPerth.fetchEvents(answering(down))).rejects.toThrow(
      '503',
    )
  })

  it('fails when ArcGIS hides an error inside a 200', async () => {
    const body = JSON.stringify({
      error: { code: 400, message: 'Invalid query parameters.' },
    })
    await expect(
      cityOfPerth.fetchEvents(answering(new Response(body))),
    ).rejects.toThrow('Invalid query parameters.')
  })
})
