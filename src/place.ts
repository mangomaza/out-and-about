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
  // Parks and nature reserves only, so the size filter can work them out. Outer rings, holes ignored.
  outline?: Point[][]
}
