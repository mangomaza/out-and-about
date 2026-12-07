import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  VICTORIA_PARK,
  VINCENT,
  councilConnectEvents,
  readEventPage,
  readEventsPage,
} from './council-connect.ts'

// Saved from the City of Vincent's and the Town of Victoria Park's sites on 7 Dec 2026 and cut to
// what the source reads: a few cards from each events page, its pager and the start of its view
// state, and each event's details box without its contacts, phone numbers or blurb
const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/council-connect/${name}`, import.meta.url),
    'utf8',
  )

const VINCENT_EVENTS = 'https://www.vincent.wa.gov.au/events/'
const VICTORIA_PARK_EVENTS = 'https://www.victoriapark.wa.gov.au/events/'
const KYILLA = `${VINCENT_EVENTS}kyilla-twilight-christmas-market/3216`
const MAHJONG = `${VINCENT_EVENTS}mahjong/3709`
const NORTHBRIDGE = `${VINCENT_EVENTS}northbridge-a-place-we-call-home/3866`
const CAROLS = `${VINCENT_EVENTS}carols-in-the-park-hyde-park/3552`
const SANTA = `${VICTORIA_PARK_EVENTS}santas-symphony-in-the-park/1985`
const MARKETS = `${VICTORIA_PARK_EVENTS}vic-park-markets/10`
const NEXT_PAGE =
  'ctl00$ContentPlaceHolder1$Events_usercontrol$RadListViewGrid$GridPagerBottom$ctl02$NextButton'

const PAGES: Record<string, string> = {
  [`GET ${VINCENT_EVENTS}`]: fixture('vincent-events.html'),
  [`POST ${VINCENT_EVENTS}`]: fixture('vincent-events-2.html'),
  [`GET ${KYILLA}`]: fixture('vincent-kyilla.html'),
  [`GET ${MAHJONG}`]: fixture('vincent-mahjong.html'),
  [`GET ${NORTHBRIDGE}`]: fixture('vincent-northbridge.html'),
  [`GET ${VICTORIA_PARK_EVENTS}`]: fixture('victoria-park-events.html'),
  [`GET ${SANTA}`]: fixture('victoria-park-santa.html'),
  [`GET ${MARKETS}`]: fixture('victoria-park-markets.html'),
}

interface Call {
  method: string
  url: string
  headers: Headers
  body?: string
}

// The two sites, answering from the fixtures, with anything else not found
function fakeSites(pages: Record<string, string> = PAGES) {
  const calls: Call[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({
      method,
      url,
      headers: new Headers(init?.headers),
      body: init?.body?.toString(),
    })
    const page = pages[`${method} ${url}`]
    return page === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(page, { headers: { 'Content-Type': 'text/html' } })
  }
  return { calls, fetcher, urls: () => calls.map(({ url }) => url) }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

describe('councilConnectEvents', () => {
  it("reads Vincent's events page, then the page of each outing on in the next 10 days, with the app as its User-Agent", async () => {
    const sites = fakeSites()
    const events = await councilConnectEvents(VINCENT, quiet).fetchEvents(
      sites.fetcher,
    )

    // Not the gift wrapping workshops, January's market or the carols on the 20th
    expect(sites.urls()).toEqual([VINCENT_EVENTS, KYILLA, MAHJONG, NORTHBRIDGE])
    for (const { headers } of sites.calls) {
      expect(headers.get('User-Agent')).toBe(
        'out-and-about (https://github.com/mangomaza/out-and-about)',
      )
    }
    expect(events).toEqual([
      {
        id: 'vincent:3216:2026-12-08T16:00',
        kind: 'event',
        name: 'Kyilla Twilight Christmas Market',
        type: 'market',
        start: '2026-12-08T16:00:00+08:00',
        end: '2026-12-08T20:30:00+08:00',
        allDay: false,
        venue: 'Kyilla Park',
        lat: -31.91998,
        lon: 115.85298,
        price: 'unknown',
        url: KYILLA,
        source: 'vincent',
        credit: 'Events from the City of Vincent',
      },
    ])
  })

  it('says what it left out and why, and how many requests it took', async () => {
    const lines: string[] = []
    await councilConnectEvents(VINCENT, {
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSites().fetcher)

    expect(lines).toContain(
      'City of Vincent listed 6 upcoming events, 4 of them on by 2026-12-17',
    )
    expect(lines).toContain(
      'City of Vincent, not outings, left out: Reusable Gift Wrapping Workshops, Mahjong',
    )
    expect(lines).toContain(
      'City of Vincent, no set times, left out: Northbridge - A Place We Call Home',
    )
    expect(lines.at(-1)).toMatch(
      /^City of Vincent took 4 requests in [\d.]+ s$/,
    )
  })

  it('posts the list back for its next page while the page ends inside the window, and only the pager', async () => {
    const sites = fakeSites()
    await councilConnectEvents(VINCENT, {
      ...quiet,
      now: new Date('2026-12-12T08:00:00+08:00'),
    }).fetchEvents(sites.fetcher)

    // The carols on the 20th are inside the window from the 12th, so there might be more on page 2.
    // Its Tech Made Simple runs from Tue 2 Feb, which is a Tuesday in 2027, so it isn't on yet.
    expect(sites.calls.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET ${VINCENT_EVENTS}`,
      `POST ${VINCENT_EVENTS}`,
      `GET ${KYILLA}`,
      `GET ${MAHJONG}`,
      `GET ${NORTHBRIDGE}`,
      `GET ${CAROLS}`,
    ])
    const post = sites.calls[1]
    expect(post.headers.get('Content-Type')).toBe(
      'application/x-www-form-urlencoded',
    )
    expect(Object.fromEntries(new URLSearchParams(post.body))).toEqual({
      __EVENTTARGET: NEXT_PAGE,
      __EVENTARGUMENT: '',
      __VIEWSTATE: '/W/jndRNZjjBYYrUW6yCA843eiv2tAIAhxfcZDKi',
      __VIEWSTATEGENERATOR: '50DF723F',
    })
  })

  it("only fetches the pages of Victoria Park's outings at venues it knows", async () => {
    const sites = fakeSites()
    const lines: string[] = []
    const events = await councilConnectEvents(VICTORIA_PARK, {
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(sites.fetcher)

    // Not story time, the seniors' session, the craft at the library, the bike checks at various
    // places or the stadium's festival on the 18th
    expect(sites.urls()).toEqual([VICTORIA_PARK_EVENTS, SANTA, MARKETS])
    expect(lines).toContain(
      'Town of Victoria Park, not outings, left out: Storytime, Stand Up to Ageism, Light it Up: LED Holiday Ornaments',
    )
    expect(lines).toContain(
      'Town of Victoria Park, unknown venues, left out: various (Mobile Bike Mechanic Pop-ups)',
    )
    expect(
      events.map(({ id, name, venue, price, credit }) => ({
        id,
        name,
        venue,
        price,
        credit,
      })),
    ).toEqual([
      {
        id: 'victoria-park:1985:2026-12-12T16:00',
        name: "Santa's Symphony in the Park",
        venue: 'Burswood Park',
        price: 'free',
        credit: 'Events from the Town of Victoria Park',
      },
      // Every Sunday on the page, whichever ones the window keeps
      ...['13', '20', '27'].map((day) => ({
        id: `victoria-park:10:2026-12-${day}T08:00`,
        name: 'Vic Park Markets',
        venue: 'John Macmillan Park',
        price: 'free',
        credit: 'Events from the Town of Victoria Park',
      })),
    ])
    expect(events[1]).toMatchObject({
      start: '2026-12-13T08:00:00+08:00',
      end: '2026-12-13T12:00:00+08:00',
      type: 'market',
    })
  })

  it('fails with why when the events page has no listing on it', async () => {
    const sites = fakeSites({ [`GET ${VINCENT_EVENTS}`]: '<p>Blocked</p>' })

    await expect(
      councilConnectEvents(VINCENT, quiet).fetchEvents(sites.fetcher),
    ).rejects.toThrow('sent an events page with no listing on it')
  })

  it('fails when every event page it asked for failed', async () => {
    const sites = fakeSites({
      [`GET ${VINCENT_EVENTS}`]: fixture('vincent-events.html'),
    })

    await expect(
      councilConnectEvents(VINCENT, quiet).fetchEvents(sites.fetcher),
    ).rejects.toThrow('every event page failed, like answered 404 Not Found')
  })
})

