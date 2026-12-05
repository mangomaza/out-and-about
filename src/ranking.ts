import { distanceKm, type LatLon } from './distance.ts'
import { GROUPS, GROUP_OF, type Kind, type Place } from './place.ts'

export type Mode = 'walk' | 'drive'

export const RANGE_KM: Record<Mode, number> = { walk: 2, drive: 15 }
const ROUND_SIZE = 4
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

// The group's kinds take turns, closest first within each turn, so the outdoors line goes park,
// beach, lookout, walk and round again rather than ten parks before the first beach
function groupLine(nearby: Nearby[]): Nearby[] {
  const byKind = new Map<Kind, Nearby[]>()
  for (const candidate of nearby) {
    byKind.set(candidate.place.kind, [
      ...(byKind.get(candidate.place.kind) ?? []),
      candidate,
    ])
  }
  const kindLines = [...byKind.values()]
  const line: Nearby[] = []
  for (let turn = 0; line.length < nearby.length; turn++) {
    const next = kindLines.flatMap((kindLine) => kindLine.slice(turn, turn + 1))
    line.push(...next.sort((a, b) => a.km - b.km))
  }
  return line
}

// One line per group, in the order rounds go round them (ADR-013)
function linesByGroup(nearby: Nearby[]): Nearby[][] {
  return GROUPS.map((group) =>
    groupLine(nearby.filter(({ place }) => GROUP_OF[place.kind] === group)),
  )
}

// Goes round the groups taking the front of each line until it has 4, so every group in range gets
// a slot before any gets a second. A line whose front would be a third of its kind sits the rest
// of the round out. Everything it picks comes off its line, so a later round can't show it again.
function nextRound(lines: Nearby[][]): Nearby[] {
  const picks: Nearby[] = []
  const canTake = (line: Nearby[]) =>
    line.length > 0 &&
    picks.filter(({ place }) => place.kind === line[0].place.kind).length <
      MAX_OF_A_KIND

  while (picks.length < ROUND_SIZE && lines.some(canTake)) {
    for (const line of lines) {
      if (picks.length < ROUND_SIZE && canTake(line)) {
        picks.push(...line.splice(0, 1))
      }
    }
  }
  return picks.sort((a, b) => a.km - b.km)
}

export function roundsOf(places: Place[], here: LatLon, mode: Mode): Place[][] {
  const lines = linesByGroup(nearbyPlaces(places, here, mode))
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
