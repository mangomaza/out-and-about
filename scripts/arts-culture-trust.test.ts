import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Event } from '../src/event.ts'
import {
  ALL_EVENTS,
  artsCultureTrust,
  readBoxOffice,
  readList,
  readShow,
} from './arts-culture-trust.ts'
import { withoutDuplicates } from './events.ts'

// The list is from 9 Dec 2026. Show and box office pages are from 7 Dec, trimmed to
// details, prices, dates and performances, with the group bookings' contact details removed.
const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/arts-culture-trust/${name}`, import.meta.url),
    'utf8',
  )

const TRUST = 'https://www.artsculturetrust.wa.gov.au'
const SHOWS = `${TRUST}/venues/his-majestys-theatre/whats-on`
const BOX_OFFICE = 'https://tickets.artsculturetrust.wa.gov.au/overview'
const pages: Record<string, string> = {
  [ALL_EVENTS]: fixture('all-events.html'),
  [`${SHOWS}/the-nutcracker/`]: fixture('the-nutcracker.html'),
  [`${BOX_OFFICE}/the-nutcracker-2026-act-hmt`]: fixture(
    'the-nutcracker-tickets.html',
  ),
  [`${SHOWS}/mistletoe-murders/`]: fixture('mistletoe-murders.html'),
  [`${BOX_OFFICE}/the-mistletoe-murders-2026-act-hmt`]: fixture(
    'mistletoe-murders-tickets.html',
  ),
  [`${SHOWS}/christmas-carols-on-the-his-majestys-theatre-balcony/`]: fixture(
    'christmas-carols.html',
  ),
  [`${SHOWS}/morning-melodies-2026-christmas-with-gilbert-and-sullivan/`]:
    fixture('morning-melodies.html'),
  [`${BOX_OFFICE}/morning-melodies-2026-christmas-with-gilbert-and-sullivan-act-hmt`]:
    fixture('morning-melodies-tickets.html'),
}

function fakeSite(site = pages) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    const html = site[url]
    return html === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(html, { headers: { 'Content-Type': 'text/html' } })
  }
  return { calls, fetcher }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

describe('readList', () => {
  it('reads each show once, with its link, dates and place', () => {
    const shows = readList(fixture('all-events.html'), on7Dec)
    expect(shows).toHaveLength(7)
    expect(new Set(shows.map(({ url }) => url)).size).toBe(shows.length)
    expect(shows[0]).toEqual({
      name: 'The Nutcracker',
      url: `${SHOWS}/the-nutcracker/`,
      location: "His Majesty's Theatre",
      firstDay: '2026-11-20',
      lastDay: '2026-12-13',
    })
    const carols = shows.find(({ name }) => name.startsWith('Christmas Carols'))
    // "7 - 10 December" has no year, so it's this one
    expect(carols).toMatchObject({
      firstDay: '2026-12-07',
      lastDay: '2026-12-10',
    })
    expect(shows).toContainEqual({
      name: 'Family Tour: WA Dinosaurs',
      url: 'https://www.perthculturalcentre.com.au/venues/wa-museum-boola-bardip/whats-on/family-tour-wa-dinosaurs/',
      location: 'WA Museum Boola Bardip',
    })
    expect(shows).toContainEqual({
      name: 'Shine the Light',
      url: `${TRUST}/venues/albany-entertainment-centre/whats-on/shine-the-light/`,
      location: 'Albany Entertainment Centre',
      firstDay: '2026-12-12',
      lastDay: '2026-12-12',
    })
    const season = shows.find(
      ({ name }) => name === 'Morning Melodies Season 2026',
    )
    expect(season).toEqual({
      name: 'Morning Melodies Season 2026',
      url: `${SHOWS}/morning-melodies-season-2026/`,
      location: "His Majesty's Theatre",
    })
  })
})

describe('readShow', () => {
  it('reads the days, place, genres, prices and running time off a show page', () => {
    expect(readShow(fixture('the-nutcracker.html'))).toEqual({
      days: [
        '2026-11-20',
        '2026-11-21',
        '2026-11-25',
        '2026-11-26',
        '2026-11-27',
        '2026-11-28',
        '2026-11-29',
        '2026-12-02',
        '2026-12-03',
        '2026-12-04',
        '2026-12-05',
        '2026-12-08',
        '2026-12-09',
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
        '2026-12-13',
      ],
      venue: "His Majesty's Theatre",
      genres: ['Ballet', 'Dance'],
      boxOffice: `${BOX_OFFICE}/the-nutcracker-2026-act-hmt`,
      // The box office's own fees, like $3.95 a cart, aren't a ticket price
      paid: true,
      priceFrom: 30,
      minutes: 120,
      times: { '2026-12-12': 14 * 60 },
    })
  })

  it('reads the times a show page gives in its text, and no box office when there is none', () => {
    const carols = readShow(fixture('christmas-carols.html'))
    expect(carols.boxOffice).toBeUndefined()
    expect(carols.times).toEqual({
      '2026-12-07': 12 * 60,
      '2026-12-10': 12 * 60,
    })
    expect(carols.venue).toBe("His Majesty's Theatre, The Balconies")
    expect(carols.genres).toContain('Free events')
    expect(carols.paid).toBe(false)
  })

  it("takes the from price from single tickets, not a subscription's or a pack's", () => {
    // Mistletoe Murders' subscription is $155.50 a show, under its $161.50 ticket
    expect(readShow(fixture('mistletoe-murders.html')).priceFrom).toBe(161.5)
    // Morning Melodies' 3 and 4 show packs come before its $24 junior ticket
    expect(readShow(fixture('morning-melodies.html')).priceFrom).toBe(24)
  })

  it('is paid with no from price when a subscription is the only price it gives', () => {
    const subscriptionOnly = fixture('mistletoe-murders.html').replace(
      '<li><span>$161.50 Admit</span></li>',
      '',
    )
    const page = readShow(subscriptionOnly)
    expect(page.paid).toBe(true)
    expect(page.priceFrom).toBeUndefined()
  })
})

describe('readBoxOffice', () => {
  it('reads each performance with its start and whether it has sold out', () => {
    const sessions = readBoxOffice(fixture('the-nutcracker-tickets.html'))
    expect(sessions).toHaveLength(7)
    expect(sessions[0]).toEqual({
      start: new Date('2026-12-08T18:30:00+08:00'),
      soldOut: true,
    })
    expect(sessions[4]).toEqual({
      start: new Date('2026-12-12T14:00:00+08:00'),
      soldOut: false,
    })
  })
})

describe('artsCultureTrust', () => {
  it('fetches the list, then each show on in the next 10 days and its box office page, never the cart or a login', async () => {
    const site = fakeSite()
    await artsCultureTrust(quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ url }) => url)).toEqual([
      ALL_EVENTS,
      `${SHOWS}/the-nutcracker/`,
      `${BOX_OFFICE}/the-nutcracker-2026-act-hmt`,
      `${SHOWS}/mistletoe-murders/`,
      `${BOX_OFFICE}/the-mistletoe-murders-2026-act-hmt`,
      `${SHOWS}/christmas-carols-on-the-his-majestys-theatre-balcony/`,
      `${SHOWS}/morning-melodies-2026-christmas-with-gilbert-and-sullivan/`,
      `${BOX_OFFICE}/morning-melodies-2026-christmas-with-gilbert-and-sullivan-act-hmt`,
    ])
    expect(
      site.calls.every(({ headers }) =>
        /out-and-about/.test(headers.get('User-Agent') ?? ''),
      ),
    ).toBe(true)
  })

  it("keeps each session that isn't sold out, ending when its running time says", async () => {
    const events = await artsCultureTrust(quiet).fetchEvents(fakeSite().fetcher)
    expect(events.map(({ name, start, end }) => [name, start, end])).toEqual([
      [
        'The Nutcracker',
        '2026-12-09T18:30:00+08:00',
        '2026-12-09T20:30:00+08:00',
      ],
      [
        'The Nutcracker',
        '2026-12-12T14:00:00+08:00',
        '2026-12-12T16:00:00+08:00',
      ],
      [
        'The Nutcracker',
        '2026-12-12T19:30:00+08:00',
        '2026-12-12T21:30:00+08:00',
      ],
      [
        'The Nutcracker',
        '2026-12-13T15:00:00+08:00',
        '2026-12-13T17:00:00+08:00',
      ],
      [
        'Mistletoe Murders',
        '2026-12-17T18:30:00+08:00',
        '2026-12-17T21:30:00+08:00',
      ],
      [
        "Christmas Carols on the His Majesty's Theatre Balcony",
        '2026-12-07T12:00:00+08:00',
        '2026-12-07T13:00:00+08:00',
      ],
      [
        "Christmas Carols on the His Majesty's Theatre Balcony",
        '2026-12-10T12:00:00+08:00',
        '2026-12-10T13:00:00+08:00',
      ],
      [
        'Morning Melodies 2026: Christmas with Gilbert and Sullivan',
        '2026-12-17T11:00:00+08:00',
        '2026-12-17T12:00:00+08:00',
      ],
    ])
    expect(events[0]).toEqual({
      id: 'arts-culture-trust:the-nutcracker:2026-12-09T18:30',
      kind: 'event',
      name: 'The Nutcracker',
      type: 'dance',
      start: '2026-12-09T18:30:00+08:00',
      end: '2026-12-09T20:30:00+08:00',
      allDay: false,
      venue: "His Majesty's Theatre",
      lat: -31.95305,
      lon: 115.85438,
      price: 'paid',
      priceFrom: 30,
      url: `${SHOWS}/the-nutcracker/`,
      source: 'arts-culture-trust',
      credit: 'Events from the Arts and Culture Trust',
    })
    expect(events[5]).toMatchObject({
      type: 'live music',
      venue: "His Majesty's Theatre, The Balconies",
      price: 'free',
    })
    expect(events[4]).toMatchObject({ type: 'theatre', priceFrom: 161.5 })
  })

  it("logs what it leaves out: other organisations' listings, places outside Perth, sold out sessions and shows with no dates", async () => {
    const lines: string[] = []
    await artsCultureTrust({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite().fetcher)
    expect(lines.slice(0, -1)).toEqual([
      'Arts and Culture Trust listed 7 shows, 4 of its own on by 2026-12-17',
      "Arts and Culture Trust, other organisations' listings, left out: Family Tour: WA Dinosaurs",
      'Arts and Culture Trust, outside Perth, left out: Shine the Light (Albany Entertainment Centre)',
      'Arts and Culture Trust, no dates on its list, left out: Morning Melodies Season 2026',
      'Arts and Culture Trust, sold out, left out: The Nutcracker (3)',
      'Arts and Culture Trust, 0 sessions with no set times, left out: none',
      'Arts and Culture Trust show pages: 4 fetched, 0 failed; box office pages: 3 fetched, 0 failed; 8 sessions',
    ])
    expect(lines.at(-1)).toMatch(
      /^Arts and Culture Trust took 8 requests in [\d.]+ s$/,
    )
  })

  it('says a show is paid with no from price when a subscription is all it prices', async () => {
    const site = {
      ...pages,
      [`${SHOWS}/mistletoe-murders/`]: fixture(
        'mistletoe-murders.html',
      ).replace('<li><span>$161.50 Admit</span></li>', ''),
    }
    const events = await artsCultureTrust(quiet).fetchEvents(
      fakeSite(site).fetcher,
    )
    const murders = events.find(({ name }) => name === 'Mistletoe Murders')
    expect(murders?.price).toBe('paid')
    expect(murders?.priceFrom).toBeUndefined()
  })

  it('falls back to the show page when the box office fails, and counts a day it gives no time for', async () => {
    const lines: string[] = []
    const rest = Object.fromEntries(
      Object.entries(pages).filter(
        ([url]) => url !== `${BOX_OFFICE}/the-mistletoe-murders-2026-act-hmt`,
      ),
    )
    const events = await artsCultureTrust({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite(rest).fetcher)
    expect(events.some(({ name }) => name === 'Mistletoe Murders')).toBe(false)
    expect(lines).toContain(
      'Arts and Culture Trust, 1 sessions with no set times, left out: Mistletoe Murders (2026-12-17)',
    )
    expect(lines).toContain(
      'Arts and Culture Trust show pages: 4 fetched, 0 failed; box office pages: 2 fetched, 1 failed; 7 sessions',
    )
  })

  it('marks a show with no running time as a guessed end, and leaves the rest alone', async () => {
    const noTime = fixture('the-nutcracker.html').replace(
      /<strong>Running time[\s\S]*?<\/p>/,
      '</p>',
    )
    const events = await artsCultureTrust(quiet).fetchEvents(
      fakeSite({ ...pages, [`${SHOWS}/the-nutcracker/`]: noTime }).fetcher,
    )
    const nutcracker = events.filter(({ name }) => name === 'The Nutcracker')
    expect(nutcracker[0].end).toBe('2026-12-10T00:00:00+08:00')
    expect(nutcracker.every(({ endGuessed }) => endGuessed)).toBe(true)
    const others = events.filter(({ name }) => name !== 'The Nutcracker')
    expect(others.some(({ endGuessed }) => endGuessed)).toBe(false)
  })

  it('throws when every show page fails, so the run warns', async () => {
    await expect(
      artsCultureTrust(quiet).fetchEvents(
        fakeSite({ [ALL_EVENTS]: pages[ALL_EVENTS] }).fetcher,
      ),
    ).rejects.toThrow(/every show page failed/)
  })

  it("stays one card with Eventfinda's and Visit Perth's copies, and keeps its own", async () => {
    const events = await artsCultureTrust(quiet).fetchEvents(fakeSite().fetcher)
    // Their copies in the live file on 7 Dec
    const others: Event[] = [
      {
        id: 'eventfinda:418833:2026-12-10T12:00',
        kind: 'event',
        name: 'Christmas Carols',
        type: 'live music',
        start: '2026-12-10T12:00:00+08:00',
        end: '2026-12-10T13:00:00+08:00',
        allDay: false,
        venue: "His Majesty's Theatre",
        lat: -31.9528,
        lon: 115.8546,
        price: 'free',
        source: 'eventfinda',
        credit: 'Events from Eventfinda',
      },
      {
        id: 'visit-perth:5f3a:2026-12-17T11:00',
        kind: 'event',
        name: 'Morning Melodies: Christmas with Gilbert and Sullivan',
        type: 'live music',
        start: '2026-12-17T11:00:00+08:00',
        end: '2026-12-17T12:00:00+08:00',
        allDay: false,
        venue: "His Majesty's Theatre",
        lat: -31.95286,
        lon: 115.85459,
        price: 'unknown',
        source: 'visit-perth',
        credit: 'Events from Visit Perth',
      },
    ]
    const kept = withoutDuplicates([...events, ...others])
    expect(kept).toHaveLength(events.length)
    // The Trust's copies stay, since their times and prices come from its own box office
    expect(kept.map(({ source }) => source)).not.toContain('eventfinda')
  })
})
