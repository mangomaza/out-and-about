import { weekendName } from './event-filters.ts'
import { reachFor, type Reach, type TravelChoice } from './ranking.ts'
import type { Switches } from './switches.ts'

const MODE_WORDS: Record<Reach, string> = {
  walk: 'Walking',
  drive: 'Driving',
  'long drive': 'Driving 25 km',
}

// The one line under the suburb and weather that sums up the switches, "Walking · Now · Any price" or
// "Driving · Next weekend · Free only", and opens the sheet they're in (ADR-031). It's the parts, so
// the dots can be hidden from VoiceOver and it hears a pause instead.
export function describeSwitches(
  choices: Switches & TravelChoice & { withKids?: boolean },
  now: Date,
  saved = false,
): string[] {
  const { when, freeOnly, withKids } = choices
  const time =
    when === 'now' ? 'Now' : when === 'tonight' ? 'Tonight' : weekendName(now)
  const parts = [MODE_WORDS[reachFor(choices)], time]
  if (saved) return parts
  parts.push(freeOnly ? 'Free only' : 'Any price')
  if (withKids) parts.push('With kids')
  return parts
}
