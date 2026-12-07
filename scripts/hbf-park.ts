import type { Event, Price } from '../src/event.ts'
import { addDays, startOfPerthDay, toPerthIso } from '../src/perth-time.ts'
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
import { eventType } from './event-types.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { clockTimes, daysIn, perthAt } from './venue-times.ts'

// HBF Park's upcoming events list has each event's day and start in words, and each event's page
// has a tickets tab and a running times tab. The source keeps the facts of each one in the window,
// as sport unless its name says otherwise, with a link to its page (ADR-050).
const NAME = 'HBF Park'
const SOURCE = 'hbf-park'
const CREDIT = 'Events from HBF Park'
const SITE = 'https://www.hbfpark.com.au'
export const LIST = `${SITE}/events/upcoming-events`
const VENUE: Venue = { name: 'HBF Park', lat: -31.94573, lon: 115.86992 }

export interface HbfListed {
  name: string
  url: string
  when: string
}

const textOf = (html: string) => cleanText(html.replace(/<[^>]+>/g, ' '))

// The list is on the page twice, once for wide screens and once for phones
export function readHbfEvents(html: string): HbfListed[] {
  if (!html.includes('event-list__item'))
    throw new Error('sent a page with no events list on it')
  const listed = new Map<string, HbfListed>()
  for (const [, href, item] of html.matchAll(
    /<a href="([^"]+)" class="event-list__item">([\s\S]*?)<\/a>/g,
  )) {
    const url = new URL(href, SITE)
    if (url.origin !== SITE || listed.has(url.href)) continue
    const name = textOf(
      /event-list__title">([\s\S]*?)<\/span>/.exec(item)?.[1] ?? '',
    )
    const when = textOf(
      /event-list__schedule">([\s\S]*?)<\/span>/.exec(item)?.[1] ?? '',
    )
    if (name) listed.set(url.href, { name, url: url.href, when })
  }
  return [...listed.values()]
}

export interface HbfEvent {
  price: { price: Price; priceFrom?: number }
  finish?: number
}

// The first tab is the tickets, and the running times tab has a row like "Event Finish | 1:00pm"
// or "Event Concludes | 8:30pm (approx.)"
export function readHbfEvent(html: string): HbfEvent {
  const tabs = [
    ...html.matchAll(
      /radio-toggle-tabs__content-list__item[^>]*>([\s\S]*?)<\/li>/g,
    ),
  ].map(([, tab]) => tab)
  const finishRow = tabs
    .flatMap((tab) =>
      [...tab.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) => textOf(row)),
    )
    .find((row) => /\b(?:finish(?:es)?|concludes?|ends?)\b/i.test(row))
  const finish = clockTimes(finishRow ?? '')[0]
  return {
    price: priceOf(textOf(tabs[0] ?? '')),
    ...(finish !== undefined && { finish }),
  }
}

function toEvent(listed: HbfListed, page: HbfEvent, start: Date): Event {
  const finish =
    page.finish !== undefined
      ? perthAt(perthDate(start), page.finish)
      : undefined
  const hasEnd = finish !== undefined && finish > start
  const end = hasEnd ? finish : addDays(startOfPerthDay(start), 1)
  const type = eventType(listed.name, undefined, 'sport')
  return {
    id: `${SOURCE}:${listed.url.split('/').at(-1)}`,
    kind: 'event',
    name: listed.name,
    ...(type && { type }),
    start: toPerthIso(start),
    end: toPerthIso(end),
    ...(!hasEnd && { endGuessed: true as const }),
    allDay: false,
    venue: VENUE.name,
    lat: VENUE.lat,
    lon: VENUE.lon,
    ...page.price,
    url: listed.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function hbfPark({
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
      const listed = readHbfEvents(await (await request(LIST)).text())

      const untimed: string[] = []
      const due = listed.flatMap((event) => {
        const [day] = daysIn(event.when, today)
        const [minutes] = clockTimes(event.when)
        if (!day || minutes === undefined) {
          untimed.push(event.name)
          return []
        }
        const start = perthAt(day, minutes)
        return start > at && day <= lastDay ? [{ event, start }] : []
      })
      log(
        `${NAME} listed ${listed.length} events, ${due.length} of them on by ${lastDay}`,
      )
      log(`${NAME}, no set times, left out: ${untimed.join(', ') || 'none'}`)

      const events: Event[] = []
      const failures: string[] = []
      for (const { event, start } of due.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        try {
          const page = readHbfEvent(await (await request(event.url)).text())
          events.push(toEvent(event, page, start))
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
        }
      }
      const tried = Math.min(due.length, MOST_EVENT_PAGES)
      log(
        `${NAME} event pages: ${tried - failures.length} fetched, ${failures.length} failed, ${events.length} sessions`,
      )
      if (tried > 0 && failures.length === tried) {
        throw new Error(`every event page failed, like ${failures[0]}`)
      }
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      return events
    },
  }
}
