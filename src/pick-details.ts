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
  event: 'Event',
}

export const kindLabel = (kind: Kind) => KIND_LABELS[kind]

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

const HERE_KM = 0.05

// "0.4 km · ~5 min walk · open till 10 pm" or "0.5 km · ~8 min walk · sunset 7:12 pm", without the
// kind, which the screen shows on its own
export function describePick(km: number, mode: Mode, note?: string): string {
  const distance =
    km < HERE_KM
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
// place with no suburb has nothing to narrow it down (ADR-007). An event searches for its venue,
// since that's where you're going and its own name won't be on a map.
function searchText(place: Place | Event): string | undefined {
  if ('venue' in place) {
    return place.venue ? `${place.venue}, Western Australia` : undefined
  }
  const { name, suburb, unnamed } = place
  return unnamed || !suburb
    ? undefined
    : `${name}, ${suburb}, Western Australia`
}

// Both links carry the place, never my position (ADR-007)
export function googleMapsUrl(place: Place | Event): string {
  const text = searchText(place)
  const query = text ? encodeURIComponent(text) : `${place.lat},${place.lon}`
  return `https://www.google.com/maps/search/?api=1&query=${query}`
}

// Apple's unified Maps URLs, from iOS 18.4. The search centres on the place, since without a
// centre it searches around wherever the phone is.
export function appleMapsUrl(place: Place | Event): string {
  const text = searchText(place)
  const at = `${place.lat},${place.lon}`
  return text
    ? `https://maps.apple.com/search?query=${encodeURIComponent(text)}&center=${at}`
    : `https://maps.apple.com/place?coordinate=${at}&name=${encodeURIComponent(place.name)}`
}

// Where a card and its Let's go take you. An event with a listing opens it, since you need to know
// what it is and when before you go, and anything else searches Google Maps for it.
export function openFor(pick: Place | Event): { href: string; opens: string } {
  return 'venue' in pick && pick.url
    ? { href: pick.url, opens: 'its listing' }
    : { href: googleMapsUrl(pick), opens: 'Google Maps' }
}

// What goes into the share sheet: the name, and the same link the card opens, so a place sends
// its maps search and an event its listing. Messages shows the name with the link's preview.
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
