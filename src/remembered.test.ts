import { describe, expect, it } from 'vitest'
import { loadFreeOnly, loadMode, saveFreeOnly, saveMode } from './remembered.ts'

const storing = (value: string | null) => () => ({ getItem: () => value })

// What Safari does to localStorage when it blocks all cookies
const blocked = () => {
  throw new DOMException('The operation is insecure.', 'SecurityError')
}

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

  it('opens on Walk when the browser blocks storage', () => {
    expect(loadMode(blocked)).toBe('walk')
  })
})

describe('saveMode', () => {
  it('carries on when the browser blocks storage', () => {
    expect(() => saveMode(blocked, 'drive')).not.toThrow()
  })
})

describe('loadFreeOnly', () => {
  it('stays on when it was on last time', () => {
    expect(loadFreeOnly(storing('true'))).toBe(true)
  })

  it('starts off the first time, or when the stored value is junk', () => {
    expect(loadFreeOnly(storing(null))).toBe(false)
    expect(loadFreeOnly(storing('yes'))).toBe(false)
  })

  it('starts off when the browser blocks storage', () => {
    expect(loadFreeOnly(blocked)).toBe(false)
  })
})

describe('saveFreeOnly', () => {
  it('carries on when the browser blocks storage', () => {
    expect(() => saveFreeOnly(blocked, true)).not.toThrow()
  })
})
