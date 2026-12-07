import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LIST, perthZoo, readZooEvent, readZooEvents } from './perth-zoo.ts'

// Saved from Perth Zoo's events and its Meet Santa page on 7 Dec 2026, cut to the cards, and the
// page's dates, price and hours
const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/perth-zoo/${name}.html`, import.meta.url),
    'utf8',
  )

const EVENT = 'https://perthzoo.wa.gov.au/whats-on/event'
const SANTA = `${EVENT}/See-Santa-Paws-at-the-Zoo`
const PAGES: Record<string, string> = {
  [LIST]: fixture('events'),
  [SANTA]: fixture('meet-santa'),
}

// The zoo's site, answering from the fixtures, and a 404 for anything else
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

const on7Dec = new Date('2026-12-07T20:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

describe('perthZoo', () => {
  it('reads the list, then the pages of the events on in the window', async () => {
    const site = fakeSite()
    await perthZoo(quiet).fetchEvents(site.fetcher)

    expect(site.asked).toEqual([LIST, SANTA])
  })

  it('keeps each day an event is on, with its hours and price', async () => {
    const events = await perthZoo(quiet).fetchEvents(fakeSite().fetcher)

    expect(events).toEqual(
      ['12', '13'].map((day) => ({
        id: `perth-zoo:See-Santa-Paws-at-the-Zoo:2026-12-${day}`,
        kind: 'event',
        name: 'Meet Santa at the Zoo',
        type: 'kids',
        start: `2026-12-${day}T09:30:00+08:00`,
        end: `2026-12-${day}T13:30:00+08:00`,
        allDay: false,
        venue: 'Perth Zoo',
        lat: -31.97696,
        lon: 115.85438,
        price: 'paid',
        priceFrom: 20,
        url: SANTA,
        source: 'perth-zoo',
        credit: 'Events from Perth Zoo',
      })),
    )
  })

  it('says what it left out and why, and how many requests it took', async () => {
    const lines: string[] = []
    await perthZoo({ ...quiet, log: (line) => lines.push(line) }).fetchEvents(
      fakeSite().fetcher,
    )

    expect(lines).toContain(
      'Perth Zoo listed 6 events, 1 of them on by 2026-12-17',
    )
    expect(lines).toContain(
      'Perth Zoo, no dates, left out: Zoorassic Park, Wild About Babies sculptures',
    )
    expect(lines).toContain(
      'Perth Zoo event pages: 1 fetched, 0 failed, 2 sessions',
    )
    expect(lines.at(-1)).toMatch(/^Perth Zoo took 2 requests in [\d.]+ s$/)
  })

  it('marks a day whose end is not after its start as a guess, and a real end as not', async () => {
    const overnight = PAGES[SANTA].replace('9:30am - 1:30pm', '9:30pm - 1:30am')
    const real = await perthZoo(quiet).fetchEvents(fakeSite().fetcher)
    const guessed = await perthZoo(quiet).fetchEvents(
      fakeSite({ ...PAGES, [SANTA]: overnight }).fetcher,
    )
    expect(real[0]).not.toHaveProperty('endGuessed')
    expect(guessed[0]).toMatchObject({
      end: '2026-12-13T00:00:00+08:00',
      endGuessed: true,
    })
  })

  it('leaves out what is not an outing, and a page with no hours', async () => {
    const lines: string[] = []
    const site = fakeSite({
      [LIST]: PAGES[LIST].replace("Zoo Year's Eve at", 'Keeper Workshop at'),
      [SANTA]: PAGES[SANTA].replace(
        /<div class="aside-field[\s\S]*?<\/div><\/div>/,
        '',
      ),
    })
    const events = await perthZoo({
      ...quiet,
      now: new Date('2026-12-24T08:00:00+08:00'),
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)

    expect(events).toEqual([])
    expect(lines).toContain(
      'Perth Zoo, not outings, left out: Keeper Workshop at Perth Zoo',
    )
    expect(lines).toContain(
      'Perth Zoo, no set times, left out: Meet Santa at the Zoo',
    )
  })

  it('fails with why when the page has no events on it, or every event page fails', async () => {
    await expect(
      perthZoo(quiet).fetchEvents(
        fakeSite({ [LIST]: '<p>Blocked</p>' }).fetcher,
      ),
    ).rejects.toThrow('sent a page with no events on it')
    await expect(
      perthZoo(quiet).fetchEvents(fakeSite({ [LIST]: PAGES[LIST] }).fetcher),
    ).rejects.toThrow('every event page failed, like answered 404 Not Found')
  })
})

describe('readZooEvents', () => {
  it('reads each card with the days it says in words', () => {
    expect(readZooEvents(fixture('events'), '2026-12-07')).toEqual([
      { name: 'Zoorassic Park', url: `${EVENT}/zoorassicpark`, days: [] },
      {
        name: 'Meet Santa at the Zoo',
        url: SANTA,
        days: [
          '2026-12-12',
          '2026-12-13',
          '2026-12-18',
          '2026-12-19',
          '2026-12-20',
          '2026-12-21',
          '2026-12-22',
          '2026-12-23',
          '2026-12-24',
        ],
      },
      {
        name: 'Christmas Day at Perth Zoo',
        url: `${EVENT}/Christmas-at-Perth-Zoo`,
        days: ['2026-12-25'],
      },
      {
        name: "Zoo Year's Eve at Perth Zoo",
        url: `${EVENT}/zooyearseve`,
        days: ['2026-12-31'],
      },
      {
        name: 'Summer Sundowners',
        url: `${EVENT}/Summer-Sundowners`,
        days: [
          '2027-01-02',
          '2027-01-09',
          '2027-01-16',
          '2027-01-23',
          '2027-01-30',
        ],
      },
      {
        name: 'Wild About Babies sculptures',
        url: `${EVENT}/wild-about-babies`,
        days: [],
      },
    ])
  })
})

describe('readZooEvent', () => {
  it('reads the hours and the price', () => {
    expect(readZooEvent(fixture('meet-santa'))).toEqual({
      hours: [9 * 60 + 30, 13 * 60 + 30],
      price: { price: 'paid', priceFrom: 20 },
    })
  })
})
