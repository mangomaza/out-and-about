import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import {
  CREDIT,
  type EventDetails,
  LISTING_URL,
  type Listing,
  dueBy,
  fremantle,
  isAnOuting,
  listedIn,
  readEventPage,
  sessionsOf,
  toEvents,
  typeOf,
} from './fremantle.ts'

// Event pages saved from the site on 7 Dec 2026, trimmed to the tags, the banner with the dates,
// time and place, and the add to calendar link
const page = (slug: string) =>
  readFileSync(
    new URL(`./fixtures/fremantle/${slug}.html`, import.meta.url),
    'utf8',
  )
const detailsOf = (slug: string) => readEventPage(page(slug))

const whatsOn = (slug: string) =>
  `https://www.fremantle.wa.gov.au/arts-and-culture/whats-on/${slug}/`

const listedAs = (slug: string, name: string) => ({
  url: whatsOn(slug),
  name,
})

// Shaped like the endpoint's answer on 7 Dec 2026, which has more in it than this
function listing(
  events: { id: number; slug: string; title: string; nextDay?: string }[],
): Listing {
  return {
    data: events.map(({ id, slug, title }) => ({
      id,
      title,
      permalink: whatsOn(slug),
    })),
    sorted_events: events.map(({ id, nextDay }) => ({
      post: { ID: id },
      next_date: nextDay,
    })),
  }
}

const isoRuns = (details: EventDetails) =>
  sessionsOf(details)?.map(({ start, end }) => [
    toPerthIso(start),
    toPerthIso(end),
  ])

describe('listedIn', () => {
  it("reads each event's page and name, with the next day the site has it on", () => {
    const listed = listedIn({
      data: [
        {
          id: 19518,
          title: 'Sound &amp; Word | Sunday Sessions',
          permalink: whatsOn('sound-word-sunday-sessions'),
        },
        { id: 22808, title: 'Blak Christmas', permalink: whatsOn('blak') },
      ],
      sorted_events: [
        { post: { ID: 19518 }, next_date: '2026-12-06' },
        { post: { ID: 22808 }, next_date: null },
      ],
    })
    expect(listed).toEqual([
      {
        url: whatsOn('sound-word-sunday-sessions'),
        name: 'Sound & Word | Sunday Sessions',
        nextDay: '2026-12-06',
      },
      { url: whatsOn('blak'), name: 'Blak Christmas', nextDay: undefined },
    ])
  })

  it("only keeps the council's own pages with a name", () => {
    const listed = listedIn({
      data: [
        { id: 1, title: 'Elsewhere', permalink: 'https://example.com/x/' },
        { id: 2, title: '  ', permalink: whatsOn('blank') },
        { id: 3, title: 'No link' },
      ],
    })
    expect(listed).toEqual([])
  })
})

describe('dueBy', () => {
  it('leaves out events whose next day is after the window, and keeps ones with no next day', () => {
    const listed = [
      { url: 'a', name: 'Today', nextDay: '2026-12-07' },
      { url: 'b', name: 'Last day', nextDay: '2026-12-17' },
      { url: 'c', name: 'Next month', nextDay: '2027-01-02' },
      { url: 'd', name: 'Not sure' },
    ]
    expect(dueBy(listed, '2026-12-17').map(({ name }) => name)).toEqual([
      'Today',
      'Last day',
      'Not sure',
    ])
  })
})

describe('readEventPage', () => {
  it('reads the tags, venue, price, frequency and calendar times', () => {
    expect(detailsOf('sunday-music-wfac')).toEqual({
      types: [
        'arts-culture-and-languages',
        'festivals-and-events',
        'young-people',
      ],
      venue: 'fremantle-arts-centre',
      price: 'free',
      frequency: 'Sundays | 2-4pm',
      from: { day: '2026-10-18', minutes: 14 * 60 },
      to: { day: '2027-03-21', minutes: 16 * 60 },
    })
  })

  it('is paid with the Paid tag, and not sure with no tag', () => {
    expect(detailsOf('fremantle-ports-swimthru').price).toBe('paid')
    expect(detailsOf('time-out-quilt').price).toBe('unknown')
  })

  it("only goes by the tag on the event's own picture, not a related event's further down", () => {
    const relatedCard = `<div class="entry-content eventdetail-content">
<article class="card"><div class="tags"><span>Free</span></div></article></div>`
    expect(readEventPage(page('time-out-quilt') + relatedCard).price).toBe(
      'unknown',
    )
  })

  it('fails on a page with no event on it, so it counts as failed', () => {
    expect(() => readEventPage('<html>Just a moment...</html>')).toThrow(
      'no event',
    )
  })
})

