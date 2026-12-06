import type { Event } from './event.ts'
import { listingOf, soonestOfEach } from './event-filters.ts'
import type { Place } from './place.ts'
import { eventsFor, type When } from './switches.ts'

// What a saved pick or a shared link holds on to. A place is its id, which comes from OpenStreetMap
// and stays put. An event is its listing rather than one session, the same way soonestOfEach groups
// them, since a show that's on every night is one thing to save or send (ADR-021, ADR-022).
export const keyOf = (pick: Place | Event): string =>
  'end' in pick ? listingOf(pick) : pick.id

// Until 7 Dec 2026 an event was saved and shared by its session's id, like
// "eventfinda:405297:2026-12-07T19:30", and a permit's split days had a second date on the end
const SESSION = /(:\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?)+$/
const withoutSession = (id: string) => id.replace(SESSION, '')

// Every session of the listing a key is for, ended or not. An old session id finds its listing
// through any session of it that's still in events.json, so a link from last week still opens.
export function sessionsOf(key: string, events: Event[]): Event[] {
  const listed = events.filter((event) => listingOf(event) === key)
  if (listed.length > 0 || !SESSION.test(key)) return listed
  const session = events.find(
    ({ id }) => withoutSession(id) === withoutSession(key),
  )
  return session ? sessionsOf(listingOf(session), events) : []
}

// The place, or the listing's soonest session that's on for the switch, or failing that its soonest
// one that hasn't ended, so a saved show reads "Sat 7:30 pm" on This weekend
export function pickFor(
  key: string,
  places: Place[],
  events: Event[],
  when: When,
  now: Date,
): Place | Event | undefined {
  const place = places.find(({ id }) => id === key)
  if (place) return place
  const current = sessionsOf(key, events).filter(
    ({ end }) => Date.parse(end) > now.getTime(),
  )
  return (
    eventsFor(current, { when, freeOnly: false }, now)[0] ??
    soonestOfEach(current)[0]
  )
}
