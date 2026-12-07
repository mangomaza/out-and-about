import type { Event, EventType, Price } from '../src/event.ts'
import {
  addDays,
  perthMidnight,
  startOfPerthDay,
  toPerthIso,
} from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import {
  MOST_EVENT_PAGES,
  PAUSE_MS,
  type Request,
  cleanText,
  councilRequests,
  pause,
  perthDate,
  priceOf,
} from './councils.ts'
import { typeFromName } from './event-types.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'

// Four places for a gig or a big night out, each read from its own site: RAC Arena's what's on
// list and event pages, the Astor Theatre's list, and the data in Lyric's Underground's and Metro
// City's pages (ADR-048). They share the councils' polite requests, one at a time with a second
// between them, and each one failing only loses its own nights.

interface Options {
  pauseMs?: number
  log?: (line: string) => void
  // Only for the tests, whose saved pages are from 7 Dec
  now?: Date
}

const MINUTE_MS = 60 * 1000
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
const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'
const twoDigits = (value: number) => String(value).padStart(2, '0')

// Like 2026-12-08 from "8", "Dec" and "2026", or "08", "December" and "2026"
function dayFrom(date: string, month: string, year: string | number) {
  const index = MONTHS.indexOf(month.slice(0, 3).toLowerCase())
  if (index < 0) return undefined
  return `${year}-${twoDigits(index + 1)}-${twoDigits(Number(date))}`
}

const CLOCK = /^(\d{1,2})(?::(\d{2}))?\s*([ap]m)$/i

// A clock time like 8:00pm or 7:30PM on a Perth day, or undefined for TBC and the like
function clockOn(day: string, clock: string | undefined): Date | undefined {
  const time = CLOCK.exec(clock?.trim() ?? '')
  if (!time) return undefined
  const [year, month, date] = day.split('-').map(Number)
  const minutes =
    ((Number(time[1]) % 12) + (/pm/i.test(time[3]) ? 12 : 0)) * 60 +
    Number(time[2] ?? 0)
  return new Date(
    perthMidnight(year, month, date).getTime() + minutes * MINUTE_MS,
  )
}

// A night with no end, or one before its start, counts as on until midnight, the same as a Visit
// Perth session with no end
const hasRealEnd = (start: Date, end: Date | undefined): end is Date =>
  end !== undefined && end > start
const endOf = (start: Date, end: Date | undefined) =>
  hasRealEnd(start, end) ? end : addDays(startOfPerthDay(start), 1)

// A show's tour in its name, like "Joost Klein – World Tour", isn't a tour you go on, so it doesn't
// count when the name gives the type. What the venue says comes first, then the name, then what
// the venue hints, like Lyric's, where everything's a gig (ADR-026).
export function showType(
  name: string,
  said?: EventType,
  hinted?: EventType,
): EventType | undefined {
  return said ?? typeFromName(name.replace(/\btours?\b/gi, ' ')) ?? hinted
}

interface Night {
  id: string
  name: string
  start: Date
  end?: Date
  type?: EventType
  price: Price
  priceFrom?: number
  adultsOnly?: boolean
  venue: Venue
  url: string
}

interface Site {
  source: string
  name: string
  credit: string
}

function toEvent(night: Night, site: Site): Event {
  const { type, priceFrom, adultsOnly } = night
  return {
    id: `${site.source}:${night.id}`,
    kind: 'event',
    name: night.name,
    ...(type && { type }),
    start: toPerthIso(night.start),
    end: toPerthIso(endOf(night.start, night.end)),
    ...(!hasRealEnd(night.start, night.end) && { endGuessed: true as const }),
    allDay: false,
    ...(adultsOnly && { adultsOnly }),
    venue: night.venue.name,
    lat: night.venue.lat,
    lon: night.venue.lon,
    price: night.price,
    ...(priceFrom !== undefined && { priceFrom }),
    url: night.url,
    source: site.source,
    credit: site.credit,
  }
}

// Each request after the first waits its turn, and the run is timed and counted for the log
function politely(fetcher: Fetcher, pauseMs: number) {
  const began = Date.now()
  const { request, count } = councilRequests(fetcher)
  const get: Request = async (url, post) => {
    if (count() > 0) await pause(pauseMs)
    return request(url, post)
  }
  const took = () =>
    `took ${count()} requests in ${((Date.now() - began) / 1000).toFixed(1)} s`
  return { get, took }
}

