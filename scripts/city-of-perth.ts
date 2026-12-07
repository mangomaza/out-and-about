import type { Event, EventType } from '../src/event.ts'
import {
  DAY_MS,
  perthMidnight,
  perthTime,
  toPerthIso,
} from '../src/perth-time.ts'
import { eventType } from './event-types.ts'
import type { EventSource, Fetcher } from './events.ts'

// The City of Perth's event permits, the layer behind data.wa.gov.au's "XB Events in the City App".
// It's open with no key, and every permit that's on now or coming up is one point (ADR-014).
export const PERMITS_URL =
  'https://services7.arcgis.com/v8XBa2naYNQGOjlG/arcgis/rest/services/EVT_LOC_EVENTSCURRENT_PV/FeatureServer/0/query'

// CC BY 4.0 asks for a credit wherever the data shows
export const CREDIT = 'Events from City of Perth event permits, CC BY 4.0'

const FIELDS = [
  'PERMIT_NUM',
  'EVT_DESC',
  'PROPERTY_ADDRESS',
  'EVT_START',
  'EVT_FINISH',
  'SCHEDULE',
  'EVT_STYLE',
  'PUBLIC_PRIVATE',
  'EVT_STATUS',
]

export interface Permit {
  attributes: {
    PERMIT_NUM: string
    EVT_DESC: string | null
    PROPERTY_ADDRESS: string | null
    // Epoch milliseconds, but only the day means anything. Every one comes back at 3:10 pm Perth time.
    EVT_START: number | null
    EVT_FINISH: number | null
    // Free text, where a season's permit says which days it's actually on
    SCHEDULE: string | null
    // Comma separated, like "Community,Concert,Food and drink"
    EVT_STYLE: string | null
    PUBLIC_PRIVATE: string | null
    EVT_STATUS: string | null
  }
  geometry?: { x: number; y: number } | null
}

const NOT_GOING_AHEAD = /postpone|cancel|withdrawn|refused/i
const PROMOTION = new Set(['Exhibition/ Promotion', 'Flyer distribution'])
// Public permits that aren't somewhere to go: stalls and literature tables, outreach and services for
// people sleeping rough, the council's consultation pop-ups, permits for a season's banners or stage,
// and junior clubs' games, which are really for the families
const NOT_AN_OUTING =
  /\b(?:stall|table|outreach|homeless|engagements?|coordination|wraps?|junior|merchandise)\b/i

// The permit's own Public flag does most of the work. Work functions, promotions and flyer
// handouts can still be marked Public, so they go too, and so does anything postponed.
export function isForThePublic({ attributes }: Permit): boolean {
  if (attributes.PUBLIC_PRIVATE !== 'Public') return false
  if (NOT_GOING_AHEAD.test(attributes.EVT_STATUS ?? '')) return false
  const styles = (attributes.EVT_STYLE ?? '')
    .split(',')
    .map((style) => style.trim())
  if (styles.includes('Work function')) return false
  if (styles.every((style) => PROMOTION.has(style))) return false
  return !NOT_AN_OUTING.test(attributes.EVT_DESC ?? '')
}

// A calendar day, 2026-12-12. The day maths runs in UTC, where every day is 24 hours.
type Day = string

const dayToUtc = (day: Day) => Date.parse(`${day}T00:00:00Z`)
const utcToDay = (ms: number): Day => new Date(ms).toISOString().slice(0, 10)
const nextDay = (day: Day) => utcToDay(dayToUtc(day) + DAY_MS)
const dayOf = (year: number, month: number, day: number): Day =>
  utcToDay(Date.UTC(year, month - 1, day))

function perthDay(epochMs: number): Day {
  const { year, month, day } = perthTime(new Date(epochMs))
  return dayOf(year, month, day)
}

