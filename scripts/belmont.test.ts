import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import { belmontEvents } from './belmont.ts'

// Saved from the City of Belmont's events API on 7 Dec 2026: six of its 38 sessions, cut to what
// the source reads, so no descriptions, hosts or contacts
const reply = JSON.parse(
  readFileSync(
    new URL('./fixtures/belmont/events.json', import.meta.url),
    'utf8',
  ),
)
const LIST =
  'https://www.belmont.wa.gov.au/api/events/getevents?key=&categories=&sortby=date-asc&pageoffset=0&numitems=200&usepaging=true&onlyfuture=true'
const CELEBRATE = 3

function fakeApi(answer: unknown = reply) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    return typeof answer === 'number'
      ? new Response('', { status: answer })
      : Response.json(answer)
  }
  return { calls, fetcher }
}

// The reply with one session changed
function replyWith(index: number, changes: Record<string, unknown>) {
  const changed = structuredClone(reply)
  changed.results[index] = { ...changed.results[index], ...changes }
  return changed
}

// Miles Park as it is in the app's places.json
const places: Place[] = [
  {
    id: 'way/32050487',
    kind: 'park',
    name: 'Miles Park',
    lat: -31.95833,
    lon: 115.94181,
    suburb: 'Cloverdale',
    facilities: [],
  },
]
const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { log: () => {}, now: on7Dec, places }

describe('belmontEvents', () => {
  it('reads every session in one request, with the app as its User-Agent', async () => {
    const api = fakeApi()
    const events = await belmontEvents(quiet).fetchEvents(api.fetcher)

    expect(api.calls.map(({ url }) => url)).toEqual([LIST])
    expect(api.calls[0].headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
    expect(events).toEqual([
      {
        id: 'belmont:20274:2026-12-09T17:30',
        kind: 'event',
        name: 'Echoes in the Pavement by Blue Joy Theatre Company: SPACED Know Thy Neighbor 4 Residency Presentation',
        type: 'theatre',
        start: '2026-12-09T17:30:00+08:00',
        end: '2026-12-09T18:30:00+08:00',
        allDay: false,
        venue: 'Ruth Faulkner Library',
        lat: -31.96302,
        lon: 115.93407,
        price: 'free',
        url: 'https://www.belmont.wa.gov.au/discover/what-s-happening/upcoming-events/echoes-in-the-pavement-by-blue-joy-theatre-company-99d6ecf8?t=2026-12-09',
        source: 'belmont',
        credit: 'Events from the City of Belmont',
      },
      {
        id: 'belmont:20258:2026-12-12T17:00',
        kind: 'event',
        name: "Let's Celebrate Christmas",
        start: '2026-12-12T17:00:00+08:00',
        end: '2026-12-12T21:00:00+08:00',
        allDay: false,
        venue: 'Miles Park',
        lat: -31.95833,
        lon: 115.94181,
        price: 'free',
        url: 'https://www.belmont.wa.gov.au/discover/what-s-happening/upcoming-events/let-s-celebrate-christmas-91585907?t=2026-12-12',
        source: 'belmont',
        credit: 'Events from the City of Belmont',
      },
    ])
  })

  it('logs what it left out and why', async () => {
    const lines: string[] = []
    await belmontEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeApi().fetcher)
    const logged = lines.join('\n')
    expect(logged).toContain(
      'City of Belmont listed 6 upcoming sessions, 5 of them on by 2026-12-17',
    )
    // The library's own sessions and its book club
    expect(logged).toContain(
      'City of Belmont, not outings, left out: Bubs at the Hub, LEGO Club: Christmas, Sunday Book Club',
    )
    expect(logged).toContain(
      "City of Belmont, venues found among the app's parks: Miles Park",
    )
    expect(logged).toMatch(/City of Belmont took 1 requests in [\d.]+ s/)
  })

  it('keeps a film at the cinema, found in the table by its part of the place, from its cheapest price', async () => {
    const events = await belmontEvents({
      ...quiet,
      now: new Date('2027-01-05T08:00:00+08:00'),
    }).fetchEvents(fakeApi().fetcher)
    // Filed under Adults, Children, Family and Youth, with no film word in its name
    expect(events.at(-1)).toEqual(
      expect.objectContaining({
        name: 'Belmont Blockbusters 2027 | Dune: Part Three',
        type: 'film',
        start: '2027-01-09T18:00:00+08:00',
        end: '2027-01-09T20:30:00+08:00',
        venue: 'Reading Cinemas Belmont',
        lat: -31.96748,
        lon: 115.93335,
        price: 'paid',
        priceFrom: 10,
      }),
    )
  })

  it('takes a blank price as free, the way its own page shows it', async () => {
    const events = await belmontEvents(quiet).fetchEvents(
      fakeApi(replyWith(CELEBRATE, { eventprice: '' })).fetcher,
    )
    expect(events[1]).toEqual(
      expect.objectContaining({
        name: "Let's Celebrate Christmas",
        price: 'free',
      }),
    )
  })

  it("leaves out a session at a venue it can't place, and says which", async () => {
    const lines: string[] = []
    const events = await belmontEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(
      fakeApi(replyWith(CELEBRATE, { eventplacename: 'Somewhere Hall' }))
        .fetcher,
    )
    expect(events.map(({ name }) => name)).toEqual([
      'Echoes in the Pavement by Blue Joy Theatre Company: SPACED Know Thy Neighbor 4 Residency Presentation',
    ])
    expect(lines.join('\n')).toContain(
      "unknown venues, left out: Somewhere Hall (Let's Celebrate Christmas)",
    )
  })

  it("leaves out a session that doesn't say when it's on", async () => {
    const lines: string[] = []
    const events = await belmontEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(
      fakeApi(replyWith(CELEBRATE, { starttime: '', endtime: '' })).fetcher,
    )
    expect(events).toHaveLength(1)
    expect(lines.join('\n')).toContain(
      "no set times, left out: Let's Celebrate Christmas",
    )
  })

  it('throws when the API fails or comes back without a list', async () => {
    await expect(
      belmontEvents(quiet).fetchEvents(fakeApi(503).fetcher),
    ).rejects.toThrow('answered 503')
    await expect(
      belmontEvents(quiet).fetchEvents(fakeApi({ events: [] }).fetcher),
    ).rejects.toThrow('sent no events list')
  })
})
