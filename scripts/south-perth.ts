import type { Event } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  SOUTH_PERTH_SUBURBS,
  SOUTH_PERTH_VENUES,
  type Venue,
} from './council-venues.ts'
import {
  PAUSE_MS,
  cleanText,
  councilRequests,
  filedUnder,
  isAnOuting,
  pause,
  perthDate,
  priceOf,
  sessionOn,
  timesOfDay,
  typeOf,
  venueFromPlaces,
  venueIn,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import type { Run } from './fremantle.ts'

const SITE = 'https://southperth.wa.gov.au'
const LIST = `${SITE}/discover/whats-on/Events`
const SOURCE = 'south-perth'
const NAME = 'City of South Perth'
const MOST_PAGES = 6

const DETAIL =
  /^\/discover\/whats-on\/Events\/events-detail\/(\d{4})\/(\d{2})\/(\d{2})\/default-calendar\/([\w-]+)\/?$/i
const CARD =
  /<div class="sp-event__item"[^>]*>([\s\S]*?)<!-- END Event Item -->/g
const TITLE = /<h3 class="sp-event__title"[^>]*>([\s\S]*?)<\/h3>/
const FEATURED = /<h3 class="sp-slideshow__title"[^>]*>([\s\S]*?)<\/h3>/g
const LINK = /<a\s+[^>]*?\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/
const LOCATION = /<span class="sp-event__location">([\s\S]*?)<\/span>/
const TAG = /<span class="sp-event__tag">([\s\S]*?)<\/span>/g
const FIELD =
  /<span class="sp-info-details__detail sp-info-details__(?:date|time|location|cost)">\s*<strong>(DATE|TIME|LOCATION|COST)<\/strong>\s*<br\s*\/?>\s*([\s\S]*?)\s*<\/li>/g
const LAST_DATE = /(?:^|\s[-–]\s)(\d{1,2}) ([A-Za-z]+) (\d{4})$/
const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  )

interface Card {
  url: URL
  name: string
  venue: string
  tags: string[]
}

interface Listing extends Card {
  firstDay: string
  slug: string
}

const textOf = (html: string) => cleanText(html.replace(/<[^>]*>/g, ' '))

function cardOf(title: string, html = ''): Card[] {
  const [, href = '', label = ''] = LINK.exec(title) ?? []
  const name = textOf(label)
  const url = name && URL.parse(cleanText(href), LIST)
  if (!url) return []
  return [
    {
      url,
      name,
      venue: textOf(LOCATION.exec(html)?.[1] ?? ''),
      tags: [...html.matchAll(TAG)].map(([, tag]) => textOf(tag)),
    },
  ]
}

function cardsIn(html: string): Card[] {
  // Read the regular cards first, since they have the venue and tags too.
  return [
    ...[...html.matchAll(CARD)].flatMap(([, card]) =>
      cardOf(TITLE.exec(card)?.[1] ?? '', card),
    ),
    ...[...html.matchAll(FEATURED)].flatMap(([, title]) => cardOf(title)),
  ]
}

function skippedLink(url: URL): string {
  if (url.hostname === 'events.humanitix.com') return 'Humanitix links'
  if (/(^|\.)facebook\.com$/.test(url.hostname)) return 'Facebook links'
  return url.origin === SITE ? 'landing pages' : 'other external links'
}

export const timeOf = (text: string) =>
  /^all day$/i.test(text.trim()) ? ('all-day' as const) : timesOfDay(text)

