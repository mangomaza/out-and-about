import { describe, expect, it } from 'vitest'
import type { Facility, Kind, Place, Point } from '../src/place.ts'
import { withChainHours } from './all-the-places.ts'
import { placesWithHours } from './opening-hours.ts'
import {
  buildQuery,
  PERTH_BBOX,
  type FacilityPoint,
  facilitiesIn,
  filterUnlisted,
  isInsideRing,
  isSameName,
  joinRings,
  mergeDoubles,
  placesThatShip,
  shippedPlaces,
  shippedSuburbs,
  suburbsIn,
  toJsonLines,
  toPlaces,
  type OverpassElement,
} from './places.ts'

const square: Point[] = [
  [-31.9, 115.8],
  [-31.9, 115.81],
  [-31.91, 115.81],
  [-31.91, 115.8],
  [-31.9, 115.8],
]

it('asks for named lookouts, named art and venues without hours', () => {
  const query = buildQuery(PERTH_BBOX)
  expect(query).toContain('node[tourism=viewpoint][name];')
  expect(query).not.toContain('[opening_hours]')
  expect(query).toContain('nwr[tourism=artwork][name];')
})

it('requests edit dates for places, including zoo outlines, but not facilities', () => {
  const query = buildQuery(PERTH_BBOX)
  const [places, facilities] = query.split('out center meta;')
  expect(places).toContain(
    'way[tourism=zoo];relation[tourism=zoo];);\nout geom meta;',
  )
  expect(places).toContain('cafe|ice_cream')
  expect(places).toContain('museum|gallery|aquarium')
  expect(places).not.toContain('playground')
  expect(facilities).toContain('playground|dog_park')
  expect(facilities).toContain('toilets|bbq|shelter|drinking_water|shower')
  expect(facilities.trim()).toMatch(/out center;$/)
  expect(facilities).not.toContain('meta')
})

describe('places with no hours at the 13 Dec 2026 pull', () => {
  const cafe: OverpassElement = {
    type: 'node',
    id: 1,
    lat: -31.905,
    lon: 115.805,
    tags: { name: 'Jamaica Blue', amenity: 'cafe' },
    timestamp: '2019-12-12T23:59:59Z',
  }
  const pull = (
    element: OverpassElement,
    branches: Parameters<typeof withChainHours>[1] = [],
  ) => {
    const elements = [element]
    const merged = withChainHours(toPlaces(elements), branches)
    return filterUnlisted(merged, elements, '2026-12-13')
  }

  it('drops a café last edited on 12 Dec 2019 and keeps one edited on 13 Dec', () => {
    expect(pull(cafe)).toMatchObject({ kept: [], dropped: [{ kind: 'cafe' }] })
    expect(
      pull({ ...cafe, timestamp: '2019-12-13T00:00:00Z' }).kept,
    ).toMatchObject([{ kind: 'cafe' }])
  })

  it.each([
    'website',
    'contact:website',
    'phone',
    'contact:phone',
    'contact:facebook',
    'contact:instagram',
    'wikidata',
  ])('keeps an old café with only %s', (tag) => {
    expect(
      pull({ ...cafe, tags: { ...cafe.tags, [tag]: 'listed' } }).kept,
    ).toHaveLength(1)
  })

  it('drops a café without an edit date or contact details', () => {
    expect(pull({ ...cafe, timestamp: undefined }).kept).toEqual([])
  })

  it('keeps an old café with listed hours', () => {
    expect(
      pull({ ...cafe, tags: { ...cafe.tags, opening_hours: 'Mo 08:00-15:00' } })
        .kept,
    ).toMatchObject([{ id: 'node/1', openingHours: 'Mo 08:00-15:00' }])
  })

  it('keeps an old café once All the Places fills its hours and a new branch without hours', () => {
    const branch = {
      id: 'atp/jamaica_blue_au/1',
      name: 'Jamaica Blue',
      brand: 'Jamaica Blue',
      kind: 'cafe' as const,
      lat: -31.905,
      lon: 115.805,
    }
    expect(
      pull(cafe, [
        { ...branch, openingHours: 'Mo 08:00-15:00' },
        { ...branch, id: 'atp/jamaica_blue_au/2', lat: -31.95 },
      ]).kept,
    ).toMatchObject([
      { id: 'node/1', openingHours: 'Mo 08:00-15:00' },
      { id: 'atp/jamaica_blue_au/2' },
    ])
  })

  it('drops a museum last edited on 12 Dec 2022 and keeps one edited on 13 Dec', () => {
    const museum = { ...cafe, tags: { tourism: 'museum', name: 'Museum' } }
    expect(pull({ ...museum, timestamp: '2022-12-12T23:59:59Z' }).kept).toEqual(
      [],
    )
    expect(
      pull({ ...museum, timestamp: '2022-12-13T00:00:00Z' }).kept,
    ).toMatchObject([{ kind: 'museum' }])
  })

  it('ships an old park without contact details', () => {
    const park = {
      ...cafe,
      type: 'way' as const,
      tags: { leisure: 'park', name: 'Kings Park' },
      geometry: square.map(([lat, lon]) => ({ lat, lon })),
    }
    expect(shippedPlaces(pull(park).kept)).toMatchObject([{ kind: 'park' }])
  })
})

describe('isSameName', () => {
  it.each([
    ['The Wild Fig Cafe', 'The Wild Fig'],
    ['Balmoral Hotel', 'The Balmoral'],
    ['Canning River Cafe', 'Canning River Café'],
    ['Dôme', 'Dome Coffee Morley'],
    ['Tavern and Kitchen at Séa-View', 'Sea View Inn'],
  ])('matches %s with %s in either order', (first, second) => {
    expect(isSameName(first, second)).toBe(true)
    expect(isSameName(second, first)).toBe(true)
  })

  it.each([
    ['C Restaurant', 'Brookfield Place Food Court'],
    ['Cafe', 'Bar Cafe'],
    ['Fig Bistro', 'The Wild Fig Pub'],
  ])(
    'keeps %s and %s apart when too little of the name remains',
    (first, second) => {
      expect(isSameName(first, second)).toBe(false)
      expect(isSameName(second, first)).toBe(false)
    },
  )
})

