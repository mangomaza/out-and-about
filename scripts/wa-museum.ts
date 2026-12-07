import type { Event } from '../src/event.ts'
import {
  addDays,
  perthMidnight,
  startOfPerthDay,
  toPerthIso,
} from '../src/perth-time.ts'
import type { Venue } from './council-venues.ts'
import {
  MOST_EVENT_PAGES,
  PAUSE_MS,
  type Request,
  cleanText,
  councilRequests,
  pause,
  perthDate,
  priceOf,
  typeOf,
} from './councils.ts'
import {
  type EventSource,
  type Fetcher,
  NOT_AN_OUTING,
  WINDOW_DAYS,
} from './events.ts'
import type { Run } from './fremantle.ts'

// The WA Museum's what's on lists are Drupal HTML with no feed. Their cards give the museum,
// days and start times, and each event's page gives the end times and cost (ADR-047).
const SITE = 'https://visit.museum.wa.gov.au'
const SOURCE = 'wa-museum'
const NAME = 'WA Museum'
const MUSEUM_LISTS = [
  ['WA Museum Boola Bardip', `${SITE}/boolabardip/whats-on`],
  ['WA Maritime Museum', `${SITE}/maritime/whats-on`],
  ['WA Shipwrecks Museum', `${SITE}/shipwrecks/whats-on`],
] as const
const CREDIT = 'Events from the Western Australian Museum'
// 71 cards over six pages on 7 Dec, so the cap only stops a run that's gone wrong
const MOST_LISTING_PAGES = 8
const MINUTE_MS = 60 * 1000

// Each card gives its museum's name.
const VENUES = new Map<string, Venue>([
  // way/563455636
  [
    'WA Museum Boola Bardip',
    { name: 'WA Museum Boola Bardip', lat: -31.94946, lon: 115.8618 },
  ],
  // way/47121746
  [
    'WA Maritime Museum',
    { name: 'WA Maritime Museum', lat: -32.05473, lon: 115.7389 },
  ],
  // way/49736345
  [
    'WA Shipwrecks Museum',
    { name: 'WA Shipwrecks Museum', lat: -32.05714, lon: 115.74248 },
  ],
])

// The museum files everything under what it is. Its tours are the ones you book, its activities
// and workshops are classes, and its visit aids, self-guided kits and package deals aren't events
// at all. A name still says when it's a class, but the councils' rule against clubs doesn't fit
// here, since its After Hours Prehistoric Music Club is a gig.
const PROGRAMS = new Set([
  'activities & workshops',
  'package deal',
  'self-guided experiences',
  'tours',
  'visit aids',
])

// What a card or a page has under Dates, as the page writes it: a day like 2026-12-11, a time like
// 2026-12-12T19:00:00+08:00 with its end on the event's page, or a run of days, like an
// exhibition's, from its first to its last
export interface MuseumDate {
  start: string
  end?: string
}

export interface MuseumCard {
  id: string
  url: string
  name: string
  category: string
  museum: string
  dates: MuseumDate[]
}

export interface WhatsOnPage {
  cards: MuseumCard[]
  hasNextPage: boolean
}

export interface MuseumEventPage {
  runs: Run[]
  cost: string
}

const CARD =
  /<article data-history-node-id="(\d+)" class="[^"]*node--view-mode-teaser[^"]*">([\s\S]*?)<\/article>/g
const TITLE = /<a href="([^"]*)"[^>]*><h3>([\s\S]*?)<\/h3>/
const CATEGORY = /field--name-field-activity[^>]*>([^<]*)</
const MUSEUM = /field--name-field-museum[\s\S]*?<a [^>]*>([^<]*)<\/a>/
const DATETIME = /<time datetime="([^"]+)"/g

const textOf = (html: string) =>
  cleanText(html.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]*>/g, ' '))
const dayOf = (value: string) => value.slice(0, 10)
// Two days without times, like an exhibition's first and last, rather than a session, which can
// end after midnight
const isRun = ({ start, end }: MuseumDate) =>
  end !== undefined && !start.includes('T') && dayOf(end) !== dayOf(start)

// A field's own part of the page, up to the next field, like the dates without the card's note
function fieldIn(html: string, field: string): string {
  const start = html.indexOf(`field--name-field-${field}`)
  if (start < 0) return ''
  const end = html.indexOf('field--name-field-', start + 1)
  return html.slice(html.indexOf('>', start) + 1, end < 0 ? undefined : end)
}