describe('readEventsPage', () => {
  it("skips Vincent's featured cards and dates each card by its weekday", () => {
    const page = readEventsPage(
      fixture('vincent-events-2.html'),
      VINCENT.site,
      '2026-12-07',
    )

    expect(page.listed).toEqual([
      {
        id: '3764',
        url: `${VINCENT_EVENTS}supersonic-science/3764`,
        name: 'Supersonic Science',
        firstDay: '2027-01-19',
        audience: [],
      },
      {
        id: '3887',
        url: `${VINCENT_EVENTS}tech-made-simple/3887`,
        name: 'Tech Made Simple',
        firstDay: '2027-02-02',
        audience: [],
      },
    ])
    // The last page's next button does nothing
    expect(page.nextPage).toBeUndefined()
  })

  it("reads Victoria Park's list with each event's next day, venue and who it's for", () => {
    const page = readEventsPage(
      fixture('victoria-park-events.html'),
      VICTORIA_PARK.site,
      '2026-12-07',
    )

    expect(page.listed[1]).toEqual({
      id: '2001',
      url: `${VICTORIA_PARK_EVENTS}stand-up-to-ageism/2001`,
      name: 'Stand Up to Ageism',
      firstDay: '2026-12-09',
      location: '2 Memorial Ave, Carlisle',
      audience: ['Senior'],
    })
    expect(page.nextPage?.get('__EVENTTARGET')).toBe(
      'ctl00$ContentPlaceHolder1$Events_usercontrol$RadListViewList$ListPagerBottom$ctl02$NextButton',
    )
  })
})

