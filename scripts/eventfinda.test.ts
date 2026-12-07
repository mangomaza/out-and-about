import { describe, expect, it } from 'vitest'
import {
  CREDIT,
  type ApiEvent,
  type ApiSession,
  type ApiTicketType,
  credentialsFrom,
  describeCategories,
  eventfinda,
  isAnOuting,
  priceOf,
  toEvents,
  typeOf,
} from './eventfinda.ts'

// Shaped like the example in their Event resource docs, moved to Perth. Collections come as
// { "@attributes": { count }, sessions: [...] }, and prices as strings.
function listed(overrides: Partial<ApiEvent> = {}): ApiEvent {
  return {
    id: 397163,
    url: 'https://www.eventfinda.com.au/2026/faulty-towers-the-dining-experience/perth',
    url_slug: '2026/faulty-towers-the-dining-experience/perth',
    name: 'Faulty Towers The Dining Experience',
    datetime_start: '2026-12-11 19:00:00',
    datetime_end: '2026-12-12 21:00:00',
    timezone: 'Australia/Perth',
    location_summary: 'The Royal Hotel, Perth, Western Australia',
    is_free: 0,
    is_cancelled: 0,
    point: { lat: -31.95207, lng: 115.85869 },
    location: {
      name: 'The Royal Hotel',
      point: { lat: -31.95207, lng: 115.85869 },
    },
    sessions: {
      sessions: [
        {
          timezone: 'Australia/Perth',
          datetime_start: '2026-12-11 19:00:00',
          datetime_end: '2026-12-11 21:00:00',
          is_cancelled: 0,
          is_for_tickets_only: 0,
        },
        {
          timezone: 'Australia/Perth',
          datetime_start: '2026-12-12 19:00:00',
          datetime_end: '2026-12-12 21:00:00',
          is_cancelled: 0,
          is_for_tickets_only: 0,
        },
      ],
    },
    ticket_types: {
      ticket_types: [
        { price: '115.00', is_addon: 0 },
        { price: '89.50', is_addon: 0 },
      ],
    },
    ...overrides,
  }
}

const sessions = (...list: ApiSession[]) => ({ sessions: list })
const tickets = (...list: ApiTicketType[]) => ({ ticket_types: list })

