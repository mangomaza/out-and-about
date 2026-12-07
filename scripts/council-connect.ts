import type { Event } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  VICTORIA_PARK_SUBURBS,
  VICTORIA_PARK_VENUES,
  VINCENT_SUBURBS,
  VINCENT_VENUES,
  type Venue,
} from './council-venues.ts'
import {
  MOST_EVENT_PAGES,
  MOST_LISTING_PAGES,
  PAUSE_MS,
  type Request,
  cleanText,
  councilRequests,
  filedUnder,
  isAnOuting,
  pause,
  perthDate,
  priceOf,
  sessionOn,
  tidyName,
  typeOf,
  venueFromPlaces,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { type Run, localTime, sessionsOf } from './fremantle.ts'

// The City of Vincent's and the Town of Victoria Park's sites are both CouncilConnect, an ASP.NET
// CMS with no feed or API. Their events page is plain HTML with each event's first day, and it pages
// by posting its form back. Each event's page has its days and times, venue, cost and categories.
// Nedlands and Cottesloe run on it too, but their listings had no outings the app could show
// (ADR-044).
export interface ConnectCouncil {
  source: string
  name: string
  site: string
  venues: Map<string, Venue>
  suburbs: Set<string>
}

export const VINCENT: ConnectCouncil = {
  source: 'vincent',
  name: 'City of Vincent',
  site: 'https://www.vincent.wa.gov.au',
  venues: VINCENT_VENUES,
  suburbs: VINCENT_SUBURBS,
}

export const VICTORIA_PARK: ConnectCouncil = {
  source: 'victoria-park',
  name: 'Town of Victoria Park',
  site: 'https://www.victoriapark.wa.gov.au',
  venues: VICTORIA_PARK_VENUES,
  suburbs: VICTORIA_PARK_SUBURBS,
}

export const CONNECT_COUNCILS = [VINCENT, VICTORIA_PARK]

const eventsUrl = (council: ConnectCouncil) => `${council.site}/events/`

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
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

const pad = (value: number) => String(value).padStart(2, '0')

const dayKey = (year: number, month: number, date: number) =>
  `${year}-${pad(month + 1)}-${pad(date)}`

const monthOf = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase())

// Victoria Park's cards start with the whole date, like "WED 09 DEC 2026 9:30 AM - 10:25 AM", and
// Vincent's with a weekday and no year, like "Tue 8 Dec" or "Sat 21 Nov - Tue 8 Dec". Only one of
// last year, this year and next has that date on that weekday.
const CARD_DATE = /\b(\d{1,2}) ([a-z]{3})[a-z]* (\d{4})\b/i
const CARD_WEEKDAY = /^([a-z]{3})[a-z]* (\d{1,2}) ([a-z]{3})/i

function firstDayOn(when: string, today: string): string | undefined {
  const dated = CARD_DATE.exec(when)
  if (dated) {
    const month = monthOf(dated[2])
    return month < 0
      ? undefined
      : dayKey(Number(dated[3]), month, Number(dated[1]))
  }
  const [, weekday = '', date = '', monthName = ''] =
    CARD_WEEKDAY.exec(when) ?? []
  const month = monthOf(monthName)
  const thisYear = Number(today.slice(0, 4))
  const year = [thisYear, thisYear + 1, thisYear - 1].find(
    (year) =>
      new Date(Date.UTC(year, month, Number(date))).getUTCDay() ===
      WEEKDAYS.indexOf(weekday.toLowerCase()),
  )
  return month < 0 || year === undefined
    ? undefined
    : dayKey(year, month, Number(date))
}

const textOf = (html: string) => cleanText(html.replace(/<[^>]*>/g, ' '))

const listOf = (text: string) =>
  text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

// One event on the events page, with its venue and who it's for when the page says
export interface Card {
  id: string
  url: string
  name: string
  firstDay?: string
  location?: string
  audience: string[]
}

export interface EventsPage {
  listed: Card[]
  // The form's fields that ask for the next page, when there is one
  nextPage?: URLSearchParams
}

const CARD_START = /<div class="(?:event-item-grid|list-event-item)/
// A card in the list itself, rather than one of Vincent's featured events above it
const LISTED_CARD = /_RadListView(?:Grid|List)_ctrl\d+_/
const CARD_LINK = /href="(\/events\/[^"]+)"/
const CARD_TITLE = /class="(?:title )?h4"[^>]*>([\s\S]*?)<\//
const CARD_WHEN = /<strong[^>]*>([\s\S]*?)<\/strong>/
const CARD_LOCATION = /events-detail-location'>[\s\S]*?<\/span>([\s\S]*?)<\/p>/
const CARD_AUDIENCE = /events-detail-audience'>[\s\S]*?<\/span>([\s\S]*?)<\/p>/
// The pager's next button only posts back when there's a next page
const NEXT_BUTTON =
  /onclick="javascript:__doPostBack\(&#39;([^&"]+\$NextButton)&#39;/

