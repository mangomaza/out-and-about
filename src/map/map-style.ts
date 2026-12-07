import type { MapOptions } from 'maplibre-gl'
import type { LatLon } from '../distance.ts'
import type { Look } from '../look.ts'
import type { Kind } from '../place.ts'

// MapLibre only exports the style's type through its options
export type Style = Exclude<MapOptions['style'], string | undefined>
type Layer = Style['layers'][number]

export interface Pin extends LatLon {
  id: string
  kind: Kind | 'event'
}

// The ids of the layers a tap can land on
export const PIN_LAYERS = ['pins', 'pin-chosen']

// Coral swim rings with a wet bark shadow by day, and pink neon rings with a glow at night (ADR-030).
// The middle is the kind's label colour, so a café and a park look different at a glance.
const PIN_COLOURS = {
  day: {
    ring: '#f9694f',
    halo: '#0b5c69',
    haloOpacity: 0.33,
    haloBlur: 0,
    haloShift: [0, 2],
    you: '#0492a7',
    youRing: '#ffffff',
  },
  night: {
    ring: '#fe65aa',
    halo: '#fe65aa',
    haloOpacity: 0.8,
    haloBlur: 0.6,
    haloShift: [0, 0],
    you: '#dfd6fd',
    youRing: '#2c0417',
  },
} as const

// The card labels' colours from index.css, which MapLibre can't read, so a test keeps them the same
export const KIND_COLOURS = {
  day: {
    park: '#2e6b1f',
    walk: '#7a4a0c',
    lookout: '#a33a1c',
    beach: '#0b5c8c',
    food: '#9a3b22',
    culture: '#6a3f99',
    event: '#006a7a',
  },
  night: {
    park: '#a8e08f',
    walk: '#f0c27a',
    lookout: '#ff9b7a',
    beach: '#8fd0ff',
    food: '#ffae8a',
    culture: '#d8b8ff',
    event: '#fe65aa',
  },
} as const

type KindGroup = keyof (typeof KIND_COLOURS)['day']

// Which of the label colours each kind wears, as in index.css
const KIND_GROUPS: Record<Kind | 'event', KindGroup> = {
  park: 'park',
  walk: 'walk',
  lookout: 'lookout',
  beach: 'beach',
  cafe: 'food',
  dessert: 'food',
  bar: 'food',
  restaurant: 'food',
  museum: 'culture',
  gallery: 'culture',
  art: 'culture',
  zoo: 'culture',
  aquarium: 'culture',
  market: 'event',
  event: 'event',
}

// A ring of 5 px round a 6 px middle, and a chosen one bigger and bolder, as in the sample
const RING = 5
const MIDDLE = 6
const CHOSEN_RING = 8
const CHOSEN_MIDDLE = 9
// The glow spreads wider than the shadow, which is just the pin's own size moved down
const HALO = { day: [11, 17], night: [22, 30] } as const

const point = ({ lat, lon }: LatLon) => ({
  type: 'Point' as const,
  coordinates: [lon, lat],
})

function pinLayers(look: Look): Layer[] {
  const colours = PIN_COLOURS[look]
  const [halo, chosenHalo] = HALO[look]
  const ring = (
    id: string,
    isChosen: boolean,
    middle: number,
    width: number,
  ): Layer => ({
    id,
    type: 'circle',
    source: 'pins',
    filter: ['==', ['get', 'chosen'], isChosen],
    paint: {
      'circle-radius': middle,
      'circle-color': ['get', 'colour'],
      'circle-stroke-width': width,
      'circle-stroke-color': colours.ring,
    },
  })
  return [
    {
      id: 'pin-halo',
      type: 'circle',
      source: 'pins',
      paint: {
        'circle-radius': [
          'case',
          ['==', ['get', 'chosen'], true],
          chosenHalo,
          halo,
        ],
        'circle-color': colours.halo,
        'circle-opacity': colours.haloOpacity,
        'circle-blur': colours.haloBlur,
        'circle-translate': [...colours.haloShift],
      },
    },
    ring('pins', false, MIDDLE, RING),
    ring('pin-chosen', true, CHOSEN_MIDDLE, CHOSEN_RING),
    {
      id: 'you-halo',
      type: 'circle',
      source: 'you',
      paint: {
        'circle-radius': 17,
        'circle-color': colours.you,
        'circle-opacity': 0.2,
      },
    },
    {
      id: 'you',
      type: 'circle',
      source: 'you',
      paint: {
        'circle-radius': 6,
        'circle-color': colours.you,
        'circle-stroke-width': 3,
        'circle-stroke-color': colours.youRing,
      },
    },
  ]
}

// The look's map with the picks and you drawn on top of everything, labels included. MapLibre
// works out what changed between two of these, so a new chosen pin or a new look is a quick update
// rather than a reload.
export function withPins(
  base: Style,
  look: Look,
  pins: Pin[],
  you: LatLon,
  chosen: string | undefined,
): Style {
  return {
    ...base,
    sources: {
      ...base.sources,
      pins: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: pins.map((pin) => ({
            type: 'Feature',
            properties: {
              id: pin.id,
              colour: KIND_COLOURS[look][KIND_GROUPS[pin.kind]],
              chosen: pin.id === chosen,
            },
            geometry: point(pin),
          })),
        },
      },
      you: {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: point(you) },
      },
    },
    layers: [...base.layers, ...pinLayers(look)],
  }
}
