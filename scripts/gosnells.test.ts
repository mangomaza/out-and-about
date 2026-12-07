import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import {
  gosnellsEvents,
  listUrl,
  readGosnellsEvent,
  readGosnellsList,
} from './gosnells.ts'

// Saved from the City of Gosnells' event calendar on 7 Dec 2026 and cut to what the source reads: a
// few events from its first four pages, served as two, and each outing's page's title, dates,
// locations, map and cost, without the blurbs, images or contact details
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/gosnells/${name}`, import.meta.url), 'utf8')

const SITE = 'https://www.gosnells.wa.gov.au'
const LIST = `${SITE}/Events-Directory?dlv_OC%20CL%20Public%20Events%20Listing=(dd_OC%20Event%20Categories=Event)(dd_OC%20Composite%20Date=0d)`
const PAGE_2 = `${LIST}(pageindex=2)`
const PAGE_3 = `${LIST}(pageindex=3)`
const PAGE_4 = `${LIST}(pageindex=4)`
const PAGE_5 = `${LIST}(pageindex=5)`
const CHOIR = `${SITE}/Events-Directory/Libraries/Christmas-Choir-Performance-and-Sing-Along`
const CAROL = `${SITE}/Events-Directory/DRPAC/A-Christmas-Carol`
const JINGLE = `${SITE}/Events-Directory/Major-events/Jingle-All-the-Way`
const UNCLE_TOMS = `${SITE}/Events-Directory/Uncle-Toms-Christmas-Comedy-Spectacular`

const PAGES: Record<string, string> = {
  [LIST]: fixture('events.html'),
  [PAGE_2]: fixture('events-2.html'),
  [CHOIR]: fixture('choir.html'),
  [CAROL]: fixture('christmas-carol.html'),
  [JINGLE]: fixture('jingle.html'),
  [UNCLE_TOMS]: fixture('uncle-toms.html'),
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

async function run(site = fakeSite(), places: Place[] = []) {
  const lines: string[] = []
  const events = await gosnellsEvents({
    ...quiet,
    places,
    log: (line) => lines.push(line),
  }).fetchEvents(site.fetcher)
  return { events, lines }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }
const CREDIT = 'Events from the City of Gosnells'
const DRPAC = {
  venue: 'Don Russell Performing Arts Centre',
  lat: -32.0682479,
  lon: 115.9507457,
}

describe('gosnellsEvents', () => {
  it("reads the calendar until it's past the next 10 days, then each outing's page, with the app as its User-Agent", async () => {
    const site = fakeSite()
    const events = await gosnellsEvents(quiet).fetchEvents(site.fetcher)

    // Not the youth and library programs, or Moana Jr. on 18 Dec
    expect(site.urls()).toEqual([
      LIST,
      PAGE_2,
      CHOIR,
      CAROL,
      JINGLE,
      UNCLE_TOMS,
    ])
    for (const { headers } of site.calls) {
      expect(headers.get('User-Agent')).toBe(
        'out-and-about (https://github.com/mangomaza/out-and-about)',
      )
    }
    expect(events).toEqual([
      {
        id: 'gosnells:Christmas-Choir-Performance-and-Sing-Along:2026-12-08T09:30',
        kind: 'event',
        name: 'Christmas Choir Performance and Sing-Along at Gosnells Library',
        type: 'live music',
        start: '2026-12-08T09:30:00+08:00',
        end: '2026-12-08T11:30:00+08:00',
        allDay: false,
        venue: 'Gosnells Library',
        lat: -32.0707177,
        lon: 116.0019672,
        price: 'free',
        url: CHOIR,
        source: 'gosnells',
        credit: CREDIT,
      },
      ...[
        ['11:00', '12:00'],
        ['18:30', '19:30'],
      ].map(([from, to]) => ({
        id: `gosnells:A-Christmas-Carol:2026-12-09T${from}`,
        kind: 'event',
        name: 'A Christmas Carol',
        start: `2026-12-09T${from}:00+08:00`,
        end: `2026-12-09T${to}:00+08:00`,
        allDay: false,
        ...DRPAC,
        price: 'paid',
        priceFrom: 29,
        url: CAROL,
        source: 'gosnells',
        credit: CREDIT,
      })),
      {
        id: 'gosnells:Jingle-All-the-Way:2026-12-12T17:00',
        kind: 'event',
        name: 'Jingle All the Way',
        start: '2026-12-12T17:00:00+08:00',
        end: '2026-12-12T21:00:00+08:00',
        allDay: false,
        venue: 'Centennial Pioneer Park',
        lat: -32.06915,
        lon: 116.00184,
        price: 'free',
        url: JINGLE,
        source: 'gosnells',
        credit: CREDIT,
      },
      {
        id: 'gosnells:Uncle-Toms-Christmas-Comedy-Spectacular:2026-12-12T19:00',
        kind: 'event',
        name: "Uncle Tom's Christmas Comedy Spectacular",
        type: 'comedy',
        start: '2026-12-12T19:00:00+08:00',
        end: '2026-12-12T20:50:00+08:00',
        allDay: false,
        ...DRPAC,
        price: 'paid',
        priceFrom: 33,
        url: UNCLE_TOMS,
        source: 'gosnells',
        credit: CREDIT,
      },
    ])
  })

  it('says what it left out and why, and how many requests it took', async () => {
    const { lines } = await run()

    expect(lines).toContain(
      'City of Gosnells listed 10 upcoming events, 9 of them on by 2026-12-17',
    )
    // The youth and families team's sessions are all programs, even the music one
    expect(lines).toContain(
      'City of Gosnells, not outings, left out: Creative Kids (2 - 4 years), The Shack Drop-In, Ignite: Music Production Hang Out, Christmas Construction Club, Christmas Storytime at the Shops',
    )
    expect(lines).toContain('City of Gosnells, no set times, left out: none')
    expect(lines).toContain('City of Gosnells, unknown venues, left out: none')
    expect(lines).toContain(
      'City of Gosnells event pages: 4 fetched, 0 failed, 5 sessions',
    )
    expect(lines.at(-1)).toMatch(
      /^City of Gosnells took 6 requests in [\d.]+ s$/,
    )
  })

  it('stops at the last page of the calendar', async () => {
    const site = fakeSite({
      ...PAGES,
      [LIST]: PAGES[LIST].replace('Page 1 of 10', 'Page 1 of 1'),
    })
    await gosnellsEvents(quiet).fetchEvents(site.fetcher)

    expect(site.urls()).not.toContain(PAGE_2)
  })

  it("reads at most five pages of the calendar, and says how far they reach when that's not the whole window", async () => {
    const site = fakeSite({
      ...PAGES,
      [PAGE_2]: PAGES[LIST],
      [PAGE_3]: PAGES[LIST],
      [PAGE_4]: PAGES[LIST],
      [PAGE_5]: PAGES[LIST],
    })
    const { lines } = await run(site)

    // The same events on every page are only fetched once
    expect(site.urls()).toEqual([
      LIST,
      PAGE_2,
      PAGE_3,
      PAGE_4,
      PAGE_5,
      CHOIR,
      CAROL,
    ])
    expect(lines).toContain(
      "Only reading the first 5 pages of the City of Gosnells' calendar, which reach 2026-12-10",
    )
  })

  it("finds a venue the table doesn't have among the app's parks", async () => {
    const places: Place[] = [
      {
        id: 'way/18904153',
        kind: 'park',
        name: 'Harmony Fields',
        lat: -32.05333,
        lon: 116.01121,
        suburb: 'Maddington',
        facilities: [],
      },
    ]
    const site = fakeSite({
      ...PAGES,
      [JINGLE]: PAGES[JINGLE].replace(
        'Centennial Pioneer Park,&nbsp;Astley Street,&nbsp;Gosnells',
        'Harmony Fields,&nbsp;Maddington',
      ),
    })
    const { events, lines } = await run(site, places)

    expect(events.find(({ url }) => url === JINGLE)).toMatchObject({
      venue: 'Harmony Fields',
      lat: -32.05333,
      lon: 116.01121,
    })
    expect(lines).toContain(
      "City of Gosnells, venues found among the app's parks: Harmony Fields",
    )
  })

  it("leaves out an event at places it doesn't know, or with no sessions on its page", async () => {
    const site = fakeSite({
      ...PAGES,
      [JINGLE]: PAGES[JINGLE].replace('Centennial Pioneer Park', 'Somewhere'),
      [CHOIR]: PAGES[CHOIR].replaceAll('multi-date-item', 'date-item'),
    })
    const { events, lines } = await run(site)

    expect(events.map(({ name }) => name)).toEqual([
      'A Christmas Carol',
      'A Christmas Carol',
      "Uncle Tom's Christmas Comedy Spectacular",
    ])
    expect(lines).toContain(
      'City of Gosnells, unknown venues, left out: Civic Centre or Somewhere (Jingle All the Way)',
    )
    expect(lines).toContain(
      'City of Gosnells, no set times, left out: Christmas Choir Performance and Sing-Along at Gosnells Library',
    )
  })

  it('fails with why when the page has no list on it', async () => {
    const site = fakeSite({ [LIST]: '<p>Blocked</p>' })

    await expect(
      gosnellsEvents(quiet).fetchEvents(site.fetcher),
    ).rejects.toThrow('sent an events page with no list on it')
  })

  it('fails when every event page it asked for failed', async () => {
    const site = fakeSite({ [LIST]: PAGES[LIST], [PAGE_2]: PAGES[PAGE_2] })

    await expect(
      gosnellsEvents(quiet).fetchEvents(site.fetcher),
    ).rejects.toThrow('every event page failed, like answered 404 Not Found')
  })
})

describe('listUrl', () => {
  it('asks for the events from today on, with the page after the first in the address', () => {
    expect(listUrl(1)).toBe(LIST)
    expect(listUrl(2)).toBe(PAGE_2)
  })
})

describe('readGosnellsList', () => {
  it("reads each event's page, next day, place and tags, and which page of how many it is", () => {
    const list = readGosnellsList(fixture('events.html'))

    expect(list).toMatchObject({ page: 1, pages: 10 })
    expect(list.events).toHaveLength(5)
    expect(list.events[0]).toEqual({
      url: `${SITE}/Events-Directory/Youth-Families-Events/Creative-Kids-2-4-years`,
      name: 'Creative Kids (2 - 4 years)',
      day: '2026-12-08',
      place: 'Multiple locations',
      tags: ['Event', 'Childrens Program', 'Youth & Families - Creative Kids'],
    })
    expect(list.events[3]).toEqual({
      url: CAROL,
      name: 'A Christmas Carol',
      day: '2026-12-09',
      place:
        'Don Russell Performing Arts Centre, 117 Murdoch Rd, Thornlie 6108',
      tags: ['Event', 'DRPAC'],
    })
  })
})

describe('readGosnellsEvent', () => {
  const times = (html: string) =>
    readGosnellsEvent(html).runs.map(({ start, end }) => [
      start.toISOString(),
      end.toISOString(),
    ])

  it("reads the sessions, the place, the map's point and the cost", () => {
    const page = readGosnellsEvent(fixture('christmas-carol.html'))

    expect(page).toMatchObject({
      places: [
        'Don Russell Performing Arts Centre, 117 Murdoch Rd, Thornlie, 6108',
      ],
      point: { lat: -32.0682479, lon: 115.9507457 },
      cost: 'Tickets from $29',
    })
    expect(times(fixture('christmas-carol.html'))).toEqual([
      ['2026-12-09T03:00:00.000Z', '2026-12-09T04:00:00.000Z'],
      ['2026-12-09T10:30:00.000Z', '2026-12-09T11:30:00.000Z'],
    ])
  })

  it('reads each of several locations once, without the event its list starts with', () => {
    const page = readGosnellsEvent(fixture('jingle.html'))

    expect(page.places).toEqual([
      'Civic Centre, 2120 Albany Highway, Gosnells 6110',
      'Centennial Pioneer Park, Astley Street, Gosnells 6110',
    ])
    expect(page.point).toBeUndefined()
    expect(times(fixture('jingle.html'))).toEqual([
      ['2026-12-12T09:00:00.000Z', '2026-12-12T13:00:00.000Z'],
    ])
  })

  it('reads the address under Location after a line about getting there', () => {
    const html = fixture('uncle-toms.html').replace(
      '<h2 class="sub-title">Location</h2>',
      '<h2 class="sub-title">Location</h2>\n<p>Parking is at the back.</p>',
    )

    expect(readGosnellsEvent(html).places).toEqual([
      'Don Russell Performing Arts Centre, 117 Murdoch Rd, Thornlie, 6108',
    ])
  })
})
