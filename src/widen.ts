import { weekendName } from './event-filters.ts'
import { RANGE_KM, type Mode } from './ranking.ts'
import type { Show } from './show.ts'
import type { Switches, When } from './switches.ts'

// Everything the switches at the top decide
export interface Choices extends Switches {
  mode: Mode
  show: Show
}

export type Widening = 'drive' | 'all kinds' | 'weekend' | 'paid too'

// In the order the switches sit on the screen
const WIDENINGS: Record<Widening, (choices: Choices) => Choices | undefined> = {
  drive: (choices) =>
    choices.mode === 'walk' ? { ...choices, mode: 'drive' } : undefined,
  'all kinds': (choices) =>
    choices.show !== 'all' ? { ...choices, show: 'all' } : undefined,
  weekend: (choices) =>
    choices.when !== 'weekend' ? { ...choices, when: 'weekend' } : undefined,
  'paid too': (choices) =>
    choices.freeOnly ? { ...choices, freeOnly: false } : undefined,
}

// The one-tap changes that would find something, so the empty screen is never a dead end and a
// button never leads to another empty screen
export function wideningsFor(
  choices: Choices,
  hasPicks: (choices: Choices) => boolean,
): { widening: Widening; choices: Choices }[] {
  return Object.entries(WIDENINGS).flatMap(([widening, widen]) => {
    const wider = widen(choices)
    return wider && hasPicks(wider)
      ? [{ widening: widening as Widening, choices: wider }]
      : []
  })
}

const LOOKED_FOR: Record<Exclude<Show, 'all'>, string> = {
  outdoors: 'outdoor places',
  'food and drink': 'food or drink',
  culture: 'museums, galleries, art or zoos',
  events: 'events or markets',
  saved: 'saved picks',
}

// "right now", "tonight" or "this weekend", which is next weekend from a Sunday evening
function timeWords(when: When, now: Date): string {
  if (when === 'now') return 'right now'
  if (when === 'tonight') return 'tonight'
  return weekendName(now).toLowerCase()
}

// "Nothing free within 2 km right now.", or "No free events within 2 km tonight." with a group
// chosen. When no switch would help, it's somewhere outside Perth.
export function describeNothing(
  { mode, when, freeOnly, show }: Choices,
  canWiden: boolean,
  now: Date,
): string {
  const what =
    show === 'all'
      ? `Nothing${freeOnly ? ' free' : ''}`
      : `No ${freeOnly ? 'free ' : ''}${LOOKED_FOR[show]}`
  const time = timeWords(when, now)
  const sentence = `${what} within ${RANGE_KM[mode]} km ${time}.`
  return canWiden
    ? sentence
    : `${sentence} Out and About only covers Perth for now.`
}
