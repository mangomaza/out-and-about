import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { perthFestival, programUrl } from './perth-festival.ts'

// Saved from Perth Festival's content API on 7 Dec 2026 and cut to the fields the source reads:
// 15 of the 88 events in its 2027 program, with a few of the longer runs' sessions
const program = JSON.parse(
  readFileSync(
    new URL('./fixtures/perth-festival/program.json', import.meta.url),
    'utf8',
  ),
)

type Program = typeof program
type Item = Program['items'][number]

const itemNamed = (from: Program, name: string): Item =>
  from.items.find((item: Item) => item.name === name)

function fakeApi(pages: unknown[] = [program]) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    const skip = Number(new URL(url).searchParams.get('skip'))
    const page = pages[skip / 100]
    return page === undefined
      ? new Response('', { status: 500, statusText: 'Server Error' })
      : Response.json(page)
  }
  return { calls, fetcher }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

// Soonest first, which collectEvents sorts them into anyway
async function eventsFrom(pages: unknown[], now = on7Dec) {
  const events = await perthFestival({ ...quiet, now }).fetchEvents(
    fakeApi(pages).fetcher,
  )
  return events.sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}

const API = 'https://cms.perthfestival.com.au/umbraco/delivery/api/v2/content'

describe('programUrl', () => {
  it("asks for the season's events with only the fields the source reads", () => {
    const url = new URL(programUrl(2))
    expect(`${url.origin}${url.pathname}`).toBe(API)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      fetch: 'descendants:/program/season-2027/',
      filter: 'contentType:eventDetail',
      skip: '100',
      take: '100',
      fields:
        'properties[hideFromWhatsOn,eventTypes,eventSubTypes,performances[properties[venues[properties[latitude,longitude]],dates[properties[dateFrom,dateTo,sessions[properties[time,duration,status]]]],datesTextOverride,tickets,displayTicketPriceRange]]]',
      expand: 'properties[performances[properties[venues]]]',
    })
  })
})

