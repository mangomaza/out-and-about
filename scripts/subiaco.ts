import type { Event } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  SUBIACO_SUBURBS,
  SUBIACO_VENUES,
  type Venue,
} from './council-venues.ts'
import {
  MOST_EVENT_PAGES,
  MOST_LISTING_PAGES,
  PAGE_SIZE,
  PAUSE_MS,
  type Request,
  cleanText,
  councilRequests,
  filedUnder,
  isAnOuting,
  pause,
  perthDate,
  priceOf,
  sessionOn,
  typeOf,
  venueFromPlaces,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import type { Run } from './fremantle.ts'

// The City of Subiaco's events page lists its sessions from the site's public content API, Umbraco's
// Delivery API, and each session sits under its event, which has the venue and the cost (ADR-042)
const SITE = 'https://www.subiaco.wa.gov.au'
const API = `${SITE}/umbraco/delivery/api/v2/content`
const SOURCE = 'subiaco'
const NAME = 'City of Subiaco'
const CREDIT = `Events from the ${NAME}`
// The events page, which every event and its sessions sit under
const EVENTS_PAGE_ID = '5a7d1c1b-4ed1-46b3-8bcb-91a04bb89eac'

// The same query the events page makes, from today on, in order
export const schedulesUrl = (today: string, page: number) =>
  `${API}?fetch=descendants:${EVENTS_PAGE_ID}&skip=${(page - 1) * PAGE_SIZE}&take=${PAGE_SIZE}&filter=contentType:eventSchedule&sort=sortDate:asc&filter=minDate:${today}&filter=listableEventsOnly:true`

const itemUrl = (path: string) =>
  `${API}/item${path}?expand=properties%5Bvenue%5D`

// One session, every part of which might be missing
export interface Schedule {
  // Like /see-do/good-to-know/events/manual-events/2026/october/subi-night-market-2026-27-bf1de9cd/2026-12-12/
  route?: { path?: string | null } | null
  properties?: {
    title?: string | null
    // Like 2026-12-12T00:00:00, 17:00:00 and 21:00:00
    date?: string | null
    startTime?: string | null
    endTime?: string | null
    location?: string | null
    categoryNames?: string[] | null
    // The session's page, like /see-do/good-to-know/events/subi-night-market-2026-27-bf1de9cd?a=3a448f9f
    url?: string | null
  } | null
}

interface Schedules {
  total?: number | null
  items?: Schedule[] | null
}

export interface EventItem {
  properties?: {
    venue?:
      | {
          properties?: {
            venueName?: string | null
            venueLatitude?: number | null
            venueLongitude?: number | null
          } | null
        }[]
      | null
    eventCostText?: string | null
  } | null
}

interface Listed {
  // The event's path in the API, the same for each of its sessions
  event: string
  url: string
  name: string
  day: string
  run?: Run
  location: string
  categories: string[]
}

const DAY = /^\d{4}-\d{2}-\d{2}/
// A session's path ends in its day, and what's before that is its event's
const LAST_PART = /[^/]+\/?$/

// The sessions with a name, a day and an event, on Subiaco's own site, whatever a link says
function listedIn(schedules: Schedule[]): Listed[] {
  return schedules.flatMap(({ route, properties }) => {
    const name = cleanText(properties?.title)
    const day = DAY.exec(properties?.date ?? '')?.[0]
    const event = (route?.path ?? '').replace(LAST_PART, '')
    const url = new URL(properties?.url ?? '', SITE)
    if (!name || !day || !event.startsWith('/') || url.origin !== SITE) {
      return []
    }
    return [
      {
        event,
        url: url.href,
        name,
        day,
        run: sessionOn(
          day,
          properties?.startTime ?? '',
          properties?.endTime ?? '',
        ),
        location: cleanText(properties?.location),
        categories: (properties?.categoryNames ?? []).map(cleanText),
      },
    ]
  })
}

async function listUpcoming(
  request: Request,
  today: string,
  pauseMs: number,
): Promise<Schedule[]> {
  const schedules: Schedule[] = []
  for (let page = 1; page <= MOST_LISTING_PAGES; page++) {
    if (page > 1) await pause(pauseMs)
    const response = await request(schedulesUrl(today, page))
    const found = (await response.json()) as Schedules | null
    if (!Array.isArray(found?.items)) throw new Error('sent no events list')
    schedules.push(...found.items)
    if (
      found.items.length < PAGE_SIZE ||
      schedules.length >= Number(found.total)
    ) {
      break
    }
  }
  return schedules
}

// Some venues' points are rounded to two decimals, like Market Square Park's -31.94, 115.83, which
// is half a kilometre out, so those go by the table
const rounded = (degrees: number) =>
  Math.abs(degrees * 100 - Math.round(degrees * 100)) < 1e-6

const ownPoint = (
  name: string,
  lat: number | null | undefined,
  lon: number | null | undefined,
): Venue | undefined =>
  typeof lat === 'number' &&
  typeof lon === 'number' &&
  !rounded(lat) &&
  !rounded(lon)
    ? { name, lat, lon }
    : undefined

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

function toEvent(listed: Listed, run: Run, venue: Venue, cost: string): Event {
  const slug = listed.event.split('/').filter(Boolean).pop()
  const type = typeOf(listed.name, listed.categories)
  return {
    id: `${SOURCE}:${slug}:${toPerthIso(run.start).slice(0, 16)}`,
    kind: 'event',
    name: listed.name,
    ...(type && { type }),
    start: toPerthIso(run.start),
    end: toPerthIso(run.end),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(cost),
    url: listed.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function subiacoEvents({
  pauseMs = PAUSE_MS,
  log = console.log,
  places = [],
  now,
}: {
  pauseMs?: number
  log?: (line: string) => void
  places?: Place[]
  now?: Date
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const today = now ?? new Date()
      const { request, count } = councilRequests(fetcher)
      const listed = listedIn(
        await listUpcoming(request, perthDate(today), pauseMs),
      )
      const lastDay = perthDate(addDays(today, WINDOW_DAYS))
      const due = listed.filter(({ day }) => day <= lastDay)
      log(
        `${NAME} listed ${listed.length} upcoming sessions, ${due.length} of them on by ${lastDay}`,
      )
      const notOutings = due.filter(
        ({ name, categories, location }) =>
          !isAnOuting(name, filedUnder(categories, location)),
      )
      const outings = due.filter((item) => !notOutings.includes(item))
      const untimed = outings.filter(({ run }) => !run)
      log(
        `${NAME}, not outings, left out: ${distinct(notOutings.map(({ name }) => name))}`,
      )
      log(
        `${NAME}, no set times, left out: ${distinct(untimed.map(({ name }) => name))}`,
      )

      // One event per outing, for its venue and its cost, however many sessions it has
      const timed = outings.filter(({ run }) => run)
      const eventPaths = [...new Set(timed.map(({ event }) => event))]
      if (eventPaths.length > MOST_EVENT_PAGES) {
        log(
          `Only fetching the first ${MOST_EVENT_PAGES} of ${eventPaths.length} ${NAME} events`,
        )
      }
      const found = new Map<string, EventItem>()
      const failures: string[] = []
      for (const path of eventPaths.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        try {
          const response = await request(itemUrl(path))
          found.set(path, ((await response.json()) ?? {}) as EventItem)
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
        }
      }

      const fromPlaces: string[] = []
      const unplaced: string[] = []
      const events = timed.flatMap((item) => {
        const eventItem = found.get(item.event)
        if (!eventItem || !item.run) return []
        const own = eventItem.properties?.venue?.[0]?.properties
        const name = cleanText(own?.venueName) || item.location
        let venue =
          ownPoint(name, own?.venueLatitude, own?.venueLongitude) ??
          SUBIACO_VENUES.get(name)
        if (!venue && name) {
          venue = venueFromPlaces(name, places, SUBIACO_SUBURBS)
          if (venue) fromPlaces.push(name)
        }
        if (!venue) {
          unplaced.push(`${name || 'none'} (${item.name})`)
          return []
        }
        const cost = cleanText(eventItem.properties?.eventCostText)
        return [toEvent(item, item.run, venue, cost)]
      })
      log(
        `${NAME}, venues found among the app's parks: ${distinct(fromPlaces)}`,
      )
      log(`${NAME}, unknown venues, left out: ${distinct(unplaced)}`)
      log(
        `${NAME} events: ${found.size} fetched, ${failures.length} failed, ${events.length} sessions`,
      )
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      if (failures.length > 0 && found.size === 0) {
        throw new Error(`every event failed, like ${failures[0]}`)
      }
      return events
    },
  }
}
