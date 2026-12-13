import { it, expect } from 'vitest'
import type { Place } from '../src/place.ts'
import { checkSample, sampleCsv, tally } from './check-sample.ts'

const cafe: Place = {
  id: 'node/1',
  kind: 'cafe',
  name: 'Beans, "more"\nand coffee',
  lat: -31.95,
  lon: 115.8,
}
const art: Place = { ...cafe, id: 'node/2', kind: 'art' }
const market: Place = { ...cafe, id: 'atp/shop/3', kind: 'market' }

it('draws a repeatable sample of up to 100 new IDs in each group', () => {
  const more = Array.from({ length: 130 }, (_, index) => ({
    ...cafe,
    id: 'node/' + (index + 10),
  }))
  const places = [...more, cafe, art, market]
  const sample = checkSample(places, [cafe], '2026-12-13')
  expect(sample).toEqual(
    checkSample([...places].reverse(), [cafe], '2026-12-13'),
  )
  const next = checkSample(places, [cafe], '2026-12-14')
  const ids = (rows: typeof sample) => new Set(rows.map((row) => row.id))
  expect(ids(sample)).not.toEqual(ids(next))
  expect(ids(sample).size).toBe(102)
  expect(sample.some((row) => row.id === cafe.id)).toBe(false)
  expect(sample.filter((row) => row.group === 'food')).toHaveLength(100)
  expect(sample).toContainEqual(
    expect.objectContaining({
      id: art.id,
      group: 'outdoor',
      source: 'osm',
    }),
  )
  expect(sample).toContainEqual(
    expect.objectContaining({ id: market.id, group: 'culture', source: 'atp' }),
  )
})

it('can leave previous IDs out of food while drawing outdoor and culture again', () => {
  const previous = sampleCsv(checkSample([cafe, art, market], [], '2026-12-12'))
  const fresh = { ...cafe, id: 'node/4' }
  const sample = checkSample(
    [cafe, fresh, art, market],
    [],
    '2026-12-13',
    previous,
  )
  expect(sample.map(({ id }) => id)).toEqual([fresh.id, art.id, market.id])
})

it('round trips quotes, commas and line breaks and tallies real_open by group and source', () => {
  const csv = sampleCsv(
    checkSample([cafe, { ...cafe, id: 'way/1' }, market], [], '2026-12-13'),
  )
  expect(csv.startsWith('id,group,kind,name,source,lat,lon,verdict\n')).toBe(
    true,
  )
  const marked = csv
    .replace('osm,-31.95,115.8,', 'osm,-31.95,115.8,real_open')
    .replace(/,$/gm, ',closed')
  expect(tally(marked).counts).toMatchObject({
    food: { realOpen: 1, total: 2 },
    culture: { realOpen: 0, total: 1 },
    osm: { realOpen: 1, total: 2 },
    atp: { realOpen: 0, total: 1 },
  })
})

it('counts only filled verdicts and reports progress through the draw', () => {
  const csv = sampleCsv(checkSample([cafe, art, market], [], '2026-12-13'))
  const marked = csv
    .replace('osm,-31.95,115.8,', 'osm,-31.95,115.8,real_open')
    .replace('atp,-31.95,115.8,', 'atp,-31.95,115.8,  ')
  expect(tally(marked)).toEqual({
    checked: 1,
    drawn: 3,
    counts: {
      food: { realOpen: 1, total: 1 },
      osm: { realOpen: 1, total: 1 },
    },
  })
})