describe('sessionsOf', () => {
  it('is every Sunday of a weekly series, at its times, in Perth time', () => {
    const sundays = isoRuns(detailsOf('sunday-music-wfac'))
    expect(sundays).toHaveLength(23)
    expect(sundays?.[0]).toEqual([
      '2026-10-18T14:00:00+08:00',
      '2026-10-18T16:00:00+08:00',
    ])
    expect(sundays?.[8]).toEqual([
      '2026-12-13T14:00:00+08:00',
      '2026-12-13T16:00:00+08:00',
    ])
  })

  it('is each day of a festival over a few days', () => {
    expect(isoRuns(detailsOf('a-very-freo-christmas'))).toEqual([
      ['2026-12-18T16:00:00+08:00', '2026-12-18T21:00:00+08:00'],
      ['2026-12-19T16:00:00+08:00', '2026-12-19T21:00:00+08:00'],
      ['2026-12-20T16:00:00+08:00', '2026-12-20T21:00:00+08:00'],
    ])
  })

  it('is only the dates a series lists, not every Sunday', () => {
    expect(isoRuns(detailsOf('sound-word-sunday-sessions'))).toEqual([
      ['2026-12-06T14:00:00+08:00', '2026-12-06T17:00:00+08:00'],
      ['2027-01-03T14:00:00+08:00', '2027-01-03T17:00:00+08:00'],
      ['2027-02-07T14:00:00+08:00', '2027-02-07T17:00:00+08:00'],
    ])
  })

  it('is the one day of a one-off, even when its calendar ends on the wrong day', () => {
    // Its calendar link runs to the end of the Sunday Music series
    expect(isoRuns(detailsOf('sunday-music-at-wfac-blak-christmas'))).toEqual([
      ['2026-12-13T14:00:00+08:00', '2026-12-13T16:00:00+08:00'],
    ])
    // Its calendar link ends on 13 Dec 2025, a year before it starts
    expect(isoRuns(detailsOf('fremantle-ports-swimthru'))).toEqual([
      ['2026-12-12T06:30:00+08:00', '2026-12-12T10:00:00+08:00'],
    ])
  })

  it('runs a night that finishes at midnight into the next day', () => {
    const night: EventDetails = {
      types: [],
      price: 'free',
      frequency: 'Sat 12 Dec 2026',
      from: { day: '2026-12-12', minutes: 18 * 60 },
      to: { day: '2026-12-13', minutes: 0 },
    }
    expect(isoRuns(night)).toEqual([
      ['2026-12-12T18:00:00+08:00', '2026-12-13T00:00:00+08:00'],
    ])
  })

  it('keeps a weekly series to its weekday when the frequency names the date it ends or starts', () => {
    const until: EventDetails = {
      types: ['festivals-and-events'],
      price: 'free',
      frequency: 'Sundays until 21 March 2027',
      from: { day: '2026-12-06', minutes: 14 * 60 },
      to: { day: '2027-03-21', minutes: 16 * 60 },
    }
    const sundays = isoRuns(until)
    expect(sundays).toHaveLength(16)
    expect(sundays?.[1]).toEqual([
      '2026-12-13T14:00:00+08:00',
      '2026-12-13T16:00:00+08:00',
    ])
    const startingOn: EventDetails = {
      ...until,
      frequency: 'Saturdays from 12 Dec',
      from: { day: '2026-12-12', minutes: 10 * 60 },
      to: { day: '2026-12-13', minutes: 12 * 60 },
    }
    expect(isoRuns(startingOn)).toEqual([
      ['2026-12-12T10:00:00+08:00', '2026-12-12T12:00:00+08:00'],
    ])
  })

  it('skips the week a weekly series is off', () => {
    const offAtChristmas: EventDetails = {
      types: ['festivals-and-events'],
      price: 'free',
      frequency: 'Sundays | No session 27 Dec | 2-4pm',
      from: { day: '2026-12-13', minutes: 14 * 60 },
      to: { day: '2027-01-03', minutes: 16 * 60 },
    }
    expect(isoRuns(offAtChristmas)?.map(([start]) => start)).toEqual([
      '2026-12-13T14:00:00+08:00',
      '2026-12-20T14:00:00+08:00',
      '2027-01-03T14:00:00+08:00',
    ])
  })

  it("is nothing when the link's times can't be one session a day", () => {
    const base: EventDetails = {
      types: ['festivals-and-events'],
      price: 'free',
      frequency: '18- 19 Dec 2026',
      from: { day: '2026-12-18', minutes: 17 * 60 },
      to: { day: '2026-12-19', minutes: 16 * 60 },
    }
    // An evening then a morning, like Fri 5-9pm and Sat 10am-4pm
    expect(sessionsOf(base)).toBeUndefined()
    // A start time with no end
    expect(
      sessionsOf({ ...base, to: { day: '2026-12-19', minutes: 17 * 60 } }),
    ).toBeUndefined()
    // All day, midnight to midnight
    expect(
      sessionsOf({
        ...base,
        from: { day: '2026-12-18', minutes: 0 },
        to: { day: '2026-12-19', minutes: 0 },
      }),
    ).toBeUndefined()
  })

  it("is nothing when the page doesn't say which days, like once a month, a run over a week, or school terms", () => {
    expect(sessionsOf(detailsOf('freo-library-writers-group'))).toBeUndefined()
    expect(sessionsOf(detailsOf('buster-fridays-library'))).toBeUndefined()
    const streetArt: EventDetails = {
      types: ['festivals-and-events'],
      price: 'free',
      frequency: '28 Nov-13 Dec 2026',
      from: { day: '2026-11-28', minutes: 10 * 60 },
      to: { day: '2026-12-13', minutes: 16 * 60 },
    }
    expect(sessionsOf(streetArt)).toBeUndefined()
  })
})