const hiddenField = (html: string, name: string) =>
  new RegExp(`name="${name}"[^>]*\\bvalue="([^"]*)"`).exec(html)?.[1]

// Only the pager's own fields, so it's the same post the page makes when you tap Next and none of
// the page's other forms go with it
function nextPageOf(html: string): URLSearchParams | undefined {
  const target = NEXT_BUTTON.exec(html)?.[1]
  const viewState = hiddenField(html, '__VIEWSTATE')
  const generator = hiddenField(html, '__VIEWSTATEGENERATOR')
  if (!target || viewState === undefined || generator === undefined) {
    return undefined
  }
  return new URLSearchParams({
    __EVENTTARGET: target,
    __EVENTARGUMENT: '',
    __VIEWSTATE: viewState,
    __VIEWSTATEGENERATOR: generator,
  })
}

// Throws on a page without the listing, like a block page, so the source fails with why
export function readEventsPage(
  html: string,
  site: string,
  today: string,
): EventsPage {
  if (!html.includes('Events_usercontrol_RadListView')) {
    throw new Error('sent an events page with no listing on it')
  }
  const listed = html
    .split(CARD_START)
    .slice(1)
    .flatMap((card): Card[] => {
      const path = CARD_LINK.exec(card)?.[1]
      const title = textOf(CARD_TITLE.exec(card)?.[1] ?? '')
      if (!LISTED_CARD.test(card) || !path || !title) return []
      const url = new URL(path, site)
      const location = CARD_LOCATION.exec(card)?.[1]
      const where = location === undefined ? undefined : textOf(location)
      return [
        {
          id: url.pathname.split('/').filter(Boolean).at(-1) ?? '',
          url: url.href,
          name: tidyName(title, where),
          firstDay: firstDayOn(textOf(CARD_WHEN.exec(card)?.[1] ?? ''), today),
          ...(where !== undefined && { location: where }),
          audience: listOf(textOf(CARD_AUDIENCE.exec(card)?.[1] ?? '')),
        },
      ]
    })
  return { listed, nextPage: nextPageOf(html) }
}

// What an event's page says about it. Vincent's newer pages give one time over the dates, or a
// More Dates list, while Victoria Park's list each date with its own times under Event Date(s).
export interface EventPage {
  location: string
  // A name the page keeps hidden, like City of Vincent Library at the library's address
  venue: string
  cost: string
  categories: string[]
  audience: string[]
  runs?: Run[]
}

const PANEL_START = '<div class="event-detail-panel">'
const PANEL_END = '<p class="module-return"'
const PARAGRAPH = /<p\b[\s\S]*?<\/p>/g
const MORE_DATES = /<option class="ddl-item" value='\d+'>([\s\S]*?)<\/option>/g
const LISTED_DATE = /<li>([\s\S]*?)<\/li>/g
const FIELDS = {
  time: /fa-clock/,
  dates: /fa-calendar/,
  location: /fa-location-dot|lblLocation/,
  venue: /lblVenue/,
  cost: /fa-usd-circle|>Cost: </,
  category: /events-detail-category/,
  audience: /events-detail-audience/,
}

// Like 9 December 2026, Wednesday 9th December 2026 or, with the year from elsewhere, 1 December
const DATE = /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{4}))?/i

function dayOf(text: string, year?: number): string | undefined {
  const [, date = '', monthName = '', written] = DATE.exec(text) ?? []
  const month = monthOf(monthName)
  const inYear = written ? Number(written) : year
  return month < 0 || !inYear ? undefined : dayKey(inYear, month, Number(date))
}

const clock = (hour: string, minutes: string | undefined, pm: boolean) =>
  `${pad((Number(hour) % 12) + (pm ? 12 : 0))}:${minutes ?? '00'}`

