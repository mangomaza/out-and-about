import type { Event } from '../src/event.ts'
import { addDays, startOfPerthDay, toPerthIso } from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import { councilRequests, perthDate } from './councils.ts'
import { eventType } from './event-types.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'

// WASO's what's on page is Next.js, and the data it hands the page has every performance coming
// up, each with its start, venue and status, and whether the event is free, so one request is the
// lot (ADR-049)
const SITE = 'https://www.waso.com.au'
export const WHATS_ON = `${SITE}/whats-on`
const SOURCE = 'waso'
const NAME = 'WASO'
const CREDIT = 'Events from the West Australian Symphony Orchestra'

// The places its performances were at on 7 Dec 2026, by the name it gives them, each with the
// point of the OpenStreetMap element in the comment. The Perth Concert Hall is shut until 2028, so
// it's not here, and the regional tour's Bunbury, Albany and Mandurah are outside the app's area.
const VENUES = new Map<string, Venue>([
  // way/36993401
  ['Burswood Park', { name: 'Burswood Park', lat: -31.96216, lon: 115.89786 }],
  // way/5319882
  ['Claremont Park', { name: 'Claremont Park', lat: -31.9841, lon: 115.78253 }],
  // node/8859333158
  ['Duxton Hotel', { name: 'Duxton Hotel', lat: -31.95794, lon: 115.86483 }],
  // way/68874563, Government House
  [
    'Government House Ballroom',
    { name: 'Government House Ballroom', lat: -31.95702, lon: 115.86147 },
  ],
  // way/194941644, the State Theatre Centre
  [
    'Heath Ledger Theatre',
    { name: 'Heath Ledger Theatre', lat: -31.94988, lon: 115.85942 },
  ],
  // way/147743499
  [
    "His Majesty's Theatre",
    { name: "His Majesty's Theatre", lat: -31.95305, lon: 115.85438 },
  ],
  // way/4995121
  [
    'Octagon Theatre',
    { name: 'Octagon Theatre', lat: -31.97727, lon: 115.81929 },
  ],
  // way/150405797
  ['RAC Arena', { name: 'RAC Arena', lat: -31.94823, lon: 115.85207 }],
  // way/219386986, the Perth Convention and Exhibition Centre
  [
    'Riverside Theatre, PCEC, Perth',
    { name: 'Riverside Theatre, PCEC', lat: -31.95657, lon: 115.85242 },
  ],
  // way/146999979
  [
    "St Mary's Cathedral",
    { name: "St Mary's Cathedral", lat: -31.95542, lon: 115.86659 },
  ],
  // way/194941644, the State Theatre Centre
  [
    'Studio Underground',
    { name: 'Studio Underground', lat: -31.94988, lon: 115.85942 },
  ],
  // way/4995117, the University Club
  ['UWA Club', { name: 'UWA Club', lat: -31.97844, lon: 115.81981 }],
  // way/672206766
  ['Winthrop Hall', { name: 'Winthrop Hall', lat: -31.97695, lon: 115.81787 }],
])

// The schools' concerts are booked by schools and the donors' evenings are invitation only, and a
// sold out one can't be gone to
const NOT_PUBLIC = new Set([
  'SchoolBookings',
  'DonorPatronExclusive',
  'SoldOut',
])

export interface Performance {
  eventId: string
  name: string
  route: string
  // Perth's time with no offset, like 2026-12-12T16:00:00
  start: string
  venue?: string
  status: string
  free: boolean
}

interface WasoEvent {
  id?: string
  name?: string
  route?: string
  freeTicketed?: boolean
  freeUnticketed?: boolean
  performances?: {
    date?: string
    status?: string
    venue?: { name?: string } | null
  }[]
}

const NEXT_DATA =
  /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/

// The events list sits a few blocks deep in the page's content grid, so it's found by its name
function eventsIn(data: unknown): WasoEvent[] | undefined {
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = eventsIn(item)
      if (found) return found
    }
  } else if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    const listed = record.ssrWhatsOnEventsData as
      { events?: WasoEvent[] } | undefined
    if (Array.isArray(listed?.events)) return listed.events
    for (const value of Object.values(record)) {
      const found = eventsIn(value)
      if (found) return found
    }
  }
  return undefined
}

export function readWhatsOn(html: string): Performance[] {
  const json = NEXT_DATA.exec(html)?.[1]
  const events = json && eventsIn(JSON.parse(json))
  if (!events) throw new Error("sent a page with no what's on data in it")
  return events.flatMap((event) =>
    (event.performances ?? []).flatMap((performance) =>
      event.id && event.name && event.route && performance.date
        ? [
            {
              eventId: event.id,
              name: event.name,
              route: event.route,
              start: performance.date,
              ...(performance.venue?.name && {
                venue: performance.venue.name,
              }),
              status: performance.status ?? '',
              free: Boolean(event.freeTicketed || event.freeUnticketed),
            },
          ]
        : [],
    ),
  )
}

// WASO doesn't say how long a concert runs, so it's on until midnight, the same as a Visit Perth
// session with no end
function toEvent(performance: Performance, venue: Venue): Event {
  const start = new Date(`${performance.start}+08:00`)
  const type = eventType(performance.name, 'live music')
  return {
    id: `${SOURCE}:${performance.eventId}:${toPerthIso(start).slice(0, 16)}`,
    kind: 'event',
    name: performance.name,
    ...(type && { type }),
    start: toPerthIso(start),
    end: toPerthIso(addDays(startOfPerthDay(start), 1)),
    endGuessed: true,
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    // A free ticket is still free, and anything else is sold at WASO's box office, whose prices
    // aren't in the page
    price: performance.free ? 'free' : 'paid',
    url: `${SITE}${performance.route}`,
    source: SOURCE,
    credit: CREDIT,
  }
}

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

export function waso({
  log = console.log,
  now,
}: {
  log?: (line: string) => void
  now?: Date
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const at = now ?? new Date()
      const { request, count } = councilRequests(fetcher)
      const performances = readWhatsOn(await (await request(WHATS_ON)).text())
      if (performances.length === 0) {
        throw new Error("sent a what's on page with no performances on it")
      }
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))
      const due = performances.filter(
        ({ start }) =>
          start.slice(0, 10) >= perthDate(at) && start.slice(0, 10) <= lastDay,
      )
      const events = new Set(performances.map(({ eventId }) => eventId))
      log(
        `${NAME} listed ${performances.length} performances of ${events.size} events, ${due.length} of them on by ${lastDay}`,
      )

      const notPublic: string[] = []
      const unplaced: string[] = []
      const kept = due.flatMap((performance) => {
        const venue = VENUES.get(performance.venue ?? '')
        if (NOT_PUBLIC.has(performance.status)) notPublic.push(performance.name)
        else if (!venue) {
          unplaced.push(`${performance.venue ?? 'none'} (${performance.name})`)
        } else return [toEvent(performance, venue)]
        return []
      })
      const upcoming = kept.filter(({ end }) => new Date(end) > at)
      log(
        `${NAME}, donors', schools' or sold out, left out: ${distinct(notPublic)}`,
      )
      log(`${NAME}, unknown venues, left out: ${distinct(unplaced)}`)
      const requests = count()
      log(
        `${NAME} kept ${upcoming.length} sessions from ${requests} request${requests === 1 ? '' : 's'}`,
      )
      return upcoming
    },
  }
}
