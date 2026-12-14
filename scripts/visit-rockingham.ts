import type { Event } from '../src/event.ts'
import { addDays, DAY_MS, toPerthIso } from '../src/perth-time.ts'
import type { Place } from '../src/place.ts'
import { ROCKINGHAM_SUBURBS } from './council-venues.ts'
import {
  councilRequests,
  filedUnder,
  isAnOuting,
  priceOf,
  venueFromPlaces,
  venueIn,
} from './councils.ts'
import { eventType } from './event-types.ts'
import { type EventSource, WINDOW_DAYS } from './events.ts'
import { localTime, type Run } from './fremantle.ts'
import { VISIT_ROCKINGHAM_VENUES } from './visit-rockingham-venues.ts'

const FEED = 'https://ics.teamup.com/feed/ks7csrj576w6hiq4kn/0.ics'
const WHATS_ON = 'https://www.visitrockingham.com.au/events'
const NAME = 'Visit Rockingham'
const SOURCE = 'visit-rockingham'
const PERTH = ';TZID=Australia/Perth'
const DATE = ';VALUE=DATE'

type Fields = Map<string, string>

// Unfold before splitting off the first colon. The rest can belong to a title or URL.
function calendar(text: string, log: (line: string) => void): Fields[] {
  const lines = text
    .replace(/\r?\n[ \t]/g, '')
    .trim()
    .split(/\r?\n/)
  if (lines[0] !== 'BEGIN:VCALENDAR' || lines.at(-1) !== 'END:VCALENDAR')
    throw new Error('sent no iCal calendar')
  const events: Fields[] = []
  const overrides = new Set<string>()
  let fields: Fields | undefined
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') fields = new Map()
    else if (line === 'END:VEVENT' && fields) {
      if ([...fields.keys()].some((key) => key.startsWith('RECURRENCE-ID')))
        overrides.add(fields.get('UID') ?? '')
      events.push(fields)
      fields = undefined
    } else if (fields) {
      const colon = line.indexOf(':')
      if (colon < 1) continue
      const key = line.slice(0, colon)
      const value = line.slice(colon + 1)
      // EXDATE can come as a comma list, separate lines or both.
      fields.set(key, fields.has(key) ? `${fields.get(key)},${value}` : value)
    }
  }
  // An edited occurrence changes the original series too. Skip both together.
  for (const uid of overrides) log(`${NAME}, edited repeat, left out: ${uid}`)
  return events.filter((event) => !overrides.has(event.get('UID') ?? ''))
}

const unescapeText = (text = '') =>
  text
    .replace(/\\([nN,;\\])/g, (_, escaped: string) =>
      /[nN]/.test(escaped) ? ' ' : escaped,
    )
    .replace(/\s+/g, ' ')
    .trim()

// Teamup gives Perth wall times, except for UNTIL, which is UTC.
function instant(value = '', zone = PERTH): Date | undefined {
  const match = /^(\d{8})(?:T(\d{4})([0-5]\d))?$/.exec(value)
  if (!match) return
  const dateOnly = match[2] === undefined
  if (dateOnly !== (zone === DATE)) return
  const time = localTime(match[1], match[2] ?? '0000')
  if (!time) return
  const midnight = Date.parse(
    `${time.day}T00:00:00${zone === 'UTC' ? 'Z' : '+08:00'}`,
  )
  return new Date(
    midnight + time.minutes * 60000 + Number(match[3] ?? 0) * 1000,
  )
}

const WEEKLY = /^FREQ=WEEKLY(?:;UNTIL=(\d{8}T\d{6})Z)?$/

function sessions(fields: Fields, now: Date): Run[] | undefined {
  const zone = fields.has('DTSTART' + DATE) ? DATE : PERTH
  const start = instant(fields.get('DTSTART' + zone), zone)
  const end = instant(fields.get('DTEND' + zone), zone)
  if (!start || !end || end <= start) return
  const limit = addDays(now, WINDOW_DAYS)
  for (const key of fields.keys()) {
    if (
      /^(?:EXDATE|RDATE|RRULE|EXRULE)\b/.test(key) &&
      key !== 'RRULE' &&
      key !== 'EXDATE' + PERTH
    )
      return
  }
  const rule = fields.get('RRULE')
  if (rule === undefined) {
    if (fields.has('EXDATE' + PERTH)) return
    return end > now && start < limit ? [{ start, end }] : []
  }

  const weekly = WEEKLY.exec(rule)
  if (!weekly || zone === DATE || end.getTime() - start.getTime() > 7 * DAY_MS)
    return
  const until = weekly[1] ? instant(weekly[1], 'UTC') : limit
  if (!until) return
  const off = fields.get('EXDATE' + PERTH)?.split(',') ?? []
  const excluded = off.map((value) => instant(value)?.getTime())
  if (excluded.includes(undefined)) return

  // Jump to the first week that hasn't finished. The Rotary markets started in 2025.
  const weeksPast =
    Math.floor((now.getTime() - end.getTime()) / (7 * DAY_MS)) + 1
  const runs: Run[] = []
  for (let days = 7 * Math.max(0, weeksPast); ; days += 7) {
    const next = addDays(start, days)
    if (next >= limit || next > until) break
    if (!excluded.includes(next.getTime()))
      runs.push({ start: next, end: addDays(end, days) })
  }
  return runs
}

