import type { Kind, Place } from './place.ts'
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

function minutesAway(km: number, mode: Mode): number {
  return Math.max(1, Math.round(((km * DETOUR) / KM_PER_HOUR[mode]) * 60))
}

// Rounding first, so 9.97 km reads 10 km and not 10.0 km
function describeDistance(km: number): string {
  const tenths = Math.round(km * 10) / 10
  return tenths < 10 ? `${tenths.toFixed(1)} km` : `${Math.round(km)} km`
}

const HERE_KM = 0.05

// "0.4 km · ~5 min walk · open till 10 pm", without the kind, which the screen shows on its own
export function describePick(km: number, mode: Mode, opening?: string): string {
  const distance =
    km < HERE_KM
      ? 'here'
      : `${describeDistance(km)} · ~${minutesAway(km, mode)} min ${mode}`
  return opening ? `${distance} · ${opening}` : distance
}

// "Cottesloe Beach, Cottesloe, Western Australia", spelt out since "WA" alone can find Washington
// state. An unnamed beach's name is made up from the suburb, so a search could land anywhere, and a
// place with no suburb has nothing to narrow it down (ADR-007).
function searchText({ name, suburb, unnamed }: Place): string | undefined {
  return unnamed || !suburb
    ? undefined
    : `${name}, ${suburb}, Western Australia`
}

// Both links carry the place, never my position (ADR-007)
export function googleMapsUrl(place: Place): string {
  const text = searchText(place)
  const query = text ? encodeURIComponent(text) : `${place.lat},${place.lon}`
  return `https://www.google.com/maps/search/?api=1&query=${query}`
}

// Apple's unified Maps URLs, from iOS 18.4. The search centres on the place, since without a
// centre it searches around wherever the phone is.
export function appleMapsUrl(place: Place): string {
  const text = searchText(place)
  const at = `${place.lat},${place.lon}`
  return text
    ? `https://maps.apple.com/search?query=${encodeURIComponent(text)}&center=${at}`
    : `https://maps.apple.com/place?coordinate=${at}&name=${encodeURIComponent(place.name)}`
}
