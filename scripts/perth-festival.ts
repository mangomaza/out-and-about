import type { Event, EventType, Price } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import { eventType } from './event-types.ts'
import {
  type EventSource,
  type Fetcher,
  NOT_AN_OUTING,
  WINDOW_DAYS,
  upcomingEvents,
} from './events.ts'
import { midnightOf, startOf, tally } from './fringe-world.ts'
import { PERTH_BBOX } from './places.ts'

// Perth Festival, 5 to 28 Feb in 2027, with its Lotterywest Films season from late November to
// March. Its website gets the program from its CMS's public content API, Umbraco's Delivery API,
// where each event has its performances, and each of those its venue with a point and its days
// with their session times (ADR-046).
const SITE = 'https://www.perthfestival.com.au'
const API = 'https://cms.perthfestival.com.au/umbraco/delivery/api/v2/content'
// The season's program, which the next one will sit next to as season-2028
const SEASON = '/program/season-2027/'
const SOURCE = 'perth-festival'
const NAME = 'Perth Festival'
const CREDIT = 'Events from Perth Festival'
const USER_AGENT = 'out-and-about (https://github.com/mangomaza/out-and-about)'

// 88 events on 7 Dec, so one page is the lot, and the cap only stops a run that's gone wrong
const PAGE_SIZE = 100
const MOST_PAGES = 5
const PAUSE_MS = 1000
const REQUEST_TIMEOUT_MS = 20_000
const TOTAL_TIMEOUT_MS = 60_000
const MINUTE_MS = 60 * 1000

// Only what the source reads, which takes a page from about 2 MB to 300 KB, with each venue's
// point brought in from its own item
const FIELDS =
  'properties[eventTypes,eventSubTypes,performances[properties[venues[properties[latitude,longitude]],dates[properties[dateFrom,dateTo,sessions[properties[time,duration,status]]]],tickets,displayTicketPriceRange]]]'
const EXPAND = 'properties[performances[properties[venues]]]'

export function programUrl(page: number): string {
  const query = new URLSearchParams({
    fetch: `descendants:${SEASON}`,
    filter: 'contentType:eventDetail',
    skip: String((page - 1) * PAGE_SIZE),
    take: String(PAGE_SIZE),
    fields: FIELDS,
    expand: EXPAND,
  })
  return `${API}?${query}`
}

// What the API sends, every part of which might be missing. Its lists of blocks wrap each one's
// properties in a content object.
interface Blocks<Properties> {
  items?: { content?: { properties?: Properties | null } | null }[] | null
}

interface SessionTime {
  // Like 7:30 PM
  time?: string | null
  // Minutes, like "105"
  duration?: string | null
  // Like Stand By, Door Sales Only or Past Event
  status?: string | null
}

interface Performance {
  venues?:
    | {
        name?: string | null
        properties?: {
          latitude?: string | null
          longitude?: string | null
        } | null
      }[]
    | null
  dates?: Blocks<{
    // Midnight on the first and last day, like 2027-02-05T00:00:00
    dateFrom?: string | null
    dateTo?: string | null
    sessions?: Blocks<SessionTime> | null
  }> | null
  tickets?: Blocks<{ price?: number | null }> | null
  // Whether the event's page shows the ticket prices
  displayTicketPriceRange?: boolean | null
}

interface ProgramItem {
  name?: string | null
  // Like /program/season-2027/rohtko/
  route?: { path?: string | null } | null
  properties?: {
    eventTypes?: { name?: string | null }[] | null
    eventSubTypes?: { name?: string | null }[] | null
    performances?: Blocks<Performance> | null
  } | null
}

interface Program {
  total?: number | null
  items?: ProgramItem[] | null
}

interface Point {
  lat: number
  lon: number
}

interface Session {
  slug: string
  name: string
  url: string
  categories: string[]
  day: string
  time: string
  minutes?: number
  status: string
  venue: string
  point?: Point
  price: Price
  priceFrom?: number
}

const contents = <Properties>(blocks: Blocks<Properties> | null | undefined) =>
  (blocks?.items ?? []).flatMap(({ content }) =>
    content?.properties ? [content.properties] : [],
  )

