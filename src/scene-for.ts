import type { Event, EventType } from './event.ts'
import type { Kind, Place } from './place.ts'

export type SceneName = Kind | 'film' | 'music'

// Films and gigs are most of the events, so they get their own scenes, and a market or an
// exhibition borrows the place kind's. A quiz night is nearly always at a pub (ADR-051), so it
// borrows the bar's corner pub. Everything else gets the general one (ADR-034).
const EVENT_SCENES: Partial<Record<EventType, SceneName>> = {
  film: 'film',
  'live music': 'music',
  market: 'market',
  exhibition: 'gallery',
  quiz: 'bar',
}

export function sceneFor(pick: Place | Event): SceneName {
  if (!('venue' in pick)) return pick.kind
  return (pick.type && EVENT_SCENES[pick.type]) ?? 'event'
}