function everyDay(first: Day, last: Day): Day[] {
  const days: Day[] = []
  for (let ms = dayToUtc(first); ms <= dayToUtc(last); ms += DAY_MS) {
    days.push(utcToDay(ms))
  }
  return days
}

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]
// "Dec" and "Sept" count as well as "December"
const MONTH_NAME = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`
const monthNumber = (name: string) =>
  MONTHS.findIndex((month) =>
    month.startsWith(name.toLowerCase().slice(0, 3)),
  ) + 1
const WEEKDAY_NAME = String.raw`(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*`
const ORDINAL = '(?:st|nd|rd|th)?'
const TO = String.raw`\s*(?:-|–|—|to)\s*`
const AND = String.raw`\s*(?:,|&|\band\b)\s*`
const NUMERIC_DATE = String.raw`\b(\d{1,2})/(\d{1,2})(?:/(\d{4}|\d{2}))?\b`
const WRITTEN_DATE = String.raw`\b(\d{1,2})${ORDINAL}\s+(${MONTH_NAME})\b(?:\s+(\d{4}))?`
const ANY_DATE = String.raw`(?:${NUMERIC_DATE}|${WRITTEN_DATE})`
// The month and year a written date ends on, for the days before it that leave them off
const MONTH_AHEAD = String.raw`\d{1,2}${ORDINAL}\s+(${MONTH_NAME})\b(?:\s+(\d{4}))?`
// "12-13 December 2026" or "Saturday 12 - Sunday 13 December" is a range, so the first day gets the
// month written out too
const DAY_TO_DAY = new RegExp(
  String.raw`(?<!/)\b(\d{1,2})${ORDINAL}${TO}(?=(?:${WEEKDAY_NAME}\s+)?${MONTH_AHEAD})`,
  'gi',
)
// "20 & 21 December 2026" or "Friday 24th, Saturday 25th and Monday 27th September 2027" is a list
// of days, so every one before the last gets the month written out too
const DAY_IN_A_LIST = new RegExp(
  String.raw`(?<!/)\b(\d{1,2})${ORDINAL}${AND}(?=(?:(?:${WEEKDAY_NAME}\s+)?\d{1,2}${ORDINAL}${AND})*(?:${WEEKDAY_NAME}\s+)?${MONTH_AHEAD})`,
  'gi',
)
const DATE_RANGE = new RegExp(
  String.raw`${ANY_DATE}${TO}(?:${WEEKDAY_NAME}\s+)?${ANY_DATE}`,
  'gi',
)
// "Bump in Tuesday 30 March" or "bump out 7/12" are days the site's booked, not days it's on
const BUMP_DAYS = new RegExp(
  String.raw`\bbump[\s-]*(?:in|out)\b[\s:,-]*(?:(?:on|from)\s+)?(?:${WEEKDAY_NAME}\s+)?${ANY_DATE}(?:${TO}(?:${WEEKDAY_NAME}\s+)?${ANY_DATE})?`,
  'gi',
)

// A date with no year gets whichever year puts it inside the permit, and one outside it is a typo or
// a bump-in day, so it's left out
function dayInside(
  first: Day,
  last: Day,
  month: number,
  day: number,
  year: string | undefined,
): Day | undefined {
  const years = year
    ? [year.length === 2 ? 2000 + Number(year) : Number(year)]
    : [Number(first.slice(0, 4)), Number(last.slice(0, 4))]
  return years
    .map((candidate) => dayOf(candidate, month, day))
    .find((candidate) => candidate >= first && candidate <= last)
}

// Every date in the text in order, undefined for the ones outside the permit
function datesIn(text: string, first: Day, last: Day): (Day | undefined)[] {
  return [...text.matchAll(new RegExp(ANY_DATE, 'gi'))].map(
    ([, day, month, year, writtenDay, monthName, writtenYear]) =>
      day
        ? dayInside(first, last, Number(month), Number(day), year)
        : dayInside(
            first,
            last,
            monthNumber(monthName),
            Number(writtenDay),
            writtenYear,
          ),
  )
}

// Up to a week with no days listed, a permit is a festival or a weekend that runs every day
const SHORT_RUN_DAYS = 7

// A range of up to a week inside the permit, like "5/12 - 6/12", is every day of it. A longer one,
// like "02/10/2026 - 30/04/2026" or "1 October - 13 November", is the season and doesn't say which
// days.
function daysOfRange(range: string, first: Day, last: Day): Day[] {
  const [from, to] = datesIn(range, first, last)
  if (!from || !to || to < from) return []
  const days = everyDay(from, to)
  return days.length <= SHORT_RUN_DAYS ? days : []
}

// The days a schedule lists, like "05/12/2026 06/12/2026", "27/12, 31/12", "Sunday 13 December 2026"
// or "12-13 December"
export function listedDays(schedule: string, first: Day, last: Day): Day[] {
  const text = schedule
    .replace(DAY_TO_DAY, '$1 $2 $3 - ')
    .replace(DAY_IN_A_LIST, '$1 $2 $3, ')
    .replace(BUMP_DAYS, ' ')
  const found = [
    ...[...text.matchAll(DATE_RANGE)].flatMap(([range]) =>
      daysOfRange(range, first, last),
    ),
    ...datesIn(text.replace(DATE_RANGE, ' '), first, last),
  ]
  return [...new Set(found.filter((day) => day !== undefined))].sort()
}

const WEEKDAYS = ['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur']
const WEEKDAY = String.raw`(?:${WEEKDAYS.join('|')})day`
// "Fridays", "Every Friday" or "each Saturday and Sunday"
const EVERY_WEEKDAY = new RegExp(
  String.raw`\b(?:(?:every|each)\s+${WEEKDAY}s?(?:${AND}${WEEKDAY}s?)*|${WEEKDAY}s)\b`,
  'gi',
)

// Whether it goes by the week, like "Sundays" or "every Friday"
export const isWeekly = (schedule: string) =>
  new RegExp(EVERY_WEEKDAY.source, 'i').test(schedule)

// 0 is Sunday
function onWeekdays(first: Day, last: Day, weekdays: Set<number>): Day[] {
  return everyDay(first, last).filter((day) =>
    weekdays.has(new Date(dayToUtc(day)).getUTCDay()),
  )
}

const WEEKEND = new Set([0, 6])

// "Fridays" or "Every Friday" on a season's permit means every Friday in it. "Friday" on its own is
// just one day.
function weeklyDays(schedule: string, first: Day, last: Day): Day[] {
  const weekdays = new Set(
    [...schedule.matchAll(EVERY_WEEKDAY)].flatMap(([match]) =>
      [...match.matchAll(new RegExp(WEEKDAY, 'gi'))].map(([name]) =>
        WEEKDAYS.indexOf(name.toLowerCase().slice(0, -3)),
      ),
    ),
  )
  return onWeekdays(first, last, weekdays)
}

// Which days a permit is actually on. Undefined when it covers a season and the schedule doesn't
// say which days, since a market every Friday would otherwise show up as on every day.
export function daysOn(
  first: Day,
  last: Day,
  schedule: string | null,
): Day[] | undefined {
  const listed = listedDays(schedule ?? '', first, last)
  if (listed.length > 0) return listed
  const weekly = weeklyDays(schedule ?? '', first, last)
  if (weekly.length > 0) return weekly
  const span = everyDay(first, last)
  return span.length <= SHORT_RUN_DAYS ? span : undefined
}

// Days next to each other become one event, so a two-day festival is one card
function runsOf(days: Day[]): Day[][] {
  const runs: Day[][] = []
  for (const day of days) {
    const run = runs[runs.length - 1]
    if (run && nextDay(run[run.length - 1]) === day) run.push(day)
    else runs.push([day])
  }
  return runs
}

// Permits carry their year or season on the end, "Brass on the Grass 2026", "Twilight Food Market
// 26.27" or "Junior Cricket Club matches for season 2026/27"
const SEASON_AT_END =
  /(?:\s+for\s+season)?\s+(?:\d{4}(?:\/\d{2,4})?|\d{2}[./]\d{2})$/i
const YEAR_AT_START = /^\d{4}\s+/

export function tidyName(name: string): string {
  const spaced = name.replace(/\s+/g, ' ').trim()
  return spaced.replace(SEASON_AT_END, '').replace(YEAR_AT_START, '') || spaced
}

// Names that only make sense with the street next to them
const GENERIC_SITE = /^(?:reserve|foreshore|.*event site)$/i
const KEEP_CAPS = new Set(['WA', 'UWA', 'PCEC'])
const SMALL_WORDS = new Set(['of', 'and', 'the', 'on', 'at'])

function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .map((word, index) => {
      if (KEEP_CAPS.has(word.toUpperCase())) return word.toUpperCase()
      if (index > 0 && SMALL_WORDS.has(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(' ')
}

// '"FORREST PLACE - WALK WAY"\r419 Wellington Street\rPERTH WA  6000' is Forrest Place - Walk Way,
// and '"KIOSK EVENT SITE"\rMurray Street Mall' is Murray Street Mall
export function venueOf(address: string | null): string {
  const lines = (address ?? '')
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter(Boolean)
  const site = /^"(.+)"$/.exec(lines[0] ?? '')?.[1]
  if (site && !GENERIC_SITE.test(site)) return titleCase(site)
  const street = site ? lines[1] : lines[0]
  return street?.replace(/^\d[\w/-]*\s+/, '') || 'City of Perth'
}

// A permit's styles are boxes ticked on the application for what'll happen there, often a few at
// once, so the kinds go in this order. Food and drink is ticked for anything with a food stall,
// Fringe World and the Latin Market included, so it only counts when the name doesn't say what it
// is. Community, Family function, Street appeal and the rest don't say what kind of thing it is
// (ADR-026).
const STYLES_IN_ORDER: [string, EventType][] = [
  ['Sporting', 'sport'],
  ['Music festival', 'festival'],
  ['Concert', 'live music'],
]

export function typeOf(
  name: string,
  style: string | null,
): EventType | undefined {
  const styles = (style ?? '').split(',').map((each) => each.trim())
  const said = STYLES_IN_ORDER.find(([each]) => styles.includes(each))?.[1]
  const food = styles.includes('Food and drink') ? 'food and drink' : undefined
  return eventType(name, said, food)
}

const round = (value: number) => Math.round(value * 1e5) / 1e5

function midnightIso(day: Day): string {
  const [year, month, date] = day.split('-').map(Number)
  return toPerthIso(perthMidnight(year, month, date))
}

function eventsFor({ attributes, geometry }: Permit): Event[] {
  const { EVT_START, EVT_FINISH, EVT_DESC } = attributes
  if (!geometry || EVT_START === null || EVT_FINISH === null || !EVT_DESC) {
    return []
  }
  const first = perthDay(EVT_START)
  const last = perthDay(EVT_FINISH)
  if (last < first) return []
  const listed = daysOn(first, last, attributes.SCHEDULE)
  // A season that doesn't say which days it's on, like SkyVista or Fringe World's hub, only counts
  // on its weekends, which is the safe guess. It keeps its last day so the screen can say so.
  const days = listed ?? onWeekdays(first, last, WEEKEND)
  const season = listed ? {} : { onUntil: last }
  const name = tidyName(EVT_DESC)
  const type = typeOf(name, attributes.EVT_STYLE)
  return runsOf(days).map((run) => ({
    id: `city-of-perth:${attributes.PERMIT_NUM}:${run[0]}`,
    kind: 'event',
    name,
    ...(type && { type }),
    start: midnightIso(run[0]),
    end: midnightIso(nextDay(run[run.length - 1])),
    allDay: true,
    venue: venueOf(attributes.PROPERTY_ADDRESS),
    lat: round(geometry.y),
    lon: round(geometry.x),
    // Most public permits in parks look free, but the permit never says
    price: 'unknown',
    source: 'city-of-perth',
    credit: CREDIT,
    ...season,
  }))
}

export function toEvents(permits: Permit[]): Event[] {
  return permits.filter(isForThePublic).flatMap(eventsFor)
}

export const cityOfPerth: EventSource = {
  name: 'City of Perth',
  async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
    const query = new URLSearchParams({
      where: '1=1',
      outFields: FIELDS.join(','),
      outSR: '4326',
      orderByFields: 'EVT_START',
      f: 'json',
    })
    const response = await fetcher(`${PERMITS_URL}?${query}`, {
      headers: {
        'User-Agent':
          'out-and-about (https://github.com/mangomaza/out-and-about)',
      },
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) {
      throw new Error(`answered ${response.status} ${response.statusText}`)
    }
    const body = (await response.json()) as {
      features?: Permit[]
      error?: { message?: string }
    }
    // ArcGIS sends a bad query back as a 200 with an error in it
    if (body.error) throw new Error(`said ${body.error.message}`)
    if (!Array.isArray(body.features)) throw new Error('sent no permits')
    return toEvents(body.features)
  },
}
