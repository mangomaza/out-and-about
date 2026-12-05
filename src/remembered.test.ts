import { describe, expect, it } from 'vitest'
import { loadMode, saveMode } from './mode.ts'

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
