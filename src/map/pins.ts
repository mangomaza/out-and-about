import type { LatLon } from '../distance.ts'
import { distanceKm } from '../distance.ts'
import type { Event } from '../event.ts'
import { describeEvent, eventLabel } from '../event-details.ts'
import {
  describePick,
  googleDirectionsUrl,
  kindLabel,
  openFor,
} from '../pick-details.ts'
import type { Kind, Place } from '../place.ts'
import type { Mode } from '../ranking.ts'
import { describeOpening, type When } from '../switches.ts'

// The --kind-* token each kind's label is drawn in, the same as on its card
const KIND_COLOURS: Record<Kind, string> = {
  park: 'park',
  walk: 'walk',
  lookout: 'lookout',
  beach: 'beach',
  cafe: 'food',
  dessert: 'food',
  bar: 'food',
  museum: 'culture',
  gallery: 'culture',
  art: 'culture',
  zoo: 'culture',
  aquarium: 'culture',
  restaurant: 'food',
  market: 'event',
  event: 'event',
}

export interface PinText {
  label: string
  detail: string
  // Where Let's go takes you and what it opens, the same as the deck's Let's go
  href: string
  opens: string
  // Google Maps' train and bus directions, like the deck card's Train or bus
  transit: string
  colour: string
}

// What the card over a tapped pin says, like "Park" and "0.7 km · ~11 min walk", or for an event
// its price and when it's on. Let's go is openFor's, so an event with a listing opens it and
// anything else gets walking or driving directions by the switch.
export function describePin(
  pick: Place | Event,
  here: LatLon,
  mode: Mode,
  when: When,
  now: Date,
): PinText {
  const km = distanceKm(here, pick)
  const links = {
    ...openFor(pick, mode),
    transit: googleDirectionsUrl(pick, 'transit'),
    colour: `var(--kind-${KIND_COLOURS[pick.kind]})`,
  }
  if ('venue' in pick) {
    return {
      label: eventLabel(pick),
      detail: describeEvent(pick, km, now),
      ...links,
    }
  }
  return {
    label: kindLabel(pick.kind),
    detail: describePick(km, mode, describeOpening(pick, when, now)),
    ...links,
  }
}

const KM_PER_DEGREE = 111.32

// West, south, east and north of a square that takes in everything within km of here, so the map
// opens showing the whole walk or drive
export function rangeBounds(
  { lat, lon }: LatLon,
  km: number,
): [[number, number], [number, number]] {
  const latChange = km / KM_PER_DEGREE
  const lonChange = km / (KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180))
  return [
    [lon - lonChange, lat - latChange],
    [lon + lonChange, lat + latChange],
  ]
}
