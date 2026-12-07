import { describe, expect, it } from 'vitest'
import {
  CREDIT,
  type LdEvent,
  type SearchResult,
  eventNodesIn,
  eventPagesOf,
  isAnOuting,
  priceOf,
  runsOf,
  searchResultsIn,
  toEvents,
  typeOf,
  visitPerth,
} from './visit-perth.ts'

// Shaped like the search page on 6 Dec 2026, which embeds its results for its own script
function searchPage(results: SearchResult[], total = results.length): string {
  const state = {
    schemaVersion: 1,
    pageSize: 24,
    results: { results, totalRecords: total, page: 1, pageSize: 24 },
  }
  return `<html><body><div class="search-results"></div>
<script type="application/json" id="site-search-app-state">${JSON.stringify(state)}</script>
</body></html>`
}

function result(
  slug: string,
  name: string,
  types: string[] = [],
): SearchResult {
  return {
    properties: {
      Name: name,
      Url: `/events/${slug}/`,
      Categories: [...types, 'Free', 'Central Perth'].map((type) => ({
        name: type,
      })),
    },
  }
}

// Shaped like Quiz Night at The Queen's Arms' page, with a node per session and a breadcrumb
function session(overrides: Partial<LdEvent> = {}): LdEvent {
  return {
    '@type': 'Event',
    name: "Quiz Night at The Queen's Arms",
    startDate: '2026-12-07T18:00:00+08:00',
    endDate: '2026-12-07T21:00:00+08:00',
    eventStatus: 'https://schema.org/EventScheduled',
    location: {
      name: "The Queen's Arms",
      address: { streetAddress: '16 Queen Street' },
      geo: { latitude: -31.951576600000003, longitude: 115.8565744 },
    },
    offers: { price: 0 },
    ...overrides,
  }
}

function eventPage(...sessions: LdEvent[]): string {
  const graph = [
    ...sessions,
    { '@type': 'BreadcrumbList', itemListElement: [] },
  ]
  return `<html><head>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>
</head><body></body></html>`
}

const quizPage = {
  url: 'https://www.visitperth.com/events/quiz-night-at-the-queens-arms/',
  name: "Quiz Night at The Queen's Arms",
  types: ['Food & drink', 'Comedy'],
}

describe('searchResultsIn', () => {
  it('reads the results, the total and the page size the search page embeds', () => {
    const page = searchPage([result('the-nutcracker', 'The Nutcracker')], 62)
    expect(searchResultsIn(page)).toEqual({
      results: [result('the-nutcracker', 'The Nutcracker')],
      total: 62,
      pageSize: 24,
    })
  })

  it('fails on a page without them, so the run gets a warning', () => {
    expect(() => searchResultsIn('<html>Just a moment...</html>')).toThrow(
      'no results',
    )
  })
})

describe('isAnOuting', () => {
  // Names and types from the search on 6 Dec 2026
  it('leaves out listings that are only classes, and names that give one away', () => {
    for (const [name, types] of [
      ['Ashtanga Intensive with Elena', ['Workshops']],
      ['English Conversation Group - Thursdays', ['Education', 'Workshops']],
      ['Toddler Rhymetime (for ages 1 to 2)', ['Education']],
      ['Storytime (for ages 2 to 4)', []],
      ['Noongar Carols for Beginners', ['Cultural', 'Education', 'Workshops']],
      ['Christmas Menu at Joey Zaza’s', ['Christmas', 'Food & drink']],
      ['Christmas Catering at Joey Zaza’s', ['Christmas', 'Food & drink']],
      ['Wine Tasting Masterclass Networking Night', ['Food & drink']],
    ] as const) {
      expect(isAnOuting(result('slug', name, [...types])), name).toBe(false)
    }
  })

  it('keeps anything with an outing type, even next to a class one, and listings with no type', () => {
    for (const [name, types] of [
      ["Santa's Christmas Village", ['Christmas', 'Festivals', 'Workshops']],
      [
        'Smithsonian Starstruck: An Immersive Experience',
        ['Art and exhibitions', 'Education'],
      ],
      ['16 Days in WA Drumming Circle', ['Cultural', 'Education']],
      ['Quiz Night at Stories', []],
      ['Board at Lunch - Board Game Wednesdays', []],
    ] as const) {
      expect(isAnOuting(result('slug', name, [...types])), name).toBe(true)
    }
  })

  it("leaves out a venue's deal, which is only tagged food and drink", () => {
    for (const name of [
      'Bottomless Yum Cha at KARLA',
      'Half Price Cocktails at Ugly Baby',
      '$25 Steak Frites | Thursdays at Bobèche',
      "Sunday Carvery at The Queen's Arms",
    ]) {
      expect(isAnOuting(result('slug', name, ['Food & drink'])), name).toBe(
        false,
      )
    }
  })

  it('keeps a quiz night tagged only food and drink, and food with another type', () => {
    for (const [name, types] of [
      ["Quiz Night at The Queen's Arms", ['Food & drink']],
      ['Twilight Food Market', ['Food & drink', 'Market and stalls']],
      ['Live Jazz | Saturdays at Bobèche', ['Food & drink', 'Live music']],
    ] as const) {
      expect(isAnOuting(result('slug', name, [...types])), name).toBe(true)
    }
  })
})

