import type { Event } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  BELMONT_SUBURBS,
  BELMONT_VENUES,
  type Venue,
} from './council-venues.ts'
import {
  cleanText,
  councilRequests,
  filedUnder,
  isAnOuting,
  perthDate,
  priceOf,
  sessionOn,
  typeOf,
  venueFromPlaces,
  venueIn,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import type { Run } from './fremantle.ts'

// The City of Belmont's events page fills itself from its own JSON API, every upcoming session
// with its day, times, place, categories and price. On 7 Dec it had 38, so one request for 200 is
// the lot and there are no pages to fetch (ADR-040).
const SITE = 'https://www.belmont.wa.gov.au'
const LIST = `${SITE}/api/events/getevents?key=&categories=&sortby=date-asc&pageoffset=0&numitems=200&usepaging=true&onlyfuture=true`
const SOURCE = 'belmont'
const NAME = 'City of Belmont'
const CREDIT = `Events from the ${NAME}`

// One session, every part of which might be missing
export interface ApiEvent {
  id?: number | null
  title?: string | null
  // Like 2026-12-12T17:00:00, the day and start time in Perth
  start?: string | null
  // Like 17:00 and 21:00
  starttime?: string | null
  endtime?: string | null
  // The session's page, open at its day
  url?: string | null
  // The venue's name, sometimes with the room first or the address after it
  eventplacename?: string | null
  eventcategorieslist?: { EventCategoryName?: string | null }[] | null
  // Like "Free" or "$10 for City of Belmont residents, $15 for Non-residents"
  eventprice?: string | null
}

interface Listed {
  id: number
  url: string
  name: string
  day: string
  run?: Run
  venue: string
  categories: string[]
  cost: string
}

const DAY = /^\d{4}-\d{2}-\d{2}/

// The sessions with a name, a day and a page
function listedIn(sessions: ApiEvent[]): Listed[] {
  return sessions.flatMap((item) => {
    const name = cleanText(item.title)
    const day = DAY.exec(item.start ?? '')?.[0]
    if (!name || !day || !URL.canParse(item.url ?? '', SITE)) return []
    return [
      {
        id: Number(item.id),
        url: new URL(item.url ?? '', SITE).href,
        name,
        day,
        run: sessionOn(day, item.starttime ?? '', item.endtime ?? ''),
        venue: cleanText(item.eventplacename),
        categories: (item.eventcategorieslist ?? [])
          .map(({ EventCategoryName }) => cleanText(EventCategoryName))
          .filter(Boolean),
        // Its own page shows a blank price as Free
        cost: cleanText(item.eventprice) || 'Free',
      },
    ]
  })
}

// The Belmont Blockbusters are films at Reading Cinemas, filed under who they're for, but their
// names are only the series and the film, like "Belmont Blockbusters 2027 | Dune: Part Three"
const AT_THE_CINEMA = /\bcinemas?\b/i

const isOuting = ({ name, categories, venue }: Listed) =>
  isAnOuting(name, filedUnder(categories, venue)) ||
  (AT_THE_CINEMA.test(venue) && isAnOuting(name, []))

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

function toEvent(listed: Listed, run: Run, venue: Venue): Event {
  const type = AT_THE_CINEMA.test(listed.venue)
    ? 'film'
    : typeOf(listed.name, listed.categories)
  return {
    id: `${SOURCE}:${listed.id}:${toPerthIso(run.start).slice(0, 16)}`,
    kind: 'event',
    name: listed.name,
    ...(type && { type }),
    start: toPerthIso(run.start),
    end: toPerthIso(run.end),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(listed.cost),
    url: listed.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function belmontEvents({
  log = console.log,
  places = [],
  now,
}: {
  log?: (line: string) => void
  places?: Place[]
  now?: Date
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const { request, count } = councilRequests(fetcher)
      const reply = (await (await request(LIST)).json()) as {
        results?: unknown
      } | null
      if (!Array.isArray(reply?.results)) throw new Error('sent no events list')
      const listed = listedIn(reply.results as ApiEvent[])
      const lastDay = perthDate(addDays(now ?? new Date(), WINDOW_DAYS))
      const due = listed.filter(({ day }) => day <= lastDay)
      log(
        `${NAME} listed ${listed.length} upcoming sessions, ${due.length} of them on by ${lastDay}`,
      )
      const outings = due.filter(isOuting)
      const notOutings = due.filter((item) => !outings.includes(item))
      const untimed = outings.filter(({ run }) => !run)
      log(
        `${NAME}, not outings, left out: ${distinct(notOutings.map(({ name }) => name))}`,
      )
      log(
        `${NAME}, no set times, left out: ${distinct(untimed.map(({ name }) => name))}`,
      )

      const fromPlaces: string[] = []
      const unplaced: string[] = []
      // The table, then the app's parks
      const venueOf = (place: string) => {
        const listedVenue = venueIn(place, BELMONT_VENUES)
        if (listedVenue || !place) return listedVenue
        const venue = venueFromPlaces(place, places, BELMONT_SUBURBS)
        if (venue) fromPlaces.push(place)
        return venue
      }
      const events = outings.flatMap(({ run, ...item }) => {
        if (!run) return []
        const venue = venueOf(item.venue)
        if (!venue) {
          unplaced.push(`${item.venue || 'none'} (${item.name})`)
          return []
        }
        return [toEvent(item, run, venue)]
      })
      log(
        `${NAME}, venues found among the app's parks: ${distinct(fromPlaces)}`,
      )
      log(`${NAME}, unknown venues, left out: ${distinct(unplaced)}`)
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      return events
    },
  }
}
