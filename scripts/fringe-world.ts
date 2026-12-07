import type { Event, EventType } from '../src/event.ts'
import { addDays, perthMidnight, toPerthIso } from '../src/perth-time.ts'
import { eventType, typeFromName } from './event-types.ts'
import { type EventSource, type Fetcher, NOT_AN_OUTING } from './events.ts'
import { decodeEntities } from './fremantle.ts'
import { PERTH_BBOX } from './places.ts'

// FRINGE WORLD, Perth's summer arts festival, 20 Jan to 14 Feb in 2027. Its site has no API or
// schema.org data, but its View Sessions list takes the days to show and has every session on
// them soonest first, each with its time, length, genre, show and venue, and its venue map has
// each venue's point (ADR-035).
const SITE = 'https://fringeworld.com.au'
export const SESSIONS_URL = `${SITE}/whats-on/sessions`
export const VENUE_MAP_URL = `${SITE}/whats-on/venues/map`
export const CREDIT = 'Events from FRINGE WORLD'
const USER_AGENT = 'out-and-about (https://github.com/mangomaza/out-and-about)'

// The screen looks a week ahead at most, at next weekend from a Sunday evening, so this asks for
// today and the next 7 days rather than the 10 the other sources keep. The list has 30 sessions a
// page, and that's 49 pages for 2027's busiest 8 days (1,461 sessions) instead of 69 for its
// busiest 11, which keeps a run well inside the 3 minutes it gets.
const DAYS_AHEAD = 7
// It's a festival's website, so one page at a time with a second's pause before each, and the cap
// only stops a run that's gone wrong
const PAUSE_MS = 1000
const MOST_PAGES = 60
const REQUEST_TIMEOUT_MS = 20_000
// The whole lot has to finish well inside the deploy job's 10 minutes
const TOTAL_TIMEOUT_MS = 180_000
const MINUTE_MS = 60 * 1000

// One card on the sessions list
export interface Session {
  // The site's own id for the session
  id: string
  // The Perth day the list has it under, like 2027-01-20
  day: string
  // As the list says it, like 6:00pm
  time: string
  // Like Comedy or Children's Events
  genre: string
  // Like 60 min or 2 hr 30 min, or empty when the card doesn't say
  length: string
  name: string
  // The space and the venue, like Big Top at The Pleasure Garden
  venue: string
  // The show's own page, which every session of it links back to
  url: string
  soldOut: boolean
}

const ALL_SESSIONS = /Showing\s+(\d+)\s+sessions?/
// Each day's sessions sit under its date and each time's under that time, so the cards get read in
// order with whichever day and time came last
const MARKER =
  /<ul id="sessions-(\d{4}-\d{2}-\d{2})"|aria-label="Sessions at ([^"]+)"|<a id="performance_(\d+)"[^>]*?\shref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g
const GENRE = /<p class="genre">([\s\S]*?)<\/p>/
const NAME = /<h4>([\s\S]*?)<\/h4>/
// After the name and blurb, a list with the deals it's in and then the venue, up to the status tags
const VENUE =
  /<\/h4>[\s\S]*?<ul role="list">([\s\S]*?)(?:<ul class="status-tags"|$)/
const SOLD_OUT = /data-status="sold-out"/
const SESSION_PATH = /^\/whats-on\/([^/]+)\/sessions\/\d+$/

function textOf(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

// How many sessions the days have in all, which says when the last page has come
export function countIn(html: string): number {
  const count = ALL_SESSIONS.exec(html)?.[1]
  if (count === undefined) throw new Error('sent a sessions page with no count')
  return Number(count)
}

// Every session card on a page of the list. A card without a name, or whose link isn't one of the
// site's own session pages, is skipped.
export function sessionsIn(html: string): Session[] {
  const sessions: Session[] = []
  let day = ''
  let time = ''
  for (const [, dayHere, timeHere, id, href, card] of html.matchAll(MARKER)) {
    if (dayHere) day = dayHere
    else if (timeHere) time = timeHere
    else {
      const url = new URL(href, SITE)
      const slug = SESSION_PATH.exec(url.pathname)?.[1]
      const name = textOf(NAME.exec(card)?.[1] ?? '')
      if (url.origin !== SITE || !slug || !name || !day) continue
      const [genre, length = ''] = textOf(GENRE.exec(card)?.[1] ?? '').split(
        ' – ',
      )
      sessions.push({
        id,
        day,
        time,
        genre,
        length,
        name,
        venue: textOf(VENUE.exec(card)?.[1] ?? ''),
        url: `${SITE}/whats-on/${slug}`,
        soldOut: SOLD_OUT.test(card),
      })
    }
  }
  return sessions
}

export interface Venue {
  name: string
  lat: number
  lon: number
}

const MAP_MARKER = /<gmp-advanced-marker\b([^>]*)>/g
const POSITION = /\bposition="(-?[\d.]+),\s*(-?[\d.]+)"/
const TITLE = /\btitle="([^"]*)"/

