import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readOztixHits, rosemountEvents, SEARCH_URL } from './rosemount.ts'

// Saved from the search the Rosemount's gig page makes on 7 Dec 2026, cut to the fields the source
// reads and the gigs up to the first one past 17 Dec, without the blurbs, pictures or phone number
const fixture = () =>
  readFileSync(
    new URL('./fixtures/rosemount/queries.json', import.meta.url),
    'utf8',
  )

interface Call {
  url: string
  method: string
  headers: Headers
  body: string
}

// Algolia, answering from the fixture
function fakeSearch(answer: string = fixture(), status = 200) {
  const calls: Call[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: String(init?.body),
    })
    return new Response(answer, {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return { calls, fetcher }
}

// The fixture with some gigs changed, found by their Oztix numbers
function withHits(changes: Record<number, Record<string, unknown>>) {
  const answer = JSON.parse(fixture()) as {
    results: { hits: { EventId: number }[] }[]
  }
  answer.results[0].hits = answer.results[0].hits.map((hit) => ({
    ...hit,
    ...changes[hit.EventId],
  }))
  return JSON.stringify(answer)
}

const on7Dec = new Date('2026-12-07T20:00:00+08:00')
const quiet = { log: () => {}, now: on7Dec }
const CREDIT = 'Gigs from the Rosemount Hotel, through Oztix'
const OUTLET = 'https://rosemounthotel.oztix.com.au/outlet/event'

describe('rosemountEvents', () => {
  it("asks the page's own search for the Rosemount's gigs, the way the page does", async () => {
    const search = fakeSearch()
    await rosemountEvents(quiet).fetchEvents(search.fetcher)

    expect(search.calls).toHaveLength(1)
    const [call] = search.calls
    expect(call.url).toBe(SEARCH_URL)
    expect(call.method).toBe('POST')
    expect(call.headers.get('X-Algolia-Application-Id')).toBe('ICGFYQWGTD')
    expect(call.headers.get('X-Algolia-API-Key')).toBe(
      '1c27da73a7d124b7d6d6315670c87e58',
    )
    expect(call.headers.get('User-Agent')).toMatch(/^out-and-about/)
    expect(JSON.parse(call.body)).toEqual({
      requests: [
        {
          indexName: 'prod_rosemounthotel_eventguide',
          params: 'query=&hitsPerPage=200',
        },
      ],
    })
  })

  it("keeps each gig in the window on Perth's clock, as a fact with a link back", async () => {
    const events = await rosemountEvents(quiet).fetchEvents(
      fakeSearch().fetcher,
    )

    expect(events).toHaveLength(17)
    expect(events[0]).toEqual({
      id: 'rosemount:252229',
      kind: 'event',
      name: "Goin' Out West Tuesdays",
      type: 'live music',
      start: '2026-12-08T17:00:00+08:00',
      end: '2026-12-09T00:00:00+08:00',
      endGuessed: true,
      allDay: false,
      venue: 'Rosemount Hotel',
      lat: -31.9309,
      lon: 115.85889,
      price: 'free',
      url: `${OUTLET}/def695bb-0f53-4a7e-9bac-5e3880529df0`,
      source: 'rosemount',
      credit: CREDIT,
    })
    // 17 Dec at 6 pm is the last day of the window, and the next Friday Happy Hour isn't in it
    expect(events.at(-1)?.start).toBe('2026-12-17T18:00:00+08:00')
  })

  it('keeps the end Oztix gives, and does not call it a guess', async () => {
    const withEnd = fixture().replace(
      '"DateEnd": null',
      '"DateEnd": "2026-12-08T11:30:00Z"',
    )
    const events = await rosemountEvents(quiet).fetchEvents(
      fakeSearch(withEnd).fetcher,
    )
    const real = events.find(({ end }) => end === '2026-12-08T19:30:00+08:00')
    expect(real).toBeDefined()
    expect(real).not.toHaveProperty('endGuessed')
  })

  it('reads the price, with a free event or a $0 ticket as free', async () => {
    const events = await rosemountEvents(quiet).fetchEvents(
      fakeSearch().fetcher,
    )
    const priceOf = (name: string) =>
      events
        .filter((event) => event.name === name)
        .map(({ price, priceFrom }) => ({ price, priceFrom }))

    expect(priceOf('KISS by STRUTT’R & ACDC Tribute ‘HEATSEEKER’')).toEqual([
      { price: 'paid', priceFrom: 30.1 },
    ])
    expect(priceOf('Festivus')).toEqual([
      { price: 'free', priceFrom: undefined },
    ])
    // The first night has no price, likely sold out, so it's not sure
    expect(priceOf('The Chats Australia Tour 2026')).toEqual([
      { price: 'unknown', priceFrom: undefined },
      { price: 'paid', priceFrom: 47.45 },
    ])
  })

  it("puts the front bar's gigs at the Rosemount, so the hotel's card says what's on", async () => {
    const events = await rosemountEvents(quiet).fetchEvents(
      fakeSearch().fetcher,
    )

    expect(events.find(({ id }) => id === 'rosemount:254162')).toMatchObject({
      name: 'Ojay "Saviour (Save Me)" Single Launch',
      type: 'live music',
      start: '2026-12-11T20:00:00+08:00',
      venue: 'Rosemount Hotel (Four5Nine Bar)',
      lat: -31.9309,
      lon: 115.85889,
    })
  })

  it('leaves out gigs that are called off or postponed, and anything at another venue', async () => {
    const lines: string[] = []
    const answer = withHits({
      252229: { IsCancelled: true },
      253845: { IsPostponed: true },
      254162: { Venue: { Name: 'Astor Theatre' } },
    })
    const events = await rosemountEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSearch(answer).fetcher)

    expect(events).toHaveLength(14)
    expect(lines).toContain(
      "The Rosemount, called off or postponed, left out: Goin' Out West Tuesdays, The Australian Pop Academy",
    )
    expect(lines).toContain(
      'The Rosemount, at another venue, left out: Ojay "Saviour (Save Me)" Single Launch (Astor Theatre)',
    )
  })

  it('types a gig by what Oztix files it under when that says more than the music', async () => {
    const answer = withHits({ 255259: { Categories: ['Comedy'] } })
    const events = await rosemountEvents(quiet).fetchEvents(
      fakeSearch(answer).fetcher,
    )

    expect(events.find(({ name }) => name === 'Festivus')?.type).toBe('comedy')
  })

  it('says how many it listed and kept, and how long it took', async () => {
    const lines: string[] = []
    await rosemountEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSearch().fetcher)

    expect(lines[0]).toBe(
      'The Rosemount listed 18 of its 67 gigs, 17 of them on by 2026-12-17',
    )
    expect(lines.at(-1)).toMatch(
      /^The Rosemount kept 17 sessions, and took 1 request in [\d.]+ s$/,
    )
  })

  it('fails with why when the search answers with an error or no results', async () => {
    await expect(
      rosemountEvents(quiet).fetchEvents(fakeSearch('{}', 403).fetcher),
    ).rejects.toThrow('answered 403')
    await expect(
      rosemountEvents(quiet).fetchEvents(fakeSearch('{}').fetcher),
    ).rejects.toThrow('sent a search with no results in it')
  })
})

describe('readOztixHits', () => {
  it('reads every gig the search sent, with how many there are in all', () => {
    const { hits, total } = readOztixHits(JSON.parse(fixture()))

    expect(total).toBe(67)
    expect(hits).toHaveLength(18)
    expect(hits[0]).toMatchObject({
      EventId: 252229,
      DateStart: '2026-12-08T09:00:00',
      Venue: { Name: 'Rosemount Hotel' },
    })
  })
})
