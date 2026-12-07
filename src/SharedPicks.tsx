import { useEffect, useMemo } from 'react'
import { afterFor } from './after.ts'
import { announce } from './announce.ts'
import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import PickCard from './PickCard.tsx'
import { keyOf } from './pick-key.ts'
import type { Place } from './place.ts'
import { describeShared } from './shared-round.ts'
import { sunTimes } from './sun.ts'
import { conditionsFor } from './switches.ts'
import type { Forecast, WeatherFile } from './weather.ts'
import type { Choices } from './widen.ts'

interface SharedBannerProps {
  showing: number
  finished: number
  missing: number
  leave: () => void
}

// Under the line under the title, saying whose picks these are, with the way back to your own
// (ADR-022). A region named by its heading, so VoiceOver's rotor finds it.
export function SharedBanner({
  showing,
  finished,
  missing,
  leave,
}: SharedBannerProps) {
  const { note } = describeShared(showing, finished, missing)
  return (
    <section className="shared" aria-labelledby="shared-heading">
      <h2 id="shared-heading">Picks shared with you</h2>
      {note && <p>{note}</p>}
      <button type="button" className="retry" onClick={leave}>
        Show picks near me
      </button>
    </section>
  )
}

interface SharedPicksProps {
  picks: (Place | Event)[]
  finished: number
  missing: number
  places: Place[]
  here: LatLon
  choices: Choices
  now: Date
  weather: WeatherFile | null
  forecast?: Forecast
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
}

// Exactly the picks a friend sent, in their order, measured from their suburb's point. They're a
// list rather than a deck, since someone already picked them, and the cards read for the link's
// Walk or Drive and Now, Tonight or This weekend. The sunset time and the after line come the same
// way as on the deck.
function SharedPicks({
  picks,
  finished,
  missing,
  places,
  here,
  choices,
  now,
  weather,
  forecast,
  savedIds,
  toggleSaved,
}: SharedPicksProps) {
  const sun = useMemo(() => sunTimes(now, here), [now, here])
  const sunset =
    conditionsFor(choices.when, now, sun, forecast) === 'sunset'
      ? sun.sunset
      : undefined
  const onScreen = picks.map(({ id }) => id)
  const { spoken } = describeShared(picks.length, finished, missing)
  useEffect(() => announce(spoken), [spoken])

  if (picks.length === 0) return null

  return (
    // Safari drops the list role once list-style is none
    <ul className="picks" role="list">
      {picks.map((pick) => (
        <PickCard
          key={pick.id}
          pick={pick}
          km={distanceKm(here, pick)}
          mode={choices.mode}
          when={choices.when}
          now={now}
          sunset={sunset}
          after={afterFor(pick, places, onScreen, choices, now)}
          weather={weather}
          isSaved={savedIds.has(keyOf(pick))}
          toggleSaved={() => toggleSaved(pick)}
        />
      ))}
    </ul>
  )
}

export default SharedPicks
