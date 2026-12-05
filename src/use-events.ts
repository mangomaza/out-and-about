import { useEffect, useState } from 'react'
import type { Event } from './event.ts'

// events.json is built in every deploy (ADR-014), so like places.json it's fetched, not bundled
async function fetchEvents(): Promise<Event[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}events.json`)
  if (!response.ok) throw new Error(`events.json answered ${response.status}`)
  const body: unknown = await response.json()
  const events =
    typeof body === 'object' && body !== null && 'events' in body
      ? body.events
      : undefined
  if (!Array.isArray(events)) throw new Error('events.json has no events list')
  return events as Event[]
}

// Undefined while it loads, so the picks wait for it rather than reshuffle when it lands. Events are
// extra, so when they fail to load the screen goes on with places only and says nothing.
export function useEvents(): Event[] | undefined {
  const [events, setEvents] = useState<Event[]>()

  useEffect(() => {
    let isCurrent = true
    fetchEvents().then(
      (loaded) => isCurrent && setEvents(loaded),
      () => isCurrent && setEvents([]),
    )
    return () => {
      isCurrent = false
    }
  }, [])

  return events
}
