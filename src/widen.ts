import { weekendName } from './event-filters.ts'
import { isDinnerTime, perthWeekMinute } from './hours.ts'
import type { Mood, MoodChoice } from './mood.ts'
import { RANGE_KM, type Mode } from './ranking.ts'
import type { Switches, When } from './switches.ts'

// Everything the switches and the mood chips decide
export interface Choices extends Switches, MoodChoice {
  mode: Mode
}

export type Widening =
  'drive' | 'tonight' | 'weekend' | 'paid too' | 'all kinds'

// In the order they sit on the screen, the switch line first and then the chips under it
const WIDENINGS: Record<Widening, (choices: Choices) => Choices | undefined> = {
  drive: (choices) =>
    choices.mode === 'walk' ? { ...choices, mode: 'drive' } : undefined,
  tonight: (choices) =>
    choices.when === 'now' ? { ...choices, when: 'tonight' } : undefined,
  weekend: (choices) =>
    choices.when !== 'weekend' ? { ...choices, when: 'weekend' } : undefined,
  'paid too': (choices) =>
    choices.freeOnly ? { ...choices, freeOnly: false } : undefined,
  'all kinds': (choices) =>
    choices.mood !== 'all' || choices.withKids
      ? { ...choices, mood: 'all', withKids: false }
      : undefined,
}

// The one-tap changes that would find something, so the empty screen and the end of the deck are
// never a dead end and a button never leads to another empty screen. Each says how many it finds,
// so it's easy to see which is worth the tap.
export function wideningsFor(
  choices: Choices,
  countPicks: (choices: Choices) => number,
): { widening: Widening; choices: Choices; count: number }[] {
  return Object.entries(WIDENINGS).flatMap(([widening, widen]) => {
    const wider = widen(choices)
    const count = wider ? countPicks(wider) : 0
    return wider && count > 0
      ? [{ widening: widening as Widening, choices: wider, count }]
      : []
  })
}

// "12 picks" on the empty screen, and "12 more" at the end of the deck, where they're the ones
// the deck didn't have
export const widenCount = (
  count: number,
  where: 'nothing yet' | 'end of deck',
) =>
  where === 'end of deck'
    ? `${count} more`
    : `${count} ${count === 1 ? 'pick' : 'picks'}`

const LOOKED_FOR: Record<Exclude<Mood, 'all'>, string> = {
  'fresh air': 'outdoor places',
  coffee: 'cafés',
  'sweet treat': 'sweet treats',
  drink: 'bars',
  dinner: 'restaurants',
  culture: 'museums, galleries, art or zoos',
  'whats on': 'events or markets',
}

// "right now", "tonight" or "this weekend", which is next weekend from a Sunday evening
function timeWords(when: When, now: Date): string {
  if (when === 'now') return 'right now'
  if (when === 'tonight') return 'tonight'
  return weekendName(now).toLowerCase()
}

const withinWords = ({ mode, when }: Choices, now: Date) =>
  `within ${RANGE_KM[mode]} km ${timeWords(when, now)}.`

// "Nothing free within 2 km right now.", or "No free events for kids within 2 km tonight." with a
// mood chosen. When no switch would help, it's somewhere outside Perth.
export function describeNothing(
  choices: Choices,
  canWiden: boolean,
  now: Date,
): string {
  const { mood, withKids, freeOnly } = choices
  // No restaurant is free or counts as for kids, so with either of those 5 pm won't help
  if (
    mood === 'dinner' &&
    choices.when === 'now' &&
    !withKids &&
    !freeOnly &&
    !isDinnerTime(perthWeekMinute(now))
  )
    return 'Dinner picks start at 5 pm.'
  const free = freeOnly ? 'free' : undefined
  const kids = withKids ? 'for kids' : undefined
  const what =
    mood === 'all'
      ? ['Nothing', free, kids]
      : ['No', free, LOOKED_FOR[mood], kids]
  const sentence = [...what, withinWords(choices, now)]
    .filter((word) => word !== undefined)
    .join(' ')
  return canWiden
    ? sentence
    : `${sentence} Out and About only covers Perth for now.`
}

// The end card, "That's all 23 within 2 km right now.", or "That's all 5 free outdoor places for kids
// within 15 km this weekend." with the switches and chips narrowed
export function describeEnd(
  choices: Choices,
  total: number,
  now: Date,
): string {
  const { mood, withKids, freeOnly } = choices
  const free = freeOnly ? 'free' : undefined
  const kids = withKids ? 'for kids' : undefined
  const noun =
    mood !== 'all' ? LOOKED_FOR[mood] : free || kids ? 'picks' : undefined
  const what =
    total === 1
      ? ["That's the only", free, 'one']
      : [`That's all ${total}`, free, noun]
  return [...what, kids, withinWords(choices, now)]
    .filter((word) => word !== undefined)
    .join(' ')
}