// Each of the field's items, as the first time it has and the last one, when that's another
function datesIn(html: string): MuseumDate[] {
  return fieldIn(html, 'dates')
    .split('class="field__item"')
    .slice(1)
    .flatMap((item) => {
      const values = [...item.matchAll(DATETIME)].map(([, value]) => value)
      const [start, end] = [values[0], values.at(-1)]
      if (!start) return []
      return [{ start, ...(end !== start && { end }) }]
    })
}

export function readWhatsOn(html: string, page: number): WhatsOnPage {
  const cards = [...html.matchAll(CARD)].flatMap(([, id, card]) => {
    const title = TITLE.exec(card)
    if (!title) return []
    return [
      {
        id,
        url: new URL(title[1], SITE).href,
        name: textOf(title[2]),
        category: textOf(CATEGORY.exec(card)?.[1] ?? ''),
        museum: textOf(MUSEUM.exec(card)?.[1] ?? ''),
        dates: datesIn(card),
      },
    ]
  })
  return { cards, hasNextPage: html.includes(`href="?page=${page + 1}"`) }
}

const CLOCK_TIME = /\b(\d{1,2})(?:[.:](\d{2}))?\s*([ap]m)\b/gi
const RANGE = /^\s*(?:-|–|to)\s*$/i

const minutesOf = ([, hours, minutes, half]: RegExpMatchArray) =>
  ((Number(hours) % 12) + (/pm/i.test(half) ? 12 : 0)) * 60 +
  Number(minutes ?? 0)

// The first time in the note under the dates, like "Entry at 5.30pm, 6pm, 6.30pm and 7pm", and the
// next one as its end only when they're a range, like "3pm - 4pm"
function timesInNote(note: string): { from: number; to?: number } | undefined {
  const [first, second] = [...note.matchAll(CLOCK_TIME)]
  if (!first) return undefined
  const between =
    second && note.slice(first.index + first[0].length, second.index)
  return {
    from: minutesOf(first),
    ...(between !== undefined &&
      RANGE.test(between) && { to: minutesOf(second) }),
  }
}

const atMinutes = (day: string, minutes: number) => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(
    perthMidnight(year, month, date).getTime() + minutes * MINUTE_MS,
  )
}

// A session with no end, or one before its start, counts as on until midnight, the same as a Visit
// Perth session with no end
const untilMidnight = (start: Date, end: Date | undefined): Run =>
  end && end > start
    ? { start, end }
    : { start, end: addDays(startOfPerthDay(start), 1), endGuessed: true }

// Each session on the event's page. A day without a time, like Late Nights' Fridays, takes the time
// from the note under the dates, and a run of days, like an exhibition's, has no sessions.
export function readMuseumEvent(html: string): MuseumEventPage {
  const times = timesInNote(textOf(fieldIn(html, 'date-description')))
  const runs = datesIn(html).flatMap((date): Run[] => {
    if (isRun(date)) return []
    if (date.start.includes('T')) {
      const end = date.end?.includes('T') ? new Date(date.end) : undefined
      return [untilMidnight(new Date(date.start), end)]
    }
    if (!times) return []
    const day = dayOf(date.start)
    const end = times.to === undefined ? undefined : atMinutes(day, times.to)
    return [untilMidnight(atMinutes(day, times.from), end)]
  })
  return { runs, cost: textOf(fieldIn(html, 'cost')) }
}

const firstDay = ({ dates }: MuseumCard) =>
  dates.map(({ start }) => dayOf(start)).sort()[0]

// The list is in order of each card's first day, after a few featured ones at the top, then the
// things with no days, like the galleries. So once a page ends after the window, the rest do too.
async function cardsUpTo(
  request: Request,
  listingUrl: string,
  lastDay: string,
): Promise<{ cards: MuseumCard[]; pages: number }> {
  const cards: MuseumCard[] = []
  let pages = 0
  for (let page = 0; page < MOST_LISTING_PAGES; page++) {
    const url = page === 0 ? listingUrl : `${listingUrl}?page=${page}`
    const listed = readWhatsOn(await (await request(url)).text(), page)
    if (page === 0 && listed.cards.length === 0) {
      throw new Error("sent a what's on page with no events on it")
    }
    cards.push(...listed.cards)
    pages += 1
    const last = listed.cards.at(-1)
    const lastFirstDay = last && firstDay(last)
    if (!listed.hasNextPage || !lastFirstDay || lastFirstDay > lastDay) break
  }
  const unique = cards.filter(
    (card, index) => cards.findIndex(({ url }) => url === card.url) === index,
  )
  return { cards: unique, pages }
}

