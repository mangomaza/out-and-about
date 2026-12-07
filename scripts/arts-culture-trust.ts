import type { Event, EventType } from '../src/event.ts'
import {
  addDays,
  perthMidnight,
  perthTime,
  toPerthIso,
} from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import {
  PAUSE_MS,
  MOST_EVENT_PAGES,
  cleanText,
  councilRequests,
  pause,
  perthDate,
} from './councils.ts'
import { eventType } from './event-types.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { decodeEntities } from './fremantle.ts'

// The Arts and Culture Trust runs His Majesty's Theatre, the State Theatre Centre and the Subiaco
// Arts Centre. Its all-events page lists every show with its dates, each show's page has the days
// it's on, its prices and its running time, and the times are on its box office's page for the
// show, which the owner said yes to reading, one GET a show (ADR-049).
const SITE = 'https://www.artsculturetrust.wa.gov.au'
export const ALL_EVENTS = `${SITE}/all-events`
const BOX_OFFICE = 'https://tickets.artsculturetrust.wa.gov.au/overview/'
const SOURCE = 'arts-culture-trust'
const NAME = 'Arts and Culture Trust'
const CREDIT = 'Events from the Arts and Culture Trust'

// Its three Perth venues by the folder they're under, each with its OpenStreetMap element. Albany's
// Entertainment Centre is the Trust's too, but it's outside the app's area.
const VENUES = new Map<string, Venue>([
  [
    'his-majestys-theatre',
    // way/147743499
    { name: "His Majesty's Theatre", lat: -31.95305, lon: 115.85438 },
  ],
  [
    'state-theatre-centre-of-wa',
    // way/194941644
    { name: 'State Theatre Centre of WA', lat: -31.94988, lon: 115.85942 },
  ],
  [
    'subiaco-arts-centre',
    // way/761389037
    { name: 'Subiaco Arts Centre', lat: -31.95182, lon: 115.8205 },
  ],
])

// What its genres are in the app's types. Dining, Family and the rest say who it's for rather
// than what it is.
const GENRES: Record<string, EventType> = {
  Ballet: 'dance',
  Dance: 'dance',
  Cabaret: 'theatre',
  Circus: 'theatre',
  Musicals: 'theatre',
  Opera: 'theatre',
  Theatre: 'theatre',
  Music: 'live music',
  Comedy: 'comedy',
  Film: 'film',
  Exhibitions: 'exhibition',
  'Talks and workshops': 'talk',
}

export interface ListedShow {
  name: string
  url: string
  location: string
  // The list's first and last day, when it gives days rather than a season's year or month
  firstDay?: string
  lastDay?: string
}

export interface ShowPage {
  days: string[]
  venue?: string
  genres: string[]
  boxOffice?: string
  // Whether it lists any price, and the cheapest single ticket's
  paid: boolean
  priceFrom?: number
  // How long it runs, when the page says
  minutes?: number
  // The start, in minutes after midnight, of each day the page's text gives a time for
  times: Record<string, number>
}

export interface BoxOfficeSession {
  start: Date
  soldOut: boolean
}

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
const monthOf = (name: string) =>
  MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1
const twoDigits = (value: number) => String(value).padStart(2, '0')
const dayKey = (year: number, month: number, day: number) =>
  `${year}-${twoDigits(month)}-${twoDigits(day)}`

const text = (html: string) =>
  cleanText(decodeEntities(html.replace(/<[^>]*>/g, ' ')))

const minutesOf = (hour: string, minute: string | undefined, half: string) =>
  ((Number(hour) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0)) * 60 +
  Number(minute ?? 0)

const ORDINAL = '(?:st|nd|rd|th)?'
const MONTH = '([A-Z][a-z]{2,8})'
// "20 November - 13 December 2026", "7 - 10 December" and "17th December 2026"
const LIST_RANGE = new RegExp(
  `(\\d{1,2})${ORDINAL}(?:\\s+${MONTH})?(?:\\s+(\\d{4}))?\\s*[-–]\\s*(\\d{1,2})${ORDINAL}\\s+${MONTH}(?:\\s+(\\d{4}))?`,
)
const LIST_DAY = new RegExp(`(\\d{1,2})${ORDINAL}\\s+${MONTH}(?:\\s+(\\d{4}))?`)

