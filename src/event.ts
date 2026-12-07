// Not sure is most of them, since the free sources rarely say
export type Price = 'free' | 'paid' | 'unknown'

// What kind of thing an event is, from its source's own category or failing that its name
// (ADR-026). A small fixed set, so a card can say "Live music" and never a source's own wording.
// Kids and food are one word so their label fits beside Share and Apple Maps.
export const EVENT_TYPES = [
  'live music',
  'comedy',
  'theatre',
  'dance',
  'film',
  'festival',
  'market',
  'food',
  'exhibition',
  'kids',
  'sport',
  'talk',
  'tour',
  'quiz',
] as const
export type EventType = (typeof EVENT_TYPES)[number]

// One run of days something's on, so a weekly market is one event per week. It has a place's id,
// name and position, and a kind that can sit next to the places' kinds, so it can become a pick.
export interface Event {
  id: string
  kind: 'event'
  name: string
  // Only when the source or the name says, so an event with none shows no type rather than a guess
  type?: EventType
  // ISO 8601 with Perth's offset. end is when it finishes, or midnight after its last day.
  start: string
  end: string
  // The end is the app's guess, so it's only used to tell when it's over, never shown
  endGuessed?: true
  // The source only gives the days, so it counts as on the whole of each day
  allDay: boolean
  // The last day of a season whose days the source doesn't give, like 2027-01-31. It only counts
  // on the weekends, and the screen says "On till 31 Jan" instead of a day it made up.
  onUntil?: string
  venue: string
  lat: number
  lon: number
  price: Price
  // Only when the venue says it's 18+, like every night at Metro City, so With kids never keeps it
  // whatever its name says (ADR-048)
  adultsOnly?: boolean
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
