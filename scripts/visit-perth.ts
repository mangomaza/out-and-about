import type { Event, EventType, Price } from '../src/event.ts'
import {
  DAY_MS,
  addDays,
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

// Visit Perth, the City of Perth's visitor site. Its search lists what's on between two dates, and
// each event's own page has schema.org Event data with its upcoming sessions (ADR-018).
const SITE = 'https://www.visitperth.com'
export const CREDIT = 'Events from Visit Perth'
const USER_AGENT = 'out-and-about (https://github.com/mangomaza/out-and-about)'

// It's a website and not an API, so two pages at a time with a pause before each one
const AT_A_TIME = 2
const PAUSE_MS = 1000
// The search had 62 events in the next 10 days on 6 Dec, so these only stop a run that's gone wrong
const MOST_SEARCH_PAGES = 10
const MOST_EVENT_PAGES = 80
const REQUEST_TIMEOUT_MS = 20_000
// The whole lot has to finish well inside the deploy job's 10 minutes
const TOTAL_TIMEOUT_MS = 180_000
// A session longer than this is a season, and the times on each day would be a guess
const LONGEST_RUN_MS = 7 * DAY_MS

// The search page's own script reads its results from this, so it's the same list the page shows
export interface SearchResult {
  properties?: {
    Name?: string | null
    Url?: string | null
    Categories?: { name?: string | null }[] | null
  } | null
}

interface SearchState {
  results?: {
    results?: SearchResult[] | null
    totalRecords?: number | null
    pageSize?: number | null
  } | null
}

const SEARCH_STATE =
  /<script[^>]*id="site-search-app-state"[^>]*>([\s\S]*?)<\/script>/

export function searchResultsIn(html: string): {
  results: SearchResult[]
  total: number
  pageSize: number
} {
  const json = SEARCH_STATE.exec(html)?.[1]
  if (!json) throw new Error('sent a search page with no results in it')
  const { results } = JSON.parse(json) as SearchState
  if (!Array.isArray(results?.results)) {
    throw new Error('sent a search page with no results list')
  }
  return {
    results: results.results,
    total: Number(results.totalRecords),
    pageSize: Number(results.pageSize),
  }
}

// Event types on the search's filter that are something you sign up for rather than go out to.
// Visit Perth tags a listing with as many types as it likes, so it's only a class when it has
// one of these and none of the others. That drops Ashtanga Intensive and the library's English
// conversation group, but keeps Santa's Christmas Village, which is Workshops and Festivals.
const CLASS_TYPES = new Set(['Workshops', 'Education', 'Talks & seminars'])
const OUTING_TYPES = new Set([
  'Art and exhibitions',
  'Christmas',
  'Cinema',
  'Comedy',
  'Concerts',
  'Cultural',
  'Dance',
  'Fashion & shopping',
  'Festivals',
  'Food & drink',
  'LGBTQIA+',
  'Live music',
  'Market and stalls',
  'Sport',
  'Theatre',
  'Tours',
])
// The library's story and rhyme times, a class for beginners, and a café's Christmas menu or
// catering, which can come with no type that gives them away
const NOT_AN_OUTING_HERE =
  /\b(?:storytimes?|rhymetimes?|beginners?|menus?|catering)\b/i
// A listing tagged only Food & drink is nearly always a venue's deal, like a bottomless brunch or
// a $25 steak night, and the café and bar picks already cover going out to eat. A quiz night is
// the one kind of thing under that tag that's an outing on its own.
const AN_OUTING_AT_A_VENUE = /\b(?:quiz|trivia)\b/i

// Its categories mix in the price, who it's for and the area, so this keeps just the event types
function eventTypesOf({ properties }: SearchResult): string[] {
  return (properties?.Categories ?? [])
    .map((category) => category.name ?? '')
    .filter((name) => CLASS_TYPES.has(name) || OUTING_TYPES.has(name))
}

export function isAnOuting(result: SearchResult): boolean {
  const name = result.properties?.Name ?? ''
  const types = eventTypesOf(result)
  const isAClass =
    types.some((type) => CLASS_TYPES.has(type)) &&
    !types.some((type) => OUTING_TYPES.has(type))
  const isADeal =
    types.length === 1 &&
    types[0] === 'Food & drink' &&
    !AN_OUTING_AT_A_VENUE.test(name)
  return (
    !isAClass &&
    !isADeal &&
    !NOT_AN_OUTING.test(name) &&
    !NOT_AN_OUTING_HERE.test(name)
  )
}

// Visit Perth tags a listing with as many types as fit, so the most particular one it has wins. A
// food market is a market, a dinner cruise is a tour and a quiz night tagged comedy is comedy.
// Festivals comes last since a festival often has a more particular tag too, and Christmas and
// Cultural aren't kinds of thing at all (ADR-026).
const TYPES_IN_ORDER: [string, EventType][] = [
  ['Comedy', 'comedy'],
  ['Cinema', 'film'],
  ['Theatre', 'theatre'],
  ['Dance', 'dance'],
  ['Live music', 'live music'],
  ['Concerts', 'live music'],
  ['Talks & seminars', 'talk'],
  ['Tours', 'tour'],
  ['Art and exhibitions', 'exhibition'],
  ['Sport', 'sport'],
  ['Market and stalls', 'market'],
  ['Festivals', 'festival'],
]

// Food & drink only says there's food there, and an audience of kids and families without adults
// only says who it's for, so they come after the name
function hintedType(categories: string[]): EventType | undefined {
  if (categories.includes('Food & drink')) return 'food'
  const forKids =
    (categories.includes('Kids') || categories.includes('Families')) &&
    !categories.includes('Adults')
  return forKids ? 'kids' : undefined
}

export function typeOf({ properties }: SearchResult): EventType | undefined {
  const categories = (properties?.Categories ?? []).map(
    (category) => category.name ?? '',
  )
  const said = TYPES_IN_ORDER.find(([category]) =>
    categories.includes(category),
  )?.[1]
  return eventType(properties?.Name ?? '', said, hintedType(categories))
}

export interface EventPage {
  url: string
  name: string
  // Its event types from the search, which the page itself doesn't have
  types: string[]
  type?: EventType
}

// Each event page once, and only Visit Perth's own, whatever a result links to
export function eventPagesOf(results: SearchResult[]): EventPage[] {
  const pages = new Map<string, EventPage>()
  for (const result of results) {
    const { Url, Name } = result.properties ?? {}
    if (!Url) continue
    const url = new URL(Url, SITE)
    if (url.origin !== SITE || !url.pathname.startsWith('/events/')) continue
    const type = typeOf(result)
    pages.set(url.href, {
      url: url.href,
      name: Name?.trim() || url.pathname,
      types: eventTypesOf(result),
      ...(type && { type }),
    })
  }
  return [...pages.values()]
}

// The schema.org bits an event page has, every one of which might be missing
interface LdPlace {
  name?: string | null
  address?: { streetAddress?: string | null } | string | null
  geo?: {
    latitude?: number | string | null
    longitude?: number | string | null
  } | null
}

interface LdOffer {
  price?: number | string | null
}

export interface LdEvent {
  '@type'?: string | string[]
  name?: string | null
  // ISO 8601 with the offset, like 2026-12-07T18:00:00+08:00
  startDate?: string | null
  endDate?: string | null
  eventStatus?: string | null
  location?: LdPlace | LdPlace[] | null
  offers?: LdOffer | LdOffer[] | null
}

const JSON_LD =
  /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi

// A block can be one node, a list of them, or an @graph of them
function nodesOf(data: unknown): unknown[] {
  if (Array.isArray(data)) return data.flatMap(nodesOf)
  const graph = (data as { '@graph'?: unknown } | null)?.['@graph']
  return graph === undefined ? [data] : nodesOf(graph)
}

// Event, or one of schema.org's kinds of it like MusicEvent or Festival
function isAnEvent(node: unknown): node is LdEvent {
  const type = (node as { '@type'?: unknown } | null)?.['@type']
  return [type]
    .flat()
    .some(
      (name) => typeof name === 'string' && /(?:Event|Festival)$/.test(name),
    )
}

// Every Event on the page. A recurring one has a node per session, the next 10 of them, and a
// block that doesn't parse is skipped like one that isn't there.
export function eventNodesIn(html: string): LdEvent[] {
  return [...html.matchAll(JSON_LD)].flatMap(([, json]) => {
    try {
      return nodesOf(JSON.parse(json)).filter(isAnEvent)
    } catch {
      return []
    }
  })
}

// Number(null) and Number('') are both 0, which would make a missing price look free
function toNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim() !== '') return Number(value)
  return Number.NaN
}

