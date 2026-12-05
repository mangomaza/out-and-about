import type { Kind, Place } from './place.ts'
import type { Mode } from './ranking.ts'

const KIND_LABELS: Record<Kind, string> = {
  park: 'Park',
  lookout: 'Lookout',
  beach: 'Beach',
  walk: 'Walking trail',
}

// A rough time from the straight-line distance, since real travel times need a routing API (ADR-006).
// Roads and paths wind, hence the 1.3.
const DETOUR = 1.3
const KM_PER_HOUR: Record<Mode, number> = { walk: 5, drive: 40 }

function minutesAway(km: number, mode: Mode): number {
  return Math.max(1, Math.round(((km * DETOUR) / KM_PER_HOUR[mode]) * 60))
}

function describeDistance(km: number): string {
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`
}

export function describePick(kind: Kind, km: number, mode: Mode): string {
  const minutes = minutesAway(km, mode)
  return `${KIND_LABELS[kind]} · ${describeDistance(km)} · ~${minutes} min ${mode}`
}

// Both links carry the place's position, never mine (ADR-007)
export function googleMapsUrl({ lat, lon }: Place): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
}

export function appleMapsUrl({ lat, lon, name }: Place): string {
  return `https://maps.apple.com/?ll=${lat},${lon}&q=${encodeURIComponent(name)}`
}
