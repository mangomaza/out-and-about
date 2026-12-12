import { distanceKm, type LatLon } from '../src/distance.ts'
import type { Kind, Place, Suburb } from '../src/place.ts'
import {
  isInPerth,
  isSameName,
  round,
  nearestSuburb,
  normalisedName,
} from './places.ts'

export interface OvertureRow extends LatLon {
  id: string
  name: string | null
  category: string
  confidence: number
  operating_status?: string | null
  datasets: string[]
}

const KINDS = new Map<string, Kind>([
  ['cafe', 'cafe'],
  ['coffee_shop', 'cafe'],
  ['restaurant', 'restaurant'],
  ['bar', 'bar'],
  ['pub', 'bar'],
  ['beer_garden', 'bar'],
  ['wine_bar', 'bar'],
  ['cocktail_bar', 'bar'],
  ['sports_bar', 'bar'],
  ['ice_cream_shop', 'dessert'],
  ['dessert_shop', 'dessert'],
  ['gelato_shop', 'dessert'],
  ['chocolatier', 'dessert'],
  ['frozen_yogurt_shop', 'dessert'],
  ['bubble_tea_shop', 'dessert'],
  ['bubble_tea', 'dessert'],
  ['park', 'park'],
  ['botanical_garden', 'park'],
  ['beach', 'beach'],
])

const TAKEAWAY_CHAINS = [
  'Subway',
  "Domino's",
  'KFC',
  'Red Rooster',
  'Chicken Treat',
  "Hungry Jack's",
  "McDonald's",
  'Soul Origin',
  'Noodle Box',
  'Wokinabox',
  'Oporto',
  "Roll'd",
  'Taco Bell',
  'Pizza Hut',
].map(normalisedName)

const NOISE =
  /accountant|pty[.\s]*ltd|clinic|school|toy\s+library|campus|apartments|real\s+estate/i

const TREATS = new Map([
  ['bubble_tea', 'bubble tea'],
  ['bubble_tea_shop', 'bubble tea'],
  ['dessert_shop', 'dessert'],
  ['chocolatier', 'chocolate'],
  ['frozen_yogurt_shop', 'frozen yoghurt'],
])

function foursquareAlone(datasets: string[]) {
  const sources = new Set(datasets.map((dataset) => dataset.toLowerCase()))
  sources.delete('overture')
  return sources.size === 1 && sources.has('foursquare')
}

export function overturePlaces(
  rows: OvertureRow[],
  osm: Place[],
  suburbs: Suburb[],
): Place[] {
  const places: Place[] = []
  for (const row of rows) {
    const { id, category, confidence, operating_status, datasets, lat, lon } =
      row
    const name = row.name?.trim()
    const kind = KINDS.get(category)
    if (
      !id ||
      !name ||
      !kind ||
      !Number.isFinite(confidence) ||
      confidence < 0.9 ||
      (operating_status && operating_status !== 'open') ||
      !isInPerth(row) ||
      foursquareAlone(datasets ?? []) ||
      NOISE.test(name)
    )
      continue
    const key = normalisedName(name)
    if (!key || TAKEAWAY_CHAINS.some((chain) => key.startsWith(chain))) continue
    const radius = kind === 'park' || kind === 'beach' ? 0.25 : 0.15
    if (
      osm.some(
        (place) =>
          place.kind === kind &&
          distanceKm(row, place) <= radius &&
          isSameName(place.name, name),
      )
    )
      continue

    const place: Place = {
      id: 'overture/' + id,
      kind,
      name,
      lat: round(lat),
      lon: round(lon),
      suburb: nearestSuburb(row, suburbs),
    }
    const treat = TREATS.get(category)
    if (treat) place.treat = treat
    if (category === 'pub') place.pub = true
    places.push(place)
  }
  return places
}
