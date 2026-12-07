import type { Event } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  CANNING_SUBURBS,
  CANNING_VENUES,
  CANNING_VENUES_BY_EVENT,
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

// The City of Canning's events page has every session coming up as JSON, the same JSON its own
// search sends back, but not which categories each one's in, so those come from searching each
// category the way the page's filter does. Each event's page has its cost (ADR-042).
const SITE = 'https://www.canning.wa.gov.au'
const SOURCE = 'canning'
const NAME = 'City of Canning'
const CREDIT = `Events from the ${NAME}`

export const eventsPageUrl = `${SITE}/events/?SortBy=DateAsc&Page=1&PageSize=${PAGE_SIZE}&AllowPastEvents=false&DisplayMode=list`
export const SEARCH_URL = `${SITE}/api/events/search`

// One session, every part of which might be missing. A weekly one has a session for each week,
// like repeatEvent-13157_3 on 15 Dec and repeatEvent-13157_4 on 29 Dec.
export interface Session {
  listingId?: string | null
  name?: string | null
  // Like 2026-12-12, 17:30:00 and 20:30:00
  eventStartDate?: string | null
  eventStartTime?: string | null
  eventEndTime?: string | null
  location?: string | null
  // Like /events/shelley-food-trucks-night/?eventStartDate=15-12-2026
  url?: string | null
}

export interface SearchResult {
  items?: Session[] | null
  hasNextPage?: boolean | null
}

interface Category {
  id: string
  name: string
}

export interface EventsPage {
  // The search wants to know which page is asking
  pageId: string
  categories: Category[]
  result: SearchResult
}

const PAGE_ID = /\bdata-pageId="(\d+)"/i

function jsonIn(html: string, id: string): unknown {
  const script = new RegExp(
    `<script id="${id}" type="application/json">([\\s\\S]*?)</script>`,
  ).exec(html)
  return script ? JSON.parse(script[1]) : undefined
}

// Throws on a page without the listing, like a block page, so the source fails with why
export function readEventsPage(html: string): EventsPage {
  const pageId = PAGE_ID.exec(html)?.[1]
  const result = jsonIn(html, 'SearchResult') as SearchResult | undefined
  if (!pageId || !Array.isArray(result?.items)) {
    throw new Error('sent an events page with no listing on it')
  }
  const tags = jsonIn(html, 'CategoryTags')
  const categories = (Array.isArray(tags) ? tags : []).flatMap(
    (tag: { text?: unknown; value?: unknown }) =>
      typeof tag.text === 'string' && typeof tag.value === 'string'
        ? [{ id: tag.value, name: cleanText(tag.text) }]
        : [],
  )
  return { pageId, categories, result }
}

const COST = /<div class="font-bold">\s*Cost\s*<\/div>\s*<div>([\s\S]*?)<\/div>/

// What an event page's Event Details box says under Cost, or nothing when it doesn't have one
export function readCost(html: string): string {
  if (!/>\s*Event Details\s*</.test(html)) {
    throw new Error('sent a page with no event details on it')
  }
  return cleanText(COST.exec(html)?.[1].replace(/<[^>]*>/g, ' '))
}