// Today and the window's last day on Perth's clock, and whether a night's in between and not over
function windowFrom(now: Date | undefined) {
  const at = now ?? new Date()
  const today = perthDate(at)
  const lastDay = perthDate(addDays(at, WINDOW_DAYS))
  const isDue = ({ start, end }: { start: Date; end?: Date }) =>
    endOf(start, end) > at && perthDate(start) <= lastDay
  return { today, lastDay, isDue }
}

const RAC: Site = {
  source: 'rac-arena',
  name: 'RAC Arena',
  credit: 'Events from RAC Arena',
}
const RAC_SITE = 'https://www.racarena.com.au'
const RAC_WHATS_ON = `${RAC_SITE}/whats-on/`
const RAC_AJAX = `${RAC_SITE}/wp-admin/admin-ajax.php`
// way/150405797
const RAC_VENUE: Venue = { name: 'RAC Arena', lat: -31.94823, lon: 115.85207 }

export interface RacCard {
  url: string
  name: string
  firstDay: string
  lastDay: string
  tag: string
}

const RAC_CARD = /<li class="card">([\s\S]*?)<\/li>/g
const RAC_TITLE = /<h2><a href="([^"]*)">([\s\S]*?)<\/a><\/h2>/
const RAC_DATE = /<div class="date">([\s\S]*?)<\/div>/
const RAC_TAG = /<div class="tag">([\s\S]*?)<\/div>/
const WRITTEN_DAY = /^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/i

// "8 Dec 2026", or a run of days like "1 Jan - 6 Jan 2027", where only the last day has its year
function daysOnCard(text: string) {
  const [first, last = first] = text.split(/\s+-\s+/)
  const end = WRITTEN_DAY.exec(last)
  const start = WRITTEN_DAY.exec(first)
  if (!start || !end?.[3]) return undefined
  const lastDay = dayFrom(end[1], end[2], end[3])
  const sameYear = dayFrom(start[1], start[2], start[3] ?? end[3])
  if (!lastDay || !sameYear) return undefined
  const firstDay =
    sameYear > lastDay
      ? dayFrom(start[1], start[2], Number(end[3]) - 1)
      : sameYear
  return firstDay && { firstDay, lastDay }
}

// The cards the what's on page's own list call sends back, in date order
export function readRacCards(html: string): RacCard[] {
  return [...html.matchAll(RAC_CARD)].flatMap(([, card]) => {
    const title = RAC_TITLE.exec(card)
    const days = daysOnCard(textOf(RAC_DATE.exec(card)?.[1] ?? ''))
    if (!title || !days || !title[1].startsWith(RAC_SITE)) return []
    return [
      {
        url: title[1],
        name: textOf(title[2]),
        ...days,
        tag: textOf(RAC_TAG.exec(card)?.[1] ?? ''),
      },
    ]
  })
}

export interface RacEventPage {
  id: string
  categories: string[]
  audience: string
  start?: string
  doors?: string
  end?: string
}

const RAC_ARTICLE = /<article\s+id=post-(\d+)\s+class="([^"]*)"/
const RAC_AUDIENCE =
  /event-header>\s*Audience\s*<\/div>\s*<div\s+class=event-content>([^<]*)</
const RAC_ROW = /<tr>\s*<td>([^<]*)<\/td>\s*<td>([^<]*)<\/td>\s*<\/tr>/g
// The row for when it starts is Show Begins, Show Starts, Event Start or Tip-Off so far
const STARTS = /\b(?:begins?|starts?|tip-?off|kick-?off|first bout)\b/i
const DOORS = /\bdoors\b/i
const ENDS = /\b(?:ends?|finish(?:es)?)\b/i

// The first row with a clock time whose label says what it is, so a TBC is skipped
function rowTime(rows: [string, string][], label: RegExp) {
  return rows.find(([name, time]) => label.test(name) && CLOCK.test(time))?.[1]
}

