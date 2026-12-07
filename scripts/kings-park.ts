import type { Event } from '../src/event.ts'
import { addDays, startOfPerthDay, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import type { Venue } from './council-venues.ts'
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

// The Botanic Gardens and Parks Authority's what's on list for Kings Park and Bold Park is Drupal
// HTML with no feed, and it takes the days to show in its address. Each event's page has its
// sessions with their start and end, its organiser, price and location (ADR-047).
const SITE = 'https://www.bgpa.wa.gov.au'
const SOURCE = 'kings-park'
const NAME = 'Kings Park'
// Their copyright notice asks for the authority to be named as the owner
const CREDIT = 'Events from Kings Park, © Botanic Gardens and Parks Authority'

// The places its events were on 7 Dec 2026, by the name the page gives them, each with its point
// from the OpenStreetMap element in the comment. One that isn't here can still be one of the app's
// own parks, like Bold Park.
const VENUES = new Map<string, Venue>([
  // node/652424242
  [
    'Aspects of Kings Park Gallery Shop',
    { name: 'Aspects of Kings Park', lat: -31.96021, lon: 115.84314 },
  ],
  // relation/13102606
  [
    'May Drive Parkland',
    { name: 'May Drive Parkland', lat: -31.96507, lon: 115.82251 },
  ],
  // way/51137771
  [
    "Pioneer Women's Memorial",
    { name: "Pioneer Women's Memorial", lat: -31.96275, lon: 115.83892 },
  ],
])
// Where the app has Kings Park, its botanic garden and Bold Park
const SUBURBS = new Set(['City Beach', 'Kings Park', 'Subiaco', 'West Perth'])

export const eventsUrl = (from: string, to: string) =>
  `${SITE}/events?dates_on_or_after=${from}&dates_on_or_before=${to}`

export interface KingsParkCard {
  id: string
  url: string
  name: string
  category: string
}

export interface KingsParkPage {
  runs: Run[]
  organiser: string
  price: string
  location: string
}

const CARD =
  /<article data-history-node-id="(\d+)" class="event [^"]*">([\s\S]*?)<\/article>/g
const TITLE = /<h3><a href="([^"]*)"[^>]*>([\s\S]*?)<\/a><\/h3>/
const CATEGORY = /field--name-field-event-type[^>]*>([^<]*)</
// The filter's own field, which is there whatever the list has in it
const LIST_FORM = 'name="dates_on_or_after"'
const SESSION_GROUP =
  /<article[^>]*node--type-event-instance[^>]*>([\s\S]*?)<\/article>/g
const CANCELLATIONS = /field-cancellations">([\s\S]*?)<\/div>/
const DATETIME = /<time datetime="([^"]+)"/g

const textOf = (html: string) => cleanText(html.replace(/<[^>]*>/g, ' '))

export function readKingsParkEvents(html: string): KingsParkCard[] {
  return [...html.matchAll(CARD)].flatMap(([, id, card]) => {
    const title = TITLE.exec(card)
    if (!title) return []
    return [
      {
        id,
        url: new URL(title[1], SITE).href,
        name: textOf(title[2]),
        category: textOf(CATEGORY.exec(card)?.[1] ?? ''),
      },
    ]
  })
}

// One item of the side panel, like Location, which is the panel's only text under its heading
const panelItem = (html: string, heading: string) =>
  textOf(
    new RegExp(
      `<h3>${heading}</h3>[\\s\\S]*?item-content">([\\s\\S]*?)</div>`,
    ).exec(html)?.[1] ?? '',
  )

// Each session's first time is its start and its last its end, since some write the day as a time
// of its own, and one with no end, or none after its start, counts as on until midnight. The page
// groups the sessions, and a group with anything under its cancellations is left out.
function runsIn(html: string): Run[] {
  return [...html.matchAll(SESSION_GROUP)].flatMap(([, group]) => {
    if (textOf(CANCELLATIONS.exec(group)?.[1] ?? '')) return []
    return group
      .split('class="field__item"')
      .slice(1)
      .flatMap((item) => {
        const times = [...item.matchAll(DATETIME)]
          .map(([, value]) => value)
          .filter((value) => value.includes('T'))
          .map((value) => new Date(value))
        const [start, last] = [times[0], times.at(-1)]
        if (!start || !last) return []
        if (last > start) return [{ start, end: last }]
        return [
          { start, end: addDays(startOfPerthDay(start), 1), endGuessed: true },
        ]
      })
  })
}

export function readKingsParkEvent(html: string): KingsParkPage {
  return {
    runs: runsIn(html),
    organiser: panelItem(html, 'Event Organiser'),
    price: panelItem(html, 'Price'),
    location: panelItem(html, 'Location'),
  }
}

// The volunteer guides' walks every day are a program you join, the way the councils' weekly
// sessions are, and the rest goes by the councils' rules, so a library's storytime in the park is
// the library's
const isOuting = (name: string, category: string, where: string) =>
  !/^guided walks?$/i.test(category) &&
  isAnOuting(name, filedUnder(category ? [category] : [], where))

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

function toEvent(
  card: KingsParkCard,
  run: Run,
  venue: Venue,
  page: KingsParkPage,
): Event {
  const type = typeOf(card.name, card.category ? [card.category] : [])
  return {
    id: `${SOURCE}:${card.id}:${toPerthIso(run.start).slice(0, 16)}`,
    kind: 'event',
    name: card.name,
    ...(type && { type }),
    start: toPerthIso(run.start),
    end: toPerthIso(run.end),
    ...(run.endGuessed && { endGuessed: run.endGuessed }),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(page.price),
    url: card.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function kingsParkEvents({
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
      const today = perthDate(at)
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))
      const html = await (await request(eventsUrl(today, lastDay))).text()
      if (!html.includes(LIST_FORM)) {
        throw new Error('sent an events page with no list on it')
      }
      const cards = readKingsParkEvents(html)
      log(
        `${NAME} listed ${cards.length} events between ${today} and ${lastDay}`,
      )

      const notOutings: string[] = []
      const untimed: string[] = []
      const fromPlaces: string[] = []
      const unplaced: string[] = []
      const venueOf = (location: string) => {
        const listed = VENUES.get(location)
        if (listed || !location) return listed
        const venue = venueFromPlaces(location, places, SUBURBS)
        if (venue) fromPlaces.push(location)
        return venue
      }
      const toFetch = cards.filter((card) => {
        if (isOuting(card.name, card.category, '')) return true
        notOutings.push(card.name)
        return false
      })

      const inWindow = (run: Run) =>
        run.end > at && perthDate(run.start) <= lastDay
      const events: Event[] = []
      const failures: string[] = []
      let fetched = 0
      for (const card of toFetch.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        let page: KingsParkPage
        try {
          page = readKingsParkEvent(await (await request(card.url)).text())
          fetched += 1
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
          continue
        }
        const where = `${page.location}, ${page.organiser}`
        if (!isOuting(card.name, card.category, where)) {
          notOutings.push(card.name)
          continue
        }
        const runs = page.runs.filter(inWindow)
        if (runs.length === 0) {
          untimed.push(card.name)
          continue
        }
        const venue = venueOf(page.location)
        if (!venue) {
          unplaced.push(`${page.location || 'none'} (${card.name})`)
          continue
        }
        events.push(...runs.map((run) => toEvent(card, run, venue, page)))
      }
      log(`${NAME}, not outings, left out: ${distinct(notOutings)}`)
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
