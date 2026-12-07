import { weekendName } from './event-filters.ts'
import type { Mode } from './ranking.ts'
import type { Switches } from './switches.ts'

const MODE_WORDS: Record<Mode, string> = { walk: 'Walking', drive: 'Driving' }

// The one line under where and when that sums up the switches, "Walking · Now · Any price" or
// "Driving · Next weekend · Free only", and opens the sheet they're in (ADR-031). It's the parts, so
// the dots can be hidden from VoiceOver and it hears a pause instead.
export function describeSwitches(
  { mode, when, freeOnly }: Switches & { mode: Mode },
  now: Date,
): string[] {
  const time =
    when === 'now' ? 'Now' : when === 'tonight' ? 'Tonight' : weekendName(now)
  return [MODE_WORDS[mode], time, freeOnly ? 'Free only' : 'Any price']
}