export function readRacEvent(html: string): RacEventPage {
  const article = RAC_ARTICLE.exec(html)
  if (!article) throw new Error('sent an event page with no event on it')
  const timings = html.slice(html.indexOf('class="section timings"'))
  const rows = [...timings.matchAll(RAC_ROW)].map(
    ([, name, time]): [string, string] => [textOf(name), textOf(time)],
  )
  const start = rowTime(rows, STARTS)
  const doors = rowTime(rows, DOORS)
  const end = rowTime(rows, ENDS)
  return {
    id: article[1],
    categories: [...article[2].matchAll(/\bevent-category-([a-z0-9-]+)/g)].map(
      ([, category]) => category,
    ),
    audience: textOf(RAC_AUDIENCE.exec(html)?.[1] ?? ''),
    ...(start && { start }),
    ...(doors && { doors }),
    ...(end && { end }),
  }
}

// The arena files each event under one or more of its filters, and the more particular one wins,
// so the Wildcats, filed under sport and family, are sport
const RAC_TYPES: [string, EventType][] = [
  ['comedy', 'comedy'],
  ['concert', 'live music'],
  ['sport', 'sport'],
  ['family', 'kids'],
]
const ADULTS = /18\s*\+|\bover 18\b|\badults? only\b/i
const CALLED_OFF = /\b(?:sold out|cancell?ed|postponed)\b/i

// Its time is when the show starts, or when the doors open while the start is still TBC, like the
// WWE nights on 7 Dec, and it's undefined when there's neither
function racNight(card: RacCard, page: RacEventPage): Night | undefined {
  const start = clockOn(card.firstDay, page.start ?? page.doors)
  if (!start) return undefined
  const said = RAC_TYPES.find(([category]) =>
    page.categories.includes(category),
  )?.[1]
  const type = showType(card.name, said)
  return {
    id: page.id,
    name: card.name,
    start,
    end: clockOn(card.firstDay, page.end),
    ...(type && { type }),
    // Every night at the arena is a ticket, and the pages don't say how much
    price: 'paid',
    ...(ADULTS.test(page.audience) && { adultsOnly: true }),
    venue: RAC_VENUE,
    url: card.url,
  }
}

// The nonce the what's on page hands its own list call, as data rather than code
const RAC_NONCE = /var events_ajax=(\{[^}]*\})/

function racNonce(html: string): string {
  const json = RAC_NONCE.exec(html)?.[1]
  const security = json
    ? (JSON.parse(json) as { security?: unknown }).security
    : undefined
  if (typeof security !== 'string' || !/^[a-z0-9]+$/i.test(security)) {
    throw new Error("sent a what's on page with no nonce for its list")
  }
  return security
}

export function racArena({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: Options = {}): EventSource {
  return {
    name: RAC.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const { get, took } = politely(fetcher, pauseMs)
      const { today, lastDay, isDue } = windowFrom(now)
      const security = racNonce(await (await get(RAC_WHATS_ON)).text())
      // The same POST the page makes for its list, with no filter
      const body = new URLSearchParams({
        action: 'load_all_events',
        security,
        type: '',
      })
      const cards = readRacCards(await (await get(RAC_AJAX, { body })).text())
      if (cards.length === 0) {
        throw new Error('sent back no events from its list call')
      }
      const due = cards.filter(
        (card) => card.firstDay <= lastDay && card.lastDay >= today,
      )
      log(
        `${RAC.name} listed ${cards.length} events, ${due.length} of them on by ${lastDay}`,
      )

      const calledOff = due.filter(({ tag }) => CALLED_OFF.test(tag))
      const severalDays = due.filter(
        (card) => !calledOff.includes(card) && card.firstDay !== card.lastDay,
      )
      const toFetch = due.filter(
        (card) => !calledOff.includes(card) && !severalDays.includes(card),
      )
      const untimed: string[] = []
      const failures: string[] = []
      const nights: Night[] = []
      for (const card of toFetch.slice(0, MOST_EVENT_PAGES)) {
        let page: RacEventPage
        try {
          page = readRacEvent(await (await get(card.url)).text())
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
          continue
        }
        const night = racNight(card, page)
        if (night) nights.push(night)
        else untimed.push(card.name)
      }
      const events = nights.filter(isDue).map((night) => toEvent(night, RAC))
      log(
        `${RAC.name}, sold out or called off, left out: ${distinct(calledOff.map(({ name }) => name))}`,
      )
      log(
        `${RAC.name}, on several days, left out: ${distinct(severalDays.map(({ name }) => name))}`,
      )
      log(`${RAC.name}, no set times, left out: ${distinct(untimed)}`)
      log(
        `${RAC.name} event pages: ${toFetch.length - failures.length} fetched, ${failures.length} failed, ${events.length} nights`,
      )
      log(`${RAC.name} ${took()}`)
      if (failures.length > 0 && failures.length === toFetch.length) {
        throw new Error(`every event page failed, like ${failures[0]}`)
      }
      return events
    },
  }
}

