import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PALETTES, restyle, type Style } from './restyle-map.ts'

// Twenty of the real Positron's layers, as OpenFreeMap served them on 7 Dec 2026
const positron = (): Style =>
  JSON.parse(
    readFileSync(new URL('./fixtures/positron.json', import.meta.url), 'utf8'),
  )

const ids = (style: Style) => style.layers.map(({ id }) => id)

const colours = (style: Style) =>
  style.layers.flatMap(({ paint = {} }) =>
    Object.entries(paint)
      .filter(([key]) => key.endsWith('-color'))
      .map(([, value]) => value),
  )

describe('restyle', () => {
  it('paints every layer from the palette', () => {
    for (const palette of Object.values(PALETTES)) {
      const allowed = Object.values(palette)
      for (const colour of colours(restyle(positron(), palette))) {
        expect(allowed).toContain(colour)
      }
    }
  })

  it('drops the borders, airports, shields, ice and shaded relief', () => {
    const kept = ids(restyle(positron(), PALETTES.day))
    for (const id of [
      'boundary_2',
      'aeroway-runway',
      'airport',
      'highway-shield-non-us',
      'landcover_ice_shelf',
    ]) {
      expect(kept).not.toContain(id)
    }
  })

  it('leaves out the sprite and anything that needs it', () => {
    const style = restyle(positron(), PALETTES.night)
    expect(style).not.toHaveProperty('sprite')
    const layouts = style.layers.map(({ layout = {} }) => Object.keys(layout))
    expect(layouts.flat().filter((key) => key.startsWith('icon-'))).toEqual([])
  })

  it('keeps the town names once their dots are gone', () => {
    const town = restyle(positron(), PALETTES.day).layers.find(
      ({ id }) => id === 'label_town',
    )
    expect(town?.layout?.['text-field']).toBeDefined()
    expect(town?.layout?.['text-font']).toEqual(['Noto Sans Bold'])
  })

  it('drops the shaded relief source along with its layer', () => {
    const { sources } = restyle(positron(), PALETTES.day)
    expect(Object.keys(sources)).toEqual(['openmaptiles'])
  })

  it('adds grass under the water in the parks colour', () => {
    const style = restyle(positron(), PALETTES.night)
    const kept = ids(style)
    expect(kept.indexOf('grass')).toBe(kept.indexOf('water') - 1)
    expect(style.layers[kept.indexOf('grass')].paint).toEqual({
      'fill-color': PALETTES.night.park,
    })
  })

  it('gives water names their own colour', () => {
    const label = restyle(positron(), PALETTES.day).layers.find(
      ({ id }) => id === 'water_name_point_label',
    )
    expect(label?.paint?.['text-color']).toBe(PALETTES.day.waterText)
  })

  it('refuses a layer it has no colour for', () => {
    const style = positron()
    style.layers.push({ id: 'ferry_route', type: 'line', paint: {} })
    expect(() => restyle(style, PALETTES.day)).toThrow('ferry_route')
  })
})
