import { describe, expect, it } from 'vitest'
import type { Place, Point } from '../src/place.ts'
import {
  type FoundFile,
  pickFromCategory,
  pickNearby,
  searchFor,
  searchRadius,
} from './photo-search.ts'

const PIN: Point = [-32.05, 115.75]

const place = (name: string, extra: Partial<Place> = {}): Place => ({
  id: 'way/1',
  kind: 'park',
  name,
  lat: PIN[0],
  lon: PIN[1],
  ...extra,
})

// About 111 m a step north of the pin
const north = (steps: number): Point => [PIN[0] + steps * 0.001, PIN[1]]

interface Details {
  at?: Point
  about?: string
  categories?: string
  width?: number
  height?: number
  licence?: string
}

function file(title: string, details: Details = {}): FoundFile {
  const { at = north(0), width = 4000, height = 3000 } = details
  const licence = details.licence ?? 'cc-by-sa-4.0'
  return {
    title: `File:${title}`,
    mime: 'image/jpeg',
    width,
    height,
    sha1: title.replace('.jpg', '').toLowerCase().replaceAll(' ', '-'),
    thumburl: `https://upload.wikimedia.org/${title}`,
    thumbwidth: 960,
    thumbheight: Math.round((960 * height) / width),
    descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}`,
    extmetadata: {
      License: { value: licence },
      LicenseShortName: { value: 'CC BY-SA 4.0' },
      LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
      Artist: { value: 'Calistemon' },
      ImageDescription: { value: details.about ?? '' },
      Categories: { value: details.categories ?? '' },
    },
    coords: at,
  }
}

const titleOf = (picked: ReturnType<typeof pickNearby>) => picked?.photo.title

// A square about 2.2 km a side, with the pin in the middle
const BIG_PARK: Point[][] = [
  [
    [PIN[0] - 0.01, PIN[1] - 0.012],
    [PIN[0] - 0.01, PIN[1] + 0.012],
    [PIN[0] + 0.01, PIN[1] + 0.012],
    [PIN[0] + 0.01, PIN[1] - 0.012],
  ],
]

describe('pickNearby', () => {
  it('only takes a file that names the place', () => {
    const files = [
      file('Fremantle Town Hall.jpg', { at: north(1) }),
      file('Hyde Park lake.jpg', { at: north(2) }),
    ]
    expect(titleOf(pickNearby(place('Hyde Park'), files, new Set()))).toBe(
      'Hyde Park lake.jpg',
    )
    expect(
      pickNearby(place('Hyde Park'), files.slice(0, 1), new Set()),
    ).toBeUndefined()
  })

  it('needs every word that picks the place out, but not the words for its kind', () => {
    const files = [
      file('Lake at sunset.jpg', { about: 'Lake Monger from the west' }),
    ]
    expect(
      titleOf(pickNearby(place('Lake Monger Reserve'), files, new Set())),
    ).toBe('Lake at sunset.jpg')
    expect(
      pickNearby(place('Lake Claremont Reserve'), files, new Set()),
    ).toBeUndefined()
  })

  it('finds the name in the description or the categories, not just the file name', () => {
    const files = [
      file('IMG 2041.jpg', {
        about: '<p>Looking across <b>Bardon</b> Park</p>',
      }),
      file('DSC 0001.jpg', { categories: 'Bardon Park|Maylands' }),
    ]
    expect(pickNearby(place('Bardon Park'), files, new Set())).toBeDefined()
    expect(
      pickNearby(place('Bardon Park'), files.slice(1), new Set()),
    ).toBeDefined()
  })

  it('leaves out a file that names the place but was taken somewhere else', () => {
    const files = [file('Hyde Park lake.jpg', { at: north(4) })]
    expect(pickNearby(place('Hyde Park'), files, new Set())).toBeUndefined()
  })

  it("counts a file from anywhere inside a big park's outline, and prefers it to one outside", () => {
    const park = place('Kings Park', { outline: BIG_PARK })
    const files = [
      file('Kings Park from the road.jpg', { at: [PIN[0], PIN[1] + 0.0135] }),
      file('Kings Park bush path.jpg', { at: north(8) }),
    ]
    expect(titleOf(pickNearby(park, files, new Set()))).toBe(
      'Kings Park bush path.jpg',
    )
  })

  it('leaves out maps, aerial shots and paintings', () => {
    const files = [
      file('Hyde Park map.jpg'),
      file('Hyde Park aerial view.jpg'),
      file('Hyde Park in 1900.jpg', { categories: 'Paintings of Perth' }),
    ]
    expect(pickNearby(place('Hyde Park'), files, new Set())).toBeUndefined()
  })

  it('leaves out close-ups of plants and animals', () => {
    const files = [
      file('Hyde Park wildflowers.jpg'),
      file('Hyde Park 03.jpg', { categories: 'Banksia menziesii|Hyde Park' }),
      file('Hyde Park 04.jpg', {
        categories: 'Pelecanus conspicillatus in Western Australia',
      }),
    ]
    expect(pickNearby(place('Hyde Park'), files, new Set())).toBeUndefined()
  })

  it("puts a sign or a plaque last, so it's only picked when there's nothing else", () => {
    const sign = file('Hyde Park sign.jpg', { at: north(0) })
    const view = file('Hyde Park lake.jpg', { at: north(2) })
    expect(
      titleOf(pickNearby(place('Hyde Park'), [sign, view], new Set())),
    ).toBe('Hyde Park lake.jpg')
    expect(titleOf(pickNearby(place('Hyde Park'), [sign], new Set()))).toBe(
      'Hyde Park sign.jpg',
    )
  })

  it('prefers a landscape photo, and then the nearest', () => {
    const files = [
      file('Hyde Park tall.jpg', { width: 3000, height: 4000 }),
      file('Hyde Park far.jpg', { at: north(2) }),
      file('Hyde Park near.jpg', { at: north(1) }),
    ]
    expect(titleOf(pickNearby(place('Hyde Park'), files, new Set()))).toBe(
      'Hyde Park near.jpg',
    )
  })

  it('leaves out a file that fails the photo rules', () => {
    const files = [
      file('Hyde Park lake.jpg', { licence: 'cc-by-nc-4.0' }),
      file('Hyde Park pond.jpg', { width: 640, height: 480 }),
    ]
    expect(pickNearby(place('Hyde Park'), files, new Set())).toBeUndefined()
  })

  it("leaves out the files it's told to avoid, like the skip list", () => {
    const files = [
      file('Hyde Park lake.jpg', { at: north(1) }),
      file('Hyde Park pond.jpg', { at: north(2) }),
    ]
    const avoid = new Set(['Hyde Park lake.jpg'])
    expect(titleOf(pickNearby(place('Hyde Park'), files, avoid))).toBe(
      'Hyde Park pond.jpg',
    )
  })

  it("keeps last time's photo while it's still there, so a checked one doesn't swap", () => {
    const files = [
      file('Hyde Park lake.jpg', { at: north(1) }),
      file('Hyde Park pond.jpg', { at: north(2) }),
    ]
    expect(
      titleOf(
        pickNearby(place('Hyde Park'), files, new Set(), 'Hyde Park pond.jpg'),
      ),
    ).toBe('Hyde Park pond.jpg')
    expect(
      titleOf(pickNearby(place('Hyde Park'), files, new Set(), 'Gone.jpg')),
    ).toBe('Hyde Park lake.jpg')
  })

  it('gives the credit and the thumbnail link the same way a Wikidata photo does', () => {
    const picked = pickNearby(
      place('Hyde Park'),
      [file('Hyde Park.jpg')],
      new Set(),
    )
    expect(picked).toEqual({
      url: 'https://upload.wikimedia.org/Hyde Park.jpg',
      photo: expect.objectContaining({
        title: 'Hyde Park.jpg',
        file: 'hyde-park-960.jpg',
        author: 'Calistemon',
        licence: 'CC BY-SA 4.0',
      }),
    })
  })
})

describe('pickFromCategory', () => {
  it("takes a file from the place's own category even when it doesn't say the name", () => {
    const files = [file('IMG 2041.jpg')]
    expect(
      titleOf(pickFromCategory(place('Hyde Park'), files, new Set())),
    ).toBe('IMG 2041.jpg')
  })

  it('prefers a file taken at the place over one from elsewhere or with no location', () => {
    const elsewhere = file('Elsewhere.jpg', { at: north(30) })
    const nowhere = { ...file('Nowhere.jpg'), coords: undefined }
    const there = file('There.jpg', { at: north(2) })
    expect(
      titleOf(
        pickFromCategory(
          place('Hyde Park'),
          [elsewhere, nowhere, there],
          new Set(),
        ),
      ),
    ).toBe('There.jpg')
    expect(
      pickFromCategory(place('Hyde Park'), [elsewhere, nowhere], new Set()),
    ).toBeDefined()
  })

  it("leaves out the close-ups that fill a national park's category", () => {
    const files = [
      file('Acacia adnata habit.jpg'),
      file('Bobtail.jpg', { categories: 'Tiliqua rugosa' }),
    ]
    expect(
      pickFromCategory(place('Korung National Park'), files, new Set()),
    ).toBeUndefined()
  })
})

describe('searchRadius', () => {
  it('looks 300 m round a place with no outline', () => {
    expect(searchRadius(place('Hyde Park'))).toBe(300)
  })

  it("reaches the far corner of a park's outline", () => {
    const radius = searchRadius(place('Kings Park', { outline: BIG_PARK }))
    expect(radius).toBeGreaterThan(1500)
    expect(radius).toBeLessThan(1700)
  })

  it('never looks further than the 10 km the search takes', () => {
    const huge: Point[][] = [[north(-200), north(200), [PIN[0], PIN[1] + 0.3]]]
    expect(searchRadius(place('Beelu National Park', { outline: huge }))).toBe(
      10_000,
    )
  })
})

describe('searchFor', () => {
  it("keeps search syntax out of the name, so a place can't turn into a different search", () => {
    expect(searchFor(place('Leap! "Bar" -Club* & Grill'))).toBe(
      'Leap Bar Club Grill nearcoord:300m,-32.05,115.75',
    )
    expect(searchFor(place("Clancy's Fish Pub"))).toBe(
      "Clancy's Fish Pub nearcoord:300m,-32.05,115.75",
    )
  })
})