describe('eventPagesOf', () => {
  it("fetches each of Visit Perth's own event pages once, with its event types", () => {
    const pages = eventPagesOf([
      result('sunday-sesh', 'Sunday Sesh', ['Comedy']),
      result('sunday-sesh', 'Sunday Sesh', ['Comedy']),
      {
        properties: { Name: 'Elsewhere', Url: 'https://example.com/events/x/' },
      },
      { properties: { Name: 'A venue', Url: '/venues/the-queens-arms/' } },
      { properties: { Name: 'No link' } },
    ])
    expect(pages).toEqual([
      {
        url: 'https://www.visitperth.com/events/sunday-sesh/',
        name: 'Sunday Sesh',
        types: ['Comedy'],
        type: 'comedy',
      },
    ])
  })
})

describe('typeOf', () => {
  // Categories as the search had them on 7 Dec, audience and area included
  const listing = (name: string, categories: string[]): SearchResult => ({
    properties: {
      Name: name,
      Categories: categories.map((category) => ({ name: category })),
    },
  })

  it('takes the most particular type a listing has', () => {
    const cases: [string, string[], string][] = [
      ['Twilight Food Market', ['Food & drink', 'Market and stalls'], 'market'],
      [
        'Golden Hour: Perth Sunset Dinner Cruise',
        ['Cultural', 'Food & drink', 'Tours', 'Ticketed', 'Adults'],
        'tour',
      ],
      [
        'Whispering Hollow - Meet the Creative Team',
        ['Art and exhibitions', 'Talks & seminars', 'Free', 'Adults'],
        'talk',
      ],
      [
        "Santa's Christmas Village",
        ['Christmas', 'Festivals', 'Workshops', 'Ticketed', 'Kids'],
        'festival',
      ],
      [
        "Christmas Carols on the His Majesty's Theatre Balcony",
        ['Christmas', 'Concerts', 'Live music', 'Free', 'Adults'],
        'live music',
      ],
      ['Hospo Hoedown', ['Dance', 'Food & drink', 'Ticketed'], 'dance'],
      ['FREE FESTIVE FLICKS FOR KIDS', ['Christmas', 'Cinema', 'Kids'], 'film'],
    ]
    for (const [name, categories, type] of cases) {
      expect(typeOf(listing(name, categories)), name).toBe(type)
    }
  })

  it('goes by the name before food and drink or an audience of kids', () => {
    expect(
      typeOf(listing("Santa's Tiny Home", ['Christmas', 'Free', 'Kids'])),
    ).toBe('kids')
    expect(
      typeOf(listing("Pinkie's Wheel of Fortune", ['Food & drink', 'Adults'])),
    ).toBe('food')
    expect(
      typeOf(listing('Meet the Reindeer', ['Christmas', 'Families', 'Kids'])),
    ).toBe('kids')
  })

  it('gives nothing when neither the types nor the name say', () => {
    expect(
      typeOf(
        listing('Rio Tinto Christmas Lights Trail Activation Hubs', [
          'Christmas',
          'Free',
          'Adults',
          'Families',
          'Kids',
        ]),
      ),
    ).toBeUndefined()
    expect(typeOf(listing('Chatty Cafe', ['Free', 'Adults']))).toBeUndefined()
    expect(typeOf(listing("Pinkie's Wheel of Fortune", []))).toBeUndefined()
  })

  it('goes on every session from the page', () => {
    const events = toEvents({ ...quizPage, type: 'food' }, [session()])
    expect(events[0].type).toBe('food')
  })
})

