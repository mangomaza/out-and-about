import { clockLabel } from './perth-time.ts'
import { GROUP_OF, SUNSET_KINDS, type Kind } from './place.ts'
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

function hotOrder(kinds: Kind[]): string | undefined {
  const ranks = new Set(kinds.map(heatRank))
  if (ranks.size < 2) return undefined
  if (!ranks.has(0)) return "It's a hot one, so museums and galleries go first"
  return ranks.has(1)
    ? "It's a hot one, so the beach goes first, then museums and galleries"
    : "It's a hot one, so the beach goes first"
}

export function describeOrder(
  kinds: Kind[],
  conditions: Conditions,
  round: number,
  sunset?: Date,
): string {
  const usual = usualOrder(kinds, round)
  const isOutdoors = (kind: Kind) => GROUP_OF[kind] === 'outdoors'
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
  if (conditions === 'hot') return hotOrder(kinds) ?? usual
  return usual
}
