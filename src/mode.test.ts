import { describe, expect, it } from 'vitest'
import { loadMode } from './mode.ts'

const storing = (value: string | null) => ({ getItem: () => value })

describe('loadMode', () => {
  it('opens on Drive when that was used last', () => {
    expect(loadMode(storing('drive'))).toBe('drive')
  })

  it('opens on Walk the very first time', () => {
    expect(loadMode(storing(null))).toBe('walk')
  })

  it('opens on Walk when the stored value is junk', () => {
    expect(loadMode(storing('Walk'))).toBe('walk')
    expect(loadMode(storing('bike'))).toBe('walk')
  })
})
