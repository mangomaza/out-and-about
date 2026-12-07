import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import {
  COUNCILS,
  type Listing,
  councilEvents,
  isAnOuting,
  listedIn,
  readEventPage,
} from './councils.ts'

// Rockingham's line in COUNCILS, which has its own file of tests since its site is the same build
// as Stirling's and the rest only differ where it does. Saved on 7 Dec 2026: seven of the 108
// events its search listed, cut to the fields the source reads, and two event pages cut to their
// details, map point and add to calendar block, so no descriptions or contacts.
const rockingham = COUNCILS.find(({ id }) => id === 'rockingham')
if (!rockingham) throw new Error('no Rockingham in COUNCILS')

const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/rockingham/${name}`, import.meta.url),
    'utf8',
  )
const listing = (): Listing => JSON.parse(fixture('listing.json'))
const page = (slug: string) => fixture(`${slug}.html`)
const SITE = 'https://rockingham.wa.gov.au'
const EVENTS = `${SITE}/events,-culture-and-tourism/events/what-s-on-calendar`

describe("Rockingham's listing", () => {
  it('reads who an event is for along with its categories', () => {
    const funDay = listedIn(listing(), rockingham.site).find(
      ({ name }) => name === 'Fun Day Sundays',
    )
    expect(funDay).toEqual({
      url: `${EVENTS}/aquatic-centre-fun-day-sundays`,
      name: 'Fun Day Sundays',
      nextDay: '2026-12-13',
      frequency: '13 December 2026',
      categories: ['City presented', 'All ages'],
      venue: 'Rockingham Aquatic Centre',
      fullyBooked: false,
    })
  })

  it('leaves out a fitness class, even in the summer series', () => {
    expect(isAnOuting('Zumba Gold', ['City presented', 'Summer Series'])).toBe(
      false,
    )
    expect(isAnOuting('Yoga', ['Summer Series', 'All ages'])).toBe(false)
    expect(isAnOuting('All Abilities Gentle Pilates', ['City presented'])).toBe(
      false,
    )
  })
})

describe("Rockingham's event pages", () => {
  it("reads the price, the first and last day and times, the point on its map, and when it says it's on", () => {
    expect(readEventPage(page('aquatic-centre-fun-day-sundays'))).toEqual({
      from: { day: '2026-12-13', minutes: 12 * 60 },
      to: { day: '2027-02-28', minutes: 16 * 60 },
      cost: '$4.80',
      when: 'Every Sunday from 15 November 2026 to 28 February 2027',
      point: { lat: -32.285833, lon: 115.753216 },
    })
  })
})

describe('councilEvents for Rockingham', () => {
  const today = toPerthIso(new Date()).slice(0, 10)
  const nextMonth = toPerthIso(addDays(new Date(), 30)).slice(0, 10)

  // The listing with everything next on today but New Year's Eve, which is next month
  function listingFromToday(): Listing {
    const saved = listing()
    return {
      ...saved,
      Data: saved.Data?.map((item) => ({
        ...item,
        ArticleReleaseDate: `${item.ArticleTitle === 'New Years Eve 2026' ? nextMonth : today}T00:00:00`,
      })),
    }
  }

  function fakeSite() {
    const calls: { url: string; method: string; headers: Headers }[] = []
    const pages: Record<string, string> = {
      'aquatic-centre-fun-day-sundays': page('aquatic-centre-fun-day-sundays'),
      'sunday-matinee-movie': page('sunday-matinee-movie'),
    }
    const fetcher = async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        method: init?.method ?? 'GET',
        headers: new Headers(init?.headers),
      })
      if (url === `${SITE}/ksearch/eventresult`) {
        return Response.json(listingFromToday())
      }
      const html = pages[new URL(url).pathname.split('/').pop() ?? '']
      return html ? new Response(html) : new Response('', { status: 404 })
    }
    return { calls, fetcher }
  }

  it("searches the way its page does, leaves out the programs and the library's sessions, and places what's left on its page's map", async () => {
    const lines: string[] = []
    const site = fakeSite()
    const events = await councilEvents(rockingham, {
      pauseMs: 0,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)

    const [search, ...pageCalls] = site.calls
    expect(search.method).toBe('POST')
    expect(JSON.parse(search.headers.get('SearchParam') ?? '')).toEqual([
      { key: 'classname', values: ['AWPT.Event'], or: 'true', operator: 'eq' },
      { key: 'searchindexes', values: ['events'], or: 'true', operator: 'eq' },
    ])
    expect(pageCalls.map(({ url }) => url)).toEqual([
      `${EVENTS}/aquatic-centre-fun-day-sundays`,
      `${EVENTS}/sunday-matinee-movie`,
    ])
    expect(events[0]).toEqual({
      id: 'rockingham:aquatic-centre-fun-day-sundays:2026-12-13T12:00',
      kind: 'event',
      name: 'Fun Day Sundays',
      start: '2026-12-13T12:00:00+08:00',
      end: '2026-12-13T16:00:00+08:00',
      allDay: false,
      venue: 'Rockingham Aquatic Centre',
      lat: -32.285833,
      lon: 115.753216,
      price: 'paid',
      priceFrom: 4.8,
      url: `${EVENTS}/aquatic-centre-fun-day-sundays`,
      source: 'rockingham',
      credit: 'Events from the City of Rockingham',
    })
    // Every Sunday to the end of February, from its page, where the listing only says 13 December
    expect(events).toHaveLength(12)

    const log = lines.join('\n')
    expect(log).toContain(
      'not outings or full, left out: RYC Term Program: 17+ Hangout, Zumba Gold, Christmas Silent Disco, Tech Help Tuesday - Rockingham',
    )
    expect(log).toContain(
      'no days to go by, left out: Sunday Matinee Movie (Second Sunday of every month)',
    )
  })
})
