import type { Event } from '../src/event.ts'
import {
  addDays,
  perthMidnight,
  startOfPerthDay,
  toPerthIso,
} from '../src/perth-time.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { decodeEntities } from './fremantle.ts'

// Perth's outdoor summer cinemas, each read from its own program: Telethon Community Cinemas'
// four venue pages, Luna Outdoor's page data and Rooftop Movies' what's on list and film pages.
// Moonlight Cinema in Kings Park would be a fourth, but Cloudflare turns the deploy away (ADR-045).

const USER_AGENT = 'out-and-about (https://github.com/mangomaza/out-and-about)'
// One request at a time with a second's pause between them. A cinema takes a few seconds, and the
// cap only stops one that's gone wrong, well inside a minute.
const PAUSE_MS = 1000
const REQUEST_TIMEOUT_MS = 20_000
const TOTAL_TIMEOUT_MS = 45_000
const MINUTE_MS = 60 * 1000

export interface Venue {
  name: string
  lat: number
  lon: number
}

interface Cinema {
  name: string
  source: string
  credit: string
}

// One night's film, however its cinema lists it
interface Screening {
  id: string
  name: string
  start: Date
  // The runtime, when the cinema gives it
  minutes?: number
  priceFrom?: number
  venue: Venue
  url: string
}

interface Options {
  pauseMs?: number
  log?: (line: string) => void
  // Only for the tests, whose saved pages are from 7 Dec
  now?: Date
}

type Get = (url: string) => Promise<string>

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function politeGet(fetcher: Fetcher, pauseMs: number) {
  const deadline = AbortSignal.timeout(TOTAL_TIMEOUT_MS)
  let requests = 0
  const get: Get = async (url) => {
    if (requests > 0) await pause(pauseMs)
    requests += 1
    const response = await fetcher(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.any([
        deadline,
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ]),
    })
    if (!response.ok) {
      throw new Error(`answered ${response.status} ${response.statusText}`)
    }
    return response.text()
  }
  return { get, count: () => requests }
}

// A clock time on a Perth day, like 19:45 on 2026-12-11
function perthAt(day: string, hour: number, minute: number): Date {
  const [year, month, date] = day.split('-').map(Number)
  const midnight = perthMidnight(year, month, date).getTime()
  return new Date(midnight + (hour * 60 + minute) * MINUTE_MS)
}

const perthDate = (at: Date) => toPerthIso(at).slice(0, 10)
const lastDayFrom = (now: Date | undefined) =>
  perthDate(addDays(now ?? new Date(), WINDOW_DAYS))

const textOf = (html: string) =>
  decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()

// Like "Love Actually (2), Elf"
function tally(names: string[]): string {
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  const parts = [...counts].map(([name, count]) =>
    count > 1 ? `${name} (${count})` : name,
  )
  return parts.join(', ') || 'none'
}

// A night the cinema's shut or hired out still gets a tile or a card, like CLOSED, PRIVATE
// SCREENING or "Closed for Private Event"
const NOT_OPEN = /^(?:closed|private)\b/i

function finished(
  cinema: Cinema,
  log: (line: string) => void,
  events: Event[],
  requests: number,
  began: number,
) {
  const seconds = ((Date.now() - began) / 1000).toFixed(1)
  log(
    `${cinema.name} kept ${events.length} sessions, and took ${requests} requests in ${seconds} s`,
  )
}

// Every night's a ticket, and the price is only there when the cinema gives it with the session.
// With no runtime it's on till midnight, the same as a Visit Perth session with no end.
function toEvent(screening: Screening, cinema: Cinema): Event {
  const { start, minutes, venue, priceFrom } = screening
  const end = minutes
    ? new Date(start.getTime() + minutes * MINUTE_MS)
    : addDays(startOfPerthDay(start), 1)
  return {
    id: `${cinema.source}:${screening.id}`,
    kind: 'event',
    name: screening.name,
    type: 'film',
    start: toPerthIso(start),
    end: toPerthIso(end),
    ...(!minutes && { endGuessed: true as const }),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    price: 'paid',
    ...(priceFrom !== undefined && { priceFrom }),
    url: screening.url,
    source: cinema.source,
    credit: cinema.credit,
  }
}

const COMMUNITY: Cinema = {
  name: 'Telethon Community Cinemas',
  source: 'community-cinemas',
  credit: 'Sessions from Telethon Community Cinemas',
}

