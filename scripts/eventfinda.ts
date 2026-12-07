import { distanceKm } from '../src/distance.ts'
import type { Event, EventType, Price } from '../src/event.ts'
import {
  DAY_MS,
  addDays,
  perthMidnight,
  startOfPerthDay,
  toPerthIso,
} from '../src/perth-time.ts'
import { eventType } from './event-types.ts'
import {
  type EventSource,
  type Fetcher,
  NOT_AN_OUTING,
  WINDOW_DAYS,
} from './events.ts'
import { PERTH_BBOX } from './places.ts'

// Eventfinda's API, on the free account I applied for, with HTTP basic auth (ADR-014)
export const EVENTS_URL = 'https://api.eventfinda.com.au/v2/events.json'
// Their terms want a "Powered by Eventfinda" link on the page and each listing linking back to theirs
export const CREDIT = 'Powered by Eventfinda'
const LISTING_BASE = 'https://www.eventfinda.com.au/'
const PERTH = 'Australia/Perth'

// 20 is the most a page can have (more and they send 10), and they ask for one request a second
const ROWS = 20
const PAUSE_MS = 1100
// Hundreds more events than Perth has in 10 days, so this only stops a loop that never ends
const MOST_PAGES = 30
const REQUEST_TIMEOUT_MS = 20_000
// The whole lot has to finish well inside the deploy job's 10 minutes
const TOTAL_TIMEOUT_MS = 120_000
// A run with no sessions longer than this is an exhibition or a season, and the times would be a guess
const LONGEST_RUN_MS = 7 * DAY_MS

// The middle of the app's box, and a radius that reaches its corners. Anything outside the box
// gets dropped afterwards.
const CENTRE = {
  lat: (PERTH_BBOX.north + PERTH_BBOX.south) / 2,
  lon: (PERTH_BBOX.east + PERTH_BBOX.west) / 2,
}
const RADIUS_KM = Math.ceil(
  distanceKm(CENTRE, { lat: PERTH_BBOX.north, lon: PERTH_BBOX.east }),
)

// Only what the events need, so each page stays small
const FIELDS = [
  'event:(id,url,url_slug,name,datetime_start,datetime_end,timezone,location_summary,is_free,is_cancelled,point,location,category,sessions,ticket_types)',
  'location:(name,point)',
  'category:(id,name,parent_id)',
  'session:(datetime_start,datetime_end,timezone,is_cancelled,is_for_tickets_only)',
  'ticket_type:(price,is_addon)',
].join(',')

// Their top category "Workshops, Conferences & Classes" (id 3). Everything in it, from Business &
// Professional and Education to Dance Classes and Mind & Body, is something you sign up for rather
// than go out to. An event's category is one of its children, one level down.
const CLASSES = 3

// Eventfinda's categories, by the name it gives an event's own one. They're the children of its
// top categories, Concerts & Gig Guide, Performing Arts, Exhibitions, Festivals & Lifestyle and
// Sports & Outdoors, as its site listed them on 7 Dec 2026. Ones that don't say what kind of thing
// it is, like Ethnic, Multicultural, Charity, Fundraisers or Quiz, Karaoke, aren't here, and
// neither is a sport I haven't seen, so those go by the name (ADR-026).
const LIVE_MUSIC = [
  'Acoustic, Instrumental',
  'Alternative, Indie',
  'Avant-Garde, Experimental',
  'Blues',
  'Chamber Music',
  'Choir, Vocal Music',
  'Classic Rock',
  'Classical Music',
  'Country',
  'Covers, Tribute Bands',
  'Electronica',
  'Folk',
  'Hard Rock',
  'Hip Hop, Rap',
  'House',
  'Jazz',
  'Latin',
  'Metal, Hardcore',
  'Open Mic, Jams',
  'Pop',
  'Punk',
  'R&B, Soul',
  'Rock',
  'Soul',
  'Techno',
  'Trance',
  'Variety Concerts',
  'World',
]
const SPORT = [
  'Adventure, Extreme',
  'Athletics',
  'Boxing',
  'Equestrian',
  'Fun Runs & Walks',
  'Motorsport',
  'Netball',
  'Rugby Union',
  'Sailing',
  'Surf & Water Sports',
  'Swimming',
  'Tennis',
  'Wrestling',
]
const CATEGORY_TYPES = new Map<string, EventType>([
  ...LIVE_MUSIC.map((name): [string, EventType] => [name, 'live music']),
  ...SPORT.map((name): [string, EventType] => [name, 'sport']),
  ['Comedy', 'comedy'],
  ['Theatre', 'theatre'],
  ['Musicals', 'theatre'],
  ['Opera', 'theatre'],
  ['Cabaret, Burlesque', 'theatre'],
  ['Circus', 'theatre'],
  ['Magic, Variety', 'theatre'],
  ['Ballet', 'dance'],
  ['Dance', 'dance'],
  ['Film', 'film'],
  ['Festivals', 'festival'],
  ['Music Festivals', 'festival'],
  ['Markets and Fairs', 'market'],
  ['Food, Gourmet, Wine', 'food'],
  ['Contemporary', 'exhibition'],
  ['Craft & Object Art', 'exhibition'],
  ['Fine Art', 'exhibition'],
  ['Museums', 'exhibition'],
  ['Sculpture', 'exhibition'],
  ['Children, Kids, Holidays', 'kids'],
  ['Family Entertainment', 'kids'],
  ['Forums, Lectures', 'talk'],
  ['Literary', 'talk'],
])

