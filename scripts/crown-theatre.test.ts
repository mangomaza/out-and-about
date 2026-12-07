import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  crownTheatre,
  LIST,
  readCrownShow,
  readCrownShows,
} from './crown-theatre.ts'

// Saved from Crown Theatre's page and two of its shows on 7 Dec 2026, cut to the card grid's props,
// the dates and running times, and the ticket prices
const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/crown-theatre/${name}.html`, import.meta.url),
    'utf8',
  )

const SHOWS = 'https://www.crownperth.com.au/entertainment/crown-theatre/shows'
const SANTA = `${SHOWS}/santa-claus-the-musical`
const COSENTINO = `${SHOWS}/cosentino-tricked`
const PAGES: Record<string, string> = {
  [LIST]: fixture('crown-theatre'),
  [SANTA]: fixture('santa-claus-the-musical'),
  [COSENTINO]: fixture('cosentino-tricked'),
}

// Crown's site, answering from the fixtures, and a 404 for anything else
function fakeSite(pages: Record<string, string> = PAGES) {
  const asked: string[] = []
  const fetcher = async (url: string) => {
    asked.push(url)
    const page = pages[url]
    return page === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(page, { headers: { 'Content-Type': 'text/html' } })
  }
  return { asked, fetcher }
}

// Nothing is on at the theatre in the 10 days from 7 Dec, so the tests look from later on
const on15Dec = new Date('2026-12-15T10:00:00+08:00')
const on5Jan = new Date('2027-01-05T10:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on15Dec }
const CREDIT = 'Shows from Crown Theatre Perth'

describe('crownTheatre', () => {
  it('reads the list, then only the pages of the shows on in the window', async () => {
    const site = fakeSite()
    await crownTheatre(quiet).fetchEvents(site.fetcher)

    expect(site.asked).toEqual([LIST, SANTA])
  })

  it('keeps every session from the running times, ending when the show runs out', async () => {
    const events = await crownTheatre(quiet).fetchEvents(fakeSite().fetcher)

    expect(events).toHaveLength(17)
    expect(events[0]).toEqual({
      id: 'crown-theatre:santa-claus-the-musical:2026-12-18T11:00',
      kind: 'event',
      name: 'Santa Claus: The Musical',
      type: 'theatre',
      start: '2026-12-18T11:00:00+08:00',
      end: '2026-12-18T12:35:00+08:00',
      allDay: false,
      venue: 'Crown Theatre Perth',
      lat: -31.95974,
      lon: 115.8951,
      price: 'paid',
      priceFrom: 59.9,
      url: SANTA,
      source: 'crown-theatre',
      credit: CREDIT,
    })
    // Sunday's last show is earlier, Monday has none and Christmas Eve has two
    expect(
      events
        .filter(({ start }) => start >= '2026-12-20' && start < '2026-12-22')
        .map(({ start }) => start.slice(11, 16)),
    ).toEqual(['11:00', '14:30', '18:00'])
    expect(
      events
        .filter(({ start }) => start.startsWith('2026-12-24'))
        .map(({ start }) => start.slice(11, 16)),
    ).toEqual(['11:00', '14:30'])
  })

  it("puts a show's every session on each day of its run when the times don't name days", async () => {
    const events = await crownTheatre({ ...quiet, now: on5Jan }).fetchEvents(
      fakeSite().fetcher,
    )

    expect(
      events.map(({ start, end, priceFrom }) => [start, end, priceFrom]),
    ).toEqual([
      ['2027-01-09T13:00:00+08:00', '2027-01-09T15:00:00+08:00', 100],
      ['2027-01-09T19:30:00+08:00', '2027-01-09T21:30:00+08:00', 100],
    ])
  })

  it('says what it found and how many requests it took', async () => {
    const lines: string[] = []
    await crownTheatre({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite().fetcher)

    expect(lines).toContain(
      'Crown Theatre listed 19 shows, 1 of them on by 2026-12-25',
    )
    expect(lines).toContain(
      'Crown Theatre show pages: 1 fetched, 0 failed, 17 sessions',
    )
    expect(lines.at(-1)).toMatch(/^Crown Theatre took 2 requests in [\d.]+ s$/)
  })

  it('leaves out a show whose page gives no times', async () => {
    const lines: string[] = []
    const site = fakeSite({
      ...PAGES,
      [SANTA]: PAGES[SANTA].replace(/<table[\s\S]*<\/table>/, ''),
    })
    const events = await crownTheatre({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)

    expect(events).toEqual([])
    expect(lines).toContain(
      'Crown Theatre, no set times, left out: Santa Claus: The Musical',
    )
  })

  it('fails with why when the page has no shows on it, or every show page fails', async () => {
    await expect(
      crownTheatre(quiet).fetchEvents(
        fakeSite({ [LIST]: '<p>Blocked</p>' }).fetcher,
      ),
    ).rejects.toThrow('sent a page with no shows on it')
    await expect(
      crownTheatre(quiet).fetchEvents(
        fakeSite({ [LIST]: PAGES[LIST] }).fetcher,
      ),
    ).rejects.toThrow('every show page failed, like answered 404 Not Found')
  })
})

describe('readCrownShows', () => {
  it('reads each card with its run and what Crown files it under', () => {
    const shows = readCrownShows(fixture('crown-theatre'))

    expect(shows).toHaveLength(19)
    expect(shows[0]).toEqual({
      name: 'Santa Claus: The Musical',
      url: SANTA,
      from: '2026-12-18',
      to: '2026-12-24',
      type: 'theatre',
    })
    expect(shows.map(({ type }) => type)).toEqual([
      'theatre',
      undefined,
      'comedy',
      undefined,
      'live music',
      'dance',
      'live music',
      undefined,
      'dance',
      'live music',
      'live music',
      'live music',
      'live music',
      'comedy',
      undefined,
      'live music',
      'live music',
      'comedy',
      'comedy',
    ])
  })
})

describe('readCrownShow', () => {
  it('reads the run, the running times, how long it runs and the cheapest ticket', () => {
    const show = readCrownShow(fixture('cosentino-tricked'), '2026-12-07')

    expect(show).toEqual({
      from: '2027-01-09',
      to: '2027-01-09',
      sessions: [
        { day: '2027-01-09', minutes: 13 * 60 },
        { day: '2027-01-09', minutes: 19 * 60 + 30 },
      ],
      runsFor: 120,
      price: { price: 'paid', priceFrom: 100 },
    })
  })
})
