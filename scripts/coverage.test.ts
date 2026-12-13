import { it, expect } from 'vitest'
import { coverageOf, coverageDrops } from './coverage.ts'

it('counts suburbs missing each kind at both distances and the median of distinct kinds on foot', () => {
  const suburbs = [0, 5, 30].map((km) => ({
    name: String(km),
    lat: -32 + km * 0.009,
    lon: 115.8,
  }))
  const coverage = coverageOf(
    [
      { ...suburbs[0], id: 'node/1', kind: 'park' },
      { ...suburbs[0], id: 'node/2', kind: 'park' },
      { ...suburbs[0], id: 'node/3', kind: 'cafe' },
      { ...suburbs[2], id: 'node/4', kind: 'cafe' },
    ],
    suburbs,
  )
  expect(coverage.byKind.park).toEqual({ walk: 2, drive: 1 })
  expect(coverage.byKind.cafe).toEqual({ walk: 1, drive: 0 })
  expect(coverage.byKind.market).toEqual({ walk: 3, drive: 3 })
  expect(coverage.byKind).not.toHaveProperty('event')
  expect(coverage.medianKinds).toBe(1)
})

it('reports a rise of more than 20 at either distance, and nothing on the first run', () => {
  const before = coverageOf([], [])
  const after = coverageOf([], [])
  after.byKind.park = { walk: 20, drive: 5 }
  after.byKind.bar = { walk: 21, drive: 6 }
  before.byKind.cafe = { walk: 40, drive: 0 }
  after.byKind.cafe = { walk: 40, drive: 22 }
  expect(coverageDrops(after)).toEqual([])
  const report = coverageDrops(after, before).join('\n')
  expect(report).toContain('bar')
  expect(report).toContain('2 km')
  expect(report).toContain('cafe')
  expect(report).toContain('15 km')
  expect(report).not.toContain('park')
})
