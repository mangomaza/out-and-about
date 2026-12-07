import { describe, expect, it } from 'vitest'
import { describeWalk } from './walk-details.ts'

const start: [number, number] = [-31.88297, 116.09215]

describe('describeWalk', () => {
  it('says how long a walk is and whether it comes back round', () => {
    expect(describeWalk({ km: 4.7, loop: true, start })).toEqual({
      line: '4.7 km loop',
      spoken: '4.7 km loop',
    })
    expect(describeWalk({ km: 7.1, loop: false, start }).line).toBe(
      '7.1 km one way',
    )
  })

  it("gives just the length when the mapping can't say which", () => {
    expect(describeWalk({ km: 15, start }).line).toBe('15 km')
  })
})
