import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { perthMidnight } from '../src/perth-time.ts'
import {
  CREDIT,
  type Session,
  VENUE_MAP_URL,
  countIn,
  fringeWorld,
  minutesOf,
  sessionsIn,
  sessionsUrl,
  startOf,
  toEvent,
  typeOf,
  venueOf,
  venuesIn,
  windowDays,
} from './fringe-world.ts'

// Saved from the site on 7 Dec 2026 and trimmed. The sessions are nine real cards from the View
// Sessions list for 21 and 22 Jan 2027, without their pictures, and the map is ten of its venues.
const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/fringe-world/${name}.html`, import.meta.url),
    'utf8',
  )
const sessionsPage = fixture('sessions')
const venueMap = fixture('venue-map')

const show = (slug: string) => `https://fringeworld.com.au/whats-on/${slug}`

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: '2217903',
    day: '2027-01-21',
    time: '8:40pm',
    genre: 'Comedy',
    length: '50 min',
    name: 'Full Blown Irish',
    venue: 'Be Merry Comedy Club at Be Merry',
    url: show('full-blown-irish-fw2027'),
    soldOut: false,
    ...overrides,
  }
}

const beMerry = { name: 'Be Merry', lat: -31.94877, lon: 115.85789 }

describe('sessionsIn', () => {
  it("reads each session's day, time, length, genre, show and venue, in the list's order", () => {
    const sessions = sessionsIn(sessionsPage)
    expect(sessions).toHaveLength(9)
    expect(sessions[1]).toEqual(session())
    expect(sessions[5]).toEqual({
      id: '2226650',
      day: '2027-01-22',
      time: '10:00am',
      genre: "Children's Events",
      length: '60 min',
      name: 'Mojo & Jimmy: The Totally Awesome Magic Show',
      venue: 'Main Auditorium at Subiaco Arts Centre',
      url: show('mojo-jimmy-the-totally-awesome-magic-show-fw2027'),
      soldOut: false,
    })
  })

  it('reads a venue that has no space in it, and a venue with an @ and brackets', () => {
    const venues = sessionsIn(sessionsPage).map(({ venue }) => venue)
    expect(venues).toContain('Northbridge Piazza')
    expect(venues).toContain(
      'George Room at MC Hub @ Chelsea Social Bar/Restaurant (Murray St, CBD)',
    )
  })

  it('marks a sold out session', () => {
    const soldOut = sessionsIn(sessionsPage).filter((found) => found.soldOut)
    expect(soldOut.map(({ name }) => name)).toEqual(['Cakes and Canes'])
  })

  it("skips a card that doesn't link to one of the site's own session pages", () => {
    const html = sessionsPage.replace(
      'href="/whats-on/full-blown-irish-fw2027/sessions/2217903"',
      'href="https://example.com/whats-on/full-blown-irish-fw2027/sessions/2217903"',
    )
    const names = sessionsIn(html).map(({ name }) => name)
    expect(names).toHaveLength(8)
    expect(names).not.toContain('Full Blown Irish')
  })
})

describe('countIn', () => {
  it('reads how many sessions the days have in all', () => {
    expect(countIn(sessionsPage)).toBe(9)
    expect(
      countIn('<strong class="count">Showing 4114 sessions</strong>'),
    ).toBe(4114)
  })

  it("fails on a page that doesn't say, since that's a page it can't read", () => {
    expect(() => countIn('<main>Something went wrong</main>')).toThrow()
  })
})

describe('venuesIn', () => {
  it("reads each venue's name and point off the map", () => {
    const venues = venuesIn(venueMap)
    expect(venues).toHaveLength(10)
    expect(venues).toContainEqual({
      name: "Lamont's Bishops House",
      lat: -31.95427,
      lon: 115.8514,
    })
    expect(venues).toContainEqual({
      name: 'Northbridge Piazza',
      lat: -31.94773,
      lon: 115.85725,
    })
  })
})

describe('venueOf', () => {
  const venues = venuesIn(venueMap)

  it('finds the venue a space is at, or the venue on its own', () => {
    expect(venueOf('Big Top at The Pleasure Garden', venues)?.name).toBe(
      'The Pleasure Garden',
    )
    expect(venueOf('Northbridge Piazza', venues)?.name).toBe(
      'Northbridge Piazza',
    )
    expect(
      venueOf(
        'George Room at MC Hub @ Chelsea Social Bar/Restaurant (Murray St, CBD)',
        venues,
      )?.name,
    ).toBe('MC Hub @ Chelsea Social Bar/Restaurant (Murray St, CBD)')
  })

  it("doesn't match a venue's name that's only part of another one", () => {
    expect(venueOf('The Pleasure Garden Bar', venues)).toBeUndefined()
    expect(venueOf('Stage at Be Merry Northbridge', venues)).toBeUndefined()
  })
})

