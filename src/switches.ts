import {
  describeClosing,
  describeShut,
  describeWeekend,
  isOpenThisWeekend,
  minutesLeftOpen,
  perthWeekMinute,
} from './hours.ts'
import type { Event } from './event.ts'
import {
  isFree as isFreeEvent,
  isOnNowOrLaterToday,
  isOnThisWeekend,
  isWeekendOver,
  soonestOfEach,
  weekendName,
} from './event-filters.ts'
import { GROUP_OF, type Place } from './place.ts'
import type { Conditions } from './ranking.ts'
import type { SunTimes } from './sun.ts'
import { isHot, isWet, type Forecast } from './weather.ts'

export type When = 'now' | 'weekend'

export interface Switches {
  when: When
  freeOnly: boolean
}

// Long enough to get there and order something, so a café that shuts in ten minutes stays off the
// screen. A weekend opening needs the same time left once it's the weekend.
export const OPEN_FOR_AT_LEAST = 30

const MINUTE_MS = 60_000

// Long enough to get to a beach or a lookout and see the sun go down (ADR-017)
const SUNSET_SOON = 90

// From an hour and a half before sunset until it's down, for Now. This weekend isn't about a time
// of day, so it never is.
export function isSunsetSoon(
  when: When,
  now: Date,
  { sunset }: SunTimes,
): boolean {
  const minutesToGo = (sunset.getTime() - now.getTime()) / MINUTE_MS
  return when === 'now' && minutesToGo > 0 && minutesToGo <= SUNSET_SOON
}

// One rule at a time, and only for Now. Rain comes first, since a wet sunset isn't worth a trip to
// the beach, then the sunset, which outranks the heat at the end of a hot afternoon.
// With no forecast for the hour it's the sunset or nothing, the same as before the weather came in
// (ADR-017, ADR-019).
export function conditionsFor(
  when: When,
  now: Date,
  sun: SunTimes,
  forecast?: Forecast,
): Conditions {
  if (when !== 'now') return 'usual'
  if (forecast && isWet(forecast, now)) return 'wet'
  if (isSunsetSoon(when, now, sun)) return 'sunset'
  if (forecast && isHot(forecast, now)) return 'hot'
  return 'usual'
}

// About when it's too dark to see a bush trail without a torch (ADR-017)
const DARK_AFTER_SUNSET = 30

// From half an hour after sunset until sunrise. The sun times are for the day now falls in, so after
// midnight it's dark until that morning's sunrise.
function isAfterDark(now: Date, { sunrise, sunset }: SunTimes): boolean {
  return (
    now.getTime() < sunrise.getTime() ||
    now.getTime() >= sunset.getTime() + DARK_AFTER_SUNSET * MINUTE_MS
  )
}

// Outdoor places are free. A museum or gallery is when it's tagged fee=no, and the trim never
// marks a café, ice cream shop or bar as free.
export const isFree = (place: Place) =>
  GROUP_OF[place.kind] === 'outdoors' || place.free === true

// Where in the week a switch looks from. From Sunday evening the weekend switch means next weekend,
// so every one of its openings counts, the same as looking from Monday morning.
const lookingFrom = (when: When, now: Date) =>
  when === 'weekend' && isWeekendOver(now) ? 0 : perthWeekMinute(now)

// A place with no hours is an outdoor one, which is always there
function isOn(place: Place, when: When, at: number): boolean {
  if (!place.hours) return true
  return when === 'now'
    ? minutesLeftOpen(place.hours, at) >= OPEN_FOR_AT_LEAST
    : isOpenThisWeekend(place.hours, at, OPEN_FOR_AT_LEAST)
}

// After dark a walking trail goes for Now the way a shut café does, and parks, beaches and lookouts
// stay (ADR-017). It goes on a hot afternoon too, since an exposed bush track at 35° is no outing
// (ADR-019).
export function placesFor(
  places: Place[],
  { when, freeOnly }: Switches,
  now: Date,
  sun: SunTimes,
  conditions: Conditions = 'usual',
): Place[] {
  const at = lookingFrom(when, now)
  const trailsOut =
    when === 'now' && (isAfterDark(now, sun) || conditions === 'hot')
  return places.filter(
    (place) =>
      isOn(place, when, at) &&
      !(trailsOut && place.kind === 'walk') &&
      (!freeOnly || isFree(place)),
  )
}

// Now is on now or later today, and This weekend is on at some point of it that's still to come.
// A listing with more than one session that fits only shows its soonest.
export function eventsFor(
  events: Event[],
  { when, freeOnly }: Switches,
  now: Date,
): Event[] {
  const isOn = when === 'now' ? isOnNowOrLaterToday : isOnThisWeekend
  return soonestOfEach(
    events.filter(
      (event) => isOn(event, now) && (!freeOnly || isFreeEvent(event)),
    ),
  )
}

// "open till 10 pm" for Now and "Sat 8 am to 4 pm" for This weekend, or nothing for a place
// without hours. The rounds only ever have open places, but the Saved view can have a shut one,
// which says so, "shut now, opens 7 am" or "shut this weekend" (ADR-021).
export function describeOpening(
  place: Place,
  when: When,
  now: Date,
): string | undefined {
  if (!place.hours) return undefined
  const at = lookingFrom(when, now)
  return when === 'now'
    ? (describeClosing(place.hours, at) ?? describeShut(place.hours, at))
    : (describeWeekend(place.hours, at, OPEN_FOR_AT_LEAST) ??
        `shut ${weekendName(now).toLowerCase()}`)
}
