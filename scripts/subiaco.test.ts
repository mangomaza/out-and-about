import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { schedulesUrl, subiacoEvents } from './subiaco.ts'

// Saved from the City of Subiaco's content API on 7 Dec 2026: six of its sessions, and the night
// market's and the Christmas concert's events with their venues, cut to what the source reads
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`./fixtures/subiaco/${name}`, import.meta.url),
      'utf8',
    ),
  )
const schedules = fixture('schedules.json')
const nightMarket = fixture('subi-night-market-2026-27.json')
const items: Record<string, unknown> = {
  'subi-night-market-2026-27-bf1de9cd': nightMarket,
  'sunset-subi-christmas-concert-1d4627e0': fixture(
    'sunset-subi-christmas-concert.json',
  ),
}

const API = 'https://www.subiaco.wa.gov.au/umbraco/delivery/api/v2/content'
const itemUrl = (path: string) =>
  `${API}/item${path}?expand=properties%5Bvenue%5D`
const NIGHT_MARKET =
  '/see-do/good-to-know/events/manual-events/2026/october/subi-night-market-2026-27-bf1de9cd/'
const CONCERT =
  '/see-do/good-to-know/events/manual-events/2026/december/sunset-subi-christmas-concert-1d4627e0/'

function fakeSite(
  eventItems: Record<string, unknown> = items,
  listings: unknown[] = [schedules],
) {
  const calls: { url: string; headers: Headers }[] = []
  let inFlight = 0
  let mostInFlight = 0
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    inFlight += 1
    mostInFlight = Math.max(mostInFlight, inFlight)
    await new Promise((resolve) => setTimeout(resolve, 1))
    inFlight -= 1
    const { pathname, searchParams } = new URL(url)
    const reply = (found: unknown) =>
      found === undefined || typeof found === 'number'
        ? new Response('', { status: Number(found ?? 404) })
        : Response.json(found)
    if (pathname === '/umbraco/delivery/api/v2/content') {
      return reply(listings[Number(searchParams.get('skip')) / 200])
    }
    return reply(eventItems[pathname.split('/').filter(Boolean).pop() ?? ''])
  }
  return { calls, fetcher, mostInFlight: () => mostInFlight }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const on12Dec = new Date('2026-12-12T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

describe('subiacoEvents', () => {
  it("asks for the sessions the way the events page does, then fetches the outings' events with their venues, one at a time", async () => {
    const site = fakeSite()
    const events = await subiacoEvents(quiet).fetchEvents(site.fetcher)

    expect(site.calls.map(({ url }) => url)).toEqual([
      `${API}?fetch=descendants:5a7d1c1b-4ed1-46b3-8bcb-91a04bb89eac&skip=0&take=200&filter=contentType:eventSchedule&sort=sortDate:asc&filter=minDate:2026-12-07&filter=listableEventsOnly:true`,
      itemUrl(NIGHT_MARKET),
    ])
    expect(site.calls[0].headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
    expect(site.mostInFlight()).toBe(1)
    // Its own point is rounded to -31.94, 115.83, so it comes from the table
    expect(events).toEqual([
      {
        id: 'subiaco:subi-night-market-2026-27-bf1de9cd:2026-12-12T17:00',
        kind: 'event',
        name: 'Subi Night Market 2026-27',
        type: 'market',
        start: '2026-12-12T17:00:00+08:00',
        end: '2026-12-12T21:00:00+08:00',
        allDay: false,
        venue: 'Market Square Park, Subiaco',
        lat: -31.94436,
        lon: 115.82682,
        price: 'free',
        url: 'https://www.subiaco.wa.gov.au/see-do/good-to-know/events/subi-night-market-2026-27-bf1de9cd?a=3a448f9f',
        source: 'subiaco',
        credit: 'Events from the City of Subiaco',
      },
    ])
  })

  it('logs what it left out and why', async () => {
    const lines: string[] = []
    await subiacoEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite().fetcher)
    const logged = lines.join('\n')
    expect(logged).toContain(
      'City of Subiaco listed 6 upcoming sessions, 3 of them on by 2026-12-17',
    )
    // The Nintendo session has no categories, but it's at the library
    expect(logged).toContain(
      'not outings, left out: Monday Your Move board games club, Nintendo Switch Session',
    )
    expect(logged).toMatch(/City of Subiaco took 2 requests in [\d.]+ s/)
  })

  it('fetches each event once, however many sessions it has', async () => {
    const site = fakeSite()
    const events = await subiacoEvents({ ...quiet, now: on12Dec }).fetchEvents(
      site.fetcher,
    )
    expect(site.calls.slice(1).map(({ url }) => url)).toEqual([
      itemUrl(NIGHT_MARKET),
      itemUrl(CONCERT),
    ])
    expect(
      events.map(({ name, start, venue }) => [name, start, venue]),
    ).toEqual([
      [
        'Subi Night Market 2026-27',
        '2026-12-12T17:00:00+08:00',
        'Market Square Park, Subiaco',
      ],
      [
        'Subi Night Market 2026-27',
        '2026-12-19T17:00:00+08:00',
        'Market Square Park, Subiaco',
      ],
      [
        'sunset@subi - Christmas Concert',
        '2026-12-20T18:00:00+08:00',
        'Lake Jualbup',
      ],
    ])
    expect(events[2]).toEqual(
      expect.objectContaining({ type: 'live music', lat: -31.95858 }),
    )
  })

  it("goes by the venue's own point when it isn't rounded", async () => {
    const atTheLibrary = structuredClone(nightMarket)
    atTheLibrary.properties.venue[0].properties = {
      venueName: 'Subiaco Library',
      venueLatitude: -31.950906,
      venueLongitude: 115.824,
    }
    const events = await subiacoEvents(quiet).fetchEvents(
      fakeSite({ 'subi-night-market-2026-27-bf1de9cd': atTheLibrary }).fetcher,
    )
    expect(events[0]).toEqual(
      expect.objectContaining({
        venue: 'Subiaco Library',
        lat: -31.950906,
        lon: 115.824,
      }),
    )
  })

  it("leaves out an event at a venue it can't place, and says which", async () => {
    const lines: string[] = []
    const somewhereElse = structuredClone(nightMarket)
    somewhereElse.properties.venue = []
    const listing = structuredClone(schedules)
    listing.items[2].properties.location =
      'Corner Stubbs Terrace and McCallum Avenue, Daglish'
    const events = await subiacoEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(
      fakeSite({ 'subi-night-market-2026-27-bf1de9cd': somewhereElse }, [
        listing,
      ]).fetcher,
    )
    expect(events).toEqual([])
    expect(lines.join('\n')).toContain(
      'unknown venues, left out: Corner Stubbs Terrace and McCallum Avenue, Daglish (Subi Night Market 2026-27)',
    )
  })

  it('skips an event that fails and keeps the rest', async () => {
    const events = await subiacoEvents({ ...quiet, now: on12Dec }).fetchEvents(
      fakeSite({ ...items, 'subi-night-market-2026-27-bf1de9cd': 500 }).fetcher,
    )
    expect(events.map(({ name }) => name)).toEqual([
      'sunset@subi - Christmas Concert',
    ])
  })

  it('throws when every event fails, so the run warns and ships the other sources', async () => {
    await expect(
      subiacoEvents(quiet).fetchEvents(fakeSite({}).fetcher),
    ).rejects.toThrow('every event failed, like answered 404')
  })

  it('throws when the sessions fail or come back without a list', async () => {
    await expect(
      subiacoEvents(quiet).fetchEvents(fakeSite(items, [503]).fetcher),
    ).rejects.toThrow('answered 503')
    await expect(
      subiacoEvents(quiet).fetchEvents(fakeSite(items, [{ total: 0 }]).fetcher),
    ).rejects.toThrow('sent no events list')
  })

  it('asks for the next page while a full one comes back, up to three', async () => {
    const full = {
      total: 1000,
      items: Array.from({ length: 200 }, () => schedules.items[5]),
    }
    const site = fakeSite(items, [full, full, full, full])
    await subiacoEvents(quiet).fetchEvents(site.fetcher)
    expect(
      site.calls.map(({ url }) => new URL(url).searchParams.get('skip')),
    ).toEqual(['0', '200', '400'])
    expect(schedulesUrl('2026-12-07', 2)).toContain('skip=200&take=200')
  })
})
