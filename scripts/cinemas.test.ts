import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { communityCinemas, lunaOutdoor, rooftopMovies } from './cinemas.ts'

// Saved on 7 Dec 2026 and cut to the nights up to 18 Dec and what the readers use: each Community
// Cinemas venue page's tiles with their links, titles and runtimes, Luna Outdoor's Next.js data
// with each film's title, slug and length and each session's screen, time and status, and Rooftop
// Movies' what's on cards with the film pages for the four nights that weren't sold out
const fixture = (path: string) =>
  readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8')

const USER_AGENT = 'out-and-about (https://github.com/mangomaza/out-and-about)'
const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

// Answers each address with its saved page, and anything else with a 404
function fakeSite(pages: Record<string, string>) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    const page = pages[url]
    return page === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(page)
  }
  return { calls, fetcher }
}

function logged() {
  const lines: string[] = []
  return { lines, log: (line: string) => lines.push(line) }
}

const VENUES = ['bassendean', 'burswood', 'joondalup', 'murdoch']
const venuePage = (venue: string) => `https://communitycinemas.com.au/${venue}/`
const communityPages = (changes: Record<string, string> = {}) =>
  Object.fromEntries(
    VENUES.map((venue) => [
      venuePage(venue),
      changes[venue] ?? fixture(`community-cinemas/${venue}.html`),
    ]),
  )
const session = (slug: string) =>
  `https://communitycinemas.com.au/session/${slug}/`

describe('communityCinemas', () => {
  it("reads each venue's page in turn, as the app", async () => {
    const site = fakeSite(communityPages())
    await communityCinemas(quiet).fetchEvents(site.fetcher)

    expect(site.calls.map(({ url }) => url)).toEqual(VENUES.map(venuePage))
    for (const { headers } of site.calls) {
      expect(headers.get('User-Agent')).toBe(USER_AGENT)
    }
  })

  it("makes each night a film at its venue, from its link's start time to the end of its runtime", async () => {
    const events = await communityCinemas(quiet).fetchEvents(
      fakeSite(communityPages()).fetcher,
    )
    const slug = 'toy-story-5-at-murdoch-on-2026-12-11t194500'
    // Doors open at 6:30 and the film starts at 7:45, which is the time in the link
    expect(events.find(({ url }) => url === session(slug))).toEqual({
      id: `community-cinemas:${slug}`,
      kind: 'event',
      name: 'TOY STORY 5',
      type: 'film',
      start: '2026-12-11T19:45:00+08:00',
      end: '2026-12-11T21:27:00+08:00',
      allDay: false,
      venue: 'Community Cinemas Murdoch',
      lat: -32.06668,
      lon: 115.83998,
      price: 'paid',
      url: session(slug),
      source: 'community-cinemas',
      credit: 'Sessions from Telethon Community Cinemas',
    })
  })

  it('keeps the title as the tile writes it, and a later start when the link says so', async () => {
    const events = await communityCinemas(quiet).fetchEvents(
      fakeSite(communityPages()).fetcher,
    )
    const names = events.map(({ name }) => name)
    expect(names).toContain('THE HUNGER GAMES: SUNRISE ON THE REAPING')
    const arthur = events.find(({ name }) => name === 'ARTHUR CHRISTMAS')
    expect([arthur?.venue, arthur?.start, arthur?.end]).toEqual([
      'Community Cinemas Burswood',
      '2026-12-12T20:45:00+08:00',
      '2026-12-12T22:22:00+08:00',
    ])
  })

  it('leaves out closed nights, private screenings and nights past the window, and logs them', async () => {
    const { lines, log } = logged()
    const events = await communityCinemas({ ...quiet, log }).fetchEvents(
      fakeSite(communityPages()).fetcher,
    )
    expect(events).toHaveLength(37)
    expect(events.filter(({ name }) => /closed|private/i.test(name))).toEqual(
      [],
    )
    expect(events.every(({ start }) => start < '2026-12-18')).toBe(true)
    const log_ = lines.join('\n')
    expect(log_).toContain(
      'Telethon Community Cinemas listed 45 sessions at its 4 venues, 41 of them on by 2026-12-17',
    )
    expect(log_).toContain(
      'Telethon Community Cinemas, closed or private, left out: CLOSED (3), PRIVATE SCREENING',
    )
    expect(log_).toMatch(
      /Telethon Community Cinemas kept 37 sessions, and took 4 requests in [\d.]+ s/,
    )
  })

  it("counts a film with no runtime as on till midnight, like other sources' sessions with no end", async () => {
    const murdoch = fixture('community-cinemas/murdoch.html').replace(
      ' 102mins ',
      '',
    )
    const events = await communityCinemas(quiet).fetchEvents(
      fakeSite(communityPages({ murdoch })).fetcher,
    )
    const toyStory = events.find(
      ({ id }) =>
        id === 'community-cinemas:toy-story-5-at-murdoch-on-2026-12-11t194500',
    )
    expect(toyStory?.end).toBe('2026-12-12T00:00:00+08:00')
    expect(toyStory?.endGuessed).toBe(true)
    expect(
      events.filter(({ endGuessed }) => endGuessed).map(({ name }) => name),
    ).toHaveLength(1)
  })

  it('fails when a venue page answers with an error', async () => {
    const pages = Object.fromEntries(
      Object.entries(communityPages()).filter(
        ([url]) => url !== venuePage('joondalup'),
      ),
    )
    await expect(
      communityCinemas(quiet).fetchEvents(fakeSite(pages).fetcher),
    ).rejects.toThrow('answered 404 Not Found')
  })
})

