import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Place, Suburb } from '../src/place.ts'
import {
  VENUES_URL,
  WHATS_ON_URL,
  duxNuts,
  readVenues,
  suburbPart,
} from './dux-nuts.ts'

// Saved from Dux Nuts' venues and what's on pages on 7 Dec 2026 and cut to 19 of the venues and
// the first page of specials, without the phone numbers, emails or blurbs
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/dux-nuts/${name}`, import.meta.url), 'utf8')

const PAGES: Record<string, string> = {
  [VENUES_URL]: fixture('venues.html'),
  [WHATS_ON_URL]: fixture('whats-on.html'),
}

function fakeSite(pages: Record<string, string> = PAGES) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    const page = pages[url]
    return page === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(page, { headers: { 'Content-Type': 'text/html' } })
  }
  return { calls, fetcher, urls: () => calls.map(({ url }) => url) }
}

// The fixture's suburbs, without Ringwood in Victoria or Mandurah
const SUBURBS: Suburb[] = [
  { name: 'Beckenham', lat: -32.02383, lon: 115.95999 },
  { name: 'Perth', lat: -31.95589, lon: 115.86059 },
  { name: 'Butler', lat: -31.64224, lon: 115.70592 },
  { name: 'Carine', lat: -31.85284, lon: 115.7831 },
  { name: 'Mount Hawthorn', lat: -31.91972, lon: 115.83536 },
  { name: 'Cannington', lat: -32.01654, lon: 115.93478 },
  { name: 'Guildford', lat: -31.89931, lon: 115.97324 },
  { name: 'Secret Harbour', lat: -32.4009, lon: 115.75293 },
  { name: 'Scarborough', lat: -31.89489, lon: 115.76385 },
]
const PLACES = [
  {
    id: 'node/12686365601',
    kind: 'bar',
    name: 'Varsity Cannington',
    lat: -32.02817,
    lon: 115.95156,
  },
  {
    id: 'way/1315975169',
    kind: 'bar',
    name: 'Paddington Ale House',
    lat: -31.92208,
    lon: 115.83973,
  },
] as Place[]

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = {
  pauseMs: 0,
  log: () => {},
  now: on7Dec,
  places: PLACES,
  suburbs: SUBURBS,
}

async function eventsFrom(site = fakeSite(), options = {}) {
  return duxNuts({ ...quiet, ...options }).fetchEvents(site.fetcher)
}

describe('duxNuts', () => {
  it('reads the venues page and then the specials, with the app as its User-Agent', async () => {
    const site = fakeSite()
    await eventsFrom(site)

    expect(site.urls()).toEqual([VENUES_URL, WHATS_ON_URL])
    for (const { headers } of site.calls) {
      expect(headers.get('User-Agent')).toBe(
        'out-and-about (https://github.com/mangomaza/out-and-about)',
      )
    }
  })

  it("makes a two hour quiz on each of the venue's nights in the next 10 days", async () => {
    const events = await eventsFrom()

    expect(
      events.filter(({ name }) => name === 'Quiz night at Stories'),
    ).toEqual([
      {
        id: 'dux-nuts:6010:2026-12-08T18:30',
        kind: 'event',
        name: 'Quiz night at Stories',
        type: 'quiz',
        start: '2026-12-08T18:30:00+08:00',
        end: '2026-12-08T20:30:00+08:00',
        endGuessed: true,
        allDay: false,
        venue: 'Stories Pourhouse',
        lat: -31.95066,
        lon: 115.85868,
        price: 'free',
        url: VENUES_URL,
        source: 'dux-nuts',
        credit: 'Quiz nights from Dux Nuts',
      },
      expect.objectContaining({
        id: 'dux-nuts:6010:2026-12-15T18:30',
        start: '2026-12-15T18:30:00+08:00',
      }),
    ])
  })

  it("puts the app's own bar on a quiz when it's there by the same name", async () => {
    const events = await eventsFrom()

    expect(
      events.find(({ id }) => id === 'dux-nuts:5943:2026-12-07T19:00'),
    ).toMatchObject({
      venue: 'Varsity Cannington',
      lat: -32.02817,
      lon: 115.95156,
    })
  })

  it("puts a special on its night in place of that week's quiz", async () => {
    const events = await eventsFrom()
    const stirlingArms = events
      .filter(({ venue }) => venue === 'Stirling Arms')
      .sort((a, b) => a.start.localeCompare(b.start))

    expect(stirlingArms).toEqual([
      expect.objectContaining({
        name: 'XMAS Trivia at The Stirling Arms',
        start: '2026-12-10T19:00:00+08:00',
        price: 'free',
        url: WHATS_ON_URL,
      }),
      expect.objectContaining({
        name: 'Quiz night at The Stirling Arms Hotel',
        start: '2026-12-17T19:00:00+08:00',
        price: 'free',
      }),
    ])
  })

  it('leaves out music bingo and a special at a venue it has no weekly quiz for', async () => {
    const names = (await eventsFrom()).map(({ name }) => name)

    expect(names.filter((name) => /bingo|TSG/i.test(name))).toEqual([])
  })

  it('reads the last Thursday night and uses the quiz start, with fortnightly nights left out', async () => {
    const { nights, notWeekly } = readVenues(PAGES[VENUES_URL])
    expect(
      nights.find(({ venue }) => venue === 'Secret Harbour Golf Links'),
    ).toMatchObject({
      weekday: 4,
      week: 'last',
      time: '18:30',
    })
    expect(notWeekly).toEqual(['The Hampden Hotel (Every 2nd Thursday)'])

    const events = await eventsFrom(fakeSite(), {
      now: new Date('2026-12-24T08:00:00+08:00'),
    })
    expect(
      events.filter(({ venue }) => venue === 'Secret Harbour Golf Links'),
    ).toEqual([expect.objectContaining({ start: '2026-12-31T18:30:00+08:00' })])
  })

  it('leaves out venues on a break, closed, not every week or outside Perth, and says so', async () => {
    const lines: string[] = []
    const events = await eventsFrom(fakeSite(), {
      log: (line: string) => lines.push(line),
    })

    expect(lines).toEqual(
      expect.arrayContaining([
        'Dux Nuts listed 19 quiz nights',
        'Dux Nuts, on a break or closed, left out: Hotel Rottnest (On break for summer), The Brisbane Hotel – Closed for Renovations (Back later 2026.), Divers Tavern (On Break for Wet Season)',
        'Dux Nuts, not every week, left out: The Hampden Hotel (Every 2nd Thursday)',
        'Dux Nuts, outside Perth, left out: Varsity Ringwood (Ringwood), The Brighton Hotel (Mandurah)',
        "Dux Nuts, venues found among the app's places: 2 (Varsity Cannington, Paddington Ale House)",
        'Dux Nuts, venues from the table: 11',
        'Dux Nuts, unknown venues, left out: none',
        'Dux Nuts: 25 sessions',
        'Dux Nuts took 2 requests in 0.0 s',
      ]),
    )
    expect(
      events.filter(({ name }) =>
        /Rottnest|Brisbane|Hampden|Brighton/.test(name),
      ),
    ).toEqual([])
  })

  it('fails when the venues page has no quiz nights on it, so the run ships none', async () => {
    const site = fakeSite({
      [VENUES_URL]: '<html><body>Under maintenance</body></html>',
      [WHATS_ON_URL]: PAGES[WHATS_ON_URL],
    })

    await expect(eventsFrom(site)).rejects.toThrow(
      'sent a venues page with no quiz nights on it',
    )
  })
})

describe('suburbPart', () => {
  it('takes the bit of the address before the state', () => {
    expect(
      suburbPart('Shafto Lane, 397 Murray Street, Perth CBD WA 6000'),
    ).toBe('Perth CBD')
    expect(suburbPart('1 Point Walter Road, BICTON Western Australia')).toBe(
      'BICTON',
    )
  })
})