const cleanText = (text: string | null | undefined) =>
  (text ?? '').replace(/\s+/g, ' ').trim()

const round = (degrees: number) => Math.round(degrees * 1e5) / 1e5

function pointOf(latitude?: string | null, longitude?: string | null) {
  const [lat, lon] = [Number(latitude ?? NaN), Number(longitude ?? NaN)]
  return Number.isFinite(lat) && Number.isFinite(lon)
    ? { lat: round(lat), lon: round(lon) }
    : undefined
}

// Free when the festival tags it Free or every ticket is $0, and from the cheapest ticket only
// when the event's page shows the prices, since one that doesn't, like Aborn: Boola boorn's $49,
// has a reason not to
function priceOf(
  categories: string[],
  performance: Performance,
): { price: Price; priceFrom?: number } {
  const prices = contents(performance.tickets).flatMap(({ price }) =>
    typeof price === 'number' && Number.isFinite(price) ? [price] : [],
  )
  if (
    categories.includes('Free') ||
    (prices.length > 0 && prices.every((price) => price === 0))
  ) {
    return { price: 'free' }
  }
  const paid = prices.filter((price) => price > 0)
  return performance.displayTicketPriceRange && paid.length > 0
    ? { price: 'paid', priceFrom: Math.min(...paid) }
    : { price: 'paid' }
}

const DAY = /^\d{4}-\d{2}-\d{2}/

// Every session in the program, and the events whose days have no session times, like the free
// gigs at East Perth Power Station that only say when the gates open. A link has to be on the
// festival's own site, whatever the path says.
function sessionsIn(items: ProgramItem[]): {
  sessions: Session[]
  untimed: string[]
} {
  const sessions: Session[] = []
  const untimed: string[] = []
  for (const item of items) {
    const name = cleanText(item.name)
    const url = new URL(item.route?.path ?? '', SITE)
    const slug = url.pathname.split('/').filter(Boolean).pop()
    if (!name || !slug || url.origin !== SITE) continue
    const categories = [
      ...(item.properties?.eventTypes ?? []),
      ...(item.properties?.eventSubTypes ?? []),
    ].map(({ name }) => cleanText(name))
    let timed = false
    for (const performance of contents(item.properties?.performances)) {
      const venue = performance.venues?.[0]
      const price = priceOf(categories, performance)
      for (const { dateFrom, dateTo, sessions: times } of contents(
        performance.dates,
      )) {
        const day = DAY.exec(dateFrom ?? '')?.[0]
        // A run of days with times hasn't come up, and which days it means would be a guess
        if (!day || day !== DAY.exec(dateTo ?? '')?.[0]) continue
        for (const { time, duration, status } of contents(times)) {
          timed = true
          sessions.push({
            slug,
            name,
            url: `${url.origin}${url.pathname.replace(/\/$/, '')}`,
            categories,
            day,
            time: cleanText(time),
            minutes: /^\d+$/.test(duration ?? '')
              ? Number(duration)
              : undefined,
            status: cleanText(status),
            venue: cleanText(venue?.name),
            point: pointOf(
              venue?.properties?.latitude,
              venue?.properties?.longitude,
            ),
            ...price,
          })
        }
      }
    }
    if (!timed) untimed.push(name)
  }
  return { sessions, untimed }
}

// The festival's own categories. Opera is theatre, the same as the name rules (ADR-026). Family is
// on its free gigs too, so it only says it's for kids when nothing else says what it is.
const CATEGORY_TYPES: Record<string, EventType> = {
  Music: 'live music',
  Theatre: 'theatre',
  Opera: 'theatre',
  Dance: 'dance',
  Film: 'film',
  Exhibition: 'exhibition',
}

function typeOf({ name, categories }: Session): EventType | undefined {
  const said = categories.find((category) =>
    Object.hasOwn(CATEGORY_TYPES, category),
  )
  return eventType(
    name,
    said === undefined ? undefined : CATEGORY_TYPES[said],
    categories.includes('Family') ? 'kids' : undefined,
  )
}

// The festival's FAQ says Standby means it's sold every ticket it had
const SOLD_OUT = /^(?:stand ?by|sold out|cancell?ed)$/i