const LUNA_PAGE = 'https://www.lunapalace.com.au/cinemas/outdoor'
const lunaPage = fixture('luna-outdoor/outdoor.html')

// The page with its data changed, like a session marked sold out
function lunaWith(change: (data: LunaData) => void): string {
  const [, json] =
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(
      lunaPage,
    ) ?? []
  const data = JSON.parse(json) as LunaData
  change(data)
  return lunaPage.replace(json, JSON.stringify(data))
}

interface LunaData {
  props: {
    pageProps: {
      cinema: {
        films: {
          filmDetails: { title: string; slug: string; length: string }
          sessions: Record<string, unknown>[]
        }[]
      }
    }
  }
}

const lunaFilm = (data: LunaData, title: string) =>
  data.props.pageProps.cinema.films.find(
    ({ filmDetails }) => filmDetails.title === title,
  )

describe('lunaOutdoor', () => {
  it('reads the outdoor page once, as the app', async () => {
    const site = fakeSite({ [LUNA_PAGE]: lunaPage })
    await lunaOutdoor(quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ url }) => url)).toEqual([LUNA_PAGE])
    expect(site.calls[0].headers.get('User-Agent')).toBe(USER_AGENT)
  })

  it("reads a session's time as Perth's clock, though it ends in Z, and links to the film's page", async () => {
    const events = await lunaOutdoor(quiet).fetchEvents(
      fakeSite({ [LUNA_PAGE]: lunaPage }).fetcher,
    )
    // The page shows "Monday, December 7 8:00PM" for 2026-12-07T20:00:00.000Z
    expect(events.find(({ name }) => name === 'Godzilla Minus Zero')).toEqual({
      id: 'luna-outdoor:86145',
      kind: 'event',
      name: 'Godzilla Minus Zero',
      type: 'film',
      start: '2026-12-07T20:00:00+08:00',
      end: '2026-12-07T21:59:00+08:00',
      allDay: false,
      venue: 'Luna Outdoor',
      lat: -31.93623,
      lon: 115.84091,
      price: 'paid',
      url: 'https://www.lunapalace.com.au/films/godzilla-minus-zero',
      source: 'luna-outdoor',
      credit: 'Sessions from Luna Palace Cinemas',
    })
  })

  it('keeps the nights up to the window and logs what it read', async () => {
    const { lines, log } = logged()
    const events = await lunaOutdoor({ ...quiet, log }).fetchEvents(
      fakeSite({ [LUNA_PAGE]: lunaPage }).fetcher,
    )
    expect(events).toHaveLength(11)
    expect(events.every(({ start }) => start < '2026-12-18')).toBe(true)
    const log_ = lines.join('\n')
    expect(log_).toContain(
      'Luna Outdoor listed 12 sessions, 11 of them on by 2026-12-17',
    )
    expect(log_).toMatch(
      /Luna Outdoor kept 11 sessions, and took 1 requests in [\d.]+ s/,
    )
  })

  it('leaves out a session that sold out, was called off or is on another screen', async () => {
    const page = lunaWith((data) => {
      const sessionOf = (title: string) =>
        lunaFilm(data, title)?.sessions[0] ?? {}
      sessionOf('Godzilla Minus Zero').soldOut = true
      sessionOf('La Bola Negra').cancelled = true
      sessionOf('Look Back').cinema = 'Leederville'
    })
    const { lines, log } = logged()
    const events = await lunaOutdoor({ ...quiet, log }).fetchEvents(
      fakeSite({ [LUNA_PAGE]: page }).fetcher,
    )
    const names = events.map(({ name }) => name)
    expect(names).not.toContain('Godzilla Minus Zero')
    expect(names).not.toContain('La Bola Negra')
    expect(names).not.toContain('Look Back')
    expect(lines.join('\n')).toContain(
      'Luna Outdoor, sold out, called off or on another screen, left out: Godzilla Minus Zero, La Bola Negra, Look Back',
    )
  })

  it('fails on a page with no film data, like an error page', async () => {
    await expect(
      lunaOutdoor(quiet).fetchEvents(
        fakeSite({ [LUNA_PAGE]: '<html><body>Not here</body></html>' }).fetcher,
      ),
    ).rejects.toThrow('sent a page with no films')
  })
})