function linkOf(fields: Fields) {
  const link = fields.get('URL;VALUE=URI') ?? fields.get('URL')
  return link && /^https?:\/\//i.test(link) && URL.canParse(link)
    ? link
    : WHATS_ON
}

function typeOf(name: string, categories: string[]) {
  // Teamup adds the organiser in brackets. Secret Harbour Golf Links runs a
  // jackpot draw, and Santa's lollie run is a visit from the fire truck.
  const title = name.replace(/ \([^()]+\)$/, '')
  if (categories.includes('Family Friendly') && /\bsanta\b/i.test(title))
    return 'kids'
  if (categories.includes('Music & Concerts'))
    return eventType(title, undefined, 'live music')
  if (categories.includes('Sports')) return eventType(title, undefined, 'sport')
  return eventType(
    title,
    undefined,
    categories.includes('Family Friendly') ? 'kids' : undefined,
  )
}

// Unlike the council's parks, the Visitor Centre's venues include cafés and
// bars. Keep the suburb if supplied, dropping a street address between the two.
function venueOf(location: string, places: Place[]) {
  const parts = location.split(',').map((part) => part.trim())
  const suburb = parts.at(-1)?.replace(/ WA \d{4}$/i, '')
  const name =
    parts.length > 1 && suburb && ROCKINGHAM_SUBURBS.has(suburb)
      ? `${parts[0]}, ${suburb}`
      : location
  return (
    venueFromPlaces(
      name,
      places,
      ROCKINGHAM_SUBURBS,
      (place) => !place.unnamed,
    ) ?? venueIn(location, VISIT_ROCKINGHAM_VENUES)
  )
}

function readEvent(
  fields: Fields,
  runs: Run[],
  places: Place[],
  log: (line: string) => void,
): Event[] {
  const uid = fields.get('UID')
  const name = unescapeText(fields.get('SUMMARY'))
  if (!uid || !name || fields.get('STATUS') === 'CANCELLED') return []
  const location = unescapeText(fields.get('LOCATION')).replace(/,$/, '')
  const categories = (fields.get('CATEGORIES') ?? '')
    .split(',')
    .map(unescapeText)
  const description = unescapeText(fields.get('DESCRIPTION'))
  // The Arts Centre files some workshops under Arts & Culture. A festival can
  // offer a workshop too, so look for workshop registration, not any mention.
  if (
    categories.includes('Workshops & Classes') ||
    /\bpaint (?:and|&) sip\b/i.test(name) ||
    /\b(?:workshop registration|register for (?:any of )?our workshops)\b/i.test(
      description,
    ) ||
    !isAnOuting(name, filedUnder(categories, location))
  ) {
    log(`${NAME}, not an outing, left out: ${name}`)
    return []
  }

  const venue = venueOf(location, places)
  if (!venue) {
    log(`${NAME}, unknown venue, left out: ${location || 'none'} (${name})`)
    return []
  }
  const type = typeOf(name, categories)
  // A jackpot or free kids' activities say nothing about admission.
  const cost =
    /\bfree (?:entry|admission)\b|\$\d+(?:\.\d{1,2})? visitor sign-in fee\b/i.exec(
      description,
    )
  return runs.map(({ start, end }) => ({
    id: `${SOURCE}:${uid}:${toPerthIso(start).slice(0, 16)}`,
    kind: 'event',
    name,
    ...(type && { type }),
    start: toPerthIso(start),
    end: toPerthIso(end),
    allDay: fields.has('DTSTART' + DATE),
    venue: venue.name,
    lat: venue.lat,
    lon: venue.lon,
    ...priceOf(cost?.[0] ?? ''),
    url: linkOf(fields),
    source: SOURCE,
    credit: `Events from ${NAME}`,
  }))
}

export function visitRockingham({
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
    async fetchEvents(fetcher) {
      const { request, count } = councilRequests(fetcher)
      const feed = calendar(await (await request(FEED)).text(), log)
      const at = now ?? new Date()
      const events = feed.flatMap((fields) => {
        const runs = sessions(fields, at)
        if (!runs) {
          log(
            `${NAME}, unknown times or repeat, left out: ${fields.get('SUMMARY')} (${fields.get('RRULE') ?? 'no rule'})`,
          )
          return []
        }
        return runs.length ? readEvent(fields, runs, places, log) : []
      })
      log(
        `${NAME} listed ${feed.length} events, kept ${events.length} sessions in ${count()} request`,
      )
      return events
    },
  }
}
