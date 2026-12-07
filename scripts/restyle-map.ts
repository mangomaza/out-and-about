import type { Look } from '../src/look.ts'

// Only the parts of a MapLibre style this touches, so the script needs nothing from npm
export interface StyleLayer {
  id: string
  type: string
  source?: string
  'source-layer'?: string
  filter?: unknown
  layout?: Record<string, unknown>
  paint?: Record<string, unknown>
}

export interface Style {
  sources: Record<string, unknown>
  sprite?: unknown
  glyphs?: string
  layers: StyleLayer[]
}

export interface MapPalette {
  background: string
  residential: string
  park: string
  wood: string
  water: string
  building: string
  road: string
  casing: string
  major: string
  motorway: string
  rail: string
  text: string
  halo: string
  waterText: string
}

// From the sample Asad picked on 7 Dec. Day is a paler sky than --paper so the coral pins stand out,
// with --ink for the words. Night's ground is --paper's plum and the words are the palette's
// lavender, with a plum halo, so every label is at least 7:1 against its halo (ADR-032).
export const PALETTES: Record<Look, MapPalette> = {
  day: {
    background: '#eef9fc',
    residential: '#e6f5fa',
    park: '#cdefdd',
    wood: '#c2ead3',
    water: '#8ed6ea',
    building: '#d9eef4',
    road: '#ffffff',
    casing: '#c9e3ec',
    major: '#ffffff',
    motorway: '#ffd3c9',
    rail: '#b6ccd3',
    text: '#220e0a',
    halo: '#ffffff',
    waterText: '#0b5c69',
  },
  night: {
    background: '#2c0417',
    residential: '#33061c',
    park: '#3b0e2b',
    wood: '#401030',
    water: '#2a1450',
    building: '#3e0b25',
    road: '#4f1534',
    casing: '#2c0417',
    major: '#6e2149',
    motorway: '#b0397a',
    rail: '#5a2440',
    text: '#dfd6fd',
    halo: '#2c0417',
    waterText: '#b6a8f0',
  },
}

// Borders, airports, road number shields, ice and the shaded relief under zoom 6 are no use for
// "what's near here", and the shields and the airport need the sprite, which the styles leave out
const UNWANTED = /boundary|shield|aeroway|airport|ice_shelf|glacier/

// One font for every label, so the phone fetches one set of glyphs rather than three
const FONT = ['Noto Sans Bold']

// The paint a layer gets, by its id in OpenFreeMap's Positron. A layer this doesn't know throws, so
// a new one in Positron gets a colour picked for it instead of keeping its grey.
function paintFor(layer: StyleLayer, palette: MapPalette) {
  const { id, type } = layer
  if (type === 'background') return { 'background-color': palette.background }
  if (type === 'symbol') {
    return {
      'text-color': id.startsWith('water') ? palette.waterText : palette.text,
      'text-halo-color': palette.halo,
      'text-halo-width': 1.5,
    }
  }
  if (id === 'park') return { 'fill-color': palette.park }
  if (id === 'landcover_wood') return { 'fill-color': palette.wood }
  if (id === 'water') return { 'fill-color': palette.water }
  if (id === 'waterway') return { 'line-color': palette.water }
  if (id === 'landuse_residential') return { 'fill-color': palette.residential }
  if (id === 'building') {
    return {
      'fill-color': palette.building,
      'fill-outline-color': palette.building,
    }
  }
  if (id === 'road_area_pier') return { 'fill-color': palette.road }
  if (type === 'line') {
    if (id.includes('casing')) return { 'line-color': palette.casing }
    if (id.includes('motorway')) return { 'line-color': palette.motorway }
    if (id.includes('major')) return { 'line-color': palette.major }
    if (id.includes('rail')) return { 'line-color': palette.rail }
    if (id.includes('highway') || id.includes('road')) {
      return { 'line-color': palette.road }
    }
  }
  throw new Error(`No colour for the ${type} layer ${id}`)
}

function recolour(layer: StyleLayer, palette: MapPalette): StyleLayer {
  const paint: Record<string, unknown> = {
    ...layer.paint,
    ...paintFor(layer, palette),
  }
  // A soft halo blurs the edge of every letter, and a crisp one reads better on a phone
  delete paint['text-halo-blur']
  if (!layer.layout) return { ...layer, paint }
  // The town dots at low zoom are icons from the sprite, so only the names stay
  const layout = Object.fromEntries(
    Object.entries(layer.layout).filter(([key]) => !key.startsWith('icon-')),
  )
  if ('text-font' in layout) layout['text-font'] = FONT
  return { ...layer, layout, paint }
}

// Positron leaves grass out, and most of the app's places are parks, so it goes back in with the
// parks' colour, under the water like the rest of the land
function grass(palette: MapPalette): StyleLayer {
  return {
    id: 'grass',
    type: 'fill',
    source: 'openmaptiles',
    'source-layer': 'landcover',
    filter: ['==', ['get', 'class'], 'grass'],
    paint: { 'fill-color': palette.park },
  }
}

// OpenFreeMap's Positron in one look's colours, with no sprite, so the phone never downloads it
export function restyle<T extends Style>(style: T, palette: MapPalette): T {
  const kept = style.layers
    .filter(({ id, type }) => type !== 'raster' && !UNWANTED.test(id))
    .map((layer) => recolour(layer, palette))
  const water = kept.findIndex(({ id }) => id === 'water')
  if (water < 0) throw new Error('No water layer to put the grass under')
  const layers = [...kept.slice(0, water), grass(palette), ...kept.slice(water)]
  const used = new Set(layers.map(({ source }) => source))
  const sources = Object.fromEntries(
    Object.entries(style.sources).filter(([name]) => used.has(name)),
  )
  const restyled = { ...style, sources, layers }
  delete restyled.sprite
  return restyled
}
