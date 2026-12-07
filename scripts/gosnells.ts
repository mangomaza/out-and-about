import type { Event } from '../src/event.ts'
import { addDays, perthMidnight, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  GOSNELLS_SUBURBS,
  GOSNELLS_VENUES,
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
  typeOf,
  venueFromPlaces,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import type { Run } from './fremantle.ts'

// The City of Gosnells' event calendar is OpenCities HTML with no feed, ten events to a page in
// order of their next day. Its own search pages by posting the form back, but the list also takes
// its filter and page in the address, the way the Event tag on every event's page links to it.
// Each event's page has its sessions, its places, a map and its cost (ADR-040).
const SITE = 'https://www.gosnells.wa.gov.au'
const SOURCE = 'gosnells'
const NAME = 'City of Gosnells'
const CREDIT = `Events from the ${NAME}`
// On 7 Dec three pages only reached the 16th of a window that ran to the 17th, so a busy week
// needs four. Five leaves room, and a page past the window is never asked for.
const MOST_LISTING_PAGES = 5
// What's filed under Event from today on, which leaves out the seniors' and library's weekly
// programs and the gallery's exhibitions
const LIST = `${SITE}/Events-Directory?dlv_OC%20CL%20Public%20Events%20Listing=(dd_OC%20Event%20Categories=Event)(dd_OC%20Composite%20Date=0d)`

export const listUrl = (page: number) =>
  page === 1 ? LIST : `${LIST}(pageindex=${page})`

export interface GosnellsListing {
  url: string
  name: string
  // The next day it's on
  day: string
  // Its venue and address, or "Multiple locations"
  place: string
  tags: string[]
}

export interface GosnellsPage {
  runs: Run[]
  // Each venue with its address, like "Mills Park, 86 Brixton Street, Beckenham, 6107"
  places: string[]
  point?: Pick<Venue, 'lat' | 'lon'>
  cost: string
}

// The search form's date field, which is there whatever the list has in it
const LIST_FORM = 'eventDateFrom'
const ITEM =
  /<div class="list-item-container[^"]*">\s*<article>([\s\S]*?)<\/article>/g
const LINK = /<a href="([^"]*)"/
const TITLE = /<h2 class="list-item-title">([\s\S]*?)<\/h2>/
const DATE =
  /<span class="part-date">(\d{1,2})<\/span>\s*<span class="part-month">([A-Za-z]{3})<\/span>\s*<span class="part-year">(\d{4})<\/span>/
const ADDRESS = /<p class="list-item-address">([\s\S]*?)<\/p>/
const TAGS =
  /<p class="tagged-as-list">[\s\S]*?<span class="text">([\s\S]*?)<\/span><\/p>/
const TAG_SEPARATOR = /<span class="separator">[^<]*<\/span>/
const PAGER = /Page (\d+) of (\d+)/
const SESSION = /<li class="multi-date-item"([^>]*)>/g
// A page with more than one place lists each with its sessions and a map link, after the event
// itself with all of them
const PLACE_ITEM =
  /<div class="multi-location-item"><h3>([^<]*)<\/h3>\s*<p class="view-map-link">/g
// The rest have the address as the last line under Location, sometimes after a note about parking
const LOCATION =
  /<h2 class="sub-title">Location<\/h2>((?:\s*<p>[\s\S]*?<\/p>)+)/
const MAP_LINK = /<a [^>]*>View Map<\/a>/
const POINT =
  /<div class="gmap-latlong">\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\s*<\/div>/
const COST = /<p class="side-box-cost">([\s\S]*?)<\/p>/
const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
]

const textOf = (html: string) => cleanText(html.replace(/<[^>]*>/g, ' '))