describe('toEvents', () => {
  it('makes one timed event per session, in Perth time, linking back to the listing', () => {
    expect(toEvents([listed()])).toEqual([
      {
        id: 'eventfinda:397163:2026-12-11T19:00',
        kind: 'event',
        name: 'Faulty Towers The Dining Experience',
        start: '2026-12-11T19:00:00+08:00',
        end: '2026-12-11T21:00:00+08:00',
        allDay: false,
        venue: 'The Royal Hotel',
        lat: -31.95207,
        lon: 115.85869,
        price: 'paid',
        priceFrom: 89.5,
        url: 'https://www.eventfinda.com.au/2026/faulty-towers-the-dining-experience/perth',
        source: 'eventfinda',
        credit: CREDIT,
      },
      expect.objectContaining({
        id: 'eventfinda:397163:2026-12-12T19:00',
        start: '2026-12-12T19:00:00+08:00',
        end: '2026-12-12T21:00:00+08:00',
      }),
    ])
  })

  it('leaves out cancelled sessions and the ones that only sell a pass', () => {
    const market = listed({
      sessions: sessions(
        {
          datetime_start: '2026-12-12 08:00:00',
          datetime_end: '2026-12-13 14:00:00',
          is_for_tickets_only: 1,
        },
        {
          datetime_start: '2026-12-12 08:00:00',
          datetime_end: '2026-12-12 14:00:00',
          is_cancelled: '1',
        },
        {
          datetime_start: '2026-12-13 08:00:00',
          datetime_end: '2026-12-13 14:00:00',
        },
      ),
    })
    expect(toEvents([market]).map(({ start }) => start)).toEqual([
      '2026-12-13T08:00:00+08:00',
    ])
  })

  it("uses the event's own times when it has no sessions, up to a week long", () => {
    const festival = listed({
      sessions: undefined,
      datetime_start: '2026-12-11 10:00:00',
      datetime_end: '2026-12-13 22:00:00',
    })
    const exhibition = listed({
      sessions: { sessions: [] },
      datetime_start: '2026-10-01 10:00:00',
      datetime_end: '2027-01-31 17:00:00',
    })
    expect(
      toEvents([festival, exhibition]).map(({ start, end }) => [start, end]),
    ).toEqual([['2026-12-11T10:00:00+08:00', '2026-12-13T22:00:00+08:00']])
  })

  it('counts a session with no end as on until midnight', () => {
    const gig = listed({
      sessions: sessions({
        datetime_start: '2026-12-12 20:00:00',
        datetime_end: '0000-00-00 00:00:00',
      }),
    })
    expect(toEvents([gig])[0].end).toBe('2026-12-13T00:00:00+08:00')
    expect(toEvents([gig])[0].endGuessed).toBe(true)
  })

  it('leaves the end unguessed when the session has one', () => {
    const gig = listed({
      sessions: sessions({
        datetime_start: '2026-12-12 20:00:00',
        datetime_end: '2026-12-12 22:00:00',
      }),
    })
    expect(toEvents([gig])[0].endGuessed).toBeUndefined()
  })

  it('builds the link from the slug when there is no url, and drops events with neither', () => {
    const slugOnly = listed({ url: null })
    const noLink = listed({ url: null, url_slug: null })
    expect(toEvents([slugOnly, noLink]).map(({ url }) => url)).toEqual([
      'https://www.eventfinda.com.au/2026/faulty-towers-the-dining-experience/perth',
      'https://www.eventfinda.com.au/2026/faulty-towers-the-dining-experience/perth',
    ])
  })

  it("drops cancelled events and ones with no point or outside the app's box", () => {
    const cancelled = listed({ is_cancelled: true })
    const noPoint = listed({ point: null, location: { name: 'Somewhere' } })
    const mandurah = listed({ point: { lat: -32.5297, lng: 115.7232 } })
    expect(toEvents([cancelled, noPoint, mandurah])).toEqual([])
  })

  it("falls back to the venue's point and the location summary", () => {
    const [event] = toEvents([
      listed({
        point: null,
        location: { point: { lat: '-31.9443', lng: '115.8696' } },
        location_summary: 'Northbridge Piazza, Northbridge, Western Australia',
      }),
    ])
    expect(event).toMatchObject({
      lat: -31.9443,
      lon: 115.8696,
      venue: 'Northbridge Piazza',
    })
  })

  it("uses the venue's point when the event's own one is empty", () => {
    const venue = { name: 'Astor Theatre', point: { lat: -31.93, lng: 115.87 } }
    const events = toEvents([
      listed({ point: { lat: null, lng: null }, location: venue }),
      listed({ point: { lat: '', lng: '' }, location: venue }),
    ])
    expect(events.map(({ lat, lon }) => [lat, lon])).toEqual([
      [-31.93, 115.87],
      [-31.93, 115.87],
      [-31.93, 115.87],
      [-31.93, 115.87],
    ])
  })

  it('leaves the venue empty when there is no location name or summary', () => {
    const [event] = toEvents([
      listed({ location: null, location_summary: null }),
    ])
    expect(event.venue).toBe('')
  })
})

describe('isAnOuting', () => {
  // Names from the first real run and Eventfinda's Perth listings in December 2026
  it('leaves out classes, playgroups and business events by name', () => {
    for (const name of [
      'Music and Play (Playgroup for Ages 0 to 5)',
      'Bassendean Ability Dance Class',
      'Personal and Spiritual Development Classes',
      "Sushi n' Wine Roundtable @ FranchisingWA Boardroom",
      'Ceramic Painting & Japanese Matcha Workshop',
    ]) {
      expect(isAnOuting({ name }), name).toBe(false)
    }
  })

  it('keeps shows, gigs, markets, tours and exhibitions', () => {
    for (const name of [
      'Hudsons Circus – Midland 2026',
      'Oceans: The World Beneath the Waves',
      'Spinifex Artists',
      "Perth's Ghosts & Dark History Tour",
      'Leederville Comedy Club: One Hour Comedy Show',
      'Jazz Wednesdays',
      'RPYC Crawley Christmas Markets',
      'Air Supply 50th Anniversary Celebration',
    ]) {
      expect(isAnOuting({ name }), name).toBe(true)
    }
  })

  it('leaves out anything Eventfinda files under Workshops, Conferences & Classes', () => {
    const mindAndBody = { id: 268, name: 'Mind & Body', parent_id: 3 }
    expect(
      isAnOuting({
        name: 'Unshakeable Happiness: How to Live With Confidence, Compassion and Joy',
        category: mindAndBody,
      }),
    ).toBe(false)
    expect(
      isAnOuting({ name: 'Anything', category: { id: '3', parent_id: '246' } }),
    ).toBe(false)
    const kids = { id: 5, name: 'Children, Kids, Holidays', parent_id: 190 }
    expect(
      isAnOuting({
        name: 'Family Fun at the Circus Substation',
        category: kids,
      }),
    ).toBe(true)
  })

  it('keeps them out of the events', () => {
    expect(
      toEvents([listed({ name: 'Cannington Ability Dance Class' })]),
    ).toEqual([])
  })
})

