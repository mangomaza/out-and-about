import {
  USUAL_HOURS,
  describeClosing,
  describeShut,
  describeTonight,
  describeWeekend,
  isDinnerTime,
  isOpenThisWeekend,
  isOpenTonight,
  minutesLeftOpen,
  perthWeekMinute,
} from './hours.ts'
import type { Event } from './event.ts'
import {
  isFree as isFreeEvent,
  isOnNowOrLaterToday,
  isOnThisWeekend,
  isOnTonight,
  isWeekendOver,
  soonestOfEach,
  tonight,
  weekendName,
} from './event-filters.ts'
import { FREE_ANY_TIME, type Place } from './place.ts'
import type { Conditions } from './ranking.ts'
import type { SunTimes } from './sun.ts'
import { isHot, isWet, type Forecast } from './weather.ts'

export type When = 'now' | 'tonight' | 'weekend'

export interface Switches {
  when: When
  freeOnly: boolean
}

// Long enough to get there and order something, so a café that shuts in ten minutes stays off the
// screen. A weekend opening needs the same time left once it's the weekend.
export const OPEN_FOR_AT_LEAST = 30

// Tonight is for planning an evening out, so a place needs to be open for an hour from some point
// in it, the same hour the after line wants (ADR-020, ADR-023)
export const OPEN_TONIGHT_FOR = 60

const MINUTE_MS = 60_000

// The moment the time of day and the weather rules look at. Tonight goes by the start of the
// evening, so it ranks the way Now would at 6 pm, or at now once it's past that (ADR-023).
const lookingAt = (when: When, now: Date) =>
  when === 'tonight' ? tonight(now).start : now

// Long enough to get to a beach or a lookout and see the sun go down (ADR-017)
const SUNSET_SOON = 90

// From an hour and a half before sunset until it's down, for Now, and for Tonight whenever the sun
// goes down during the evening, so in summer it's on from the afternoon. This weekend isn't about a
// time of day, so it never is.
export function isSunsetSoon(
  when: When,
  now: Date,
  { sunset }: SunTimes,
): boolean {
  if (when === 'weekend') return false
  if (when === 'tonight') {
    const { start, end } = tonight(now)
    return sunset > start && sunset < end
  }
  const minutesToGo = (sunset.getTime() - now.getTime()) / MINUTE_MS
  return minutesToGo > 0 && minutesToGo <= SUNSET_SOON
}

// One rule at a time, for Now and Tonight. Rain comes first, since a wet sunset isn't worth a trip
// to the beach, then the sunset, which outranks the heat at the end of a hot afternoon. Tonight
// never gets the heat, since its evening starts at 6 pm, when the heat rule stops.
// With no forecast for the hour it's the sunset or nothing, the same as before the weather came in
// (ADR-017, ADR-019, ADR-023).
export function conditionsFor(
  when: When,
  now: Date,
  sun: SunTimes,
  forecast?: Forecast,
): Conditions {
  if (when === 'weekend') return 'usual'
  const at = lookingAt(when, now)
  if (forecast && isWet(forecast, at)) return 'wet'
  if (isSunsetSoon(when, now, sun)) return 'sunset'
  if (isAfterDark(at, sun)) return 'dark'
  if (forecast && isHot(forecast, at)) return 'hot'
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

// Outdoor places and public art are free. A museum or gallery is when it's tagged fee=no, and the
// trim never marks a café, bar, restaurant, market or zoo as free.
export const isFree = (place: Place) =>
  FREE_ANY_TIME.includes(place.kind) || place.free === true

// Where in the week a switch looks from. From Sunday evening the weekend switch means next weekend,
// so every one of its openings counts, the same as looking from Monday morning. Tonight looks from
// the start of the evening.
const lookingFrom = (when: When, now: Date) =>
  when === 'weekend' && isWeekendOver(now)
    ? 0
    : perthWeekMinute(lookingAt(when, now))

// A place with no listed hours follows its usual window (ADR-062). A restaurant is for
// dinner, so Now leaves it out before 5 pm even when it's open for lunch, and Tonight starts after
// that anyway (ADR-034).
function isOn(place: Place, when: When, at: number): boolean {
  const hours = place.hours ?? USUAL_HOURS[place.kind]
  if (!hours)
    return FREE_ANY_TIME.includes(place.kind) || place.kind === 'event'
  if (when === 'now')
    return (
      (place.kind !== 'restaurant' || isDinnerTime(at)) &&
      minutesLeftOpen(hours, at) >= OPEN_FOR_AT_LEAST
    )
  if (when === 'tonight') return isOpenTonight(hours, at, OPEN_TONIGHT_FOR)
  return isOpenThisWeekend(hours, at, OPEN_FOR_AT_LEAST)
}

// After dark a walking trail goes for Now the way a shut café does, and parks, beaches and lookouts
// stay (ADR-017). It goes on a hot afternoon too, since an exposed bush track at 35° is no outing
// (ADR-019). Tonight goes by whether it's dark when the evening starts.
export function placesFor(
  places: Place[],
  { when, freeOnly }: Switches,
  now: Date,
  sun: SunTimes,
  conditions: Conditions = 'usual',
): Place[] {
  const at = lookingFrom(when, now)
  const trailsOut =
    when !== 'weekend' &&
    (isAfterDark(lookingAt(when, now), sun) || conditions === 'hot')
  return places.filter(
    (place) =>
      isOn(place, when, at) &&
      !(trailsOut && place.kind === 'walk') &&
      (!freeOnly || isFree(place)),
  )
}

const IS_ON: Record<When, (event: Event, now: Date) => boolean> = {
  now: isOnNowOrLaterToday,
  tonight: isOnTonight,
  weekend: isOnThisWeekend,
}

// Now is on now or later today, Tonight is on at some point this evening, and This weekend is on at
// some point of it that's still to come. A listing with more than one session that fits only shows
// its soonest.
export function eventsFor(
  events: Event[],
  { when, freeOnly }: Switches,
  now: Date,
): Event[] {
  const isOn = IS_ON[when]
  return soonestOfEach(
    events.filter(
      (event) => isOn(event, now) && (!freeOnly || isFreeEvent(event)),
    ),
  )
}

// "open till 10 pm" for Now, "till 9 pm" or "from 4 pm, till 2 am" for Tonight and "Sat 8 am to
// 4 pm" for This weekend, or "Hours not listed" for a usual window. The rounds only ever have open
// places, but the Saved view can have a shut one, which says so, "shut now, opens 7 am", "shut
// tonight" or "shut this weekend" (ADR-021).
export function describeOpening(
  place: Place,
  when: When,
  now: Date,
): string | undefined {
  if (!place.hours)
    return USUAL_HOURS[place.kind] ? 'Hours not listed' : undefined
  const at = lookingFrom(when, now)
  if (when === 'now') {
    return describeClosing(place.hours, at) ?? describeShut(place.hours, at)
  }
  if (when === 'tonight') {
    return (
      describeTonight(
        place.hours,
        perthWeekMinute(now),
        at,
        OPEN_TONIGHT_FOR,
      ) ?? 'shut tonight'
    )
  }
  return (
    describeWeekend(place.hours, at, OPEN_FOR_AT_LEAST) ??
    `shut ${weekendName(now).toLowerCase()}`
  )
}
