import type { Event, EventType } from '../src/event.ts'
import { addDays, startOfPerthDay, toPerthIso } from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import {
  cleanText,
  councilRequests,
  PAUSE_MS,
  pause,
  perthDate,
  priceOf,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { showType } from './gig-venues.ts'
import { perthAt } from './venue-times.ts'

// Mojos' and Freo.Social's own gig pages each read a Moshtix RSS feed of that venue's gigs. The
// source reads the same two feeds, one after the other since they're the same site, and keeps the
// facts of each gig with a link to its Moshtix page (ADR-050).
const NAME = 'Moshtix venues'
const FEED = 'https://www.moshtix.com.au/mosh2/rss/GenerateFeed.aspx?feedCode='

interface Feed {
  source: string
  name: string
  credit: string
  url: string
  // How Moshtix writes the venue in every one of its items
  venueTitle: string
  venue: Venue
}

export const FEEDS: Feed[] = [
  {
    source: 'mojos',
    name: 'Mojos Bar',
    credit: 'Events from Mojos Bar, through Moshtix',
    url: `${FEED}638060106343874202`,
    venueTitle: 'Mojos Bar, North Fremantle',
    // The app's own place, node/5724840321, so its card says what's on there (ADR-026)
    venue: { name: 'Mojos Bar', lat: -32.03541, lon: 115.75326 },
  },
  {
    source: 'freo-social',
    name: 'Freo.Social',
    credit: 'Events from Freo.Social, through Moshtix',
    url: `${FEED}637491790985991648`,
    venueTitle: 'FREO.SOCIAL, FREMANTLE, PERTH',
    venue: { name: 'Freo.Social', lat: -32.05469, lon: 115.75109 },
  },
]

export interface MoshtixGig {
  id: string
  name: string
  url: string
  about: string
  category: string
  status: string
  soldOut: boolean
  start: Date
  end: Date
  endGuessed?: true
  venue: string
  adultsOnly?: boolean
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
// Like "Wed, 09 Dec 2026 19:00", on Perth's clock
const MOSHTIX_TIME = /(\d{1,2}) (\w{3}) (\d{4}) (\d{2}):(\d{2})/

function timeOf(text: string): Date | undefined {
  const match = MOSHTIX_TIME.exec(text)
  const month = MONTHS.indexOf(match?.[2] ?? '') + 1
  if (!match || month === 0) return undefined
  const [, day, , year, hour, minute] = match
  const date = `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`
  return perthAt(date, Number(hour) * 60 + Number(minute))
}

const field = (item: string, tag: string) =>
  cleanText(
    new RegExp(
      `<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`,
    ).exec(item)?.[1],
  )

// The gig's Moshtix page, without the feed's tracking tag
const eventPage = (url: string) => url.split('?')[0]

export function readMoshtixFeed(xml: string): MoshtixGig[] {
  if (!xml.includes('<rss')) throw new Error('sent a page that is not a feed')
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const start = timeOf(field(item, 'moshtix:eventstartdatetime'))
    const end = timeOf(field(item, 'moshtix:eventfinishdatetime'))
    const id = field(item, 'moshtix:eventid')
    const url = field(item, 'link')
    if (!start || !id || !url.startsWith('https://')) return []
    const adultsOnly = /18\s*\+/.test(field(item, 'moshtix:agelimit'))
    const endGuessed = !(end && end > start)
    return [
      {
        id,
        name: field(item, 'title'),
        url: eventPage(url),
        about: field(item, 'description'),
        category: field(item, 'category'),
        status: field(item, 'moshtix:eventstatus'),
        soldOut: field(item, 'moshtix:soldout') === 'true',
        start,
        end: endGuessed ? addDays(startOfPerthDay(start), 1) : end,
        ...(endGuessed && { endGuessed }),
        venue: field(item, 'moshtix:venuetitle'),
        ...(adultsOnly && { adultsOnly }),
      },
    ]
  })
}

function typeOf({ name, category }: MoshtixGig): EventType | undefined {
  if (category === 'Comedy') return 'comedy'
  return showType(
    name,
    undefined,
    category === 'Live Music' ? 'live music' : undefined,
  )
}

function toEvent(gig: MoshtixGig, feed: Feed): Event {
  const type = typeOf(gig)
  return {
    id: `${feed.source}:${gig.id}`,
    kind: 'event',
    name: gig.name,
    ...(type && { type }),
    start: toPerthIso(gig.start),
    end: toPerthIso(gig.end),
    ...(gig.endGuessed && { endGuessed: true }),
    allDay: false,
    ...(gig.adultsOnly && { adultsOnly: true }),
    venue: feed.venue.name,
    lat: feed.venue.lat,
    lon: feed.venue.lon,
    // The feed's blurb is a line about the night, like "$10 per table" or "Free Entry"
    ...priceOf(gig.about),
    url: gig.url,
    source: feed.source,
    credit: feed.credit,
  }
}

const listOf = (gigs: MoshtixGig[], why: (gig: MoshtixGig) => string) =>
  gigs.map((gig) => `${gig.name} (${why(gig)})`).join(', ') || 'none'

export function moshtixEvents({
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
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))
      const { request, count } = councilRequests(fetcher)
      const events: Event[] = []
      const failures: string[] = []

      for (const [index, feed] of FEEDS.entries()) {
        if (index > 0) await pause(pauseMs)
        let gigs: MoshtixGig[]
        try {
          gigs = readMoshtixFeed(await (await request(feed.url)).text())
        } catch (error) {
          const why = error instanceof Error ? error.message : String(error)
          failures.push(why)
          log(`${feed.name} failed: ${why}`)
          continue
        }
        const due = gigs.filter(
          ({ start, end }) => end > at && perthDate(start) <= lastDay,
        )
        log(
          `${feed.name} listed ${gigs.length} gigs, ${due.length} of them on by ${lastDay}`,
        )
        const notOn = due.filter((gig) => gig.soldOut || gig.status !== 'live')
        const elsewhere = due.filter(
          (gig) => !notOn.includes(gig) && gig.venue !== feed.venueTitle,
        )
        log(
          `${feed.name}, sold out or not on, left out: ${listOf(notOn, (gig) => (gig.soldOut ? 'sold out' : gig.status))}`,
        )
        log(
          `${feed.name}, at another venue, left out: ${listOf(elsewhere, (gig) => gig.venue)}`,
        )
        events.push(
          ...due
            .filter((gig) => !notOn.includes(gig) && !elsewhere.includes(gig))
            .map((gig) => toEvent(gig, feed)),
        )
      }

      if (failures.length === FEEDS.length) {
        throw new Error(`every feed failed, like ${failures[0]}`)
      }
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(
        `${NAME} kept ${events.length} sessions, and took ${count()} requests in ${seconds} s`,
      )
      return events
    },
  }
}
