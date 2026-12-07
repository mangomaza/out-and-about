import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  SEARCH_URL,
  canningEvents,
  eventsPageUrl,
  readCost,
  readEventsPage,
} from './canning.ts'

// Saved from the City of Canning's site on 7 Dec 2026: the events page cut to its listing and nine
// of its sessions, what each category's search sent back for those, and three event pages cut to
// the title and the Event Details box, without the organisers' emails and phones
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/canning/${name}`, import.meta.url), 'utf8')
const eventsPage = fixture('events.html')
const searches: Record<string, unknown> = JSON.parse(
  fixture('category-searches.json'),
)
const eventPages: Record<string, string | number> = {
  'christmas-carols-concert-2026': fixture(
    'christmas-carols-concert-2026.html',
  ),
  'shelley-food-trucks-night': fixture('shelley-food-trucks-night.html'),
  'sunday-community-markets': fixture('sunday-community-markets.html'),
}

const now = new Date('2026-12-07T17:00:00+08:00')

function fakeSite(
  pages: Record<string, string | number> = eventPages,
  listing: string | number = eventsPage,
) {
  const calls: {
    url: string
    method: string
    headers: Headers
    body?: { CategoryTagIds?: string[]; Page?: number }
  }[] = []
  let inFlight = 0
  let mostInFlight = 0
  const fetcher = async (url: string, init?: RequestInit) => {
    const body =
      typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({
      url,
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body,
    })
    inFlight += 1
    mostInFlight = Math.max(mostInFlight, inFlight)
    await new Promise((resolve) => setTimeout(resolve, 1))
    inFlight -= 1
    if (url === eventsPageUrl) {
      return typeof listing === 'number'
        ? new Response('', { status: listing })
        : new Response(listing)
    }
    if (url === SEARCH_URL) {
      const found = searches[body?.CategoryTagIds?.[0] ?? '']
      return Response.json(found ?? { items: [], hasNextPage: false })
    }
    const slug = new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''
    const page = pages[slug]
    if (page === undefined || typeof page === 'number') {
      return new Response('', { status: Number(page ?? 404) })
    }
    return new Response(page)
  }
  return { calls, fetcher, mostInFlight: () => mostInFlight }
}

const quiet = { pauseMs: 0, log: () => {}, now }

describe('readEventsPage', () => {
  it('reads the page id, the categories and every session the page lists', () => {
    const { pageId, categories, result } = readEventsPage(eventsPage)
    expect(pageId).toBe('1271')
    expect(categories).toContainEqual({ id: '1267', name: 'City Events' })
    expect(categories).toHaveLength(14)
    expect(result.items?.[3]).toEqual(
      expect.objectContaining({
        name: 'Christmas Carols Concert 2026',
        eventStartDate: '2026-12-12',
        eventStartTime: '17:30:00',
        eventEndTime: '20:30:00',
        location: 'Civic Amphitheatre',
      }),
    )
  })

  it('throws on a page with no listing on it, so the source warns and the run goes on', () => {
    expect(() => readEventsPage('<html>Access denied</html>')).toThrow(
      'sent an events page with no listing on it',
    )
  })
})

describe('readCost', () => {
  it('reads what the Event Details box says under Cost', () => {
    expect(readCost(eventPages['sunday-community-markets'] as string)).toBe(
      '$2.50 per adult, $1 concession, kids under 12 free.',
    )
    expect(
      readCost(eventPages['christmas-carols-concert-2026'] as string),
    ).toBe('Free')
  })

  it("throws on a page with no Event Details, so it's counted as failed", () => {
    expect(() => readCost('<html>Access denied</html>')).toThrow(
      'sent a page with no event details on it',
    )
  })
})

describe('canningEvents', () => {
  it("reads the events page, searches each category the way the page does, then fetches the outings' pages one at a time", async () => {
    const site = fakeSite()
    const events = await canningEvents(quiet).fetchEvents(site.fetcher)

    const [listing, ...rest] = site.calls
    expect(listing.url).toBe(eventsPageUrl)
    expect(listing.headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
    const categorySearches = rest.filter(({ url }) => url === SEARCH_URL)
    expect(categorySearches).toHaveLength(14)
    expect(categorySearches[0].method).toBe('POST')
    expect(categorySearches[0].headers.get('Content-Type')).toBe(
      'application/json',
    )
    expect(categorySearches[0].body).toEqual({
      CurrentPageId: 1271,
      SortBy: 'DateAsc',
      Page: 1,
      PageSize: 200,
      Term: '',
      CategoryTagIds: ['1265'],
      CategorySubFolderTagIds: [],
      AllowPastEvents: false,
      DisplayMode: 'list',
    })
    // The Hillview classes and the memory cafe at the library aren't outings, the Sunday market
    // has no location, and New Year's Day is after the 10 days
    expect(
      rest.filter(({ url }) => url !== SEARCH_URL).map(({ url }) => url),
    ).toEqual([
      'https://www.canning.wa.gov.au/events/christmas-carols-concert-2026/',
      'https://www.canning.wa.gov.au/events/sunday-community-markets/',
      'https://www.canning.wa.gov.au/events/shelley-food-trucks-night/',
    ])
    expect(site.mostInFlight()).toBe(1)

    expect(events).toEqual([
      {
        id: 'canning:christmas-carols-concert-2026:2026-12-12T17:30',
        kind: 'event',
        name: 'Christmas Carols Concert 2026',
        type: 'live music',
        start: '2026-12-12T17:30:00+08:00',
        end: '2026-12-12T20:30:00+08:00',
        allDay: false,
        venue: 'Civic Amphitheatre, Cannington',
        lat: -32.01802,
        lon: 115.92807,
        price: 'free',
        url: 'https://www.canning.wa.gov.au/events/christmas-carols-concert-2026/',
        source: 'canning',
        credit: 'Events from the City of Canning',
      },
      expect.objectContaining({
        name: 'Sunday Community Markets',
        venue: 'Canning Vale Sunday Markets',
      }),
      expect.objectContaining({
        id: 'canning:shelley-food-trucks-night:2026-12-15T16:30',
        name: 'Shelley Food Trucks Night',
        type: 'food',
        start: '2026-12-15T16:30:00+08:00',
        venue: 'Shelley Foreshore Reserve',
        price: 'free',
      }),
    ])
  })

  it('places the weekly markets that give no location at Market City by their name', async () => {
    const events = await canningEvents(quiet).fetchEvents(fakeSite().fetcher)
    expect(events).toContainEqual(
      expect.objectContaining({
        name: 'Sunday Community Markets',
        venue: 'Canning Vale Sunday Markets',
        lat: -32.07183,
        lon: 115.89696,
      }),
    )
  })

  it('logs what it left out and why', async () => {
    const lines: string[] = []
    await canningEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite().fetcher)
    const logged = lines.join('\n')
    expect(logged).toContain(
      'City of Canning listed 9 upcoming sessions, 7 of them on by 2026-12-17',
    )
    expect(logged).toContain(
      'not outings, left out: Conversational English, Perth Latino Choir, Forget Me Not Memory Cafe (December), Estonian Folk Dance',
    )
    expect(logged).toContain('unknown venues, left out: none\n')
    expect(logged).toMatch(/City of Canning took 18 requests in [\d.]+ s/)
  })

  it("leaves out a session that doesn't say when it's on", async () => {
    const lines: string[] = []
    const untimed = eventsPage.replace(
      '"eventStartTime":"17:30:00","listingId"',
      '"eventStartTime":"20:30:00","listingId"',
    )
    const events = await canningEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite(eventPages, untimed).fetcher)
    expect(events.map(({ name }) => name)).toEqual([
      'Sunday Community Markets',
      'Shelley Food Trucks Night',
    ])
    expect(lines.join('\n')).toContain(
      'no set times, left out: Christmas Carols Concert 2026',
    )
  })

  it("places a venue the table doesn't have when it's one of the app's parks", async () => {
    const atAPark = eventsPage.replace(
      '"location":"Civic Amphitheatre"',
      '"location":"Ferndale Park, Ferndale"',
    )
    const events = await canningEvents({
      ...quiet,
      places: [
        {
          id: 'way/1',
          kind: 'park',
          name: 'Ferndale Park',
          lat: -32.03,
          lon: 115.92,
          suburb: 'Ferndale',
        },
      ],
    }).fetchEvents(fakeSite(eventPages, atAPark).fetcher)
    expect(events[0]).toEqual(
      expect.objectContaining({
        name: 'Christmas Carols Concert 2026',
        venue: 'Ferndale Park, Ferndale',
        lat: -32.03,
      }),
    )
  })

  it('skips a page that fails and keeps the rest', async () => {
    const site = fakeSite({
      ...eventPages,
      'christmas-carols-concert-2026': 500,
    })
    const events = await canningEvents(quiet).fetchEvents(site.fetcher)
    expect(events.map(({ name }) => name)).toEqual([
      'Sunday Community Markets',
      'Shelley Food Trucks Night',
    ])
  })

  it('throws when every page fails, so the run warns and ships the other sources', async () => {
    await expect(
      canningEvents(quiet).fetchEvents(fakeSite({}).fetcher),
    ).rejects.toThrow('every event page failed, like answered 404')
  })

  it("throws when the events page fails or doesn't have the listing", async () => {
    await expect(
      canningEvents(quiet).fetchEvents(fakeSite(eventPages, 503).fetcher),
    ).rejects.toThrow('answered 503')
    await expect(
      canningEvents(quiet).fetchEvents(
        fakeSite(eventPages, '<html></html>').fetcher,
      ),
    ).rejects.toThrow('no listing on it')
  })
})
