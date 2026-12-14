import { describe, expect, it } from 'vitest'
import { describeSwitches } from './switch-line.ts'

const wednesday = new Date('2026-12-09T18:00:00+08:00')
const sundayNight = new Date('2026-12-13T19:00:00+08:00')

const line = (parts: string[]) => parts.join(' · ')

describe('describeSwitches', () => {
  it('sums up Walk or Drive, when and the price in one line', () => {
    expect(
      line(
        describeSwitches(
          { mode: 'walk', when: 'now', freeOnly: false },
          wednesday,
        ),
      ),
    ).toBe('Walking · Now · Any price')
    expect(
      line(
        describeSwitches(
          { mode: 'drive', when: 'tonight', freeOnly: true },
          wednesday,
        ),
      ),
    ).toBe('Driving · Tonight · Free only')
  })

  it('shows the longer drive on Picks and Saved', () => {
    const choices = {
      mode: 'drive',
      extendedDrive: true,
      when: 'now',
      freeOnly: false,
    } as const
    expect(line(describeSwitches(choices, wednesday))).toBe(
      'Driving 25 km · Now · Any price',
    )
    expect(line(describeSwitches(choices, wednesday, true))).toBe(
      'Driving 25 km · Now',
    )
  })

  it('adds With kids after the price when it is on', () => {
    const choices = {
      mode: 'walk',
      when: 'now',
      freeOnly: false,
      withKids: true,
    } as const
    expect(line(describeSwitches(choices, wednesday))).toBe(
      'Walking · Now · Any price · With kids',
    )
  })

  it('shows only travel mode and time on Saved', () => {
    const choices = {
      mode: 'walk',
      when: 'now',
      freeOnly: true,
      withKids: true,
    } as const
    expect(line(describeSwitches(choices, wednesday, true))).toBe(
      'Walking · Now',
    )
  })

  it('names which weekend it is', () => {
    const weekend = { mode: 'walk', when: 'weekend', freeOnly: false } as const
    expect(describeSwitches(weekend, wednesday)[1]).toBe('This weekend')
    expect(describeSwitches(weekend, sundayNight)[1]).toBe('Next weekend')
  })
})
