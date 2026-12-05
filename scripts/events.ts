import type { Event } from '../src/event.ts'
import { DAY_MS } from '../src/perth-time.ts'

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

// Each feed is one of these, so adding Eventfinda later is a new file and a line in fetch-events.ts.
// A key would come from an Actions secret through process.env, never the phone (ADR-014).
export interface EventSource {
  name: string
  fetchEvents(fetcher: Fetcher): Promise<Event[]>
}

// The screen only needs today and the coming weekend, and a few days spare covers a late deploy
const WINDOW_DAYS = 10

const hasPosition = ({ lat, lon }: Event) =>
  Number.isFinite(lat) && Number.isFinite(lon)

// Drops what's ended, starts too far out or has nowhere to pin, soonest first
export function upcomingEvents(events: Event[], now: Date): Event[] {
  const until = now.getTime() + WINDOW_DAYS * DAY_MS
  return events
    .filter(
      (event) =>
        hasPosition(event) &&
        Date.parse(event.end) > now.getTime() &&
        Date.parse(event.start) < until,
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}

interface Failure {
  source: string
  reason: string
}

// A source that fails just leaves its events out, so the deploy still goes ahead
export async function collectEvents(
  sources: EventSource[],
  fetcher: Fetcher,
  now: Date,
): Promise<{ events: Event[]; failures: Failure[] }> {
  const results = await Promise.allSettled(
    sources.map((source) => source.fetchEvents(fetcher)),
  )
  const events: Event[] = []
  const failures: Failure[] = []
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      events.push(...result.value)
    } else {
      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason)
      failures.push({ source: sources[index].name, reason })
    }
  })
  return { events: upcomingEvents(events, now), failures }
}
