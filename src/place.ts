export type Kind = 'park' | 'walk' | 'lookout' | 'beach'

// [lat, lon], rounded to 5 decimal places (about a metre)
export type Point = [number, number]

export interface Place {
  id: string
  kind: Kind
  name: string
  lat: number
  lon: number
  wikipedia?: string
  wikidata?: string
  // Parks, nature reserves and unnamed beaches only, so the size filters can work them out. Outer
  // rings, holes ignored.
  outline?: Point[][]
  // A coastal beach OpenStreetMap has no name for, so it's named after the nearest suburb
  unnamed?: boolean
}
