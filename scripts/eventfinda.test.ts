import { describe, expect, it } from 'vitest'
import {
  CREDIT,
  type ApiEvent,
  type ApiSession,
  type ApiTicketType,
  credentialsFrom,
  eventfinda,
  priceOf,
  toEvents,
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
  })

  it('fails on a 401 without putting the password in the message', async () => {
    const { fetcher } = fakeApi([{}], 401)
    const fetching = eventfinda(credentials, quiet).fetchEvents(fetcher)
    await expect(fetching).rejects.toThrow('401')
    await expect(fetching).rejects.not.toThrow('hunter2')
  })
})
