import { describe, expect, it } from 'vitest'
import { describeNothing, wideningsFor, type Choices } from './widen.ts'

const narrowest: Choices = {
  mode: 'walk',
  when: 'now',
  freeOnly: true,
  show: 'all',
}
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
      show: 'all',
    })
  })

  it('has nothing to offer once every switch is already at its widest', () => {
    expect(
      offered(
        { mode: 'drive', when: 'weekend', freeOnly: false, show: 'all' },
        () => true,
      ),
    ).toEqual([])
  })

  it('offers the same ways out from Tonight, This weekend included', () => {
    expect(offered({ ...narrowest, when: 'tonight' }, () => true)).toEqual([
      'drive',
      'weekend',
      'paid too',
    ])
  })

  it('offers all kinds when a group is chosen, in the order the switches sit', () => {
    expect(offered({ ...narrowest, show: 'culture' }, () => true)).toEqual([
      'drive',
      'all kinds',
      'weekend',
      'paid too',
    ])
  })

  it('goes back to all kinds and leaves the other switches be', () => {
    const anyKindWould = (wider: Choices) => wider.show === 'all'
    expect(
      wideningsFor({ ...narrowest, show: 'events' }, anyKindWould),
    ).toEqual([{ widening: 'all kinds', choices: narrowest }])
  })
})

describe('describeNothing', () => {
  it('says what was looked for', () => {
    expect(describeNothing(narrowest, true, wednesday)).toBe(
      'Nothing free within 2 km right now.',
    )
    expect(
      describeNothing(
        { mode: 'drive', when: 'weekend', freeOnly: false, show: 'all' },
        true,
        wednesday,
      ),
    ).toBe('Nothing within 15 km this weekend.')
  })

  it('names the group when one is chosen', () => {
    expect(
      describeNothing({ ...narrowest, show: 'events' }, true, wednesday),
    ).toBe('No free events or markets within 2 km right now.')
    expect(
      describeNothing(
        { ...narrowest, freeOnly: false, show: 'food and drink' },
        true,
        wednesday,
      ),
    ).toBe('No food or drink within 2 km right now.')
    expect(
      describeNothing({ ...narrowest, show: 'culture' }, true, wednesday),
    ).toBe('No free museums, galleries, art or zoos within 2 km right now.')
  })

  it('names Tonight', () => {
    expect(
      describeNothing(
        { mode: 'walk', when: 'tonight', freeOnly: false, show: 'all' },
        true,
        wednesday,
      ),
    ).toBe('Nothing within 2 km tonight.')
    expect(
      describeNothing(
        { ...narrowest, when: 'tonight', show: 'events' },
        true,
        wednesday,
      ),
    ).toBe('No free events or markets within 2 km tonight.')
  })

  it('says next weekend on a Sunday night', () => {
    expect(
      describeNothing(
        { mode: 'walk', when: 'weekend', freeOnly: false, show: 'all' },
        true,
        sundayNight,
      ),
    ).toBe('Nothing within 2 km next weekend.')
  })

  it("says it's only Perth when no switch would help", () => {
    expect(
      describeNothing(
        { mode: 'drive', when: 'now', freeOnly: false, show: 'all' },
        false,
        wednesday,
      ),
    ).toBe(
      'Nothing within 15 km right now. Out and About only covers Perth for now.',
    )
  })
})
