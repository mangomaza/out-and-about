import { describe, expect, it, vi } from 'vitest'
import { watchFirstLoad, type Loading, type MapError } from './first-load.ts'

function fakeMap() {
  const listeners: Record<string, ((event: MapError) => void)[]> = {}
  const map: Loading = {
    on: (type, listener) => {
      listeners[type] = [...(listeners[type] ?? []), listener]
    },
  }
  const fire = (type: 'load' | 'error', event: MapError = {}) => {
    for (const listener of listeners[type] ?? []) listener(event)
  }
  return { map, fire }
}

describe('watchFirstLoad', () => {
  it('rides out a tile or its labels failing, even before the first draw', () => {
    const { map, fire } = fakeMap()
    const failed = vi.fn()
    watchFirstLoad(map, failed)
    fire('error', { tile: {} })
    fire('load')
    expect(failed).not.toHaveBeenCalled()
  })

  it("gives up when OpenFreeMap's tile index or MapLibre's worker doesn't come", () => {
    const { map, fire } = fakeMap()
    const failed = vi.fn()
    watchFirstLoad(map, failed)
    fire('error')
    expect(failed).toHaveBeenCalledOnce()
  })

  it('stays up once the map has loaded, whatever fails after', () => {
    const { map, fire } = fakeMap()
    const failed = vi.fn()
    watchFirstLoad(map, failed)
    fire('load')
    fire('error')
    expect(failed).not.toHaveBeenCalled()
  })

  it('says it failed only once', () => {
    const { map, fire } = fakeMap()
    const failed = vi.fn()
    watchFirstLoad(map, failed)
    fire('error')
    fire('error')
    expect(failed).toHaveBeenCalledOnce()
  })
})
