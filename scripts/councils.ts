import type { Event, EventType, Price } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  JOONDALUP_SUBURBS,
  KWINANA_SUBURBS,
  ROCKINGHAM_SUBURBS,
  STIRLING_SUBURBS,
  STIRLING_VENUES,
  WANNEROO_SUBURBS,
  WANNEROO_VENUES,
  type Venue,
} from './council-venues.ts'
import { eventType, typeFromName } from './event-types.ts'
import {
  type EventSource,
  type Fetcher,
  NOT_AN_OUTING,
  WINDOW_DAYS,
} from './events.ts'
import {
  type LocalTime,
  type Run,
  decodeEntities,
  localTime,
  sessionsOf,
} from './fremantle.ts'

// Councils whose sites Alyka built on Kentico. Stirling's, Wanneroo's and Rockingham's what's on
// pages get their list from the site's own search at /ksearch/eventresult, Joondalup's gets cards
// of HTML from /search/htmlresult, and Kwinana's gets cards and a calendar of every day each one's
// on from /aapi/advancesearchV2. Each event's page has an add to calendar block with its first and
// last day and its times (ADR-040).
export interface Council {
  // The events' source and the start of their ids
  id: string
  name: string
  site: string
  // Where its what's on page gets its list: the search, from the index the page asks for, cards, or
  // cards with a calendar
  listFrom: { searchIndex: string } | 'cards' | 'calendar'
  // Joondalup's, Kwinana's and Rockingham's event pages have a map with the venue on it, so every
  // outing's page is worth fetching. The others only give a street address, so an event whose
  // venue isn't in the table or the app's parks is left out before its page is fetched.
  mapOnPages: boolean
  // Its events' venues, by the name the listing gives them
  venues: Map<string, Venue>
  // Its suburbs, for the venues that aren't in the table but are one of the app's parks
  suburbs: Set<string>
}

export const COUNCILS: Council[] = [
  {
    id: 'stirling',
    name: 'City of Stirling',
    site: 'https://www.stirling.wa.gov.au',
    listFrom: { searchIndex: 'events' },
    mapOnPages: false,
    venues: STIRLING_VENUES,
    suburbs: STIRLING_SUBURBS,
  },
  {
    id: 'wanneroo',
    name: 'City of Wanneroo',
    site: 'https://www.wanneroo.wa.gov.au',
    listFrom: { searchIndex: 'eventlisting' },
    mapOnPages: false,
    venues: WANNEROO_VENUES,
    suburbs: WANNEROO_SUBURBS,
  },
  {
    id: 'joondalup',
    name: 'City of Joondalup',
    site: 'https://www.joondalup.wa.gov.au',
    listFrom: 'cards',
    mapOnPages: true,
    venues: new Map(),
    suburbs: JOONDALUP_SUBURBS,
  },
  {
    id: 'kwinana',
    name: 'City of Kwinana',
    site: 'https://www.kwinana.wa.gov.au',
    listFrom: 'calendar',
    mapOnPages: true,
    venues: new Map(),
    suburbs: KWINANA_SUBURBS,
  },
  {
    id: 'rockingham',
    name: 'City of Rockingham',
    site: 'https://rockingham.wa.gov.au',
    listFrom: { searchIndex: 'events' },
    mapOnPages: true,
    venues: new Map(),
    suburbs: ROCKINGHAM_SUBURBS,
  },
]

export const creditFor = (council: Council) => `Events from the ${council.name}`

const USER_AGENT = 'out-and-about (https://github.com/mangomaza/out-and-about)'

// Stirling listed 66 events on 7 Dec, Wanneroo 113, Joondalup 138, Kwinana 75 and Rockingham 108,
// so one page of 200 is the lot, and these caps only stop a run that's gone wrong
export const PAGE_SIZE = 200
export const MOST_LISTING_PAGES = 3
// They're councils' websites, so one page at a time with a second's pause before each. On 7 Dec
// about 20 a council were outings on in the next 10 days.
export const PAUSE_MS = 1000
export const MOST_EVENT_PAGES = 40
const REQUEST_TIMEOUT_MS = 20_000
// Each council has to finish well inside the deploy job's 10 minutes
const TOTAL_TIMEOUT_MS = 180_000

// What the search sends, every part of which might be missing. Each site has its own set of
// fields, so Stirling's venue is EventLocationTitle and Wanneroo's is Venues.
export interface ListedEvent {
  ArticleTitle?: string | null
  PageUrl?: string | null
  // The next day it's on, at midnight, like 2026-12-13T00:00:00
  ArticleReleaseDate?: string | null
  // When it's on in words, like "Saturdays weekly, 8.00am - 12.00 noon" or "Sunday, 6am to 11am"
  ArticleReleaseDateString?: string | null
  Categories?: string[] | null
  // Who it's for, on Rockingham's, like All ages, Seniors or Early years
  Topics?: string[] | null
  EventLocationTitle?: string | null
  Venues?: string[] | null
  EventIsFullyBooked?: boolean | null
}

export interface Listing {
  Data?: ListedEvent[] | null
  Total?: number | null
}