const isInPerth = ({ lat, lon }: Point) =>
  lat >= PERTH_BBOX.south &&
  lat <= PERTH_BBOX.north &&
  lon >= PERTH_BBOX.west &&
  lon <= PERTH_BBOX.east

// With no length it counts as on until midnight, the same as a FRINGE WORLD session with none
function toEvent(session: Session, point: Point): Event | undefined {
  const start = startOf(session)
  if (!start) return undefined
  const end =
    session.minutes === undefined
      ? addDays(midnightOf(session.day), 1)
      : new Date(start.getTime() + session.minutes * MINUTE_MS)
  const type = typeOf(session)
  return {
    id: `${SOURCE}:${session.slug}:${toPerthIso(start).slice(0, 16)}`,
    kind: 'event',
    name: session.name,
    ...(type && { type }),
    start: toPerthIso(start),
    end: toPerthIso(end),
    allDay: false,
    venue: session.venue,
    lat: point.lat,
    lon: point.lon,
    price: session.price,
    ...(session.priceFrom !== undefined && { priceFrom: session.priceFrom }),
    url: session.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Get = (url: string) => Promise<Response>

async function listProgram(get: Get, pauseMs: number): Promise<ProgramItem[]> {
  const items: ProgramItem[] = []
  for (let page = 1; page <= MOST_PAGES; page++) {
    if (page > 1) await pause(pauseMs)
    const found = (await (await get(programUrl(page))).json()) as Program | null
    if (!Array.isArray(found?.items)) throw new Error('sent no program')
    items.push(...found.items)
    if (found.items.length < PAGE_SIZE || items.length >= Number(found.total)) {
      break
    }
  }
  return items
}

const perthDate = (at: Date) => toPerthIso(at).slice(0, 10)

export function perthFestival({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: {
  pauseMs?: number
  log?: (line: string) => void
  // Only for the tests, whose saved program is from 7 Dec
  now?: Date
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const today = now ?? new Date()
      const deadline = AbortSignal.timeout(TOTAL_TIMEOUT_MS)
      let requests = 0
      const get: Get = async (url) => {
        requests += 1
        const response = await fetcher(url, {
          headers: { 'Start-Item': 'website', 'User-Agent': USER_AGENT },
          signal: AbortSignal.any([
            deadline,
            AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          ]),
        })
        if (!response.ok) {
          throw new Error(`answered ${response.status} ${response.statusText}`)
        }
        return response
      }

      const items = await listProgram(get, pauseMs)
      const { sessions, untimed } = sessionsIn(items)
      const upcoming = sessions.filter(({ day }) => day >= perthDate(today))
      log(
        `${NAME} listed ${sessions.length} sessions from ${items.length} events, ${upcoming.length} of them still to come`,
      )

      const notOutings: string[] = []
      const soldOut: string[] = []
      const unplaced: string[] = []
      const unreadable: string[] = []
      const events: Event[] = []
      for (const session of upcoming) {
        const { name, point } = session
        if (NOT_AN_OUTING.test(name)) notOutings.push(name)
        else if (SOLD_OUT.test(session.status)) soldOut.push(name)
        else if (!point || !isInPerth(point)) {
          unplaced.push(`${session.venue || 'no venue'} (${name})`)
        } else {
          const event = toEvent(session, point)
          if (event) events.push(event)
          else unreadable.push(`${session.time || 'no time'} (${name})`)
        }
      }
      log(
        `${NAME}, dates but no session times, left out: ${untimed.join(', ') || 'none'}`,
      )
      log(`${NAME}, not outings, left out: ${tally(notOutings)}`)
      log(`${NAME}, Standby or sold out, left out: ${tally(soldOut)}`)
      log(
        `${NAME}, nowhere to pin or outside Perth, left out: ${tally(unplaced)}`,
      )
      log(`${NAME}, times it couldn't read, left out: ${tally(unreadable)}`)
      const due = upcomingEvents(events, today).length
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(
        `${NAME} kept ${events.length} sessions, ${due} of them in the next ${WINDOW_DAYS} days, and took ${requests} request${requests === 1 ? '' : 's'} in ${seconds} s`,
      )
      return events
    },
  }
}
