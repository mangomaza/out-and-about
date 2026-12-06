import { useCallback, useEffect, useMemo, useState } from 'react'
import { afterFor } from './after.ts'
import { announce } from './announce.ts'
import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import { weekendName } from './event-filters.ts'
import PickCard from './PickCard.tsx'
import { describeShown } from './pick-details.ts'
import type { Place } from './place.ts'
import { roundsOf } from './ranking.ts'
import { sunTimes } from './sun.ts'
import { eventsFor, isSunsetSoon, placesFor } from './switches.ts'
import {
  describeNothing,
  wideningsFor,
  type Choices,
  type Widening,
} from './widen.ts'

const WIDEN_LABELS: Record<Widening, (now: Date) => string> = {
  drive: () => 'Try Drive',
  weekend: (now) => `Try ${weekendName(now).toLowerCase()}`,
  'paid too': () => 'Show paid ones too',
}

interface PicksProps {
  places: Place[]
  events: Event[]
  here: LatLon
  choices: Choices
  now: Date
  choose: (choices: Choices) => void
}

// App gives this a key per choice and location, so a new one starts back at round 0
function Picks({ places, events, here, choices, now, choose }: PicksProps) {
  // Sunrise and sunset where the picks are measured from, on the same clock as the picks, so the
  // sunset and after dark rules move on when the app comes back after a while (ADR-017)
  const sun = useMemo(() => sunTimes(now, here), [now, here])
  // Places and events go round in the same rounds, since an event has a kind and a position too
  const roundsFor = useCallback(
    (wanted: Choices) =>
      roundsOf<Place | Event>(
        [
          ...placesFor(places, wanted, now, sun),
          ...eventsFor(events, wanted, now),
        ],
        here,
        wanted.mode,
        isSunsetSoon(wanted.when, now, sun),
      ),
    [places, events, here, now, sun],
  )
  const sunset = isSunsetSoon(choices.when, now, sun) ? sun.sunset : undefined
  const rounds = useMemo(() => roundsFor(choices), [roundsFor, choices])
  const [round, setRound] = useState(0)
  const shown = rounds.length > 0 ? rounds[round % rounds.length] : []
  const onScreen = shown.map(({ id }) => id)
  const widenings =
    shown.length === 0
      ? wideningsFor(choices, (wider) => roundsFor(wider).length > 0)
      : []
  const nothing = describeNothing(choices, widenings.length > 0, now)
  const summary =
    shown.length > 0 ? describeShown(shown.map(({ name }) => name)) : nothing
  // Once they load, after each Shuffle and when a switch changes them
  useEffect(() => announce(summary), [summary])

  if (shown.length === 0) {
    return (
      <div className="nothing">
        <p>{nothing}</p>
        {widenings.length > 0 && (
          <div className="widen">
            {widenings.map(({ widening, choices: wider }) => (
              <button
                key={widening}
                type="button"
                className="retry"
                onClick={() => choose(wider)}
              >
                {WIDEN_LABELS[widening](now)}
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {/* Safari drops the list role once list-style is none */}
      <ul className="picks" role="list">
        {shown.map((pick) => (
          <PickCard
            key={pick.id}
            pick={pick}
            km={distanceKm(here, pick)}
            mode={choices.mode}
            when={choices.when}
            now={now}
            sunset={sunset}
            after={afterFor(pick, places, onScreen, choices, now)}
          />
        ))}
      </ul>
      {rounds.length > 1 && (
        <button
          type="button"
          className="shuffle"
          onClick={() => setRound((current) => current + 1)}
        >
          Shuffle
        </button>
      )}
    </>
  )
}

export default Picks
