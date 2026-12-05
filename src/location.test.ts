import { describe, expect, it } from 'vitest'
import { isStale, positionFromQuery } from './location.ts'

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
