import type { Event, EventType, Price } from '../src/event.ts'
import {
  DAY_MS,
  addDays,
  perthMidnight,
  toPerthIso,
} from '../src/perth-time.ts'
import { daysOn, isWeekly, listedDays } from './city-of-perth.ts'
import { eventType } from './event-types.ts'
import {
  type EventSource,
  type Fetcher,
  NOT_AN_OUTING,
  WINDOW_DAYS,
} from './events.ts'
import { VENUES } from './fremantle-venues.ts'

// The City of Fremantle's what's on. The site's own WordPress endpoint lists every upcoming event,
// and each event's page has its days, times, venue and whether it's free in the HTML (ADR-025).
const SITE = 'https://www.fremantle.wa.gov.au'
export const LISTING_URL = `${SITE}/wp-json/aw/v1/event`
export const CREDIT = 'Events from the City of Fremantle'
const USER_AGENT = 'out-and-about (https://github.com/mangomaza/out-and-about)'

// The listing had 54 upcoming events on 7 Dec, so one page of 100 is the lot, and these caps only
// stop a run that's gone wrong
const PAGE_SIZE = 100
const MOST_LISTING_PAGES = 3
// It's a council's website, so one page at a time with a second's pause before each. 32 of the 54
// were on in the next 10 days.
const PAUSE_MS = 1000
const MOST_EVENT_PAGES = 60
const REQUEST_TIMEOUT_MS = 20_000
// The whole lot has to finish well inside the deploy job's 10 minutes
const TOTAL_TIMEOUT_MS = 180_000
const MINUTE_MS = 60 * 1000

// What the endpoint sends, every part of which might be missing. data is this page's events, and
// sorted_events is every upcoming one with the next day it's on, like 2026-12-13.
export interface Listing {
  data?:
    | { id?: number | null; title?: string | null; permalink?: string | null }[]
    | null
  sorted_events?:
    { post?: { ID?: number | null } | null; next_date?: string | null }[] | null
}

export interface Listed {
  url: string
  name: string
  nextDay?: string
}

const ENTITY = /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi
const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

// Titles come with &amp; and &#8211; in them, and FRINGE WORLD's names with &#39;
export function decodeEntities(text: string): string {
  return text.replace(ENTITY, (_entity, body: string) => {
    if (body[0] !== '#') return NAMED[body.toLowerCase()]
    const isHex = body[1] === 'x' || body[1] === 'X'
    return String.fromCodePoint(
      parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10),
    )
  })
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

// The events on one page of the listing, each with the next day the site has it on. Only the
// council's own pages, whatever a permalink says.
export function listedIn(listing: Listing): Listed[] {
  const nextDays = new Map<number, string>()
  for (const { post, next_date } of listing.sorted_events ?? []) {
    if (typeof post?.ID === 'number' && DAY.test(next_date ?? '')) {
      nextDays.set(post.ID, next_date ?? '')
    }
  }
  return (listing.data ?? []).flatMap(({ id, title, permalink }) => {
    const name = decodeEntities(title ?? '').trim()
    if (!name || !permalink || !URL.canParse(permalink, SITE)) return []
    const url = new URL(permalink, SITE)
    if (url.origin !== SITE) return []
    const nextDay = typeof id === 'number' ? nextDays.get(id) : undefined
    return [{ url: url.href, name, nextDay }]
  })
}

// Leaves out the events whose next day is after the window. The site works that day out itself
// and it can be a day out, which only matters at the far end of the window. One with no next day
// gets fetched, to be safe.
export function dueBy(listed: Listed[], lastDay: string): Listed[] {
  return listed.filter(({ nextDay }) => !nextDay || nextDay <= lastDay)
}

// A day and a time on Perth's clock, like 2026-12-13 at 840 minutes, which is 2 pm
export interface LocalTime {
  day: string
  minutes: number
}

// The bits of an event page the app needs
export interface EventDetails {
  // The council's own tags, like arts-culture-and-languages for its types and library for its venue
  types: string[]
  venue?: string
  price: Price
  // What the page says under Date / Frequency, like "Sundays | 2-4pm" or "18- 20 Dec 2026"
  frequency: string
  // From its add to calendar link, the first day at the start time and the last day at the end time
  from?: LocalTime
  to?: LocalTime
}

