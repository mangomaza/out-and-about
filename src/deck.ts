// The swipe deck on the Picks tab, one card at a time (ADR-031). The order is the rounds one
// after another, so the groups stay mixed and nothing comes up twice (ADR-008, ADR-013). Where
// you are in it is React state only, a list of the cards you've been through and what you did with
// each, so a new location or a changed switch starts the deck over.

export type Outcome = 'saved' | 'skipped'
export type DeckPress = Outcome | 'save'

export function pressAction(
  press: DeckPress,
  flying: boolean,
  topIsSaved: boolean,
): 'fling' | 'queue' | 'unsave' {
  if (flying) return 'queue'
  return press === 'save' && topIsSaved ? 'unsave' : 'fling'
}

export interface Passed {
  key: string
  outcome: Outcome
}

export const deckOf = <T>(rounds: T[][]): T[] => rounds.flat()

export interface DeckView<T> {
  top?: T
  // Peeking out behind the top card
  next?: T
  // The top card's place in the deck, counting from 1
  position: number
  total: number
}

// The cards are looked up by key rather than kept, so when the time moves on and the deck's worked out
// again, what's been passed stays passed and a show that moves to its next session doesn't come back
export function viewDeck<T>(
  order: T[],
  passed: readonly Passed[],
  keyOf: (pick: T) => string,
): DeckView<T> {
  const gone = new Set(passed.map(({ key }) => key))
  const left = order.filter((pick) => !gone.has(keyOf(pick)))
  return {
    top: left[0],
    next: left[1],
    position: order.length - left.length + 1,
    total: order.length,
  }
}

export function pass(
  passed: readonly Passed[],
  key: string,
  outcome: Outcome,
): Passed[] {
  return passed.some((card) => card.key === key)
    ? [...passed]
    : [...passed, { key, outcome }]
}

// Start again brings back what you skipped, in the deck's own order, and anything you saved and
// have since taken off the Saved list. What's still saved stays off the deck.
export function startAgain(
  passed: readonly Passed[],
  isSaved: (key: string) => boolean,
): Passed[] {
  return passed.filter(
    ({ key, outcome }) => outcome === 'saved' && isSaved(key),
  )
}

// What VoiceOver hears when a new card comes to the top, short so it isn't the whole card
export function describeTop(
  name: string,
  kind: string,
  position: number,
  total: number,
): string {
  return `${name}, ${kind.toLowerCase()}. ${position} of ${total}.`
}

// A card goes once it's dragged past a third of its width, and otherwise springs back (ADR-031)
export function swipeOutcome(dx: number, width: number): Outcome | undefined {
  if (Math.abs(dx) < width / 3) return undefined
  return dx > 0 ? 'saved' : 'skipped'
}

const MAX_TILT = 8

const clamp = (value: number) => Math.max(-1, Math.min(1, value))

// How far it's gone towards going, from -1 all the way left to 1 all the way right
const progress = (dx: number, width: number) => clamp(dx / (width / 3))

// The card tips as it goes, up to 8 degrees by the time it would go
export const tiltFor = (dx: number, width: number): number =>
  progress(dx, width) * MAX_TILT

// The Save stamp fades in going right and the Skip stamp going left, and each is all the way in by
// the time letting go would do it
export function stampsFor(
  dx: number,
  width: number,
): { save: number; skip: number } {
  const amount = progress(dx, width)
  return { save: Math.max(0, amount), skip: Math.max(0, -amount) }
}

// How many cards a wider search would bring up that this deck didn't have, so the end card only
// offers one that finds something and says how many
export const countNew = <T>(
  wider: T[],
  order: T[],
  keyOf: (pick: T) => string,
): number => {
  const had = new Set(order.map(keyOf))
  return wider.filter((pick) => !had.has(keyOf(pick))).length
}
