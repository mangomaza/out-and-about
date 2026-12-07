import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  astorTheatre,
  lyricsUnderground,
  metroCity,
  racArena,
  readAstorList,
  readLyricsEvents,
  readMetroEvents,
  readRacCards,
  readRacEvent,
  showType,
} from './gig-venues.ts'

// Saved from each venue's site on 7 Dec 2026 and cut to what the readers use. RAC Arena's are the
// what's on page's script with the list call's nonce, the cards the list call sent back and each
// event page's header and timings. The Astor's is its first eight dates without the blurbs and
// maps. Lyric's and Metro City's are the events in the data their pages carry, without the
// blurbs, artwork or the venue's phone and email.
const fixture = (path: string) =>
  readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8')

const USER_AGENT = 'out-and-about (https://github.com/mangomaza/out-and-about)'

interface Call {
  url: string
  method: string
  headers: Headers
  body?: string
}

// A site answering from the fixtures, with anything else not found. A POST is answered by its URL
// with "POST " in front.
function fakeSite(pages: Record<string, string>) {
  const calls: Call[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({
      url,
      method,
      headers: new Headers(init?.headers),
      ...(typeof init?.body === 'string' && { body: init.body }),
    })
    const page = pages[method === 'POST' ? `POST ${url}` : url]
    return page === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(page, { headers: { 'Content-Type': 'text/html' } })
  }
  return { calls, fetcher, urls: () => calls.map(({ url }) => url) }
}

