import { describe, expect, it } from 'vitest'
import {
  describeEnd,
  describeNothing,
  wideningsFor,
  widenCount,
  type Choices,
} from './widen.ts'

const narrowest: Choices = {
  mode: 'walk',
  when: 'now',
  freeOnly: true,
  mood: 'all',
  withKids: false,
}
const longerDrive: Choices = {
  ...narrowest,
  mode: 'drive',
  extendedDrive: true,
}
const wednesday = new Date('2026-12-09T18:00:00+08:00')
const sundayNight = new Date('2026-12-13T19:00:00+08:00')

const offered = (choices: Choices, countPicks: (wider: Choices) => number) =>
  wideningsFor(choices, countPicks).map(({ widening }) => widening)

describe('wideningsFor', () => {
  it('offers every switch that would find something', () => {
    expect(offered(narrowest, () => 3)).toEqual([
      'drive',
      'tonight',
      'weekend',
      'paid too',
    ])
  })

  it('leaves out 25 km when it finds exactly the same picks as Drive', () => {
    const onlyFurtherAway = (wider: Choices) => (wider.mode === 'drive' ? 4 : 0)
    expect(offered(narrowest, onlyFurtherAway)).toEqual(['drive'])
  })

  it('puts 25 km after Drive and counts every pick new to the current deck', () => {
    const choices = { ...narrowest, mood: 'whats on', withKids: true } as const
    const byCar = { ...choices, mode: 'drive' } as const
    expect(
      wideningsFor(choices, (wider) =>
        wider.extendedDrive ? 5 : wider.mode === 'drive' ? 2 : 0,
      ),
    ).toEqual([
      { widening: 'drive', choices: byCar, count: 2 },
      {
        widening: '25 km',
        choices: { ...byCar, extendedDrive: true },
        count: 5,
      },
    ])
  })

  it('skips both distances when neither adds a pick', () => {
    expect(offered(narrowest, () => 0)).toEqual([])
  })

  it('offers only 25 km for distance on Drive and keeps it for other changes', () => {
    expect(
      wideningsFor({ ...narrowest, mode: 'drive' }, (wider) =>
        wider.extendedDrive ? 3 : 0,
      ),
    ).toEqual([{ widening: '25 km', choices: longerDrive, count: 3 }])
    const wider = wideningsFor(longerDrive, () => 1)
    expect(wider.map(({ widening }) => widening)).toEqual([
      'tonight',
      'weekend',
      'paid too',
    ])
    for (const { choices } of wider) expect(choices.extendedDrive).toBe(true)
  })

  it('changes just the one switch', () => {
    const [weekend] = wideningsFor(
      { ...narrowest, mode: 'drive', when: 'tonight', freeOnly: false },
      (wider) => (wider.when === 'weekend' ? 3 : 0),
    )
    expect(weekend.choices).toEqual({
      mode: 'drive',
      when: 'weekend',
      freeOnly: false,
      mood: 'all',
      withKids: false,
    })
  })

  it('has nothing to offer once every switch is already at its widest', () => {
    expect(
      offered(
        {
          mode: 'drive',
          extendedDrive: true,
          when: 'weekend',
          freeOnly: false,
          mood: 'all',
          withKids: false,
        },
        () => 3,
      ),
    ).toEqual([])
  })

  it('offers the same ways out from Tonight, This weekend included', () => {
    expect(offered({ ...narrowest, when: 'tonight' }, () => 3)).toEqual([
      'drive',
      'weekend',
      'paid too',
    ])
  })

  it('offers all kinds when a mood is chosen, in the order things sit on screen', () => {
    expect(offered({ ...narrowest, mood: 'culture' }, () => 3)).toEqual([
      'drive',
      'tonight',
      'weekend',
      'paid too',
      'all kinds',
    ])
  })

  it('offers all kinds when With kids is on, even on All', () => {
    expect(offered({ ...narrowest, withKids: true }, () => 3)).toContain(
      'all kinds',
    )
  })

  it('goes back to All without With kids and leaves the switches be', () => {
    const anyKindWould = (wider: Choices) =>
      wider.mood === 'all' && !wider.withKids ? 12 : 0
    expect(
      wideningsFor(
        { ...narrowest, mood: 'whats on', withKids: true },
        anyKindWould,
      ),
    ).toEqual([{ widening: 'all kinds', choices: narrowest, count: 12 }])
  })

  it('says how many picks each one would find', () => {
    const counts = wideningsFor(narrowest, (wider) =>
      wider.mode === 'drive' ? 40 : 2,
    ).map(({ count }) => count)
    expect(counts).toEqual([40, 2, 2, 2])
  })
})

describe('widenCount', () => {
  it('says how many picks a button finds on the empty screen', () => {
    expect(widenCount(12, 'nothing yet')).toBe('12 picks')
    expect(widenCount(1, 'nothing yet')).toBe('1 pick')
  })

  it('says how many more at the end of the deck', () => {
    expect(widenCount(12, 'end of deck')).toBe('12 more')
  })
})

it('names the longer drive on the empty card and the end card', () => {
  const events = { ...longerDrive, freeOnly: false, mood: 'whats on' } as const
  expect(describeNothing(events, true, wednesday)).toBe(
    'No events or markets within 25 km right now.',
  )
  expect(describeEnd(events, 8, wednesday)).toBe(
    "That's all 8 events or markets within 25 km right now.",
  )
})