const round = (value: number) => Math.round(value * 1e5) / 1e5

// Every venue on the map with its point
export function venuesIn(html: string): Venue[] {
  return [...html.matchAll(MAP_MARKER)].flatMap(([, tag]) => {
    const position = POSITION.exec(tag)
    const name = decodeEntities(TITLE.exec(tag)?.[1] ?? '').trim()
    if (!position || !name) return []
    const [lat, lon] = [Number(position[1]), Number(position[2])]
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return []
    return [{ name, lat: round(lat), lon: round(lon) }]
  })
}

// A session's venue is a space at one of the map's venues, like Big Top at The Pleasure Garden, or
// the venue itself, like The Grosvenor Hotel. All 141 of 2027's matched exactly one.
export function venueOf(text: string, venues: Venue[]): Venue | undefined {
  return venues.find(
    ({ name }) => text === name || text.endsWith(` at ${name}`),
  )
}

const isInPerth = ({ lat, lon }: Venue) =>
  lat >= PERTH_BBOX.south &&
  lat <= PERTH_BBOX.north &&
  lon >= PERTH_BBOX.west &&
  lon <= PERTH_BBOX.east

// The festival's own genres. Circus, cabaret and magic are theatre, the same as Eventfinda's, and
// Children's Events is kids, so With kids keeps a kids' circus (ADR-026).
const GENRE_TYPES: Record<string, EventType> = {
  Comedy: 'comedy',
  "Children's Events": 'kids',
  'Theatre & Performance': 'theatre',
  'Cabaret & Variety': 'theatre',
  Circus: 'theatre',
  'Magic & Illusion': 'theatre',
  'Dance & Physical Theatre': 'dance',
}
// These two cover two kinds of thing each. It's the first unless the name says the second, so
// "Bridezilla - A Musical Rom-Com" is theatre but "Legends of Soul Tour" is still music.
const EITHER: Record<string, [EventType, EventType]> = {
  'Music & Musicals': ['live music', 'theatre'],
  'Visual Arts & Film': ['exhibition', 'film'],
}

// Community & Special Events and Street Performances don't say what kind of thing it is, so those
// go by the name alone
export function typeOf({ name, genre }: Session): EventType | undefined {
  const either = EITHER[genre]
  if (!either) return eventType(name, GENRE_TYPES[genre])
  const [usually, unlessNamed] = either
  return typeFromName(name) === unlessNamed ? unlessNamed : usually
}

// A workshop or a class is something you sign up for rather than go out to, like everywhere else
const isAnOuting = ({ name }: Session) => !NOT_AN_OUTING.test(name)

const CLOCK = /^(\d{1,2}):(\d{2})\s*([ap]m)$/i
const LENGTH = /^(?:(\d+)\s*hrs?)?\s*(?:(\d+)\s*mins?)?$/i

export const midnightOf = (day: string) => {
  const [year, month, date] = day.split('-').map(Number)
  return perthMidnight(year, month, date)
}

// When it starts on Perth's clock, from its day and a time like 6:00pm
export function startOf({
  day,
  time,
}: Pick<Session, 'day' | 'time'>): Date | undefined {
  const clock = CLOCK.exec(time.trim())
  if (!clock) return undefined
  const pm = clock[3].toLowerCase() === 'pm'
  const hour = (Number(clock[1]) % 12) + (pm ? 12 : 0)
  const minutes = hour * 60 + Number(clock[2])
  return new Date(midnightOf(day).getTime() + minutes * MINUTE_MS)
}

// Minutes from a length like 50 min, 4 hr or 2 hr 30 min
export function minutesOf(length: string): number | undefined {
  const parts = LENGTH.exec(length.trim())
  if (!parts || (parts[1] === undefined && parts[2] === undefined)) {
    return undefined
  }
  return Number(parts[1] ?? 0) * 60 + Number(parts[2] ?? 0)
}

