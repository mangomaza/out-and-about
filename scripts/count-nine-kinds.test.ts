import { expect, it } from 'vitest'
import { countPlaces, historyFrom } from './count-nine-kinds.ts'
import type { OverpassElement } from './places.ts'

const today = '2026-12-14'
function node(
  id: number,
  tags: Record<string, string>,
  date = today,
): OverpassElement {
  return {
    type: 'node',
    id,
    tags,
    lat: -32,
    lon: 115.8,
    timestamp: date + 'T00:00:00Z',
  }
}

it('keeps the named playground over its second pin and leaves a different playground down the road', () => {
  const tags = { leisure: 'playground' }
  const { places: kept } = countPlaces(
    [
      node(1, tags),
      {
        ...node(2, { ...tags, name: 'Nature Play' }),
        type: 'way',
        lat: undefined,
        lon: undefined,
        center: { lat: -32.0001, lon: 115.8 },
      },
      { ...node(3, tags), lat: -32.001 },
      node(4, { leisure: 'dog_park' }),
      node(5, { sport: 'scooter;skateboard', leisure: 'pitch' }),
    ],
    [],
    today,
  )
  expect(kept.map((place) => place.id)).toEqual([
    'way/2',
    'node/3',
    'node/4',
    'node/5',
  ])
})

it('drops private, members-only and customer playgrounds and the ones on school grounds', () => {
  const restricted = [
    'private',
    'no',
    'members',
    'members_only',
    'customers',
  ].map((access, index) => ({
    ...node(index, { leisure: 'playground', access }),
    lat: -32.1,
  }))
  const corner = (lat: number, lon: number) => ({ lat, lon })
  const school: OverpassElement = {
    type: 'way',
    id: 8,
    tags: { amenity: 'school' },
    geometry: [
      corner(-31.99, 115.79),
      corner(-31.99, 115.81),
      corner(-32.01, 115.81),
      corner(-32.01, 115.79),
      corner(-31.99, 115.79),
    ],
  }
  expect(
    countPlaces(
      [
        ...restricted,
        school,
        node(9, { leisure: 'playground' }),
        node(10, { leisure: 'dog_park', membership: 'required' }),
        { ...node(11, { leisure: 'dog_park' }), lat: -33 },
      ],
      [],
      today,
    ).places,
  ).toEqual([])
})

it('uses the four and seven year cutoffs only for venues with neither hours nor a contact', () => {
  const library = { amenity: 'library', name: 'Branch' }
  const brewery = { amenity: 'pub', microbrewery: 'yes', name: 'Taproom' }
  const { places: kept } = countPlaces(
    [
      node(1, library, '2022-12-13'),
      node(2, library, '2022-12-14'),
      node(3, brewery, '2019-12-13'),
      node(4, brewery, '2019-12-14'),
      node(
        5,
        { ...library, name: 'Another', 'contact:phone': '123' },
        '2015-01-01',
      ),
      node(6, { ...brewery, name: 'Old brewery', opening_hours: 'closed' }),
      node(
        7,
        {
          amenity: 'theatre',
          name: 'The stage',
          opening_hours: 'Su 12:00-17:00',
        },
        '2015-01-01',
      ),
    ],
    [],
    today,
  )
  expect(kept.map((place) => place.id)).toEqual([
    'node/2',
    'node/4',
    'node/5',
    'node/7',
  ])
})

it('counts outings under Play without adding the swim school, lap pool or playgroup', () => {
  const centre = { leisure: 'sports_centre', sport: 'tennis;swimming' }
  const { places: kept } = countPlaces(
    [
      node(1, { ...centre, name: 'Waves' }),
      node(2, { ...centre, name: 'State Swim' }),
      node(3, {
        leisure: 'swimming_pool',
        access: 'yes',
        name: 'Waves Lap Pool',
      }),
      node(4, { leisure: 'indoor_play', name: 'Wembley Playgroup' }),
      node(5, { leisure: 'escape_game', name: 'Escape This' }),
      node(6, { leisure: 'playground', indoor: 'yes', name: 'Indoor Fun' }),
    ],
    [],
    today,
  )
  expect(kept.map((place) => place.kind)).toEqual([
    'Pool',
    'Play centre',
    'Play centre',
  ])
})

it('reads longitude first, drops demolished places and counts a heritage item with two points once', () => {
  const row = {
    item: { value: 'http://www.wikidata.org/entity/Q1' },
    point: { value: 'Point(115.8 -32)' },
    name: { value: 'Old Hotel' },
  }
  const history = historyFrom([
    row,
    { ...row, point: { value: 'Point(115.9 -32)' } },
    {
      ...row,
      item: { value: 'http://www.wikidata.org/entity/Q2' },
      end: { value: '1990' },
    },
  ])
  expect(countPlaces([], history, today).places).toEqual([
    { id: 'Q1', kind: 'History', name: 'Old Hotel', lat: -32, lon: 115.8 },
  ])
})

