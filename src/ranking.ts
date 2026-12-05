import { distanceKm, type LatLon } from './distance.ts'
import type { Kind, Place } from './place.ts'

export type Mode = 'walk' | 'drive'

const RANGE_KM: Record<Mode, number> = { walk: 2, drive: 15 }
const MIN_PICKS = 3
const MAX_OF_A_KIND = 2

interface Nearby {
  place: Place
  km: number
}

function nearbyPlaces(places: Place[], here: LatLon, mode: Mode): Nearby[] {
  return places
    .map((place) => ({ place, km: distanceKm(here, place) }))
    .filter(({ km }) => km <= RANGE_KM[mode])
    .sort((a, b) => a.km - b.km)
}

// Round n is the nth closest of each kind, starting over once the longest kind runs out
function oneOfEachKind(nearby: Nearby[], round: number): Nearby[] {
  const byKind = new Map<Kind, Nearby[]>()
  for (const candidate of nearby) {
    const group = byKind.get(candidate.place.kind) ?? []
    group.push(candidate)
    byKind.set(candidate.place.kind, group)
  }

  const groups = [...byKind.values()]
  const longest = Math.max(...groups.map((group) => group.length))
  const index = round % longest
  return groups
    .map((group) => group[index])
    .filter((pick) => pick !== undefined)
}

function topUp(picks: Nearby[], nearby: Nearby[]): Nearby[] {
  const topped = [...picks]
  for (const candidate of nearby) {
    if (topped.length >= MIN_PICKS) break
    const sameKind = topped.filter(
      (pick) => pick.place.kind === candidate.place.kind,
    )
    if (!topped.includes(candidate) && sameKind.length < MAX_OF_A_KIND) {
      topped.push(candidate)
    }
  }
  return topped
}

export function pickPlaces(
  places: Place[],
  here: LatLon,
  mode: Mode,
  round: number,
): Place[] {
  const nearby = nearbyPlaces(places, here, mode)
  if (nearby.length === 0) return []

  return topUp(oneOfEachKind(nearby, round), nearby)
    .sort((a, b) => a.km - b.km)
    .map(({ place }) => place)
}
