import type { Event } from '../src/event.ts'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import {
  ARMADALE_SUBURBS,
  ARMADALE_VENUES,
  type Venue,
} from './council-venues.ts'
import {
  cleanText,
  councilRequests,
  filedUnder,
  isAnOuting,
  perthDate,
  priceOf,
  typeOf,
  venueFromPlaces,
} from './councils.ts'
import { type EventSource, type Fetcher, WINDOW_DAYS } from './events.ts'
import { type Run, localTime, sessionsOf } from './fremantle.ts'

// The City of Armadale's events page is a Trumba calendar, and Trumba serves the same calendar as
// JSON, every session with its times, venue, cost and tags. On 7 Dec it sent 200 sessions running
// to March, so one request is the lot and there are no pages to fetch (ADR-043).
const FEED = 'https://www.trumba.com/calendars/cityofarmadale.json'
const SOURCE = 'armadale'
const NAME = 'City of Armadale'
const CREDIT = `Events from the ${NAME}`
// Each session links to the library site's copy of the calendar, open at that session
const OWN_SITE = /(?:^|\.)armadale\.wa\.gov\.au$/

// One session, every part of which might be missing
export interface FeedItem {
  eventID?: number | null
  title?: string | null
  // The venue's name, linked to its address on Google Maps
  location?: string | null
  // Like 2026-12-12T17:30:00. The feed puts +0900 next to them, but they're Perth's own times, the
  // ones the pages give.
  startDateTime?: string | null
  endDateTime?: string | null
  canceled?: boolean | null
  // Cost, Event Type and Audience, each in words, like "Free" or "Adults, Seniors"
  customFields?: { label?: string | null; value?: string | null }[] | null
  permaLinkUrl?: string | null
  // The calendars it's on, like "City Of Armadale Events|Humanitix"
  categoryCalendar?: string | null
}

interface Listed {
  id: number
  url: string
  name: string
  day: string
  runs?: Run[]
  venue: string
  categories: string[]
  audience: string[]
  cost: string
  canceled: boolean
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/

const localOf = (dateTime: string | null | undefined) => {
  const parts = LOCAL.exec(dateTime ?? '')
  return parts
    ? localTime(`${parts[1]}${parts[2]}${parts[3]}`, `${parts[4]}${parts[5]}`)
    : undefined
}

const fieldOf = (item: FeedItem, label: string) =>
  cleanText(item.customFields?.find((field) => field.label === label)?.value)

const listOf = (text: string, separator: RegExp) =>
  text
    .split(separator)
    .map((part) => part.trim())
    .filter(Boolean)

const ownPage = (link: string | null | undefined) => {
  const url = URL.canParse(link ?? '') ? new URL(link ?? '') : undefined
  return url?.protocol === 'https:' && OWN_SITE.test(url.hostname)
    ? url.href
    : undefined
}

// The sessions with a name, a day and a link to the council's own site
function listedIn(feed: FeedItem[]): Listed[] {
  return feed.flatMap((item) => {
    const name = cleanText(item.title)
    const day = item.startDateTime?.slice(0, 10) ?? ''
    const url = ownPage(item.permaLinkUrl)
    if (!name || !LOCAL.test(item.startDateTime ?? '') || !url) return []
    return [
      {
        id: Number(item.eventID),
        url,
        name,
        day,
        // The first day at the start time and the last at the end time, like a calendar link
        runs: sessionsOf({
          frequency: '',
          from: localOf(item.startDateTime),
          to: localOf(item.endDateTime),
        }),
        venue: cleanText((item.location ?? '').replace(/<[^>]*>/g, ' ')),
        categories: [
          ...listOf(fieldOf(item, 'Event Type'), /,/),
          ...listOf(cleanText(item.categoryCalendar), /\|/),
        ],
        audience: listOf(fieldOf(item, 'Audience'), /,/),
        cost: fieldOf(item, 'Cost'),
        canceled: item.canceled === true,
      },
    ]
  })
}

// Armadale's MyDale music sessions read as live music by their name, but they're mentoring for
// young musicians, so a session only for young people is a program, the way Joondalup's seniors'
// clubs are
const onlyForYoungPeople = (audience: string[]) =>
  audience.length > 0 && audience.every((who) => /^young\b/i.test(who))

const isOuting = ({ name, categories, venue, audience, canceled }: Listed) =>
  !canceled &&
  !onlyForYoungPeople(audience) &&
  isAnOuting(name, filedUnder(categories, venue))

const distinct = (lines: string[]) => [...new Set(lines)].join(', ') || 'none'

function toEvent(listed: Listed, run: Run, venue: Venue): Event {
  const type = typeOf(listed.name, listed.categories)
  return {
    id: `${SOURCE}:${listed.id}:${toPerthIso(run.start).slice(0, 16)}`,
    kind: 'event',
    name: listed.name,
    ...(type && { type }),
    start: toPerthIso(run.start),
    end: toPerthIso(run.end),
    allDay: false,
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(listed.cost),
    url: listed.url,
    source: SOURCE,
    credit: CREDIT,
  }
}

export function armadaleEvents({
  log = console.log,
  places = [],
  now,
}: {
  log?: (line: string) => void
  places?: Place[]
  now?: Date
} = {}): EventSource {
  return {
    name: NAME,
    async fetchEvents(fetcher: Fetcher): Promise<Event[]> {
      const began = Date.now()
      const { request, count } = councilRequests(fetcher)
      const feed = (await (await request(FEED)).json()) as unknown
      if (!Array.isArray(feed)) throw new Error('sent no events list')
      const listed = listedIn(feed as FeedItem[])
      const lastDay = perthDate(addDays(now ?? new Date(), WINDOW_DAYS))
      const due = listed.filter(({ day }) => day <= lastDay)
      log(
        `${NAME} listed ${listed.length} upcoming sessions, ${due.length} of them on by ${lastDay}`,
      )
      const outings = due.filter(isOuting)
      const notOutings = due.filter((item) => !outings.includes(item))
      const untimed = outings.filter(({ runs }) => !runs)
      log(
        `${NAME}, not outings or called off, left out: ${distinct(notOutings.map(({ name }) => name))}`,
      )
      log(
        `${NAME}, no set times, left out: ${distinct(untimed.map(({ name }) => name))}`,
      )

      const fromPlaces: string[] = []
      const unplaced: string[] = []
      // The table, then the app's parks
      const venueOf = (name: string) => {
        const listedVenue = ARMADALE_VENUES.get(name)
        if (listedVenue || !name) return listedVenue
        const venue = venueFromPlaces(name, places, ARMADALE_SUBURBS)
        if (venue) fromPlaces.push(name)
        return venue
      }
      const events = outings.flatMap(({ runs, ...item }) => {
        if (!runs) return []
        const venue = venueOf(item.venue)
        if (!venue) {
          unplaced.push(`${item.venue || 'none'} (${item.name})`)
          return []
        }
        return runs.map((run) => toEvent(item, run, venue))
      })
      log(
        `${NAME}, venues found among the app's parks: ${distinct(fromPlaces)}`,
      )
      log(`${NAME}, unknown venues, left out: ${distinct(unplaced)}`)
      const seconds = ((Date.now() - began) / 1000).toFixed(1)
      log(`${NAME} took ${count()} requests in ${seconds} s`)
      return events
    },
  }
}
