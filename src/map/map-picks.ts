import { roundsToDeal } from '../deal.ts'
import { deckOf } from '../deck.ts'
import type { Event } from '../event.ts'
import type { Place } from '../place.ts'
import { savedPicks } from '../saved.ts'

export type MapPick = Place | Event
export type MapList = 'picks' | 'saved' | 'shared'

export function mapPicks(
  list: MapList,
  choices: Parameters<typeof roundsToDeal>[0],
  data: Parameters<typeof roundsToDeal>[1],
  savedIds: ReadonlySet<string>,
  shared: MapPick[] | undefined,
): MapPick[] {
  if (list === 'shared') return shared ?? []
  if (list === 'saved') {
    return savedPicks(
      savedIds,
      data.places,
      data.events,
      data.here,
      choices.when,
      data.now,
    )
  }
  return deckOf(roundsToDeal(choices, data))
}