describe('isAnOuting', () => {
  // Names and tags from the site on 7 Dec 2026
  it("keeps festivals and events, whoever they're for", () => {
    for (const [name, types] of [
      [
        'Sunday Music at Walyalup Fremantle Arts Centre',
        ['arts-culture-and-languages', 'festivals-and-events', 'young-people'],
      ],
      [
        'Buster’s 40th birthday celebration',
        ['kids-buster', 'children', 'festivals-and-events', 'kids'],
      ],
      [
        'Fremantle Ports Swim Thru',
        [
          'access-and-inclusion',
          'festivals-and-events',
          'sport-and-recreation',
        ],
      ],
    ] as const) {
      expect(isAnOuting(name, [...types]), name).toBe(true)
    }
  })

  it("keeps an event with no tag for who it's for, like a book launch", () => {
    expect(
      isAnOuting('Let Truth Be Told | Anthology Launch', [
        'arts-culture-and-languages',
      ]),
    ).toBe(true)
    expect(isAnOuting('Something with no tags', [])).toBe(true)
  })

  it('leaves out library sessions, groups, workshops and programs for one age group', () => {
    for (const [name, types] of [
      ['Rhyme Time | Library', ['children', 'kids']],
      [
        'Freo Library Writers’ Group',
        ['adults', 'arts-culture-and-languages', 'library', 'social-group'],
      ],
      ['Freo Readers Group', ['adults']],
      ['Fremantle knitting and crochet circle', ['positive-ageing']],
      [
        'Cycling Without Age | Assisted rides',
        ['access-and-inclusion', 'positive-ageing', 'sport-and-recreation'],
      ],
      [
        'Repair Café Fremantle',
        [
          'community-workshop',
          'environment-and-sustainability',
          'sport-and-recreation',
        ],
      ],
      ['CoderDojo', ['children', 'kids']],
    ] as const) {
      expect(isAnOuting(name, [...types]), name).toBe(false)
    }
  })

  it('leaves out a name that gives a class away, even at a festival', () => {
    expect(
      isAnOuting('Christmas Wreath Workshop', ['festivals-and-events']),
    ).toBe(false)
  })
})