describe('typeOf', () => {
  const category = (name: string) => ({ id: 1, name, parent_id: 2 })

  it("goes by Eventfinda's category, as it filed the 7 Dec listings", () => {
    const cases: [string, string, string][] = [
      ['Joost Klein', 'Electronica', 'live music'],
      ['Christmas Carols', 'Covers, Tribute Bands', 'live music'],
      ['Monday Night Comedy', 'Comedy', 'comedy'],
      ['Hudsons Circus – Midland 2026', 'Circus', 'theatre'],
      ['Spinifex Artists', 'Fine Art', 'exhibition'],
      ['RPYC Crawley Christmas Markets', 'Markets and Fairs', 'market'],
      [
        'Oceans: The World Beneath the Waves',
        'Children, Kids, Holidays',
        'kids',
      ],
    ]
    for (const [name, filedUnder, type] of cases) {
      expect(typeOf({ name, category: category(filedUnder) }), name).toBe(type)
    }
  })

  it('keeps to the category even when the name says otherwise', () => {
    expect(
      typeOf({
        name: "Perth's Ghosts & Dark History Tour",
        category: category('Theatre'),
      }),
    ).toBe('theatre')
  })

  it("goes by the name when the category doesn't say what kind of thing it is", () => {
    expect(
      typeOf({
        name: 'Japan Festival',
        category: category('Ethnic, Multicultural'),
      }),
    ).toBe('festival')
    expect(typeOf({ name: 'Jazz Wednesdays', category: null })).toBe(
      'live music',
    )
  })

  it('gives nothing when neither says', () => {
    expect(
      typeOf({ name: 'Sushi Night', category: category('Socials and Balls') }),
    ).toBeUndefined()
  })

  it('goes on every session', () => {
    const gig = listed({
      name: 'Joost Klein',
      category: category('Electronica'),
    })
    expect(toEvents([gig]).map(({ type }) => type)).toEqual([
      'live music',
      'live music',
    ])
  })
})

describe('describeCategories', () => {
  it('counts the categories, most first, and names what the filter took out', () => {
    const comedy = { id: 48, name: 'Comedy', parent_id: 1 }
    const danceClasses = { id: 275, name: 'Dance Classes', parent_id: 3 }
    expect(
      describeCategories([
        listed({ name: 'Monday Night Comedy', category: comedy }),
        listed({ name: 'The Speakeasy Comedy Club', category: comedy }),
        listed({
          name: 'Melville Ability Dance Class',
          category: danceClasses,
        }),
        listed({ name: 'Jazz Wednesdays', category: null }),
      ]),
    ).toEqual([
      'Eventfinda categories: Comedy 2, Dance Classes 1, none 1',
      'Not outings, left out: Melville Ability Dance Class',
    ])
  })
})

describe('priceOf', () => {
  it('is free when the lister marks it free', () => {
    expect(priceOf(listed({ is_free: 1 }))).toEqual({ price: 'free' })
    expect(priceOf(listed({ is_free: true }))).toEqual({ price: 'free' })
  })

  it('is paid from the cheapest real ticket, leaving out add-ons', () => {
    const show = listed({
      ticket_types: tickets(
        { price: '45.00', is_addon: 0 },
        { price: '0.00', is_addon: 0 },
        { price: '10.00', is_addon: 1 },
        { price: '25.00', is_addon: 0 },
      ),
    })
    expect(priceOf(show)).toEqual({ price: 'paid', priceFrom: 25 })
  })

  it("is not sure with no tickets, empty prices or only $0 ones, since that's not a real price", () => {
    for (const ticketTypes of [
      undefined,
      tickets(),
      tickets({ price: null }, { price: '' }),
      tickets({ price: '0.00' }),
    ]) {
      expect(priceOf(listed({ ticket_types: ticketTypes }))).toEqual({
        price: 'unknown',
      })
    }
  })
})

