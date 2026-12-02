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
  // Parks only, so the park filter can work out their size. Outer rings, holes ignored.
  outline?: Point[][]
}
