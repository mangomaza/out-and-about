// Not sure is most of them, since the free sources rarely say
export type Price = 'free' | 'paid' | 'unknown'

// One run of days something's on, so a weekly market is one event per week. It has a place's id,
// name and position, and a kind that can sit next to the places' kinds, so it can become a pick.
export interface Event {
  id: string
  kind: 'event'
  name: string
  // ISO 8601 with Perth's offset. end is when it finishes, or midnight after its last day.
  start: string
  end: string
  // The source only gives the days, so it counts as on the whole of each day
  allDay: boolean
  // The last day of a season whose days the source doesn't give, like 2027-01-31. It only counts
  // on the weekends, and the screen says "On till 31 Jan" instead of a day it made up.
  onUntil?: string
  venue: string
  lat: number
  lon: number
  price: Price
  // Dollars, only when the source gives a real price
  priceFrom?: number
  url?: string
  source: string
  // What the source's licence asks the screen to show
  credit: string
}

export interface EventsFile {
  generated: string
  events: Event[]
}