// Each venue's page shows its next 24 sessions, one a night, which is weeks past the window, so its
// Load More never needs pressing. The points are from OpenStreetMap on 7 Dec 2026: BIC Reserve,
// Charles Paterson Park on the river and Building 122 at Murdoch University. The cinema at ECU
// Joondalup isn't mapped, so it's Car Park 8, which the venue says is a 150 m walk away.
const COMMUNITY_VENUES: [string, Venue][] = [
  [
    'bassendean',
    { name: 'Community Cinemas Bassendean', lat: -31.90311, lon: 115.95029 },
  ],
  [
    'burswood',
    { name: 'Community Cinemas Burswood', lat: -31.96586, lon: 115.88898 },
  ],
  [
    'joondalup',
    { name: 'Community Cinemas Joondalup', lat: -31.75422, lon: 115.77453 },
  ],
  [
    'murdoch',
    { name: 'Community Cinemas Murdoch', lat: -32.06668, lon: 115.83998 },
  ],
]

// A session's link has its film, venue, day and start, like
// /session/toy-story-5-at-murdoch-on-2026-12-11t194500/. That's when the film starts, after the
// doors open at 6:30, and the tile has its title in capitals and its runtime, like 102mins.
const TILE =
  /<a href="(https:\/\/communitycinemas\.com\.au\/session\/([a-z0-9-]+-on-(\d{4}-\d{2}-\d{2})t(\d{2})(\d{2})\d{2})\/)">\s*<div class="session-tile">([\s\S]*?)<\/a>/g
const TILE_TITLE = /<h3>([\s\S]*?)<\/h3>/
const RUNTIME = /\b(\d+)\s*mins\b/

function communitySessionsIn(html: string, venue: Venue): Screening[] {
  return [...html.matchAll(TILE)].flatMap(
    ([, url, slug, day, hour, minute, tile]) => {
      const name = textOf(TILE_TITLE.exec(tile)?.[1] ?? '')
      if (!name) return []
      const runtime = RUNTIME.exec(tile)?.[1]
      return [
        {
          id: slug,
          name,
          start: perthAt(day, Number(hour), Number(minute)),
          ...(runtime && { minutes: Number(runtime) }),
          venue,
          url,
        },
      ]
    },
  )
}

export function communityCinemas({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: Options = {}): EventSource {
  return {
    name: COMMUNITY.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const { get, count } = politeGet(fetcher, pauseMs)
      const listed: Screening[] = []
      for (const [page, venue] of COMMUNITY_VENUES) {
        const html = await get(`https://communitycinemas.com.au/${page}/`)
        listed.push(...communitySessionsIn(html, venue))
      }
      const lastDay = lastDayFrom(now)
      const due = listed.filter(({ start }) => perthDate(start) <= lastDay)
      log(
        `${COMMUNITY.name} listed ${listed.length} sessions at its ${COMMUNITY_VENUES.length} venues, ${due.length} of them on by ${lastDay}`,
      )
      const shut = due.filter(({ name }) => NOT_OPEN.test(name))
      log(
        `${COMMUNITY.name}, closed or private, left out: ${tally(shut.map(({ name }) => name))}`,
      )
      const events = due
        .filter((screening) => !shut.includes(screening))
        .map((screening) => toEvent(screening, COMMUNITY))
      finished(COMMUNITY, log, events, count(), began)
      return events
    },
  }
}

const LUNA: Cinema = {
  name: 'Luna Outdoor',
  source: 'luna-outdoor',
  credit: 'Sessions from Luna Palace Cinemas',
}
const LUNA_PAGE = 'https://www.lunapalace.com.au/cinemas/outdoor'
// The Luna on Oxford Street, from OpenStreetMap. The outdoor screen is out the back.
const LUNA_VENUE: Venue = {
  name: 'Luna Outdoor',
  lat: -31.93623,
  lon: 115.84091,
}

// The page's Next.js data has every film with all of its sessions
const NEXT_DATA =
  /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
// Like 2026-12-07T20:00:00.000Z. It says UTC, but it's the clock in Leederville: the page shows
// 8:00PM for it and the session's own note says "session starts 8:00pm", so the Z is ignored.
const LUNA_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/
const SLUG = /^[a-z0-9-]+$/

// What the reader uses of the data, every part of which might be missing
interface LunaSession {
  // The ticketing system's number for the session, which stays the same when the site resyncs
  index?: string | null
  cinema?: string | null
  dateTime?: string | null
  soldOut?: boolean | null
  cancelled?: boolean | null
}
interface LunaFilm {
  filmDetails?: {
    title?: string | null
    slug?: string | null
    length?: string | null
  } | null
  sessions?: LunaSession[] | null
}
interface LunaPage {
  props?: { pageProps?: { cinema?: { films?: LunaFilm[] | null } | null } }
}

