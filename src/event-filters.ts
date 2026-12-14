import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import {
  addDays,
  perthTime,
  startOfPerthDay,
  type PerthTime,
} from './perth-time.ts'
import { RANGE_KM, type Reach } from './ranking.ts'

// Something about to finish isn't worth heading to, so an event needs half an hour left, the
// same as a place's opening hours (OPEN_FOR_AT_LEAST in switches.ts). That also lets the next
// session of a show take over from one that's nearly done.
const ON_FOR_AT_LEAST_MS = 30 * 60 * 1000

function overlaps(event: Event, from: Date, until: Date): boolean {
  return (
    Date.parse(event.start) < until.getTime() &&
    Date.parse(event.end) - from.getTime() >= ON_FOR_AT_LEAST_MS
  )
}

// Under an hour away counts as now, so Now's deck leads with what you can head to straight away
// and something on at 4 pm waits under it (ADR-052)
const SOON_MS = 60 * 60 * 1000

export const startsLater = (
  pick: { kind: string; start?: string },
  now: Date,
): boolean =>
  pick.start !== undefined && Date.parse(pick.start) - now.getTime() > SOON_MS

// A comedy set, a circus or a tour that's already going is no good to turn up to. The sessions
// split cleanly by length, shows run 1 to 3 hours and markets and exhibitions 5 to 7, so one under
// four hours drops out a quarter of an hour after it starts. Day-only permits stay, and so do free
// ones, like carollers or a Christmas lights hub, which are things you wander in on.
const SHOW_UNDER_MS = 4 * 60 * 60 * 1000
const LATE_BY_AT_MOST_MS = 15 * 60 * 1000

function tooLateToJoin(event: Event, now: Date): boolean {
  const start = Date.parse(event.start)
  return (
    !event.allDay &&
    event.price !== 'free' &&
    Date.parse(event.end) - start < SHOW_UNDER_MS &&
    now.getTime() - start > LATE_BY_AT_MOST_MS
  )
}

// Before 5 am it's still last night. A listing that only gives its days counts as on from
// midnight, but a market or a programme on a permit hasn't started at 2 am, so it waits till then.
// It still counts late in the evening, since some, like SkyVista, run into the night.
const DAY_STARTS_HOUR = 5

const isSmallHours = (now: Date) => perthTime(now).hour < DAY_STARTS_HOUR

// Now means it's on right now or starts later today, Perth time
export function isOnNowOrLaterToday(event: Event, now: Date): boolean {
  return (
    overlaps(event, now, addDays(startOfPerthDay(now), 1)) &&
    !tooLateToJoin(event, now) &&
    !(event.allDay && isSmallHours(now))
  )
}

const SATURDAY = 6
// On a Sunday, the rest of the day is what Now already shows, and by the evening the weekend's
// done, so from 6 pm the weekend switch looks at the next one
const WEEKEND_OVER_AT_HOUR = 18

export function isWeekendOver(now: Date): boolean {
  const { weekday, hour } = perthTime(now)
  return weekday === 0 && hour >= WEEKEND_OVER_AT_HOUR
}

export const weekendName = (now: Date) =>
  isWeekendOver(now) ? 'Next weekend' : 'This weekend'

function daysToSaturday(time: PerthTime, now: Date): number {
  if (time.weekday !== 0) return SATURDAY - time.weekday
  // On a Sunday it's still this weekend, which started yesterday, until the evening
  return isWeekendOver(now) ? SATURDAY : -1
}

// The coming Saturday and Sunday, or the current ones on a weekend until Sunday evening
export function thisWeekend(now: Date): { start: Date; end: Date } {
  const start = addDays(
    startOfPerthDay(now),
    daysToSaturday(perthTime(now), now),
  )
  return { start, end: addDays(start, 2) }
}

// On at some point this weekend that hasn't already gone, so Saturday's events drop off on Sunday
export function isOnThisWeekend(event: Event, now: Date): boolean {
  const weekend = thisWeekend(now)
  const from = weekend.start > now ? weekend.start : now
  return overlaps(event, from, weekend.end) && !tooLateToJoin(event, now)
}

const HOUR_MS = 60 * 60 * 1000
const EVENING_FROM_HOUR = 18

// This evening in Perth, from 6 pm until midnight, or from now once it's past 6 (ADR-023)
export function tonight(now: Date): { start: Date; end: Date } {
  const midnight = startOfPerthDay(now)
  const evening = new Date(midnight.getTime() + EVENING_FROM_HOUR * HOUR_MS)
  return { start: now > evening ? now : evening, end: addDays(midnight, 1) }
}

// On at some point this evening, whether it starts in it or runs through it. A show that's
// already going still drops out by the real now, the same as for Now.
export function isOnTonight(event: Event, now: Date): boolean {
  const { start, end } = tonight(now)
  return overlaps(event, start, end) && !tooLateToJoin(event, now)
}

export function isInRange(event: Event, here: LatLon, reach: Reach): boolean {
  return distanceKm(here, event) <= RANGE_KM[reach]
}

// Not sure doesn't count, so Free only never sends anyone to something that charges
export function isFree(event: Event): boolean {
  return event.price === 'free'
}

// A show with a session every night is one listing, so it gets one card, and it's saved and shared
// as one too (src/pick-key.ts). City of Perth permits have no link, and the same name at the same
// venue is the same thing on another day.
export const listingOf = (event: Event) =>
  event.url ?? `${event.name} at ${event.venue}`

// Keeps the soonest session of each listing, in the order they came
export function soonestOfEach(events: Event[]): Event[] {
  const soonest = new Map<string, Event>()
  for (const event of events) {
    const kept = soonest.get(listingOf(event))
    if (!kept || Date.parse(event.start) < Date.parse(kept.start)) {
      soonest.set(listingOf(event), event)
    }
  }
  return events.filter((event) => soonest.get(listingOf(event)) === event)
}
