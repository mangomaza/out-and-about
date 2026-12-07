import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bayswaterEvents } from './bayswater.ts'
import { timesOfDay } from './councils.ts'

// Saved from the City of Bayswater's what's on search on 7 Dec 2026: its calendar's links to 20
// Dec, plus one in January, cut to each link and name, and five event pages cut to their price tag,
// time, place and tags, so no descriptions, pictures or contacts
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/bayswater/${name}`, import.meta.url), 'utf8')
const SITE = 'https://www.bayswater.wa.gov.au'
const SEARCH = `${SITE}/aapi/events/search?keyword=&page=1`
const DECEMBER = `${SITE}/arts-and-leisure/what-s-on-calendar/2026/december`
const PAGES = [
  'light-up-baysie',
  'author-talk-marny-lishman-only-you-the-unexpected-',
  'heat-proofing-your-garden-preparing-for-summer',
  'end-of-year-celebration-(adults-only)',
  'noranda-bites',
]

function fakeSite(
  search = fixture('search.html'),
  pageStatus: (slug: string) => number = () => 200,
) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    if (url === SEARCH) return new Response(search)
    const slug = new URL(url).pathname.split('/').pop() ?? ''
    const status = PAGES.includes(slug) ? pageStatus(slug) : 404
    return status === 200
      ? new Response(fixture(`${slug}.html`))
      : new Response('', { status })
  }
  return { calls, fetcher }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { log: () => {}, now: on7Dec, pauseMs: 0 }

describe('bayswaterEvents', () => {
  it("reads its calendar from the page's own search, then each outing's page at its lowercase address", async () => {
    const site = fakeSite()
    const events = await bayswaterEvents(quiet).fetchEvents(site.fetcher)

    expect(site.calls.map(({ url }) => url)).toEqual([
      SEARCH,
      ...PAGES.map((slug) => `${DECEMBER}/${slug}`),
    ])
    expect(site.calls[0].headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
    expect(events).toEqual([
      {
        id: 'bayswater:end-of-year-celebration-(adults-only):2026-12-14T12:30',
        kind: 'event',
        name: 'End of Year Celebration (Adults Only)',
        start: '2026-12-14T12:30:00+08:00',
        end: '2026-12-14T14:30:00+08:00',
        allDay: false,
        venue: 'Bayswater Community Centre',
        lat: -31.92002,
        lon: 115.91371,
        price: 'free',
        url: `${DECEMBER}/end-of-year-celebration-(adults-only)`,
        source: 'bayswater',
        credit: 'Events from the City of Bayswater',
      },
      {
        id: 'bayswater:noranda-bites:2026-12-17T17:30',
        kind: 'event',
        name: 'Noranda Bites',
        start: '2026-12-17T17:30:00+08:00',
        end: '2026-12-17T20:30:00+08:00',
        allDay: false,
        venue: "Hawaiian's Noranda",
        lat: -31.87688,
        lon: 115.89535,
        price: 'free',
        url: `${DECEMBER}/noranda-bites`,
        source: 'bayswater',
        credit: 'Events from the City of Bayswater',
      },
    ])
  })

  it('logs what it left out and why', async () => {
    const lines: string[] = []
    await bayswaterEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite().fetcher)
    const logged = lines.join('\n')
    expect(logged).toContain(
      'City of Bayswater listed 12 upcoming events, 9 of them on by 2026-12-17',
    )
    // The workshops, crafts and club by their names, before their pages, and the author talk by
    // its Library tag, after
    expect(logged).toContain(
      'City of Bayswater, not outings, left out: Christmas Embroidery Workshop - Make a Green Christmas Tree, Make it Club Christmas Crafts (Ages 5 - 12), Books in the Brewery Club, Author Talk - Marny Lishman Only You: The Unexpected Gift of Being Alone',
    )
    expect(logged).toContain(
      'City of Bayswater, no set times, left out: Light Up Baysie',
    )
    expect(logged).toContain(
      'City of Bayswater, unknown venues, left out: 125 King William St, Bayswater WA 6053 (Heat Proofing Your Garden: Preparing for Summer)',
    )
    expect(logged).toMatch(/City of Bayswater took 6 requests in [\d.]+ s/)
  })

  it('keeps going when a page fails, and throws when every one does', async () => {
    const lines: string[] = []
    const events = await bayswaterEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(
      fakeSite(undefined, (slug) => (slug === 'noranda-bites' ? 500 : 200))
        .fetcher,
    )
    expect(events.map(({ name }) => name)).toEqual([
      'End of Year Celebration (Adults Only)',
    ])
    expect(lines.join('\n')).toContain(
      'City of Bayswater events: 4 fetched, 1 failed, 1 sessions',
    )
    await expect(
      bayswaterEvents(quiet).fetchEvents(
        fakeSite(undefined, () => 503).fetcher,
      ),
    ).rejects.toThrow('every event failed, like answered 503')
  })

  it('throws when the search comes back without a calendar', async () => {
    await expect(
      bayswaterEvents(quiet).fetchEvents(fakeSite('<p>No results</p>').fetcher),
    ).rejects.toThrow('sent no calendar')
  })
})

describe('timesOfDay', () => {
  it('reads the ways its pages write the time, as 24 hour clock', () => {
    expect(timesOfDay('5:30PM - 6:30PM')).toEqual({
      from: '17:30',
      to: '18:30',
    })
    expect(timesOfDay('9am - 10.30am')).toEqual({ from: '09:00', to: '10:30' })
    expect(timesOfDay('12.30pm - 2.30pm')).toEqual({
      from: '12:30',
      to: '14:30',
    })
    expect(timesOfDay('5pm - 8:30pm')).toEqual({ from: '17:00', to: '20:30' })
  })

  it('takes a start with no am or pm from the end, unless that puts it after the end', () => {
    expect(timesOfDay('5.30 – 8.30pm')).toEqual({ from: '17:30', to: '20:30' })
    expect(timesOfDay('5 - 8.30pm')).toEqual({ from: '17:00', to: '20:30' })
    expect(timesOfDay('11 - 1pm')).toEqual({ from: '11:00', to: '13:00' })
  })

  it("has no times for a day that doesn't say", () => {
    expect(timesOfDay('All day')).toBeUndefined()
    expect(timesOfDay('')).toBeUndefined()
  })
})