export interface Listed {
  url: string
  name: string
  nextDay?: string
  frequency: string
  categories: string[]
  venue?: string
  fullyBooked: boolean
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

export const cleanText = (text: string | null | undefined) =>
  decodeEntities(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()

// The events in one page of the search, each with the next day the site has it on. Only the
// council's own pages, whatever a link says.
const nameKey = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

// Wanneroo puts a subtitle after " | ", like "Food trucks | Butler" or "Underneath/Overlooked |
// Nonni day". One that's already in the venue, like Butler in "Kingsbridge Park, Butler", is
// dropped, since the card shows the venue under the name, and the rest read "Underneath/Overlooked:
// Nonni day".
export function tidyName(name: string, venue = ''): string {
  const bar = name.lastIndexOf(' | ')
  if (bar < 0) return name
  const title = name.slice(0, bar).replaceAll(' | ', ': ')
  const subtitle = name.slice(bar + 3)
  const inVenue = ` ${nameKey(venue)} `.includes(` ${nameKey(subtitle)} `)
  return inVenue ? title : `${title}: ${subtitle}`
}

export function listedIn(listing: Listing, site: string): Listed[] {
  return (listing.Data ?? []).flatMap((item) => {
    const name = cleanText(item.ArticleTitle)
    const path = item.PageUrl ?? ''
    if (!name || !path || !URL.canParse(path, site)) return []
    const url = new URL(path, site)
    if (url.origin !== new URL(site).origin) return []
    const nextDay = item.ArticleReleaseDate?.slice(0, 10) ?? ''
    const venue = cleanText(item.EventLocationTitle ?? item.Venues?.[0])
    return [
      {
        url: url.href,
        name: tidyName(name, venue),
        nextDay: DAY.test(nextDay) ? nextDay : undefined,
        frequency: cleanText(item.ArticleReleaseDateString),
        categories: [...(item.Categories ?? []), ...(item.Topics ?? [])]
          .map(cleanText)
          .filter(Boolean),
        venue: venue || undefined,
        fullyBooked: item.EventIsFullyBooked === true,
      },
    ]
  })
}

// Joondalup's cards, each with a label that has the whole name, which the card's title cuts short,
// and when and where it's on in words, like "Event Title: Table tennis. Category: Community event.
// Event Date: Every Thursday afternoon. Event Venue: Mildenhall Main Hall. Read more."
const CARD = /<article class="card">([\s\S]*?)<\/article>/g
const CARD_LINK = /<a href="([^"]*)" class="hotbox"\s+aria-label="([^"]*)"/
const CARD_LABEL =
  /^Event Title: (.*)\. Category: .*\. Event Date: (.*)\. Event Venue: (.*)\. Read more\.$/
const CARD_TAGS = /<div class="tags">([\s\S]*?)<\/div>/
const TAG = /<span>([^<]*)<\/span>/g
const CARD_DATE = /^(?:[a-z]+day,\s*)?(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{4})$/i

// A one-off's card has its date, like "Tuesday, 08 Dec 2026". Anything else, like "Every Saturday
// morning 8am" or "28 November 2026-1 January 2027", has no next day, so it's kept to be safe.
function dayOnCard(words: string): string | undefined {
  const [, day = '', month = '', year] = CARD_DATE.exec(words) ?? []
  const monthIndex = MONTHS.findIndex(
    (name) => name.slice(0, 3) === month.toLowerCase(),
  )
  if (monthIndex < 0) return undefined
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${day.padStart(2, '0')}`
}

export function cardsIn(html: string, site: string): Listed[] {
  return [...html.matchAll(CARD)].flatMap(([, card]) => {
    const [, path = '', label = ''] = CARD_LINK.exec(card) ?? []
    const [, title = '', when = '', where = ''] =
      CARD_LABEL.exec(cleanText(label)) ?? []
    const name = title.trim()
    if (!name || !URL.canParse(decodeEntities(path), site)) return []
    const url = new URL(decodeEntities(path), site)
    if (url.origin !== new URL(site).origin) return []
    const venue = where.trim()
    const tags = CARD_TAGS.exec(card)?.[1] ?? ''
    return [
      {
        url: url.href,
        name: tidyName(name, venue),
        nextDay: dayOnCard(when.trim()),
        frequency: when.trim(),
        categories: [...tags.matchAll(TAG)].map(([, tag]) => cleanText(tag)),
        venue: venue || undefined,
        fullyBooked: false,
      },
    ]
  })
}

// Kwinana's cards, each with its name, its venue under the pin, and a flag saying whether the City
// or a community group listed it. The calendar that comes with them has a day for each day an
// event's on, linking to its page with different capitals, like /City-Life/Things-to-do/... for the
// card's /city-life/things-to-do/...
const HOTBOX = /<a class="hotbox events" href="([^"]*)">([\s\S]*?)<\/a>/g
const HOTBOX_NAME = /<h3>(?:<span><\/span>)?([^<]*)<\/h3>/
const HOTBOX_VENUE = /<address>(?:<i[^>]*><\/i>)?([^<]*)<\/address>/
const COMMUNITY_FLAG = /<span class="community">/

// One day in Kwinana's calendar, every part of which might be missing
export interface CalendarDay {
  // Like 2026-12-11
  EventDate?: string | null
  EventUrl?: string | null
}

// 2026-12-11 is "11 Dec 2026", the way sessionsOf reads a list of days
function writtenDay(day: string): string {
  const [year, month, date] = day.split('-')
  const name = MONTHS[Number(month) - 1]
  return `${Number(date)} ${name.charAt(0).toUpperCase()}${name.slice(1, 3)} ${year}`
}

function daysByPage(calendar: CalendarDay[], site: string) {
  const days = new Map<string, string[]>()
  for (const { EventDate, EventUrl } of calendar) {
    const day = EventDate?.slice(0, 10) ?? ''
    if (!DAY.test(day) || !EventUrl || !URL.canParse(EventUrl, site)) continue
    const page = new URL(EventUrl, site).href.toLowerCase()
    days.set(page, [...(days.get(page) ?? []), day])
  }
  return days
}

// A community group's listing that's on more than one day is its own regular session, like a
// walking group, a craft circle or the foodbank, so it counts as filed under community groups. A
// one-off, like the carols, is whatever its name says.
export function hotboxesIn(
  html: string,
  calendar: CalendarDay[],
  site: string,
  today: string,
): Listed[] {
  const daysOf = daysByPage(calendar, site)
  return [...html.matchAll(HOTBOX)].flatMap(([, path, card]) => {
    const name = cleanText(HOTBOX_NAME.exec(card)?.[1])
    if (!name || !URL.canParse(decodeEntities(path), site)) return []
    const url = new URL(decodeEntities(path), site)
    if (url.origin !== new URL(site).origin) return []
    const venue = cleanText(HOTBOX_VENUE.exec(card)?.[1])
    const days = [...new Set(daysOf.get(url.href.toLowerCase()))].sort()
    return [
      {
        url: url.href,
        name: tidyName(name, venue),
        nextDay: days.find((day) => day >= today),
        frequency: days.map(writtenDay).join(', '),
        categories:
          COMMUNITY_FLAG.test(card) && days.length > 1
            ? ['Community group']
            : [],
        venue: venue || undefined,
        fullyBooked: false,
      },
    ]
  })
}

// Leaves out the events whose next day is after the window. One with no next day gets kept, to
// be safe.
export function dueBy(listed: Listed[], lastDay: string): Listed[] {
  return listed.filter(({ nextDay }) => !nextDay || nextDay <= lastDay)
}

// The library's story and rhyme times, crafts, groups, clubs and meetups, council meetings and
// briefings, fitness classes like Rockingham's summer Zumba, yoga and pilates, and anything called
// off or full. A club only counts at the end of a name, so a folk club's Christmas show stays.
const NOT_AN_OUTING_HERE =
  /\b(?:story ?times?|rhyme ?times?|toddler times?|groups?|meet-?ups?|crafternoons?|crafts?|chat|meetings?|briefings?|drop-in|zumba|yoga|pilates|cancell?ed|postponed|sold out|fully booked)\b|\bclubs?$/i
// A community celebration or a visit from Santa counts whatever it's filed under, even the
// library, since it's a day out for the family rather than a session you sign up to
const CELEBRATION = /\b(?:celebrations?|santa)\b/i
// A council's own festivals and music always count, so a music session at the library is an outing
const FESTIVALS = new Set([
  'city events',
  'major events',
  'music and concerts',
  'music and festivals',
  'signature events',
])
// Categories that make it a program you sign up to or join every week, like the library's
// sessions, a seniors' club, youth programs, fitness, workshops and school holiday activities.
// Canning's sustainability ones are its workshops and its eco education centre's (ADR-042).
const PROGRAMS = new Set([
  'adults',
  'business',
  'business & professional',
  'business education and networking',
  'business and professional',
  'children and youth',
  'council',
  'creec',
  'electrify everything',
  'family & education',
  'health & wellness',
  'health and wellbeing',
  'hobbies & special interest',
  'libraries',
  'libraries and community centres',
  'library',
  'school activities',
  'school holidays',
  'senior',
  'seniors',
  'technology',
  'waste and sustainability',
  'workshops',
  'workshops and programs',
  'young people',
  'youth',
])
// Canning files everything at its Hillview Intercultural Community Centre under Hillview, and it's
// all classes and groups, even the choirs and the folk dance a name would let through. Armadale's
// Humanitix calendar is the places you book, at the library's sessions and holiday crafts or in the
// carols' accessible viewing area, whose carols are listed on their own (ADR-043). Kwinana's
// community groups' weekly sessions and everything under health, fitness and wellbeing are classes
// and groups too, even the singing groups, the dance fitness and the sensory circus for babies.
// Gosnells' youth and families team runs drop-ins, skate jams and playgroups, and its music
// production hangout is a session too.
const ONLY_PROGRAMS = new Set([
  'community group',
  'health fitness and wellbeing',
  'hillview',
  'humanitix',
  'youth & families',
])
// A name that says it's a market, a film or a show counts whatever it's filed under, so the
// farmers market tagged health and wellbeing and the carols at the library stay
const OUTING_TYPES = new Set<EventType>([
  'comedy',
  'dance',
  'festival',
  'film',
  'live music',
  'market',
  'theatre',
])

// The councils file most of their listings under who they're for, so it's the same line Fremantle
// draws (ADR-025): festivals and shows are in, programs and the library's sessions are out
export function isAnOuting(name: string, categories: string[]): boolean {
  if (NOT_AN_OUTING.test(name) || NOT_AN_OUTING_HERE.test(name)) return false
  if (CELEBRATION.test(name)) return true
  const tags = categories.map((category) => category.toLowerCase())
  if (tags.some((tag) => ONLY_PROGRAMS.has(tag))) return false
  if (tags.some((tag) => FESTIVALS.has(tag))) return true
  const type = typeFromName(name)
  if (type && OUTING_TYPES.has(type)) return true
  return !tags.some((tag) => PROGRAMS.has(tag))
}

// Canning, Subiaco and Rockingham don't always file the library's own sessions under the
// library, like Subiaco's Nintendo Switch Session, which has no categories at all, so one at a
// library counts as filed there
export const filedUnder = (categories: string[], venue: string) =>
  /\blibrary\b/i.test(venue) ? [...categories, 'Library'] : categories

// The categories say who an event's for more than what it is, so only kids comes from them, and
// after the name (ADR-026). Subiaco's Music is the one that says what it is.
export function typeOf(
  name: string,
  categories: string[],
): EventType | undefined {
  const music = categories.some((category) => /^music$/i.test(category))
  const forKids = categories.some((category) =>
    /^(?:children|families|kids)$/i.test(category),
  )
  if (music) return eventType(name, undefined, 'live music')
  return eventType(name, undefined, forKids ? 'kids' : undefined)
}

// What an event page has that the listing doesn't
export interface EventPage {
  // The first day at the start time and the last day at the end time
  from?: LocalTime
  to?: LocalTime
  // What the page says under Cost, like "Free" or "Child: 4 to 13: $6 | Adult 14+: $8"
  cost: string
  // The days it lists under a label like "Market dates", for a series the listing only calls
  // "Various dates"
  dates?: string
  // When it's on in words, under Date on Rockingham's pages, like "Every Sunday from 15 November
  // 2026 to 28 February 2027", where its listing only gives the next day
  when?: string
  // Where its map has the venue, on Joondalup's pages
  point?: Pick<Venue, 'lat' | 'lon'>
  // Who a Joondalup page says it suits, like All ages or Seniors
  suitableFor?: string[]
}

// Stirling's add to calendar has a Google Calendar link in local time, like Fremantle's
const CALENDAR_LINK =
  /\bdates=(\d{8})T(\d{4})\d{2}\/(\d{8})T(\d{4})\d{2}(?![\dZ])/
// Wanneroo's and Joondalup's have the days and times on the dialog or its button, like
// data-startdate="December 12, 2026" data-starttime="16:00"
const CALENDAR_DIALOG = /<[^>]*\bdata-startdate="[^"]*"[^>]*>/
// A label ending in "dates" and the list under it, as long as the list comes before the next
// heading. Each page writes the label its own way, like <h3>Kingsbridge Park, Butler dates</h3>,
// <p><strong>Cabrini Park, Marangaroo dates</strong></p> or <h3>Market dates</h3>.
const DATES =
  /(?:<h[2-4][^>]*>|<p>\s*<strong>)(?:[^<]|<\/?strong>)*?\bdates\s*(?:<\/strong>\s*)?<\/(?:h[2-4]|p)>((?:(?!<h[1-6][\s>])[\s\S])*?<\/ul>)/i
// Under a Cost heading, on Joondalup's after "Cost:" in its list of details, on Kwinana's next to
// the price icon in its event information, or on Rockingham's under Price in its list of details
const COST =
  /<(?:div class="title"|h6)>\s*Cost\s*<\/(?:div|h6)>\s*<p>([\s\S]*?)<\/p>|<span>Cost:<\/span>\s*<\/span>([\s\S]*?)<\/li>|<span class="icon icon-price"><\/span>\s*Cost\s*<\/strong>\s*<span>([\s\S]*?)<\/span>|<div class="title"[^>]*>\s*Price\s*<\/div>\s*<div class="desc">([\s\S]*?)<\/div>/
const WHEN =
  /<div class="title"[^>]*>\s*Date\s*<\/div>\s*<div class="desc">([\s\S]*?)<\/div>/
const MAP = /<div class="googlemapcontainer[^>]*>/
const SUITABLE_FOR =
  /<span>Suitable for:<\/span>\s*<\/span>\s*<span class="tags">([\s\S]*?)<\/span>\s*<\/li>/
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

const attribute = (tag: string, name: string) =>
  decodeEntities(new RegExp(`\\bdata-${name}="([^"]*)"`).exec(tag)?.[1] ?? '')

// "December 7, 2026" and "08:30" is 2026-12-07 at 8:30 am
function writtenTime(date: string, clock: string): LocalTime | undefined {
  const [, month, day, year] =
    /^([a-z]+)\s+(\d{1,2}),\s*(\d{4})$/i.exec(date.trim()) ?? []
  const monthIndex = MONTHS.indexOf(month?.toLowerCase() ?? '')
  const [, hours, minutes] = /^(\d{1,2}):(\d{2})$/.exec(clock.trim()) ?? []
  if (monthIndex < 0 || !hours) return undefined
  const pad = (value: number | string) => String(value).padStart(2, '0')
  return localTime(
    `${year}${pad(monthIndex + 1)}${pad(day)}`,
    `${pad(hours)}${minutes}`,
  )
}

const textOf = (html: string) =>
  cleanText(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' '))