it('keeps the centre once for multiple pools, even beyond the distance used for doubles', () => {
  const centre: OverpassElement = {
    type: 'way',
    id: 1,
    tags: { leisure: 'sports_centre', name: 'Leisure Park' },
    bounds: {
      minlat: -32.003,
      maxlat: -31.997,
      minlon: 115.797,
      maxlon: 115.803,
    },
    geometry: [
      { lat: -32.003, lon: 115.797 },
      { lat: -31.997, lon: 115.797 },
      { lat: -31.997, lon: 115.803 },
      { lat: -32.003, lon: 115.803 },
      { lat: -32.003, lon: 115.797 },
    ],
  }
  const pool = { leisure: 'swimming_pool', access: 'yes' }
  const result = countPlaces(
    [
      centre,
      { ...node(2, pool), lat: -32.002 },
      { ...node(3, { ...pool, name: 'Main Basin' }), lat: -31.998 },
    ],
    [],
    today,
  )
  expect(result.places.map((place) => place.name)).toEqual(['Leisure Park'])
})

it('allows a council centre with evidence of hours past access=no, never a private or hotel pool', () => {
  const centre = {
    leisure: 'sports_centre',
    name: 'North Aquatic Centre',
    access: 'no',
    operator: 'City of Perth',
  }
  const result = countPlaces(
    [
      node(1, centre),
      node(2, { ...centre, website: 'https://example.org' }),
      {
        ...node(3, { ...centre, access: 'private', opening_hours: '24/7' }),
        lat: -32.1,
      },
      {
        ...node(4, { ...centre, access: 'yes', building: 'apartments' }),
        lat: -32.2,
      },
      {
        ...node(5, { ...centre, access: 'yes', tourism: 'hotel' }),
        lat: -32.3,
      },
      {
        ...node(
          6,
          { name: 'Scarborough Beach Pool', leisure: 'swimming_pool' },
          '2018-01-01',
        ),
        lat: -32.4,
      },
    ],
    [],
    today,
  )
  expect(result.places.map((place) => place.id)).toEqual(['node/2', 'node/6'])
})

it('drops homes, offices and school buildings unless another use allows a visit', () => {
  function row(id: number, type: string) {
    return {
      item: { value: 'http://www.wikidata.org/entity/Q' + id },
      point: { value: 'Point(115.8 -32)' },
      name: { value: 'Heritage place' },
      type: { value: type },
    }
  }
  const items = historyFrom([
    row(1, 'residence'),
    row(2, 'school building'),
    row(3, 'house'),
    row(3, 'local history museum'),
    row(4, 'office building'),
    row(4, 'open to the public'),
    row(5, 'office building'),
  ])
  const result = countPlaces([], items, today)
  expect(result.places.map((place) => place.id)).toEqual(['Q3', 'Q4'])
  expect(result.droppedHistory.map((place) => place.id)).toEqual([
    'Q1',
    'Q2',
    'Q5',
  ])
})

it('requires a venue at a brewery or winery, even when the business has a website', () => {
  const winery = { craft: 'winery', website: 'https://example.org' }
  const result = countPlaces(
    [
      node(1, { ...winery, name: 'Estate Wines' }),
      node(2, { ...winery, name: 'Head Office', opening_hours: '24/7' }),
      node(3, { ...winery, name: 'Estate cellar', tourism: 'wine_cellar' }),
      node(4, { craft: 'brewery', name: 'South', amenity: 'restaurant' }),
      node(5, { ...winery, name: 'North', opening_hours: 'Sa 11:00-16:00' }),
      node(6, { name: 'Wholesale', microbrewery: 'yes' }),
    ],
    [],
    today,
  )
  expect(result.places.map((place) => place.id)).toEqual([
    'node/3',
    'node/4',
    'node/5',
  ])
})

it('does not count a cricket ground just because a pool sits inside it', () => {
  const ground: OverpassElement = {
    type: 'way',
    id: 9,
    tags: { leisure: 'stadium', name: 'Test Ground', sport: 'cricket' },
    bounds: {
      minlat: -32.003,
      maxlat: -31.997,
      minlon: 115.797,
      maxlon: 115.803,
    },
    geometry: [
      { lat: -32.003, lon: 115.797 },
      { lat: -31.997, lon: 115.797 },
      { lat: -31.997, lon: 115.803 },
      { lat: -32.003, lon: 115.803 },
      { lat: -32.003, lon: 115.797 },
    ],
  }
  const pool = {
    ...node(10, { leisure: 'swimming_pool', access: 'yes' }),
    lat: -32,
  }
  expect(countPlaces([ground, pool], [], today).places).toEqual([])
})
