import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LOAD_WAIT_MS,
  watchFirstLoad,
  type Loading,
  type MapError,
} from './first-load.ts'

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
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('rides out a tile or its labels failing, even before the first draw', () => {
    const { map, fire } = fakeMap()
    const failed = vi.fn()
    watchFirstLoad(map, failed)
    fire('error', { tile: {} })
    fire('load')
    vi.advanceTimersByTime(LOAD_WAIT_MS * 2)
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
    vi.advanceTimersByTime(LOAD_WAIT_MS * 2)
    expect(failed).not.toHaveBeenCalled()
  })

  it('gives up when nothing has loaded within 15 seconds', () => {
    const { map } = fakeMap()
    const failed = vi.fn()
    watchFirstLoad(map, failed)
    vi.advanceTimersByTime(14_999)
    expect(failed).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(failed).toHaveBeenCalledOnce()
  })

  it('says it failed only once', () => {
    const { map, fire } = fakeMap()
    const failed = vi.fn()
    watchFirstLoad(map, failed)
    fire('error')
    fire('error')
    vi.advanceTimersByTime(LOAD_WAIT_MS * 2)
    expect(failed).toHaveBeenCalledOnce()
  })

  it('stops the clock when the map goes away first', () => {
    const { map } = fakeMap()
    const failed = vi.fn()
    const stop = watchFirstLoad(map, failed)
    stop()
    vi.advanceTimersByTime(LOAD_WAIT_MS * 2)
    expect(failed).not.toHaveBeenCalled()
  })
})