// A price of 0 is the lister saying there's no ticket, which is free for a market or a tour. A pub's
// carvery or a bar's $25 steak frites says 0 too, so when Food & drink is its only type it's not
// sure instead. Otherwise it's paid from the cheapest price over $0, and not sure with no price.
export function priceOf(
  offers: LdEvent['offers'],
  types: string[],
): { price: Price; priceFrom?: number } {
  const prices = [offers ?? []]
    .flat()
    .map((offer) => toNumber(offer?.price))
    .filter(Number.isFinite)
  const paid = prices.filter((price) => price > 0)
  if (paid.length > 0) return { price: 'paid', priceFrom: Math.min(...paid) }
  const aMeal = types.length === 1 && types[0] === 'Food & drink'
  return prices.includes(0) && !aMeal ? { price: 'free' } : { price: 'unknown' }
}

// Only a time with its offset, since a bare date or a time without one could be any timezone
const ISO_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/

function timeOf(text: string | null | undefined): Date | undefined {
  const trimmed = text?.trim() ?? ''
  return ISO_TIME.test(trimmed) ? new Date(trimmed) : undefined
}

interface Run {
  start: Date
  end: Date
}

// A session over a few days is how Visit Perth's page shows a run, the dates and then the times,
// like a film on from 7 to 13 Dec at 6 to 11:30 pm, so it's one session a day at those times. Over a
// week it's a season, like The Nutcracker from 2 pm on 20 Nov to 11:30 pm on 13 Dec, and it's left
// out. A day or less stays as it is. When the end time is earlier in the day than the start, each
// night runs past midnight, like 6 pm to 12:30 am.
export function runsOf(start: Date, end: Date): Run[] {
  const length = end.getTime() - start.getTime()
  if (length > LONGEST_RUN_MS) return []
  if (length <= DAY_MS) return [{ start, end }]
  const firstDay = startOfPerthDay(start)
  const opens = start.getTime() - firstDay.getTime()
  const endsInDay = end.getTime() - startOfPerthDay(end).getTime()
  const closes = endsInDay > opens ? endsInDay : endsInDay + DAY_MS
  const runs: Run[] = []
  for (
    let day = firstDay;
    day.getTime() + closes <= end.getTime();
    day = addDays(day, 1)
  ) {
    runs.push({
      start: new Date(day.getTime() + opens),
      end: new Date(day.getTime() + closes),
    })
  }
  return runs
}

