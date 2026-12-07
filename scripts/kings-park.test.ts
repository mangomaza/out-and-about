import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import {
  eventsUrl,
  kingsParkEvents,
  readKingsParkEvent,
  readKingsParkEvents,
} from './kings-park.ts'

// Saved from Kings Park's what's on list for 7 to 17 Dec 2026 and cut to what the source reads:
// each card's category, days and title, and each event page's title, Dates and times and side
// panel, without the blurbs, images or contact details
const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/kings-park/${name}`, import.meta.url),
    'utf8',
  )

const SITE = 'https://www.bgpa.wa.gov.au'
const LIST = `${SITE}/events?dates_on_or_after=2026-12-07&dates_on_or_before=2026-12-17`
const SHOP = `${SITE}/kings-park/events/shop-christmas-philippa-nikulinsky-sabrina-hahn-and-friends`
const CLASSICAL = `${SITE}/kings-park/events/ministry-sound-classical-1`
const LIGHTS = `${SITE}/kings-park/events/fraser-avenue-tree-lights`

const PAGES: Record<string, string> = {
  [LIST]: fixture('events.html'),
  [SHOP]: fixture('shop-christmas.html'),
  [CLASSICAL]: fixture('ministry-of-sound.html'),
  [LIGHTS]: fixture('tree-lights.html'),
}

// The site, answering from the fixtures, with anything else not found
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

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }
const CREDIT = 'Events from Kings Park, © Botanic Gardens and Parks Authority'

describe('kingsParkEvents', () => {
  it("reads the list for the next 10 days, then each outing's page, with the app as its User-Agent", async () => {
    const site = fakeSite()
    const events = await kingsParkEvents(quiet).fetchEvents(site.fetcher)

    // Not the volunteer guides' daily walks
    expect(site.urls()).toEqual([LIST, SHOP, CLASSICAL, LIGHTS])
    for (const { headers } of site.calls) {
      expect(headers.get('User-Agent')).toBe(
        'out-and-about (https://github.com/mangomaza/out-and-about)',
      )
    }
    expect(events).toEqual([
      {
        id: 'kings-park:1397:2026-12-08T17:00',
        kind: 'event',
        name: 'Shop Christmas with Philippa Nikulinsky, Sabrina Hahn and Friends',
        start: '2026-12-08T17:00:00+08:00',
        end: '2026-12-08T19:00:00+08:00',
        allDay: false,
        venue: 'Aspects of Kings Park',
        lat: -31.96021,
        lon: 115.84314,
        price: 'paid',
        priceFrom: 5,
        url: SHOP,
        source: 'kings-park',
        credit: CREDIT,
      },
      ...['11', '13'].map((day) => ({
        id: `kings-park:1247:2026-12-${day}T16:15`,
        kind: 'event',
        name: 'Ministry of Sound Classical',
        type: 'live music',
        start: `2026-12-${day}T16:15:00+08:00`,
        end: `2026-12-${day}T22:30:00+08:00`,
        allDay: false,
        venue: "Pioneer Women's Memorial",
        lat: -31.96275,
        lon: 115.83892,
        price: 'unknown',
        url: CLASSICAL,
        source: 'kings-park',
        credit: CREDIT,
      })),
    ])
  })

  it('says what it left out and why, and how many requests it took', async () => {
    const lines: string[] = []
    await kingsParkEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite().fetcher)

    expect(lines).toContain(
      'Kings Park listed 4 events between 2026-12-07 and 2026-12-17',
    )
    expect(lines).toContain(
      'Kings Park, not outings, left out: Discover Kings Park',
    )
    // The avenue's lights, lit up for a cause most nights, have no location
    expect(lines).toContain(
      'Kings Park, unknown venues, left out: none (Fraser Avenue Tree Lights)',
    )
    expect(lines).toContain(
      'Kings Park event pages: 3 fetched, 0 failed, 3 sessions',
    )
    expect(lines.at(-1)).toMatch(/^Kings Park took 4 requests in [\d.]+ s$/)
  })

  it("finds a venue the table doesn't have among the app's parks", async () => {
    const places: Place[] = [
      {
        id: 'way/4956805',
        kind: 'park',
        name: 'Bold Park',
        lat: -31.93363,
        lon: 115.77564,
        suburb: 'City Beach',
        facilities: [],
      },
    ]
    const site = fakeSite({
      ...PAGES,
      [CLASSICAL]: PAGES[CLASSICAL].replace(
        "Pioneer Women's Memorial",
        'Bold Park',
      ),
    })
    const lines: string[] = []
    const events = await kingsParkEvents({
      ...quiet,
      places,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)

    expect(events[1]).toMatchObject({
      venue: 'Bold Park',
      lat: -31.93363,
      lon: 115.77564,
    })
    expect(lines).toContain(
      "Kings Park, venues found among the app's parks: Bold Park",
    )
  })

  it('fails with why when the page has no list on it', async () => {
    const site = fakeSite({ [LIST]: '<p>Blocked</p>' })

    await expect(
      kingsParkEvents(quiet).fetchEvents(site.fetcher),
    ).rejects.toThrow('sent an events page with no list on it')
  })

  it('fails when every event page it asked for failed', async () => {
    const site = fakeSite({ [LIST]: PAGES[LIST] })

    await expect(
      kingsParkEvents(quiet).fetchEvents(site.fetcher),
    ).rejects.toThrow('every event page failed, like answered 404 Not Found')
  })
})

describe('eventsUrl', () => {
  it('asks the list for the events on between two days', () => {
    expect(eventsUrl('2026-12-07', '2026-12-17')).toBe(LIST)
  })
})

describe('readKingsParkEvents', () => {
  it("reads each card's page and category", () => {
    expect(readKingsParkEvents(fixture('events.html'))).toEqual([
      {
        id: '56',
        url: `${SITE}/kings-park/events/discover-kings-park`,
        name: 'Discover Kings Park',
        category: 'Guided walk',
      },
      {
        id: '1397',
        url: SHOP,
        name: 'Shop Christmas with Philippa Nikulinsky, Sabrina Hahn and Friends',
        category: '',
      },
      {
        id: '1247',
        url: CLASSICAL,
        name: 'Ministry of Sound Classical',
        category: 'Music',
      },
      {
        id: '435',
        url: LIGHTS,
        name: 'Fraser Avenue Tree Lights',
        category: '',
      },
    ])
  })
})

describe('readKingsParkEvent', () => {
  it('marks a session with no end as a guess, and one with an end as real', () => {
    const shop = fixture('shop-christmas.html')
    const noEnd = shop.replace(
      /(<time datetime="2026-12-08T17:00:00\+08:00"[\s\S]*?<\/time>) - <time[\s\S]*?<\/time>/,
      '$1',
    )
    expect(readKingsParkEvent(noEnd).runs).toMatchObject([{ endGuessed: true }])
    expect(readKingsParkEvent(shop).runs[0]).not.toHaveProperty('endGuessed')
  })

  const times = (html: string) =>
    readKingsParkEvent(html).runs.map(({ start, end }) => [
      start.toISOString(),
      end.toISOString(),
    ])

  it('reads the sessions, the organiser, the price and the location', () => {
    const page = readKingsParkEvent(fixture('shop-christmas.html'))

    expect(page).toMatchObject({
      organiser: 'Aspects of Kings Park Gallery Shop',
      price: '$5',
      location: 'Aspects of Kings Park Gallery Shop',
    })
    expect(times(fixture('shop-christmas.html'))).toEqual([
      ['2026-12-08T09:00:00.000Z', '2026-12-08T11:00:00.000Z'],
    ])
  })

  it('reads a session written as its day and then its times', () => {
    expect(times(fixture('tree-lights.html'))).toContainEqual([
      '2026-12-07T11:00:00.000Z',
      '2026-12-07T15:30:00.000Z',
    ])
  })

  it('leaves out the sessions with anything under their cancellations', () => {
    const html = fixture('ministry-of-sound.html').replace(
      'field-cancellations">',
      'field-cancellations"><div class="field">Cancelled due to extreme weather</div>',
    )

    expect(times(html)).toEqual([])
  })
})