function pointOf(html: string): EventPage['point'] {
  const map = MAP.exec(html)?.[0]
  if (!map) return undefined
  const lat = Number.parseFloat(attribute(map, 'latitude'))
  const lon = Number.parseFloat(attribute(map, 'longitude'))
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : undefined
}

// Throws on a page with no calendar on it, like a block page, so it counts as failed
export function readEventPage(html: string): EventPage {
  const costMatch = COST.exec(html)
  const cost = textOf(
    costMatch?.[1] ?? costMatch?.[2] ?? costMatch?.[3] ?? costMatch?.[4] ?? '',
  )
  const datesHtml = DATES.exec(html)?.[1]
  const when = textOf(WHEN.exec(html)?.[1] ?? '')
  const point = pointOf(html)
  const suitableFor = [
    ...(SUITABLE_FOR.exec(html)?.[1] ?? '').matchAll(TAG),
  ].map(([, tag]) => cleanText(tag))
  // What only some pages have
  const extras = {
    ...(datesHtml ? { dates: textOf(datesHtml) } : {}),
    ...(when && { when }),
    ...(point && { point }),
    ...(suitableFor.length > 0 && { suitableFor }),
  }
  const dialog = CALENDAR_DIALOG.exec(html)?.[0]
  if (dialog) {
    return {
      from: writtenTime(
        attribute(dialog, 'startdate'),
        attribute(dialog, 'starttime'),
      ),
      to: writtenTime(
        attribute(dialog, 'enddate'),
        attribute(dialog, 'endtime'),
      ),
      cost,
      ...extras,
    }
  }
  const link = CALENDAR_LINK.exec(html)
  if (!link) throw new Error('sent a page with no calendar on it')
  return {
    from: localTime(link[1], link[2]),
    to: localTime(link[3], link[4]),
    cost,
    ...extras,
  }
}

