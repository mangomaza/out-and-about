import { distanceKm } from '../src/distance.ts'
import type { Event, Price } from '../src/event.ts'
import { nameMatch } from '../src/venue-names.ts'
import {
  addDays,
  perthTime,
  startOfPerthDay,
  toPerthIso,
} from '../src/perth-time.ts'
import type { Kind, Place, Suburb } from '../src/place.ts'
import { PAUSE_MS, councilRequests, pause, perthDate } from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { PERTH_BBOX } from './places.ts'
import { TRIVIA_VENUES, type Venue } from './trivia-venues.ts'

// Pub trivia from the companies that run it, each of which lists its venues with the night and
// the start (ADR-051). Each company's page gets read into quiz nights, and from there it's the
// same for all of them: put the venue on the map, then make a session for each night in the window.

export interface Company {
  id: string
  name: string
  credit: string
}

// One venue's quiz, as a company lists it
export interface QuizNight {
  // The company's own id for it, like a post id or the venue page's slug, for the event's id
  key: string
  venue: string
  // The bit of the address with the suburb in it, like "Perth CBD" or "Hillarys Boat Harbour"
  suburb: string
  // 0 is Sunday. A recurring night has a weekday and a one-off has on.
  weekday?: number
  week?: 1 | 2 | 3 | 4 | 'last'
  on?: string
  // Days a special takes the weekly night's place, like 2026-12-10
  except?: string[]
  // The first night back after a break
  from?: string
  // 24 hour, like 19:30
  time: string
  // A special's own name, like XMAS Trivia at The Stirling Arms
  name?: string
  price: Price
  url: string
}

// What a company's page gave, with what got left out and why for the log, like "Hotel Rottnest
// (On break for summer)"
export interface Listing {
  nights: QuizNight[]
  onBreak: string[]
  notWeekly: string[]
}

export interface Where {
  places: Place[]
  suburbs: Suburb[]
}

export interface Placed {
  by: 'places' | 'table'
  venue: Venue
}

// None of them say when a quiz ends. Quiz Meisters says its shows are two hours, so two hours is a
// guess at every quiz, and only a guess for the other two companies (ADR-051).
const GUESSED_MINUTES = 120
const MINUTE_MS = 60 * 1000
// A suburb's point is somewhere near its middle, and a pub on its main road can be a couple of
// km from it, while the same name in the next suburb over, like Clancy's in Applecross and in
// Fremantle, is further
const NEAR_SUBURB_KM = 3
// Where a quiz can be among the app's places. A bar can have more to its name than the company
// gives, like the Grosvenor Hotel for The Grosvenor, while a café or restaurant has to be the very
// same name, so The Station in South Perth isn't Juice Station.
const KINDS_BY_MATCH: Record<'same' | 'close', readonly Kind[]> = {
  same: ['bar', 'restaurant', 'cafe'],
  close: ['bar'],
}

const WEEKDAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]

// 0 for Sunday, from a day's name in any case, like MONDAY or Tuesday
export const weekdayOf = (text: string) => {
  const index = WEEKDAY_NAMES.indexOf(text.trim().toLowerCase())
  return index < 0 ? undefined : index
}

const MONTHLY =
  /^(first|second|third|fourth|last)\s+(\w+)\s+of\s+(?:(?:the|each)\s+)?month$/i
const MONTH_WEEKS = new Map<string, NonNullable<QuizNight['week']>>([
  ['first', 1],
  ['second', 2],
  ['third', 3],
  ['fourth', 4],
  ['last', 'last'],
])

// "First Wednesday of the month" or "Last Tuesday of each month"
export function monthlyOf(text: string) {
  const match = MONTHLY.exec(text.trim())
  if (!match) return undefined
  const week = MONTH_WEEKS.get(match[1].toLowerCase())
  const weekday = weekdayOf(match[2])
  if (week === undefined || weekday === undefined) return undefined
  return { week, weekday }
}