// "4 - 8.30pm", "11 - 1pm", "8am - 12pm" or "10:30am-12:30pm". A start without am or pm has the
// end's, unless that puts it after the end. Without an end it's undefined.
const TIMES =
  /^(\d{1,2})(?:[:.](\d{2}))?\s*([ap]m)?\s*(?:-|–|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*([ap]m)$/i

function timesOf(text: string): { start: string; end: string } | undefined {
  const times = TIMES.exec(text.trim())
  if (!times) return undefined
  const [, startHour, startMinutes, startHalf, endHour, endMinutes, endHalf] =
    times
  const endPm = endHalf.toLowerCase() === 'pm'
  const end = clock(endHour, endMinutes, endPm)
  const start = clock(
    startHour,
    startMinutes,
    (startHalf ?? endHalf).toLowerCase() === 'pm',
  )
  return {
    start:
      !startHalf && start > end ? clock(startHour, startMinutes, false) : start,
    end,
  }
}

// Each line of Event Date(s), like "Sunday, 13 December 2026 | 8:00AM - 12:00PM"
const DATE_AND_TIMES =
  /(\d{1,2}(?:st|nd|rd|th)?\s+[a-z]+\s+\d{4})\D*?(\d{1,2}(?::\d{2})?\s*[ap]m)\s*(?:-|to)\s*(\d{1,2}(?::\d{2})?\s*[ap]m)/i

function listedRuns(panel: string): Run[] {
  return [...panel.matchAll(LISTED_DATE)].flatMap(([, line]) => {
    const [, date = '', from = '', to = ''] =
      DATE_AND_TIMES.exec(textOf(line)) ?? []
    const day = dayOf(date)
    const times = timesOf(`${from} - ${to}`)
    const run =
      day && times ? sessionOn(day, times.start, times.end) : undefined
    return run ? [run] : []
  })
}

// The More Dates at the time above them, or the one day, or every day of a run of up to a week
function runsUnder(panel: string, time: string, dates: string): Run[] {
  const times = timesOf(time)
  if (!times) return []
  const onDay = (day: string | undefined) =>
    day ? sessionOn(day, times.start, times.end) : undefined
  const moreDates = [...panel.matchAll(MORE_DATES)].map(([, date]) =>
    onDay(dayOf(textOf(date))),
  )
  if (moreDates.length > 0) return moreDates.filter((run) => run !== undefined)
  const [first = '', last] = dates.split(/\s+-\s+/)
  if (last === undefined) {
    const run = onDay(dayOf(first))
    return run ? [run] : []
  }
  const lastDay = dayOf(last)
  if (!lastDay) return []
  const year = Number(lastDay.slice(0, 4))
  const fromYear = dayOf(first, year)
  const firstDay =
    fromYear && fromYear > lastDay ? dayOf(first, year - 1) : fromYear
  return (
    (firstDay &&
      sessionsOf({
        frequency: '',
        from: localTime(
          firstDay.replaceAll('-', ''),
          times.start.replace(':', ''),
        ),
        to: localTime(lastDay.replaceAll('-', ''), times.end.replace(':', '')),
      })) ||
    []
  )
}

// Throws on a page with no event on it, like a block page, so it counts as failed
export function readEventPage(html: string): EventPage {
  const start = html.indexOf(PANEL_START)
  if (start < 0) throw new Error('sent a page with no event details on it')
  const end = html.indexOf(PANEL_END, start)
  const panel = html.slice(start, end < 0 ? undefined : end)
  const paragraphs = panel.match(PARAGRAPH) ?? []
  // The words after the field's label
  const field = (marker: RegExp) => {
    const paragraph = paragraphs.find((text) => marker.test(text)) ?? ''
    return textOf(
      paragraph.slice(Math.max(paragraph.lastIndexOf('</span>'), 0)),
    )
  }
  const runs = panel.includes('Event Date(s)')
    ? listedRuns(panel)
    : runsUnder(panel, field(FIELDS.time), field(FIELDS.dates))
  return {
    location: field(FIELDS.location),
    venue: field(FIELDS.venue),
    cost: field(FIELDS.cost),
    categories: listOf(field(FIELDS.category)),
    audience: listOf(field(FIELDS.audience)),
    ...(runs.length > 0 && { runs }),
  }
}

// A session for seniors only is a program, the way Joondalup's seniors' clubs are, unless its name
// or categories make it a show
const forWhom = (audience: string[]) =>
  audience.length > 0 && audience.every((who) => /^seniors?$/i.test(who))
    ? ['Senior']
    : []

const isOuting = (
  name: string,
  categories: string[],
  audience: string[],
  where: string[],
) =>
  isAnOuting(
    name,
    filedUnder([...categories, ...forWhom(audience)], where.join(', ')),
  )

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

// Every page of the list while the last card on a page is on by the window's last day, up to three
async function everyCard(
  council: ConnectCouncil,
  request: Request,
  pauseMs: number,
  today: string,
  lastDay: string,
): Promise<Card[]> {
  const url = eventsUrl(council)
  let page = readEventsPage(
    await (await request(url)).text(),
    council.site,
    today,
  )
  const cards = [...page.listed]
  for (let pages = 1; pages < MOST_LISTING_PAGES; pages++) {
    const lastOnPage = page.listed.at(-1)?.firstDay
    if (!page.nextPage || !lastOnPage || lastOnPage > lastDay) break
    await pause(pauseMs)
    const response = await request(url, { body: page.nextPage })
    page = readEventsPage(await response.text(), council.site, today)
    cards.push(...page.listed)
  }
  return cards.filter(
    (card, index) => cards.findIndex(({ url }) => url === card.url) === index,
  )
}

function toEvent(
  council: ConnectCouncil,
  card: Card,
  run: Run,
  venue: Venue,
  page: EventPage,
): Event {
  const type = typeOf(card.name, page.categories)
  return {
    id: `${council.source}:${card.id}:${toPerthIso(run.start).slice(0, 16)}`,
    kind: 'event',
    name: card.name,
    ...(type && { type }),
    start: toPerthIso(run.start),
    end: toPerthIso(run.end),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(page.cost),
    url: card.url,
    source: council.source,
    credit: `Events from the ${council.name}`,
  }
}

export function councilConnectEvents(
  council: ConnectCouncil,
  {
    pauseMs = PAUSE_MS,
    log = console.log,
    places = [],
    now,
  }: {
    pauseMs?: number
    log?: (line: string) => void
    places?: Place[]
    now?: Date
  } = {},
): EventSource {
  const { name } = council
  return {
    name,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const { request, count } = councilRequests(fetcher)
      const today = perthDate(now ?? new Date())
      const lastDay = perthDate(addDays(now ?? new Date(), WINDOW_DAYS))
      const listed = await everyCard(council, request, pauseMs, today, lastDay)
      // A card with no day it can read gets its page fetched, to be safe
      const due = listed.filter(
        ({ firstDay }) => !firstDay || firstDay <= lastDay,
      )
      log(
        `${name} listed ${listed.length} upcoming events, ${due.length} of them on by ${lastDay}`,
      )

      const notOutings: string[] = []
      const untimed: string[] = []
      const fromPlaces: string[] = []
      const unplaced: string[] = []
      // The table, then the app's parks
      const venueOf = (location: string) => {
        const listedVenue = council.venues.get(location)
        if (listedVenue || !location) return listedVenue
        const venue = venueFromPlaces(location, places, council.suburbs)
        if (venue) fromPlaces.push(location)
        return venue
      }
      // Victoria Park's cards say where and who for, so a page is only fetched when it could be an
      // outing somewhere the app can show. Its pages are slow, two to four seconds each.
      const toFetch = due.filter((card) => {
        const venue =
          card.location === undefined ? undefined : venueOf(card.location)
        const where = [card.location ?? '', venue?.name ?? '']
        if (!isOuting(card.name, [], card.audience, where)) {
          notOutings.push(card.name)
          return false
        }
        if (card.location !== undefined && !venue) {
          unplaced.push(`${card.location || 'none'} (${card.name})`)
          return false
        }
        return true
      })
      if (toFetch.length > MOST_EVENT_PAGES) {
        log(
          `Only fetching the first ${MOST_EVENT_PAGES} of ${toFetch.length} ${name} event pages`,
        )
      }

      const events: Event[] = []
      const failures: string[] = []
      let fetched = 0
      for (const card of toFetch.slice(0, MOST_EVENT_PAGES)) {
        await pause(pauseMs)
        let page: EventPage
        try {
          page = readEventPage(await (await request(card.url)).text())
          fetched += 1
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error))
          continue
        }
        const location = page.location || card.location || ''
        const venue = venueOf(location)
        const audience =
          page.audience.length > 0 ? page.audience : card.audience
        const where = [location, page.venue, venue?.name ?? '']
        if (!isOuting(card.name, page.categories, audience, where)) {
          notOutings.push(card.name)
        } else if (!page.runs) {
          untimed.push(card.name)
        } else if (!venue) {
          unplaced.push(`${location || 'none'} (${card.name})`)
        } else {
          const { runs } = page
          events.push(
            ...runs.map((run) => toEvent(council, card, run, venue, page)),
          )
        }
      }
      log(`${name}, not outings, left out: ${distinct(notOutings)}`)
      log(`${name}, no set times, left out: ${distinct(untimed)}`)
      log(
        `${name}, venues found among the app's parks: ${distinct(fromPlaces)}`,
      )
      log(`${name}, unknown venues, left out: ${distinct(unplaced)}`)
      log(
        `${name} event pages: ${fetched} fetched, ${failures.length} failed, ${events.length} sessions`,
      )
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${name} took ${count()} requests in ${seconds} s`)
      if (failures.length > 0 && fetched === 0) {
        throw new Error(`every event page failed, like ${failures[0]}`)
      }
      return events
    },
  }
}