const isOuting = ({ name, category }: MuseumCard) =>
  !PROGRAMS.has(category.toLowerCase()) && !NOT_AN_OUTING.test(name)

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

function toEvent(
  card: MuseumCard,
  run: Run,
  venue: Venue,
  page: MuseumEventPage,
): Event {
  const type = typeOf(card.name, [card.category])
  return {
    id: `${SOURCE}:${card.id}:${toPerthIso(run.start).slice(0, 16)}`,
    kind: 'event',
    name: card.name,
    ...(type && { type }),
    start: toPerthIso(run.start),
    end: toPerthIso(run.end),
    ...(run.endGuessed && { endGuessed: run.endGuessed }),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(page.cost),
    url: card.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function waMuseum({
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
      const { request: send, count } = councilRequests(fetcher)
      const request: Request = async (url) => {
        if (count() > 0) await pause(pauseMs)
        return send(url)
      }
      const today = perthDate(at)
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))

      const isDue = (day: string) => day >= today && day <= lastDay
      const hasSession = ({ dates }: MuseumCard) =>
        dates.some((date) => !isRun(date) && isDue(dayOf(date.start)))
      const isShowing = ({ dates }: MuseumCard) =>
        dates.some(
          (date) =>
            isRun(date) &&
            dayOf(date.start) <= lastDay &&
            dayOf(date.end ?? date.start) >= today,
        )
      // The cards with no days at all are the galleries and the things on every day
      const due = new Map<string, MuseumCard>()
      const listFailures: string[] = []
      for (const [museum, url] of MUSEUM_LISTS) {
        try {
          const { cards, pages } = await cardsUpTo(request, url, lastDay)
          const listed = cards.filter(
            (card) => hasSession(card) || isShowing(card),
          )
          log(
            `${museum} listed ${cards.length} events on ${pages} pages, ${listed.length} of them on by ${lastDay}`,
          )
          for (const card of listed) {
            if (!due.has(card.url)) due.set(card.url, card)
          }
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error)
          listFailures.push(reason)
          log(`${museum} list failed: ${reason}`)
        }
      }
      if (listFailures.length === MUSEUM_LISTS.length) {
        throw new Error(`every museum list failed, like ${listFailures[0]}`)
      }

      const notOutings: string[] = []
      const untimed: string[] = []
      const unplaced: string[] = []
      const toFetch = [...due.values()].flatMap((card) => {
        const venue = VENUES.get(card.museum)
        if (!isOuting(card)) notOutings.push(card.name)
        else if (!hasSession(card)) untimed.push(card.name)
        else if (!venue)
          unplaced.push(`${card.museum || 'none'} (${card.name})`)
        else return [{ card, venue }]
        return []
      })

      const inWindow = (run: Run) =>
        run.end > at && perthDate(run.start) <= lastDay
      const events: Event[] = []
      const failures: string[] = []
      let fetched = 0
      for (const { card, venue } of toFetch.slice(0, MOST_EVENT_PAGES)) {
        let page: MuseumEventPage
        try {
          page = readMuseumEvent(await (await request(card.url)).text())
          fetched += 1
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
          continue
        }
        const runs = page.runs.filter(inWindow)
        if (runs.length === 0) untimed.push(card.name)
        events.push(...runs.map((run) => toEvent(card, run, venue, page)))
      }
      log(`${NAME}, not outings, left out: ${distinct(notOutings)}`)
      log(`${NAME}, no set times, left out: ${distinct(untimed)}`)
      log(`${NAME}, unknown venues, left out: ${distinct(unplaced)}`)
      log(
        `${NAME} event pages: ${fetched} fetched, ${failures.length} failed, ${events.length} sessions`,
      )
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      if (failures.length > 0 && fetched === 0) {
        throw new Error(`every event page failed, like ${failures[0]}`)
      }
      return events
    },
  }
}