describe('eventNodesIn', () => {
  it('finds every session in the graph and skips the breadcrumbs', () => {
    const page = eventPage(
      session(),
      session({ startDate: '2026-12-14T18:00:00+08:00' }),
    )
    expect(eventNodesIn(page).map(({ startDate }) => startDate)).toEqual([
      '2026-12-07T18:00:00+08:00',
      '2026-12-14T18:00:00+08:00',
    ])
  })

  it("takes one node or a list, kinds of Event like MusicEvent, and skips a block that won't parse", () => {
    const page = `
<script type="application/ld+json">{ "@type": "MusicEvent", "name": "Live Jazz" }</script>
<script type="application/ld+json">[{ "@type": "Festival", "name": "Fringe" }, { "@type": "Place" }]</script>
<script type="application/ld+json">{ "@type": "Event", "name": </script>`
    expect(eventNodesIn(page).map(({ name }) => name)).toEqual([
      'Live Jazz',
      'Fringe',
    ])
  })

  it('gives nothing for a page with no event data', () => {
    expect(eventNodesIn('<html><body>No events here</body></html>')).toEqual([])
  })
})

describe('runsOf', () => {
  const at = (iso: string) => new Date(iso)
  const isoRuns = (start: string, end: string) =>
    runsOf(at(start), at(end)).map((run) => [
      run.start.toISOString(),
      run.end.toISOString(),
    ])

  it('keeps a session of a day or less as it is', () => {
    expect(
      isoRuns('2026-12-12T20:00:00+08:00', '2026-12-13T02:00:00+08:00'),
    ).toEqual([['2026-12-12T12:00:00.000Z', '2026-12-12T18:00:00.000Z']])
  })

  it('makes a run of a few days one session a day at its times, like a film all week', () => {
    // Guided by Horses at Lotterywest Films, 7 to 13 Dec, 6 pm to 11:30 pm
    const nights = runsOf(
      at('2026-12-07T18:00:00+08:00'),
      at('2026-12-13T23:30:00+08:00'),
    )
    expect(nights).toHaveLength(7)
    expect(nights[1]).toEqual({
      start: at('2026-12-08T18:00:00+08:00'),
      end: at('2026-12-08T23:30:00+08:00'),
    })
  })

  it('leaves out a run over a week, since the times on each day would be a guess', () => {
    // The Nutcracker, 2 pm on 20 Nov to 11:30 pm on 13 Dec
    expect(
      runsOf(at('2026-11-20T14:00:00+08:00'), at('2026-12-13T23:30:00+08:00')),
    ).toEqual([])
  })

  it('makes a run of nights that go to midnight or later one session a night', () => {
    // 6 pm to midnight from 7 to 13 Dec, which the page gives as 6 pm on 7 Dec to 14 Dec
    expect(
      isoRuns('2026-12-07T18:00:00+08:00', '2026-12-14T00:00:00+08:00'),
    ).toHaveLength(7)
    expect(
      isoRuns('2026-12-07T18:00:00+08:00', '2026-12-10T00:30:00+08:00'),
    ).toEqual([
      ['2026-12-07T10:00:00.000Z', '2026-12-07T16:30:00.000Z'],
      ['2026-12-08T10:00:00.000Z', '2026-12-08T16:30:00.000Z'],
      ['2026-12-09T10:00:00.000Z', '2026-12-09T16:30:00.000Z'],
    ])
  })
})

