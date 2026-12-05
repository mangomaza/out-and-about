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

// One line per kind, closest first
function linesByKind(nearby: Nearby[]): Nearby[][] {
  const lines = new Map<Kind, Nearby[]>()
  for (const candidate of nearby) {
    const line = lines.get(candidate.place.kind) ?? []
    line.push(candidate)
    lines.set(candidate.place.kind, line)
  }
  return [...lines.values()]
}

// Takes the front of every line, then tops up from the fronts with at most 2 of a kind.
// Everything it picks comes off its line, so a later round can't show it again.
function nextRound(lines: Nearby[][]): Nearby[] {
  const picks = lines
    .filter((line) => line.length > 0)
    .map((line) => line.shift() as Nearby)

  while (picks.length < MIN_PICKS) {
    const open = lines.filter(
      (line) =>
        line.length > 0 &&
        picks.filter((pick) => pick.place.kind === line[0].place.kind).length <
          MAX_OF_A_KIND,
    )
    if (open.length === 0) break
    const closest = open.reduce((best, line) =>
      line[0].km < best[0].km ? line : best,
    )
    picks.push(closest.shift() as Nearby)
  }
  return picks.sort((a, b) => a.km - b.km)
}

export function roundsOf(places: Place[], here: LatLon, mode: Mode): Place[][] {
  const lines = linesByKind(nearbyPlaces(places, here, mode))
  const rounds: Place[][] = []
  while (lines.some((line) => line.length > 0)) {
    rounds.push(nextRound(lines).map(({ place }) => place))
  }
  return rounds
}

// Shuffle goes back to the first round after the last
export function pickPlaces(
  places: Place[],
  here: LatLon,
  mode: Mode,
  round: number,
): Place[] {
  const rounds = roundsOf(places, here, mode)
  return rounds.length === 0 ? [] : rounds[round % rounds.length]
}
