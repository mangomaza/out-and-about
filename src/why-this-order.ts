import { clockLabel } from './perth-time.ts'
import { NO_ROOF, SUNSET_KINDS, type Kind } from './place.ts'
import { heatRank, type Conditions } from './ranking.ts'

// One plain line above the picks on why they're in this order, from what the ranking did to this
// round. Sunset, rain or heat only gets a mention when it put something up top in this round, so
// the line never claims an order the cards don't show (ADR-017, ADR-019).

// Each round is closest first. The first takes the closest of each kind in turn, and the next ones
// carry on down each kind's line (ADR-013).
function usualOrder(kinds: Kind[], round: number): string {
  if (new Set(kinds).size === 1) {
    return round === 0 ? 'Closest first' : 'The next closest'
  }
  return round === 0
    ? 'A mix of kinds, closest first'
    : 'The next of each kind, closest first'
}

// What the heat put up top, one or more of each, so the line names what's really there
const COOL_NAMES: Partial<Record<Kind, [one: string, more: string]>> = {
  beach: ['the beach', 'beaches'],
  museum: ['the museum', 'museums'],
  gallery: ['the gallery', 'galleries'],
  aquarium: ['the aquarium', 'aquariums'],
}

const atRank = (kinds: Kind[], rank: number) =>
  kinds.filter((kind) => heatRank(kind) === rank)

// "the beach", "museums" or "the museum and the aquarium"
function namesOf(kinds: Kind[]): string {
  return Object.entries(COOL_NAMES)
    .flatMap(([kind, [one, more]]) => {
      const count = kinds.filter((each) => each === kind).length
      if (count === 0) return []
      return [count === 1 ? one : more]
    })
    .join(' and ')
}

function hotOrder(kinds: Kind[]): string | undefined {
  if (new Set(kinds.map(heatRank)).size < 2) return undefined
  const [first, then] = [0, 1]
    .map((rank) => atRank(kinds, rank))
    .filter((ranked) => ranked.length > 0)
  const goes = first.length === 1 ? 'goes' : 'go'
  const top = `It's a hot one, so ${namesOf(first)} ${goes} first`
  return then ? `${top}, then ${namesOf(then)}` : top
}

export function describeOrder(
  kinds: Kind[],
  conditions: Conditions,
  round: number,
  sunset?: Date,
): string {
  const usual = usualOrder(kinds, round)
  const isOutdoors = (kind: Kind) => NO_ROOF.includes(kind)
  if (
    conditions === 'sunset' &&
    sunset &&
    kinds.some((kind) => SUNSET_KINDS.includes(kind))
  ) {
    return `Closest first, with sunset spots up top since the sun sets at ${clockLabel(sunset)}`
  }
  if (
    conditions === 'wet' &&
    kinds.some(isOutdoors) &&
    !kinds.every(isOutdoors)
  ) {
    return "Rain's likely, so outdoor spots go last"
  }
  if (
    conditions === 'dark' &&
    kinds.some(isOutdoors) &&
    !kinds.every(isOutdoors)
  ) {
    return "It's dark, so outdoor spots go last"
  }
  if (conditions === 'hot') return hotOrder(kinds) ?? usual
  return usual
}