const ARTICLE = /<article id="post-\d+" class="([^"]*)"/
// The event's own banner ends where its description starts. Related events further down the page
// have tags of their own.
const BANNER_END = 'eventdetail-content'
const TAGS = /<div class="tags">([\s\S]*?)<\/div>/
const FREQUENCY = /Date\s*\/\s*Frequency\s*<\/div>\s*<div>([\s\S]*?)<\/div>/
// The page also has a commented out example from 2017, in UTC
const COMMENT = /<!--[\s\S]*?-->/g
const CALENDAR = /\bdates=(\d{8})T(\d{4})\d{2}\/(\d{8})T(\d{4})\d{2}(?![\dZ])/

function textOf(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

const termsOf = (classes: string[], prefix: string) =>
  classes
    .filter((name) => name.startsWith(prefix))
    .map((name) => name.slice(prefix.length))

// "Free" or "Paid" on the event's picture, and not sure with neither
function priceOf(tags: string): Price {
  const free = /\bfree\b/i.test(tags)
  const paid = /\bpaid\b/i.test(tags)
  if (free && !paid) return 'free'
  if (paid && !free) return 'paid'
  return 'unknown'
}

// The day maths runs in UTC, where every day is 24 hours
const dayToUtc = (day: string) => Date.parse(`${day}T00:00:00Z`)
const utcToDay = (ms: number) =>
  Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : ''

// 20261018 and 1400 is 2026-10-18 at 2 pm. Anything that isn't a real day and time is left out.
export function localTime(date: string, clock: string): LocalTime | undefined {
  const day = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`
  const hours = Number(clock.slice(0, 2))
  const minutes = Number(clock.slice(2))
  const realDay = utcToDay(dayToUtc(day)) === day
  return realDay && hours < 24 && minutes < 60
    ? { day, minutes: hours * 60 + minutes }
    : undefined
}

// Throws on a page with no event on it, like a block page, so it counts as failed
export function readEventPage(html: string): EventDetails {
  const article = ARTICLE.exec(html)
  if (!article) throw new Error('sent a page with no event on it')
  const end = html.indexOf(BANNER_END, article.index)
  const banner = html.slice(article.index, end === -1 ? undefined : end)
  const classes = article[1].split(/\s+/)
  const calendar = CALENDAR.exec(html.replace(COMMENT, ''))
  return {
    types: termsOf(classes, 'event-type-'),
    venue: termsOf(classes, 'venue-')[0],
    price: priceOf(textOf(TAGS.exec(banner)?.[1] ?? '')),
    frequency: textOf(FREQUENCY.exec(banner)?.[1] ?? ''),
    from: calendar ? localTime(calendar[1], calendar[2]) : undefined,
    to: calendar ? localTime(calendar[3], calendar[4]) : undefined,
  }
}

function midnightOf(day: string): number {
  const [year, month, date] = day.split('-').map(Number)
  return perthMidnight(year, month, date).getTime()
}

// Only on in school terms, whose weeks the page doesn't give
const SCHOOL_TERMS = /\bschool terms?\b/i

// The latest a night can finish and still be the night before, like a show from 7 pm to 1 am
const LATEST_NIGHT_END = 4 * 60

// A date after "until" or "from" is where a weekly series ends or starts, and one after "no
// session" or "except" is a week it's off. Without this daysOn would take that date as the only
// day it's on, so "Sundays | No session 27 Dec" would only be on the Sunday it isn't.
const SERIES_ENDS = /\b(?:until|till|from|starting)\b[^|]*/gi
const WEEKS_OFF = /\b(?:except|excluding|no sessions?|not on)\b[^|]*/gi

function daysOf(
  frequency: string,
  first: string,
  last: string,
): string[] | undefined {
  if (!isWeekly(frequency)) return daysOn(first, last, frequency)
  const off = [...frequency.matchAll(WEEKS_OFF)].flatMap(([clause]) =>
    listedDays(clause, first, last),
  )
  const weekly = frequency.replace(WEEKS_OFF, ' ').replace(SERIES_ENDS, ' ')
  return daysOn(first, last, weekly)?.filter((day) => !off.includes(day))
}

export interface Run {
  start: Date
  end: Date
  // Set when the source gave no end and the reader made one up
  endGuessed?: true
}

// Every day it's on, from its start time to its end time. The calendar link gives the first and
// last day, and the frequency says which days in between, the same way a City of Perth permit's
// schedule does, so "Sundays" is every Sunday, "18- 20 Dec 2026" is all three days and "6 Dec 2026,
// 3 Jan & 7 Feb 2027" is just those. It's undefined when the page doesn't say which days, like "First
// Saturday of every month", a run over a week, or "During school terms".
export function sessionsOf({
  frequency,
  from,
  to,
}: Pick<EventDetails, 'frequency' | 'from' | 'to'>): Run[] | undefined {
  if (!from || !to || SCHOOL_TERMS.test(frequency)) return undefined
  // The same start and end is a start time with no end, or all day, and neither says when it's on
  if (to.minutes === from.minutes) return undefined
  // A night that finishes after midnight ends the day after it starts. An end earlier in the day
  // than the start but after the small hours is two different days in one link, like Fri 5-9pm
  // and Sat 10am-4pm, so there's no one time to give each day.
  const overnight = to.minutes < from.minutes
  if (overnight && to.minutes > LATEST_NIGHT_END) return undefined
  // An end before the start is a typo, like 13 Dec 2025 for a swim on 12 Dec 2026
  let last = to.day < from.day ? from.day : to.day
  if (overnight && last > from.day) last = utcToDay(dayToUtc(last) - DAY_MS)
  return daysOf(frequency, from.day, last)?.map((day) => {
    const midnight = midnightOf(day)
    const endDay = overnight ? midnight + DAY_MS : midnight
    return {
      start: new Date(midnight + from.minutes * MINUTE_MS),
      end: new Date(endDay + to.minutes * MINUTE_MS),
    }
  })
}

// Fremantle tags an event with who it's for and what it's about, not what kind of thing it is.
// Festivals and events always counts. Otherwise a tag for who it's for, or one that makes it a
// library session, a group, a workshop or a meeting, means it's a program you join, like Rhyme
// Time, a writers' group, a knitting circle or assisted rides for older people, rather than
// somewhere to go. That leaves the arts, sport, history and the like, such as a book launch.
const FESTIVAL = 'festivals-and-events'
const NOT_OUTING_TYPES = new Set([
  'access-and-inclusion',
  'adults',
  'business-briefing',
  'children',
  'community-engagement',
  'community-workshop',
  'council-and-committee-meetings',
  'creative-cohort',
  'fitness-and-wellbeing',
  'kids',
  'kids-buster',
  'library',
  'life-skills',
  'positive-ageing',
  'school-holidays',
  'seniors-week',
  'social-group',
  'young-people',
])

export function isAnOuting(name: string, types: string[]): boolean {
  if (NOT_AN_OUTING.test(name)) return false
  return (
    types.includes(FESTIVAL) ||
    !types.some((type) => NOT_OUTING_TYPES.has(type))
  )
}

// The council's tags say who it's for and what it's about more than what kind of thing it is, and
// nearly everything kept is tagged festivals and events, so only sport says what it is. Kids or
// children only says who it's for, so it comes after the name (ADR-026).
export function typeOf(name: string, types: string[]): EventType | undefined {
  const said = types.includes('sport-and-recreation') ? 'sport' : undefined
  const forKids = types.includes('kids') || types.includes('children')
  return eventType(name, said, forKids ? 'kids' : undefined)
}

export type LeftOut = 'not an outing' | 'unknown venue' | 'no days'

// One event per session, each linking back to its page. One that isn't an outing, is somewhere
// the venue table doesn't have, or doesn't say which days it's on is left out, with why.
export function toEvents(
  listed: Listed,
  details: EventDetails,
): { events: Event[]; leftOut?: LeftOut } {
  if (!isAnOuting(listed.name, details.types)) {
    return { events: [], leftOut: 'not an outing' }
  }
  const venue = VENUES.get(details.venue ?? '')
  if (!venue) return { events: [], leftOut: 'unknown venue' }
  const sessions = sessionsOf(details)
  if (!sessions) return { events: [], leftOut: 'no days' }
  const slug = new URL(listed.url).pathname.split('/').filter(Boolean).pop()
  const type = typeOf(listed.name, details.types)
  return {
    events: sessions.map(({ start, end }) => ({
      id: `fremantle:${slug}:${toPerthIso(start).slice(0, 16)}`,
      kind: 'event' as const,
      name: listed.name,
      ...(type && { type }),
      start: toPerthIso(start),
      end: toPerthIso(end),
      allDay: false,
      venue: venue.name,
      lat: venue.lat,
      lon: venue.lon,
      price: details.price,
      url: listed.url,
      source: 'fremantle',
      credit: CREDIT,
    })),
  }
}

// What came back from each event page, for the log
interface PageOutcome {
  listed: Listed
  details?: EventDetails
  failed?: string
  leftOut?: LeftOut
  events: Event[]
}

function describePages(outcomes: PageOutcome[]): string[] {
  const why = (reason: LeftOut) =>
    outcomes.filter(({ leftOut }) => leftOut === reason)
  const failed = outcomes.filter(({ failed }) => failed).length
  const kept = outcomes.filter(({ events }) => events.length > 0)
  const sessions = kept.reduce((total, { events }) => total + events.length, 0)
  const byVenue = new Map<string, string[]>()
  for (const { listed, details } of why('unknown venue')) {
    const venue = details?.venue ?? 'none'
    byVenue.set(venue, [...(byVenue.get(venue) ?? []), listed.name])
  }
  const venues = [...byVenue].map(
    ([venue, names]) => `${venue} (${names.join(', ')})`,
  )
  const noDays = why('no days').map(
    ({ listed, details }) => `${listed.name} (${details?.frequency})`,
  )
  return [
    [
      `City of Fremantle event pages: ${outcomes.length - failed} fetched`,
      `${failed} failed`,
      `${why('not an outing').length} not outings`,
      `${why('unknown venue').length} at venues it doesn't know`,
      `${noDays.length} that don't say which days`,
      `${sessions} sessions from ${kept.length} events`,
    ].join(', '),
    `Not outings, left out: ${
      why('not an outing')
        .map(({ listed }) => listed.name)
        .join(', ') || 'none'
    }`,
    `Unknown venues, left out: ${venues.join(', ') || 'none'}`,
    `No days to go by, left out: ${noDays.join(', ') || 'none'}`,
  ]
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// A GET, or a POST of JSON when there's a body
type Request = (url: string, body?: unknown) => Promise<Response>