// The free account gives "a restricted set of event information", so every field might be missing
// and a flag might come as true, 1 or "1"
type Flag = boolean | number | string | null | undefined

interface ApiCategory {
  id?: number | string | null
  name?: string | null
  parent_id?: number | string | null
}

interface ApiPoint {
  lat?: number | string | null
  lng?: number | string | null
}

export interface ApiSession {
  datetime_start?: string | null
  datetime_end?: string | null
  timezone?: string | null
  is_cancelled?: Flag
  is_for_tickets_only?: Flag
}

export interface ApiTicketType {
  price?: number | string | null
  is_addon?: Flag
}

// A collection comes as { "@attributes": { count }, sessions: [...] }, the same as their XML
export interface ApiEvent {
  id?: number | string
  url?: string | null
  url_slug?: string | null
  name?: string | null
  // Local time at the event, like 2026-12-11 19:00:00
  datetime_start?: string | null
  datetime_end?: string | null
  timezone?: string | null
  location_summary?: string | null
  is_free?: Flag
  is_cancelled?: Flag
  point?: ApiPoint | null
  location?: { name?: string | null; point?: ApiPoint | null } | null
  category?: ApiCategory | null
  sessions?: { sessions?: ApiSession[] | null } | null
  ticket_types?: { ticket_types?: ApiTicketType[] | null } | null
}

interface ApiPage {
  '@attributes'?: { count?: number | string }
  events?: ApiEvent[] | null
}

const isTrue = (flag: Flag) =>
  flag === true || flag === 1 || flag === '1' || flag === 'true'

// Number(null) and Number('') are both 0, which would make a missing price look free
function toNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim() !== '') return Number(value)
  return Number.NaN
}

// The free flag is the lister saying so. Otherwise it's paid from the cheapest real ticket, and
// with neither it's not sure, even when the only tickets are $0, since those can be a free tier
// hiding the prices.
export function priceOf(event: ApiEvent): { price: Price; priceFrom?: number } {
  if (isTrue(event.is_free)) return { price: 'free' }
  const paid = (event.ticket_types?.ticket_types ?? [])
    .filter((ticket) => !isTrue(ticket.is_addon))
    .map((ticket) => toNumber(ticket.price))
    .filter((price) => price > 0)
  return paid.length > 0
    ? { price: 'paid', priceFrom: Math.min(...paid) }
    : { price: 'unknown' }
}

const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/

// "2026-12-11 19:00:00" in Perth. Perth has no daylight saving, so it's midnight plus the clock.
function perthLocal(text: string | null | undefined): Date | undefined {
  const match = LOCAL_TIME.exec(text?.trim() ?? '')
  if (!match) return undefined
  const [year, month, day, hour, minute, second] = match
    .slice(1)
    .map((part) => (part === undefined ? 0 : Number(part)))
  // Their way of saying there's no date is 0000-00-00
  if (year < 2000 || month < 1 || day < 1) return undefined
  const sinceMidnight = ((hour * 60 + minute) * 60 + second) * 1000
  return new Date(perthMidnight(year, month, day).getTime() + sinceMidnight)
}