describe('toPlaces', () => {
  it('turns a named viewpoint into a lookout at its own position', () => {
    const places = toPlaces([
      {
        type: 'node',
        id: 1,
        lat: -31.96,
        lon: 115.84,
        tags: { tourism: 'viewpoint', name: 'Kings Park Lookout' },
      },
    ])
    expect(places).toEqual([
      {
        id: 'node/1',
        kind: 'lookout',
        name: 'Kings Park Lookout',
        lat: -31.96,
        lon: 115.84,
      },
    ])
  })

  it('places a walk trail at the centre Overpass gives it', () => {
    const [walk] = toPlaces([
      {
        type: 'relation',
        id: 2,
        center: { lat: -32.01, lon: 115.75 },
        tags: { route: 'hiking', name: 'Coast Walk' },
      },
    ])
    expect(walk).toMatchObject({ kind: 'walk', lat: -32.01, lon: 115.75 })
  })

  it("works out a trail's length, shape and start from its ways, without its side trips", () => {
    const places = toPlaces([
      {
        type: 'relation',
        id: 3,
        bounds: {
          minlat: -32.0,
          minlon: 115.9,
          maxlat: -32.0,
          maxlon: 115.921,
        },
        tags: { route: 'foot', name: 'River Walk' },
        members: [
          {
            type: 'way',
            role: '',
            geometry: [
              { lat: -32.0, lon: 115.9 },
              { lat: -32.0, lon: 115.921 },
            ],
          },
          {
            type: 'way',
            role: 'excursion',
            geometry: [
              { lat: -32.0, lon: 115.91 },
              { lat: -32.01, lon: 115.91 },
            ],
          },
          { type: 'node', role: 'guidepost' },
        ],
      },
      // A car park about 170 m from the east end
      {
        type: 'way',
        id: 4,
        center: { lat: -32.0015, lon: 115.921 },
        tags: { amenity: 'parking' },
      },
    ])
    expect(places).toEqual([
      expect.objectContaining({
        id: 'relation/3',
        walk: { km: 2, start: [-32.0, 115.921], loop: false },
      }),
    ])
  })

  it('marks a beach on the sea, and leaves one on the river or a lake alone', () => {
    const places = toPlaces([
      {
        type: 'way',
        id: 1,
        center: { lat: -31.99, lon: 115.75 },
        tags: { natural: 'beach', name: 'Cottesloe Beach' },
      },
      { type: 'sea_beach', id: 1, tags: { osm_type: 'way' } },
      {
        type: 'way',
        id: 2,
        center: { lat: -32.0, lon: 115.85 },
        tags: { natural: 'beach', name: 'Como Beach' },
      },
      // The same number on a node isn't the same beach
      { type: 'sea_beach', id: 2, tags: { osm_type: 'node' } },
    ])
    expect(places.map(({ name, sea }) => [name, sea])).toEqual([
      ['Cottesloe Beach', true],
      ['Como Beach', undefined],
    ])
  })

  it('keeps a park outline and puts the park in the middle of its bounds', () => {
    const [park] = toPlaces([
      {
        type: 'way',
        id: 3,
        bounds: {
          minlat: -31.91,
          minlon: 115.8,
          maxlat: -31.9,
          maxlon: 115.81,
        },
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { leisure: 'park', name: 'Square Park', wikidata: 'Q1' },
      },
    ])
    expect(park).toMatchObject({
      kind: 'park',
      lat: -31.905,
      lon: 115.805,
      wikidata: 'Q1',
      outline: [square],
    })
  })

  it('turns a named nature reserve into a walk with its outline', () => {
    const [reserve] = toPlaces([
      {
        type: 'way',
        id: 4,
        bounds: {
          minlat: -31.91,
          minlon: 115.8,
          maxlat: -31.9,
          maxlon: 115.81,
        },
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { leisure: 'nature_reserve', name: 'Bold Park' },
      },
    ])
    expect(reserve).toMatchObject({ kind: 'walk', outline: [square] })
  })

  it('builds a multipolygon park outline from its outer ways and skips the holes', () => {
    const toLatLon = (points: Point[]) =>
      points.map(([lat, lon]) => ({ lat, lon }))
    const [park] = toPlaces([
      {
        type: 'relation',
        id: 4,
        bounds: {
          minlat: -31.91,
          minlon: 115.8,
          maxlat: -31.9,
          maxlon: 115.81,
        },
        members: [
          {
            type: 'way',
            role: 'outer',
            geometry: toLatLon(square.slice(0, 3)),
          },
          { type: 'way', role: 'outer', geometry: toLatLon(square.slice(2)) },
          { type: 'way', role: 'inner', geometry: toLatLon(square) },
        ],
        tags: { leisure: 'park', name: 'Split Park' },
      },
    ])
    expect(park.outline).toEqual([square])
  })

  it('drops a lookout inside a zoo even when the fence has no centre', () => {
    const places = toPlaces([
      {
        type: 'way',
        id: 6,
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { tourism: 'zoo', name: 'Perth Zoo' },
      },
      {
        type: 'node',
        id: 7,
        lat: -31.905,
        lon: 115.805,
        tags: { tourism: 'viewpoint', name: 'Tiger enclosure' },
      },
      {
        type: 'node',
        id: 8,
        lat: -31.95,
        lon: 115.805,
        tags: { tourism: 'viewpoint', name: 'Mount Eliza Lookout' },
      },
    ])
    expect(places.map((place) => place.name)).toEqual(['Mount Eliza Lookout'])
  })

  it('drops a nature reserve inside a zoo too', () => {
    const inner: Point[] = [
      [-31.902, 115.802],
      [-31.902, 115.808],
      [-31.908, 115.808],
      [-31.908, 115.802],
      [-31.902, 115.802],
    ]
    const places = toPlaces([
      {
        type: 'way',
        id: 6,
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { tourism: 'zoo', name: 'Perth Zoo' },
      },
      {
        type: 'way',
        id: 9,
        bounds: {
          minlat: -31.908,
          minlon: 115.802,
          maxlat: -31.902,
          maxlon: 115.808,
        },
        geometry: inner.map(([lat, lon]) => ({ lat, lon })),
        tags: { leisure: 'nature_reserve', name: 'Perth Zoo Other' },
      },
    ])
    expect(places).toEqual([])
  })

  it('drops everything on an island out in the sea, the island too', () => {
    const carnac: OverpassElement = {
      type: 'way',
      id: 6,
      bounds: {
        minlat: -31.91,
        minlon: 115.8,
        maxlat: -31.9,
        maxlon: 115.81,
      },
      geometry: square.map(([lat, lon]) => ({ lat, lon })),
      tags: {
        leisure: 'nature_reserve',
        natural: 'coastline',
        place: 'islet',
        name: 'Carnac Island',
        wikidata: 'Q3289994',
      },
    }
    // Overpass prints it once with the reserves and again with the islands
    const places = toPlaces([
      carnac,
      carnac,
      {
        type: 'node',
        id: 7,
        lat: -31.905,
        lon: 115.805,
        tags: { tourism: 'viewpoint', name: 'Lookout' },
      },
    ])
    expect(places).toEqual([])
  })

  it('drops a place on an island that comes in as a multipolygon', () => {
    const toLatLon = (points: Point[]) =>
      points.map(([lat, lon]) => ({ lat, lon }))
    const places = toPlaces([
      {
        type: 'relation',
        id: 21701685,
        members: [{ type: 'way', role: 'outer', geometry: toLatLon(square) }],
        tags: { place: 'island', name: 'Garden Island' },
      },
      {
        type: 'node',
        id: 8,
        lat: -31.905,
        lon: 115.805,
        tags: { natural: 'beach', name: 'Sulphur Bay' },
      },
    ])
    expect(places).toEqual([])
  })

  it('drops a place on a multipolygon island that is a reserve as well', () => {
    const garden: OverpassElement = {
      type: 'relation',
      id: 21701685,
      members: [
        {
          type: 'way',
          role: 'outer',
          geometry: square.map(([lat, lon]) => ({ lat, lon })),
        },
      ],
      tags: {
        place: 'island',
        leisure: 'nature_reserve',
        name: 'Garden Island',
      },
    }
    const places = toPlaces([
      garden,
      garden,
      {
        type: 'node',
        id: 8,
        lat: -31.905,
        lon: 115.805,
        tags: { natural: 'beach', name: 'Sulphur Bay' },
      },
    ])
    expect(places).toEqual([])
  })

  it('drops a strip of sand on an island whose pin sits out in the water', () => {
    // Runs from inside the island's west edge out past it, so the middle of its bounds is offshore
    const strip: Point[] = [
      [-31.9, 115.799],
      [-31.9, 115.8005],
      [-31.91, 115.8005],
      [-31.91, 115.799],
      [-31.9, 115.799],
    ]
    const places = toPlaces([
      {
        type: 'node',
        id: 10,
        lat: -31.9,
        lon: 115.79,
        tags: { place: 'suburb', name: 'Shoalwater' },
      },
      {
        type: 'way',
        id: 11,
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { natural: 'coastline', place: 'islet', name: 'Penguin Island' },
      },
      {
        type: 'way',
        id: 12,
        bounds: {
          minlat: -31.91,
          minlon: 115.799,
          maxlat: -31.9,
          maxlon: 115.8005,
        },
        geometry: strip.map(([lat, lon]) => ({ lat, lon })),
        tags: { natural: 'beach' },
      },
    ])
    expect(places).toEqual([])
  })

  it('keeps a park on a river island', () => {
    const [kuljak] = toPlaces([
      {
        type: 'way',
        id: 9,
        bounds: {
          minlat: -31.91,
          minlon: 115.8,
          maxlat: -31.9,
          maxlon: 115.81,
        },
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { leisure: 'park', place: 'islet', name: 'Kuljak Island' },
      },
    ])
    expect(kuljak).toMatchObject({ kind: 'park', name: 'Kuljak Island' })
  })

  it('drops a place tagged as not open to the public', () => {
    const places = toPlaces([
      {
        type: 'node',
        id: 10,
        lat: -31.9,
        lon: 115.8,
        tags: { natural: 'beach', name: 'Members Beach', access: 'private' },
      },
      {
        type: 'node',
        id: 11,
        lat: -31.9,
        lon: 115.8,
        tags: { natural: 'beach', name: 'Bird Beach', access: 'no' },
      },
      {
        type: 'node',
        id: 12,
        lat: -31.9,
        lon: 115.8,
        tags: { natural: 'beach', name: 'Open Beach', access: 'yes' },
      },
    ])
    expect(places.map((place) => place.name)).toEqual(['Open Beach'])
  })

  it('keeps a café with no hours but leaves out unrelated shops and an unplaceable beach', () => {
    const elements: OverpassElement[] = [
      {
        type: 'node',
        id: 5,
        lat: 0,
        lon: 0,
        tags: { amenity: 'cafe', name: 'Cafe' },
      },
      {
        type: 'node',
        id: 6,
        lat: 0,
        lon: 0,
        tags: { shop: 'bakery', name: 'Bakery', opening_hours: '24/7' },
      },
      {
        type: 'node',
        id: 8,
        lat: 0,
        lon: 0,
        tags: {
          shop: 'confectionery',
          name: 'Lolly shop',
          opening_hours: 'Mo-Su 09:00-17:00',
        },
      },
      { type: 'node', id: 7, lat: 0, lon: 0, tags: { natural: 'beach' } },
    ]
    expect(toPlaces(elements)).toStrictEqual([
      { id: 'node/5', name: 'Cafe', kind: 'cafe', lat: 0, lon: 0 },
    ])
  })

  const suburbNode = (
    id: number,
    name: string,
    lat: number,
  ): OverpassElement => ({
    type: 'node',
    id,
    lat,
    lon: 115.8,
    tags: { place: 'suburb', name },
  })

  it.each(['park', 'nature_reserve'])(
    'drops unnamed viewpoints both inside a %s and near a suburb',
    (leisure) => {
      const viewpoint = (id: number, lat: number): OverpassElement => ({
        type: 'node',
        id,
        lat,
        lon: 115.805,
        tags: { tourism: 'viewpoint' },
      })
      const places = toPlaces([
        viewpoint(1, -31.905),
        viewpoint(2, -31.95),
        suburbNode(3, 'Subiaco', -31.95),
        suburbNode(4, 'Morley', -31.88),
        {
          type: 'way',
          id: 5,
          tags: { leisure, name: 'Kings Park' },
          geometry: square.map(([lat, lon]) => ({ lat, lon })),
        },
      ])
      expect(
        placesThatShip(places).filter((place) => place.kind === 'lookout'),
      ).toEqual([])
    },
  )

  it('turns a café with opening hours into a café with its hours and suburb', () => {
    const places = toPlaces([
      suburbNode(30, 'Mount Lawley', -31.93),
      suburbNode(31, 'Inglewood', -31.9),
      {
        type: 'node',
        id: 32,
        lat: -31.931,
        lon: 115.8,
        tags: {
          amenity: 'cafe',
          name: 'Bread & Butter',
          opening_hours: 'Mo-Fr 07:00-15:00',
          cuisine: 'coffee_shop',
        },
      },
    ])
    expect(places).toEqual([
      {
        id: 'node/32',
        kind: 'cafe',
        name: 'Bread & Butter',
        lat: -31.931,
        lon: 115.8,
        suburb: 'Mount Lawley',
        openingHours: 'Mo-Fr 07:00-15:00',
      },
    ])
  })

  it('sorts the new kinds out by their tags', () => {
    const hours = { opening_hours: 'Mo-Su 10:00-17:00' }
    const kinds = (
      [
        { amenity: 'ice_cream' },
        { shop: 'ice_cream' },
        { amenity: 'bar' },
        { amenity: 'pub' },
        { tourism: 'museum' },
        { tourism: 'gallery' },
      ] as Record<string, string>[]
    ).map(
      (tags, index) =>
        toPlaces([
          {
            type: 'node',
            id: index,
            lat: -31.95,
            lon: 115.86,
            tags: { ...tags, ...hours, name: `Place ${index}` },
          },
        ])[0].kind,
    )
    expect(kinds).toEqual([
      'dessert',
      'dessert',
      'bar',
      'bar',
      'museum',
      'gallery',
    ])
  })

  const withTags = (tags: Record<string, string>, index = 0) =>
    toPlaces([
      {
        type: 'node',
        id: index,
        lat: -31.95,
        lon: 115.86,
        tags: { opening_hours: 'Mo-Su 10:00-21:00', name: 'T4', ...tags },
      },
    ])[0]

  it('puts a bubble tea café under Sweet treat rather than Coffee', () => {
    expect(
      withTags({
        amenity: 'cafe',
        cuisine: 'bubble_tea',
        name: 'T4 Tea For U',
      }),
    ).toMatchObject({ kind: 'dessert', treat: 'bubble tea' })
  })

  it('goes by the first cuisine only, so a café that also does cake stays a café', () => {
    const sorted = (
      [
        { amenity: 'cafe', cuisine: 'waffle;dessert' },
        { amenity: 'cafe', cuisine: 'coffee_shop;cake' },
        { amenity: 'restaurant', cuisine: 'moroccan;cake' },
        { amenity: 'restaurant', cuisine: 'dessert' },
        { amenity: 'cafe' },
      ] as Record<string, string>[]
    ).map((tags) => {
      const { kind, treat } = withTags(tags)
      return { kind, treat }
    })
    expect(sorted).toEqual([
      { kind: 'dessert', treat: 'waffles' },
      { kind: 'cafe', treat: undefined },
      { kind: 'restaurant', treat: undefined },
      { kind: 'dessert', treat: 'dessert' },
      { kind: 'cafe', treat: undefined },
    ])
  })

  it('counts cake and chocolate shops and sweet takeaways as sweet treats, but no other takeaway', () => {
    const elements = (
      [
        { shop: 'pastry' },
        { shop: 'chocolate' },
        { amenity: 'fast_food', cuisine: 'donut' },
        { amenity: 'fast_food', cuisine: 'burger;donut' },
      ] as Record<string, string>[]
    ).map((tags, index) => ({
      type: 'node' as const,
      id: index,
      lat: -31.95,
      lon: 115.86,
      tags: { ...tags, opening_hours: 'Mo-Su 10:00-21:00', name: `${index}` },
    }))
    expect(
      toPlaces(elements).map(({ name, kind, treat }) => ({
        name,
        kind,
        treat,
      })),
    ).toEqual([
      { name: '0', kind: 'dessert', treat: 'cakes' },
      { name: '1', kind: 'dessert', treat: 'chocolate' },
      { name: '2', kind: 'dessert', treat: 'doughnuts' },
    ])
  })

  it('says what each sweet treat is in a word', () => {
    const treats = [
      'dessert',
      'frozen_yogurt',
      'bubble_tea',
      'donut',
      'cake',
      'crepe',
      'waffle',
      'pancake',
      'churro',
    ].map((cuisine) => withTags({ amenity: 'cafe', cuisine }).treat)
    expect(treats).toEqual([
      'dessert',
      'frozen yoghurt',
      'bubble tea',
      'doughnuts',
      'cakes',
      'crêpes',
      'waffles',
      'pancakes',
      'churros',
    ])
  })

  it('leaves ice cream and gelato as plain ice cream, with no word of their own', () => {
    const iceCream = (
      [
        { amenity: 'ice_cream' },
        { shop: 'ice_cream' },
        { amenity: 'ice_cream', cuisine: 'bubble_tea' },
        { amenity: 'cafe', cuisine: 'gelato' },
        { amenity: 'fast_food', cuisine: 'ice_cream' },
      ] as Record<string, string>[]
    ).map((tags) => withTags(tags))
    expect(iceCream.map(({ kind }) => kind)).toEqual(Array(5).fill('dessert'))
    expect(iceCream.filter((place) => 'treat' in place)).toEqual([])
  })

  it('keeps pubs with the bars, but marks them as pubs', () => {
    const pub = withTags({ amenity: 'pub' })
    const bar = withTags({ amenity: 'bar' })
    expect(pub).toMatchObject({ kind: 'bar', pub: true })
    expect(bar.kind).toBe('bar')
    expect('pub' in bar).toBe(false)
  })

  it('says what a restaurant serves, by where the food is from or by the dish', () => {
    const served = [
      'thai',
      'sri_lankan',
      'pizza',
      'fish_and_chips',
      'dim_sum',
    ].map((cuisine) => withTags({ amenity: 'restaurant', cuisine }).cuisine)
    expect(served).toEqual([
      'Thai',
      'Sri Lankan',
      'pizza',
      'fish and chips',
      'yum cha',
    ])
  })

  it('goes by the first cuisine, and says nothing for one it does not know or that says nothing', () => {
    const served = (
      [
        { amenity: 'restaurant', cuisine: 'japanese;sushi' },
        { amenity: 'restaurant', cuisine: 'international' },
        { amenity: 'restaurant', cuisine: 'regional' },
        { amenity: 'restaurant', cuisine: 'Mod Oz' },
        { amenity: 'restaurant' },
        { amenity: 'cafe', cuisine: 'italian' },
      ] as Record<string, string>[]
    ).map((tags) => withTags(tags))
    expect(served.map((place) => place.cuisine)).toEqual([
      'Japanese',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect(served.filter((place) => 'cuisine' in place)).toHaveLength(1)
  })

  it('sorts restaurants, markets, zoos and aquariums out by their tags', () => {
    const hours = { opening_hours: 'Sa 08:00-12:00' }
    const kinds = (
      [
        { amenity: 'restaurant' },
        { amenity: 'marketplace' },
        { tourism: 'zoo' },
        { tourism: 'aquarium' },
      ] as Record<string, string>[]
    ).map(
      (tags, index) =>
        toPlaces([
          {
            type: 'node',
            id: index,
            lat: -31.95,
            lon: 115.86,
            tags: { ...tags, ...hours, name: `Place ${index}` },
          },
        ])[0].kind,
    )
    expect(kinds).toEqual(['restaurant', 'market', 'zoo', 'aquarium'])
  })

  const artwork = (id: number, tags: Record<string, string>) => ({
    type: 'node' as const,
    id,
    lat: -31.95,
    lon: 115.86,
    tags: { tourism: 'artwork', name: `Artwork ${id}`, ...tags },
  })

  it('turns sculptures, statues, murals and installations into public art, with no hours', () => {
    const places = toPlaces([
      artwork(1, { artwork_type: 'sculpture' }),
      artwork(2, { artwork_type: 'statue' }),
      artwork(3, { artwork_type: 'mural' }),
      artwork(4, { artwork_type: 'installation' }),
    ])
    expect(places.map(({ kind }) => kind)).toEqual(['art', 'art', 'art', 'art'])
    expect(places[0]).toEqual({
      id: 'node/1',
      kind: 'art',
      name: 'Artwork 1',
      lat: -31.95,
      lon: 115.86,
    })
  })

  it('keeps a named sculpture but drops untyped art and an unnamed mural', () => {
    const places = toPlaces([
      artwork(1, {}),
      artwork(4, { artwork_type: 'sculpture' }),
      artwork(2, { name: '', artwork_type: 'mural' }),
      suburbNode(3, 'Perth', -31.95),
    ])
    expect(placesThatShip(places)).toMatchObject([
      { id: 'node/4', kind: 'art', name: 'Artwork 4' },
    ])
  })

  it('leaves out plaques, memorials, stones, shops and amenities', () => {
    expect(
      toPlaces([
        artwork(5, { artwork_type: 'plaque' }),
        artwork(6, { artwork_type: 'stone' }),
        artwork(7, { artwork_type: 'memorial' }),
        artwork(8, { artwork_type: 'bust_plaque' }),
        artwork(9, { shop: 'art', artwork_type: 'mural' }),
        artwork(10, { amenity: 'cafe', artwork_type: 'mural' }),
        artwork(11, { name: '' }),
      ]),
    ).toEqual([])
  })

  const perthZoo: OverpassElement = {
    type: 'way',
    id: 60,
    bounds: { minlat: -31.91, minlon: 115.8, maxlat: -31.9, maxlon: 115.81 },
    geometry: square.map(([lat, lon]) => ({ lat, lon })),
    tags: {
      tourism: 'zoo',
      name: 'Perth Zoo',
      opening_hours: 'Mo-Su,PH 09:00-17:00',
    },
  }

  it('keeps a zoo with opening hours, though its pin is inside its own fence', () => {
    expect(toPlaces([perthZoo])).toMatchObject([
      { id: 'way/60', kind: 'zoo', name: 'Perth Zoo' },
    ])
  })

  it('drops an exhibit mapped as a zoo inside the zoo, and the art in there', () => {
    const places = toPlaces([
      perthZoo,
      {
        type: 'way',
        id: 61,
        center: { lat: -31.905, lon: 115.805 },
        tags: {
          tourism: 'zoo',
          name: 'Australian Wetlands',
          opening_hours: 'Mo-Su,PH 09:00-17:00',
        },
      },
      {
        ...artwork(62, { artwork_type: 'sculpture' }),
        lat: -31.905,
        lon: 115.805,
      },
    ])
    expect(places.map(({ name }) => name)).toEqual(['Perth Zoo'])
  })

  it('keeps the fee tag on a museum but not on a park', () => {
    const [museum, park] = toPlaces([
      {
        type: 'node',
        id: 40,
        lat: -31.95,
        lon: 115.86,
        tags: {
          tourism: 'museum',
          name: 'WA Museum Boola Bardip',
          opening_hours: 'Mo-Su 09:30-17:00',
          fee: 'no',
        },
      },
      {
        type: 'way',
        id: 41,
        bounds: {
          minlat: -31.91,
          minlon: 115.8,
          maxlat: -31.9,
          maxlon: 115.81,
        },
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { leisure: 'park', name: 'Paid Park', fee: 'yes' },
      },
    ])
    expect(museum.fee).toBe('no')
    expect(park.fee).toBeUndefined()
  })

  it('puts the nearest suburb on every place', () => {
    const [lookout] = toPlaces([
      suburbNode(50, 'West Perth', -31.95),
      suburbNode(51, 'Crawley', -31.98),
      {
        type: 'node',
        id: 52,
        lat: -31.96,
        lon: 115.8,
        tags: { tourism: 'viewpoint', name: 'Kings Park Lookout' },
      },
    ])
    expect(lookout.suburb).toBe('West Perth')
  })

  it('counts Perth itself as a suburb, since the CBD is mapped as a city', () => {
    const [cafe] = toPlaces([
      suburbNode(53, 'Northbridge', -31.947),
      {
        ...suburbNode(54, 'Perth', -31.956),
        tags: { place: 'city', name: 'Perth' },
      },
      {
        type: 'node',
        id: 55,
        lat: -31.954,
        lon: 115.8,
        tags: {
          amenity: 'cafe',
          name: 'Dôme',
          opening_hours: 'Mo-Su 07:00-17:00',
        },
      },
    ])
    expect(cafe.suburb).toBe('Perth')
  })

  const squareBounds = {
    minlat: -31.91,
    minlon: 115.8,
    maxlat: -31.9,
    maxlon: 115.81,
  }

  it('names an unnamed beach after the nearest suburb or town and keeps its outline', () => {
    // The town is the nearer of the two, and it comes second
    const places = toPlaces([
      {
        type: 'node',
        id: 20,
        lat: -31.95,
        lon: 115.8,
        tags: { place: 'suburb', name: 'Safety Bay' },
      },
      {
        type: 'node',
        id: 21,
        lat: -31.87,
        lon: 115.8,
        tags: { place: 'town', name: 'Rockingham' },
      },
      {
        type: 'way',
        id: 22,
        bounds: squareBounds,
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { natural: 'beach', surface: 'sand' },
      },
    ])
    expect(places).toEqual([
      {
        id: 'way/22',
        kind: 'beach',
        name: 'Rockingham Beach',
        lat: -31.905,
        lon: 115.805,
        suburb: 'Rockingham',
        outline: [square],
        unnamed: true,
        sea: true,
      },
    ])
  })

  it('uses the suburb name as it is when it already ends in Beach', () => {
    const [beach] = toPlaces([
      {
        type: 'node',
        id: 23,
        lat: -31.9,
        lon: 115.8,
        tags: { place: 'suburb', name: 'Kwinana Beach' },
      },
      {
        type: 'way',
        id: 24,
        bounds: squareBounds,
        geometry: square.map(([lat, lon]) => ({ lat, lon })),
        tags: { natural: 'beach' },
      },
    ])
    expect(beach.name).toBe('Kwinana Beach')
  })

  it('rounds positions to 5 decimal places', () => {
    const [beach] = toPlaces([
      {
        type: 'node',
        id: 7,
        lat: -31.123456789,
        lon: 115.987654321,
        tags: { natural: 'beach', name: 'Long Beach' },
      },
    ])
    expect(beach).toMatchObject({ lat: -31.12346, lon: 115.98765 })
  })
})

describe('joinRings', () => {
  it('joins ways that run in opposite directions into one closed ring', () => {
    const first = square.slice(0, 3)
    const secondBackwards = square.slice(2).reverse()
    expect(joinRings([first, secondBackwards])).toEqual([square])
  })

  it('drops an edge that never closes', () => {
    expect(joinRings([square.slice(0, 3)])).toEqual([])
  })
})

describe('isInsideRing', () => {
  it('finds a point inside a ring', () => {
    expect(isInsideRing([-31.905, 115.805], square)).toBe(true)
  })

  it('finds a point outside a ring', () => {
    expect(isInsideRing([-31.95, 115.805], square)).toBe(false)
  })
})

describe('shippedPlaces', () => {
  const place = (id: string, kind: Kind, lat: number, lon: number): Place => ({
    id,
    kind,
    name: id,
    lat,
    lon,
  })

  it('drops a walk that Overpass centres outside Perth', () => {
    const bibbulmun = place('relation/400098', 'walk', -33.52895, 116.85436)
    const kingsPark = place('relation/1', 'walk', -31.96, 115.83)
    expect(shippedPlaces([bibbulmun, kingsPark])).toEqual([kingsPark])
  })

  it('keeps walks from Two Rocks down to Singleton', () => {
    const yanchep = place('relation/2', 'walk', -31.54, 115.66)
    const singleton = place('relation/3', 'walk', -32.45, 115.76)
    expect(shippedPlaces([yanchep, singleton])).toEqual([yanchep, singleton])
  })

  it('keeps other kinds that sit just past the edge', () => {
    const madoraBayPark = {
      ...place('way/1', 'park', -32.4605, 115.755),
      wikidata: 'Q1',
    }
    expect(shippedPlaces([madoraBayPark])).toEqual([madoraBayPark])
  })

  it('drops a small park with no Wikipedia or Wikidata link', () => {
    const reserve = place('way/3', 'park', -31.9, 115.8)
    const beach = place('way/4', 'beach', -31.9, 115.75)
    expect(shippedPlaces([reserve, beach])).toEqual([beach])
  })

  it('drops a small nature reserve with no Wikipedia or Wikidata link', () => {
    // About 1 hectare
    const tiny: Point[] = [
      [-31.9, 115.8],
      [-31.9, 115.801],
      [-31.901, 115.801],
      [-31.901, 115.8],
      [-31.9, 115.8],
    ]
    const reserve = { ...place('way/5', 'walk', -31.9, 115.8), outline: [tiny] }
    expect(shippedPlaces([reserve])).toEqual([])
  })

  it('merges two same-name beaches in the same spot', () => {
    const first = place('way/6', 'beach', -31.82, 115.75)
    const second = place('way/7', 'beach', -31.82, 115.75)
    expect(
      shippedPlaces([
        { ...first, name: 'Sorrento Beach' },
        { ...second, name: 'Sorrento Beach' },
      ]),
    ).toEqual([{ ...first, name: 'Sorrento Beach' }])
  })

  it('keeps the big piece when a small one with the same name comes first', () => {
    const tiny: Point[] = [
      [-31.9, 115.8],
      [-31.9, 115.801],
      [-31.901, 115.801],
      [-31.901, 115.8],
      [-31.9, 115.8],
    ]
    const small = {
      ...place('way/8', 'park', -31.9, 115.8),
      name: 'Lake Park',
      outline: [tiny],
    }
    const big = {
      ...place('way/9', 'park', -31.905, 115.805),
      name: 'Lake Park',
      outline: [square],
    }
    expect(shippedPlaces([small, big])).toEqual([
      { ...place('way/9', 'park', -31.905, 115.805), name: 'Lake Park' },
    ])
  })

  const reserveNamed = (id: string, name: string): Place => ({
    ...place(id, 'walk', -31.905, 115.805),
    name,
    outline: [square],
  })

  it('drops reserves that are only land records', () => {
    const records = [
      'Unnamed WA51385 5(1)(h) Reserve',
      'Crown Reserve: R 28532',
      'NTWA Bushland covenant (0121) Conservation Covenant',
      'Swan River Management Area',
      'Marmion Marine Park',
      'Two Rocks National Park Zone',
      'Swan Estuary - Milyu Marine Reserve',
      'Cottesloe Reef Fish Habitat Protection Area',
      'Mandoon Farm 5(1)(h) Reserve',
    ].map((name, index) => reserveNamed(`way/${20 + index}`, name))
    const shipped = shippedPlaces([
      ...records,
      reserveNamed('way/30', 'John Forrest National Park'),
    ])
    expect(shipped.map((place) => place.name)).toEqual([
      'John Forrest National Park',
    ])
  })

  it('drops a lookout that is a floor of a building', () => {
    const shipped = shippedPlaces([
      place('node/40', 'lookout', -31.95, 115.86),
      {
        ...place('node/41', 'lookout', -31.95, 115.86),
        name: 'Monkey - 1st level balcony',
      },
      {
        ...place('node/42', 'lookout', -31.95, 115.86),
        name: 'Ground Floor Viewing Deck',
      },
    ])
    expect(shipped.map((lookout) => lookout.id)).toEqual(['node/40'])
  })

  it('drops school and club grounds', () => {
    const park = (id: string, name: string): Place => ({
      ...place(id, 'park', -31.905, 115.805),
      name,
      wikidata: 'Q5',
    })
    const shipped = shippedPlaces([
      park('way/50', 'Kapinara School Oval'),
      park('way/51', 'Christ Church Grammar Playing Fields'),
      park('way/52', 'Model Off Road Buggy Club (MORBC)'),
      park('way/53', 'College Park'),
    ])
    expect(shipped.map((kept) => kept.name)).toEqual(['College Park'])
  })

  it('drops ovals and sports grounds, even ones with a Wikidata link', () => {
    const park = (id: string, name: string): Place => ({
      ...place(id, 'park', -31.905, 115.805),
      name,
      wikidata: 'Q6',
    })
    const shipped = shippedPlaces([
      park('way/60', 'Baldivis Cricket Oval'),
      park('way/61', 'Wembley Sports Park'),
      park('way/62', 'Arthur Pexton Memorial Playing Fields'),
      park('way/63', 'Bennet Springs Sportsfield Oval'),
      park('way/64', 'Penistone Park Community Sporting Facility'),
      park('way/65', 'Sportsmans Park'),
      park('way/66', 'Lake Monger Reserve'),
    ])
    expect(shipped.map((kept) => kept.name)).toEqual([
      'Sportsmans Park',
      'Lake Monger Reserve',
    ])
  })

  it('takes the land act purpose off the end of a reserve name', () => {
    const [matildaBay] = shippedPlaces([
      reserveNamed('way/31', 'Matilda Bay Reserve 5(1)(g) Reserve'),
    ])
    expect(matildaBay.name).toBe('Matilda Bay Reserve')
  })

  it('takes stray punctuation and spaces off the end of a name', () => {
    const shipped = shippedPlaces([
      {
        ...place('way/35', 'park', -31.905, 115.805),
        name: 'Jorgensen Park,',
        wikidata: 'Q4',
      },
      {
        ...place('node/36', 'lookout', -31.905, 115.805),
        name: 'Golden View ',
      },
    ])
    expect(shipped.map((tidied) => tidied.name)).toEqual([
      'Jorgensen Park',
      'Golden View',
    ])
  })

  it('moves a pin that misses its outline onto the nearest corner', () => {
    // An L shape, so the middle of its bounding box is outside it
    const elbow: Point[] = [
      [-31.9, 115.8],
      [-31.9, 115.81],
      [-31.901, 115.81],
      [-31.901, 115.801],
      [-31.91, 115.801],
      [-31.91, 115.8],
      [-31.9, 115.8],
    ]
    const park = {
      ...place('way/32', 'park', -31.905, 115.805),
      wikidata: 'Q2',
      outline: [elbow],
    }
    expect(shippedPlaces([park])).toEqual([
      { ...place('way/32', 'park', -31.901, 115.801), wikidata: 'Q2' },
    ])
  })

  it('moves a pin that misses every piece onto the biggest piece', () => {
    // Like Jandakot Regional Park, whose middle is closest to a 42 ha piece when the main one is 397 ha
    const offcut: Point[] = [
      [-31.948, 115.75],
      [-31.948, 115.751],
      [-31.949, 115.751],
      [-31.949, 115.75],
      [-31.948, 115.75],
    ]
    const park = {
      ...place('relation/35', 'park', -31.95, 115.75),
      outline: [offcut, square],
    }
    expect(shippedPlaces([park])[0]).toMatchObject({
      lat: -31.91,
      lon: 115.8,
    })
  })

  it('leaves the pin of a linked park whose outline would not close', () => {
    const park = {
      ...place('relation/34', 'park', -31.905, 115.805),
      wikidata: 'Q3',
      outline: [],
    }
    expect(shippedPlaces([park])[0]).toMatchObject({
      lat: -31.905,
      lon: 115.805,
    })
  })

  it('leaves a pin that is already inside its outline', () => {
    const park = {
      ...place('way/33', 'park', -31.905, 115.805),
      outline: [square],
    }
    expect(shippedPlaces([park])[0]).toMatchObject({
      lat: -31.905,
      lon: 115.805,
    })
  })

  // A square of sand with the pin in the middle. 0.002 degrees a side is about 4 hectares.
  const unnamedBeach = (
    id: string,
    name: string,
    lat: number,
    size = 0.002,
  ): Place => ({
    id,
    kind: 'beach',
    name,
    lat,
    lon: 115.7,
    outline: [
      [
        [lat + size / 2, 115.7 - size / 2],
        [lat + size / 2, 115.7 + size / 2],
        [lat - size / 2, 115.7 + size / 2],
        [lat - size / 2, 115.7 - size / 2],
        [lat + size / 2, 115.7 - size / 2],
      ],
    ],
    unnamed: true,
  })

  it('drops an unnamed beach within 1.5 km of a named one', () => {
    const shipped = shippedPlaces([
      place('way/70', 'beach', -32.0, 115.7),
      unnamedBeach('way/71', 'Cottesloe Beach', -32.01),
      unnamedBeach('way/72', 'Mosman Park Beach', -32.02),
    ])
    expect(shipped.map((beach) => beach.id)).toEqual(['way/70', 'way/72'])
  })

  it('drops an unnamed beach that is only a strip of sand', () => {
    const shipped = shippedPlaces([
      unnamedBeach('way/73', 'Peron Beach', -32.27, 0.0005),
      unnamedBeach('way/74', 'Shoalwater Beach', -32.3),
    ])
    expect(shipped.map((beach) => beach.name)).toEqual(['Shoalwater Beach'])
  })

  it('ships an unnamed beach with its mark, so its maps links go by position', () => {
    expect(
      shippedPlaces([unnamedBeach('way/75', 'Two Rocks Beach', -31.49)]),
    ).toEqual([
      {
        id: 'way/75',
        kind: 'beach',
        name: 'Two Rocks Beach',
        lat: -31.49,
        lon: 115.7,
        unnamed: true,
      },
    ])
  })

  it('joins unnamed pieces named after the same suburb and keeps the biggest', () => {
    const shipped = shippedPlaces([
      unnamedBeach('way/76', 'Safety Bay Beach', -32.3),
      unnamedBeach('way/77', 'Safety Bay Beach', -32.31, 0.004),
    ])
    expect(shipped.map((beach) => beach.id)).toEqual(['way/77'])
  })

  it('leaves the park outlines behind', () => {
    const park = { ...place('way/2', 'park', -31.9, 115.8), outline: [square] }
    expect(shippedPlaces([park])).toEqual([
      place('way/2', 'park', -31.9, 115.8),
    ])
  })
})

describe('shippedPlaces with facilities', () => {
  // A rectangle of park with its pin in the middle
  const park = (
    id: string,
    [south, west, north, east]: number[],
    kind: Kind = 'park',
  ): Place => ({
    id,
    kind,
    name: id,
    lat: (south + north) / 2,
    lon: (west + east) / 2,
    outline: [
      [
        [north, west],
        [north, east],
        [south, east],
        [south, west],
        [north, west],
      ],
    ],
  })
  const beach = (id: string, lat: number): Place => ({
    id,
    kind: 'beach',
    name: id,
    lat,
    lon: 115.75,
  })
  const point = (
    id: string,
    facility: Facility,
    lat: number,
    lon: number,
  ): FacilityPoint => ({ id, facility, lat, lon })
  const facilitiesOf = (places: Place[]) =>
    Object.fromEntries(places.map(({ id, facilities }) => [id, facilities]))

  // About 1.1 km by 0.95 km
  const westPark = park('way/1', [-31.91, 115.8, -31.9, 115.81])

  it('gives a park the playground inside it', () => {
    const shipped = shippedPlaces(
      [westPark],
      [point('node/10', 'playground', -31.905, 115.805)],
    )
    expect(facilitiesOf(shipped)).toEqual({ 'way/1': ['playground'] })
  })

  it('leaves out a playground just outside the park', () => {
    // About 50 m north of the park's top edge
    const [shipped] = shippedPlaces(
      [westPark],
      [point('node/11', 'playground', -31.89955, 115.805)],
    )
    expect(shipped).not.toHaveProperty('facilities')
  })

  it('puts a playground on the edge of two parks on only one of them', () => {
    // Neighbouring parks often overlap by a few metres in OpenStreetMap, so this one starts 20 m
    // inside the west park, and the playground is in the strip they share
    const overlapping = park('way/6', [-31.91, 115.8098, -31.9, 115.82])
    const shipped = shippedPlaces(
      [westPark, overlapping],
      [point('node/12', 'playground', -31.905, 115.8099)],
    )
    expect(shipped.filter(({ facilities }) => facilities)).toHaveLength(1)
  })

  it('gives a playground in a small park inside a big one to the small one', () => {
    // About 4 hectares in the middle of the west park
    const smallPark = park('way/3', [-31.906, 115.804, -31.904, 115.806])
    const shipped = shippedPlaces(
      [westPark, smallPark],
      [point('node/13', 'playground', -31.905, 115.805)],
    )
    expect(facilitiesOf(shipped)).toEqual({
      'way/1': undefined,
      'way/3': ['playground'],
    })
  })

  it('gives a park the playground in a piece of it that gets merged away', () => {
    // Stirling Civic Gardens comes in two pieces, and its playground and toilets are in the smaller
    const bigPiece = {
      ...park('way/30', [-31.91, 115.8, -31.9, 115.81]),
      name: 'Gardens',
    }
    const smallPiece = {
      ...park('way/31', [-31.91, 115.81, -31.905, 115.815]),
      name: 'Gardens',
    }
    const shipped = shippedPlaces(
      [bigPiece, smallPiece],
      [point('node/32', 'playground', -31.907, 115.812)],
    )
    expect(facilitiesOf(shipped)).toEqual({ 'way/30': ['playground'] })
  })

  it('gives a beach the toilets within 250 m of its pin and not further', () => {
    const shipped = shippedPlaces(
      [beach('node/20', -31.95), beach('node/21', -31.98)],
      [
        // About 170 m and 280 m south of each pin
        point('node/22', 'toilets', -31.9515, 115.75),
        point('node/23', 'bbq', -31.9825, 115.75),
      ],
    )
    expect(facilitiesOf(shipped)).toEqual({
      'node/20': ['toilets'],
      'node/21': undefined,
    })
  })

  it('gives toilets between two beaches to the closer one', () => {
    const shipped = shippedPlaces(
      [beach('node/24', -31.95), beach('node/25', -31.952)],
      [point('node/26', 'toilets', -31.9508, 115.75)],
    )
    expect(facilitiesOf(shipped)).toEqual({
      'node/24': ['toilets'],
      'node/25': undefined,
    })
  })

  it('lets a beach share the toilets in the park behind it', () => {
    const foreshore = park('way/4', [-31.96, 115.751, -31.95, 115.76])
    const shipped = shippedPlaces(
      [foreshore, beach('node/27', -31.955)],
      [point('node/28', 'toilets', -31.955, 115.752)],
    )
    expect(facilitiesOf(shipped)).toEqual({
      'way/4': ['toilets'],
      'node/27': ['toilets'],
    })
  })

  it('ships no facilities field on a park or beach without any', () => {
    const shipped = shippedPlaces([westPark, beach('node/29', -31.95)], [])
    expect(shipped.map((place) => 'facilities' in place)).toEqual([
      false,
      false,
    ])
  })

  it('lists them in the fixed order whatever order they came in', () => {
    const [shipped] = shippedPlaces(
      [westPark],
      [
        point('node/30', 'bbq', -31.905, 115.805),
        point('node/31', 'toilets', -31.906, 115.806),
        point('node/32', 'toilets', -31.907, 115.807),
        point('node/33', 'dog_park', -31.904, 115.804),
        point('node/34', 'playground', -31.903, 115.803),
      ],
    )
    expect(shipped.facilities).toEqual([
      'playground',
      'dog_park',
      'toilets',
      'bbq',
    ])
  })

  it('gives a place with accessible toilets plain toilets as well, for a copy of the app that only knows those', () => {
    const [shipped] = shippedPlaces(
      [westPark],
      [
        point('node/36', 'drinking_water', -31.905, 115.805),
        point('node/37', 'accessible_toilets', -31.906, 115.806),
        point('node/38', 'shade', -31.907, 115.807),
      ],
    )
    expect(shipped.facilities).toEqual([
      'toilets',
      'accessible_toilets',
      'shade',
      'drinking_water',
    ])
  })

  it('gives nothing to a nature reserve, since only parks and beaches have the line', () => {
    const reserve = park('way/5', [-31.91, 115.8, -31.9, 115.81], 'walk')
    const [shipped] = shippedPlaces(
      [{ ...reserve, wikidata: 'Q1' }],
      [point('node/35', 'playground', -31.905, 115.805)],
    )
    expect(shipped).not.toHaveProperty('facilities')
  })
})

describe('shippedPlaces with opening hours', () => {
  const monday = new Date(2026, 11, 7)
  const venue = (
    id: string,
    kind: Kind,
    openingHours: string | undefined,
    extra: Partial<Place> = {},
  ): Place => ({
    id,
    kind,
    name: id,
    lat: -31.95,
    lon: 115.86,
    openingHours,
    ...extra,
  })

  it('turns the opening hours into the week from today and leaves the tag behind', () => {
    const [cafe] = shippedPlaces(
      placesWithHours([venue('node/1', 'cafe', 'Mo-Fr 07:00-15:00')], monday),
    )
    const sevenToThree = [[420, 900]]
    expect(cafe).toEqual({
      id: 'node/1',
      kind: 'cafe',
      name: 'node/1',
      lat: -31.95,
      lon: 115.86,
      hours: [
        sevenToThree,
        sevenToThree,
        sevenToThree,
        sevenToThree,
        sevenToThree,
        [],
        [],
      ],
    })
  })

  it('ships what a sweet treat is, so the app can say bubble tea', () => {
    const [bubbleTea] = shippedPlaces(
      placesWithHours(
        [
          venue('node/1', 'dessert', 'Mo-Su 11:00-21:00', {
            treat: 'bubble tea',
          }),
        ],
        monday,
      ),
    )
    expect(bubbleTea).toMatchObject({ kind: 'dessert', treat: 'bubble tea' })
  })

  it('drops unreadable and shut hours but keeps a museum with no hours', () => {
    const shipped = shippedPlaces(
      placesWithHours(
        [
          venue('node/2', 'cafe', 'ask at the counter'),
          venue('node/3', 'bar', 'off'),
          venue('node/4', 'museum', undefined),
          venue('node/5', 'gallery', 'Sa 10:00-16:00'),
        ],
        monday,
      ),
    )
    expect(shipped.map((place) => place.id)).toEqual(['node/4', 'node/5'])
  })

  it('marks a museum or gallery tagged fee=no as free, and never a café', () => {
    const shipped = shippedPlaces(
      placesWithHours(
        [
          venue('node/6', 'museum', 'Mo-Su 07:00-22:00', { fee: 'no' }),
          venue('node/7', 'gallery', 'Mo-Su 07:00-22:00', { fee: 'yes' }),
          venue('node/8', 'cafe', 'Mo-Su 07:00-22:00', { fee: 'no' }),
        ],
        monday,
      ),
    )
    expect(shipped.map(({ id, free, fee }) => ({ id, free, fee }))).toEqual([
      { id: 'node/6', free: true, fee: undefined },
      { id: 'node/7', free: undefined, fee: undefined },
      { id: 'node/8', free: undefined, fee: undefined },
    ])
  })

  it('keeps two branches of a chain a kilometre apart', () => {
    const shipped = shippedPlaces(
      placesWithHours(
        [
          venue('node/9', 'cafe', 'Mo-Su 07:00-22:00', {
            name: 'Jamaica Blue',
          }),
          venue('node/10', 'cafe', 'Mo-Su 07:00-22:00', {
            name: 'Jamaica Blue',
            lat: -31.959,
          }),
        ],
        monday,
      ),
    )
    expect(shipped).toHaveLength(2)
  })

  it('joins a café mapped as a point and as its building', () => {
    const shipped = shippedPlaces(
      placesWithHours(
        [
          venue('node/11', 'cafe', 'Mo-Su 07:00-22:00', { name: 'Dôme' }),
          venue('way/12', 'cafe', 'Mo-Su 07:00-22:00', {
            name: 'Dôme',
            lat: -31.9503,
          }),
        ],
        monday,
      ),
    )
    expect(shipped.map((place) => place.id)).toEqual(['node/11'])
  })

  it('drops a restaurant that always shuts by 6 pm, since it only shows for dinner', () => {
    const shipped = shippedPlaces(
      placesWithHours(
        [
          venue('node/13', 'restaurant', 'Mo-Su 07:00-15:00'),
          venue('node/14', 'restaurant', 'Tu-Sa 11:30-14:30,17:30-21:00'),
          venue('node/15', 'restaurant', 'Mo-Su 11:00-18:00'),
        ],
        monday,
      ),
    )
    expect(shipped.map((place) => place.id)).toEqual(['node/14'])
  })

  it('drops a market that is on every day, which is a food hall or shops', () => {
    const shipped = shippedPlaces(
      placesWithHours(
        [
          venue('node/16', 'market', 'Mo-Su 07:00-21:00'),
          venue('node/17', 'market', 'Fr 09:00-20:00; Sa-Su 09:00-18:00'),
        ],
        monday,
      ),
    )
    expect(shipped.map((place) => place.id)).toEqual(['node/17'])
  })

  it('drops a place whose hours give the days but no times', () => {
    const shipped = shippedPlaces(
      placesWithHours([venue('node/18', 'market', 'Sa,Su')], monday),
    )
    expect(shipped).toEqual([])
  })

  it('never marks a zoo, market or restaurant as free', () => {
    const shipped = shippedPlaces(
      placesWithHours(
        [
          venue('node/19', 'zoo', 'Mo-Su 09:00-17:00', { fee: 'no' }),
          venue('node/20', 'market', 'Sa 08:00-12:00', { fee: 'no' }),
          venue('node/21', 'restaurant', 'Mo-Su 17:00-22:00', { fee: 'no' }),
        ],
        monday,
      ),
    )
    expect(shipped.map(({ free }) => free)).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })

  it('keeps two statues with the same name a kilometre apart, and joins a mural mapped twice', () => {
    const art = (id: string, name: string, lat: number): Place => ({
      id,
      kind: 'art',
      name,
      lat,
      lon: 115.86,
    })
    const shipped = shippedPlaces([
      art('node/22', 'Numbat', -31.95),
      art('node/23', 'Numbat', -31.959),
      art('node/24', 'Flora and Fauna', -31.97),
      art('node/25', 'Flora and Fauna', -31.9701),
    ])
    expect(shipped.map((place) => place.id)).toEqual([
      'node/22',
      'node/23',
      'node/24',
    ])
  })
})

it('merges named lookouts 1.5 km apart only when their names agree', () => {
  const lookout: Place = {
    id: 'node/1',
    kind: 'lookout',
    name: 'River View',
    lat: -31.96,
    lon: 115.84,
  }
  const north = { ...lookout, id: 'node/2', lat: lookout.lat + 1500 / 111195 }
  expect(placesThatShip([lookout, north])).toEqual([lookout])
  expect(
    placesThatShip([lookout, { ...north, name: 'City View' }]),
  ).toHaveLength(2)
})

describe('mergeDoubles', () => {
  const idsOf = (places: Place[]) => places.map(({ id }) => id)
  const beach = (id: string, lat: number): Place => ({
    id,
    kind: 'beach',
    name: 'Sorrento Beach',
    lat,
    lon: 115.75,
  })

  it('keeps the first of two same-name beaches 300 m apart', () => {
    const first = beach('way/1', -31.82)
    expect(mergeDoubles([first, beach('way/2', -31.8227)])).toEqual([first])
  })

  it('joins same-name places up to 4 km apart', () => {
    const first = beach('way/1', -31.82)
    expect(mergeDoubles([first, beach('way/2', -31.855)])).toEqual([first])
  })

  it('keeps same-name places that are 5 km apart', () => {
    const places = [beach('way/1', -31.82), beach('way/2', -31.865)]
    expect(mergeDoubles(places)).toEqual(places)
  })

  it('joins a park split into pieces that chain together', () => {
    // Each piece is 3 km from the next, so the two ends are 6 km apart
    const [west, middle, east] = [-31.82, -31.847, -31.874].map(
      (lat, index) => ({
        ...beach(`way/${index + 1}`, lat),
        kind: 'park' as const,
      }),
    )
    expect(mergeDoubles([west, east, middle])).toEqual([west])
  })

  it('keeps the first by id when a later piece joins two groups', () => {
    // way/4 sits between way/1 and way/2, which are 6 km apart, and way/3 only reaches way/1
    const [first, second, third, fourth] = [
      -31.82, -31.874, -31.793, -31.847,
    ].map((lat, index) => ({
      ...beach(`way/${index + 1}`, lat),
      kind: 'park' as const,
    }))
    expect(mergeDoubles([first, second, third, fourth])).toEqual([first])
  })

  it('joins pieces whose outlines touch even when their middles are far apart', () => {
    // Two 3 km strips end to end, like a long foreshore park
    const strip = (id: string, north: number): Place => ({
      ...beach(id, north - 0.0135),
      kind: 'park',
      outline: [
        [
          [north, 115.75],
          [north, 115.751],
          [north - 0.027, 115.751],
          [north - 0.027, 115.75],
          [north, 115.75],
        ],
      ],
    })
    const [kept] = mergeDoubles([
      strip('way/1', -31.82),
      strip('way/2', -31.847),
    ])
    expect(kept.id).toBe('way/1')
    // It takes both outlines, for the facilities in either one
    expect(kept.outline).toHaveLength(2)
  })

  it('keeps the biggest piece of a park that comes in pieces', () => {
    // Munday Swamp shipped as a 6 ha piece when the main swamp is 470 ha
    const piece = (id: string, size: number): Place => ({
      ...beach(id, -31.82),
      kind: 'park',
      outline: [
        [
          [-31.82, 115.75],
          [-31.82, 115.75 + size],
          [-31.82 - size, 115.75 + size],
          [-31.82 - size, 115.75],
          [-31.82, 115.75],
        ],
      ],
    })
    const main = piece('way/2', 0.01)
    expect(idsOf(mergeDoubles([piece('way/1', 0.001), main]))).toEqual([
      main.id,
    ])
  })

  it('keeps the park when a nature reserve has the same name', () => {
    const reserve: Place = {
      ...beach('way/1', -31.95),
      name: 'Bold Park',
      kind: 'walk',
      outline: [square],
    }
    const park: Place = {
      ...beach('way/2', -31.951),
      name: 'Bold Park',
      kind: 'park',
    }
    expect(idsOf(mergeDoubles([reserve, park]))).toEqual([park.id])
  })

  it('keeps the named beach when a bigger unnamed one got the same name', () => {
    // Warnbro Beach is a point, and the unnamed sand 2.4 km up the coast is 22 hectares
    const named: Place = {
      ...beach('node/1', -32.35669),
      name: 'Warnbro Beach',
    }
    const madeUp: Place = {
      ...beach('relation/2', -32.3373),
      name: 'Warnbro Beach',
      outline: [square],
      unnamed: true,
    }
    expect(idsOf(mergeDoubles([named, madeUp]))).toEqual([named.id])
  })

  it("gives the kept piece a dropped piece's Wikidata id when it has none", () => {
    // Yanchep National Park's tag is on the reserve, but the park piece is the one that ships
    const reserve: Place = {
      ...beach('relation/1', -31.55),
      name: 'Yanchep National Park',
      kind: 'walk',
      outline: [square],
      wikidata: 'Q932964',
    }
    const park: Place = {
      ...beach('way/2', -31.551),
      name: 'Yanchep National Park',
      kind: 'park',
    }
    const [kept] = mergeDoubles([reserve, park])
    expect(kept).toMatchObject({ id: park.id, wikidata: 'Q932964' })
  })

  it('keeps a park and a lookout that share a name and a spot', () => {
    const park = { ...beach('way/1', -31.82), kind: 'park' as const }
    const lookout = { ...beach('node/2', -31.82), kind: 'lookout' as const }
    expect(mergeDoubles([park, lookout])).toEqual([park, lookout])
  })
})

describe('toJsonLines', () => {
  it('writes valid JSON with one place per line', () => {
    const places = toPlaces([
      {
        type: 'node',
        id: 1,
        lat: 1,
        lon: 1,
        tags: { natural: 'beach', name: 'A' },
      },
      {
        type: 'node',
        id: 2,
        lat: 2,
        lon: 2,
        tags: { natural: 'beach', name: 'B' },
      },
    ])
    const suburbs = [{ name: 'Fremantle', lat: -32.0534086, lon: 115.7586172 }]
    const facilities: FacilityPoint[] = [
      { id: 'node/3', facility: 'toilets', lat: 1, lon: 1 },
    ]
    const text = toJsonLines(places, suburbs, facilities, '2026-12-02')
    expect(JSON.parse(text).attribution).toBe(
      '© OpenStreetMap contributors, ODbL · All the Places, CC0',
    )
    expect(JSON.parse(text).places).toEqual(places)
    expect(JSON.parse(text).suburbs).toEqual(suburbs)
    expect(JSON.parse(text).facilities).toEqual(facilities)
    expect(text.split('\n')).toHaveLength(9)
  })
})

describe('suburbsIn', () => {
  it('keeps the named suburb, town and city points and nothing else', () => {
    const node = (
      id: number,
      tags: Record<string, string>,
      lat: number,
      lon: number,
    ): OverpassElement => ({ type: 'node', id, lat, lon, tags })
    expect(
      suburbsIn([
        node(
          29277817,
          { place: 'city', name: 'Perth' },
          -31.9558967,
          115.8605784,
        ),
        node(
          32519002,
          { place: 'town', name: 'Fremantle' },
          -32.0534086,
          115.7586172,
        ),
        node(
          32884186,
          { place: 'suburb', name: 'Cottesloe' },
          -31.9955715,
          115.7558367,
        ),
        node(
          1,
          { place: 'neighbourhood', name: 'Bullsbrook - West' },
          -31.66,
          116.0,
        ),
        node(2, { place: 'suburb' }, -31.9, 115.8),
        node(3, { natural: 'beach', name: 'Cottesloe Beach' }, -31.99, 115.75),
      ]),
    ).toEqual([
      { name: 'Perth', lat: -31.9558967, lon: 115.8605784 },
      { name: 'Fremantle', lat: -32.0534086, lon: 115.7586172 },
      { name: 'Cottesloe', lat: -31.9955715, lon: 115.7558367 },
    ])
  })
})

describe('facilitiesIn', () => {
  it('keeps playgrounds, dog parks, toilets and barbecues at their positions and nothing else', () => {
    const facilities = facilitiesIn([
      {
        type: 'way',
        id: 4,
        center: { lat: -31.951234567, lon: 115.851234567 },
        tags: { leisure: 'playground' },
      },
      {
        type: 'node',
        id: 3,
        lat: -31.95,
        lon: 115.85,
        tags: { amenity: 'bbq' },
      },
      {
        type: 'way',
        id: 2,
        center: { lat: -31.96, lon: 115.86 },
        tags: { amenity: 'toilets', building: 'yes' },
      },
      {
        type: 'relation',
        id: 1,
        center: { lat: -31.97, lon: 115.87 },
        tags: { leisure: 'dog_park', name: 'Dog Run' },
      },
      {
        type: 'node',
        id: 5,
        lat: -31.95,
        lon: 115.85,
        tags: { amenity: 'bench' },
      },
      {
        type: 'node',
        id: 6,
        lat: -31.95,
        lon: 115.85,
        tags: {
          amenity: 'cafe',
          name: 'Kiosk',
          opening_hours: 'Mo-Su 08:00-16:00',
        },
      },
    ])
    expect(facilities).toEqual([
      { id: 'node/3', facility: 'bbq', lat: -31.95, lon: 115.85 },
      { id: 'relation/1', facility: 'dog_park', lat: -31.97, lon: 115.87 },
      { id: 'way/2', facility: 'toilets', lat: -31.96, lon: 115.86 },
      { id: 'way/4', facility: 'playground', lat: -31.95123, lon: 115.85123 },
    ])
  })

  it('keeps shelters, taps, showers and accessible toilets, but not a bus stop or carport', () => {
    const at = { lat: -31.95, lon: 115.85 }
    const facilities = facilitiesIn([
      { type: 'node', id: 1, ...at, tags: { amenity: 'shelter' } },
      {
        type: 'node',
        id: 2,
        ...at,
        tags: { amenity: 'shelter', shelter_type: 'picnic_shelter' },
      },
      {
        type: 'node',
        id: 3,
        ...at,
        tags: { amenity: 'shelter', shelter_type: 'public_transport' },
      },
      {
        type: 'node',
        id: 4,
        ...at,
        tags: { amenity: 'shelter', shelter_type: 'parking' },
      },
      { type: 'node', id: 5, ...at, tags: { amenity: 'drinking_water' } },
      { type: 'node', id: 6, ...at, tags: { amenity: 'shower' } },
      {
        type: 'node',
        id: 7,
        ...at,
        tags: { amenity: 'toilets', wheelchair: 'yes' },
      },
      {
        type: 'node',
        id: 8,
        ...at,
        tags: { amenity: 'toilets', wheelchair: 'designated' },
      },
      {
        type: 'node',
        id: 9,
        ...at,
        tags: { amenity: 'toilets', wheelchair: 'limited' },
      },
    ])
    expect(
      Object.fromEntries(facilities.map(({ id, facility }) => [id, facility])),
    ).toEqual({
      'node/1': 'shade',
      'node/2': 'shade',
      'node/5': 'drinking_water',
      'node/6': 'showers',
      'node/7': 'accessible_toilets',
      'node/8': 'accessible_toilets',
      'node/9': 'toilets',
    })
  })

  it('leaves out a playground or toilets that are private', () => {
    expect(
      facilitiesIn([
        {
          type: 'way',
          id: 7,
          center: { lat: -31.95, lon: 115.85 },
          tags: { leisure: 'playground', access: 'private' },
        },
        {
          type: 'node',
          id: 8,
          lat: -31.95,
          lon: 115.85,
          tags: { amenity: 'toilets', access: 'no' },
        },
      ]),
    ).toEqual([])
  })
})

describe('shippedSuburbs', () => {
  it('sorts them by name and rounds them like the places', () => {
    expect(
      shippedSuburbs([
        { name: 'Perth', lat: -31.9558967, lon: 115.8605784 },
        { name: 'Fremantle', lat: -32.0534086, lon: 115.7586172 },
        { name: "O'Connor", lat: -32.0595853, lon: 115.7923713 },
        { name: 'North Fremantle', lat: -32.0327438, lon: 115.7549789 },
      ]),
    ).toEqual([
      { name: 'Fremantle', lat: -32.05341, lon: 115.75862 },
      { name: 'North Fremantle', lat: -32.03274, lon: 115.75498 },
      { name: "O'Connor", lat: -32.05959, lon: 115.79237 },
      { name: 'Perth', lat: -31.9559, lon: 115.86058 },
    ])
  })

  it('keeps the first of two points with the same name', () => {
    expect(
      shippedSuburbs([
        { name: 'Bassendean', lat: -31.9046894, lon: 115.9488741 },
        { name: 'Mount Lawley', lat: -31.9281981, lon: 115.8767714 },
        { name: 'Bassendean', lat: -31.91, lon: 115.95 },
      ]),
    ).toEqual([
      { name: 'Bassendean', lat: -31.90469, lon: 115.94887 },
      { name: 'Mount Lawley', lat: -31.9282, lon: 115.87677 },
    ])
  })
})

it('keeps listed hours when the same café is also mapped without them', () => {
  const cafe: Place = {
    id: 'node/123',
    name: 'Elm',
    kind: 'cafe',
    lat: -31.92,
    lon: 115.81,
  }
  const listed = { ...cafe, id: 'way/123', openingHours: 'Mo 08:00-14:00' }
  const shipped = shippedPlaces(
    placesWithHours([cafe, listed], new Date(2026, 11, 7)),
  )
  expect(shipped).toHaveLength(1)
  expect(shipped[0].hours?.[0]).toEqual([[480, 840]])
})