// Cancelled, postponed or moved online, so there's nothing to go to
const NOT_ON = /(?:Cancelled|Postponed|MovedOnline)$/

const round = (value: number) => Math.round(value * 1e5) / 1e5

// The first place with a point, as long as it's inside the app's box. A place that's only the
// event's name again, like Sunday Sesh's, goes by its street instead, so the maps search finds it.
export function placeOf(
  location: LdEvent['location'],
  eventName: string,
): { venue: string; lat: number; lon: number } | undefined {
  const place = [location ?? []]
    .flat()
    .find(
      (candidate) =>
        Number.isFinite(toNumber(candidate?.geo?.latitude)) &&
        Number.isFinite(toNumber(candidate?.geo?.longitude)),
    )
  if (!place) return undefined
  const lat = toNumber(place.geo?.latitude)
  const lon = toNumber(place.geo?.longitude)
  const inBox =
    lat >= PERTH_BBOX.south &&
    lat <= PERTH_BBOX.north &&
    lon >= PERTH_BBOX.west &&
    lon <= PERTH_BBOX.east
  if (!inBox) return undefined
  const name = place.name?.trim() ?? ''
  const street =
    typeof place.address === 'string'
      ? place.address
      : place.address?.streetAddress
  const venue =
    name.toLowerCase() === eventName.toLowerCase()
      ? street?.trim() || name
      : name
  return { venue, lat: round(lat), lon: round(lon) }
}

// One event per session, each linking back to the page it came from. A session with no name, time
// or place in the box, or one that's not going ahead, is left out.
export function toEvents(page: EventPage, nodes: LdEvent[]): Event[] {
  const path = new URL(page.url).pathname.replace(/^\/events\/|\/$/g, '')
  return nodes.flatMap((node) => {
    const name = node.name?.trim()
    const start = timeOf(node.startDate)
    const place = placeOf(node.location, name ?? '')
    if (!name || !start || !place || NOT_ON.test(node.eventStatus ?? '')) {
      return []
    }
    // With no end, or one before the start, it counts as on until midnight
    const end = timeOf(node.endDate)
    const endGuessed = !(end && end > start)
    const until = endGuessed ? addDays(startOfPerthDay(start), 1) : end
    const price = priceOf(node.offers, page.types)
    return runsOf(start, until).map((run) => ({
      id: `visit-perth:${path}:${toPerthIso(run.start).slice(0, 16)}`,
      kind: 'event' as const,
      name,
      ...(page.type && { type: page.type }),
      start: toPerthIso(run.start),
      end: toPerthIso(run.end),
      ...(endGuessed && { endGuessed }),
      allDay: false,
      ...place,
      ...price,
      url: page.url,
      source: 'visit-perth',
      credit: CREDIT,
    }))
  })
}