// A list's dates leave out the year when it's this one
function listDays(
  dates: string,
  now: Date,
): { firstDay: string; lastDay: string } | undefined {
  const thisYear = perthTime(now).year
  const range = LIST_RANGE.exec(dates)
  if (range) {
    const [, fromDay, fromMonthName, fromYear, toDay, toMonthName, toYear] =
      range
    const toMonth = monthOf(toMonthName)
    const fromMonth = fromMonthName ? monthOf(fromMonthName) : toMonth
    if (!fromMonth || !toMonth) return undefined
    const lastYear = Number(toYear ?? thisYear)
    const firstYear = Number(
      fromYear ?? (fromMonth > toMonth ? lastYear - 1 : lastYear),
    )
    return {
      firstDay: dayKey(firstYear, fromMonth, Number(fromDay)),
      lastDay: dayKey(lastYear, toMonth, Number(toDay)),
    }
  }
  const single = LIST_DAY.exec(dates)
  if (!single || !monthOf(single[2])) return undefined
  const day = dayKey(
    Number(single[3] ?? thisYear),
    monthOf(single[2]),
    Number(single[1]),
  )
  return { firstDay: day, lastDay: day }
}

const SLIDE =
  /<div class="slide">\s*<a href="([^"]+)" class="slide__link">([\s\S]*?)<\/a>/g
const SLIDE_TITLE = /<div class="slide__title">([\s\S]*?)<\/div>/
const SLIDE_DATE = /<div class="date">([\s\S]*?)<\/div>/
const SLIDE_LOCATION = /<div class="location">([\s\S]*?)<\/div>/

// The list is grouped by genre, so a show is in it once for each of its genres
export function readList(html: string, now: Date): ListedShow[] {
  const shows = new Map<string, ListedShow>()
  for (const [, href, slide] of html.matchAll(SLIDE)) {
    const url = new URL(decodeEntities(href), SITE).href
    const name = SLIDE_TITLE.exec(slide)?.[1]
    if (!name || shows.has(url)) continue
    const days = listDays(text(SLIDE_DATE.exec(slide)?.[1] ?? ''), now)
    shows.set(url, {
      name: text(name),
      url,
      location: text(SLIDE_LOCATION.exec(slide)?.[1] ?? ''),
      ...days,
    })
  }
  return [...shows.values()]
}

const DATELIST = /data-datelist="([^"]*)"/
const VENUE_LINE = /<div class="text-uppercase">([^<]*)<\/div>/
const GENRE_LINE = /<div class="slide__type">([\s\S]*?)<\/div>/
const SPAN = /<span>([^<]*)<\/span>/g
const BUY = /<a href="([^"]+)" class="buy-tickets"/
const FEES = 'Pricing and Transaction Fee Information'
const LIST_OR_RULE = /<hr\b[^>]*>|<ul\b[^>]*>[\s\S]*?<\/ul>/gi
const LISTED_PRICE =
  /<li>\s*(?:<span>\s*)?\$\s?(\d+(?:\.\d{1,2})?)([\s\S]*?)<\/li>/g
const NOT_ONE_TICKET = /subscri|package|\bpacks?\b|season|multi-show/i
const RUNNING_TIME =
  /Running time[^<]*<\/strong>\s*(?:(\d+(?:\.\d+)?)\s*hours?)?\s*(?:(?:and\s*)?(\d+)\s*min)?/i
const CLOCK = '(\\d{1,2})(?::(\\d{2}))?\\s*([ap]m)'
const WEEKDAY = '(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day'
// "12pm Monday, 7 December" and "Saturday, 12 December at 2:00pm"
const TIME_THEN_DAY = new RegExp(
  `${CLOCK}\\s+${WEEKDAY}\\s*,?\\s*(\\d{1,2})${ORDINAL}\\s+${MONTH}`,
  'gi',
)
const DAY_THEN_TIME = new RegExp(
  `${WEEKDAY}\\s*,?\\s*(\\d{1,2})${ORDINAL}\\s+${MONTH}\\s+at\\s+${CLOCK}`,
  'gi',
)

// The days a show page's text gives a time for, matched to its days for the year
function timesInText(pageText: string, days: string[]): Record<string, number> {
  const times: Record<string, number> = {}
  const add = (day: string, month: string, minutes: number) => {
    const ending = `-${twoDigits(monthOf(month))}-${twoDigits(Number(day))}`
    const match = days.find((value) => value.endsWith(ending))
    if (match && !(match in times)) times[match] = minutes
  }
  for (const [, hour, minute, half, day, month] of pageText.matchAll(
    TIME_THEN_DAY,
  ))
    add(day, month, minutesOf(hour, minute, half))
  for (const [, day, month, hour, minute, half] of pageText.matchAll(
    DAY_THEN_TIME,
  ))
    add(day, month, minutesOf(hour, minute, half))
  return times
}