interface Listed {
  listingId: string
  // The event's page, the same for each of its sessions
  page: string
  url: string
  name: string
  day: string
  run?: Run
  location: string
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

// The sessions with a name and a day, on Canning's own site, whatever a link says
function listedIn(sessions: Session[]): Listed[] {
  return sessions.flatMap((session) => {
    const name = cleanText(session.name)
    const day = session.eventStartDate ?? ''
    const url = new URL(session.url ?? '', SITE)
    if (!name || !DAY.test(day) || url.origin !== SITE) return []
    return [
      {
        listingId: String(session.listingId ?? ''),
        page: `${url.origin}${url.pathname}`,
        url: url.href,
        name,
        day,
        run: sessionOn(
          day,
          session.eventStartTime ?? '',
          session.eventEndTime ?? '',
        ),
        location: cleanText(session.location),
      },
    ]
  })
}

// The search the page's filter makes, for one category or, with none, everything
const searchFor =
  (request: Request, pageId: string, categoryId?: string) =>
  async (page: number) => {
    const response = await request(SEARCH_URL, {
      body: {
        CurrentPageId: Number(pageId),
        SortBy: 'DateAsc',
        Page: page,
        PageSize: PAGE_SIZE,
        Term: '',
        CategoryTagIds: categoryId ? [categoryId] : [],
        CategorySubFolderTagIds: [],
        AllowPastEvents: false,
        DisplayMode: 'list',
      },
    })
    return (await response.json()) as SearchResult | null
  }

// Every page of a search, from the one already in hand, while it says there's another, up to three
async function everyPage(
  first: SearchResult,
  nextPage: (page: number) => Promise<SearchResult | null>,
  pauseMs: number,
): Promise<Session[]> {
  const sessions = [...(first.items ?? [])]
  let result: SearchResult | null = first
  for (let page = 2; page <= MOST_LISTING_PAGES; page++) {
    if (result?.hasNextPage !== true) break
    await pause(pauseMs)
    result = await nextPage(page)
    if (!Array.isArray(result?.items)) throw new Error('sent no events list')
    sessions.push(...result.items)
  }
  return sessions
}

// Each session's categories, by its listing id
async function categoriesOf(
  { pageId, categories }: EventsPage,
  request: Request,
  pauseMs: number,
): Promise<Map<string, string[]>> {
  const found = new Map<string, string[]>()
  for (const category of categories) {
    await pause(pauseMs)
    const search = searchFor(request, pageId, category.id)
    const first = await search(1)
    if (!Array.isArray(first?.items)) throw new Error('sent no events list')
    for (const session of await everyPage(first, search, pauseMs)) {
      const id = String(session.listingId ?? '')
      found.set(id, [...(found.get(id) ?? []), category.name])
    }
  }
  return found
}

const distinct = (listed: Listed[]) =>
  [...new Set(listed.map(({ name }) => name))].join(', ') || 'none'

function toEvent(
  listed: Listed,
  run: Run,
  venue: Venue,
  cost: string,
  categories: string[],
): Event {
  const slug = new URL(listed.page).pathname.split('/').filter(Boolean).pop()
  const type = typeOf(listed.name, categories)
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

export function canningEvents({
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
      const { request, count } = councilRequests(fetcher)
      const page = readEventsPage(await (await request(eventsPageUrl)).text())
      const sessions = await everyPage(
        page.result,
        searchFor(request, page.pageId),
        pauseMs,
      )
      const listed = listedIn(sessions)
      const lastDay = perthDate(addDays(now ?? new Date(), WINDOW_DAYS))
      const due = listed.filter(({ day }) => day <= lastDay)
      log(
        `${NAME} listed ${listed.length} upcoming sessions, ${due.length} of them on by ${lastDay}`,
      )
      if (due.length === 0) return []

      const categories = await categoriesOf(page, request, pauseMs)
      const categoriesFor = (item: Listed) =>
        categories.get(item.listingId) ?? []
      const notOutings = due.filter(
        (item) =>
          !isAnOuting(
            item.name,
            filedUnder(categoriesFor(item), item.location),
          ),
      )
      const outings = due.filter((item) => !notOutings.includes(item))
      const untimed = outings.filter(({ run }) => !run)
      const fromPlaces: string[] = []
      const venueOf = ({ location, name }: Listed) => {
        const listedVenue =
          CANNING_VENUES.get(location) ??
          (location ? undefined : CANNING_VENUES_BY_EVENT.get(name))
        if (listedVenue) return listedVenue
        const venue = location
          ? venueFromPlaces(location, places, CANNING_SUBURBS)
          : undefined
        if (venue) fromPlaces.push(location)
        return venue
      }
      const placed = outings.flatMap((item) => {
        const venue = item.run && venueOf(item)
        return venue ? [{ item, venue }] : []
      })
      const unplaced = outings.filter(
        (item) => item.run && !placed.some((entry) => entry.item === item),
      )
      log(`${NAME}, not outings, left out: ${distinct(notOutings)}`)
      log(`${NAME}, no set times, left out: ${distinct(untimed)}`)
      log(
        `${NAME}, venues found among the app's parks: ${[...new Set(fromPlaces)].join(', ') || 'none'}`,
      )
      log(
        `${NAME}, unknown venues, left out: ${
          [
            ...new Set(
              unplaced.map(
                ({ name, location }) => `${location || 'none'} (${name})`,
              ),
            ),
          ].join(', ') || 'none'
        }`,
      )

      // One page per event, for its cost, however many sessions it has
      const pages = [...new Set(placed.map(({ item }) => item.page))]
      if (pages.length > MOST_EVENT_PAGES) {
        log(
          `Only fetching the first ${MOST_EVENT_PAGES} of ${pages.length} ${NAME} event pages`,
        )
      }
      const costs = new Map<string, string>()
      const failures: string[] = []
      for (const url of pages.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        try {
          costs.set(url, readCost(await (await request(url)).text()))
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
        }
      }
      const events = placed.flatMap(({ item, venue }) => {
        const cost = costs.get(item.page)
        return cost === undefined || !item.run
          ? []
          : [toEvent(item, item.run, venue, cost, categoriesFor(item))]
      })
      log(
        `${NAME} event pages: ${costs.size} fetched, ${failures.length} failed, ${events.length} sessions`,
      )
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      if (failures.length > 0 && costs.size === 0) {
        throw new Error(`every event page failed, like ${failures[0]}`)
      }
      return events
    },
  }
}
