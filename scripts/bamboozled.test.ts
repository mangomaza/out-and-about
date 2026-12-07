import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Place, Suburb } from '../src/place.ts'
import { LIST_URL, bamboozled, readBamboozled } from './bamboozled.ts'

// Saved from Bamboozled Quizmasters' find a quiz page on 7 Dec 2026 and cut to each night's banner
// and each venue's heading, address and schedule
const LIST = readFileSync(
  new URL('./fixtures/bamboozled/find-a-quiz.html', import.meta.url),
  'utf8',
)

function fakeSite(page: string) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    return url === LIST_URL
      ? new Response(page, { headers: { 'Content-Type': 'text/html' } })
      : new Response('', { status: 404, statusText: 'Not Found' })
  }
  return { calls, fetcher, urls: () => calls.map(({ url }) => url) }
}

// Perth's suburbs in the fixture, and none of the South West's
const SUBURBS: Suburb[] = [
  { name: 'Applecross', lat: -32.01465, lon: 115.83686 },
  { name: 'Hammond Park', lat: -32.16807, lon: 115.85036 },
  { name: 'Inglewood', lat: -31.91631, lon: 115.88195 },
  { name: 'Kingsley', lat: -31.81147, lon: 115.79766 },
  { name: 'Yangebup', lat: -32.11868, lon: 115.81783 },
  { name: 'Brabham', lat: -31.82666, lon: 115.97433 },
  { name: 'Hillarys', lat: -31.80714, lon: 115.74056 },
  { name: 'West Perth', lat: -31.94913, lon: 115.84228 },
  { name: 'Subiaco', lat: -31.94902, lon: 115.82625 },
  { name: 'Girrawheen', lat: -31.84128, lon: 115.8396 },
  { name: 'Currambine', lat: -31.73305, lon: 115.74533 },
  { name: 'Guildford', lat: -31.89931, lon: 115.97324 },
  { name: 'Murdoch', lat: -32.06987, lon: 115.83756 },
  { name: 'Bedfordale', lat: -32.17924, lon: 116.06523 },
  { name: 'Serpentine', lat: -32.36171, lon: 115.97678 },
  { name: 'Bentley', lat: -32.00072, lon: 115.92446 },
]
const WOODBRIDGE_HOTEL = {
  id: 'way/158686677',
  kind: 'bar',
  name: 'Woodbridge Hotel',
  lat: -31.89752,
  lon: 115.98234,
} as Place

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = {
  pauseMs: 0,
  log: () => {},
  now: on7Dec,
  places: [WOODBRIDGE_HOTEL],
  suburbs: SUBURBS,
}

describe('bamboozled', () => {
  it("reads the page's HTML and nothing else, with the app as its User-Agent", async () => {
    const site = fakeSite(LIST)
    await bamboozled(quiet).fetchEvents(site.fetcher)

    // Not Squarespace's ?format=json, which its robots.txt shuts out
    expect(site.urls()).toEqual([LIST_URL])
    expect(site.calls[0].headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
  })

  it("makes a free two hour quiz each week on the banner's night, at the start it gives", async () => {
    const events = await bamboozled(quiet).fetchEvents(fakeSite(LIST).fetcher)

    expect(events.filter(({ id }) => id.includes('clancys'))).toEqual([
      {
        id: 'bamboozled:clancys-fish-pub:2026-12-07T19:00',
        kind: 'event',
        name: 'Quiz night at Clancy’s Fish Pub',
        type: 'quiz',
        start: '2026-12-07T19:00:00+08:00',
        end: '2026-12-07T21:00:00+08:00',
        endGuessed: true,
        allDay: false,
        venue: "Clancy's Fish Pub",
        lat: -32.01336,
        lon: 115.84841,
        price: 'free',
        url: LIST_URL,
        source: 'bamboozled',
        credit: 'Quiz nights from Bamboozled Quizmasters',
      },
      expect.objectContaining({ start: '2026-12-14T19:00:00+08:00' }),
    ])
    expect(
      events.find(({ id }) => id.startsWith('bamboozled:woodbridge-hotel')),
    ).toMatchObject({
      venue: 'Woodbridge Hotel',
      start: '2026-12-11T18:00:00+08:00',
    })
  })

  it('reads the monthly nights and uses the time after the @', () => {
    expect(readBamboozled([LIST]).nights).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          venue: 'Bar Apothecary',
          weekday: 2,
          week: 'last',
          time: '18:30',
        }),
        expect.objectContaining({
          venue: 'Last Drop Elizabethan',
          weekday: 3,
          week: 1,
          time: '19:00',
        }),
        expect.objectContaining({
          venue: 'Serpentine Falls Tavern',
          weekday: 3,
          week: 1,
          time: '18:30',
        }),
      ]),
    )
  })

  it('leaves out a monthly night whose weekday disagrees with the banner', () => {
    const { notWeekly } = readBamboozled([
      LIST.replace(
        'First Wednesday of the month @ 7pm',
        'First Tuesday of the month @ 7pm',
      ),
    ])

    expect(notWeekly).toContain(
      'Last Drop Elizabethan (First Tuesday of the month @ 7pm)',
    )
  })

  it('puts the monthly venues on the map and on their dates', async () => {
    const events = await bamboozled({
      ...quiet,
      now: new Date('2026-12-28T08:00:00+08:00'),
    }).fetchEvents(fakeSite(LIST).fetcher)

    expect(
      events.filter(({ venue }) =>
        /Apothecary|Elizabethan|Falls Tavern/.test(venue),
      ),
    ).toEqual([
      expect.objectContaining({
        venue: 'Bar Apothecary',
        start: '2026-12-29T18:30:00+08:00',
      }),
      expect.objectContaining({
        venue: 'Last Drop Elizabethan',
        start: '2027-01-06T19:00:00+08:00',
      }),
      expect.objectContaining({
        venue: 'Serpentine Falls Tavern',
        start: '2027-01-06T18:30:00+08:00',
      }),
    ])
  })

  it("leaves out fortnightly and seasonal nights, the South West and venues it can't place, and says so", async () => {
    const lines: string[] = []
    await bamboozled({ ...quiet, log: (line) => lines.push(line) }).fetchEvents(
      fakeSite(LIST).fetcher,
    )

    expect(lines).toEqual(
      expect.arrayContaining([
        'Bamboozled Quizmasters listed 23 quiz nights',
        'Bamboozled Quizmasters, not every week, left out: Haynes Bar & Grill (Fortnightly @ 7pm), Tower Hotel (Wed/Thu (seasonal) @ 7pm), Wembley Hotel (Fortnightly Thursdays @ 6:30pm)',
        'Bamboozled Quizmasters, outside Perth, left out: Boston Brewing Co (Hay), Drakesbrook Hotel (Waroona), The Dunsy (Dunsborough), Caves House Hotel (Yallingup), Dune Beer Co (Collingwood Park), Rose Hotel (Bunbury), Burger Baby (Margaret River)',
        "Bamboozled Quizmasters, venues found among the app's places: 1 (Woodbridge Hotel)",
      ]),
    )
  })

  it('fails on a page with no quiz nights, so the run ships none', async () => {
    await expect(
      bamboozled(quiet).fetchEvents(fakeSite('<html></html>').fetcher),
    ).rejects.toThrow('sent a page with no quiz nights on it')
  })
})