// Paid from the cheapest price over $0, free when it says so with no price, and not sure otherwise,
// like "See event listing" or no Cost at all
export function priceOf(cost: string): { price: Price; priceFrom?: number } {
  const prices = [...cost.matchAll(/\$\s?(\d+(?:\.\d{1,2})?)/g)]
    .map(([, amount]) => Number(amount))
    .filter((amount) => amount > 0)
  if (prices.length > 0)
    return { price: 'paid', priceFrom: Math.min(...prices) }
  return /\bfree\b/i.test(cost) ? { price: 'free' } : { price: 'unknown' }
}

// Like 5:30PM - 6:30PM, 9am - 10.30am or 5.30 – 8.30pm
const TIME_RANGE =
  /^(\d{1,2})(?:[.:](\d{2}))?\s*([ap]m)?\s*(?:-|–|to)\s*(\d{1,2})(?:[.:](\d{2}))?\s*([ap]m)$/i

const minutesOf = (hour: string, minute = '0', meridiem = '') =>
  ((Number(hour) % 12) + (/pm/i.test(meridiem) ? 12 : 0)) * 60 + Number(minute)

const clockOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

// The page's time as a 24 hour start and end, or undefined for "All day" or anything else
export function timesOfDay(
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

const CLOCK = /^(\d{2}):(\d{2})(?::\d{2})?$/

// Canning and Subiaco list each session as its day and its times, like 2026-12-12 from 17:30:00 to
// 20:30:00. It's undefined when they don't say when it's on, like no times or the same two.
export function sessionOn(
  day: string,
  startTime: string,
  endTime: string,
): Run | undefined {
  const at = (clock: string) => {
    const time = CLOCK.exec(clock)
    return time
      ? localTime(day.replaceAll('-', ''), `${time[1]}${time[2]}`)
      : undefined
  }
  return sessionsOf({
    frequency: '',
    from: at(startTime),
    to: at(endTime),
  })?.[0]
}

// Every other week or once a month, which a calendar from the first day to the last can't say the
// weeks of
const NOT_WEEKLY = /\b(?:fortnight(?:ly)?|months?|monthly|every other)\b/i
// Wanneroo writes a weekly series as its weekday, "Sunday, 6am to 11am", while a one-off has its
// date, "Saturday 12 December, 4pm to 8pm"
const STARTS_WITH_A_WEEKDAY =
  /^(?:mon|tues|wednes|thurs|fri|satur|sun)day\b(?!\s*\d)/i

// The listing's words for when it's on, in the shape sessionsOf reads, or undefined when they can't
// say which days
export function frequencyOf(text: string): string | undefined {
  if (NOT_WEEKLY.test(text)) return undefined
  return STARTS_WITH_A_WEEKDAY.test(text) ? `Every ${text}` : text
}

export type LeftOut = 'no days' | 'no venue' | 'for seniors'

// One event per session, each linking back to its page. One that doesn't say which days it's on is
// left out, with why.
export function toEvents(
  council: Council,
  listed: Listed,
  venue: Venue,
  page: EventPage,
): { events: Event[]; leftOut?: LeftOut } {
  const sessionsFrom = (frequency: string | undefined) =>
    frequency === undefined
      ? undefined
      : sessionsOf({ frequency, from: page.from, to: page.to })
  // The page's own list of days says more than the listing's "Various dates" or "Fortnightly", and
  // its own words more than a listing that only gives the next day
  const sessions =
    sessionsFrom(page.dates) ??
    sessionsFrom(frequencyOf(page.when ?? listed.frequency))
  if (!sessions) return { events: [], leftOut: 'no days' }
  const slug = new URL(listed.url).pathname.split('/').filter(Boolean).pop()
  const type = typeOf(listed.name, listed.categories)
  return {
    events: sessions.map(({ start, end }) => ({
      id: `${council.id}:${slug}:${toPerthIso(start).slice(0, 16)}`,
      kind: 'event' as const,
      name: listed.name,
      ...(type && { type }),
      start: toPerthIso(start),
      end: toPerthIso(end),
      allDay: false,
      venue: venue.name,
      lat: venue.lat,
      lon: venue.lon,
      ...priceOf(page.cost),
      url: listed.url,
      source: council.id,
      credit: creditFor(council),
    })),
  }
}

// What came back from each event page, for the log
interface PageOutcome {
  listed: Listed
  failed?: string
  leftOut?: LeftOut
  events: Event[]
}

function describePages(council: Council, outcomes: PageOutcome[]): string[] {
  const failed = outcomes.filter(({ failed }) => failed).length
  const kept = outcomes.filter(({ events }) => events.length > 0)
  const sessions = kept.reduce((total, { events }) => total + events.length, 0)
  const noDays = outcomes
    .filter(({ leftOut }) => leftOut === 'no days')
    .map(({ listed }) => `${listed.name} (${listed.frequency})`)
  const noVenue = outcomes
    .filter(({ leftOut }) => leftOut === 'no venue')
    .map(({ listed }) => `${listed.venue ?? 'none'} (${listed.name})`)
  const forSeniors = outcomes
    .filter(({ leftOut }) => leftOut === 'for seniors')
    .map(({ listed }) => listed)
  return [
    [
      `${council.name} event pages: ${outcomes.length - failed} fetched`,
      `${failed} failed`,
      `${noDays.length} that don't say which days`,
      `${noVenue.length} with an unknown venue`,
      `${forSeniors.length} only for seniors`,
      `${sessions} sessions from ${kept.length} events`,
    ].join(', '),
    `${council.name}, no days to go by, left out: ${noDays.join(', ') || 'none'}`,
    `${council.name}, no map on the page and an unknown venue, left out: ${noVenue.join(', ') || 'none'}`,
    `${council.name}, only for seniors, left out: ${names(forSeniors)}`,
  ]
}

export const pause = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms))