function dayOf([, day, month, year]: RegExpExecArray) {
  const monthIndex = MONTHS.indexOf(month.toLowerCase())
  if (monthIndex < 0) return undefined
  const pad = (value: number | string) => String(value).padStart(2, '0')
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`
}

// The events on one page of the calendar with a day and a page on the council's own site, and
// which page of how many it is
export function readGosnellsList(html: string): {
  events: GosnellsListing[]
  page: number
  pages: number
} {
  const events = [...html.matchAll(ITEM)].flatMap(([, item]) => {
    const href = LINK.exec(item)?.[1] ?? ''
    const date = DATE.exec(item)
    const day = date && dayOf(date)
    const name = textOf(TITLE.exec(item)?.[1] ?? '')
    if (!name || !day || !URL.canParse(href, SITE)) return []
    const url = new URL(href, SITE)
    if (url.origin !== SITE) return []
    return [
      {
        url: url.href,
        name,
        day,
        place: textOf(ADDRESS.exec(item)?.[1] ?? ''),
        tags: (TAGS.exec(item)?.[1] ?? '')
          .split(TAG_SEPARATOR)
          .map(textOf)
          .filter(Boolean),
      },
    ]
  })
  const [, page = '0', pages = '0'] = PAGER.exec(html) ?? []
  return { events, page: Number(page), pages: Number(pages) }
}

// One end of a session from its data attributes, like data-start-hour='17', in Perth time
function timeOf(attributes: string, end: 'start' | 'end'): Date | undefined {
  const [year, month, day, hour, minutes] = [
    'year',
    'month',
    'day',
    'hour',
    'mins',
  ].map((part) =>
    Number(new RegExp(`data-${end}-${part}='(\\d+)'`).exec(attributes)?.[1]),
  )
  if ([year, month, day, hour, minutes].some(Number.isNaN)) return undefined
  return new Date(
    perthMidnight(year, month, day).getTime() + (hour * 60 + minutes) * 60_000,
  )
}

// Each session once, since the page lists them again for each place and in its side panel
function runsIn(html: string): Run[] {
  const runs = new Map<string, Run>()
  for (const [, attributes] of html.matchAll(SESSION)) {
    const start = timeOf(attributes, 'start')
    const end = timeOf(attributes, 'end')
    if (start && end && end > start) {
      runs.set(`${start.toISOString()} ${end.toISOString()}`, { start, end })
    }
  }
  return [...runs.values()]
}

const placeOf = (html: string) =>
  textOf(html.replace(MAP_LINK, '')).replace(/[\s,]+$/, '')

function placesIn(html: string): string[] {
  const listed = [...html.matchAll(PLACE_ITEM)].map(([, place]) =>
    placeOf(place),
  )
  if (listed.length > 0) return listed
  const lines = LOCATION.exec(html)?.[1].match(/<p>[\s\S]*?<\/p>/g) ?? []
  const last = lines.at(-1)
  return last ? [placeOf(last)] : []
}

export function readGosnellsEvent(html: string): GosnellsPage {
  const point = POINT.exec(html)
  return {
    runs: runsIn(html),
    places: placesIn(html),
    ...(point && { point: { lat: Number(point[1]), lon: Number(point[2]) } }),
    cost: textOf(COST.exec(html)?.[1] ?? ''),
  }
}

// Its tags have the team before the topic, like "Library - Adults" or "Youth & Families - Skate
// Jam", and it's the team that says whether it's a program
const isOuting = ({ name, tags, place }: GosnellsListing) =>
  isAnOuting(
    name,
    filedUnder(
      tags.map((tag) => tag.split(' - ')[0]),
      place,
    ),
  )

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

const venueName = (place: string) => place.split(',')[0].trim()

function toEvent(
  listed: GosnellsListing,
  run: Run,
  venue: Venue,
  page: GosnellsPage,
): Event {
  const type = typeOf(listed.name, listed.tags)
  const slug = new URL(listed.url).pathname.split('/').at(-1)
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
    ...priceOf(page.cost),
    url: listed.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function gosnellsEvents({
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
      const at = now ?? new Date()
      const { request, count } = councilRequests(fetcher)
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))

      // In order of their next day, so it stops at the first page that goes past the window
      const listed = new Map<string, GosnellsListing>()
      for (let page = 1; page <= MOST_LISTING_PAGES; page++) {
        if (page > 1) await pause(pauseMs)
        const html = await (await request(listUrl(page))).text()
        if (!html.includes(LIST_FORM)) {
          throw new Error('sent an events page with no list on it')
        }
        const list = readGosnellsList(html)
        for (const item of list.events) listed.set(item.url, item)
        const reached = list.events.at(-1)?.day
        if (!reached || reached > lastDay || list.page >= list.pages) break
        if (page === MOST_LISTING_PAGES) {
          log(
            `Only reading the first ${MOST_LISTING_PAGES} pages of the ${NAME}' calendar, which reach ${reached}`,
          )
        }
      }
      const due = [...listed.values()].filter(({ day }) => day <= lastDay)
      log(
        `${NAME} listed ${listed.size} upcoming events, ${due.length} of them on by ${lastDay}`,
      )

      const outings = due.filter(isOuting)
      const notOutings = due.filter((item) => !outings.includes(item))
      log(
        `${NAME}, not outings, left out: ${distinct(notOutings.map(({ name }) => name))}`,
      )
      if (outings.length > MOST_EVENT_PAGES) {
        log(
          `Only fetching the first ${MOST_EVENT_PAGES} of ${outings.length} ${NAME} events`,
        )
      }

      const untimed: string[] = []
      const fromPlaces: string[] = []
      const unplaced: string[] = []
      // The page's map, then the first of its places the table or the app's parks have
      const venueOf = (page: GosnellsPage) => {
        const names = page.places.map(venueName).filter(Boolean)
        if (page.point && names[0]) return { name: names[0], ...page.point }
        for (const name of names) {
          const listedVenue = GOSNELLS_VENUES.get(name)
          if (listedVenue) return listedVenue
          const venue = venueFromPlaces(name, places, GOSNELLS_SUBURBS)
          if (venue) {
            fromPlaces.push(name)
            return venue
          }
        }
        return undefined
      }
      const inWindow = (run: Run) =>
        run.end > at && perthDate(run.start) <= lastDay
      const events: Event[] = []
      const failures: string[] = []
      let fetched = 0
      for (const item of outings.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        let page: GosnellsPage
        try {
          page = readGosnellsEvent(await (await request(item.url)).text())
          fetched += 1
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
          continue
        }
        const runs = page.runs.filter(inWindow)
        if (runs.length === 0) {
          untimed.push(item.name)
          continue
        }
        const venue = venueOf(page)
        if (!venue) {
          const names = page.places.map(venueName).join(' or ')
          unplaced.push(`${names || 'none'} (${item.name})`)
          continue
        }
        events.push(...runs.map((run) => toEvent(item, run, venue, page)))
      }
      log(`${NAME}, no set times, left out: ${distinct(untimed)}`)
      log(
        `${NAME}, venues found among the app's parks: ${distinct(fromPlaces)}`,
      )
      log(`${NAME}, unknown venues, left out: ${distinct(unplaced)}`)
      log(
        `${NAME} event pages: ${fetched} fetched, ${failures.length} failed, ${events.length} sessions`,
      )
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      if (failures.length > 0 && fetched === 0) {
        throw new Error(`every event page failed, like ${failures[0]}`)
      }
      return events
    },
  }
}