// One event per session, linking back to the show's page. With no length it counts as on until
// midnight, the same as a Visit Perth session with no end.
export function toEvent(session: Session, venue: Venue): Event | undefined {
  const start = startOf(session)
  if (!start) return undefined
  const minutes = minutesOf(session.length)
  const end =
    minutes === undefined
      ? addDays(midnightOf(session.day), 1)
      : new Date(start.getTime() + minutes * MINUTE_MS)
  const type = typeOf(session)
  return {
    id: `fringe-world:${session.id}`,
    kind: 'event',
    name: session.name,
    ...(type && { type }),
    start: toPerthIso(start),
    end: toPerthIso(end),
    ...(minutes === undefined && { endGuessed: true as const }),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    // The list has no prices, and only the show's own page says when it's free
    price: 'unknown',
    url: session.url,
    source: 'fringe-world',
    credit: CREDIT,
  }
}

const perthDate = (at: Date) => toPerthIso(at).slice(0, 10)

// Today and the next 7 days, on Perth's calendar
export function windowDays(now: Date): string[] {
  return Array.from({ length: DAYS_AHEAD + 1 }, (_, index) =>
    perthDate(addDays(now, index)),
  )
}

// The same address the list's own date filter goes to, like ?dates[]=2027-01-20&page=2
export function sessionsUrl(days: string[], page: number): string {
  const query = new URLSearchParams(days.map((day) => ['dates[]', day]))
  if (page > 1) query.set('page', String(page))
  return `${SESSIONS_URL}?${query}`
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Get = (url: string) => Promise<string>

// Every session on the days, a page of 30 at a time, until it has the count the page gives
async function listSessions(
  get: Get,
  days: string[],
  pauseMs: number,
  log: (line: string) => void,
): Promise<Session[]> {
  const sessions: Session[] = []
  for (let page = 1; page <= MOST_PAGES; page++) {
    if (page > 1) await pause(pauseMs)
    const html = await get(sessionsUrl(days, page))
    const found = sessionsIn(html)
    sessions.push(...found)
    const total = countIn(html)
    if (found.length === 0 || sessions.length >= total) break
    if (page === MOST_PAGES) {
      log(
        `Only fetched the first ${MOST_PAGES} pages, ${sessions.length} of ${total} sessions`,
      )
    }
  }
  return sessions
}

// How many of each venue's sessions got left out, like "Hilton Garden Inn Busselton (4)"
export function tally(texts: string[]): string {
  const counts = new Map<string, number>()
  for (const text of texts) counts.set(text, (counts.get(text) ?? 0) + 1)
  return (
    [...counts].map(([text, count]) => `${text} (${count})`).join(', ') ||
    'none'
  )
}

export function fringeWorld({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: {
  pauseMs?: number
  log?: (line: string) => void
  // Only for the tests, whose saved pages are from the festival
  now?: Date
} = {}): EventSource {
  return {
    name: 'FRINGE WORLD',
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const deadline = AbortSignal.timeout(TOTAL_TIMEOUT_MS)
      let requests = 0
      const get: Get = async (url) => {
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

      const days = windowDays(now ?? new Date())
      const sessions = await listSessions(get, days, pauseMs, log)
      log(
        `FRINGE WORLD listed ${sessions.length} sessions from ${days[0]} to ${days[days.length - 1]}`,
      )
      // Outside the festival that's the only request a run
      if (sessions.length === 0) return []

      await pause(pauseMs)
      const venues = venuesIn(await get(VENUE_MAP_URL))
      if (venues.length === 0) {
        throw new Error('sent a venue map with no venues')
      }

      const notOutings = sessions.filter((session) => !isAnOuting(session))
      const soldOut = sessions.filter(
        (session) => isAnOuting(session) && session.soldOut,
      )
      const unplaced: string[] = []
      const outside: string[] = []
      const events: Event[] = []
      for (const session of sessions) {
        if (!isAnOuting(session) || session.soldOut) continue
        const venue = venueOf(session.venue, venues)
        if (!venue) unplaced.push(session.venue)
        else if (!isInPerth(venue)) outside.push(venue.name)
        else {
          const event = toEvent(session, venue)
          if (event) events.push(event)
        }
      }
      log(`Not outings, left out: ${tally(notOutings.map(({ name }) => name))}`)
      log(`Sold out, left out: ${soldOut.length}`)
      log(`Outside Perth, left out: ${tally(outside)}`)
      log(`At venues the map doesn't have, left out: ${tally(unplaced)}`)
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(
        `FRINGE WORLD kept ${events.length} sessions, and took ${requests} requests in ${seconds} s`,
      )
      return events
    },
  }
}
