import { describe, expect, it } from 'vitest'
import {
  countNew,
  deckOf,
  describeTop,
  pass,
  pressAction,
  stampsFor,
  startAgain,
  swipeOutcome,
  tiltFor,
  viewDeck,
  type Passed,
} from './deck.ts'
import type { Kind, Place } from './place.ts'
import { roundsOf } from './ranking.ts'

const here = { lat: -31.95, lon: 115.86 }

const place = (kind: Kind, km: number): Place => ({
  id: `${kind}-${km}`,
  kind,
  name: `${kind} ${km} km away`,
  lat: here.lat + km * 0.009,
  lon: here.lon,
})

const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
const order = [a, b, c, d]
const keyOf = ({ id }: { id: string }) => id

describe('deckOf', () => {
  it('lays the rounds end to end, so the groups stay mixed and nothing comes up twice', () => {
    const park1 = place('park', 0.1)
    const park2 = place('park', 0.2)
    const park3 = place('park', 0.3)
    const cafe = place('cafe', 0.4)
    const museum = place('museum', 0.5)
    const rounds = roundsOf([park1, park2, park3, cafe, museum], here, 'walk')
    const deck = deckOf(rounds)
    expect(deck).toEqual([park1, park2, cafe, museum, park3])
    expect(new Set(deck).size).toBe(deck.length)
  })

  it('is empty with nothing in range', () => {
    expect(deckOf([])).toEqual([])
  })
})

describe('viewDeck', () => {
  it('starts at the top with the second card peeking out behind', () => {
    expect(viewDeck(order, [], keyOf)).toEqual({
      top: a,
      next: b,
      position: 1,
      total: 4,
    })
  })

  it('moves on past the cards that have been saved or skipped', () => {
    const passed = pass(pass([], 'a', 'skipped'), 'b', 'saved')
    expect(viewDeck(order, passed, keyOf)).toEqual({
      top: c,
      next: d,
      position: 3,
      total: 4,
    })
  })

  it('has no card behind the last one', () => {
    const passed: Passed[] = ['a', 'b', 'c'].map((key) => ({
      key,
      outcome: 'skipped',
    }))
    expect(viewDeck(order, passed, keyOf)).toMatchObject({
      top: d,
      next: undefined,
    })
  })

  it('comes to the end once every card has been through', () => {
    const passed: Passed[] = order.map(({ id }) => ({
      key: id,
      outcome: 'skipped',
    }))
    expect(viewDeck(order, passed, keyOf)).toEqual({
      top: undefined,
      next: undefined,
      position: 5,
      total: 4,
    })
  })

  it("keeps a passed card passed when the deck's worked out again in another order", () => {
    const passed = pass([], 'b', 'skipped')
    expect(viewDeck([d, b, a], passed, keyOf).top).toBe(d)
    expect(viewDeck([b, a, d], passed, keyOf).top).toBe(a)
  })
})

describe('pass', () => {
  it('remembers what happened to each card, in order', () => {
    expect(pass(pass([], 'a', 'saved'), 'b', 'skipped')).toEqual([
      { key: 'a', outcome: 'saved' },
      { key: 'b', outcome: 'skipped' },
    ])
  })

  it('never passes the same card twice', () => {
    expect(pass([{ key: 'a', outcome: 'saved' }], 'a', 'skipped')).toEqual([
      { key: 'a', outcome: 'saved' },
    ])
  })
})

describe('startAgain', () => {
  const passed: Passed[] = [
    { key: 'a', outcome: 'skipped' },
    { key: 'b', outcome: 'saved' },
    { key: 'c', outcome: 'skipped' },
    { key: 'd', outcome: 'saved' },
  ]

  it('brings back the skipped cards in the same order and keeps the saved ones off', () => {
    const again = startAgain(passed, () => true)
    expect(again).toEqual([
      { key: 'b', outcome: 'saved' },
      { key: 'd', outcome: 'saved' },
    ])
    expect(viewDeck(order, again, keyOf)).toMatchObject({
      top: a,
      next: c,
    })
  })

  it("brings back a card that's been taken off the Saved list since", () => {
    const again = startAgain(passed, (key) => key !== 'd')
    expect(viewDeck(order, again, keyOf)).toMatchObject({ top: a, next: c })
    expect(
      viewDeck(order, pass(pass(again, 'a', 'skipped'), 'c', 'skipped'), keyOf)
        .top,
    ).toBe(d)
  })
})

describe('describeTop', () => {
  it('says the name, the kind and how far through the deck it is', () => {
    expect(describeTop('Kings Park', 'Park', 1, 23)).toBe(
      'Kings Park, park. 1 of 23.',
    )
  })
})

describe('pressAction', () => {
  it('flies the top card when nothing is flying', () => {
    expect(pressAction('save', false, false)).toBe('fling')
    expect(pressAction('skipped', false, true)).toBe('fling')
  })

  it('keeps Save for the next card even when the flying card is saved', () => {
    expect(pressAction('save', true, true)).toBe('queue')
  })

  it('keeps Skip for the next card while a card is flying', () => {
    expect(pressAction('skipped', true, false)).toBe('queue')
  })

  it('unsaves a landed top card from the Save button', () => {
    expect(pressAction('save', false, true)).toBe('unsave')
  })

  it('flies an already saved card with the right arrow once it lands', () => {
    expect(pressAction('saved', false, true)).toBe('fling')
    expect(pressAction('saved', true, true)).toBe('queue')
  })
})

describe('swiping', () => {
  const width = 300

  it('saves past a third of the way right and skips past a third of the way left', () => {
    expect(swipeOutcome(100, width)).toBe('saved')
    expect(swipeOutcome(-140, width)).toBe('skipped')
  })

  it('springs back from anything shorter', () => {
    expect(swipeOutcome(99, width)).toBeUndefined()
    expect(swipeOutcome(-60, width)).toBeUndefined()
    expect(swipeOutcome(0, width)).toBeUndefined()
  })

  it('tips the card up to 8 degrees, the way it is going', () => {
    expect(tiltFor(0, width)).toBe(0)
    expect(tiltFor(50, width)).toBe(4)
    expect(tiltFor(-100, width)).toBe(-8)
    expect(tiltFor(400, width)).toBe(8)
  })

  it('fades in the Save stamp going right and the Skip stamp going left', () => {
    expect(stampsFor(50, width)).toEqual({ save: 0.5, skip: 0 })
    expect(stampsFor(-200, width)).toEqual({ save: 0, skip: 1 })
    expect(stampsFor(0, width)).toEqual({ save: 0, skip: 0 })
  })
})

describe('countNew', () => {
  it('counts the cards a wider search has that this deck did not', () => {
    expect(countNew([a, b, c], [a], keyOf)).toBe(2)
  })

  it('is nothing when it would only bring up the same cards again', () => {
    expect(countNew([b, a], [a, b, c], keyOf)).toBe(0)
    expect(countNew([], [a], keyOf)).toBe(0)
  })
})