describe('typeOf', () => {
  it("goes by the festival's genre", () => {
    expect(typeOf(session())).toBe('comedy')
    expect(typeOf(session({ genre: "Children's Events" }))).toBe('kids')
    expect(
      typeOf(session({ genre: 'Circus', name: 'Return of the GODZ' })),
    ).toBe('theatre')
    expect(
      typeOf(session({ genre: 'Dance & Physical Theatre', name: 'Mná Bound' })),
    ).toBe('dance')
  })

  it('lets the name say when a music show is a musical, or an art show is a film', () => {
    const music = { genre: 'Music & Musicals' }
    expect(typeOf(session({ ...music, name: 'Good Girls Go To Hell' }))).toBe(
      'live music',
    )
    expect(
      typeOf(session({ ...music, name: 'Bridezilla - A Musical Rom-Com' })),
    ).toBe('theatre')
    expect(
      typeOf(
        session({
          ...music,
          name: "Movin' Melvin Brown Presents: Legends of Soul Tour",
        }),
      ),
    ).toBe('live music')
    const art = { genre: 'Visual Arts & Film' }
    expect(typeOf(session({ ...art, name: 'LIGHTBOX27' }))).toBe('exhibition')
    expect(typeOf(session({ ...art, name: '12 FILMS HEART' }))).toBe('film')
  })

  it("leaves it off when neither the genre nor the name says, like a community event's", () => {
    const community = { genre: 'Community & Special Events' }
    expect(typeOf(session({ ...community, name: 'Disco Bingo' }))).toBe(
      undefined,
    )
    expect(typeOf(session({ ...community, name: 'Yagan Square Dance' }))).toBe(
      'dance',
    )
  })
})

describe('startOf', () => {
  it("puts the list's time on its day, on Perth's clock", () => {
    expect(startOf(session())?.toISOString()).toBe('2027-01-21T12:40:00.000Z')
    expect(startOf(session({ time: '12:00pm' }))?.toISOString()).toBe(
      '2027-01-21T04:00:00.000Z',
    )
    expect(startOf(session({ time: '12:30am' }))?.toISOString()).toBe(
      '2027-01-20T16:30:00.000Z',
    )
  })

  it("has no start when the time isn't one it can read", () => {
    expect(startOf(session({ time: 'Various times' }))).toBeUndefined()
  })
})

describe('minutesOf', () => {
  it('reads minutes, hours or both', () => {
    expect(minutesOf('50 min')).toBe(50)
    expect(minutesOf('4 hr')).toBe(240)
    expect(minutesOf('2 hr 30 min')).toBe(150)
    expect(minutesOf('')).toBeUndefined()
    expect(minutesOf('Ongoing')).toBeUndefined()
  })
})

describe('toEvent', () => {
  it('makes the session an event at its venue, linking back to the show', () => {
    expect(toEvent(session(), beMerry)).toEqual({
      id: 'fringe-world:2217903',
      kind: 'event',
      name: 'Full Blown Irish',
      type: 'comedy',
      start: '2027-01-21T20:40:00+08:00',
      end: '2027-01-21T21:30:00+08:00',
      allDay: false,
      venue: 'Be Merry',
      lat: -31.94877,
      lon: 115.85789,
      price: 'unknown',
      url: show('full-blown-irish-fw2027'),
      source: 'fringe-world',
      credit: CREDIT,
    })
  })

  it('runs past midnight when its length takes it there', () => {
    const late = toEvent(
      session({ time: '9:00pm', length: '6 hr', name: 'LIGHTBOX27' }),
      beMerry,
    )
    expect(late?.end).toBe('2027-01-22T03:00:00+08:00')
  })

  it("counts as on until midnight when the length isn't one it can read", () => {
    const event = toEvent(session({ length: '' }), beMerry)
    expect(event?.end).toBe('2027-01-22T00:00:00+08:00')
    expect(event?.endGuessed).toBe(true)
  })

  it('does not mark a session with a readable length as guessed', () => {
    expect(toEvent(session({ length: '50 min' }), beMerry)).not.toHaveProperty(
      'endGuessed',
    )
  })

  it("leaves out a session whose time it can't read", () => {
    expect(toEvent(session({ time: '' }), beMerry)).toBeUndefined()
  })
})

describe('windowDays and sessionsUrl', () => {
  it("asks for today and the next 7 days on Perth's calendar, which reaches next weekend from a Sunday", () => {
    // 11:30 pm on Saturday 23 Jan in UTC is already Sunday the 24th in Perth
    const days = windowDays(new Date('2027-01-23T23:30:00Z'))
    expect(days).toEqual([
      '2027-01-24',
      '2027-01-25',
      '2027-01-26',
      '2027-01-27',
      '2027-01-28',
      '2027-01-29',
      '2027-01-30',
      '2027-01-31',
    ])
  })

  it("uses the list's own date filter, with a page number after the first", () => {
    const days = ['2027-01-21', '2027-01-22']
    expect(sessionsUrl(days, 1)).toBe(
      'https://fringeworld.com.au/whats-on/sessions?dates%5B%5D=2027-01-21&dates%5B%5D=2027-01-22',
    )
    expect(sessionsUrl(days, 2)).toBe(
      'https://fringeworld.com.au/whats-on/sessions?dates%5B%5D=2027-01-21&dates%5B%5D=2027-01-22&page=2',
    )
  })
})

