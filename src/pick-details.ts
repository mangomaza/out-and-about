import type { Kind, Place } from './place.ts'
import type { Mode } from './ranking.ts'

const KIND_LABELS: Record<Kind, string> = {
  park: 'Park',
  lookout: 'Lookout',
  beach: 'Beach',
  walk: 'Walking trail',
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

// "0.4 km · ~5 min walk", without the kind, which the screen shows on its own
export function describePick(km: number, mode: Mode): string {
  if (km < HERE_KM) return 'here'
  return `${describeDistance(km)} · ~${minutesAway(km, mode)} min ${mode}`
}

// Both links carry the place's position, never mine (ADR-007)
export function googleMapsUrl({ lat, lon }: Place): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
}

export function appleMapsUrl({ lat, lon, name }: Place): string {
  return `https://maps.apple.com/?ll=${lat},${lon}&q=${encodeURIComponent(name)}`
}
