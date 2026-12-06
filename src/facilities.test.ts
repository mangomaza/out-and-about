import { describe, expect, it } from 'vitest'
import { describeFacilities } from './facilities.ts'
import type { Facility } from './place.ts'

describe('describeFacilities', () => {
  it('writes the line and what VoiceOver reads for a park with three', () => {
    expect(describeFacilities(['playground', 'toilets', 'bbq'])).toEqual({
      line: 'Playground · toilets · BBQ',
      spoken: 'Playground, toilets and BBQ',
    })
  })

  it('capitalises whichever comes first', () => {
    expect(describeFacilities(['dog_park', 'toilets'])).toEqual({
      line: 'Dog park · toilets',
      spoken: 'Dog park and toilets',
    })
    expect(describeFacilities(['toilets'])).toEqual({
      line: 'Toilets',
      spoken: 'Toilets',
    })
  })

  it('puts them in the fixed order whatever order they came in', () => {
    expect(
      describeFacilities(['bbq', 'toilets', 'dog_park', 'playground'])?.line,
    ).toBe('Playground · dog park · toilets · BBQ')
  })

  it('says nothing for a place without any', () => {
    expect(describeFacilities()).toBeUndefined()
    expect(describeFacilities([])).toBeUndefined()
  })

  it('leaves out one this copy of the app does not know yet', () => {
    const fromNewerData = ['drinking_water', 'bbq'] as Facility[]
    expect(describeFacilities(fromNewerData)).toEqual({
      line: 'BBQ',
      spoken: 'BBQ',
    })
  })
})
