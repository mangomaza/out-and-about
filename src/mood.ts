import type { Event } from './event.ts'
import type { Kind, Place } from './place.ts'

// The chips under the switches, for when you already know you want coffee. Each one is a few kinds,
// and like the select they replace, none of them is remembered, so every open starts on All
// (ADR-021, ADR-031).
export type Mood =
  | 'all'
  | 'fresh air'
  | 'coffee'
  | 'sweet treat'
  | 'drink'
  | 'dinner'
  | 'culture'
  | 'whats on'

export const MOODS: { value: Mood; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'fresh air', label: 'Fresh air' },
  { value: 'coffee', label: 'Coffee' },
  { value: 'sweet treat', label: 'Sweet treat' },
  { value: 'drink', label: 'A drink' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'culture', label: 'Culture' },
  { value: 'whats on', label: "What's on" },
]

const KINDS_IN: Record<Exclude<Mood, 'all'>, readonly Kind[]> = {
  'fresh air': ['park', 'walk', 'lookout', 'beach'],
  coffee: ['cafe'],
  'sweet treat': ['dessert'],
  drink: ['bar'],
  dinner: ['restaurant'],
  culture: ['museum', 'gallery', 'art', 'zoo', 'aquarium'],
  'whats on': ['event', 'market'],
}

// What the chips decide. With kids sits on top of whichever mood is chosen.
export interface MoodChoice {
  mood: Mood
  withKids: boolean
}

// Beaches, sweet treats, museums, the zoo and aquarium, markets and public art are fine for kids as
// they are, and a park needs a playground (ADR-034). Every sweet treat counts, bubble tea and
// doughnuts as much as ice cream (ADR-039).
const KIDS_KINDS: readonly Kind[] = [
  'beach',
  'dessert',
  'museum',
  'zoo',
  'aquarium',
  'market',
  'art',
]

// An event has one type, and a more particular one wins, so a kids' comedy show is comedy (ADR-026).
// Its name still counts, so that show's still in.
const FOR_KIDS = /\b(kids?|family|families|children)\b/i

// Parks with a playground, the kinds above and events that are for kids, by their type or their
// name, plus markets, the same as a market place, unless the venue says it's 18+. Cafés, bars,
// restaurants and everything else drop out.
export function isForKids(pick: Place | Event): boolean {
  if ('venue' in pick)
    return (
      !pick.adultsOnly &&
      (pick.type === 'kids' ||
        pick.type === 'market' ||
        FOR_KIDS.test(pick.name))
    )
  if (pick.kind === 'park')
    return pick.facilities?.includes('playground') ?? false
  return KIDS_KINDS.includes(pick.kind)
}

// The mood keeps its own kinds, then With kids keeps what's fine for kids
export function inMood<T extends Place | Event>(
  picks: T[],
  { mood, withKids }: MoodChoice,
): T[] {
  return picks.filter(
    (pick) =>
      (mood === 'all' || KINDS_IN[mood].includes(pick.kind)) &&
      (!withKids || isForKids(pick)),
  )
}
