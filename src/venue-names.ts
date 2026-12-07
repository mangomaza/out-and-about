import type { Kind, Place } from './place.ts'

// Whether a venue's name and a place's name are the same place, on its own so the deploy's
// scripts can use it without the card's code (ADR-026, ADR-051)

const FILLER = new Set(['the', 'a', 'an', 'and', 'of', 'at', 'on', 'in'])

// Words that say what sort of place it is, so "South Beach" can't be South Beach Cafe and "Hyde
// Park Hotel" can't be Hyde Park
const KIND_WORDS = new Map<string, Kind>([
  ['beach', 'beach'],
  ['park', 'park'],
  ['gardens', 'park'],
  ['garden', 'park'],
  ['reserve', 'park'],
  ['square', 'park'],
  ['lookout', 'lookout'],
  ['cafe', 'cafe'],
  ['coffee', 'cafe'],
  ['bar', 'bar'],
  ['cocktail', 'bar'],
  ['hotel', 'bar'],
  ['pub', 'bar'],
  ['tavern', 'bar'],
  ['brewery', 'bar'],
  ['club', 'bar'],
  ['restaurant', 'restaurant'],
  ['bistro', 'restaurant'],
  ['brasserie', 'restaurant'],
  ['eatery', 'restaurant'],
  ['trattoria', 'restaurant'],
  ['osteria', 'restaurant'],
  ['pizzeria', 'restaurant'],
  ['museum', 'museum'],
  ['gallery', 'gallery'],
])
// Which side of a place or that it's in Perth, which a venue can add to a place's name, like
// "Langley Park West" or "Brookfield Place Perth"
const WHERE_WORDS = ['north', 'south', 'east', 'west', 'perth']
// More words that don't say which one, so two names can't match on these alone. South Beach is
// only ever South Beach, never South Fremantle Dog Beach.
const SORT_WORDS = new Set([
  ...KIND_WORDS.keys(),
  ...WHERE_WORDS,
  'centre',
  'city',
  'hall',
  'house',
  'place',
  'street',
  'theatre',
])

// "Holy Grounds (Boorloo/Perth)" is holy and grounds, and "Bobèche" is bobeche
export function wordsOf(name: string): string[] {
  return name
    .replace(/\(.*?\)/g, ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !FILLER.has(word))
}

export const isDistinct = (word: string) => !SORT_WORDS.has(word)

// The sort of place a name says it is, from the last word that says, like a bar for Hyde Park Hotel
function kindNamed(words: string[]): Kind | undefined {
  return words
    .map((word) => KIND_WORDS.get(word))
    .filter((kind) => kind !== undefined)
    .at(-1)
}

export type NameMatch = 'same' | 'close'

const allIn = (words: string[], other: Set<string>) =>
  words.every((word) => other.has(word))

// The same name once it's tidied up, or close: the place's name says more, like Court Hotel for
// "The Court", or the venue's only adds what sort of place or which side, like "Curate Bar" or
// "Langley Park West". A venue that's only the suburb the place is in doesn't say which place.
export function nameMatch(venue: string, place: Place): NameMatch | undefined {
  const venueWords = wordsOf(venue)
  const placeWords = wordsOf(place.name)
  if (venueWords.length === 0 || placeWords.length === 0) return undefined
  const inVenue = new Set(venueWords)
  const inPlace = new Set(placeWords)
  if (inVenue.size === inPlace.size && allIn(venueWords, inPlace)) return 'same'
  const named = kindNamed(venueWords)
  if (named && named !== place.kind) return undefined
  if (allIn(venueWords, inPlace)) {
    const suburb = new Set(wordsOf(place.suburb ?? ''))
    const isTheSuburb =
      inVenue.size === suburb.size && allIn(venueWords, suburb)
    return venueWords.some(isDistinct) && !isTheSuburb ? 'close' : undefined
  }
  if (allIn(placeWords, inVenue)) {
    // Every word it adds, so "Botanical Cafe, Kings Park" is somewhere in the park, not the park
    const addsOnlyTheSort = venueWords
      .filter((word) => !inPlace.has(word))
      .every((word) => KIND_WORDS.has(word) || WHERE_WORDS.includes(word))
    return placeWords.some(isDistinct) && addsOnlyTheSort ? 'close' : undefined
  }
  return undefined
}