describe('priceOf', () => {
  it('is free at 0, and paid from the cheapest price over 0', () => {
    expect(priceOf({ price: 0 }, [])).toEqual({ price: 'free' })
    expect(priceOf({ price: '0.00' }, ['Concerts'])).toEqual({ price: 'free' })
    expect(
      priceOf([{ price: '45' }, { price: 0 }, { price: 25 }], ['Comedy']),
    ).toEqual({ price: 'paid', priceFrom: 25 })
  })

  it('is not sure with no price, an empty one or one that is not a number', () => {
    for (const offers of [
      undefined,
      null,
      {},
      { price: null },
      { price: '' },
      { price: '$25' },
    ]) {
      expect(priceOf(offers, []), JSON.stringify(offers)).toEqual({
        price: 'unknown',
      })
    }
  })

  it("is not sure at 0 when Food & drink is its only type, since that's a meal with no ticket", () => {
    expect(priceOf({ price: 0 }, ['Food & drink'])).toEqual({
      price: 'unknown',
    })
    expect(
      priceOf({ price: 0 }, ['Food & drink', 'Market and stalls']),
    ).toEqual({ price: 'free' })
  })
})

describe('toEvents', () => {
  it('makes one timed event per session, in Perth time, linking back to the page', () => {
    const events = toEvents(quizPage, [
      session(),
      session({
        startDate: '2026-12-14T18:00:00+08:00',
        endDate: '2026-12-14T21:00:00+08:00',
      }),
    ])
    expect(events).toEqual([
      {
        id: 'visit-perth:quiz-night-at-the-queens-arms:2026-12-07T18:00',
        kind: 'event',
        name: "Quiz Night at The Queen's Arms",
        start: '2026-12-07T18:00:00+08:00',
        end: '2026-12-07T21:00:00+08:00',
        allDay: false,
        venue: "The Queen's Arms",
        lat: -31.95158,
        lon: 115.85657,
        price: 'free',
        url: 'https://www.visitperth.com/events/quiz-night-at-the-queens-arms/',
        source: 'visit-perth',
        credit: CREDIT,
      },
      expect.objectContaining({
        id: 'visit-perth:quiz-night-at-the-queens-arms:2026-12-14T18:00',
        start: '2026-12-14T18:00:00+08:00',
      }),
    ])
  })

  it("leaves out sessions that aren't going ahead, have no start, or have nowhere in the box", () => {
    const events = toEvents(quizPage, [
      session({ eventStatus: 'https://schema.org/EventCancelled' }),
      session({ eventStatus: 'https://schema.org/EventPostponed' }),
      session({ startDate: null }),
      session({ startDate: '2026-12-07' }),
      session({ location: { name: "The Queen's Arms" } }),
      session({
        location: {
          name: 'Mandurah',
          geo: { latitude: -32.53, longitude: 115.72 },
        },
      }),
      session({ name: '  ' }),
    ])
    expect(events).toEqual([])
  })

  it('counts a session with no end, or one before its start, as on until midnight', () => {
    const events = toEvents(quizPage, [
      session({ endDate: undefined }),
      session({
        startDate: '2026-12-14T18:00:00+08:00',
        endDate: '2026-12-14T17:00:00+08:00',
      }),
    ])
    expect(events.map(({ end }) => end)).toEqual([
      '2026-12-08T00:00:00+08:00',
      '2026-12-15T00:00:00+08:00',
    ])
    expect(events.map(({ endGuessed }) => endGuessed)).toEqual([true, true])
  })

  it('leaves the end unguessed when the page gives one', () => {
    const [event] = toEvents(quizPage, [session()])
    expect(event.endGuessed).toBeUndefined()
  })

  it("goes by the street when the place is just the event's name again", () => {
    const [event] = toEvents(
      { ...quizPage, url: 'https://www.visitperth.com/events/sunday-sesh/' },
      [
        session({
          name: 'Sunday Sesh',
          location: {
            name: 'Sunday Sesh',
            address: { streetAddress: '413 Murray Street' },
            geo: { latitude: '-31.9513872', longitude: '115.8563' },
          },
        }),
      ],
    )
    expect(event).toMatchObject({
      id: 'visit-perth:sunday-sesh:2026-12-07T18:00',
      venue: '413 Murray Street',
      lat: -31.95139,
      lon: 115.8563,
    })
  })
})