const ROOFTOP_LIST = 'https://rooftopmovies.com.au/whats-on'
const film = (slug: string) => `https://rooftopmovies.com.au/movie/${slug}`
const FILMS = [
  'edward-scissorhands-2',
  'die-hard-4',
  'muppets-2',
  'nightmare-before-xmas',
]
const rooftopPages = (changes: Record<string, string> = {}) => ({
  [ROOFTOP_LIST]: fixture('rooftop-movies/whats-on.html'),
  ...Object.fromEntries(
    FILMS.map((slug) => [
      film(slug),
      changes[slug] ?? fixture(`rooftop-movies/${slug}.html`),
    ]),
  ),
})

describe('rooftopMovies', () => {
  it("reads the what's on list, then the page of each night it keeps, as the app", async () => {
    const site = fakeSite(rooftopPages())
    await rooftopMovies(quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ url }) => url)).toEqual([
      ROOFTOP_LIST,
      ...FILMS.map(film),
    ])
    for (const { headers } of site.calls) {
      expect(headers.get('User-Agent')).toBe(USER_AGENT)
    }
  })

  it("takes the start from the film's page, the end from its duration and the price from its cheapest ticket for one person", async () => {
    const events = await rooftopMovies(quiet).fetchEvents(
      fakeSite(rooftopPages()).fetcher,
    )
    expect(events[0]).toEqual({
      id: 'rooftop-movies:8556:4123',
      kind: 'event',
      name: 'Edward Scissorhands',
      type: 'film',
      start: '2026-12-08T19:45:00+08:00',
      end: '2026-12-08T21:27:00+08:00',
      allDay: false,
      venue: 'Rooftop Movies',
      lat: -31.94907,
      lon: 115.85699,
      price: 'paid',
      priceFrom: 24,
      url: 'https://rooftopmovies.com.au/movie/edward-scissorhands-2#8556:4123',
      source: 'rooftop-movies',
      credit: 'Sessions from Rooftop Movies',
    })
    expect(events.map(({ name, start }) => [name, start])).toEqual([
      ['Edward Scissorhands', '2026-12-08T19:45:00+08:00'],
      ['Die Hard', '2026-12-10T19:45:00+08:00'],
      ['The Muppet Christmas Carol', '2026-12-12T19:45:00+08:00'],
      ['The Nightmare Before Christmas', '2026-12-17T19:45:00+08:00'],
    ])
  })

  it('leaves out sold out and private nights without fetching their pages, and logs them', async () => {
    const { lines, log } = logged()
    await rooftopMovies({ ...quiet, log }).fetchEvents(
      fakeSite(rooftopPages()).fetcher,
    )
    const log_ = lines.join('\n')
    expect(log_).toContain(
      'Rooftop Movies listed 12 nights, 11 of them on by 2026-12-17',
    )
    expect(log_).toContain(
      'Rooftop Movies, closed or private, left out: Closed for Private Event',
    )
    expect(log_).toContain(
      'Rooftop Movies, sold out, left out: Home Alone (2), Love Actually (2), Home Alone 2: Lost in New York, Elf',
    )
    expect(log_).toMatch(
      /Rooftop Movies kept 4 sessions, and took 5 requests in [\d.]+ s/,
    )
  })

  it("leaves out a night whose film page doesn't give its time", async () => {
    const dieHard = fixture('rooftop-movies/die-hard-4.html').replace(
      'data-performance="8556:4137"',
      'data-performance="8556:9999"',
    )
    const { lines, log } = logged()
    const events = await rooftopMovies({ ...quiet, log }).fetchEvents(
      fakeSite(rooftopPages({ 'die-hard-4': dieHard })).fetcher,
    )
    expect(events.map(({ name }) => name)).not.toContain('Die Hard')
    expect(lines.join('\n')).toContain(
      "Rooftop Movies, no time on the film's page, left out: Die Hard",
    )
  })

  it('leaves out a night whose session time is for another day, rather than guess', async () => {
    const muppets = fixture('rooftop-movies/muppets-2.html').replace(
      'SAT 12/12 7:45PM',
      'SUN 13/12 7:45PM',
    )
    const events = await rooftopMovies(quiet).fetchEvents(
      fakeSite(rooftopPages({ 'muppets-2': muppets })).fetcher,
    )
    expect(events.map(({ name }) => name)).not.toContain(
      'The Muppet Christmas Carol',
    )
  })

  it('counts a film with no duration as on till midnight', async () => {
    const edward = fixture('rooftop-movies/edward-scissorhands-2.html').replace(
      '1h and 42m',
      '',
    )
    const events = await rooftopMovies(quiet).fetchEvents(
      fakeSite(rooftopPages({ 'edward-scissorhands-2': edward })).fetcher,
    )
    expect(events[0]).toMatchObject({
      name: 'Edward Scissorhands',
      end: '2026-12-09T00:00:00+08:00',
      endGuessed: true,
    })
  })

  async function edwardWithTickets(tickets: string) {
    const edward = fixture('rooftop-movies/edward-scissorhands-2.html').replace(
      /<ul[\s\S]*?<\/ul>/,
      tickets,
    )
    const events = await rooftopMovies(quiet).fetchEvents(
      fakeSite(rooftopPages({ 'edward-scissorhands-2': edward })).fetcher,
    )
    return events[0]
  }

  it('counts a concession but not a group, double or package deal as the cheapest ticket', async () => {
    const edward = await edwardWithTickets(
      '<ul><li>Group 5+   $10.00</li><li>Double Beanbed   $11.00</li><li>Family Pack   $12.00</li>' +
        '<li>Companion Card   $0.00</li><li>Concession   $18.00</li><li>Beanbag   $24.00</li></ul>',
    )
    expect(edward.priceFrom).toBe(18)
  })

  it.each([
    ['only gives a range', ''],
    [
      'only lists deals',
      '<ul><li>Group 5+   $19.00</li><li>Double Beanbed   $35.00</li></ul>',
    ],
  ])(
    'leaves the price off and keeps it plain paid when the price range %s',
    async (_, tickets) => {
      const edward = await edwardWithTickets(tickets)
      expect(edward.price).toBe('paid')
      expect(edward.priceFrom).toBeUndefined()
    },
  )
})