// Every price in the pricing tab's lists, and the ones for a single ticket. A list under a heading
// or line about a subscription, a pack or a season, since the last list or rule, is those, like
// Mistletoe Murders' $155.50 a show for the subscription under its $161.50 ticket, and so is a
// price whose own line says so.
function pricesIn(pricing: string): { all: number[]; tickets: number[] } {
  const all: number[] = []
  const tickets: number[] = []
  let lastEnd = 0
  for (const match of pricing.matchAll(LIST_OR_RULE)) {
    const heading = text(pricing.slice(lastEnd, match.index))
    lastEnd = match.index + match[0].length
    for (const [, amount, line] of match[0].matchAll(LISTED_PRICE)) {
      if (Number(amount) <= 0) continue
      all.push(Number(amount))
      if (!NOT_ONE_TICKET.test(heading) && !NOT_ONE_TICKET.test(text(line))) {
        tickets.push(Number(amount))
      }
    }
  }
  return { all, tickets }
}

export function readShow(html: string): ShowPage {
  const datelist = DATELIST.exec(html)?.[1]
  const days = datelist
    ? (JSON.parse(decodeEntities(datelist)) as { start?: string }[]).flatMap(
        ({ start }) => (start ? [start.slice(0, 10)] : []),
      )
    : []
  const venue = VENUE_LINE.exec(html)?.[1]
  const genres = [...(GENRE_LINE.exec(html)?.[1] ?? '').matchAll(SPAN)].map(
    ([, genre]) => text(genre),
  )
  const boxOffice = BUY.exec(html)?.[1]
  // The box office's own fees come after the ticket prices, so they're cut off
  const pricing = html.includes(FEES) ? html.slice(0, html.indexOf(FEES)) : html
  const prices = pricesIn(pricing)
  const running = RUNNING_TIME.exec(html)
  const minutes = running
    ? Math.round(Number(running[1] ?? 0) * 60) + Number(running[2] ?? 0)
    : 0
  return {
    days,
    ...(venue && text(venue) && { venue: text(venue) }),
    genres,
    ...(boxOffice?.startsWith(BOX_OFFICE) && { boxOffice }),
    paid: prices.all.length > 0,
    ...(prices.tickets.length > 0 && {
      priceFrom: Math.min(...prices.tickets),
    }),
    ...(minutes > 0 && { minutes }),
    times: timesInText(text(html), days),
  }
}

const PERFORMANCE =
  /<li class="tn-prod-list-item__perf-list-item"[\s\S]*?<\/li>/g
const PERF_DATE =
  /tn-prod-list-item__perf-date">\s*\w+\s+(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/
const PERF_TIME = new RegExp(`tn-prod-list-item__perf-time">\\s*${CLOCK}`, 'i')
const SOLD_OUT = /tn-prod-list-item__perf-status">\s*Sold out/i

export function readBoxOffice(html: string): BoxOfficeSession[] {
  return [...html.matchAll(PERFORMANCE)].flatMap(([performance]) => {
    const date = PERF_DATE.exec(performance)
    const time = PERF_TIME.exec(performance)
    if (!date || !time || !monthOf(date[2])) return []
    const midnight = perthMidnight(
      Number(date[3]),
      monthOf(date[2]),
      Number(date[1]),
    )
    return [
      {
        start: new Date(
          midnight.getTime() + minutesOf(time[1], time[2], time[3]) * 60_000,
        ),
        soldOut: SOLD_OUT.test(performance),
      },
    ]
  })
}

const venueOf = (url: string) =>
  /^\/venues\/([^/]+)\//.exec(new URL(url).pathname)?.[1] ?? ''
const slugOf = (url: string) =>
  new URL(url).pathname.split('/').filter(Boolean).at(-1)