const CLOCK = /(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b/i

// "Quiz starts 7:00pm", "@ 7.30pm" or "7pm", as 19:30
export function clockOf(text: string): string | undefined {
  const time = CLOCK.exec(text)
  if (!time) return undefined
  const hour = (Number(time[1]) % 12) + (time[3].toLowerCase() === 'p' ? 12 : 0)
  return `${String(hour).padStart(2, '0')}:${time[2] ?? '00'}`
}

const wordsKey = (text: string) =>
  ` ${text
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim()} `

// The app's suburb named in a bit of an address, the longest first so West Perth isn't Perth
export function suburbIn(text: string, suburbs: Suburb[]): Suburb | undefined {
  const key = wordsKey(text)
  return suburbs
    .filter((suburb) => key.includes(wordsKey(suburb.name)))
    .sort((a, b) => b.name.length - a.name.length)[0]
}

export interface Run {
  start: Date
  end: Date
}

// The matching days in the window for a weekly night, monthly night or one-off, as long as it
// hasn't finished yet
export function sessionsOf(night: QuizNight, now: Date): Run[] {
  const [hours, minutes] = night.time.split(':').map(Number)
  const today = startOfPerthDay(now)
  const runs: Run[] = []
  for (let days = 0; days <= WINDOW_DAYS; days += 1) {
    const midnight = addDays(today, days)
    const day = perthDate(midnight)
    const local = perthTime(midnight)
    const isOn =
      night.on !== undefined
        ? day === night.on
        : local.weekday === night.weekday &&
          (night.week === undefined ||
            night.week === Math.ceil(local.day / 7) ||
            (night.week === 'last' &&
              perthTime(addDays(midnight, 7)).month !== local.month)) &&
          !night.except?.includes(day) &&
          (night.from === undefined || day >= night.from)
    if (!isOn) continue
    const start = new Date(
      midnight.getTime() + (hours * 60 + minutes) * MINUTE_MS,
    )
    const end = new Date(start.getTime() + GUESSED_MINUTES * MINUTE_MS)
    if (end > now) runs.push({ start, end })
  }
  return runs
}

const inPerth = ({ lat, lon }: Venue) =>
  lat >= PERTH_BBOX.south &&
  lat <= PERTH_BBOX.north &&
  lon >= PERTH_BBOX.west &&
  lon <= PERTH_BBOX.east

// The app's own bar or restaurant when there's exactly one with a name that agrees near the
// listed suburb, so the pub's card can say there's a quiz on (ADR-026), or else the hand-kept
// table. A venue in a suburb the app doesn't have, like Broome or Ringwood in Victoria, is outside
// Perth. Without a places file it goes by the table alone.
export function placeFor(
  night: QuizNight,
  { places, suburbs }: Where,
): Placed | 'outside' | undefined {
  const suburb = suburbIn(night.suburb, suburbs)
  if (suburbs.length > 0 && !suburb) return 'outside'
  const matches = suburb
    ? places.filter((place) => {
        const match = nameMatch(night.venue, place)
        return (
          match !== undefined &&
          KINDS_BY_MATCH[match].includes(place.kind) &&
          distanceKm(place, suburb) <= NEAR_SUBURB_KM
        )
      })
    : []
  if (matches.length === 1) {
    const [{ name, lat, lon }] = matches
    return { by: 'places', venue: { name, lat, lon } }
  }
  const listed = TRIVIA_VENUES.get(night.venue)
  if (!listed) return undefined
  return inPerth(listed) ? { by: 'table', venue: listed } : 'outside'
}

export function quizEvents(
  company: Company,
  night: QuizNight,
  venue: Venue,
  now: Date,
): Event[] {
  return sessionsOf(night, now).map(({ start, end }) => ({
    id: `${company.id}:${night.key}:${toPerthIso(start).slice(0, 16)}`,
    kind: 'event',
    name: night.name ?? `Quiz night at ${night.venue}`,
    type: 'quiz',
    start: toPerthIso(start),
    end: toPerthIso(end),
    endGuessed: true,
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    price: night.price,
    url: night.url,
    source: company.id,
    credit: company.credit,
  }))
}

const listOf = (lines: string[]) => lines.join(', ') || 'none'

// One source per company. It fetches the company's pages one at a time with a pause before each,
// reads them into quiz nights, and logs what it left out and how each venue got its place.
export function quizSource(
  company: Company,
  urls: string[],
  read: (pages: string[]) => Listing,
  {
    pauseMs = PAUSE_MS,
    log = console.log,
    places = [],
    suburbs = [],
    now,
  }: {
    pauseMs?: number
    log?: (line: string) => void
    places?: Place[]
    suburbs?: Suburb[]
    now?: Date
  } = {},
): EventSource {
  return {
    name: company.name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const at = now ?? new Date()
      const { request, count } = councilRequests(fetcher)
      const pages: string[] = []
      for (const [index, url] of urls.entries()) {
        if (index > 0) await pause(pauseMs)
        pages.push(await (await request(url)).text())
      }
      const { nights, onBreak, notWeekly } = read(pages)
      log(`${company.name} listed ${nights.length} quiz nights`)
      log(`${company.name}, on a break or closed, left out: ${listOf(onBreak)}`)
      log(`${company.name}, not every week, left out: ${listOf(notWeekly)}`)

      const outside: string[] = []
      const unplaced: string[] = []
      const fromPlaces = new Set<string>()
      const fromTable = new Set<string>()
      const events: Event[] = []
      for (const night of nights) {
        const placed = placeFor(night, { places, suburbs })
        const label = `${night.venue} (${night.suburb})`
        if (placed === 'outside') outside.push(label)
        else if (!placed) unplaced.push(label)
        else {
          ;(placed.by === 'places' ? fromPlaces : fromTable).add(night.venue)
          events.push(...quizEvents(company, night, placed.venue, at))
        }
      }
      log(`${company.name}, outside Perth, left out: ${listOf(outside)}`)
      log(
        `${company.name}, venues found among the app's places: ${fromPlaces.size} (${listOf([...fromPlaces])})`,
      )
      log(`${company.name}, venues from the table: ${fromTable.size}`)
      log(`${company.name}, unknown venues, left out: ${listOf(unplaced)}`)
      log(`${company.name}: ${events.length} sessions`)
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${company.name} took ${count()} requests in ${seconds} s`)
      return events
    },
  }
}
