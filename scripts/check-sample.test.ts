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
const art: Place = { ...cafe, id: 'overture/two', kind: 'art' }
const market: Place = { ...cafe, id: 'atp/shop/3', kind: 'market' }

it('draws a repeatable sample of up to 100 new IDs in each group', () => {
  const more = Array.from({ length: 130 }, (_, index) => ({
    ...cafe,
    id: 'node/' + (index + 10),
  }))
  const places = [...more, cafe, art, market]
  const sample = checkSample(places, [cafe])
  expect(sample).toEqual(checkSample([...places].reverse(), [cafe]))
  expect(sample).not.toEqual(checkSample(places, [cafe], 'another seed'))
  expect(new Set(sample.map((row) => row.id)).size).toBe(102)
  expect(sample.some((row) => row.id === cafe.id)).toBe(false)
  expect(sample.filter((row) => row.group === 'food')).toHaveLength(100)
  expect(sample).toContainEqual(
    expect.objectContaining({
      id: art.id,
      group: 'outdoor',
      source: 'overture',
    }),
  )
  expect(sample).toContainEqual(
    expect.objectContaining({ id: market.id, group: 'culture', source: 'atp' }),
  )
})

it('round trips quotes, commas and line breaks and tallies real_open by group and source', () => {
  const csv = sampleCsv(
    checkSample([cafe, { ...cafe, id: 'overture/1' }, market], []),
  )
  expect(csv.startsWith('id,group,kind,name,source,lat,lon,verdict\n')).toBe(
    true,
  )
  const marked = csv
    .replace('osm,-31.95,115.8,', 'osm,-31.95,115.8,real_open')
    .replace(/,$/gm, ',closed')
  expect(tally(marked)).toMatchObject({
    food: { realOpen: 1, total: 2 },
    culture: { realOpen: 0, total: 1 },
    osm: { realOpen: 1, total: 1 },
    overture: { realOpen: 0, total: 1 },
    atp: { realOpen: 0, total: 1 },
  })
})