const ASTOR: Site = {
  source: 'astor-theatre',
  name: 'Astor Theatre',
  credit: 'Events from the Astor Theatre',
}
const ASTOR_LIST = 'https://astortheatreperth.com/event/'
// node/1594958808
const ASTOR_VENUE: Venue = {
  name: 'Astor Theatre',
  lat: -31.93409,
  lon: 115.8721,
}

export interface AstorShow {
  slug: string
  url: string
  name: string
  day: string
  doors?: string
  from?: string
  to?: string
  tickets: boolean
}

const ASTOR_ITEM = /<li>\s*<div class="date">([\s\S]*?)<\/li>/g
const ASTOR_DAY = /<h6 class="colr">\s*(\d{1,2})\s+([a-z]+)\s+(\d{4})/i
const ASTOR_TITLE =
  /<h5>\s*<a href="(https:\/\/astortheatreperth\.com\/events\/([a-z0-9-]+)\/)">([\s\S]*?)<\/a>/
const ASTOR_TIME =
  /<span class='time-title'>\s*([^<:]*):?\s*<\/span>([^<]*)<\/h6>/g
// Like "8:00PM &ndash; 10:45PM" or "7:30PM &ndash; TBC"
const ASTOR_RANGE = /\s*(?:&ndash;|–|-)\s*/

// Each date on the list with its doors and its show's start and end as the page writes them. The
// event pages only have the list's own category, so the list is all the reader needs.
export function readAstorList(html: string): AstorShow[] {
  return [...html.matchAll(ASTOR_ITEM)].flatMap(([, item]) => {
    const date = ASTOR_DAY.exec(item)
    const title = ASTOR_TITLE.exec(item)
    const day = date && dayFrom(date[1], date[2], date[3])
    if (!day || !title) return []
    const times = new Map(
      [...item.matchAll(ASTOR_TIME)].map(([, label, time]) => [
        label.trim().toLowerCase(),
        time,
      ]),
    )
    const doors = times.get('doors open')?.trim()
    const [from, to] = (times.get('event time') ?? '')
      .split(ASTOR_RANGE)
      .map((part) => part.trim())
    return [
      {
        slug: title[2],
        url: title[1],
        name: textOf(title[3]),
        day,
        ...(doors && { doors }),
        ...(from && { from }),
        ...(to && { to }),
        tickets: item.includes('class="booking_url"'),
      },
    ]
  })
}

export function astorTheatre({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: Options = {}): EventSource {
  return {
    name: ASTOR.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const { get, took } = politely(fetcher, pauseMs)
      const { lastDay, isDue } = windowFrom(now)
      const shows = readAstorList(await (await get(ASTOR_LIST)).text())
      if (shows.length === 0) throw new Error('sent a list with no shows on it')
      const due = shows.filter(({ day }) => day <= lastDay)
      log(
        `${ASTOR.name} listed ${shows.length} shows, ${due.length} of them on by ${lastDay}`,
      )
      const untimed: string[] = []
      const nights = due.flatMap((show): Night[] => {
        const start = clockOn(show.day, show.from ?? show.doors)
        if (!start) {
          untimed.push(show.name)
          return []
        }
        const type = showType(show.name)
        return [
          {
            id: show.slug,
            name: show.name,
            start,
            end: clockOn(show.day, show.to),
            ...(type && { type }),
            price: show.tickets ? 'paid' : 'unknown',
            venue: ASTOR_VENUE,
            url: show.url,
          },
        ]
      })
      const events = nights.filter(isDue).map((night) => toEvent(night, ASTOR))
      log(`${ASTOR.name}, no set times, left out: ${distinct(untimed)}`)
      log(`${ASTOR.name} kept ${events.length} nights, and ${took()}`)
      return events
    },
  }
}

