import { describe, expect, it } from 'vitest'
import { describeNothing, wideningsFor, type Choices } from './widen.ts'

const narrowest: Choices = { mode: 'walk', when: 'now', freeOnly: true }
const wednesday = new Date('2026-12-09T18:00:00+08:00')
const sundayNight = new Date('2026-12-13T19:00:00+08:00')

const offered = (choices: Choices, hasPicks: (wider: Choices) => boolean) =>
  wideningsFor(choices, hasPicks).map(({ widening }) => widening)

describe('wideningsFor', () => {
  it('offers every switch that would find something', () => {
    expect(offered(narrowest, () => true)).toEqual([
      'drive',
      'weekend',
      'paid too',
    ])
  })

  it('leaves out a switch that would still find nothing', () => {
    const onlyFurtherAway = (wider: Choices) => wider.mode === 'drive'
    expect(offered(narrowest, onlyFurtherAway)).toEqual(['drive'])
  })

  it('changes just the one switch', () => {
    const [weekend] = wideningsFor(
      { ...narrowest, mode: 'drive', freeOnly: false },
      () => true,
    )
    expect(weekend.choices).toEqual({
      mode: 'drive',
      when: 'weekend',
      freeOnly: false,
    })
  })

  it('has nothing to offer once every switch is already at its widest', () => {
    expect(
      offered({ mode: 'drive', when: 'weekend', freeOnly: false }, () => true),
    ).toEqual([])
  })
})

describe('describeNothing', () => {
  it('says what was looked for', () => {
    expect(describeNothing(narrowest, true, wednesday)).toBe(
      'Nothing free within 2 km right now.',
    )
    expect(
      describeNothing(
        { mode: 'drive', when: 'weekend', freeOnly: false },
        true,
        wednesday,
      ),
    ).toBe('Nothing within 15 km this weekend.')
  })

  it('says next weekend on a Sunday night', () => {
    expect(
      describeNothing(
        { mode: 'walk', when: 'weekend', freeOnly: false },
        true,
        sundayNight,
      ),
    ).toBe('Nothing within 2 km next weekend.')
  })

  it("says it's only Perth when no switch would help", () => {
    expect(
      describeNothing(
        { mode: 'drive', when: 'now', freeOnly: false },
        false,
        wednesday,
      ),
    ).toBe(
      'Nothing within 15 km right now. Out and About only covers Perth for now.',
    )
  })
})
