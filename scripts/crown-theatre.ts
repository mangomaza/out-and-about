import type { Event, EventType, Price } from '../src/event.ts'
import {
  addDays,
  DAY_MS,
  startOfPerthDay,
  toPerthIso,
} from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import {
  cleanText,
  councilRequests,
  MOST_EVENT_PAGES,
  PAUSE_MS,
  pause,
  perthDate,
  priceOf,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { showType } from './gig-venues.ts'
import { clockTimes, daysIn, perthAt } from './venue-times.ts'

// Crown Theatre's page draws its shows from a card grid's React props, each with the days of its
// run. A show on in the window has its own page, with the run as JSON-LD, the running times in a
// table and the ticket prices in words. The source keeps each session's facts, with a link to the
// show's page (ADR-050).
const NAME = 'Crown Theatre'
const SOURCE = 'crown-theatre'
const CREDIT = 'Shows from Crown Theatre Perth'
const SITE = 'https://www.crownperth.com.au'
export const LIST = `${SITE}/entertainment/crown-theatre`
const VENUE: Venue = {
  name: 'Crown Theatre Perth',
  lat: -31.95974,
  lon: 115.8951,
}
const MINUTE_MS = 60 * 1000

export interface CrownShow {
  name: string
  url: string
  from: string
  to: string
  said?: EventType
  hinted?: EventType
}

interface Card {
  heading?: string | null
  aliasPath?: string | null
  schedule?: { dateFrom?: string | null; dateTo?: string | null }[] | null
  categories?: string[] | null
}

// The end of each category's path, like .../LiveTheatre/Musical_1, as the filters on the page label
// them. Musical, Concert, Tribute and Dance say what a show is. Comedy only hints, since Crown files
// the Everly Brothers and Roy Orbison tribute under it too, and Other says nothing (ADR-050).
const SAID: [RegExp, EventType][] = [
  [/\/Musical_\d+$/, 'theatre'],
  [/\/Dance_\d+$/, 'dance'],
  [/\/(?:Concert|Tribute)$/, 'live music'],
]
const HINTED: [RegExp, EventType][] = [[/\/Comedy_\d+$/, 'comedy']]

const filedAs = (types: [RegExp, EventType][], categories: string[]) =>
  types.find(([path]) =>
    categories.some((category) => path.test(category)),
  )?.[1]

const GRID = 'React.createElement(UI.CardGridWidget, '

export function readCrownShows(html: string): CrownShow[] {
  const from = html.indexOf(GRID)
  const to = html.indexOf('), document.getElementById(', from)
  if (from < 0 || to < 0) throw new Error('sent a page with no shows on it')
  const props = JSON.parse(html.slice(from + GRID.length, to)) as {
    content?: { contentItems?: Card[] | null } | null
  }
  return (props.content?.contentItems ?? []).flatMap((card) => {
    const days = (card.schedule ?? []).flatMap(({ dateFrom, dateTo }) =>
      [dateFrom, dateTo].filter((day): day is string => Boolean(day)),
    )
    const name = cleanText(card.heading)
    if (!name || !card.aliasPath?.startsWith('/') || days.length === 0)
      return []
    days.sort()
    const said = filedAs(SAID, card.categories ?? [])
    const hinted = filedAs(HINTED, card.categories ?? [])
    return [
      {
        name,
        url: `${SITE}${card.aliasPath}`,
        from: days[0],
        to: days.at(-1) ?? days[0],
        ...(said && { said }),
        ...(hinted && { hinted }),
      },
    ]
  })
}

export interface Session {
  day: string
  minutes: number
}

export interface CrownShowPage {
  from?: string
  to?: string
  sessions: Session[]
  runsFor?: number
  price: { price: Price; priceFrom?: number }
  // What the show's blurb says it is, like "The music they created" for a tribute
  about?: EventType
}

const textOf = (html: string) => cleanText(html.replace(/<[^>]+>/g, ' '))

function everyDay(from: string, to: string): string[] {
  const days: string[] = []
  for (let day = Date.parse(from); day <= Date.parse(to); day += DAY_MS)
    days.push(new Date(day).toISOString().slice(0, 10))
  return days
}

// The rows of one show that aren't a start of their own, like the Everly Brothers' "Doors open:",
// "Interval:", "Act 2:" and "Show concludes (approx.)" around its "Act 1:"
const NOT_A_START =
  /\b(?:doors?|interval|act (?:2|ii|two)|second act|conclud\w*|finish\w*|ends?)\b/i

// Rows like "18, 19, 22 & 23 December | 11.00am, 2.30pm, & 7.00pm", or "First show | 1.00pm" for
// every day of the run
function sessionsIn(
  html: string,
  run: { from?: string; to?: string },
  today: string,
) {
  const table = /<table[\s\S]*?Running times[\s\S]*?<\/table>/i.exec(html)?.[0]
  return [...(table ?? '').matchAll(/<tr[\s\S]*?<\/tr>/g)].flatMap(([row]) => {
    const [days = '', times = ''] = [...row.matchAll(/<td[\s\S]*?<\/td>/g)].map(
      ([cell]) => textOf(cell),
    )
    if (NOT_A_START.test(days)) return []
    const named = daysIn(days, today)
    const onDays =
      named.length > 0 || !run.from
        ? named
        : everyDay(run.from, run.to ?? run.from)
    return onDays.flatMap((day) =>
      clockTimes(times).map((minutes) => ({ day, minutes })),
    )
  })
}

// Like "Show runs for 1 hour and 35 minutes" or "Show runs for 2 hours"
function runsFor(text: string): number | undefined {
  const match =
    /runs for (?:(\d+) hours?)?(?:,?\s*and\s*)?(?:(\d+) minutes?)?/i.exec(text)
  const minutes = Number(match?.[1] ?? 0) * 60 + Number(match?.[2] ?? 0)
  return minutes > 0 ? minutes : undefined
}

function blurbOf(html: string): string {
  const quoted = /"description"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(html)?.[1]
  return quoted ? (JSON.parse(quoted) as string) : ''
}

const ldDate = (html: string, key: string) =>
  new RegExp(`"${key}"\\s*:\\s*"(\\d{4}-\\d{2}-\\d{2})`).exec(html)?.[1]

export function readCrownShow(html: string, today: string): CrownShowPage {
  const run = { from: ldDate(html, 'startDate'), to: ldDate(html, 'endDate') }
  const pricing = /Ticket Pricing<\/h2>\s*(<div[\s\S]*?<\/div>)/.exec(html)?.[1]
  const length = runsFor(textOf(html))
  const about = showType(blurbOf(html))
  return {
    ...run,
    sessions: sessionsIn(html, run, today),
    ...(length && { runsFor: length }),
    price: priceOf(textOf(pricing ?? '')),
    ...(about && { about }),
  }
}

function toEvent(show: CrownShow, page: CrownShowPage, start: Date): Event {
  const end = page.runsFor
    ? new Date(start.getTime() + page.runsFor * MINUTE_MS)
    : addDays(startOfPerthDay(start), 1)
  const at = toPerthIso(start)
  const type = showType(show.name, show.said, page.about ?? show.hinted)
  return {
    id: `${SOURCE}:${show.url.split('/').at(-1)}:${at.slice(0, 16)}`,
    kind: 'event',
    name: show.name,
    ...(type && { type }),
    start: at,
    end: toPerthIso(end),
    ...(!page.runsFor && { endGuessed: true as const }),
    allDay: false,
    venue: VENUE.name,
    lat: VENUE.lat,
    lon: VENUE.lon,
    ...page.price,
    url: show.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function crownTheatre({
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
      const today = perthDate(at)
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))
      const { request, count } = councilRequests(fetcher)
      const shows = readCrownShows(await (await request(LIST)).text())
      const due = shows.filter(({ from, to }) => from <= lastDay && to >= today)
      log(
        `${NAME} listed ${shows.length} shows, ${due.length} of them on by ${lastDay}`,
      )

      const events: Event[] = []
      const failures: string[] = []
      const untimed: string[] = []
      for (const show of due.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        let page: CrownShowPage
        try {
          page = readCrownShow(await (await request(show.url)).text(), today)
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
          continue
        }
        const sessions = page.sessions
          .map(({ day, minutes }) => perthAt(day, minutes))
          .filter((start) => start > at && perthDate(start) <= lastDay)
        if (page.sessions.length === 0) untimed.push(show.name)
        events.push(...sessions.map((start) => toEvent(show, page, start)))
      }

      log(`${NAME}, no set times, left out: ${untimed.join(', ') || 'none'}`)
      const tried = Math.min(due.length, MOST_EVENT_PAGES)
      log(
        `${NAME} show pages: ${tried - failures.length} fetched, ${failures.length} failed, ${events.length} sessions`,
      )
      if (tried > 0 && failures.length === tried) {
        throw new Error(`every show page failed, like ${failures[0]}`)
      }
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      return events
    },
  }
}