interface Run {
  start: Date
  end: Date
  endGuessed?: true
}

// With no end, or one before the start, it counts as on until midnight
function runOf(
  startText: string | null | undefined,
  endText: string | null | undefined,
): Run | undefined {
  const start = perthLocal(startText)
  if (!start) return undefined
  const end = perthLocal(endText)
  if (end && end > start) return { start, end }
  return { start, end: addDays(startOfPerthDay(start), 1), endGuessed: true }
}

// Each session is its own run, leaving out cancelled ones and the ones that only exist to sell a
// pass. With no sessions at all, the event's own start and end are the run.
function runsOf(event: ApiEvent): Run[] {
  const sessions = event.sessions?.sessions ?? []
  const runs =
    sessions.length > 0
      ? sessions
          .filter(
            (session) =>
              !isTrue(session.is_cancelled) &&
              !isTrue(session.is_for_tickets_only) &&
              (session.timezone ?? PERTH) === PERTH,
          )
          .map((session) => runOf(session.datetime_start, session.datetime_end))
      : [runOf(event.datetime_start, event.datetime_end)]
  return runs.filter(
    (run): run is Run =>
      run !== undefined &&
      run.end.getTime() - run.start.getTime() <= LONGEST_RUN_MS,
  )
}

// Out if Eventfinda files it under classes, or the name gives it away
export function isAnOuting({ name, category }: ApiEvent): boolean {
  const inClasses = [category?.id, category?.parent_id].some(
    (id) => toNumber(id) === CLASSES,
  )
  return !inClasses && !NOT_AN_OUTING.test(name ?? '')
}

// Its category, or its name when the category isn't one that says what kind of thing it is
export const typeOf = ({ name, category }: ApiEvent) =>
  eventType(name ?? '', CATEGORY_TYPES.get(category?.name?.trim() ?? ''))

const round = (value: number) => Math.round(value * 1e5) / 1e5

function coordinatesOf(
  point: ApiPoint | null | undefined,
): { lat: number; lon: number } | undefined {
  const lat = toNumber(point?.lat)
  const lon = toNumber(point?.lng)
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : undefined
}

// The event's own point, or its venue's when the event's is missing or empty
function positionOf(event: ApiEvent): { lat: number; lon: number } | undefined {
  const position =
    coordinatesOf(event.point) ?? coordinatesOf(event.location?.point)
  if (!position) return undefined
  const { lat, lon } = position
  const inBox =
    lat >= PERTH_BBOX.south &&
    lat <= PERTH_BBOX.north &&
    lon >= PERTH_BBOX.west &&
    lon <= PERTH_BBOX.east
  return inBox ? { lat: round(lat), lon: round(lon) } : undefined
}

function listingUrl(event: ApiEvent): string | undefined {
  if (event.url?.trim()) return event.url.trim()
  return event.url_slug?.trim()
    ? LISTING_BASE + event.url_slug.trim()
    : undefined
}

// "Rydges Fortitude Valley, Bowen Hills, Queensland" starts with the venue. With neither, it's left
// empty, so the maps link goes to the event's point instead of searching for "Perth".
function venueOf(event: ApiEvent): string {
  return (
    event.location?.name?.trim() ||
    event.location_summary?.split(',')[0].trim() ||
    ''
  )
}

// One event per session. Anything with no link back, nowhere in the box to pin, no time it can be
// trusted on or that isn't an outing gets left out.
export function toEvents(listed: ApiEvent[]): Event[] {
  return listed.flatMap((event) => {
    const name = event.name?.trim()
    const url = listingUrl(event)
    const position = positionOf(event)
    if (!name || !url || !position || isTrue(event.is_cancelled)) return []
    if (!isAnOuting(event)) return []
    const price = priceOf(event)
    const type = typeOf(event)
    return runsOf(event).map(({ start, end, endGuessed }) => ({
      id: `eventfinda:${event.id}:${toPerthIso(start).slice(0, 16)}`,
      kind: 'event' as const,
      name,
      ...(type && { type }),
      start: toPerthIso(start),
      end: toPerthIso(end),
      ...(endGuessed && { endGuessed }),
      allDay: false,
      venue: venueOf(event),
      ...position,
      ...price,
      url,
      source: 'eventfinda',
      credit: CREDIT,
    }))
  })
}

