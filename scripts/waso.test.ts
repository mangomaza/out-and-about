import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Event } from '../src/event.ts'
import { withoutDuplicates } from './events.ts'
import { WHATS_ON, readWhatsOn, waso } from './waso.ts'

// Saved from WASO's what's on page on 7 Dec 2026 and cut to the Next.js data the source reads,
// with eight of its 70 events: the ones in the window, a few later ones at places it can and
// can't place, a schools concert and a donors' event with no venue
const page = readFileSync(
  new URL('./fixtures/waso/whats-on.html', import.meta.url),
  'utf8',
)

function fakeSite(html = page) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    return url === WHATS_ON
      ? new Response(html, { headers: { 'Content-Type': 'text/html' } })
      : new Response('', { status: 404, statusText: 'Not Found' })
  }
  return { calls, fetcher }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { log: () => {}, now: on7Dec }

describe('readWhatsOn', () => {
  it('reads every performance with its event, venue and whether it is free', () => {
    const performances = readWhatsOn(page)
    expect(performances).toHaveLength(9)
    expect(performances[1]).toEqual({
      eventId: expect.any(String),
      name: "Santa's Symphony in the Park",
      route:
        '/whats-on/2026/productions/special-events/santas-symphony-in-the-park',
      start: '2026-12-12T16:00:00',
      venue: 'Burswood Park',
      status: 'BookNow',
      free: true,
    })
  })

  it('throws when the page has no Next.js data, so a redesign shows up as a failure', () => {
    expect(() =>
      readWhatsOn('<html><body>Down for maintenance</body></html>'),
    ).toThrow(/no what's on data/)
  })
})

describe('waso', () => {
  it('makes one request, with the app as its User-Agent', async () => {
    const site = fakeSite()
    await waso(quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ url }) => url)).toEqual([WHATS_ON])
    expect(site.calls[0].headers.get('User-Agent')).toMatch(/out-and-about/)
  })

  it('keeps the public concerts in the next 10 days as live music, placed at their venue', async () => {
    const events = await waso(quiet).fetchEvents(fakeSite().fetcher)
    expect(events).toEqual([
      {
        id: expect.stringMatching(/^waso:.+:2026-12-12T16:00$/),
        kind: 'event',
        name: "Santa's Symphony in the Park",
        type: 'live music',
        start: '2026-12-12T16:00:00+08:00',
        // WASO doesn't say how long a concert runs, so it's on until midnight like a Visit Perth
        // session with no end
        end: '2026-12-13T00:00:00+08:00',
        endGuessed: true,
        allDay: false,
        venue: 'Burswood Park',
        lat: -31.96216,
        lon: 115.89786,
        price: 'free',
        url: 'https://www.waso.com.au/whats-on/2026/productions/special-events/santas-symphony-in-the-park',
        source: 'waso',
        credit: 'Events from the West Australian Symphony Orchestra',
      },
    ])
  })

  it("counts a free ticket as free and leaves the box office's price unsaid otherwise", async () => {
    const on15Dec = new Date('2026-12-15T08:00:00+08:00')
    const events = await waso({ ...quiet, now: on15Dec }).fetchEvents(
      fakeSite().fetcher,
    )
    const spectacular = events.filter(({ name }) =>
      name.startsWith('Lotterywest Christmas Spectacular'),
    )
    expect(
      spectacular.map(({ start, venue, price }) => [start, venue, price]),
    ).toEqual([
      ['2026-12-19T14:00:00+08:00', 'RAC Arena', 'free'],
      ['2026-12-19T19:00:00+08:00', 'RAC Arena', 'free'],
    ])

    const onFestival = new Date('2027-02-05T08:00:00+08:00')
    const [warangka] = await waso({ ...quiet, now: onFestival }).fetchEvents(
      fakeSite().fetcher,
    )
    expect(warangka).toMatchObject({
      name: 'Warangka (Sing)',
      venue: 'Octagon Theatre',
      price: 'paid',
    })
    expect(warangka.priceFrom).toBeUndefined()
  })

  it("logs the donors' and schools' sessions, the places it can't put on the map and the requests", async () => {
    const lines: string[] = []
    const later = new Date('2027-02-18T08:00:00+08:00')
    await waso({ log: (line) => lines.push(line), now: on7Dec }).fetchEvents(
      fakeSite().fetcher,
    )
    await waso({ log: (line) => lines.push(line), now: later }).fetchEvents(
      fakeSite().fetcher,
    )
    expect(lines).toContain(
      'WASO listed 9 performances of 8 events, 2 of them on by 2026-12-17',
    )
    expect(lines).toContain(
      "WASO, donors', schools' or sold out, left out: Christmas Party - High Tea",
    )
    expect(lines).toContain(
      'WASO, unknown venues, left out: Village Green Rockingham (Symphony on the Green)',
    )
    expect(lines).toContain('WASO kept 1 sessions from 1 request')
  })

  it("stays one card with the Town of Victoria Park copy of Santa's Symphony", async () => {
    const events = await waso(quiet).fetchEvents(fakeSite().fetcher)
    // The council's copy from the live file on 7 Dec
    const victoriaPark: Event = {
      id: 'victoria-park:1985:2026-12-12T16:00',
      kind: 'event',
      name: "Santa's Symphony in the Park",
      type: 'live music',
      start: '2026-12-12T16:00:00+08:00',
      end: '2026-12-12T21:00:00+08:00',
      allDay: false,
      venue: 'Burswood Park',
      lat: -31.96215,
      lon: 115.8982,
      price: 'free',
      url: 'https://www.victoriapark.wa.gov.au/events/santas-symphony-in-the-park/1985',
      source: 'victoria-park',
      credit: 'Events from the Town of Victoria Park',
    }
    const kept = withoutDuplicates([...events, victoriaPark])
    expect(kept).toHaveLength(1)
  })

  it('throws when the page has no performances, so the run warns', async () => {
    const empty = page.replace(
      /"events": \[[\s\S]*\], "totalEvents"/,
      '"events": [], "totalEvents"',
    )
    await expect(
      waso(quiet).fetchEvents(fakeSite(empty).fetcher),
    ).rejects.toThrow(/no performances/)
  })
})