// Every upcoming event, a page at a time, asked for the same way the site's own What's On page
// does. A POST, which also gets past the week-long cache the plain address sits behind.
async function listUpcoming(
  request: Request,
  pauseMs: number,
): Promise<Listed[]> {
  const listed = new Map<string, Listed>()
  for (let page = 1; page <= MOST_LISTING_PAGES; page++) {
    if (page > 1) await pause(pauseMs)
    const response = await request(LISTING_URL, {
      post_type: 'event',
      PS: PAGE_SIZE,
      PG: page,
    })
    const listing = (await response.json()) as Listing | null
    if (!Array.isArray(listing?.data)) throw new Error('sent no events list')
    for (const item of listedIn(listing)) listed.set(item.url, item)
    if (listing.data.length < PAGE_SIZE) break
  }
  return [...listed.values()]
}

// A page that fails is skipped and counted, not the end of the run
async function fetchPage(
  request: Request,
  listed: Listed,
): Promise<PageOutcome> {
  try {
    const details = readEventPage(await (await request(listed.url)).text())
    return { listed, details, ...toEvents(listed, details) }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { listed, failed: reason, events: [] }
  }
}

const perthDate = (at: Date) => toPerthIso(at).slice(0, 10)

export function fremantle({
  pauseMs = PAUSE_MS,
  log = console.log,
}: { pauseMs?: number; log?: (line: string) => void } = {}): EventSource {
  return {
    name: 'City of Fremantle',
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const deadline = AbortSignal.timeout(TOTAL_TIMEOUT_MS)
      let requests = 0
      const request: Request = async (url, body) => {
        requests += 1
        const response = await fetcher(url, {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            'User-Agent': USER_AGENT,
            ...(body !== undefined && { 'Content-Type': 'application/json' }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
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

      const listed = await listUpcoming(request, pauseMs)
      const lastDay = perthDate(addDays(new Date(), WINDOW_DAYS))
      const due = dueBy(listed, lastDay)
      log(
        `City of Fremantle listed ${listed.length} upcoming events, ${due.length} of them on by ${lastDay}`,
      )
      if (due.length > MOST_EVENT_PAGES) {
        log(
          `Only fetching the first ${MOST_EVENT_PAGES} of ${due.length} event pages`,
        )
      }
      const outcomes: PageOutcome[] = []
      for (const item of due.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        outcomes.push(await fetchPage(request, item))
      }
      describePages(outcomes).forEach((line) => log(line))
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`City of Fremantle took ${requests} requests in ${seconds} s`)
      const failures = outcomes.filter(({ failed }) => failed)
      if (outcomes.length > 0 && failures.length === outcomes.length) {
        throw new Error(`every event page failed, like ${failures[0].failed}`)
      }
      return outcomes.flatMap(({ events }) => events)
    },
  }
}