describe('perthFestival', () => {
  it("asks for the program once, from the website's start item with the app's user agent", async () => {
    const api = fakeApi()
    await perthFestival(quiet).fetchEvents(api.fetcher)
    expect(api.calls.map(({ url }) => url)).toEqual([programUrl(1)])
    expect(api.calls[0].headers.get('Start-Item')).toBe('website')
    expect(api.calls[0].headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
  })

  it("gives one event per session at the venue's point, linking to the event's page", async () => {
    const events = await eventsFrom([program])
    // No length, so it's on until midnight, like a FRINGE WORLD session with none
    expect(events[0]).toEqual({
      id: 'perth-festival:guided-by-horses:2026-12-07T20:00',
      kind: 'event',
      name: 'Guided by Horses',
      type: 'film',
      start: '2026-12-07T20:00:00+08:00',
      end: '2026-12-08T00:00:00+08:00',
      endGuessed: true,
      allDay: false,
      venue: 'Somerville Auditorium',
      lat: -31.97709,
      lon: 115.82013,
      price: 'paid',
      priceFrom: 25,
      url: 'https://www.perthfestival.com.au/program/season-2027/guided-by-horses',
      source: 'perth-festival',
      credit: 'Events from Perth Festival',
    })
  })

  it('ends a session after its length when it has one', async () => {
    const events = await eventsFrom([program])
    const minotaur = events.find(({ name }) => name === 'Minotaur')
    expect(minotaur).not.toHaveProperty('endGuessed')
    expect(minotaur).toEqual(
      expect.objectContaining({
        start: '2026-12-14T20:00:00+08:00',
        end: '2026-12-14T22:15:00+08:00',
      }),
    )
  })

  it('keeps every session still to come, a door sales only one too, and not the ones that have been', async () => {
    const withSessions = new Set([
      'Guided by Horses',
      'Minotaur',
      'The Debut',
      'Ballet at the Quarry: Kira',
      'Operation:Orfeo',
      'Aborn: Boola boorn',
      'The Avalanches',
    ])
    const events = (await eventsFrom([program])).filter(({ name }) =>
      withSessions.has(name),
    )
    expect(events.map(({ name, start }) => [name, start])).toEqual([
      ['Guided by Horses', '2026-12-07T20:00:00+08:00'],
      ['Guided by Horses', '2026-12-08T20:00:00+08:00'],
      ['Guided by Horses', '2026-12-09T20:00:00+08:00'],
      ['Minotaur', '2026-12-14T20:00:00+08:00'],
      ['Minotaur', '2026-12-15T20:00:00+08:00'],
      ['Ballet at the Quarry: Kira', '2027-02-05T20:00:00+08:00'],
      ['Ballet at the Quarry: Kira', '2027-02-06T20:00:00+08:00'],
      ['Operation:Orfeo', '2027-02-25T19:30:00+08:00'],
      ['Aborn: Boola boorn', '2027-02-27T19:30:00+08:00'],
    ])
  })

  it('leaves out a Standby session, since the festival has sold all its tickets', async () => {
    const events = await eventsFrom([program])
    expect(events.some(({ name }) => name === 'The Avalanches')).toBe(false)
  })

  it("takes the type from the festival's own categories", async () => {
    const events = await eventsFrom([program])
    const typeOf = (name: string) =>
      events.find((event) => event.name === name)?.type
    expect(typeOf('Ballet at the Quarry: Kira')).toBe('dance')
    expect(typeOf('Operation:Orfeo')).toBe('theatre')
    expect(typeOf('Aborn: Boola boorn')).toBe('live music')
  })

  it('only gives a price from when the festival shows its ticket prices', async () => {
    const events = await eventsFrom([program])
    const priceOf = (name: string) => {
      const event = events.find((each) => each.name === name)
      return [event?.price, event?.priceFrom]
    }
    expect(priceOf('Ballet at the Quarry: Kira')).toEqual(['paid', 85])
    // Its page doesn't show its $49 ticket
    expect(priceOf('Aborn: Boola boorn')).toEqual(['paid', undefined])
  })

  it('is free when the festival tags it Free, or its only ticket is $0', async () => {
    const cheap = structuredClone(program)
    const film = itemNamed(cheap, 'Minotaur')
    film.properties.performances.items[0].content.properties.tickets = {
      items: [{ content: { properties: { price: 0 } } }],
    }
    const events = await eventsFrom([cheap])
    const priceOf = (name: string) =>
      events.find((event) => event.name === name)?.price
    expect(priceOf('Grace Barbé Afro-Kreol')).toBe('free')
    expect(priceOf('Minotaur')).toBe('free')
    // Not tagged Free, but its tickets are $0
    expect(priceOf('Up Late')).toBe('free')
  })

  it("leaves out a session with nowhere to pin, like an online one, or one that's outside Perth", async () => {
    const moved = structuredClone(program)
    const online = itemNamed(moved, 'Minotaur').properties.performances.items[0]
      .content.properties.venues[0]
    online.name = 'Online'
    online.properties = { latitude: null, longitude: null }
    const albany = itemNamed(moved, 'Operation:Orfeo').properties.performances
      .items[0].content.properties.venues[0]
    albany.properties = { latitude: '-35.0228', longitude: '117.8814' }
    const names = (await eventsFrom([moved])).map(({ name }) => name)
    expect(names).not.toContain('Minotaur')
    expect(names).not.toContain('Operation:Orfeo')
  })

  it("leaves out a class or a workshop, like everywhere else, and a link that isn't the festival's", async () => {
    const changed = structuredClone(program)
    itemNamed(changed, 'Minotaur').name = 'Film Criticism Workshop'
    itemNamed(changed, 'Operation:Orfeo').route.path =
      '//example.com/program/season-2027/operationorfeo/'
    const names = (await eventsFrom([changed])).map(({ name }) => name)
    expect(names).not.toContain('Film Criticism Workshop')
    expect(names).not.toContain('Operation:Orfeo')
  })

  it('pages on until it has every event', async () => {
    const [first, ...rest] = program.items
    const full = { total: 101, items: Array(100).fill(first) }
    const last = { total: 101, items: rest.slice(0, 1) }
    const api = fakeApi([full, last])
    await perthFestival(quiet).fetchEvents(api.fetcher)
    expect(api.calls.map(({ url }) => url)).toEqual([
      programUrl(1),
      programUrl(2),
    ])
  })

  it("fails when the API doesn't send a list", async () => {
    await expect(eventsFrom([{ title: 'Not found' }])).rejects.toThrow(
      'sent no program',
    )
    await expect(eventsFrom([])).rejects.toThrow('answered 500 Server Error')
  })

  it("leaves out a hub page that only groups the festival's other events", async () => {
    const names = (await eventsFrom([program])).map(({ name }) => name)
    expect(names).not.toContain('Lotterywest Films')
  })

  it('logs what it left out and why, and its requests and time', async () => {
    const lines: string[] = []
    await perthFestival({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeApi().fetcher)
    const logged = lines.join('\n')
    expect(logged).toContain(
      'Perth Festival listed 12 sessions and 68 open days from 15 events, 79 of them still to come',
    )
    expect(logged).toContain(
      'Perth Festival, open days from the hours on their pages: Grace Barbé Afro-Kreol, Glitch, Kait James, Perth Moves Battle, Up Late',
    )
    expect(logged).toContain(
      'Perth Festival, hub pages, left out: Lotterywest Films',
    )
    expect(logged).toContain(
      'Perth Festival, days but no session times or hours it could read, left out: Karla Bidi, Kwop Ben',
    )
    expect(logged).toContain(
      'Perth Festival, Standby or sold out, left out: The Avalanches (2)',
    )
    expect(logged).toMatch(
      /Perth Festival kept 77 sessions and open days, 5 of them in the next 10 days, and took 1 request in [\d.]+ s/,
    )
  })
})

// Its free gigs, exhibitions and late nights have days and hours on their pages but no sessions
describe('perthFestival, events with hours but no sessions', () => {
  const textOf = (from: Program, name: string) =>
    itemNamed(from, name).properties.performances.items[0].content.properties

  const startsOf = (
    events: Awaited<ReturnType<typeof eventsFrom>>,
    name: string,
  ) =>
    events
      .filter((event) => event.name === name)
      .map(({ start, end }) => [start, end])

  it('starts a free gig when its gates open, on till midnight', async () => {
    const events = await eventsFrom([program])
    expect(
      events.find(({ name }) => name === 'Grace Barbé Afro-Kreol'),
    ).toEqual({
      id: 'perth-festival:grace-barbe-afro-kreol:2027-02-06T17:00',
      kind: 'event',
      name: 'Grace Barbé Afro-Kreol',
      type: 'live music',
      start: '2027-02-06T17:00:00+08:00',
      end: '2027-02-07T00:00:00+08:00',
      endGuessed: true,
      allDay: false,
      venue: 'East Perth Power Station',
      lat: -31.94613,
      lon: 115.88059,
      price: 'free',
      url: 'https://www.perthfestival.com.au/program/season-2027/grace-barbe-afro-kreol',
      source: 'perth-festival',
      credit: 'Events from Perth Festival',
    })
  })

  it('gives an exhibition each day it opens, with its hours, and not its opening night', async () => {
    const glitch = startsOf(await eventsFrom([program]), 'Glitch')
    // Tuesday to Sunday from Fri 5 Feb to Sun 28 Mar, so not the seven Mondays
    expect(glitch).toHaveLength(45)
    expect(glitch.slice(0, 4)).toEqual([
      ['2027-02-05T12:00:00+08:00', '2027-02-05T17:00:00+08:00'],
      ['2027-02-06T12:00:00+08:00', '2027-02-06T17:00:00+08:00'],
      ['2027-02-07T12:00:00+08:00', '2027-02-07T17:00:00+08:00'],
      ['2027-02-09T12:00:00+08:00', '2027-02-09T17:00:00+08:00'],
    ])
    expect(glitch.at(-1)).toEqual([
      '2027-03-28T12:00:00+08:00',
      '2027-03-28T17:00:00+08:00',
    ])
  })

  it('reads two days with an ampersand, and closing after midnight', async () => {
    expect(startsOf(await eventsFrom([program]), 'Up Late')).toEqual([
      ['2027-02-12T23:00:00+08:00', '2027-02-13T01:00:00+08:00'],
      ['2027-02-13T23:00:00+08:00', '2027-02-14T01:00:00+08:00'],
      ['2027-02-19T23:00:00+08:00', '2027-02-20T01:00:00+08:00'],
      ['2027-02-20T23:00:00+08:00', '2027-02-21T01:00:00+08:00'],
      ['2027-02-26T23:00:00+08:00', '2027-02-27T01:00:00+08:00'],
      ['2027-02-27T23:00:00+08:00', '2027-02-28T01:00:00+08:00'],
    ])
  })

  it('counts late as midnight', async () => {
    const kait = startsOf(await eventsFrom([program]), 'Kait James')
    expect(kait).toHaveLength(15)
    expect(kait[0]).toEqual([
      '2027-02-05T17:00:00+08:00',
      '2027-02-06T00:00:00+08:00',
    ])
  })

  it("gives a start with no am or pm the end's, unless that puts it after the end", async () => {
    const changed = structuredClone(program)
    textOf(changed, 'Glitch').datesTextOverride = {
      markup: '<p>5 Feb – 28 Mar<br>Tue – Sun 11 – 4pm</p>',
    }
    const events = await eventsFrom([changed])
    expect(startsOf(events, 'Glitch')[0]).toEqual([
      '2027-02-05T11:00:00+08:00',
      '2027-02-05T16:00:00+08:00',
    ])
    expect(startsOf(events, 'Perth Moves Battle')).toEqual([
      ['2027-02-06T18:00:00+08:00', '2027-02-06T22:00:00+08:00'],
    ])
  })

  it('takes the type and price like a session', async () => {
    const events = await eventsFrom([program])
    const battle = events.find(({ name }) => name === 'Perth Moves Battle')
    expect([battle?.type, battle?.price]).toEqual(['dance', 'free'])
    const glitch = events.find(({ name }) => name === 'Glitch')
    expect([glitch?.type, glitch?.price]).toEqual(['exhibition', 'free'])
  })

  it("leaves out hours it can't read, like from sunset, and days that disagree with the event's", async () => {
    const names = (await eventsFrom([program])).map(({ name }) => name)
    // Sunset to midnight
    expect(names).not.toContain('Kwop Ben')
    // The page says 5 to 28 Feb, but its days in the API are only 5 Feb
    expect(names).not.toContain('Karla Bidi')
  })

  it('leaves out a run of days with more on it than one set of hours', async () => {
    const changed = structuredClone(program)
    textOf(changed, 'Glitch').datesTextOverride = {
      markup: '<p>5 Feb – 28 Mar<br>Mon – Fri 10am – 5pm<br>Sun 12 – 4pm</p>',
    }
    const names = (await eventsFrom([changed])).map(({ name }) => name)
    expect(names).not.toContain('Glitch')
    // A single day's notes, like when the battle starts, don't change its hours
    expect(names).toContain('Perth Moves Battle')
  })
})
