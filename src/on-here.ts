import { distanceKm } from './distance.ts'
import { EVENT_TYPES, type Event, type EventType } from './event.ts'
import { dayLabel, daysAheadOf } from './event-details.ts'
import { tonight } from './event-filters.ts'
import { clockLabel } from './perth-time.ts'
import type { Kind, Place } from './place.ts'
import { nameMatch } from './venue-names.ts'

// An event's venue is one of the places when the names agree and they're close enough, so a card
// can say "Comedy here tonight, 8 pm". A wrong match is worse than none, so the names have to agree
// on more than a word like park or bar, and it's only ever one place per event (ADR-026).

// A park, a beach or the zoo is a point in the middle of something big, like Langley Park West
// 214 m from Langley Park's, while a bar or a gallery is one building
const OUTDOORS: readonly Kind[] = ['park', 'walk', 'lookout', 'beach', 'zoo']
const reachKm = (kind: Kind) => (OUTDOORS.includes(kind) ? 0.3 : 0.1)

// The one place an event is at, the same name first and then the closest. A beach OpenStreetMap
// has no name for is named after its suburb, so it never matches.
export function placeOf(event: Event, places: Place[]): Place | undefined {
  let best: { place: Place; same: boolean; km: number } | undefined
  for (const place of places) {
    if (place.unnamed) continue
    const km = distanceKm(event, place)
    if (km > reachKm(place.kind)) continue
    const match = nameMatch(event.venue, place)
    if (!match) continue
    const same = match === 'same'
    const better =
      !best || (same && !best.same) || (same === best.same && km < best.km)
    if (better) best = { place, same, km }
  }
  return best?.place
}

// About 500 m, further than either reach, so the places nowhere near are skipped before measuring
const NEARBY_DEGREES = 0.005

// The soonest of the events at each place, by the place's id
export function eventsAtPlaces(
  events: Event[],
  places: Place[],
): Map<string, Event> {
  const soonest = new Map<string, Event>()
  for (const event of events) {
    const nearby = places.filter(
      (place) =>
        Math.abs(place.lat - event.lat) < NEARBY_DEGREES &&
        Math.abs(place.lon - event.lon) < NEARBY_DEGREES,
    )
    const place = placeOf(event, nearby)
    if (!place) continue
    const kept = soonest.get(place.id)
    if (!kept || Date.parse(event.start) < Date.parse(kept.start)) {
      soonest.set(place.id, event)
    }
  }
  return soonest
}

// Later today, tonight from 6 pm, or the day it's on
function dayOf(start: Date, now: Date): string {
  const daysAhead = daysAheadOf(start, now)
  if (daysAhead > 0) return dayLabel(start, daysAhead)
  return start >= tonight(now).start ? 'tonight' : 'today'
}

// What's on, to start a sentence with, since the card's short "Kids" would read like the kids are
// what's there
const WHATS_ON: Record<EventType, string> = {
  'live music': 'Live music',
  comedy: 'Comedy',
  theatre: 'Theatre',
  dance: 'Dance',
  film: 'A film',
  festival: 'A festival',
  market: 'A market',
  food: 'Food and drink',
  exhibition: 'An exhibition',
  kids: 'Something for kids',
  sport: 'Sport',
  talk: 'A talk',
  tour: 'A tour',
  quiz: 'A quiz night',
}

// "Comedy here tonight, 8 pm", "A market here today", "Live music here now" or "A tour here Sat,
// 2 pm", all in Perth time. With no type it's "Something on", never a guess.
export function describeOnHere(event: Event, now: Date): string {
  const { type } = event
  const what =
    type && EVENT_TYPES.includes(type) ? WHATS_ON[type] : 'Something on'
  const start = new Date(event.start)
  if (start <= now) return `${what} here ${event.allDay ? 'today' : 'now'}`
  const day = dayOf(start, now)
  return event.allDay
    ? `${what} here ${day}`
    : `${what} here ${day}, ${clockLabel(start)}`
}