// With no running time it's on until midnight, like a Visit Perth session with no end
function toEvent(
  show: ListedShow,
  page: ShowPage,
  venue: Venue,
  start: Date,
): Event {
  const end = page.minutes
    ? new Date(start.getTime() + page.minutes * 60_000)
    : addDays(perthMidnight(...perthDay(start)), 1)
  const type = eventType(
    show.name,
    page.genres.map((genre) => GENRES[genre]).find(Boolean),
    page.genres.includes('Family') ? 'kids' : undefined,
  )
  const free = page.genres.includes('Free events')
  return {
    id: `${SOURCE}:${slugOf(show.url)}:${toPerthIso(start).slice(0, 16)}`,
    kind: 'event',
    name: show.name,
    ...(type && { type }),
    start: toPerthIso(start),
    end: toPerthIso(end),
    ...(!page.minutes && { endGuessed: true as const }),
    allDay: false,
    venue: page.venue ?? venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...(free
      ? { price: 'free' as const }
      : page.priceFrom
        ? { price: 'paid' as const, priceFrom: page.priceFrom }
        : { price: page.paid ? ('paid' as const) : ('unknown' as const) }),
    url: show.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

function perthDay(at: Date): [number, number, number] {
  const { year, month, day } = perthTime(at)
  return [year, month, day]
}

const atMinutes = (day: string, minutes: number) => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(perthMidnight(year, month, date).getTime() + minutes * 60_000)
}

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'
const failureOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

export function artsCultureTrust({
  pauseMs = PAUSE_MS,
  log = console.log,
  now,
}: {
  pauseMs?: number
  log?: (line: string) => void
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
      const shows = readList(await (await request(ALL_EVENTS)).text(), at)
      if (shows.length === 0) {
        throw new Error('sent an events list with no shows on it')
      }

      // The State Library's, PICA's and the museum's listings link to the Perth Cultural Centre's
      // site, and they're those places' own events, so the Trust doesn't double them up
      const otherListings: string[] = []
      const outsidePerth: string[] = []
      const undated: string[] = []
      const due: { show: ListedShow; venue: Venue }[] = []
      for (const show of shows) {
        const venue = VENUES.get(venueOf(show.url))
        if (!show.url.startsWith(SITE)) otherListings.push(show.name)
        else if (!venue)
          outsidePerth.push(`${show.name} (${show.location || 'none'})`)
        else if (!show.firstDay || !show.lastDay) undated.push(show.name)
        else if (show.firstDay <= lastDay && show.lastDay >= today)
          due.push({ show, venue })
      }
      log(
        `${NAME} listed ${shows.length} shows, ${due.length} of its own on by ${lastDay}`,
      )

      const events: Event[] = []
      const soldOut = new Map<string, number>()
      const untimed: string[] = []
      const showFailures: string[] = []
      const boxOfficeFailures: string[] = []
      let showPages = 0
      let boxOfficePages = 0
      const isDue = (day: string) => day >= today && day <= lastDay
      for (const { show, venue } of due.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        let page: ShowPage
        try {
          page = readShow(await (await request(show.url)).text())
          showPages += 1
        } catch (error) {
          showFailures.push(failureOf(error))
          continue
        }

        let sessions: BoxOfficeSession[] | undefined
        if (page.boxOffice) {
          await pause(pauseMs)
          try {
            sessions = readBoxOffice(
              await (await request(page.boxOffice)).text(),
            )
            boxOfficePages += 1
          } catch (error) {
            boxOfficeFailures.push(failureOf(error))
          }
        }
        // Without the box office, the show page's own text can still say when, like the carols'
        sessions ??= Object.entries(page.times).map(([day, minutes]) => ({
          start: atMinutes(day, minutes),
          soldOut: false,
        }))

        const timedDays = new Set(sessions.map(({ start }) => perthDate(start)))
        for (const day of page.days.filter(isDue)) {
          if (!timedDays.has(day)) untimed.push(`${show.name} (${day})`)
        }
        for (const session of sessions) {
          if (!isDue(perthDate(session.start))) continue
          if (session.soldOut) {
            soldOut.set(show.name, (soldOut.get(show.name) ?? 0) + 1)
            continue
          }
          const event = toEvent(show, page, venue, session.start)
          if (new Date(event.end) > at) events.push(event)
        }
      }

      log(
        `${NAME}, other organisations' listings, left out: ${distinct(otherListings)}`,
      )
      log(`${NAME}, outside Perth, left out: ${distinct(outsidePerth)}`)
      log(`${NAME}, no dates on its list, left out: ${distinct(undated)}`)
      log(
        `${NAME}, sold out, left out: ${distinct([...soldOut].map(([name, sessions]) => `${name} (${sessions})`))}`,
      )
      log(
        `${NAME}, ${untimed.length} sessions with no set times, left out: ${distinct(untimed)}`,
      )
      log(
        `${NAME} show pages: ${showPages} fetched, ${showFailures.length} failed; box office pages: ${boxOfficePages} fetched, ${boxOfficeFailures.length} failed; ${events.length} sessions`,
      )
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      if (showFailures.length > 0 && showPages === 0) {
        throw new Error(`every show page failed, like ${showFailures[0]}`)
      }
      return events
    },
  }
}