describe('fringeWorld', () => {
  // The fixture's sessions are on 21 and 22 Jan, so the run happens on the 21st
  const now = new Date(perthMidnight(2027, 1, 21).getTime() + 12 * 3600 * 1000)
  const quiet = { pauseMs: 0, log: () => {}, now }

  function fakeSite(pages: string[], map = venueMap) {
    const calls: { url: string; headers: Headers }[] = []
    let inFlight = 0
    let mostInFlight = 0
    const fetcher = async (url: string, init?: RequestInit) => {
      calls.push({ url, headers: new Headers(init?.headers) })
      inFlight += 1
      mostInFlight = Math.max(mostInFlight, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 1))
      inFlight -= 1
      if (url === VENUE_MAP_URL) return new Response(map)
      const page = Number(new URL(url).searchParams.get('page') ?? 1)
      const html = pages[page - 1]
      return html ? new Response(html) : new Response('', { status: 404 })
    }
    return { calls, fetcher, mostInFlight: () => mostInFlight }
  }

  it("lists the window's sessions, then reads the venue map, one request at a time", async () => {
    const site = fakeSite([sessionsPage])
    const events = await fringeWorld(quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ url }) => url)).toEqual([
      sessionsUrl(windowDays(now), 1),
      VENUE_MAP_URL,
    ])
    expect(site.calls[0].headers.get('User-Agent')).toContain(
      'github.com/mangomaza/out-and-about',
    )
    expect(site.mostInFlight()).toBe(1)
    expect(events.map(({ name }) => name)).toEqual([
      'Full Blown Irish',
      'LIGHTBOX27',
      'Return of the GODZ',
      'The Big Naked Variety Show',
      'Mojo & Jimmy: The Totally Awesome Magic Show',
      'Josh Staley: Wacky Wizardry Goes Wrong',
    ])
  })

  it('leaves out sold out sessions, workshops and Busselton, and logs why', async () => {
    const lines: string[] = []
    const site = fakeSite([sessionsPage])
    const events = await fringeWorld({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)
    const names = events.map(({ name }) => name)
    expect(names).not.toContain('Cakes and Canes')
    expect(names).not.toContain('The Dooley Don Art Workshop with Jane Ryan')
    expect(names).not.toContain('Disco Bingo')
    expect(lines).toContain(
      'Not outings, left out: The Dooley Don Art Workshop with Jane Ryan (1)',
    )
    expect(lines).toContain('Sold out, left out: 1')
    expect(lines).toContain(
      'Outside Perth, left out: Shelter Brewing Co. Busselton (1)',
    )
  })

  it("names the venues the map doesn't have and leaves their sessions out", async () => {
    const lines: string[] = []
    const withoutBeMerry = venueMap.replace(/title="Be Merry"/, 'title=""')
    const site = fakeSite([sessionsPage], withoutBeMerry)
    const events = await fringeWorld({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)
    expect(events.map(({ name }) => name)).not.toContain('Full Blown Irish')
    expect(lines).toContain(
      "At venues the map doesn't have, left out: Be Merry Comedy Club at Be Merry (1)",
    )
  })

  it('asks for the next page until it has every session the count says', async () => {
    const counted = sessionsPage.replace(
      'Showing 9 sessions',
      'Showing 18 sessions',
    )
    const site = fakeSite([counted, counted])
    const events = await fringeWorld(quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ url }) => url)).toEqual([
      sessionsUrl(windowDays(now), 1),
      sessionsUrl(windowDays(now), 2),
      VENUE_MAP_URL,
    ])
    expect(events).toHaveLength(12)
  })

  it('stops at 60 pages a run', async () => {
    const endless = sessionsPage.replace(
      'Showing 9 sessions',
      'Showing 9000 sessions',
    )
    const site = fakeSite(Array.from({ length: 100 }, () => endless))
    await fringeWorld(quiet).fetchEvents(site.fetcher)
    expect(site.calls).toHaveLength(60 + 1)
  })

  it('makes one request and keeps nothing when the days have no sessions, like outside the festival', async () => {
    const empty =
      '<main id="main"><div class="repel"><strong class="count">Showing 0 sessions</strong></div></main>'
    const site = fakeSite([empty])
    const events = await fringeWorld(quiet).fetchEvents(site.fetcher)
    expect(events).toEqual([])
    expect(site.calls).toHaveLength(1)
  })

  it("fails the run when the list comes back as something it can't read, so the deploy warns", async () => {
    const site = fakeSite(['<main>Under maintenance</main>'])
    await expect(fringeWorld(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      'sent a sessions page with no count',
    )
  })

  it('fails the run when the venue map has no venues it can read', async () => {
    const site = fakeSite([sessionsPage], '<main>Map coming soon</main>')
    await expect(fringeWorld(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      'sent a venue map with no venues',
    )
  })

  it('fails the run when the site does', async () => {
    const site = fakeSite([])
    await expect(fringeWorld(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      'answered 404',
    )
  })
})
