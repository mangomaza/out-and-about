import type { Event } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import {
  cleanText,
  councilRequests,
  isAnOuting,
  perthDate,
  typeOf,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'

// The State Library's events page is Drupal HTML, and each card has its next session's start and
// end as <time datetime> values with Perth's offset, or two days for a run with no times. Its
// robots.txt asks bots to wait 30 seconds between pages, so it's this one page and no event pages
// (ADR-049).
const SITE = 'https://slwa.wa.gov.au'
export const EVENTS = `${SITE}/whats-on/events`
const SOURCE = 'state-library'
const NAME = 'State Library'
// Its terms allow non-commercial use "provided you attribute the source"
const CREDIT = 'Events from the State Library of Western Australia'

// way/42506693. The cards don't say which room, and everything's in the one building or its
// forecourt.
const LIBRARY: Venue = {
  name: 'State Library of Western Australia',
  lat: -31.94897,
  lon: 115.86054,
}

export interface LibraryCard {
  id: string
  name: string
  url: string
  // A time like 2026-12-11T10:30:00+08:00, or a day like 2026-08-15 for a run of days
  start: string
  end?: string
}

const CARD =
  /<div data-history-node-id="(\d+)"[^>]*node--type-slq-event[^>]*>([\s\S]*?)(?=<div data-history-node-id=|$)/g
const TITLE = /<h3>\s*<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/
const DATETIME = /<time datetime="([^"]+)"/g
const ONLINE = /\bonline\b/i

export function readEvents(html: string): LibraryCard[] {
  return [...html.matchAll(CARD)].flatMap(([, id, card]) => {
    const title = TITLE.exec(card)
    const [start, end] = [...card.matchAll(DATETIME)].map(([, value]) => value)
    if (!title || !start) return []
    return [
      {
        id,
        name: cleanText(title[2].replace(/<[^>]*>/g, '')),
        url: new URL(title[1], SITE).href,
        start,
        ...(end && { end }),
      },
    ]
  })
}

const hasTime = (value: string) => value.includes('T')

function toEvent(card: LibraryCard, end: string): Event {
  const start = new Date(card.start)
  const type = typeOf(card.name, [])
  return {
    id: `${SOURCE}:${card.id}:${toPerthIso(start).slice(0, 16)}`,
    kind: 'event',
    name: card.name,
    ...(type && { type }),
    start: toPerthIso(start),
    end: toPerthIso(new Date(end)),
    allDay: false,
    venue: LIBRARY.name,
    lat: LIBRARY.lat,
    lon: LIBRARY.lon,
    price: 'unknown',
    url: card.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

export function stateLibrary({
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
      const cards = readEvents(await (await request(EVENTS)).text())
      if (cards.length === 0) {
        throw new Error('sent an events page with no events on it')
      }
      const today = perthDate(at)
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))
      const due = cards.filter(
        ({ start, end }) =>
          start.slice(0, 10) <= lastDay && (end ?? start).slice(0, 10) >= today,
      )
      log(
        `${NAME} listed ${cards.length} events, ${due.length} of them on by ${lastDay}`,
      )

      // Its story and rhyme times are the library's sessions, the same as a council library's
      const notOutings: string[] = []
      const untimed: string[] = []
      const events = due.flatMap((card) => {
        if (ONLINE.test(card.name) || !isAnOuting(card.name, [])) {
          notOutings.push(card.name)
        } else if (!hasTime(card.start) || !card.end || !hasTime(card.end)) {
          untimed.push(card.name)
        } else return [toEvent(card, card.end)]
        return []
      })
      const upcoming = events.filter(({ end }) => new Date(end) > at)
      log(`${NAME}, not outings or online, left out: ${distinct(notOutings)}`)
      log(`${NAME}, no set times, left out: ${distinct(untimed)}`)
      const requests = count()
      log(
        `${NAME} kept ${upcoming.length} sessions from ${requests} request${requests === 1 ? '' : 's'}`,
      )
      return upcoming
    },
  }
}