describe('readEventPage', () => {
  it("gives Vincent's More Dates at the times above them, and the library as its venue", () => {
    const page = readEventPage(fixture('vincent-mahjong.html'))

    expect(page).toMatchObject({
      location: '99 Loftus Street, Leederville WA 6007',
      venue: 'City of Vincent Library',
      cost: 'FREE',
      categories: ['General'],
      audience: ['All ages'],
    })
    expect(
      page.runs?.map(({ start, end }) => [
        start.toISOString(),
        end.toISOString(),
      ]),
    ).toEqual([
      ['2026-12-09T05:00:00.000Z', '2026-12-09T07:00:00.000Z'],
      ['2026-12-16T05:00:00.000Z', '2026-12-16T07:00:00.000Z'],
      ['2026-12-23T05:00:00.000Z', '2026-12-23T07:00:00.000Z'],
    ])
  })

  it('reads each of the times Vincent writes, and none without an end', () => {
    const withTime = (time: string) =>
      readEventPage(
        fixture('vincent-kyilla.html').replace('4 - 8.30pm', time),
      ).runs?.map(({ start, end }) => [start.getTime(), end.getTime()])
    const on8Dec = (clock: string) => Date.parse(`2026-12-08T${clock}:00+08:00`)

    expect(withTime('4 - 8.30pm')).toEqual([[on8Dec('16:00'), on8Dec('20:30')]])
    expect(withTime('11 - 1pm')).toEqual([[on8Dec('11:00'), on8Dec('13:00')]])
    expect(withTime('8am - 12pm')).toEqual([[on8Dec('08:00'), on8Dec('12:00')]])
    expect(withTime('10:30am-12:30pm')).toEqual([
      [on8Dec('10:30'), on8Dec('12:30')],
    ])
    expect(withTime('6:30pm')).toBeUndefined()
  })

  it('gives each day of a short run from its first day to its last, and nothing for a season', () => {
    const withDates = (dates: string) =>
      readEventPage(
        fixture('vincent-kyilla.html').replace(
          'Tuesday 8 December 2026',
          dates,
        ),
      ).runs?.map(({ start }) => start.toISOString().slice(0, 10))

    expect(withDates('Friday 11 December - Sunday 13 December 2026')).toEqual([
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ])
    expect(withDates('30 December - 1 January 2027')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ])
    expect(withDates('1 December - 4 January 2027')).toBeUndefined()
  })

  it("reads Victoria Park's Event Date(s), each with its own times", () => {
    const page = readEventPage(fixture('victoria-park-markets.html'))

    expect(page).toMatchObject({
      location: 'John MacMillan Park, Kent St, East Victoria Park WA 6101',
      cost: 'Free',
      categories: ['General', 'Nutrition', 'Youth', 'Sustainability Workshops'],
      audience: ['All Ages'],
    })
    expect(page.runs?.map(({ start }) => start.toISOString())).toEqual([
      '2026-12-13T00:00:00.000Z',
      '2026-12-20T00:00:00.000Z',
      '2026-12-27T00:00:00.000Z',
    ])
  })

  it('fails on a page with no event details on it', () => {
    expect(() => readEventPage('<p>Blocked</p>')).toThrow(
      'sent a page with no event details on it',
    )
  })
})