describe('typeOf', () => {
  it('goes by the sport tag, then the name, then a tag for kids', () => {
    expect(
      typeOf(
        'Fremantle Ports Swim Thru',
        detailsOf('fremantle-ports-swimthru').types,
      ),
    ).toBe('sport')
    expect(
      typeOf(
        'Sunday Music at WFAC: Blak Christmas',
        detailsOf('sunday-music-at-wfac-blak-christmas').types,
      ),
    ).toBe('live music')
    expect(
      typeOf('A Very Freo Christmas', detailsOf('a-very-freo-christmas').types),
    ).toBe('kids and family')
  })

  it('gives nothing for festivals and events on its own, since nearly everything has it', () => {
    expect(
      typeOf(
        'The Players Series 2027',
        detailsOf('the-players-series-2027').types,
      ),
    ).toBeUndefined()
  })
})

describe('toEvents', () => {
  const christmas = listedAs('a-very-freo-christmas', 'A Very Freo Christmas')

  it("makes one timed event per session at the venue's point, linking back to its page", () => {
    const { events, leftOut } = toEvents(
      christmas,
      detailsOf('a-very-freo-christmas'),
    )
    expect(leftOut).toBeUndefined()
    expect(events).toHaveLength(3)
    expect(events[0]).toEqual({
      id: 'fremantle:a-very-freo-christmas:2026-12-18T16:00',
      kind: 'event',
      name: 'A Very Freo Christmas',
      type: 'kids and family',
      start: '2026-12-18T16:00:00+08:00',
      end: '2026-12-18T21:00:00+08:00',
      allDay: false,
      venue: 'Walyalup Koort',
      lat: -32.05398,
      lon: 115.74834,
      price: 'free',
      url: whatsOn('a-very-freo-christmas'),
      source: 'fremantle',
      credit: CREDIT,
    })
  })

  it('carries a paid event as paid with no price, since the page has none', () => {
    const { events } = toEvents(
      listedAs('fremantle-ports-swimthru', 'Fremantle Ports Swim Thru'),
      detailsOf('fremantle-ports-swimthru'),
    )
    expect(events.map(({ price, priceFrom }) => [price, priceFrom])).toEqual([
      ['paid', undefined],
    ])
  })

  it("leaves out an event at a venue the table doesn't have, and says so", () => {
    expect(
      toEvents(
        listedAs('the-players-series-2027', 'The Players Series 2027'),
        detailsOf('the-players-series-2027'),
      ),
    ).toEqual({ events: [], leftOut: 'unknown venue' })
  })

  it("leaves out what isn't an outing before looking at its venue or days", () => {
    expect(
      toEvents(
        listedAs('buster-fridays-library', 'Buster | Friday'),
        detailsOf('buster-fridays-library'),
      ),
    ).toEqual({ events: [], leftOut: 'not an outing' })
  })

  it("leaves out an outing that doesn't say which days it's on", () => {
    const season: EventDetails = {
      ...detailsOf('a-very-freo-christmas'),
      frequency: '28 Nov-13 Dec 2026',
      from: { day: '2026-11-28', minutes: 10 * 60 },
      to: { day: '2026-12-13', minutes: 16 * 60 },
    }
    expect(toEvents(christmas, season)).toEqual({
      events: [],
      leftOut: 'no days',
    })
  })
})