function lastDayOf(date: string): string | undefined {
  const match = LAST_DATE.exec(date)
  if (!match) return undefined
  const [, day, month, year] = match
  const monthIndex = MONTHS.findIndex(
    (name) => name.toLowerCase() === month.toLowerCase(),
  )
  if (monthIndex < 0) return undefined
  const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${day.padStart(2, '0')}`
  const at = new Date(`${iso}T00:00:00+08:00`)
  if (Number.isNaN(at.getTime()) || perthDate(at) !== iso) return undefined
  return iso
}

function readPage(html: string) {
  const fields = new Map(
    [...html.matchAll(FIELD)].map(([, label, body]) => [
      label,
      body.replace(/<a\b[^>]*>\s*Add event to calendar\s*<\/a>/gi, ''),
    ]),
  )
  if (!fields.has('DATE') || !fields.has('TIME'))
    throw new Error('no event date or time')
  const location = (fields.get('LOCATION') ?? '')
    .split(/<br\s*\/?>/i)
    .map(textOf)
    .filter(Boolean)
  const cost = textOf(fields.get('COST') ?? '')
  return {
    lastDay: lastDayOf(textOf(fields.get('DATE') ?? '')),
    time: timeOf(textOf(fields.get('TIME') ?? '')),
    location,
    // Admission is free and the charge is for an optional extra.
    price: priceOf(/^free to attend\b/i.test(cost) ? 'Free' : cost),
  }
}

function runsInWindow(
  item: Listing,
  page: ReturnType<typeof readPage>,
  now: Date,
  lastDay: string,
) {
  const runs: Run[] = []
  if (!page.lastDay || !page.time) return runs
  const today = perthDate(now)
  const first = item.firstDay > today ? item.firstDay : today
  const last = page.lastDay < lastDay ? page.lastDay : lastDay
  const lastMidnight = new Date(`${last}T00:00:00+08:00`)
  for (
    let start = new Date(`${first}T00:00:00+08:00`);
    start <= lastMidnight;
    start = addDays(start, 1)
  ) {
    const run =
      page.time === 'all-day'
        ? { start, end: addDays(start, 1) }
        : sessionOn(perthDate(start), page.time.from, page.time.to)
    if (run && run.end > now) runs.push(run)
  }
  return runs
}

function toEvent(
  item: Listing,
  run: Run,
  venue: Venue,
  page: ReturnType<typeof readPage>,
): Event {
  const start = toPerthIso(run.start)
  const type = typeOf(item.name, item.tags)
  return {
    id: `${SOURCE}:${item.slug}:${start.slice(0, 16)}`,
    kind: 'event',
    name: item.name,
    ...(type && { type }),
    start,
    end: toPerthIso(run.end),
    allDay: page.time === 'all-day',
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...page.price,
    url: item.url.href,
    source: SOURCE,
    credit: `Events from the ${NAME}`,
  }
}

export function southPerthEvents({
  pauseMs = PAUSE_MS,
  log = console.log,
  places = [],
  now,
}: {
  pauseMs?: number
  log?: (line: string) => void
  places?: Place[]
  now?: Date
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const at = now ?? new Date()
      const lastDay = perthDate(addDays(at, WINDOW_DAYS))
      const { request, count } = councilRequests((url, init) =>
        fetcher(url, { ...init, redirect: 'error' }),
      )
      const listed = new Map<string, Listing>()
      const seen = new Set<string>()
      const leftOut = new Map<string, Set<string>>()
      const skip = (reason: string, name: string) => {
        const names = leftOut.get(reason) ?? new Set<string>()
        names.add(name)
        leftOut.set(reason, names)
      }
      for (let page = 1; page <= MOST_PAGES; page++) {
        if (page > 1) await pause(pauseMs)
        const href = page === 1 ? LIST : `${LIST}?page=${page}`
        const before = seen.size
        for (const card of cardsIn(await (await request(href)).text())) {
          const { url, name } = card
          const detail = url.origin === SITE && DETAIL.exec(url.pathname)
          if (!detail) {
            if (!seen.has(url.href)) skip(skippedLink(url), name)
            seen.add(url.href)
            continue
          }
          url.hash = ''
          url.search = ''
          url.pathname = url.pathname.replace(/\/$/, '')
          seen.add(url.href)
          const previous = listed.get(url.href)
          if (previous && (!card.venue || previous.venue)) continue
          const [, year, month, day, slug] = detail
          listed.set(url.href, {
            ...card,
            firstDay: `${year}-${month}-${day}`,
            slug,
          })
        }
        if (seen.size === before) break
        if (page === MOST_PAGES)
          log(
            `Only reading the first ${MOST_PAGES} pages of the ${NAME} calendar`,
          )
      }

      const due = [...listed.values()].filter(
        ({ firstDay }) => firstDay <= lastDay,
      )
      log(
        `${NAME} listed ${listed.size} event pages, ${due.length} of them starting by ${lastDay}`,
      )
      const events: Event[] = []
      const failures: string[] = []
      let fetched = 0
      for (const item of due) {
        if (!isAnOuting(item.name, filedUnder(item.tags, item.venue))) {
          skip('not outings', item.name)
          continue
        }
        await pause(pauseMs)
        let page
        try {
          page = readPage(await (await request(item.url.href)).text())
          fetched++
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          failures.push(message)
          skip('event pages that failed', `${item.name} (${message})`)
          continue
        }
        const [place = item.venue] = page.location
        if (!isAnOuting(item.name, filedUnder(item.tags, place))) {
          skip('not outings', item.name)
          continue
        }
        const runs = runsInWindow(item, page, at, lastDay)
        if (!runs.length) {
          skip(
            page.time && page.lastDay
              ? 'outside the window'
              : 'no set dates or times',
            item.name,
          )
          continue
        }
        const venue =
          SOUTH_PERTH_VENUES.get(page.location.join(', ')) ??
          venueIn(place, SOUTH_PERTH_VENUES) ??
          venueFromPlaces(place, places, SOUTH_PERTH_SUBURBS)
        if (!venue) {
          skip('unknown venues', `${place || 'none'} (${item.name})`)
          continue
        }
        events.push(...runs.map((run) => toEvent(item, run, venue, page)))
      }
      for (const [reason, names] of leftOut) {
        log(`${NAME}, ${reason}, left out: ${[...names].join(', ')}`)
      }
      log(
        `${NAME} event pages: ${fetched} fetched, ${failures.length} failed, ${events.length} sessions`,
      )
      log(
        `${NAME} took ${count()} requests in ${((Date.now() - began) / 1000).toFixed(1)} s`,
      )
      if (failures.length && !fetched)
        throw new Error(`every event page failed, like ${failures[0]}`)
      return events
    },
  }
}