describe('visitPerth.fetchEvents', () => {
  const quiet = { pauseMs: 0, log: () => {} }

  function fakeSite(
    searchPages: string[],
    eventPages: Record<string, string | number>,
  ) {
    const calls: { url: URL; headers: Headers }[] = []
    let inFlight = 0
    let mostInFlight = 0
    const fetcher = async (url: string, init?: RequestInit) => {
      calls.push({ url: new URL(url), headers: new Headers(init?.headers) })
      inFlight += 1
      mostInFlight = Math.max(mostInFlight, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 1))
      inFlight -= 1
      const { pathname, searchParams } = new URL(url)
      const body =
        pathname === '/search/'
          ? searchPages[Number(searchParams.get('page') ?? 1) - 1]
          : eventPages[pathname.split('/')[2]]
      if (body === undefined || typeof body === 'number') {
        return new Response('', { status: Number(body ?? 404) })
      }
      return new Response(body)
    }
    return { calls, fetcher, mostInFlight: () => mostInFlight }
  }

  const results = (count: number, from = 0) =>
    Array.from({ length: count }, (_, index) =>
      result(`event-${from + index}`, `Event ${from + index}`, ['Concerts']),
    )
  const pagesFor = (count: number) =>
    Object.fromEntries(
      Array.from({ length: count }, (_, index) => [
        `event-${index}`,
        eventPage(session({ name: `Event ${index}` })),
      ]),
    )

  it("searches the next 10 days, pages through the results, then fetches each outing's page", async () => {
    const { calls, fetcher } = fakeSite(
      [
        searchPage(results(24), 26),
        searchPage([
          ...results(1, 24),
          result('puppy-yoga-perth', 'Puppy Yoga Perth', ['Workshops']),
        ]),
      ],
      pagesFor(25),
    )
    const events = await visitPerth(quiet).fetchEvents(fetcher)
    const [first, second] = calls
    expect(first.url.origin + first.url.pathname).toBe(
      'https://www.visitperth.com/search/',
    )
    expect(first.url.searchParams.get('topic')).toBe('event')
    expect(first.url.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const days =
      (Date.parse(first.url.searchParams.get('to') ?? '') -
        Date.parse(first.url.searchParams.get('from') ?? '')) /
      (24 * 60 * 60 * 1000)
    expect(days).toBe(10)
    expect(first.url.searchParams.has('page')).toBe(false)
    expect(second.url.searchParams.get('page')).toBe('2')
    expect(first.headers.get('User-Agent')).toContain('out-and-about')
    // Two search pages and every event page but the yoga class
    expect(calls).toHaveLength(27)
    expect(calls.some(({ url }) => url.pathname.includes('puppy'))).toBe(false)
    expect(events).toHaveLength(25)
  })

  it('never has more than two requests going at once', async () => {
    const site = fakeSite([searchPage(results(10))], pagesFor(10))
    await visitPerth(quiet).fetchEvents(site.fetcher)
    expect(site.mostInFlight()).toBe(2)
  })

  it('stops at 80 event pages a run', async () => {
    const all = results(100)
    const site = fakeSite(
      [0, 1, 2, 3, 4].map((page) =>
        searchPage(all.slice(page * 24, page * 24 + 24), 100),
      ),
      pagesFor(100),
    )
    const events = await visitPerth(quiet).fetchEvents(site.fetcher)
    expect(site.calls).toHaveLength(5 + 80)
    expect(events).toHaveLength(80)
  })

  it('skips and counts a page that fails or has no event data, and keeps the rest', async () => {
    const lines: string[] = []
    const { fetcher } = fakeSite([searchPage(results(3))], {
      'event-0': eventPage(session()),
      'event-1': 500,
      'event-2': '<html>No JSON-LD</html>',
    })
    const events = await visitPerth({
      pauseMs: 0,
      log: (line) => lines.push(line),
    }).fetchEvents(fetcher)
    expect(events).toHaveLength(1)
    expect(lines).toContainEqual(
      expect.stringMatching(
        /^Visit Perth event pages: 2 fetched, 1 failed, 1 with no event data, /,
      ),
    )
  })

  it('fails when the search fails, so the run gets a warning', async () => {
    const { fetcher } = fakeSite([], {})
    await expect(visitPerth(quiet).fetchEvents(fetcher)).rejects.toThrow('404')
  })

  it('fails when every event page does, like when the site blocks the runner', async () => {
    const { fetcher } = fakeSite([searchPage(results(2))], {
      'event-0': 403,
      'event-1': 403,
    })
    await expect(visitPerth(quiet).fetchEvents(fetcher)).rejects.toThrow(
      'every event page failed',
    )
  })
})
