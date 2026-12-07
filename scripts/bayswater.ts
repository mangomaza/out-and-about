import type { Event } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  BAYSWATER_SUBURBS,
  BAYSWATER_VENUES,
  type Venue,
} from './council-venues.ts'
import {
  MOST_EVENT_PAGES,
  PAUSE_MS,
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
  venueIn,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import type { Run } from './fremantle.ts'

// The City of Bayswater's what's on page gets its events from its own search, which sends back
// HTML: a page of cards, plus a calendar with a link for every day each event's on for the next
// year. On 7 Dec that was 24 events, so the calendar is the list, and each outing's page has its
// time, place, tags and whether it's free (ADR-040).
const SITE = 'https://www.bayswater.wa.gov.au'
const SEARCH = `${SITE}/aapi/events/search?keyword=&page=1`
const SOURCE = 'bayswater'
const NAME = 'City of Bayswater'
const CREDIT = `Events from the ${NAME}`

const CALENDAR_LINK =
  /<a href="(\/[^"?]*)\?calendardate=(\d{4}-\d{2}-\d{2})"\s+data-fullname="([^"]*)"/g
// "Free event / Accessible event", or not there at all
const PRICE_TAG = /<span class="listingitem-tag">([^<]*)<\/span>/
const TIME =
  /<div class="iteminfo-right eventinfo-time">\s*<strong>TIME<\/strong>\s*<p>([^<]*)<\/p>/i
const WHERE = /<div class="eventinfo-where">[\s\S]*?<span>([^<]*)<\/span>/
const TAGS = /<div class="eventinfo-tags">([\s\S]*?)<\/ul>/
const TAG = /<a [^>]*>([^<]*)<\/a>/g

interface Listed {
  url: string
  slug: string
  name: string
  days: string[]
}

interface Page {
  cost: string
  times?: { from: string; to: string }
  venue: string
  tags: string[]
}

// Each event with every day the calendar has it on
function listedIn(html: string): Listed[] {
  const byPage = new Map<string, Listed>()
  for (const [, path, day, fullName] of html.matchAll(CALENDAR_LINK)) {
    // Its links have capitals, and those answer with a redirect to the same page in lowercase
    const url = new URL(path.toLowerCase(), SITE).href
    const listed = byPage.get(url) ?? {
      url,
      slug: url.split('/').pop() ?? '',
      name: cleanText(fullName),
      days: [],
    }
    listed.days.push(day)
    byPage.set(url, listed)
  }
  return [...byPage.values()].filter(({ name }) => name)
}

// Like 5:30PM - 6:30PM, 9am - 10.30am or 5.30 – 8.30pm
const TIME_RANGE =
  /^(\d{1,2})(?:[.:](\d{2}))?\s*([ap]m)?\s*(?:-|–|to)\s*(\d{1,2})(?:[.:](\d{2}))?\s*([ap]m)$/i

const minutesOf = (hour: string, minute = '0', meridiem = '') =>
  ((Number(hour) % 12) + (/pm/i.test(meridiem) ? 12 : 0)) * 60 + Number(minute)

const clockOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

// The page's time as a 24 hour start and end, or undefined for "All day" or anything else
export function timesOf(
  text: string,
): { from: string; to: string } | undefined {
  const parts = TIME_RANGE.exec(text.trim())
  if (!parts) return undefined
  const [, fromHour, fromMinute, fromMeridiem, toHour, toMinute, toMeridiem] =
    parts
  const to = minutesOf(toHour, toMinute, toMeridiem)
  let from = minutesOf(fromHour, fromMinute, fromMeridiem ?? toMeridiem)
  // "11 - 1pm" starts in the morning
  if (!fromMeridiem && from > to) from -= 12 * 60
  return { from: clockOf(from), to: clockOf(to) }
}

function readPage(html: string): Page {
  const time = TIME.exec(html)
  if (!time) throw new Error('no event time')
  return {
    cost: cleanText(PRICE_TAG.exec(html)?.[1]),
    times: timesOf(cleanText(time[1])),
    venue: cleanText(WHERE.exec(html)?.[1]),
    tags: [...(TAGS.exec(html)?.[1] ?? '').matchAll(TAG)]
      .map(([, tag]) => cleanText(tag))
      .filter(Boolean),
  }
}

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

function toEvent(listed: Listed, page: Page, run: Run, venue: Venue): Event {
  const type = typeOf(listed.name, page.tags)
  return {
    id: `${SOURCE}:${listed.slug}:${toPerthIso(run.start).slice(0, 16)}`,
    kind: 'event',
    name: listed.name,
    ...(type && { type }),
    start: toPerthIso(run.start),
    end: toPerthIso(run.end),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(page.cost),
    url: listed.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function bayswaterEvents({
  log = console.log,
  places = [],
  now,
  pauseMs = PAUSE_MS,
}: {
  log?: (line: string) => void
  places?: Place[]
  now?: Date
  pauseMs?: number
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const { request, count } = councilRequests(fetcher)
      const listed = listedIn(await (await request(SEARCH)).text())
      if (listed.length === 0) throw new Error('sent no calendar')
      const lastDay = perthDate(addDays(now ?? new Date(), WINDOW_DAYS))
      const due = listed.filter(({ days }) =>
        days.some((day) => day <= lastDay),
      )
      log(
        `${NAME} listed ${listed.length} upcoming events, ${due.length} of them on by ${lastDay}`,
      )

      // The name's enough to leave out a workshop or a club before fetching its page
      const notOutings = due.filter(({ name }) => !isAnOuting(name, []))
      const toFetch = due.filter((item) => !notOutings.includes(item))
      if (toFetch.length > MOST_EVENT_PAGES) {
        log(
          `Only fetching the first ${MOST_EVENT_PAGES} of ${toFetch.length} ${NAME} events`,
        )
      }
      const found = new Map<Listed, Page>()
      const failures: string[] = []
      for (const item of toFetch.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        try {
          found.set(item, readPage(await (await request(item.url)).text()))
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
        }
      }

      const untimed: string[] = []
      const fromPlaces: string[] = []
      const unplaced: string[] = []
      // The table, then the app's parks
      const venueOf = (place: string) => {
        const listedVenue = venueIn(place, BAYSWATER_VENUES)
        if (listedVenue || !place) return listedVenue
        const venue = venueFromPlaces(place, places, BAYSWATER_SUBURBS)
        if (venue) fromPlaces.push(place)
        return venue
      }
      const events = [...found].flatMap(([item, page]) => {
        if (!isAnOuting(item.name, filedUnder(page.tags, page.venue))) {
          notOutings.push(item)
          return []
        }
        const { times } = page
        if (!times) {
          untimed.push(item.name)
          return []
        }
        const venue = venueOf(page.venue)
        if (!venue) {
          unplaced.push(`${page.venue || 'none'} (${item.name})`)
          return []
        }
        return item.days
          .filter((day) => day <= lastDay)
          .flatMap((day) => sessionOn(day, times.from, times.to) ?? [])
          .map((run) => toEvent(item, page, run, venue))
      })
      log(
        `${NAME}, not outings, left out: ${distinct(notOutings.map(({ name }) => name))}`,
      )
      log(`${NAME}, no set times, left out: ${distinct(untimed)}`)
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
