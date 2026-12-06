import { GROUP_OF, type Group, type Kind } from './place.ts'

// What the select next to Walk/Drive narrows the picks down to, for when you already know you want
// coffee, or the saved list. It isn't remembered, so every open starts on All kinds (ADR-021).
export type Show = 'all' | Group | 'saved'

export const SHOW_OPTIONS: { value: Show; label: string }[] = [
  { value: 'all', label: 'All kinds' },
  { value: 'outdoors', label: 'Outdoors' },
  { value: 'food and drink', label: 'Food & drink' },
  { value: 'culture', label: 'Culture' },
  { value: 'events', label: 'Events' },
  { value: 'saved', label: 'Saved' },
]

// A group keeps its own kinds and nothing else, so its rounds come out of the same ranking with
// just the one line in it. Saved isn't a group and has no rounds, since the screen lists the saved
// picks instead.
export function inGroup<T extends { kind: Kind }>(picks: T[], show: Show): T[] {
  return show === 'all'
    ? picks
    : picks.filter(({ kind }) => GROUP_OF[kind] === show)
}
