import { useCallback, useEffect, useMemo, useState } from 'react'
import { afterFor } from './after.ts'
import { announce } from './announce.ts'
import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import { weekendName } from './event-filters.ts'
import PickCard from './PickCard.tsx'
import { eventsAtPlaces } from './on-here.ts'
import { describeShown } from './pick-details.ts'
import { keyOf } from './pick-key.ts'
import type { Place, Suburb } from './place.ts'
import { roundsOf } from './ranking.ts'
import { roundToShare, sendRound } from './shared-round.ts'
import { inGroup } from './show.ts'
import { sunTimes } from './sun.ts'
import { conditionsFor, eventsFor, placesFor } from './switches.ts'
import { describeOrder } from './why-this-order.ts'
import { forecastNear, type WeatherFile } from './weather.ts'
import {
  describeNothing,
  wideningsFor,
  type Choices,
  type Widening,
} from './widen.ts'

const WIDEN_LABELS: Record<Widening, (now: Date) => string> = {
  drive: () => 'Try Drive',
  'all kinds': () => 'Show all kinds',
  weekend: (now) => `Try ${weekendName(now).toLowerCase()}`,
  'paid too': () => 'Show paid ones too',
}

// The plain address the app's at, like https://mangomaza.github.io/out-and-about/
const SITE = new URL(import.meta.env.BASE_URL, window.location.origin).href

// Sends the round on screen, or copies its link where there's no share sheet (ADR-022)
function ShareRoundButton({
  round,
}: {
  round: { title: string; url: string }
}) {
  const share = () => {
    sendRound(
      round,
      typeof navigator.share === 'function'
        ? (data) => navigator.share(data)
        : undefined,
      (text) => navigator.clipboard.writeText(text),
    ).then((said) => said && announce(said))
  }
  return (
    <button
      type="button"
      className="share-round"
      onClick={share}
      aria-label="Share these picks"
    >
      {/* The iOS share glyph, a box with an arrow coming out of the top */}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8.5 9.5H7a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17 9.5h-1.5M12 14V3.5M8.5 7 12 3.5 15.5 7" />
      </svg>
    </button>
  )
}

interface PicksProps {
  places: Place[]
  events: Event[]
  // Where a shared round's link says it's from, instead of the phone (ADR-022)
  suburbs: Suburb[]
  here: LatLon
  choices: Choices
  now: Date
  // Null when weather.json didn't load (ADR-019)
  weather: WeatherFile | null
  choose: (choices: Choices) => void
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
}

// App gives this a key per choice and location, so a new one starts back at round 0
function Picks({
  places,
  events,
  suburbs,
  here,
  choices,
  now,
  weather,
  choose,
  savedIds,
  toggleSaved,
}: PicksProps) {
  // Sunrise and sunset where the picks are measured from, on the same clock as the picks, so the
  // sunset and after dark rules move on when the app comes back after a while (ADR-017)
  const sun = useMemo(() => sunTimes(now, here), [now, here])
  const forecast = useMemo(
    () => (weather ? forecastNear(weather, here) : undefined),
    [weather, here],
  )
  // Places and events go round in the same rounds, since an event has a kind and a position too.
  // With a group chosen in the select, only that group's go in. The sun and the weather are the
  // ones where the rounds are measured from, which is a suburb's point for a share link (ADR-022).
  const roundsFrom = useCallback(
    (from: LatLon, wanted: Choices) => {
      const sunThere = sunTimes(now, from)
      const conditions = conditionsFor(
        wanted.when,
        now,
        sunThere,
        weather ? forecastNear(weather, from) : undefined,
      )
      return roundsOf<Place | Event>(
        inGroup(
          [
            ...placesFor(places, wanted, now, sunThere, conditions),
            ...eventsFor(events, wanted, now),
          ],
          wanted.show,
        ),
        from,
        wanted.mode,
        conditions,
        wanted.show !== 'all',
      )
    },
    [places, events, now, weather],
  )
  const roundsFor = useCallback(
    (wanted: Choices) => roundsFrom(here, wanted),
    [roundsFrom, here],
  )
  const conditions = conditionsFor(choices.when, now, sun, forecast)
  // A wet sunset gets no sunset time on its cards, since it gets no boost either
  const sunset = conditions === 'sunset' ? sun.sunset : undefined
  const rounds = useMemo(() => roundsFor(choices), [roundsFor, choices])
  // What's on at the places, from the same events the switches would show (ADR-026)
  const onAtPlaces = useMemo(
    () => eventsAtPlaces(eventsFor(events, choices, now), places),
    [events, choices, now, places],
  )
  const [round, setRound] = useState(0)
  const roundShown = rounds.length > 0 ? round % rounds.length : 0
  const shown = rounds.length > 0 ? rounds[roundShown] : []
  const onScreen = shown.map(({ id }) => id)
  const widenings =
    shown.length === 0
      ? wideningsFor(choices, (wider) => roundsFor(wider).length > 0)
      : []
  const toShare = useMemo(
    () =>
      roundToShare(
        SITE,
        suburbs,
        { here, round, mode: choices.mode, when: choices.when },
        (from) => roundsFrom(from, choices),
      ),
    [suburbs, here, round, choices, roundsFrom],
  )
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

  const why = describeOrder(
    shown.map(({ kind }) => kind),
    conditions,
    roundShown,
    sunset,
  )
  return (
    <>
      <p className="picks-why">{why}</p>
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
            weather={weather}
            onHere={'venue' in pick ? undefined : onAtPlaces.get(pick.id)}
            isSaved={savedIds.has(keyOf(pick))}
            toggleSaved={() => toggleSaved(pick)}
          />
        ))}
      </ul>
      <div className="bottom-bar">
        {rounds.length > 1 && (
          <button
            type="button"
            className="shuffle"
            onClick={() => setRound((current) => current + 1)}
          >
            Shuffle
          </button>
        )}
        {toShare && <ShareRoundButton round={toShare} />}
      </div>
    </>
  )
}

export default Picks
