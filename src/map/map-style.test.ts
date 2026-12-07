import { describe, expect, it } from 'vitest'
import day from './day.json'
import { KIND_COLOURS, withPins, type Pin, type Style } from './map-style.ts'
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

describe('withPins', () => {
  it('draws the pins and you over the whole map, labels too', () => {
    const style = withPins(dayStyle, 'day', pins, you, undefined)
    expect(ids(style).slice(0, dayStyle.layers.length)).toEqual(ids(dayStyle))
    expect(ids(style).slice(dayStyle.layers.length)).toEqual([
      'pin-halo',
      'pins',
      'pin-chosen',
      'you-halo',
      'you',
    ])
  })

  it('marks only the chosen pin for the bigger ring', () => {
    const style = withPins(dayStyle, 'day', pins, you, 'node/3')
    expect(features(style, 'pins').map(({ properties }) => properties)).toEqual(
      [
        { id: 'way/2', colour: '#2e6b1f', chosen: false },
        { id: 'node/3', colour: '#9a3b22', chosen: true },
      ],
    )
  })

  it('puts you where the picks are measured from', () => {
    const [here] = features(
      withPins(dayStyle, 'day', [], you, undefined),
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
    expect(ring(withPins(dayStyle, 'day', pins, you, undefined))).toMatchObject(
      { 'circle-stroke-color': '#f9694f' },
    )
    expect(
      ring(withPins(nightStyle, 'night', pins, you, undefined)),
    ).toMatchObject({ 'circle-stroke-color': '#fe65aa' })
  })

  it('has the same layers in both looks, so a change of look is just new colours', () => {
    expect(ids(withPins(dayStyle, 'day', pins, you, undefined))).toEqual(
      ids(withPins(nightStyle, 'night', pins, you, undefined)),
    )
  })

  it('leaves the committed style alone', () => {
    const before = dayStyle.layers.length
    withPins(dayStyle, 'day', pins, you, 'way/2')
    expect(dayStyle.layers).toHaveLength(before)
    expect(dayStyle.sources).not.toHaveProperty('pins')
  })

  it("fills each pin's middle with its kind's colour, the same as the card's label", () => {
    const colours = (look: 'day' | 'night') =>
      features(withPins(dayStyle, look, pins, you, undefined), 'pins').map(
        ({ properties }) => (properties as { colour: string }).colour,
      )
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
