import { distanceKm, type LatLon } from './distance.ts'
import {
  GROUPS,
  GROUP_OF,
  NO_ROOF,
  SUNSET_KINDS,
  type Group,
  type Kind,
  type Place,
} from './place.ts'

export type Mode = 'walk' | 'drive'

// What the time of day and the weather do to the order, for Now only. One at a time, and
// conditionsFor in switches.ts picks which (ADR-017, ADR-019, ADR-041).
export type Conditions = 'usual' | 'sunset' | 'wet' | 'dark' | 'hot'

export type Reach = Mode | 'long drive'
export const RANGE_KM: Record<Reach, number> = {
  walk: 2,
  drive: 15,
  'long drive': 25,
}

// Try 25 km changes how far Drive looks, but directions and minutes still use Drive (ADR-065).
export interface TravelChoice {
  mode: Mode
  extendedDrive?: boolean
}

export const reachFor = ({ mode, extendedDrive }: TravelChoice): Reach =>
  mode === 'drive' && extendedDrive ? 'long drive' : mode

export const ROUND_SIZE = 4
const MAX_OF_A_KIND = 2

// A place or an event, since an event has a kind and a position too (ADR-013)
type Rankable = LatLon & Pick<Place, 'kind' | 'hours'> & { start?: string }

interface Nearby<T extends Rankable> {
  place: T
  km: number
}

function nearbyPlaces<T extends Rankable>(
  places: T[],
  here: LatLon,
  reach: Reach,
): Nearby<T>[] {
  return places
    .map((place) => ({ place, km: distanceKm(here, place) }))
    .filter(({ km }) => km <= RANGE_KM[reach])
    .sort((a, b) => a.km - b.km)
}

type Order = (a: Nearby<Rankable>, b: Nearby<Rankable>) => number

const closestFirst: Order = (a, b) => a.km - b.km

const isSunsetSpot = ({ place }: Nearby<Rankable>) =>
  SUNSET_KINDS.includes(place.kind)

// Beaches and lookouts before everything else, each lot closest first, for the hour and a half
// before sunset (ADR-017)
const sunsetSpotsFirst: Order = (a, b) =>
  Number(isSunsetSpot(b)) - Number(isSunsetSpot(a)) || closestFirst(a, b)

const isOutdoors = ({ place }: Nearby<Rankable>) => NO_ROOF.includes(place.kind)

// When rain's likely or it's dark, the outdoor places, public art, the zoo and markets go under
// everything with a roof. Events stay where they'd be, since there's no knowing if they're inside
// (ADR-019, ADR-034, ADR-041).
const outdoorsLast: Order = (a, b) =>
  Number(isOutdoors(a)) - Number(isOutdoors(b)) || closestFirst(a, b)

const AIR_CONDITIONED: readonly Kind[] = ['museum', 'gallery', 'aquarium']

// On a 35° day the beach goes first, then the air conditioned museums, galleries and aquarium
// (ADR-019)
export function heatRank(kind: Kind): number {
  if (kind === 'beach') return 0
  return AIR_CONDITIONED.includes(kind) ? 1 : 2
}
const coolestFirst: Order = (a, b) =>
  heatRank(a.place.kind) - heatRank(b.place.kind) || closestFirst(a, b)

const ORDERS: Record<Conditions, Order> = {
  usual: closestFirst,
  sunset: sunsetSpotsFirst,
  wet: outdoorsLast,
  dark: outdoorsLast,
  hot: coolestFirst,
}

// In the rain or the dark the outdoors line goes after food and drink and culture, so a spare slot
// goes to a café before a second park. Events stay last.
const ROOF_FIRST_GROUPS: readonly Group[] = [
  'food and drink',
  'culture',
  'outdoors',
  'events',
]

// The group's kinds take turns, closest first within each turn, so the outdoors line goes park,
// beach, lookout, walk and round again rather than ten parks before the first beach. In the hour
// and a half before sunset the beaches and lookouts go first within each turn (ADR-017), and so do
// the beaches on a hot day (ADR-019), so a park still gets its turn.
function groupLine<T extends Rankable>(
  nearby: Nearby<T>[],
  order: Order,
): Nearby<T>[] {
  const byKind = new Map<Kind, Nearby<T>[]>()
  for (const candidate of nearby) {
    const kind = candidate.place.kind
    const line = byKind.get(kind) ?? []
    line.push(candidate)
    byKind.set(kind, line)
  }
  const kindLines = [...byKind.values()]
  // Already closest first. Keep that order within each set (ADR-062).
  for (const line of kindLines) {
    line.sort((a, b) => Number(!!b.place.hours) - Number(!!a.place.hours))
  }
  const line: Nearby<T>[] = []
  for (let turn = 0; line.length < nearby.length; turn++) {
    const next = kindLines.flatMap((kindLine) => kindLine.slice(turn, turn + 1))
    line.push(...next.sort(order))
  }
  return line
}

// One line per group, in the order rounds go round them (ADR-013)
function linesByGroup<T extends Rankable>(
  nearby: Nearby<T>[],
  order: Order,
  groups: readonly Group[],
): Nearby<T>[][] {
  return groups.map((group) =>
    groupLine(
      nearby.filter(({ place }) => GROUP_OF[place.kind] === group),
      order,
    ),
  )
}

// Goes round the groups taking the front of each line until it has 4, so every group in range gets
// a slot before any gets a second. A line whose front would be a third of its kind sits the rest
// of the round out. Everything it picks comes off its line, so a later round can't show it again.
// The round shows in the same order as the lines, so before sunset or on a hot day the beach is the
// top card. With one mood chosen, like What's on, there can be only one kind to show,
// so the round fills up past two of it rather than coming up short (ADR-021).
function nextRound<T extends Rankable>(
  lines: Nearby<T>[][],
  order: Order,
  fillUp: boolean,
): Nearby<T>[] {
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
  for (const line of fillUp ? lines : []) {
    picks.push(...line.splice(0, ROUND_SIZE - picks.length))
  }
  // Sort the slots as before, but fill each kind's slots in the order it
  // earned them. Otherwise a closer café could jump back ahead of a listed one.
  return [...picks].sort(order).map(({ place }) => {
    const index = picks.findIndex((pick) => pick.place.kind === place.kind)
    return picks.splice(index, 1)[0]
  })
}

export function roundsOf<T extends Rankable>(
  places: T[],
  here: LatLon,
  reach: Reach,
  conditions: Conditions = 'usual',
  oneGroup = false,
  isLater: (pick: Rankable) => boolean = () => false,
): T[][] {
  // What starts later goes under everything else, in its group's line and in each round (ADR-052)
  const order: Order = (a, b) =>
    Number(isLater(a.place)) - Number(isLater(b.place)) ||
    ORDERS[conditions](a, b)
  const groups =
    ORDERS[conditions] === outdoorsLast ? ROOF_FIRST_GROUPS : GROUPS
  const nearby = nearbyPlaces(places, here, reach).sort(order)
  const lines = linesByGroup(nearby, order, groups)
  const rounds: T[][] = []
  while (lines.some((line) => line.length > 0)) {
    rounds.push(nextRound(lines, order, oneGroup).map(({ place }) => place))
  }
  return rounds
}

// One round at a time, going back to the first after the last, the way Shuffle used to. The tests
// look at the rounds through it.
export function pickPlaces<T extends Rankable>(
  places: T[],
  here: LatLon,
  mode: Mode,
  round: number,
  conditions: Conditions = 'usual',
): T[] {
  const rounds = roundsOf(places, here, mode, conditions)
  return rounds.length === 0 ? [] : rounds[round % rounds.length]
}
