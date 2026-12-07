import type { WeeklyHours } from './hours.ts'

export type Kind =
  | 'park'
  | 'walk'
  | 'lookout'
  | 'beach'
  | 'cafe'
  | 'dessert'
  | 'bar'
  | 'museum'
  | 'gallery'
  // The kinds from 7 Dec (ADR-034)
  | 'restaurant'
  | 'market'
  | 'art'
  | 'zoo'
  | 'aquarium'
  // Events aren't places (src/event.ts), but they share the kind so the ranking and the labels
  // can take them alongside the places
  | 'event'

// The rounds go round these in this order, so every group in range gets a slot (ADR-013)
export const GROUPS = [
  'outdoors',
  'food and drink',
  'culture',
  'events',
] as const
export type Group = (typeof GROUPS)[number]

export const GROUP_OF: Record<Kind, Group> = {
  park: 'outdoors',
  walk: 'outdoors',
  lookout: 'outdoors',
  beach: 'outdoors',
  cafe: 'food and drink',
  dessert: 'food and drink',
  bar: 'food and drink',
  museum: 'culture',
  gallery: 'culture',
  restaurant: 'food and drink',
  art: 'culture',
  zoo: 'culture',
  aquarium: 'culture',
  // A market is on at set times like an event, and What's on is where you'd look for one
  market: 'events',
  event: 'events',
}

// Out in the open and there any time, so they need no hours, count for Free only and get an after
// line. That's the outdoors group and public art, which you walk up to like a park (ADR-020,
// ADR-034).
export const FREE_ANY_TIME: readonly Kind[] = [
  'park',
  'walk',
  'lookout',
  'beach',
  'art',
]

// What rain spoils, so it goes last when rain's likely (ADR-019). Most markets are stalls out in
// the open, and the zoo is all paths between enclosures.
export const NO_ROOF: readonly Kind[] = [...FREE_ANY_TIME, 'zoo', 'market']

// The places to watch the sun go down from, which come first in the hour and a half before sunset
// (ADR-017)
export const SUNSET_KINDS: readonly Kind[] = ['beach', 'lookout']

// [lat, lon], rounded to 5 decimal places (about a metre)
export type Point = [number, number]

// What a park or beach has, as OpenStreetMap tags it, in the order its card lists them (ADR-024).
// The first four came first, and the rest since 7 Dec (ADR-033). A place with accessible toilets
// gets toilets too, so a copy of the app from before still says it has some.
export const FACILITIES = [
  'playground',
  'dog_park',
  'toilets',
  'accessible_toilets',
  'bbq',
  'shade',
  'drinking_water',
  'showers',
] as const
export type Facility = (typeof FACILITIES)[number]

// A place=suburb, town or city point from OpenStreetMap. Every place carries the nearest one's name,
// and places.json ships the list so the picker can measure from one (ADR-016).
export interface Suburb {
  name: string
  lat: number
  lon: number
}

// A photo from Wikimedia Commons, hosted with the app, and the credit its licence needs (ADR-011)
export interface Photo {
  // Under the app's address, like photos/<sha1>-960-4x3-720-q35.webp
  src: string
  width: number
  height: number
  // Plain text. Only a public domain or CC0 photo can be without one.
  author?: string
  // Commons' short name, like CC BY-SA 4.0 or Public domain
  licence: string
  // Public domain has no licence page
  licenceUrl?: string
  // The photo's page on Commons
  source: string
}

export interface Place {
  id: string
  kind: Kind
  name: string
  lat: number
  lon: number
  wikipedia?: string
  wikidata?: string
  // The nearest suburb or town, so a maps link can search by name and find this one
  suburb?: string
  // Parks, nature reserves and unnamed beaches only, so the size filters can work them out. Outer
  // rings, holes ignored.
  outline?: Point[][]
  // A coastal beach OpenStreetMap has no name for, so it's named after the nearest suburb
  unnamed?: boolean
  // OpenStreetMap's opening_hours and fee tags as they are, on the raw pull only. The trim turns
  // them into hours and free (ADR-012).
  openingHours?: string
  fee?: string
  // Cafés, bars, museums and the rest only, Monday first
  hours?: WeeklyHours
  // A museum or gallery tagged fee=no. Outdoor places and public art are always free, so they don't
  // carry it.
  free?: boolean
  // Added by the trim, for places whose Wikidata item has a photo that passes the rules
  photo?: Photo
  // Added by the trim to parks and beaches that have any, in FACILITIES order (ADR-024)
  facilities?: Facility[]
  // A walking trail's route, worked out in the pull (ADR-027). Nature reserves don't have one.
  walk?: Walk
  // A beach on the sea rather than the river or a lake, so the sea's forecast is about it (ADR-028)
  sea?: boolean
  // What a sweet treat place sells when it isn't ice cream, like "bubble tea" or "doughnuts", so
  // its label can say so (ADR-039)
  treat?: string
  // What a restaurant serves, like "Thai" or "pizza", as it reads mid-sentence (ADR-034)
  cuisine?: string
  // A bar that's a pub, so its label says so (ADR-003)
  pub?: true
}

// What a walking trail's route relation says about it (ADR-027)
export interface Walk {
  // From its distance tag, or else the ways mapped for it, to 0.1 km
  km: number
  // True for a loop and false for one way. Missing when the mapping can't say, like a route in
  // pieces or one whose mapped ways don't add up to its distance tag.
  loop?: boolean
  // Where the maps links go: the end, or the point of a loop, nearest a car park within 300 m, or
  // else the route's first end, or where a loop's first way starts
  start: Point
}