// A GET, or a POST when there's a body, of JSON with the search's own headers, or of a form's fields
// the way a page posts its form back (ADR-044)
export type Request = (
  url: string,
  post?: { body: unknown; headers?: Record<string, string> },
) => Promise<Response>

// Every request a council source makes, counted, with the app's User-Agent and its own timeout,
// all under one deadline for the whole run. An error status throws.
export function councilRequests(fetcher: Fetcher): {
  request: Request
  count: () => number
} {
  const deadline = AbortSignal.timeout(TOTAL_TIMEOUT_MS)
  let requests = 0
  const request: Request = async (url, post) => {
    requests += 1
    const form = post?.body instanceof URLSearchParams ? post.body : undefined
    const response = await fetcher(url, {
      method: post ? 'POST' : 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        ...(post && {
          'Content-Type': form
            ? 'application/x-www-form-urlencoded'
            : 'application/json',
          ...post.headers,
        }),
      },
      body: form ? form.toString() : post && JSON.stringify(post.body),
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
  return { request, count: () => requests }
}

export const searchUrl = (council: Council) =>
  `${council.site}/ksearch/eventresult`

// The same search the what's on page makes, with what to search in its headers and the paging in
// its body
function searchFor(searchIndex: string, page: number) {
  return {
    headers: {
      SearchParam: JSON.stringify([
        {
          key: 'classname',
          values: ['AWPT.Event'],
          or: 'true',
          operator: 'eq',
        },
        {
          key: 'searchindexes',
          values: [searchIndex],
          or: 'true',
          operator: 'eq',
        },
      ]),
      SearchFilter: '[]',
    },
    body: {
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      page,
      pageSize: PAGE_SIZE,
    },
  }
}

async function listFromSearch(
  council: Council,
  searchIndex: string,
  request: Request,
  pauseMs: number,
): Promise<Listed[]> {
  const listed = new Map<string, Listed>()
  for (let page = 1; page <= MOST_LISTING_PAGES; page++) {
    if (page > 1) await pause(pauseMs)
    const response = await request(
      searchUrl(council),
      searchFor(searchIndex, page),
    )
    const listing = (await response.json()) as Listing | null
    if (!Array.isArray(listing?.Data)) throw new Error('sent no events list')
    for (const item of listedIn(listing, council.site)) {
      listed.set(item.url, item)
    }
    const total = Number(listing.Total)
    if (listing.Data.length < PAGE_SIZE || listed.size >= total) break
  }
  return [...listed.values()]
}

export const cardsUrl = (council: Council) =>
  `${council.site}/search/htmlresult`

const parameter = (key: string, value: string) => ({ key, values: [{ value }] })

// The same request Joondalup's events calendar makes for its cards: every event that hasn't
// finished, drawn the way the page draws them
function cardsFor(page: number) {
  return {
    headers: {},
    body: {
      SI: 'Events',
      OB: '',
      Q: '',
      PS: PAGE_SIZE,
      FS: PAGE_SIZE,
      PG: page,
      PR: [
        parameter('widgetclassname', 'AWEventSmartSearchListing'),
        parameter('widgettemplatename', 'AWEventSmartSearchListing'),
        parameter('transformationname', 'AWPT.Event.SmartSearchItem'),
        parameter('headertransformationname', 'AWPT.Event.SmartSearchHeader'),
        parameter('footertransformationname', 'AWPT.Event.SmartSearchFooter'),
        parameter('classname', 'AWPT.Event'),
        parameter('nodealiaspath', '/What-s-On/Events-Calendar'),
        parameter('FilterIsExpired', 'false'),
        parameter('EventPossibleStart', '[0 TO 99999999999999]'),
      ],
      IncludeFirst: false,
    },
  }
}

const ANOTHER_PAGE = /<input id="hasnextpage" value="true"/

async function listCards(
  council: Council,
  request: Request,
  pauseMs: number,
): Promise<Listed[]> {
  const listed = new Map<string, Listed>()
  for (let page = 1; page <= MOST_LISTING_PAGES; page++) {
    if (page > 1) await pause(pauseMs)
    const response = await request(cardsUrl(council), cardsFor(page))
    const result = (await response.json()) as { htmlResult?: unknown } | null
    if (typeof result?.htmlResult !== 'string') {
      throw new Error('sent no events list')
    }
    for (const item of cardsIn(result.htmlResult, council.site)) {
      listed.set(item.url, item)
    }
    if (!ANOTHER_PAGE.test(result.htmlResult)) break
  }
  return [...listed.values()]
}

export const calendarUrl = (council: Council) =>
  `${council.site}/aapi/advancesearchV2`

// Kwinana's topics, by the value its filter sends and the name it shows
const KWINANA_TOPICS = new Map([
  ['EnvironmentAndSustainability', 'Environment and Sustainability'],
  ['HealthFitnessAndWellbeing', 'Health Fitness and Wellbeing'],
  ['LibrariesAndCommunityCentres', 'Libraries and Community Centres'],
  ['BusinessAndProfessional', 'Business and Professional'],
  ['MarketsAndOutdoor', 'Markets and Outdoor'],
  ['ArtMusicAndCulture', 'Art, Music and Culture'],
  ['MajorEvents', 'Major Events'],
])

// The same request Kwinana's what's on page makes: every event that hasn't finished by today,
// looking a century ahead like the page does, or only the ones in a topic
function calendarFor(today: string, page: number, topic?: string) {
  const from = today.replaceAll('-', '')
  const until = `${Number(from.slice(0, 4)) + 100}${from.slice(4)}`
  return {
    headers: {},
    body: {
      SI: '',
      OB: 'PossibleDateStart ASC',
      Q: '',
      PS: PAGE_SIZE,
      PG: page,
      PR: [
        parameter('transformationname', 'Alyka.Event.SmartSearchResults'),
        parameter('classname', 'Alyka.Event'),
        parameter(
          'headertransformationname',
          'Alyka.Event.HeaderTransformation',
        ),
        parameter(
          'footertransformationname',
          'Alyka.Event.FooterTransformation',
        ),
        parameter('eventcalendar', 'eventcalendar'),
        parameter('PossibleDateEnd', `DATERANGE=[${from} TO ${until}]`),
        parameter('searchindexes', 'Events'),
        ...(topic
          ? [
              {
                OR: true,
                key: 'EventCategories',
                operater: 'like',
                values: [{ value: topic }],
              },
            ]
          : []),
      ],
      IncludeFirst: false,
    },
  }
}

// Every page of one of Kwinana's searches, up to three
async function calendarPages(
  council: Council,
  request: Request,
  pauseMs: number,
  today: string,
  topic?: string,
): Promise<{ html: string; calendar: CalendarDay[] }> {
  let html = ''
  const calendar: CalendarDay[] = []
  for (let page = 1; page <= MOST_LISTING_PAGES; page++) {
    if (page > 1) await pause(pauseMs)
    const response = await request(
      calendarUrl(council),
      calendarFor(today, page, topic),
    )
    const result = (await response.json()) as {
      htmlResult?: unknown
      Calendar?: unknown
    } | null
    if (typeof result?.htmlResult !== 'string') {
      throw new Error('sent no events list')
    }
    html += result.htmlResult
    if (Array.isArray(result.Calendar)) calendar.push(...result.Calendar)
    if (!ANOTHER_PAGE.test(result.htmlResult)) break
  }
  return { html, calendar }
}

// Kwinana's cards don't say which topics each event's in, so those come from searching each topic
// the way the page's filter does, the same as Canning's categories (ADR-042)
async function listCalendar(
  council: Council,
  request: Request,
  pauseMs: number,
  today: string,
): Promise<Listed[]> {
  const { html, calendar } = await calendarPages(
    council,
    request,
    pauseMs,
    today,
  )
  const topics = new Map<string, string[]>()
  for (const [value, topic] of KWINANA_TOPICS) {
    await pause(pauseMs)
    const filed = await calendarPages(council, request, pauseMs, today, value)
    for (const { url } of hotboxesIn(filed.html, [], council.site, today)) {
      topics.set(url, [...(topics.get(url) ?? []), topic])
    }
  }
  return hotboxesIn(html, calendar, council.site, today).map((item) => ({
    ...item,
    categories: [...(topics.get(item.url) ?? []), ...item.categories],
  }))
}

function listUpcoming(
  council: Council,
  request: Request,
  pauseMs: number,
  today: string,
): Promise<Listed[]> {
  if (council.listFrom === 'cards') return listCards(council, request, pauseMs)
  if (council.listFrom === 'calendar') {
    return listCalendar(council, request, pauseMs, today)
  }
  return listFromSearch(council, council.listFrom.searchIndex, request, pauseMs)
}

// Joondalup files its seniors' clubs under Community event, and only the page says they're for
// seniors, so a page that only suits seniors counts the same as Stirling's Senior category
const isForSeniors = (listed: Listed, page: EventPage) =>
  page.suitableFor?.every((who) => /^seniors?$/i.test(who)) === true &&
  !isAnOuting(listed.name, [...listed.categories, 'Senior'])

// Where an event is, from the point on its page's map if it has one
type VenueOf = (listed: Listed, point?: EventPage['point']) => Venue | undefined

// A page that fails is skipped and counted, not the end of the run
async function fetchPage(
  council: Council,
  request: Request,
  listed: Listed,
  venueOf: VenueOf,
): Promise<PageOutcome> {
  try {
    const page = readEventPage(await (await request(listed.url)).text())
    if (isForSeniors(listed, page)) {
      return { listed, leftOut: 'for seniors', events: [] }
    }
    const venue = venueOf(listed, page.point)
    if (!venue) return { listed, leftOut: 'no venue', events: [] }
    return { listed, ...toEvents(council, listed, venue, page) }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { listed, failed: reason, events: [] }
  }
}

export const perthDate = (at: Date) => toPerthIso(at).slice(0, 10)

const names = (listed: Listed[]) =>
  listed.map(({ name }) => name).join(', ') || 'none'

// Parks, beaches and nature reserves, the places a venue's name can only be one of. A beach named
// after its suburb because it has no name of its own doesn't count.
const isOpenSpace = ({ kind, name, unnamed }: Place) =>
  !unnamed &&
  (kind === 'park' ||
    kind === 'beach' ||
    (kind === 'walk' && /\breserve\b/i.test(name)))

// A venue the table doesn't have, like "Kingsbridge Park, Butler", found among the app's own
// parks, beaches and reserves by its name and, after a comma, its suburb. Only in the council's
// own suburbs, and only when exactly one place matches, so a same-named park somewhere else can't.
export function venueFromPlaces(
  venue: string,
  places: Place[],
  suburbs: Set<string>,
  eligible = isOpenSpace,
): Venue | undefined {
  const comma = venue.lastIndexOf(',')
  const name = nameKey(comma < 0 ? venue : venue.slice(0, comma))
  const suburb = comma < 0 ? undefined : nameKey(venue.slice(comma + 1))
  const matches = places.filter(
    (place) =>
      eligible(place) &&
      suburbs.has(place.suburb ?? '') &&
      nameKey(place.name) === name &&
      (suburb === undefined || nameKey(place.suburb ?? '') === suburb),
  )
  if (matches.length !== 1) return undefined
  return { name: venue, lat: matches[0].lat, lon: matches[0].lon }
}

// A venue in the table by any part of the listing's place between commas, full stops or colons,
// since Belmont puts the room first, like "Events Room, Ruth Faulkner Library", and Bayswater the
// address after, like "Bert Wright Park, Bayswater"
export const venueIn = (place: string, venues: Map<string, Venue>) =>
  place
    .split(/[,.:]/)
    .map((part) => venues.get(part.trim()))
    .find(Boolean)

// One source per council, so each one's fetched alongside the others and one that fails only
// leaves its own events out. The app's places are what's in places.json, for the venues the
// table doesn't have.
export function councilEvents(
  council: Council,
  {
    pauseMs = PAUSE_MS,
    log = console.log,
    places = [],
  }: {
    pauseMs?: number
    log?: (line: string) => void
    places?: Place[]
  } = {},
): EventSource {
  return {
    name: council.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const { request, count } = councilRequests(fetcher)

      const today = perthDate(new Date())
      const listed = await listUpcoming(council, request, pauseMs, today)
      const lastDay = perthDate(addDays(new Date(), WINDOW_DAYS))
      const due = dueBy(listed, lastDay)
      log(
        `${council.name} listed ${listed.length} upcoming events, ${due.length} of them on by ${lastDay}`,
      )
      // Rockingham doesn't file the library's own sessions under the library
      const notOutings = due.filter(
        ({ name, categories, venue, fullyBooked }) =>
          fullyBooked || !isAnOuting(name, filedUnder(categories, venue ?? '')),
      )
      const outings = due.filter((item) => !notOutings.includes(item))
      const fromPlaces = new Set<string>()
      // The page's map, then the table, then the app's parks
      const venueOf: VenueOf = (item, point) => {
        const name = item.venue ?? ''
        if (!name) return undefined
        if (point) return { name, ...point }
        const listedVenue = council.venues.get(name)
        if (listedVenue) return listedVenue
        const venue = venueFromPlaces(name, places, council.suburbs)
        if (venue) fromPlaces.add(name)
        return venue
      }
      // A card with no venue can't be placed, even on a page with a map, like Kwinana's lights trail
      const toFetch = council.mapOnPages
        ? outings.filter((item) => item.venue)
        : outings.filter((item) => venueOf(item))
      const unplaced = outings.filter((item) => !toFetch.includes(item))
      log(
        `${council.name}, not outings or full, left out: ${names(notOutings)}`,
      )
      log(
        `${council.name}, unknown venues, left out: ${
          unplaced
            .map(({ name, venue }) => `${venue ?? 'none'} (${name})`)
            .join(', ') || 'none'
        }`,
      )
      if (toFetch.length > MOST_EVENT_PAGES) {
        log(
          `Only fetching the first ${MOST_EVENT_PAGES} of ${toFetch.length} ${council.name} event pages`,
        )
      }
      const outcomes: PageOutcome[] = []
      for (const item of toFetch.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        outcomes.push(await fetchPage(council, request, item, venueOf))
      }
      log(
        `${council.name}, venues found among the app's parks: ${[...fromPlaces].join(', ') || 'none'}`,
      )
      describePages(council, outcomes).forEach((line) => log(line))
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${council.name} took ${count()} requests in ${seconds} s`)
      const failures = outcomes.filter(({ failed }) => failed)
      if (outcomes.length > 0 && failures.length === outcomes.length) {
        throw new Error(`every event page failed, like ${failures[0].failed}`)
      }
      return outcomes.flatMap(({ events }) => events)
    },
  }
}