describe('describeNothing', () => {
  it('says what was looked for', () => {
    expect(describeNothing(narrowest, true, wednesday)).toBe(
      'Nothing free within 2 km right now.',
    )
    expect(
      describeNothing(
        {
          mode: 'drive',
          when: 'weekend',
          freeOnly: false,
          mood: 'all',
          withKids: false,
        },
        true,
        wednesday,
      ),
    ).toBe('Nothing within 15 km this weekend.')
  })

  it('names the mood when one is chosen', () => {
    expect(
      describeNothing({ ...narrowest, mood: 'whats on' }, true, wednesday),
    ).toBe('No free events or markets within 2 km right now.')
    expect(
      describeNothing(
        { ...narrowest, freeOnly: false, mood: 'coffee' },
        true,
        wednesday,
      ),
    ).toBe('No cafés within 2 km right now.')
    expect(
      describeNothing({ ...narrowest, mood: 'culture' }, true, wednesday),
    ).toBe('No free museums, galleries, art or zoos within 2 km right now.')
  })

  it('says for kids with With kids on', () => {
    expect(
      describeNothing({ ...narrowest, withKids: true }, true, wednesday),
    ).toBe('Nothing free for kids within 2 km right now.')
    expect(
      describeNothing(
        { ...narrowest, mood: 'fresh air', withKids: true },
        true,
        wednesday,
      ),
    ).toBe('No free outdoor places for kids within 2 km right now.')
  })

  it('says when dinner starts rather than that nothing is open, before 5 pm on Now', () => {
    const noon = new Date('2026-12-09T12:00:00+08:00')
    const dinner: Choices = { ...narrowest, freeOnly: false, mood: 'dinner' }
    expect(describeNothing(dinner, true, noon)).toBe(
      'Dinner picks start at 5 pm.',
    )
    expect(describeNothing(dinner, true, wednesday)).toBe(
      'No restaurants within 2 km right now.',
    )
    expect(describeNothing({ ...dinner, when: 'tonight' }, true, noon)).toBe(
      'No restaurants within 2 km tonight.',
    )
  })

  it("doesn't promise dinner at 5 pm when With kids or Free only would still leave it empty", () => {
    const noon = new Date('2026-12-09T12:00:00+08:00')
    const dinner: Choices = { ...narrowest, freeOnly: false, mood: 'dinner' }
    expect(describeNothing({ ...dinner, withKids: true }, true, noon)).toBe(
      'No restaurants for kids within 2 km right now.',
    )
    expect(describeNothing({ ...dinner, freeOnly: true }, true, noon)).toBe(
      'No free restaurants within 2 km right now.',
    )
  })

  it('names Tonight', () => {
    expect(
      describeNothing(
        {
          mode: 'walk',
          when: 'tonight',
          freeOnly: false,
          mood: 'all',
          withKids: false,
        },
        true,
        wednesday,
      ),
    ).toBe('Nothing within 2 km tonight.')
    expect(
      describeNothing(
        { ...narrowest, when: 'tonight', mood: 'whats on' },
        true,
        wednesday,
      ),
    ).toBe('No free events or markets within 2 km tonight.')
  })

  it('says next weekend on a Sunday night', () => {
    expect(
      describeNothing(
        {
          mode: 'walk',
          when: 'weekend',
          freeOnly: false,
          mood: 'all',
          withKids: false,
        },
        true,
        sundayNight,
      ),
    ).toBe('Nothing within 2 km next weekend.')
  })

  it("says it's only Perth when no switch would help", () => {
    expect(
      describeNothing(
        {
          mode: 'drive',
          when: 'now',
          freeOnly: false,
          mood: 'all',
          withKids: false,
        },
        false,
        wednesday,
      ),
    ).toBe(
      'Nothing within 15 km right now. Out and About only covers Perth for now.',
    )
  })
})

describe('describeEnd', () => {
  const anyPrice = { ...narrowest, freeOnly: false }

  it('says how many there were and what was looked for', () => {
    expect(describeEnd(anyPrice, 23, wednesday)).toBe(
      "That's all 23 within 2 km right now.",
    )
    expect(
      describeEnd(
        { ...anyPrice, mode: 'drive', when: 'weekend' },
        40,
        wednesday,
      ),
    ).toBe("That's all 40 within 15 km this weekend.")
  })

  it('says free and for kids when they narrowed it', () => {
    expect(describeEnd(narrowest, 12, wednesday)).toBe(
      "That's all 12 free picks within 2 km right now.",
    )
    expect(
      describeEnd(
        { ...narrowest, mood: 'fresh air', withKids: true, when: 'tonight' },
        5,
        wednesday,
      ),
    ).toBe("That's all 5 free outdoor places for kids within 2 km tonight.")
  })

  it('names the mood', () => {
    expect(describeEnd({ ...anyPrice, mood: 'coffee' }, 7, wednesday)).toBe(
      "That's all 7 cafés within 2 km right now.",
    )
  })

  it('says the only one when there was just one', () => {
    expect(describeEnd(anyPrice, 1, wednesday)).toBe(
      "That's the only one within 2 km right now.",
    )
    expect(describeEnd({ ...narrowest, withKids: true }, 1, wednesday)).toBe(
      "That's the only free one for kids within 2 km right now.",
    )
  })
})
