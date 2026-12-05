import { describe, expect, it } from 'vitest'
import {
  afterLocateError,
  afterLocateSuccess,
  isStale,
  positionFromQuery,
} from './location.ts'

describe('positionFromQuery', () => {
  it('reads a position from ?at=', () => {
    expect(positionFromQuery('?at=-31.95,115.86')).toEqual({
      lat: -31.95,
      lon: 115.86,
    })
  })

  it('ignores a missing or malformed ?at=', () => {
    for (const search of [
      '',
      '?at=abc',
      '?at=-31.9',
      '?at=200,115',
      '?at=-31.9,115.8,1',
      '?at=,115.8',
    ]) {
      expect(positionFromQuery(search)).toBeUndefined()
    }
  })
})

describe('isStale', () => {
  it('keeps a fix that is 10 minutes old', () => {
    expect(isStale(0, 10 * 60_000)).toBe(false)
  })

  it('asks again once a fix is over 10 minutes old', () => {
    expect(isStale(0, 10 * 60_000 + 1)).toBe(true)
  })
})

describe('afterLocateError', () => {
  const found = { status: 'found', here: { lat: -31.96, lon: 115.83 } } as const

  it('keeps the last fix when asking again fails', () => {
    expect(afterLocateError(found, false)).toBe(found)
    expect(afterLocateError(found, true)).toBe(found)
  })

  it('says denied or failed when there is no fix yet', () => {
    expect(afterLocateError({ status: 'locating' }, true)).toEqual({
      status: 'denied',
    })
    expect(afterLocateError({ status: 'locating' }, false)).toEqual({
      status: 'failed',
    })
  })
})

describe('afterLocateSuccess', () => {
  const found = { status: 'found', here: { lat: -31.96, lon: 115.83 } } as const

  it('keeps the last position when a new fix is within 100 m', () => {
    expect(afterLocateSuccess(found, { lat: -31.9605, lon: 115.83 })).toBe(
      found,
    )
  })

  it('moves to a new fix further than 100 m away', () => {
    const moved = { lat: -31.963, lon: 115.83 }
    expect(afterLocateSuccess(found, moved)).toEqual({
      status: 'found',
      here: moved,
    })
  })

  it('takes the first fix', () => {
    const here = { lat: -31.96, lon: 115.83 }
    expect(afterLocateSuccess({ status: 'locating' }, here)).toEqual({
      status: 'found',
      here,
    })
  })
})