type LunaListing = Screening & { open: boolean }

function lunaSessionsIn(html: string): LunaListing[] {
  const json = NEXT_DATA.exec(html)?.[1]
  const films = json
    ? (JSON.parse(json) as LunaPage).props?.pageProps?.cinema?.films
    : undefined
  if (!Array.isArray(films)) throw new Error('sent a page with no films')
  return films.flatMap(({ filmDetails, sessions }) => {
    const name = (filmDetails?.title ?? '').trim()
    const slug = filmDetails?.slug ?? ''
    const minutes = Number(filmDetails?.length)
    if (!name || !SLUG.test(slug)) return []
    return (sessions ?? []).flatMap((session) => {
      const time = LUNA_TIME.exec(session.dateTime ?? '')
      if (!time || !session.index) return []
      return [
        {
          id: session.index,
          name,
          start: perthAt(time[1], Number(time[2]), Number(time[3])),
          ...(minutes > 0 && { minutes }),
          venue: LUNA_VENUE,
          url: `https://www.lunapalace.com.au/films/${slug}`,
          // The page is the outdoor screen's, but the data says which screen each session's on
          open:
            session.cinema === 'Outdoor' &&
            session.soldOut !== true &&
            !session.cancelled,
        },
      ]
    })
  })
}

export function lunaOutdoor({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: Options = {}): EventSource {
  return {
    name: LUNA.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const { get, count } = politeGet(fetcher, pauseMs)
      const listed = lunaSessionsIn(await get(LUNA_PAGE))
      const lastDay = lastDayFrom(now)
      const due = listed
        .filter(({ start }) => perthDate(start) <= lastDay)
        .sort((a, b) => a.start.getTime() - b.start.getTime())
      log(
        `${LUNA.name} listed ${listed.length} sessions, ${due.length} of them on by ${lastDay}`,
      )
      log(
        `${LUNA.name}, sold out, called off or on another screen, left out: ${tally(due.filter(({ open }) => !open).map(({ name }) => name))}`,
      )
      const events = due
        .filter(({ open }) => open)
        .map((screening) => toEvent(screening, LUNA))
      finished(LUNA, log, events, count(), began)
      return events
    },
  }
}

const ROOFTOP: Cinema = {
  name: 'Rooftop Movies',
  source: 'rooftop-movies',
  credit: 'Sessions from Rooftop Movies',
}
const ROOFTOP_LIST = 'https://rooftopmovies.com.au/whats-on'
// 68 Roe Street, from OpenStreetMap
const ROOFTOP_VENUE: Venue = {
  name: 'Rooftop Movies',
  lat: -31.94907,
  lon: 115.85699,
}

// One card on the what's on list, one a night, with no time on it
interface Night {
  day: string
  name: string
  soldOut: boolean
  // The film's page and the night's session on it, from a link like /movie/elf-5#8556:4139
  page?: string
  performance?: string
}

const CARD_START = /<div\s+class="event-container/
const NIGHT_DAY = /\bdata-date="(\d{4}-\d{2}-\d{2})"/
const NIGHT_NAME = /<div\s+class="mb-4[^"]*"><p>([\s\S]*?)<\/p>/
const SOLD_OUT = />\s*Sold Out\s*</i
const FILM_LINK =
  /href="(https:\/\/rooftopmovies\.com\.au\/movie\/[a-z0-9-]+)#(\d+:\d+)"/

function nightsIn(html: string): Night[] {
  return html
    .split(CARD_START)
    .slice(1)
    .flatMap((card) => {
      const day = NIGHT_DAY.exec(card)?.[1]
      const name = textOf(NIGHT_NAME.exec(card)?.[1] ?? '')
      if (!day || !name) return []
      const link = FILM_LINK.exec(card)
      return [
        {
          day,
          name,
          soldOut: SOLD_OUT.test(card),
          ...(link && { page: link[1], performance: link[2] }),
        },
      ]
    })
}

// A film's page has a button for each of its sessions with the time on it, like TUE 08/12 7:45PM,
// then its duration, like 1h and 42m, and its price range with a list of its tickets, like
// Beanbag $24.00 and Group 5+ $19.00
const PERFORMANCE =
  /<button[^>]*?\sdata-performance="(\d+:\d+)"[^>]*>[\s\S]*?<span\s+class="event_time[^"]*">\s*([^<]*?)\s*<\/span>/g
const SESSION_TIME =
  /^[a-z]{3}\s+(\d{2})\/(\d{2})\s+(\d{1,2}):(\d{2})\s*([ap]m)$/i
