import { useEffect, useMemo, useState } from 'react'
import type { Event } from './event.ts'
import type { Place } from './place.ts'
import {
  loadSaved,
  storeSaved,
  toggleSaved,
  withListings,
  withoutEnded,
  type Saved,
} from './saved.ts'

// The saved picks, kept in localStorage so they're still there next time (ADR-021). They go by the
// same now as the picks, so an event comes off the list when the app catches up with the time, and
// by the events, so a show lasts until its listing's last session ends.
export function useSaved(
  now: Date,
  events: Event[] | undefined,
): {
  saved: Saved[]
  toggle: (pick: Place | Event) => void
} {
  const [stored, setStored] = useState(() => loadSaved(() => localStorage))
  const saved = useMemo(
    () => withoutEnded(withListings(stored, events ?? []), now),
    [stored, events, now],
  )

  // Written back whenever it changes, which takes anything that's ended out of storage too. Not
  // before the events are in, since a show's later sessions can keep it on the list.
  useEffect(() => {
    if (events) storeSaved(() => localStorage, saved)
  }, [saved, events])

  // From the list as it's shown, so a heart that's on for an event saved by its old session id
  // turns it off rather than saving it again
  const toggle = (pick: Place | Event) => setStored(toggleSaved(saved, pick))
  return { saved, toggle }
}
