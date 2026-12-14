import type { LatLon } from './distance.ts'
import type { Event } from './event.ts'
import { startsLater } from './event-filters.ts'
import { inMood } from './mood.ts'
import type { Place } from './place.ts'
import { reachFor, roundsOf } from './ranking.ts'
import type { SunTimes } from './sun.ts'
import { conditionsFor, eventsFor, placesFor } from './switches.ts'
import type { Forecast } from './weather.ts'
import type { Choices } from './widen.ts'

export interface DealFrom {
  places: Place[]
  events: Event[]
  here: LatLon
  now: Date
  sun: SunTimes
  forecast: Forecast | undefined
}

// What the deck deals from for these choices (ADR-031), and what the Map tab pins (ADR-032). Places
// and events go round in the same rounds, since an event has a kind and a position too, and the deck
// is the rounds one after another. With a mood or With kids chosen, only their kinds go in.
export function roundsToDeal(
  wanted: Choices,
  { places, events, here, now, sun, forecast }: DealFrom,
): (Place | Event)[][] {
  const conditions = conditionsFor(wanted.when, now, sun, forecast)
  return roundsOf<Place | Event>(
    inMood(
      [
        ...placesFor(places, wanted, now, sun, conditions),
        ...eventsFor(events, wanted, now),
      ],
      wanted,
    ),
    here,
    reachFor(wanted),
    conditions,
    wanted.mood !== 'all',
    (pick) => wanted.when === 'now' && startsLater(pick, now),
  )
}