const LYRICS: Site = {
  source: 'lyrics-underground',
  name: "Lyric's Underground",
  credit: "Events from Lyric's Underground",
}
const LYRICS_PAGE = 'https://www.lyriclane.com.au/lyrics-underground'
// Both rooms are at 22 Lyric Lane, the gigs down in the Underground and Live in the Laneway out
// the front of the bar, at the point of the app's own place for it, node/11259040613
const LYRICS_POINT = { lat: -31.93015, lon: 115.89271 }
const LYRICS_ROOMS = new Set(["Lyric's Underground", "Lyric's Bar"])

export interface LyricsEvent {
  id: string
  name: string
  venue: string
  start: Date
  // Only when the page shows it, since Wix fills in four hours when it doesn't
  end?: Date
  description: string
  tickets: boolean
}

// What the reader uses of the Wix events widget's data, every part of which might be missing
interface WixEvent {
  id?: string | null
  title?: string | null
  description?: string | null
  location?: { address?: string | null } | null
  scheduling?: {
    config?: {
      scheduleTbd?: boolean | null
      startDate?: string | null
      endDate?: string | null
      endDateHidden?: boolean | null
    } | null
  } | null
  registration?: { external?: { registration?: string | null } | null } | null
}
type WixWidgets = Record<
  string,
  Record<string, { events?: { events?: WixEvent[] | null } | null }>
>

const WIX_DATA =
  /<script type="application\/json" id="wix-warmup-data">([\s\S]*?)<\/script>/

// The page is Wix, and the events widget's data comes in the page, like Luna's Next.js data, with
// each event's start in UTC
export function readLyricsEvents(html: string): LyricsEvent[] {
  const json = WIX_DATA.exec(html)?.[1]
  const widgets = json
    ? (JSON.parse(json) as { appsWarmupData?: WixWidgets }).appsWarmupData
    : undefined
  const listed = Object.values(widgets ?? {}).flatMap((app) =>
    Object.values(app).flatMap((widget) => widget.events?.events ?? []),
  )
  if (listed.length === 0) throw new Error('sent a page with no events data')
  return listed.flatMap((event) => {
    const config = event.scheduling?.config
    const start = new Date(config?.startDate ?? '')
    const end = new Date(config?.endDate ?? '')
    const name = cleanText(event.title)
    if (!event.id || !name || config?.scheduleTbd) return []
    if (Number.isNaN(start.getTime())) return []
    return [
      {
        id: event.id,
        name,
        venue: cleanText(event.location?.address),
        start,
        ...(!config?.endDateHidden && !Number.isNaN(end.getTime()) && { end }),
        description: cleanText(event.description),
        tickets: Boolean(event.registration?.external?.registration),
      },
    ]
  })
}

const SOLD_OUT = /\bsold out\b/i

// Free when its note says so, like Live in the Laneway's "Free Entry ~ Live Music ~ Ground Floor",
// and paid when it has a link to buy tickets
function lyricsPrice({ description, tickets }: LyricsEvent) {
  const price = priceOf(description)
  return price.price === 'unknown' && tickets
    ? { price: 'paid' as const }
    : price
}

export function lyricsUnderground({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: Options = {}): EventSource {
  return {
    name: LYRICS.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const { get, took } = politely(fetcher, pauseMs)
      const { isDue, lastDay } = windowFrom(now)
      const listed = readLyricsEvents(await (await get(LYRICS_PAGE)).text())
      const due = listed.filter(isDue)
      log(
        `${LYRICS.name} listed ${listed.length} events, ${due.length} of them on by ${lastDay}`,
      )
      const soldOut = due.filter(({ name }) => SOLD_OUT.test(name))
      const elsewhere = due.filter(
        (event) => !soldOut.includes(event) && !LYRICS_ROOMS.has(event.venue),
      )
      const events = due
        .filter(
          (event) => !soldOut.includes(event) && !elsewhere.includes(event),
        )
        .map((event) => {
          const type = showType(event.name, undefined, 'live music')
          const night: Night = {
            id: event.id,
            name: event.name,
            start: event.start,
            end: event.end,
            ...(type && { type }),
            ...lyricsPrice(event),
            venue: { name: event.venue, ...LYRICS_POINT },
            // Its events have no pages of their own, so each links to the list
            url: LYRICS_PAGE,
          }
          return toEvent(night, LYRICS)
        })
      log(
        `${LYRICS.name}, sold out, left out: ${distinct(soldOut.map(({ name }) => name))}`,
      )
      log(
        `${LYRICS.name}, somewhere else, left out: ${distinct(elsewhere.map(({ name, venue }) => `${name} (${venue})`))}`,
      )
      log(`${LYRICS.name} kept ${events.length} gigs, and ${took()}`)
      return events
    },
  }
}