const on7Dec = new Date('2026-12-07T20:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

// A venue that gives no end ends up at midnight, which the reader marks as a guess
const endGuess = (end: string) =>
  end.endsWith('T00:00:00+08:00') ? { endGuessed: true } : {}

describe('showType', () => {
  it("doesn't take a show's tour for a tour you go on", () => {
    expect(showType('Joost Klein – World Tour')).toBeUndefined()
    expect(showType('Peaches - No Lube So Rude Tour', 'live music')).toBe(
      'live music',
    )
    expect(
      showType("Amber Lawrence 'Cowgirl to Me' Tour", undefined, 'live music'),
    ).toBe('live music')
  })

  it('goes by what the venue says first, then the name, then the hint', () => {
    expect(showType('Gabriel Iglesias', 'comedy')).toBe('comedy')
    expect(showType('Christmas Concert', undefined, 'kids')).toBe('live music')
    expect(
      showType('Some Like It Yacht NYE Party', undefined, 'live music'),
    ).toBe('live music')
  })
})

describe('RAC Arena', () => {
  const SITE = 'https://www.racarena.com.au'
  const AJAX = `${SITE}/wp-admin/admin-ajax.php`
  const page = (slug: string) => `${SITE}/whats-on/${slug}/`
  const SLUGS = [
    'gabriel-iglesias',
    'wwe-friday-night-smackdown',
    'wwe-wrestlepalooza',
    'wwe-monday-night-raw',
    'perth-wildcats-vs-melbourne-united-2',
    'asap-rocky',
  ]
  const PAGES: Record<string, string> = {
    [`${SITE}/whats-on/`]: fixture('rac-arena/whats-on.html'),
    [`POST ${AJAX}`]: fixture('rac-arena/list.html'),
    ...Object.fromEntries(
      SLUGS.map((slug) => [page(slug), fixture(`rac-arena/${slug}.html`)]),
    ),
  }
  const VENUE = { venue: 'RAC Arena', lat: -31.94823, lon: 115.85207 }
  const night = (
    id: string,
    name: string,
    slug: string,
    start: string,
    end: string,
    type: string,
  ) => ({
    id: `rac-arena:${id}`,
    kind: 'event',
    name,
    type,
    start,
    end,
    ...endGuess(end),
    allDay: false,
    ...VENUE,
    price: 'paid',
    url: page(slug),
    source: 'rac-arena',
    credit: 'Events from RAC Arena',
  })

  it("reads the cards from the page's own list call", () => {
    const cards = readRacCards(fixture('rac-arena/list.html'))
    expect(cards).toHaveLength(9)
    expect(cards[4]).toEqual({
      url: page('perth-wildcats-vs-melbourne-united-2'),
      name: 'Ignite Cup – Perth Wildcats vs Melbourne United',
      firstDay: '2026-12-16',
      lastDay: '2026-12-16',
      tag: 'TICKETS ON SALE NOW',
    })
    // The United Cup runs over six days
    expect(cards[7]).toMatchObject({
      name: 'United Cup',
      firstDay: '2027-01-01',
      lastDay: '2027-01-06',
    })
  })

  it('reads the category, audience and timings from an event page', () => {
    expect(
      readRacEvent(
        fixture('rac-arena/perth-wildcats-vs-melbourne-united-2.html'),
      ),
    ).toEqual({
      id: '3022',
      categories: ['sport', 'family'],
      audience: 'All Ages',
      start: '6:30pm',
      doors: '5:30pm',
      end: '8:30pm',
    })
    expect(readRacEvent(fixture('rac-arena/gabriel-iglesias.html'))).toEqual({
      id: '1276',
      categories: ['comedy'],
      audience: 'All Ages',
      start: '8:00pm',
      doors: '7:00pm',
    })
    // The WWE nights only have their doors so far
    expect(readRacEvent(fixture('rac-arena/wwe-wrestlepalooza.html'))).toEqual({
      id: '2795',
      categories: ['sport', 'family'],
      audience: 'All Ages',
      doors: '6:00pm',
    })
  })

  it("gets the nonce from the what's on page, posts the list call, then fetches each page in the window", async () => {
    const site = fakeSite(PAGES)
    const events = await racArena(quiet).fetchEvents(site.fetcher)

    expect(site.urls()).toEqual([`${SITE}/whats-on/`, AJAX, ...SLUGS.map(page)])
    expect(site.calls[1]).toMatchObject({
      method: 'POST',
      body: 'action=load_all_events&security=227fcaeded&type=',
    })
    for (const { headers } of site.calls) {
      expect(headers.get('User-Agent')).toBe(USER_AGENT)
    }
    expect(events).toEqual([
      night(
        '1276',
        'Gabriel Iglesias',
        'gabriel-iglesias',
        '2026-12-08T20:00:00+08:00',
        '2026-12-09T00:00:00+08:00',
        'comedy',
      ),
      night(
        '2794',
        'WWE Friday Night SmackDown',
        'wwe-friday-night-smackdown',
        '2026-12-11T17:00:00+08:00',
        '2026-12-12T00:00:00+08:00',
        'sport',
      ),
      night(
        '2795',
        'WWE Wrestlepalooza: Perth',
        'wwe-wrestlepalooza',
        '2026-12-12T18:00:00+08:00',
        '2026-12-13T00:00:00+08:00',
        'sport',
      ),
      night(
        '2798',
        'WWE Monday Night RAW',
        'wwe-monday-night-raw',
        '2026-12-14T17:00:00+08:00',
        '2026-12-15T00:00:00+08:00',
        'sport',
      ),
      night(
        '3022',
        'Ignite Cup – Perth Wildcats vs Melbourne United',
        'perth-wildcats-vs-melbourne-united-2',
        '2026-12-16T18:30:00+08:00',
        '2026-12-16T20:30:00+08:00',
        'sport',
      ),
      night(
        '4448',
        'A$AP Rocky',
        'asap-rocky',
        '2026-12-17T20:00:00+08:00',
        '2026-12-18T00:00:00+08:00',
        'live music',
      ),
    ])
  })

  it('leaves out a sold out night without fetching its page, and logs it', async () => {
    const lines: string[] = []
    const soldOut = {
      ...PAGES,
      [`POST ${AJAX}`]: fixture('rac-arena/list.html').replace(
        'TICKETS ON SALE NOW',
        'SOLD OUT',
      ),
    }
    const site = fakeSite(soldOut)
    const events = await racArena({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)
    expect(site.urls()).not.toContain(page('gabriel-iglesias'))
    expect(events.map(({ name }) => name)).not.toContain('Gabriel Iglesias')
    expect(lines).toContain(
      'RAC Arena, sold out or called off, left out: Gabriel Iglesias',
    )
  })

  it('leaves out a run of days and a night with no times at all, and logs them', async () => {
    const lines: string[] = []
    const noTimes = {
      ...PAGES,
      [`POST ${AJAX}`]: fixture('rac-arena/list.html').replace(
        '19 Dec <span',
        '15 Dec - 19 Dec <span',
      ),
      [page('asap-rocky')]: fixture('rac-arena/asap-rocky.html').replace(
        /\d:\d{2}pm/g,
        'TBC',
      ),
    }
    const site = fakeSite(noTimes)
    const events = await racArena({
      ...quiet,
      now: new Date('2026-12-13T09:00:00+08:00'),
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)

    expect(events.map(({ name }) => name)).toEqual([
      'WWE Monday Night RAW',
      'Ignite Cup – Perth Wildcats vs Melbourne United',
    ])
    expect(lines).toContain(
      'RAC Arena, on several days, left out: WASO’s Lotterywest Christmas Spectacular',
    )
    expect(lines).toContain('RAC Arena, no set times, left out: A$AP Rocky')
  })

  it('counts an 18+ night as adults only', async () => {
    const adults = {
      ...PAGES,
      [page('asap-rocky')]: fixture('rac-arena/asap-rocky.html').replace(
        'All Ages',
        '18+',
      ),
    }
    const events = await racArena(quiet).fetchEvents(fakeSite(adults).fetcher)
    expect(events.find(({ name }) => name === 'A$AP Rocky')).toMatchObject({
      adultsOnly: true,
    })
    expect(
      events.find(({ name }) => name === 'Gabriel Iglesias'),
    ).not.toHaveProperty('adultsOnly')
  })

  it('fails when the page has no nonce for the list call', async () => {
    const site = fakeSite({ ...PAGES, [`${SITE}/whats-on/`]: '<html></html>' })
    await expect(racArena(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      /no nonce/,
    )
  })
})

describe('Astor Theatre', () => {
  const LIST = 'https://astortheatreperth.com/event/'
  const event = (slug: string, name: string, start: string, end: string) => ({
    id: `astor-theatre:${slug}`,
    kind: 'event',
    name,
    start,
    end,
    ...endGuess(end),
    allDay: false,
    venue: 'Astor Theatre',
    lat: -31.93409,
    lon: 115.8721,
    price: 'paid',
    url: `https://astortheatreperth.com/events/${slug}/`,
    source: 'astor-theatre',
    credit: 'Events from the Astor Theatre',
  })

  it('reads the day, the doors and the show times from the list', () => {
    const shows = readAstorList(fixture('astor-theatre/event.html'))
    expect(shows).toHaveLength(8)
    expect(shows[0]).toEqual({
      slug: 'joost-klein-world-tour',
      url: 'https://astortheatreperth.com/events/joost-klein-world-tour/',
      name: 'Joost Klein – World Tour',
      day: '2026-12-08',
      doors: '7:30PM',
      from: '8:00PM',
      to: '10:45PM',
      tickets: true,
    })
    // Paleface Swiss doesn't have an end yet
    expect(shows[6]).toMatchObject({
      name: 'PALEFACE SWISS',
      day: '2027-01-27',
      from: '7:30PM',
      to: 'TBC',
    })
  })

  it('makes a night for each show in the next 10 days from one request', async () => {
    const site = fakeSite({ [LIST]: fixture('astor-theatre/event.html') })
    const events = await astorTheatre(quiet).fetchEvents(site.fetcher)

    expect(site.urls()).toEqual([LIST])
    expect(site.calls[0].headers.get('User-Agent')).toBe(USER_AGENT)
    expect(events).toEqual([
      event(
        'joost-klein-world-tour',
        'Joost Klein – World Tour',
        '2026-12-08T20:00:00+08:00',
        '2026-12-08T22:45:00+08:00',
      ),
      event(
        'im-grand-mam-happy-campers',
        'I’m Grand Mam – Happy Campers',
        '2026-12-10T19:30:00+08:00',
        '2026-12-10T21:15:00+08:00',
      ),
      event(
        'cat-power-the-greatest-on-tour',
        'Cat Power – The Greatest On Tour',
        '2026-12-11T20:00:00+08:00',
        '2026-12-11T21:30:00+08:00',
      ),
      event(
        'paul-chowdhry-ai-artificial-indian',
        'Paul Chowdhry – AI: Artificial Indian',
        '2026-12-15T19:00:00+08:00',
        '2026-12-15T21:00:00+08:00',
      ),
    ])
  })

  it('runs a show with no end yet until midnight', async () => {
    const site = fakeSite({ [LIST]: fixture('astor-theatre/event.html') })
    const events = await astorTheatre({
      ...quiet,
      now: new Date('2027-01-20T09:00:00+08:00'),
    }).fetchEvents(site.fetcher)
    expect(events.find(({ name }) => name === 'PALEFACE SWISS')).toMatchObject({
      start: '2027-01-27T19:30:00+08:00',
      end: '2027-01-28T00:00:00+08:00',
      endGuessed: true,
    })
  })

  it('does not mark a show that has an end as guessed', async () => {
    const site = fakeSite({ [LIST]: fixture('astor-theatre/event.html') })
    const events = await astorTheatre(quiet).fetchEvents(site.fetcher)
    expect(events[0]).not.toHaveProperty('endGuessed')
  })

  it('fails on a page with no shows on it', async () => {
    const site = fakeSite({ [LIST]: '<html></html>' })
    await expect(astorTheatre(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      /no shows/,
    )
  })
})

describe("Lyric's Underground", () => {
  const PAGE = 'https://www.lyriclane.com.au/lyrics-underground'
  const gig = (
    id: string,
    name: string,
    start: string,
    end: string,
    downstairs: boolean,
  ) => ({
    id: `lyrics-underground:${id}`,
    kind: 'event',
    name,
    type: 'live music',
    start,
    end,
    ...endGuess(end),
    allDay: false,
    venue: downstairs ? "Lyric's Underground" : "Lyric's Bar",
    lat: -31.93015,
    lon: 115.89271,
    price: downstairs ? 'paid' : 'free',
    url: PAGE,
    source: 'lyrics-underground',
    credit: "Events from Lyric's Underground",
  })

  it('reads each event from the data in the Wix page', () => {
    const events = readLyricsEvents(
      fixture('lyrics-underground/lyrics-underground.html'),
    )
    expect(events).toHaveLength(11)
    expect(events[1]).toEqual({
      id: '10afb023-e732-420d-ab94-487503106dbc',
      name: 'Live in the Laneway - Furniture',
      venue: "Lyric's Bar",
      start: new Date('2026-12-11T19:00:00+08:00'),
      description: 'Free Entry ~ Live Music ~ Ground Floor',
      tickets: false,
    })
    expect(events[0]).toMatchObject({
      venue: "Lyric's Underground",
      tickets: true,
    })
  })

  it('makes a gig for each one in the next 10 days, free in the laneway and paid downstairs', async () => {
    const site = fakeSite({
      [PAGE]: fixture('lyrics-underground/lyrics-underground.html'),
    })
    const events = await lyricsUnderground(quiet).fetchEvents(site.fetcher)

    expect(site.urls()).toEqual([PAGE])
    expect(site.calls[0].headers.get('User-Agent')).toBe(USER_AGENT)
    expect(events).toEqual([
      gig(
        '860f1f0d-da98-45ac-9a75-38665852abb8',
        'Mike Burns and the New Smile Band',
        '2026-12-10T19:00:00+08:00',
        '2026-12-11T00:00:00+08:00',
        true,
      ),
      gig(
        '10afb023-e732-420d-ab94-487503106dbc',
        'Live in the Laneway - Furniture',
        '2026-12-11T19:00:00+08:00',
        '2026-12-12T00:00:00+08:00',
        false,
      ),
      gig(
        '09678e1f-cf85-466b-9d02-82b3d1119c9a',
        'The Broken Pokers Irish Big Band - Christmas Concert',
        '2026-12-11T19:00:00+08:00',
        '2026-12-12T00:00:00+08:00',
        true,
      ),
      gig(
        '0852343e-4b57-472e-85a0-e37f7e4dc6b2',
        'Live in the Laneway - Klang',
        '2026-12-12T19:00:00+08:00',
        '2026-12-13T00:00:00+08:00',
        false,
      ),
      gig(
        '1878e12d-d1b4-4195-8c7b-a18238c0aff5',
        'Jason Ayres “River You Cry” Anniversary with special guest Neshama',
        '2026-12-12T19:30:00+08:00',
        '2026-12-13T00:00:00+08:00',
        true,
      ),
      gig(
        'fd5cb7c3-8b00-4035-9483-2ba4e6d930b4',
        'Gina Williams-Ghouse and Band',
        '2026-12-13T17:00:00+08:00',
        '2026-12-14T00:00:00+08:00',
        true,
      ),
      gig(
        '5a4ccf7e-540a-4f93-95d9-56d21b6f3710',
        'A Swinging Sinatra & Basie Christmas with the Jordan Boase Octet',
        '2026-12-16T19:00:00+08:00',
        '2026-12-17T00:00:00+08:00',
        true,
      ),
    ])
  })

  it('leaves out a sold out gig and logs it', async () => {
    const lines: string[] = []
    const site = fakeSite({
      [PAGE]: fixture('lyrics-underground/lyrics-underground.html'),
    })
    const events = await lyricsUnderground({
      ...quiet,
      now: new Date('2026-12-15T09:00:00+08:00'),
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)
    expect(events.map(({ name }) => name)).not.toContain(
      '~SOLD OUT~ A Night Of Weller in The Cellar" feat The Eton Rifles',
    )
    expect(lines).toContain(
      `Lyric's Underground, sold out, left out: ~SOLD OUT~ A Night Of Weller in The Cellar" feat The Eton Rifles`,
    )
  })

  it('fails on a page without the events data', async () => {
    const site = fakeSite({ [PAGE]: '<html></html>' })
    await expect(
      lyricsUnderground(quiet).fetchEvents(site.fetcher),
    ).rejects.toThrow(/no events data/)
  })
})

describe('Metro City', () => {
  const PAGE = 'https://metroconcertclub.com/events'
  const VENUE = { venue: 'Metro City', lat: -31.94739, lon: 115.85337 }

  it('reads each event from the data in the page', () => {
    const events = readMetroEvents(fixture('metro-city/events.html'))
    expect(events).toHaveLength(8)
    expect(events[0]).toEqual({
      id: 120006,
      artistName: 'SUBTRONICS - OFFICIAL AFTER PARTY',
      slug: 'subtronics-official-after-party-2026-12-11',
      genre: 'Electronic Music',
      eventDate: 1797001200000,
      doorsOpen: '',
      megatixUrl:
        'https://megatix.com.au/events/subtronics-official-after-party',
      isSoldOut: false,
      isPublished: true,
    })
  })

  it('makes an 18+ night for each one in the next 10 days, with no type for a club night', async () => {
    const site = fakeSite({ [PAGE]: fixture('metro-city/events.html') })
    const events = await metroCity(quiet).fetchEvents(site.fetcher)

    expect(site.urls()).toEqual([PAGE])
    expect(site.calls[0].headers.get('User-Agent')).toBe(USER_AGENT)
    expect(events).toEqual([
      {
        id: 'metro-city:120006',
        kind: 'event',
        name: 'SUBTRONICS - OFFICIAL AFTER PARTY',
        start: '2026-12-11T23:00:00+08:00',
        end: '2026-12-12T00:00:00+08:00',
        endGuessed: true,
        allDay: false,
        adultsOnly: true,
        ...VENUE,
        price: 'paid',
        url: `${PAGE}/subtronics-official-after-party-2026-12-11`,
        source: 'metro-city',
        credit: 'Events from Metro City',
      },
    ])
  })

  it('only calls it live music when the listing says it is a gig', async () => {
    const site = fakeSite({ [PAGE]: fixture('metro-city/events.html') })
    const events = await metroCity({
      ...quiet,
      now: new Date('2026-12-24T12:00:00+08:00'),
    }).fetchEvents(site.fetcher)
    expect(events.map(({ name, type }) => [name, type])).toEqual([
      ['Netsky | Boxing Day 2026 - Perth', undefined],
      ['Nepathya Live In Perth', 'live music'],
      ['Bombay Velvet Perth: NYE 2027 Countdown Party', undefined],
      ['Afrojamz: Good Times Gathering — Perth Edition', undefined],
    ])
    expect(events.every(({ adultsOnly }) => adultsOnly)).toBe(true)
  })

  it('types comedy and fight nights from their genre', async () => {
    const page = fixture('metro-city/events.html')
      .replace('"genre": "Drum & Bass"', '"genre": "Comedy"')
      .replace('"genre": "Rock"', '"genre": "Fight Night"')
    const events = await metroCity({
      ...quiet,
      now: new Date('2026-12-24T12:00:00+08:00'),
    }).fetchEvents(fakeSite({ [PAGE]: page }).fetcher)
    expect(events.slice(0, 2).map(({ type }) => type)).toEqual([
      'comedy',
      'sport',
    ])
  })

  it('leaves out a sold out or unpublished night and logs it', async () => {
    const lines: string[] = []
    const page = fixture('metro-city/events.html').replace(
      '"isSoldOut": false',
      '"isSoldOut": true',
    )
    const events = await metroCity({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite({ [PAGE]: page }).fetcher)
    expect(events).toEqual([])
    expect(lines).toContain(
      'Metro City, sold out or not published, left out: SUBTRONICS - OFFICIAL AFTER PARTY',
    )
  })

  it('fails on a page without the events data', async () => {
    const site = fakeSite({ [PAGE]: '<html></html>' })
    await expect(metroCity(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      /no events data/,
    )
  })
})
