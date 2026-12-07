import type { Event, Price } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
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
import {
  type EventSource,
  type Fetcher,
  NOT_AN_OUTING,
  WINDOW_DAYS,
} from './events.ts'
import { clockTimes, perthAt, daysIn } from './venue-times.ts'

// Perth Zoo's events page has a card for each event with its days in words, and each event's page
// has its hours and price. The source keeps each day an event is on in the window, at the zoo
// itself, so the zoo's own card says what's on there (ADR-026, ADR-050).
const NAME = 'Perth Zoo'
const SOURCE = 'perth-zoo'
const CREDIT = 'Events from Perth Zoo'
const SITE = 'https://perthzoo.wa.gov.au'
export const LIST = `${SITE}/events`
// The app's own place, way/8046233, a zoo, so it reaches the whole grounds
const VENUE: Venue = { name: 'Perth Zoo', lat: -31.97696, lon: 115.85438 }

export interface ZooListed {
  name: string
  url: string
  days: string[]
}

const textOf = (html: string) => cleanText(html.replace(/<[^>]+>/g, ' '))

// Each card's days are words like "12, 13, 18 - 24 December" or "Every Saturday in January", and
// an event on every day, like Zoorassic Park, has none
export function readZooEvents(html: string, today: string): ZooListed[] {
  const cards = [
    ...html.matchAll(/<div class="grid-item">([\s\S]*?)<\/a>/g),
  ].map(([, card]) => card)
  if (cards.length === 0) throw new Error('sent a page with no events on it')
  return cards.flatMap((card) => {
    const href = /<a href="([^"]+)"/.exec(card)?.[1]
    const name = textOf(
      /content-title">([\s\S]*?)<\/div>/.exec(card)?.[1] ?? '',
    )
    if (!href || !name) return []
    const url = new URL(href, SITE)
    if (url.origin !== SITE) return []
    const when = textOf(
      /<div class="content-info">([\s\S]*?)<\/div>/.exec(card)?.[1] ?? '',
    )
    return [{ name, url: url.href, days: daysIn(when, today) }]
  })
}

export interface ZooEvent {
  hours: number[]
  price: { price: Price; priceFrom?: number }
}

// The Duration beside the page, like "9:30am - 1:30pm", and the price, like "$20.00/session"
export function readZooEvent(html: string): ZooEvent {
  const duration =
    /Duration<\/div>\s*<div class="field-items">([\s\S]*?)<\/div>/.exec(
      html,
    )?.[1]
  const price = /<span class="price">([\s\S]*?)<\/span>/.exec(html)?.[1]
  return {
    hours: clockTimes(textOf(duration ?? '')),
    price: priceOf(textOf(price ?? '')),
  }
}

function toEvent(listed: ZooListed, page: ZooEvent, day: string): Event {
  const [opens, closes] = page.hours
  const hasEnd = closes > opens
  const type = eventType(listed.name)
  return {
    id: `${SOURCE}:${listed.url.split('/').at(-1)}:${day}`,
    kind: 'event',
    name: listed.name,
    ...(type && { type }),
    start: toPerthIso(perthAt(day, opens)),
    end: toPerthIso(perthAt(day, hasEnd ? closes : 24 * 60)),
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

const namesOf = (listed: ZooListed[]) =>
  listed.map(({ name }) => name).join(', ') || 'none'

export function perthZoo({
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
      const listed = readZooEvents(await (await request(LIST)).text(), today)

      const undated = listed.filter(({ days }) => days.length === 0)
      const notOutings = listed.filter(({ name }) => NOT_AN_OUTING.test(name))
      const due = listed
        .filter((event) => !notOutings.includes(event))
        .map((event) => ({
          ...event,
          days: event.days.filter((day) => day >= today && day <= lastDay),
        }))
        .filter(({ days }) => days.length > 0)
      log(
        `${NAME} listed ${listed.length} events, ${due.length} of them on by ${lastDay}`,
      )
      log(`${NAME}, no dates, left out: ${namesOf(undated)}`)
      log(`${NAME}, not outings, left out: ${namesOf(notOutings)}`)

      const events: Event[] = []
      const failures: string[] = []
      const untimed: ZooListed[] = []
      for (const event of due.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        let page: ZooEvent
        try {
          page = readZooEvent(await (await request(event.url)).text())
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
          continue
        }
        if (page.hours.length < 2) {
          untimed.push(event)
          continue
        }
        events.push(
          ...event.days
            .map((day) => toEvent(event, page, day))
            .filter(({ end }) => new Date(end) > at),
        )
      }
      log(`${NAME}, no set times, left out: ${namesOf(untimed)}`)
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
