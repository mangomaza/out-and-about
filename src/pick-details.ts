import type { Event } from './event.ts'
import { clockLabel } from './perth-time.ts'
import { SUNSET_KINDS, type Kind, type Photo, type Place } from './place.ts'
import type { Mode } from './ranking.ts'

const KIND_LABELS: Record<Kind, string> = {
  park: 'Park',
  lookout: 'Lookout',
  beach: 'Beach',
  walk: 'Walking trail',
  cafe: 'Café',
  dessert: 'Ice cream',
  bar: 'Bar',
  museum: 'Museum',
  gallery: 'Gallery',
  restaurant: 'Restaurant',
  market: 'Market',
  art: 'Public art',
  zoo: 'Zoo',
  aquarium: 'Aquarium',
  event: 'Event',
}

export const kindLabel = (kind: Kind) => KIND_LABELS[kind]

// A place's label is its kind, or what it serves when it says, like "Bubble tea" for a sweet treat
// that isn't ice cream (ADR-039) or "Thai" (ADR-034), and a pub's is Pub (ADR-003)
export const placeLabel = ({
  kind,
  treat,
  cuisine,
  pub,
}: Pick<Place, 'kind' | 'treat' | 'cuisine' | 'pub'>) => {
  if (pub) return 'Pub'
  const serves = cuisine ?? treat
  return serves ? serves[0].toUpperCase() + serves.slice(1) : kindLabel(kind)
}

// A rough time from the straight-line distance, since real travel times need a routing API (ADR-006).
// Roads and paths wind, hence the 1.3.
const DETOUR = 1.3
const KM_PER_HOUR: Record<Mode, number> = { walk: 5, drive: 40 }

export function minutesAway(km: number, mode: Mode): number {
  return Math.max(1, Math.round(((km * DETOUR) / KM_PER_HOUR[mode]) * 60))
}

// Rounding first, so 9.97 km reads 10 km and not 10.0 km
export function describeDistance(km: number): string {
  const tenths = Math.round(km * 10) / 10
  return tenths < 10 ? `${tenths.toFixed(1)} km` : `${Math.round(km)} km`
}

// Under 50 m you're standing in it, so a place or an event says "here" rather than "0.0 km"
export const isHere = (km: number) => km < 0.05

// "0.4 km · ~5 min walk · open till 10 pm" or "0.5 km · ~8 min walk · sunset 7:12 pm", without the
// kind, which the screen shows on its own
export function describePick(km: number, mode: Mode, note?: string): string {
  const distance = isHere(km)
    ? 'here'
    : `${describeDistance(km)} · ~${minutesAway(km, mode)} min ${mode}`
  return note ? `${distance} · ${note}` : distance
}

// "sunset 7:12 pm" on a beach or a lookout, when the sunset's coming up (ADR-017)
export function describeSunset(
  kind: Kind,
  sunset: Date | undefined,
): string | undefined {
  return sunset && SUNSET_KINDS.includes(kind)
    ? `sunset ${clockLabel(sunset)}`
    : undefined
}

// "Cottesloe Beach, Cottesloe, Western Australia", spelt out since "WA" alone can find Washington
// state. An unnamed beach's name is made up from the suburb, so a search could land anywhere, and a
// place with no suburb has nothing to narrow it down (ADR-007). A walking trail with a start goes
// there, since a search for a trail can land anywhere along it (ADR-027). An event searches for its
// venue, since that's where you're going and its own name won't be on a map.
function searchText(place: Place | Event): string | undefined {
  if ('venue' in place) {
    return place.venue ? `${place.venue}, Western Australia` : undefined
  }
  const { name, suburb, unnamed, walk } = place
  return unnamed || !suburb || walk
    ? undefined
    : `${name}, ${suburb}, Western Australia`
}

// Where a link that goes by position puts its pin
function pinOf(place: Place | Event): string {
  const [lat, lon] =
    'walk' in place && place.walk ? place.walk.start : [place.lat, place.lon]
  return `${lat},${lon}`
}

// The search text, or the pin when a search could land anywhere
function destination(place: Place | Event): string {
  const text = searchText(place)
  return text ? encodeURIComponent(text) : pinOf(place)
}

// Every link carries the place, never my position (ADR-007). A search is what gets shared, since it's
// the place itself and not a way there from wherever I was.
export function googleMapsUrl(place: Place | Event): string {
  return `https://www.google.com/maps/search/?api=1&query=${destination(place)}`
}

// How you're getting there: the Walk and Drive switch, or a train or a bus
export type Travel = Mode | 'transit'

const GOOGLE_TRAVEL: Record<Travel, string> = {
  walk: 'walking',
  drive: 'driving',
  transit: 'transit',
}

const APPLE_TRAVEL: Record<Travel, string> = {
  walk: 'w',
  drive: 'd',
  transit: 'r',
}

// Directions leave the start out, so the maps app starts from wherever the phone is and the link
// still never carries my position (ADR-007)
export function googleDirectionsUrl(
  place: Place | Event,
  travel: Travel,
): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${destination(place)}&travelmode=${GOOGLE_TRAVEL[travel]}`
}

// Apple's older daddr links, since they work on every iPhone and the newer ones need iOS 18.4
export function appleDirectionsUrl(
  place: Place | Event,
  travel: Travel,
): string {
  return `https://maps.apple.com/?daddr=${destination(place)}&dirflg=${APPLE_TRAVEL[travel]}`
}

// What Share sends, the event's listing or a search for the place
export function shareUrlFor(pick: Place | Event): string {
  return 'venue' in pick && pick.url ? pick.url : googleMapsUrl(pick)
}

// Where a card and its Let's go take you. An event with a listing opens it, since you need to know
// what it is and when before you go. Anything else gets directions the way the Walk and Drive switch
// says, and an event to its venue.
export function openFor(
  pick: Place | Event,
  mode: Mode,
): { href: string; opens: string } {
  return 'venue' in pick && pick.url
    ? { href: pick.url, opens: 'its listing' }
    : { href: googleDirectionsUrl(pick, mode), opens: 'Google Maps' }
}

// What goes into the share sheet: the name and its link from shareUrlFor. Messages shows the name
// with the link's preview.
export function shareData(name: string, url: string): ShareData {
  return { title: name, text: name, url }
}

// Plain text, or a link
export type CreditPart = string | { text: string; href: string }

// "Photo: J Smith, CC BY-SA 4.0, colours changed", with the name opening the photo's Commons page
// and the licence its deed. Only public domain and CC0 photos come without an author, so then it's
// "Photo: Public domain, colours changed", which opens the Commons page when there's no deed to open
// (ADR-011). The soft grade over every photo makes it a changed photo, which CC BY and BY-SA want
// the credit to say (ADR-031).
export function photoCredit({
  author,
  licence,
  licenceUrl,
  source,
}: Photo): CreditPart[] {
  const licenceLink = { text: licence, href: licenceUrl ?? source }
  const changed = ', colours changed'
  return author
    ? ['Photo: ', { text: author, href: source }, ', ', licenceLink, changed]
    : ['Photo: ', licenceLink, changed]
}

// iPhones and most phones have a share sheet. Where there isn't one, there's no button.
export const canShare =
  typeof navigator !== 'undefined' && typeof navigator.share === 'function'
