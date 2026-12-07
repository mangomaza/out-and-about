import { useEffect, useMemo, useState } from 'react'
import { announce } from './announce.ts'
import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import PickCard from './PickCard.tsx'
import { keyOf } from './pick-key.ts'
import type { Place } from './place.ts'
import { describeSaved, savedPicks, timedBy } from './saved.ts'
import { sunTimes } from './sun.ts'
import { conditionsFor } from './switches.ts'
import type { Forecast, WeatherFile } from './weather.ts'
import type { Choices } from './widen.ts'

interface SavedPicksProps {
  places: Place[]
  events: Event[]
  here: LatLon
  choices: Choices
  now: Date
  weather: WeatherFile | null
  forecast?: Forecast
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
}

// Every saved pick in one list, with no rounds and no Shuffle. The cards say whether each one's
// open for Now, Tonight or This weekend, and when an event's on. App gives this a key, so it starts
// fresh each time it opens, and until then a card stays put when its heart's turned off, so a slip
// of the thumb can be undone (ADR-021).
function SavedPicks({
  places,
  events,
  here,
  choices,
  now,
  weather,
  forecast,
  savedIds,
  toggleSaved,
}: SavedPicksProps) {
  const [shownIds] = useState(savedIds)
  const shown = useMemo(
    () => savedPicks(shownIds, places, events, here, choices.when, now),
    [shownIds, places, events, here, choices.when, now],
  )
  // A saved beach gets the sunset time too, the same as in the rounds (ADR-017)
  const sun = useMemo(() => sunTimes(now, here), [now, here])
  const sunset =
    conditionsFor(choices.when, now, sun, forecast) === 'sunset'
      ? sun.sunset
      : undefined
  const { note, spoken } = describeSaved(shownIds.size, shown.length)
  useEffect(() => announce(spoken), [spoken])
  const noted = note && (
    <div className="nothing">
      <p>{note}</p>
    </div>
  )

  if (shown.length === 0) return noted

  return (
    <>
      {/* Safari drops the list role once list-style is none */}
      <ul className="picks" role="list">
        {shown.map((pick) => {
          const km = distanceKm(here, pick)
          return (
            <PickCard
              key={pick.id}
              pick={pick}
              km={km}
              mode={timedBy(km, choices.mode)}
              when={choices.when}
              now={now}
              sunset={sunset}
              weather={weather}
              isSaved={savedIds.has(keyOf(pick))}
              toggleSaved={() => toggleSaved(pick)}
            />
          )
        })}
      </ul>
      {noted}
    </>
  )
}

export default SavedPicks