describe('fremantle', () => {
  const quiet = { pauseMs: 0, log: () => {} }
  const today = toPerthIso(new Date()).slice(0, 10)
  const nextMonth = toPerthIso(addDays(new Date(), 30)).slice(0, 10)

  function fakeSite(
    listingPages: Listing[],
    eventPages: Record<string, string | number>,
  ) {
    const calls: {
      url: string
      method: string
      headers: Headers
      body?: { PG?: number }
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
      if (url === LISTING_URL) {
        const listed = listingPages[(body?.PG ?? 1) - 1]
        return listed
          ? Response.json(listed)
          : new Response('', { status: 503 })
      }
      const slug = new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''
      const html = eventPages[slug]
      if (html === undefined || typeof html === 'number') {
        return new Response('', { status: Number(html ?? 404) })
      }
      return new Response(html)
    }
    return { calls, fetcher, mostInFlight: () => mostInFlight }
  }

  const fixtures = (...slugs: string[]) =>
    Object.fromEntries(slugs.map((slug) => [slug, page(slug)]))

  it('lists every upcoming event, then fetches the pages of the ones on in the next 10 days, one at a time', async () => {
    const site = fakeSite(
      [
        listing([
          {
            id: 1,
            slug: 'a-very-freo-christmas',
            title: 'A Very Freo Christmas',
            nextDay: today,
          },
          {
            id: 2,
            slug: 'fremantle-ports-swimthru',
            title: 'Fremantle Ports Swim Thru',
          },
          {
            id: 3,
            slug: 'the-players-series-2027',
            title: 'The Players Series 2027',
            nextDay: nextMonth,
          },
        ]),
      ],
      fixtures(
        'a-very-freo-christmas',
        'fremantle-ports-swimthru',
        'the-players-series-2027',
      ),
    )
    const events = await fremantle(quiet).fetchEvents(site.fetcher)
    const [first, ...pages] = site.calls
    expect(first.url).toBe(LISTING_URL)
    expect(first.method).toBe('POST')
    expect(first.headers.get('Content-Type')).toBe('application/json')
    expect(first.body).toEqual({ post_type: 'event', PS: 100, PG: 1 })
    expect(first.headers.get('User-Agent')).toContain('out-and-about')
    expect(pages.map(({ url }) => url)).toEqual([
      whatsOn('a-very-freo-christmas'),
      whatsOn('fremantle-ports-swimthru'),
    ])
    expect(site.mostInFlight()).toBe(1)
    expect(events.map(({ name }) => name)).toEqual([
      'A Very Freo Christmas',
      'A Very Freo Christmas',
      'A Very Freo Christmas',
      'Fremantle Ports Swim Thru',
    ])
  })

  it('asks for the next page of the listing when one comes back full, and stops at 60 event pages a run', async () => {
    const many = (count: number, from: number) =>
      Array.from({ length: count }, (_, index) => ({
        id: from + index,
        slug: `event-${from + index}`,
        title: `Event ${from + index}`,
        nextDay: today,
      }))
    const site = fakeSite([listing(many(100, 0)), listing(many(5, 100))], {})
    await expect(fremantle(quiet).fetchEvents(site.fetcher)).rejects.toThrow()
    const listingPages = site.calls.filter(({ url }) => url === LISTING_URL)
    expect(listingPages.map(({ body }) => body?.PG)).toEqual([1, 2])
    expect(site.calls).toHaveLength(2 + 60)
  })

  it("skips and counts a page that fails, keeps the rest, and names the venues it doesn't know", async () => {
    const lines: string[] = []
    const site = fakeSite(
      [
        listing([
          {
            id: 1,
            slug: 'a-very-freo-christmas',
            title: 'A Very Freo Christmas',
          },
          { id: 2, slug: 'gone', title: 'Gone' },
          {
            id: 3,
            slug: 'the-players-series-2027',
            title: 'The Players Series 2027',
          },
        ]),
      ],
      {
        ...fixtures('a-very-freo-christmas', 'the-players-series-2027'),
        gone: 500,
      },
    )
    const events = await fremantle({
      pauseMs: 0,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)
    expect(events).toHaveLength(3)
    expect(lines).toContainEqual(
      expect.stringMatching(
        /^City of Fremantle event pages: 2 fetched, 1 failed, 0 not outings, 1 at venues it doesn't know, /,
      ),
    )
    expect(lines).toContain(
      'Unknown venues, left out: other (The Players Series 2027)',
    )
  })

  it('fails when the listing does, so the run gets a warning', async () => {
    const site = fakeSite([], {})
    await expect(fremantle(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      '503',
    )
  })

  it("fails when the listing isn't a list of events", async () => {
    const site = fakeSite([{ data: null }], {})
    await expect(fremantle(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      'no events list',
    )
  })

  it('fails when every event page does, like when the site blocks the runner', async () => {
    const site = fakeSite(
      [
        listing([
          { id: 1, slug: 'one', title: 'One' },
          { id: 2, slug: 'two', title: 'Two' },
        ]),
      ],
      { one: 403, two: 403 },
    )
    await expect(fremantle(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      'every event page failed',
    )
  })
})
