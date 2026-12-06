import { useEffect, useMemo, useState } from 'react'
import type { Event } from './event.ts'
import type { Place } from './place.ts'
import {
  loadSaved,
  storeSaved,
  toggleSaved,
  withoutEnded,
  type Saved,
} from './saved.ts'

// The saved picks, kept in localStorage so they're still there next time (ADR-021). They go by the
// same now as the picks, so an event comes off the list when the app catches up with the time.
export function useSaved(now: Date): {
  saved: Saved[]
  toggle: (pick: Place | Event) => void
} {
  const [stored, setStored] = useState(() => loadSaved(() => localStorage))
  const saved = useMemo(() => withoutEnded(stored, now), [stored, now])

  // Written back whenever it changes, which takes anything that's ended out of storage too
  useEffect(() => storeSaved(() => localStorage, saved), [saved])

  const toggle = (pick: Place | Event) =>
    setStored((current) => toggleSaved(current, pick))
  return { saved, toggle }
}
