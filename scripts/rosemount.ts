import type { Event, EventType, Price } from '../src/event.ts'
import { addDays, startOfPerthDay, toPerthIso } from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import { cleanText, councilRequests, perthDate } from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { showType } from './gig-venues.ts'

// The Rosemount Hotel's gig page fills itself from Oztix's Algolia search in the browser, with a
// public search key that only reads the Rosemount's own index. The source makes the same one
// request the page does and keeps the facts of each gig, with a link to its Oztix page (ADR-050).
const NAME = 'The Rosemount'
const SOURCE = 'rosemount'
const CREDIT = 'Gigs from the Rosemount Hotel, through Oztix'
export const SEARCH_URL =
  'https://icgfyqwgtd-dsn.algolia.net/1/indexes/*/queries'
// From the page's own instantsearch setup, which asks for 200 a page with no query
const APP_ID = 'ICGFYQWGTD'
const SEARCH_KEY = '1c27da73a7d124b7d6d6315670c87e58'
const INDEX = 'prod_rosemounthotel_eventguide'

// The app's own place for the hotel, way/361648624, so its card can say what's on there. The
// Four5Nine Bar is its front bar, and the brackets keep the hotel's name for the match (ADR-026).
const HOTEL: Venue = { name: 'Rosemount Hotel', lat: -31.9309, lon: 115.85889 }
const VENUES = new Map<string, Venue>([
  ['Rosemount Hotel', HOTEL],
  ['Four5Nine Bar', { ...HOTEL, name: 'Rosemount Hotel (Four5Nine Bar)' }],
])

// What the reader uses of a hit, every part of which might be missing. DateStart is UTC with no
// zone on it, which the page turns into the venue's time with moment-timezone.
export interface OztixHit {
  EventId?: number | null
  EventName?: string | null
  DateStart?: string | null
  DateEnd?: string | null
  EventUrl?: string | null
  Categories?: string[] | null
  PriceFrom?: number | null
  IsCancelled?: boolean | null
  IsPostponed?: boolean | null
  Venue?: { Name?: string | null } | null
}

interface Answer {
  results?: { hits?: OztixHit[] | null; nbHits?: number | null }[] | null
}

export function readOztixHits(answer: unknown): {
  hits: OztixHit[]
  total: number
} {
  const result = (answer as Answer | null)?.results?.[0]
  if (!Array.isArray(result?.hits)) {
    throw new Error('sent a search with no results in it')
  }
  return { hits: result.hits, total: result.nbHits ?? result.hits.length }
}

interface Run {
  start: Date
  end: Date
  endGuessed?: true
}

// When a gig starts, and when it ends if Oztix says, or midnight, the same as a Visit Perth session
// with no end
function runOf(hit: OztixHit): Run | undefined {
  const start = new Date(`${hit.DateStart ?? ''}Z`)
  if (Number.isNaN(start.getTime())) return undefined
  const midnight = addDays(startOfPerthDay(start), 1)
  const end = hit.DateEnd ? new Date(`${hit.DateEnd}Z`) : undefined
  return end && end > start
    ? { start, end }
    : { start, end: midnight, endGuessed: true }
}

// Oztix files a gig under its genres, plus Free Event when there's no ticket to buy, and a few that
// say it isn't a gig. Otherwise the name decides, and it's a gig when the name doesn't say (ADR-050).
function typeOf(name: string, categories: string[]): EventType | undefined {
  if (categories.includes('Comedy')) return showType(name, 'comedy')
  if (categories.includes('Exhibition / Expo'))
    return showType(name, 'exhibition')
  return showType(name, undefined, 'live music')
}

// Free when Oztix says so or the cheapest ticket is $0. A gig with no price at all is often sold
// out, so it's not sure.
function priceOf(hit: OztixHit): { price: Price; priceFrom?: number } {
  const from = hit.PriceFrom
  if (hit.Categories?.includes('Free Event') || from === 0)
    return { price: 'free' }
  return typeof from === 'number' && from > 0
    ? { price: 'paid', priceFrom: from }
    : { price: 'unknown' }
}

// The gig's page on the Rosemount's Oztix outlet, without the page's tracking tags
const outletPage = (url: string) => url.split('?')[0]

function toEvent(
  hit: OztixHit,
  { start, end, endGuessed }: Run,
  venue: Venue,
): Event {
  const name = cleanText(hit.EventName)
  const type = typeOf(name, hit.Categories ?? [])
  return {
    id: `${SOURCE}:${hit.EventId}`,
    kind: 'event',
    name,
    ...(type && { type }),
    start: toPerthIso(start),
    end: toPerthIso(end),
    ...(endGuessed && { endGuessed }),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(hit),
    url: outletPage(hit.EventUrl ?? ''),
    source: SOURCE,
    credit: CREDIT,
  }
}

const names = (hits: OztixHit[]) =>
  hits.map((hit) => cleanText(hit.EventName)).join(', ') || 'none'

export function rosemountEvents({
  log = console.log,
  now,
}: {
  log?: (line: string) => void
  now?: Date
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const at = now ?? new Date()
      const { request, count } = councilRequests(fetcher)
      const response = await request(SEARCH_URL, {
        body: {
          requests: [{ indexName: INDEX, params: 'query=&hitsPerPage=200' }],
        },
        headers: {
          'X-Algolia-Application-Id': APP_ID,
          'X-Algolia-API-Key': SEARCH_KEY,
        },
      })
      const { hits, total } = readOztixHits(await response.json())
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))
      const due = hits.filter((hit) => {
        const run = runOf(hit)
        return (
          hit.EventId &&
          hit.EventName &&
          hit.EventUrl &&
          run &&
          run.end > at &&
          perthDate(run.start) <= lastDay
        )
      })
      log(
        `${NAME} listed ${hits.length} of its ${total} gigs, ${due.length} of them on by ${lastDay}`,
      )

      const calledOff = due.filter((hit) => hit.IsCancelled || hit.IsPostponed)
      const elsewhere = due.filter(
        (hit) => !calledOff.includes(hit) && !VENUES.has(hit.Venue?.Name ?? ''),
      )
      log(`${NAME}, called off or postponed, left out: ${names(calledOff)}`)
      log(
        `${NAME}, at another venue, left out: ${elsewhere.map((hit) => `${cleanText(hit.EventName)} (${hit.Venue?.Name ?? 'none'})`).join(', ') || 'none'}`,
      )
      const events = due.flatMap((hit) => {
        const venue = VENUES.get(hit.Venue?.Name ?? '')
        const run = runOf(hit)
        return venue && run && !calledOff.includes(hit)
          ? [toEvent(hit, run, venue)]
          : []
      })
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      const requests = count()
      log(
        `${NAME} kept ${events.length} sessions, and took ${requests} ${requests === 1 ? 'request' : 'requests'} in ${seconds} s`,
      )
      return events
    },
  }
}
