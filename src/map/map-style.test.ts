import { describe, expect, it } from 'vitest'
import day from './day.json'
import {
  KIND_COLOURS,
  PIN_LAYERS,
  withPins,
  type Pin,
  type Style,
} from './map-style.ts'
import night from './night.json'

const you = { lat: -31.9478, lon: 115.8575 }
const pins: Pin[] = [
  { id: 'way/2', kind: 'park', lat: -31.9455, lon: 115.8635 },
  { id: 'node/3', kind: 'cafe', lat: -31.949, lon: 115.856 },
]

const dayStyle = day as Style
const nightStyle = night as Style
const ids = (style: Style) => style.layers.map(({ id }) => id)

interface Feature {
  properties: unknown
  geometry: unknown
}

// The inline GeoJSON in one of the sources withPins adds
function features(style: Style, source: string): Feature[] {
  const { data } = style.sources[source] as {
    data: Feature & { features?: Feature[] }
  }
  return data.features ?? [data]
}

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

describe('withPins', () => {
  it('draws the pins and you over the whole map, labels too', () => {
    const style = withPins(dayStyle, 'day', pins, you, undefined, 'drive')
    expect(ids(style).slice(0, dayStyle.layers.length)).toEqual(ids(dayStyle))
    expect(ids(style).slice(dayStyle.layers.length)).toEqual([
      'pin-halo',
      'pins',
      'pin-cluster',
      'pin-cluster-count',
      'pin-chosen-halo',
      'pin-chosen',
      'you-halo',
      'you',
    ])
  })

  it('groups crowded pins', () => {
    const style = withPins(dayStyle, 'day', pins, you, undefined, 'drive')
    expect(style.sources.pins).toMatchObject({ cluster: true })
    for (const id of ['pins', 'pin-halo']) {
      expect(style.layers.find((layer) => layer.id === id)).toMatchObject({
        filter: ['!', ['has', 'point_count']],
      })
    }
  })

  it('keeps the walk map as individual pins', () => {
    const style = withPins(dayStyle, 'day', pins, you, undefined, 'walk')
    expect(style.sources.pins).toMatchObject({ cluster: false })
  })

  it('keeps the chosen pin and its halo out of groups', () => {
    const style = withPins(dayStyle, 'day', pins, you, 'node/3', 'drive')
    expect(features(style, 'pins').map(({ properties }) => properties)).toEqual(
      [{ id: 'way/2', colour: '#2e6b1f' }],
    )
    expect(features(style, 'pin-chosen')).toMatchObject([
      {
        properties: { id: 'node/3', colour: '#9a3b22' },
        geometry: { type: 'Point', coordinates: [115.856, -31.949] },
      },
    ])
    expect(style.sources['pin-chosen']).not.toMatchObject({ cluster: true })
    for (const id of ['pin-chosen', 'pin-chosen-halo']) {
      expect(style.layers.find((layer) => layer.id === id)).toMatchObject({
        source: 'pin-chosen',
      })
    }
  })

  it.each([
    { look: 'day', base: dayStyle },
    { look: 'night', base: nightStyle },
  ] as const)(
    'shows the number of places in a group in a readable font by $look',
    ({ look, base }) => {
      const style = withPins(base, look, pins, you, undefined, 'drive')
      const circle = style.layers.find((layer) => layer.id === 'pin-cluster')
      const count = style.layers.find(
        (layer) => layer.id === 'pin-cluster-count',
      )
      expect(circle?.type).toBe('circle')
      expect(count).toMatchObject({
        type: 'symbol',
        source: 'pins',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Bold'],
        },
      })
      expect(PIN_LAYERS).toEqual(
        expect.arrayContaining(['pin-cluster', 'pin-cluster-count']),
      )
      expect(
        base.layers.some(
          (layer) =>
            layer.type === 'symbol' &&
            JSON.stringify(layer.layout?.['text-font']) ===
              '["Noto Sans Bold"]',
        ),
      ).toBe(true)
      const fill =
        circle?.type === 'circle' ? circle.paint?.['circle-color'] : undefined
      const ink =
        count?.type === 'symbol' ? count.paint?.['text-color'] : undefined
      expect(typeof fill).toBe('string')
      expect(typeof ink).toBe('string')
      const luminances = [luminance(String(fill)), luminance(String(ink))]
      expect(
        (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05),
      ).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('puts you where the picks are measured from', () => {
    const [here] = features(
      withPins(dayStyle, 'day', [], you, undefined, 'drive'),
      'you',
    )
    expect(here.geometry).toEqual({
      type: 'Point',
      coordinates: [115.8575, -31.9478],
    })
  })

  it('rings the pins in coral by day and pink at night', () => {
    const ring = (style: Style) =>
      style.layers.find(({ id }) => id === 'pins')?.paint
    expect(
      ring(withPins(dayStyle, 'day', pins, you, undefined, 'drive')),
    ).toMatchObject({ 'circle-stroke-color': '#f9694f' })
    expect(
      ring(withPins(nightStyle, 'night', pins, you, undefined, 'drive')),
    ).toMatchObject({ 'circle-stroke-color': '#fe65aa' })
  })

  it('has the same layers in both looks, so a change of look is just new colours', () => {
    expect(
      ids(withPins(dayStyle, 'day', pins, you, undefined, 'drive')),
    ).toEqual(ids(withPins(nightStyle, 'night', pins, you, undefined, 'drive')))
  })

  it('leaves the committed style alone', () => {
    const before = dayStyle.layers.length
    withPins(dayStyle, 'day', pins, you, 'way/2', 'drive')
    expect(dayStyle.layers).toHaveLength(before)
    expect(dayStyle.sources).not.toHaveProperty('pins')
  })

  it("fills each pin's middle with its kind's colour, the same as the card's label", () => {
    const colours = (look: 'day' | 'night') =>
      features(
        withPins(dayStyle, look, pins, you, undefined, 'drive'),
        'pins',
      ).map(({ properties }) => (properties as { colour: string }).colour)
    expect(colours('day')).toEqual([
      KIND_COLOURS.day.park,
      KIND_COLOURS.day.food,
    ])
    expect(colours('night')).toEqual([
      KIND_COLOURS.night.park,
      KIND_COLOURS.night.food,
    ])
  })
})
