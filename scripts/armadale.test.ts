import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import { armadaleEvents } from './armadale.ts'

// Saved from the City of Armadale's Trumba feed on 7 Dec 2026: nine of its 200 sessions, cut to
// what the source reads, so no descriptions or contacts
const feed = JSON.parse(
  readFileSync(
    new URL('./fixtures/armadale/feed.json', import.meta.url),
    'utf8',
  ),
)
const FEED = 'https://www.trumba.com/calendars/cityofarmadale.json'
const MOVIE_DAY = 2
const CAROLS = 4

function fakeFeed(reply: unknown = feed) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    return typeof reply === 'number'
      ? new Response('', { status: reply })
      : Response.json(reply)
  }
  return { calls, fetcher }
}

// The feed with one session changed
function feedWith(index: number, changes: Record<string, unknown>) {
  const changed = structuredClone(feed)
  changed[index] = { ...changed[index], ...changes }
  return changed
}

const venueLink = (address: string, name: string) =>
  `<a href="http://maps.google.com/?q=${encodeURIComponent(address)}" target="_blank">${name}</a>`

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { log: () => {}, now: on7Dec }

describe('armadaleEvents', () => {
  it('reads the whole feed in one request, with the app as its User-Agent', async () => {
    const site = fakeFeed()
    const events = await armadaleEvents(quiet).fetchEvents(site.fetcher)

    expect(site.calls.map(({ url }) => url)).toEqual([FEED])
    expect(site.calls[0].headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
    // The feed says +0900, but its times are Perth's, like the carols' gates opening at 5:30
    expect(events).toEqual([
      {
        id: 'armadale:204751573:2026-12-08T14:00',
        kind: 'event',
        name: 'Movie Day at the Library',
        type: 'film',
        start: '2026-12-08T14:00:00+08:00',
        end: '2026-12-08T16:00:00+08:00',
        allDay: false,
        venue: 'Kelmscott Library',
        lat: -32.11309,
        lon: 116.01518,
        price: 'free',
        url: 'https://library.armadale.wa.gov.au/?trumbaEmbed=view%3Devent%26eventid%3D204751573',
        source: 'armadale',
        credit: 'Events from the City of Armadale',
      },
      {
        id: 'armadale:194332858:2026-12-12T17:30',
        kind: 'event',
        name: 'Carols by Candlelight and Christmas Parade 2026',
        type: 'live music',
        start: '2026-12-12T17:30:00+08:00',
        end: '2026-12-12T20:00:00+08:00',
        allDay: false,
        venue: 'Memorial Park, Armadale',
        lat: -32.15111,
        lon: 116.01539,
        price: 'free',
        url: 'https://library.armadale.wa.gov.au/?trumbaEmbed=view%3Devent%26eventid%3D194332858',
        source: 'armadale',
        credit: 'Events from the City of Armadale',
      },
    ])
  })

  it('logs what it left out and why', async () => {
    const lines: string[] = []
    await armadaleEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeFeed().fetcher)
    const logged = lines.join('\n')
    expect(logged).toContain(
      'City of Armadale listed 9 upcoming sessions, 6 of them on by 2026-12-17',
    )
    // The youth music sessions, a library session, a program filed under health and wellbeing, and
    // the booking for the carols' accessible viewing area
    expect(logged).toContain(
      "not outings or called off, left out: Baby Rhyme Time - Armadale, MyDale Music Presents 'Jam Sesh', Freestyle Now at Gwynne Park Skatepark, City of Armadale Carols by Candlelight 2026 - Accessible Viewing Area",
    )
    expect(logged).toMatch(/City of Armadale took 1 requests in [\d.]+ s/)
  })

  it('leaves out a session that was called off', async () => {
    const events = await armadaleEvents(quiet).fetchEvents(
      fakeFeed(feedWith(CAROLS, { canceled: true })).fetcher,
    )
    expect(events.map(({ name }) => name)).toEqual(['Movie Day at the Library'])
  })

  it('makes a session for each day of a short run, at its times', async () => {
    const events = await armadaleEvents(quiet).fetchEvents(
      fakeFeed(feedWith(MOVIE_DAY, { endDateTime: '2026-12-09T16:00:00' }))
        .fetcher,
    )
    expect(
      events
        .filter(({ name }) => name === 'Movie Day at the Library')
        .map(({ id, start, end }) => [id, start, end]),
    ).toEqual([
      [
        'armadale:204751573:2026-12-08T14:00',
        '2026-12-08T14:00:00+08:00',
        '2026-12-08T16:00:00+08:00',
      ],
      [
        'armadale:204751573:2026-12-09T14:00',
        '2026-12-09T14:00:00+08:00',
        '2026-12-09T16:00:00+08:00',
      ],
    ])
  })

  it("leaves out a session that doesn't say when it's on", async () => {
    const lines: string[] = []
    const events = await armadaleEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(
      fakeFeed(
        feedWith(CAROLS, {
          allDay: true,
          startDateTime: '2026-12-12T00:00:00',
          endDateTime: '2026-12-12T00:00:00',
        }),
      ).fetcher,
    )
    expect(events).toHaveLength(1)
    expect(lines.join('\n')).toContain(
      'no set times, left out: Carols by Candlelight and Christmas Parade 2026',
    )
  })

  it("finds a venue the table doesn't have among the app's parks in Armadale", async () => {
    const lines: string[] = []
    const places: Place[] = [
      {
        id: 'relation/21390543',
        kind: 'park',
        name: 'Minnawarra Park',
        lat: -32.14933,
        lon: 116.0172,
        suburb: 'Armadale',
        facilities: [],
      },
    ]
    const events = await armadaleEvents({
      ...quiet,
      places,
      log: (line) => lines.push(line),
    }).fetchEvents(
      fakeFeed(
        feedWith(CAROLS, {
          location: venueLink('Jull St, Armadale WA 6112', 'Minnawarra Park'),
        }),
      ).fetcher,
    )
    expect(events[1]).toEqual(
      expect.objectContaining({
        venue: 'Minnawarra Park',
        lat: -32.14933,
        lon: 116.0172,
      }),
    )
    expect(lines.join('\n')).toContain(
      "venues found among the app's parks: Minnawarra Park",
    )
  })

  it("leaves out a session at a venue it can't place, and says which", async () => {
    const lines: string[] = []
    const events = await armadaleEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(
      fakeFeed(
        feedWith(CAROLS, {
          location: venueLink(
            '206 Jull St, Armadale WA 6112',
            'Somewhere Hall',
          ),
        }),
      ).fetcher,
    )
    expect(events.map(({ name }) => name)).toEqual(['Movie Day at the Library'])
    expect(lines.join('\n')).toContain(
      'unknown venues, left out: Somewhere Hall (Carols by Candlelight and Christmas Parade 2026)',
    )
  })

  it("only links to the council's own pages", async () => {
    const events = await armadaleEvents(quiet).fetchEvents(
      fakeFeed(feedWith(CAROLS, { permaLinkUrl: 'https://example.com/carols' }))
        .fetcher,
    )
    expect(events.map(({ name }) => name)).toEqual(['Movie Day at the Library'])
  })

  it('throws when the feed fails or comes back without a list', async () => {
    await expect(
      armadaleEvents(quiet).fetchEvents(fakeFeed(503).fetcher),
    ).rejects.toThrow('answered 503')
    await expect(
      armadaleEvents(quiet).fetchEvents(fakeFeed({ events: [] }).fetcher),
    ).rejects.toThrow('sent no events list')
  })
})