const DURATION =
  /Duration\s*<\/span>\s*<\/div>\s*<span[^>]*>\s*([^<]*?)\s*<\/span>/
const LENGTH = /^(?:(\d+)h)?(?:\s*and\s*)?(?:(\d+)m)?$/
const TICKET_LIST =
  /Price Range\s*<\/span>\s*<\/div>\s*<div[^>]*>\s*<span[^>]*>[^<]*<\/span>\s*<ul[^>]*>([\s\S]*?)<\/ul>/
const TICKET = /<li>\s*([^<$]*?)\s*\$(\d+(?:\.\d{2})?)\s*<\/li>/g
// A ticket one person can't buy on their own: Group 5+, Double Beanbed (sold in twos), a family
// pack or bundle, and the companion card, which is free for a carer. A concession still counts.
const NOT_FOR_ONE =
  /\bgroup\b|\d\s*\+|\bdouble\b|\bfamily\b|\bpack(?:age)?\b|\bbundle\b|\bcompanion\b/i

interface FilmPage {
  times: Map<string, string>
  minutes?: number
  priceFrom?: number
}

function filmPageIn(html: string): FilmPage {
  const times = new Map(
    [...html.matchAll(PERFORMANCE)].map(([, id, time]) => [id, time]),
  )
  const length = LENGTH.exec(DURATION.exec(html)?.[1] ?? '')
  const minutes =
    length && (length[1] || length[2])
      ? Number(length[1] ?? 0) * 60 + Number(length[2] ?? 0)
      : undefined
  const prices = [...(TICKET_LIST.exec(html)?.[1] ?? '').matchAll(TICKET)]
    .filter(([, ticket]) => !NOT_FOR_ONE.test(ticket))
    .map(([, , amount]) => Number(amount))
  return {
    times,
    ...(minutes && { minutes }),
    ...(prices.length > 0 && { priceFrom: Math.min(...prices) }),
  }
}

// When the night's film starts, from its session on the film's page. It's undefined when the page
// doesn't have the session, or has it on a different day, so a night never gets a made-up time.
function startOf({ day, performance }: Night, page: FilmPage) {
  const time = SESSION_TIME.exec(page.times.get(performance ?? '') ?? '')
  if (!time || `${time[1]}/${time[2]}` !== `${day.slice(8)}/${day.slice(5, 7)}`)
    return undefined
  const pm = time[5].toLowerCase() === 'pm'
  return perthAt(day, (Number(time[3]) % 12) + (pm ? 12 : 0), Number(time[4]))
}

export function rooftopMovies({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: Options = {}): EventSource {
  return {
    name: ROOFTOP.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const { get, count } = politeGet(fetcher, pauseMs)
      const nights = nightsIn(await get(ROOFTOP_LIST))
      const lastDay = lastDayFrom(now)
      const due = nights.filter(({ day }) => day <= lastDay)
      log(
        `${ROOFTOP.name} listed ${nights.length} nights, ${due.length} of them on by ${lastDay}`,
      )
      // A private hire night has no link at all
      const shut = due.filter(({ name, page }) => NOT_OPEN.test(name) || !page)
      const soldOut = due.filter(
        (night) => !shut.includes(night) && night.soldOut,
      )
      const open = due.filter(
        (night) => !shut.includes(night) && !night.soldOut,
      )
      log(
        `${ROOFTOP.name}, closed or private, left out: ${tally(shut.map(({ name }) => name))}`,
      )
      log(
        `${ROOFTOP.name}, sold out, left out: ${tally(soldOut.map(({ name }) => name))}`,
      )

      // Each film's page once, even when it's on more than one night
      const pages = new Map<string, FilmPage>()
      for (const { page = '' } of open) {
        if (!pages.has(page)) pages.set(page, filmPageIn(await get(page)))
      }
      const untimed: string[] = []
      const events = open.flatMap((night) => {
        const page = pages.get(night.page ?? '')
        const start = page && startOf(night, page)
        if (!page || !start) {
          untimed.push(night.name)
          return []
        }
        const screening: Screening = {
          id: night.performance ?? '',
          name: night.name,
          start,
          minutes: page.minutes,
          priceFrom: page.priceFrom,
          venue: ROOFTOP_VENUE,
          url: `${night.page}#${night.performance}`,
        }
        return [toEvent(screening, ROOFTOP)]
      })
      log(
        `${ROOFTOP.name}, no time on the film's page, left out: ${tally(untimed)}`,
      )
      finished(ROOFTOP, log, events, count(), began)
      return events
    },
  }
}
