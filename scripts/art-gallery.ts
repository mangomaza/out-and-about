import type { Event } from '../src/event.ts'
import {
  addDays,
  perthTime,
  startOfPerthDay,
  toPerthIso,
} from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import { cleanText, councilRequests } from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { decodeEntities } from './fremantle.ts'

// AGWA's what's on page opens on its Today view, which lists everything on, each card with its
// dates or its weekly times as text. Its Week and Month views answered 403 in the survey, so it's
// this one page (ADR-049).
const SITE = 'https://artgallery.wa.gov.au'
export const WHATS_ON = `${SITE}/whats-on/`
const SOURCE = 'art-gallery'
const NAME = 'Art Gallery'
const CREDIT = 'Events from the Art Gallery of Western Australia'

// way/30736563, the Main Gallery Building, which OpenStreetMap tags as the gallery
const GALLERY: Venue = {
  name: 'Art Gallery of Western Australia',
  lat: -31.95062,
  lon: 115.86094,
}

export interface GalleryCard {
  name: string
  // exhibitions or events
  category: string
  free: boolean
  // The card's date line, a run of dates for an exhibition or weekly times for a tour
  when: string
  url: string
}

const CARD =
  /<div class="mix item dc-card[^"]*">([\s\S]*?)<a [^>]*href="([^"]+)"[^>]*class="overlay"/g
const SPAN = /<span>([^<]*)<\/span>/g
const NAME_TAG = /<h3>([\s\S]*?)<\/h3>/
const DATE = /<div class="date">([\s\S]*?)<\/div>/
const LENGTH = /(?:(\d+(?:\.\d+)?)\s*hours?)?\s*(?:(\d+)\s*min(?:ute)?s?)?/gi
// The cards don't say how long a tour runs, so an hour is a guess at a gallery highlights tour
const GUESSED_MINUTES = 60

const text = (html: string) =>
  cleanText(decodeEntities(html.replace(/<[^>]*>/g, ' ')))

const minutesOf = (hour: number, minute: number, half: string) =>
  ((hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0)) * 60 + minute

export function readWhatsOn(html: string): GalleryCard[] {
  return [...html.matchAll(CARD)].flatMap(([, card, url]) => {
    const name = NAME_TAG.exec(card)?.[1]
    if (!name) return []
    const meta = [...card.matchAll(SPAN)].map(([, value]) => text(value))
    return [
      {
        name: text(name),
        category: meta[0] ?? '',
        free: meta.some((value) => /^free$/i.test(value)),
        when: text(DATE.exec(card)?.[1] ?? ''),
        url: decodeEntities(url),
      },
    ]
  })
}

// A length in the card's line, like "45 minutes" or "1.5 hours", when it gives one
function lengthIn(when: string): number | undefined {
  for (const [, hours, minutes] of when.matchAll(LENGTH)) {
    const total = Math.round(Number(hours ?? 0) * 60) + Number(minutes ?? 0)
    if (total > 0) return total
  }
  return undefined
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
const MONTH_NAMES = [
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

// A time sets the clock for the weekdays after it, and a weekday can be kept to one month, as in
// "11am Saturdays in November & Mondays in December"
const SCHEDULE = new RegExp(
  `(\\d{1,2})(?::(\\d{2}))?\\s*([ap]m)|(${WEEKDAY_NAMES.join('|')})s?(?:\\s+in\\s+(${MONTH_NAMES.join('|')}))?`,
  'gi',
)

interface Weekly {
  minutes: number
  weekday: number
  month?: number
}

function weeklyTimes(when: string): Weekly[] {
  let minutes: number | undefined
  const times: Weekly[] = []
  for (const [, hour, minute, half, weekday, month] of when.matchAll(
    SCHEDULE,
  )) {
    if (hour) minutes = minutesOf(Number(hour), Number(minute ?? 0), half)
    else if (minutes !== undefined) {
      times.push({
        minutes,
        weekday: WEEKDAY_NAMES.indexOf(weekday.toLowerCase()),
        ...(month && { month: MONTH_NAMES.indexOf(month.toLowerCase()) + 1 }),
      })
    }
  }
  return times
}

// The starts a card's weekly times give over the days from the start of `from`'s day
export function sessionsIn(when: string, from: Date, days: number): Date[] {
  const times = weeklyTimes(when)
  const firstDay = startOfPerthDay(from)
  return Array.from({ length: days }, (_, index) =>
    startOfPerthDay(addDays(firstDay, index + 0.5)),
  ).flatMap((day) => {
    const { weekday, month } = perthTime(day)
    return times
      .filter(
        (time) => time.weekday === weekday && (time.month ?? month) === month,
      )
      .map((time) => new Date(day.getTime() + time.minutes * 60_000))
  })
}

// AGWA ends each tour's name with "| Guided Tours", which the card's label already says, and on a
// phone it pushes the tour's own name off the line
const TOUR_SUFFIX = /\s*\|\s*guided tours?$/i

const slugOf = (url: string) =>
  new URL(url).pathname.split('/').filter(Boolean).at(-1)

function toEvent(card: GalleryCard, start: Date): Event {
  const length = lengthIn(card.when)
  const end = new Date(start.getTime() + (length ?? GUESSED_MINUTES) * 60_000)
  return {
    id: `${SOURCE}:${slugOf(card.url)}:${toPerthIso(start).slice(0, 16)}`,
    kind: 'event',
    name: card.name.replace(TOUR_SUFFIX, ''),
    type: 'tour',
    start: toPerthIso(start),
    end: toPerthIso(end),
    ...(length === undefined && { endGuessed: true as const }),
    allDay: false,
    venue: GALLERY.name,
    lat: GALLERY.lat,
    lon: GALLERY.lon,
    price: card.free ? 'free' : 'unknown',
    url: card.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

export function artGallery({
  log = console.log,
  now,
}: {
  log?: (line: string) => void
  now?: Date
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const at = now ?? new Date()
      const { request, count } = councilRequests(fetcher)
      const cards = readWhatsOn(await (await request(WHATS_ON)).text())
      if (cards.length === 0) {
        throw new Error("sent a what's on page with no events on it")
      }
      const exhibitions = cards.filter(
        ({ category }) => category === 'exhibitions',
      )
      log(
        `${NAME} listed ${cards.length} events, ${exhibitions.length} of them exhibitions`,
      )

      // An exhibition is a run of days with no sessions, left out the way the museum's are
      // (ADR-047), and so is anything else whose card has no weekly times
      const untimed: string[] = []
      const events = cards.flatMap((card) => {
        const starts =
          card.category === 'exhibitions'
            ? []
            : sessionsIn(card.when, at, WINDOW_DAYS + 1)
        if (starts.length === 0) untimed.push(card.name)
        return starts.map((start) => toEvent(card, start))
      })
      const upcoming = events.filter(({ end }) => new Date(end) > at)
      log(`${NAME}, no set times, left out: ${distinct(untimed)}`)
      const requests = count()
      log(
        `${NAME} kept ${upcoming.length} sessions from ${requests} request${requests === 1 ? '' : 's'}`,
      )
      return upcoming
    },
  }
}