describe('credentialsFrom', () => {
  it('skips Eventfinda unless both secrets are set', () => {
    expect(credentialsFrom({})).toBeUndefined()
    expect(credentialsFrom({ EVENTFINDA_USERNAME: 'outandabout' })).toBe(
      undefined,
    )
    // Actions passes a secret that isn't set as an empty string
    expect(
      credentialsFrom({ EVENTFINDA_USERNAME: '', EVENTFINDA_PASSWORD: '' }),
    ).toBeUndefined()
  })

  it('takes both when they are there', () => {
    expect(
      credentialsFrom({
        EVENTFINDA_USERNAME: 'outandabout',
        EVENTFINDA_PASSWORD: 'hunter2',
      }),
    ).toEqual({ username: 'outandabout', password: 'hunter2' })
  })
})

describe('eventfinda.fetchEvents', () => {
  const credentials = { username: 'outandabout', password: 'hunter2' }
  const quiet = { pauseMs: 0, log: () => {} }

  function fakeApi(pages: object[], status = 200) {
    const calls: { url: URL; headers: Headers }[] = []
    const fetcher = async (url: string, init?: RequestInit) => {
      calls.push({ url: new URL(url), headers: new Headers(init?.headers) })
      const body = pages[calls.length - 1] ?? { events: [] }
      return new Response(JSON.stringify(body), { status })
    }
    return { calls, fetcher }
  }

  const page = (count: number, events: ApiEvent[]) => ({
    '@attributes': { count },
    events,
  })

  it('pages through 20 at a time until it has them all', async () => {
    const full = Array.from({ length: 20 }, (_, index) => listed({ id: index }))
    const { calls, fetcher } = fakeApi([
      page(21, full),
      page(21, [listed({ id: 20 })]),
    ])
    const events = await eventfinda(credentials, quiet).fetchEvents(fetcher)
    expect(calls.map(({ url }) => url.searchParams.get('offset'))).toEqual([
      '0',
      '20',
    ])
    // Two sessions each
    expect(events).toHaveLength(42)
  })

  it("asks for Perth's box and the next 10 days, logged in, with the app's name", async () => {
    const { calls, fetcher } = fakeApi([page(0, [])])
    await eventfinda(credentials, quiet).fetchEvents(fetcher)
    const [{ url, headers }] = calls
    expect(url.origin + url.pathname).toBe(
      'https://api.eventfinda.com.au/v2/events.json',
    )
    expect(url.searchParams.get('point')).toBe('-31.955,115.88')
    expect(url.searchParams.get('radius')).toBe('64')
    expect(url.searchParams.get('rows')).toBe('20')
    expect(url.searchParams.get('start_date')).toMatch(
      /^\d{4}-\d{2}-\d{2} 16:00:00$/,
    )
    expect(url.searchParams.get('end_date')).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
    )
    expect(headers.get('Authorization')).toBe(
      `Basic ${btoa('outandabout:hunter2')}`,
    )
    expect(headers.get('User-Agent')).toContain('out-and-about')
    expect(url.searchParams.get('fields')).toContain('category')
  })

  it('logs how many it got of the total Eventfinda says matched', async () => {
    const lines: string[] = []
    const { fetcher } = fakeApi([page(27, [listed()])])
    await eventfinda(credentials, {
      pauseMs: 0,
      log: (line: string) => lines.push(line),
    }).fetchEvents(fetcher)
    expect(lines[0]).toMatch(/^Eventfinda listed 1 of 27 events, /)
  })

  it('fails on a 401 without putting the password in the message', async () => {
    const { fetcher } = fakeApi([{}], 401)
    const fetching = eventfinda(credentials, quiet).fetchEvents(fetcher)
    await expect(fetching).rejects.toThrow('401')
    await expect(fetching).rejects.not.toThrow('hunter2')
  })
})
