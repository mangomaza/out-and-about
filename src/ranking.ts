import { distanceKm, type LatLon } from './distance.ts'
import { GROUPS, GROUP_OF, SUNSET_KINDS, type Kind } from './place.ts'

export type Mode = 'walk' | 'drive'

export const RANGE_KM: Record<Mode, number> = { walk: 2, drive: 15 }
const ROUND_SIZE = 4
const MAX_OF_A_KIND = 2

// A place or an event, since an event has a kind and a position too (ADR-013)
type Rankable = LatLon & { kind: Kind }

interface Nearby<T extends Rankable> {
  place: T
  km: number
}

function nearbyPlaces<T extends Rankable>(
  places: T[],
  here: LatLon,
  mode: Mode,
): Nearby<T>[] {
  return places
    .map((place) => ({ place, km: distanceKm(here, place) }))
    .filter(({ km }) => km <= RANGE_KM[mode])
    .sort((a, b) => a.km - b.km)
}

const closestFirst = (a: Nearby<Rankable>, b: Nearby<Rankable>) => a.km - b.km

const isSunsetSpot = ({ place }: Nearby<Rankable>) =>
  SUNSET_KINDS.includes(place.kind)

// Beaches and lookouts before parks and walks, each lot closest first
const sunsetSpotsFirst = (a: Nearby<Rankable>, b: Nearby<Rankable>) =>
  Number(isSunsetSpot(b)) - Number(isSunsetSpot(a)) || closestFirst(a, b)

// The group's kinds take turns, closest first within each turn, so the outdoors line goes park,
// beach, lookout, walk and round again rather than ten parks before the first beach. In the hour
// and a half before sunset the beaches and lookouts go first within each turn (ADR-017), so a park
// still gets its turn.
function groupLine<T extends Rankable>(
  nearby: Nearby<T>[],
  sunsetSoon: boolean,
): Nearby<T>[] {
  const byKind = new Map<Kind, Nearby<T>[]>()
  for (const candidate of nearby) {
    byKind.set(candidate.place.kind, [
      ...(byKind.get(candidate.place.kind) ?? []),
      candidate,
    ])
  }
  const kindLines = [...byKind.values()]
  const line: Nearby<T>[] = []
  for (let turn = 0; line.length < nearby.length; turn++) {
    const next = kindLines.flatMap((kindLine) => kindLine.slice(turn, turn + 1))
    line.push(...next.sort(sunsetSoon ? sunsetSpotsFirst : closestFirst))
  }
  return line
}

// One line per group, in the order rounds go round them (ADR-013)
function linesByGroup<T extends Rankable>(
  nearby: Nearby<T>[],
  sunsetSoon: boolean,
): Nearby<T>[][] {
  return GROUPS.map((group) =>
    groupLine(
      nearby.filter(({ place }) => GROUP_OF[place.kind] === group),
      sunsetSoon,
    ),
  )
}

// Goes round the groups taking the front of each line until it has 4, so every group in range gets
// a slot before any gets a second. A line whose front would be a third of its kind sits the rest
// of the round out. Everything it picks comes off its line, so a later round can't show it again.
function nextRound<T extends Rankable>(lines: Nearby<T>[][]): Nearby<T>[] {
  const picks: Nearby<T>[] = []
  const canTake = (line: Nearby<T>[]) =>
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

export function roundsOf<T extends Rankable>(
  places: T[],
  here: LatLon,
  mode: Mode,
  sunsetSoon = false,
): T[][] {
  const lines = linesByGroup(nearbyPlaces(places, here, mode), sunsetSoon)
  const rounds: T[][] = []
  while (lines.some((line) => line.length > 0)) {
    rounds.push(nextRound(lines).map(({ place }) => place))
  }
  return rounds
}

// Shuffle goes back to the first round after the last
export function pickPlaces<T extends Rankable>(
  places: T[],
  here: LatLon,
  mode: Mode,
  round: number,
  sunsetSoon = false,
): T[] {
  const rounds = roundsOf(places, here, mode, sunsetSoon)
  return rounds.length === 0 ? [] : rounds[round % rounds.length]
}
