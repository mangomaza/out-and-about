export type Kind = 'park' | 'walk' | 'lookout' | 'beach'

// [lat, lon], rounded to 5 decimal places (about a metre)
export type Point = [number, number]

// A photo from Wikimedia Commons, hosted with the app, and the credit its licence needs (ADR-011)
export interface Photo {
  // Under the app's address, like photos/<sha1>-960-q20.webp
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
  // Parks, nature reserves and unnamed beaches only, so the size filters can work them out. Outer
  // rings, holes ignored.
  outline?: Point[][]
  // A coastal beach OpenStreetMap has no name for, so it's named after the nearest suburb
  unnamed?: boolean
  // Added by the trim, for places whose Wikidata item has a photo that passes the rules
  photo?: Photo
}
