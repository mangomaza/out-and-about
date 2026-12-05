import { useEffect, useMemo, useState } from 'react'
import { distanceKm, type LatLon } from './distance.ts'
import { isStale } from './location.ts'
import {
  appleMapsUrl,
  describePick,
  googleMapsUrl,
  kindLabel,
} from './pick-details.ts'
import type { Place } from './place.ts'
import { roundsOf, type Mode } from './ranking.ts'
import Scene from './Scene.tsx'
import { describeOpening, placesFor, type Switches } from './switches.ts'

const NOTHING_IN_RANGE: Record<Mode, string> = {
  walk: 'Nothing within 2 km. Try Drive.',
  drive: 'Nothing within 15 km. Out and About only covers Perth for now.',
}

// The Now/This weekend and Free only switches come with the new screen. Until then it's what's open
// now, free or not.
const SWITCHES: Switches = { when: 'now', freeOnly: false }

interface PicksProps {
  places: Place[]
  here: LatLon
  mode: Mode
}

// App gives this a key per mode and location, so a new one starts back at round 0
function Picks({ places, here, mode }: PicksProps) {
  // Fixed while it's on screen, so a café shutting doesn't reshuffle the round under my thumb. iOS
  // keeps the app in memory though, so coming back to it later catches up with the time.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const onReturn = () => {
      if (
        document.visibilityState === 'visible' &&
        isStale(now.getTime(), Date.now())
      ) {
        setNow(new Date())
      }
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [now])
  const rounds = useMemo(
    () => roundsOf(placesFor(places, SWITCHES, now), here, mode),
    [places, here, mode, now],
  )
  const [round, setRound] = useState(0)

  if (rounds.length === 0) {
    return <p className="status">{NOTHING_IN_RANGE[mode]}</p>
  }

  return (
    <>
      {/* Safari drops the list role once list-style is none */}
      <ul className="picks" role="list">
        {rounds[round % rounds.length].map((place) => {
          const label = kindLabel(place.kind)
          const detail = describePick(
            distanceKm(here, place),
            mode,
            describeOpening(place, SWITCHES.when, now),
          )
          return (
            <li key={place.id} className="pick" data-kind={place.kind}>
              <a
                className="pick-main"
                href={googleMapsUrl(place)}
                target="_blank"
                rel="noreferrer"
                aria-label={`${place.name}, ${label}, ${detail}, in Google Maps`}
              >
                <Scene kind={place.kind} />
                <span className="pick-kind">{label}</span>
                <span className="pick-name">{place.name}</span>
                <span className="pick-detail">{detail}</span>
              </a>
              <a
                className="pick-apple"
                href={appleMapsUrl(place)}
                target="_blank"
                rel="noreferrer"
                aria-label={`${place.name} in Apple Maps`}
              >
                Apple Maps
              </a>
            </li>
          )
        })}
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