// The search takes Perth calendar days, from today to the last day of the window
const perthDate = (at: Date) => toPerthIso(at).slice(0, 10)

function searchUrl(from: string, to: string, page: number): string {
  const query = new URLSearchParams({ topic: 'event', from, to })
  // Page 1 with a page number redirects to the one without
  if (page > 1) query.set('page', String(page))
  return `${SITE}/search/?${query}`
}

// What came back from each event page, for the log
interface PageOutcome {
  name: string
  failed?: string
  nodes: number
  events: Event[]
}

function describePages(outcomes: PageOutcome[]): string {
  const count = (test: (outcome: PageOutcome) => boolean) =>
    outcomes.filter(test).length
  const fetched = outcomes.filter(({ failed }) => !failed)
  const nothing = fetched
    .filter(({ nodes, events }) => nodes > 0 && events.length === 0)
    .map(({ name }) => name)
  return [
    `Visit Perth event pages: ${fetched.length} fetched`,
    `${count(({ failed }) => Boolean(failed))} failed`,
    `${count(({ failed, nodes }) => !failed && nodes === 0)} with no event data`,
    `${nothing.length} with no session to keep (a season, no place in the box, or not going ahead)${nothing.length > 0 ? `: ${nothing.join(', ')}` : ''}`,
    `${fetched.reduce((total, { events }) => total + events.length, 0)} sessions`,
  ].join(', ')
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Works through the items two at a time, each worker pausing before its next request
async function twoAtATime<T, R>(
  items: T[],
  work: (item: T) => Promise<R>,
  pauseMs: number,
): Promise<R[]> {
  const results: R[] = []
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      await pause(pauseMs)
      results[index] = await work(items[index])
    }
  }
  await Promise.all(Array.from({ length: AT_A_TIME }, worker))
  return results
}

type Get = (url: string) => Promise<string>

// Every result the search has for the window, a page of 24 at a time
async function searchWindow(
  get: Get,
  from: string,
  to: string,
  pauseMs: number,
): Promise<{ listed: SearchResult[]; total: number }> {
  const listed: SearchResult[] = []
  let total = Number.NaN
  for (let page = 1; page <= MOST_SEARCH_PAGES; page++) {
    if (page > 1) await pause(pauseMs)
    const found = searchResultsIn(await get(searchUrl(from, to, page)))
    listed.push(...found.results)
    total = found.total
    const lastPage =
      found.results.length === 0 ||
      found.results.length < found.pageSize ||
      listed.length >= total
    if (lastPage) break
  }
  return { listed, total }
}

// A page that fails or has nothing usable is skipped and counted, not the end of the run
async function fetchPage(get: Get, page: EventPage): Promise<PageOutcome> {
  const { name } = page
  try {
    const nodes = eventNodesIn(await get(page.url))
    return { name, nodes: nodes.length, events: toEvents(page, nodes) }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { name, failed: reason, nodes: 0, events: [] }
  }
}

export function visitPerth({
  pauseMs = PAUSE_MS,
  log = console.log,
}: { pauseMs?: number; log?: (line: string) => void } = {}): EventSource {
  return {
    name: 'Visit Perth',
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

      const now = new Date()
      const from = perthDate(now)
      const to = perthDate(addDays(now, WINDOW_DAYS))
      const { listed, total } = await searchWindow(get, from, to, pauseMs)
      const of = Number.isFinite(total) ? ` of ${total}` : ''
      log(
        `Visit Perth listed ${listed.length}${of} events from ${from} to ${to}`,
      )
      const leftOut = listed.filter((result) => !isAnOuting(result))
      log(
        `Not outings, left out: ${leftOut.map(({ properties }) => properties?.Name).join(', ') || 'none'}`,
      )

      const pages = eventPagesOf(listed.filter(isAnOuting))
      if (pages.length > MOST_EVENT_PAGES) {
        log(
          `Only fetching the first ${MOST_EVENT_PAGES} of ${pages.length} event pages`,
        )
      }
      const outcomes = await twoAtATime(
        pages.slice(0, MOST_EVENT_PAGES),
        (page) => fetchPage(get, page),
        pauseMs,
      )
      log(describePages(outcomes))
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`Visit Perth took ${requests} requests in ${seconds} s`)
      const failures = outcomes.filter(({ failed }) => failed)
      if (outcomes.length > 0 && failures.length === outcomes.length) {
        throw new Error(`every event page failed, like ${failures[0].failed}`)
      }
      return outcomes.flatMap(({ events }) => events)
    },
  }
}
