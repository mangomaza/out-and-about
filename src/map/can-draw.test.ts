import { describe, expect, it, vi } from 'vitest'
import { canDrawMaps } from './can-draw.ts'

describe('canDrawMaps', () => {
  it('draws maps in a browser with WebGL 2', () => {
    const canvas = {
      getContext: () => ({ getExtension: () => ({ loseContext: vi.fn() }) }),
    }
    expect(canDrawMaps(canvas)).toBe(true)
  })

  it("can't without WebGL 2", () => {
    expect(canDrawMaps({ getContext: () => null })).toBe(false)
  })

  it('gives back the context it tried, since a page only gets a few', () => {
    const loseContext = vi.fn()
    canDrawMaps({
      getContext: () => ({ getExtension: () => ({ loseContext }) }),
    })
    expect(loseContext).toHaveBeenCalledOnce()
  })
})