export interface Credentials {
  username: string
  password: string
}

// Both come from Actions secrets. A secret that isn't set reaches the step as an empty string, so
// empty counts as missing.
export function credentialsFrom(
  env: Record<string, string | undefined>,
): Credentials | undefined {
  const username = env.EVENTFINDA_USERNAME?.trim()
  const password = env.EVENTFINDA_PASSWORD
  return username && password ? { username, password } : undefined
}

// Their dates go in as UTC, like 2026-12-05 16:00:00
const utcText = (at: Date) => at.toISOString().slice(0, 19).replace('T', ' ')

function pageUrl(now: Date, page: number): string {
  const query = new URLSearchParams({
    point: `${CENTRE.lat},${CENTRE.lon}`,
    radius: String(RADIUS_KM),
    start_date: utcText(startOfPerthDay(now)),
    end_date: utcText(addDays(now, WINDOW_DAYS)),
    order: 'date',
    rows: String(ROWS),
    offset: String(page * ROWS),
    fields: FIELDS,
  })
  return `${EVENTS_URL}?${query}`
}

// What the free account actually sends, and the total Eventfinda says matched, so a run shows
// whether it got everything
export function describeListing(listed: ApiEvent[], total: number): string {
  const count = (test: (event: ApiEvent) => boolean) =>
    listed.filter(test).length
  const of = Number.isFinite(total) ? ` of ${total}` : ''
  return [
    `Eventfinda listed ${listed.length}${of} events`,
    `${count((event) => Boolean(event.point ?? event.location?.point))} with a point`,
    `${count((event) => (event.sessions?.sessions?.length ?? 0) > 0)} with sessions`,
    `${count((event) => (event.ticket_types?.ticket_types?.length ?? 0) > 0)} with ticket types`,
    `${count((event) => isTrue(event.is_free))} marked free`,
  ].join(', ')
}

// "Comedy 6, Jazz 4, Dance Classes 3, none 1", most first, then the names the outing filter took
// out, so the logs show whether it's taking too much
export function describeCategories(listed: ApiEvent[]): string[] {
  const counts = new Map<string, number>()
  for (const { category } of listed) {
    const name = category?.name?.trim() || 'none'
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const categories = [...counts]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .map(([name, count]) => `${name} ${count}`)
  const leftOut = listed
    .filter((event) => !isAnOuting(event))
    .map(({ name }) => name)
  return [
    `Eventfinda categories: ${categories.join(', ') || 'none'}`,
    `Not outings, left out: ${leftOut.join(', ') || 'none'}`,
  ]
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function eventfinda(
  { username, password }: Credentials,
  { pauseMs = PAUSE_MS, log = console.log } = {},
): EventSource {
  const authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
  return {
    name: 'Eventfinda',
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const now = new Date()
      const deadline = AbortSignal.timeout(TOTAL_TIMEOUT_MS)
      const listed: ApiEvent[] = []
      let total = Number.NaN
      for (let page = 0; page < MOST_PAGES; page++) {
        if (page > 0) await pause(pauseMs)
        const response = await fetcher(pageUrl(now, page), {
          headers: {
            Authorization: authorization,
            'User-Agent':
              'out-and-about (https://github.com/mangomaza/out-and-about)',
          },
          signal: AbortSignal.any([
            deadline,
            AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          ]),
        })
        if (!response.ok) {
          throw new Error(`answered ${response.status} ${response.statusText}`)
        }
        const body = (await response.json()) as ApiPage
        const events = body.events ?? []
        if (!Array.isArray(events)) throw new Error('sent no events list')
        listed.push(...events)
        total = toNumber(body['@attributes']?.count)
        if (events.length < ROWS || listed.length >= total) break
      }
      log(describeListing(listed, total))
      describeCategories(listed).forEach((line) => log(line))
      return toEvents(listed)
    },
  }
}