const METRO: Site = {
  source: 'metro-city',
  name: 'Metro City',
  credit: 'Events from Metro City',
}
const METRO_PAGE = 'https://metroconcertclub.com/events'
// node/5125645621
const METRO_VENUE: Venue = {
  name: 'Metro City',
  lat: -31.94739,
  lon: 115.85337,
}

// What the reader uses of an event in the page's data, every part of which might be missing
export interface MetroEvent {
  id?: number | null
  artistName?: string | null
  slug?: string | null
  genre?: string | null
  // Milliseconds, like 1797001200000 for 11 pm on 11 Dec in Perth
  eventDate?: number | null
  isSoldOut?: boolean | null
  isPublished?: boolean | null
}

interface QueryState {
  json?: { queries?: { state?: { data?: unknown } }[] | null } | null
}

// The page carries the data its React app fetched from /api/, which robots.txt asks bots to leave
// alone, so the reader only ever asks for the page
const METRO_DATA = /window\.__RQ_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/

const isMetroList = (data: unknown): data is MetroEvent[] =>
  Array.isArray(data) &&
  data.every(
    (item) => typeof item === 'object' && item !== null && 'artistName' in item,
  )

export function readMetroEvents(html: string): MetroEvent[] {
  const json = METRO_DATA.exec(html)?.[1]
  const queries = json ? (JSON.parse(json) as QueryState).json?.queries : []
  const events = (queries ?? [])
    .map(({ state }) => state?.data)
    .find(isMetroList)
  if (!events) throw new Error('sent a page with no events data')
  return events
}

// Its genres are mostly kinds of music, and a club night or an after party is filed under one the
// same as a gig, so it's only live music when the name says it's a gig
const GIG = /\b(?:live|tour|concerts?|gigs?)\b/i
const PARTY = /\bparty\b/i
const NOT_MUSIC = new Set([
  '',
  'comedy',
  'fight night',
  'special event',
  'other',
])

function metroType(name: string, genre: string): EventType | undefined {
  const filed = genre.toLowerCase()
  if (filed === 'comedy') return showType(name, 'comedy')
  if (filed === 'fight night') return showType(name, 'sport')
  const isGig = !NOT_MUSIC.has(filed) && GIG.test(name) && !PARTY.test(name)
  return showType(name, isGig ? 'live music' : undefined)
}

export function metroCity({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: Options = {}): EventSource {
  return {
    name: METRO.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const { get, took } = politely(fetcher, pauseMs)
      const { isDue, lastDay } = windowFrom(now)
      const listed = readMetroEvents(await (await get(METRO_PAGE)).text())
      const nights = listed.flatMap((event) => {
        const name = cleanText(event.artistName)
        const start = new Date(event.eventDate ?? Number.NaN)
        if (!name || !/^[a-z0-9-]+$/.test(event.slug ?? '')) return []
        if (Number.isNaN(start.getTime())) return []
        return [{ event, name, start }]
      })
      const due = nights.filter(isDue)
      log(
        `${METRO.name} listed ${listed.length} events, ${due.length} of them on by ${lastDay}`,
      )
      const shut = due.filter(
        ({ event }) => event.isSoldOut || event.isPublished === false,
      )
      const events = due
        .filter((night) => !shut.includes(night))
        .map(({ event, name, start }) => {
          const type = metroType(name, cleanText(event.genre))
          const night: Night = {
            id: String(event.id ?? event.slug),
            name,
            start,
            ...(type && { type }),
            price: 'paid',
            // Every show there is 18+, so none of them counts as for kids
            adultsOnly: true,
            venue: METRO_VENUE,
            url: `${METRO_PAGE}/${event.slug}`,
          }
          return toEvent(night, METRO)
        })
      log(
        `${METRO.name}, sold out or not published, left out: ${distinct(shut.map(({ name }) => name))}`,
      )
      log(`${METRO.name} kept ${events.length} nights, and ${took()}`)
      return events
    },
  }
}
