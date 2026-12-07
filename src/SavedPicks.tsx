import { useEffect, useMemo, useState } from 'react'
import { announce } from './announce.ts'
import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import { SavedRow } from './PickCard.tsx'
import { keyOf } from './pick-key.ts'
import type { Place, Suburb } from './place.ts'
import { describeSaved, isSafariTab, savedPicks, timedBy } from './saved.ts'
import { savedToShare, sendLink } from './shared-round.ts'
import { sunTimes } from './sun.ts'
import { conditionsFor } from './switches.ts'
import type { Forecast } from './weather.ts'
import type { Choices } from './widen.ts'

// The plain address the app's at, like https://mangomaza.github.io/out-and-about/
const SITE = new URL(import.meta.env.BASE_URL, window.location.origin).href

interface SavedPicksProps {
  places: Place[]
  events: Event[]
  // The link carries the closest suburb's point rather than the phone's (ADR-022)
  suburbs: Suburb[]
  here: LatLon
  choices: Choices
  now: Date
  forecast?: Forecast
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
}

// The Saved tab, every saved pick in one compact list. The rows say whether each one's open for
// Now, Tonight or This weekend, and when an event's on. App only draws this while the tab's open and
// gives it a key, so it starts fresh each time, and until then a removed row stays put with Undo, so
// a slip of the thumb can be undone (ADR-021).
function SavedPicks({
  places,
  events,
  suburbs,
  here,
  choices,
  now,
  forecast,
  savedIds,
  toggleSaved,
}: SavedPicksProps) {
  const [shownIds] = useState(savedIds)
  const shown = useMemo(
    () => savedPicks(shownIds, places, events, here, choices.when, now),
    [shownIds, places, events, here, choices.when, now],
  )
  // A saved beach gets the sunset time too, the same as on the deck (ADR-017)
  const sun = useMemo(() => sunTimes(now, here), [now, here])
  const sunset =
    conditionsFor(choices.when, now, sun, forecast) === 'sunset'
      ? sun.sunset
      : undefined
  const { note, spoken } = describeSaved(shownIds.size, shown.length)
  useEffect(() => announce(spoken), [spoken])
  // Whatever's still saved, so a row that's just been removed doesn't go to a friend
  const stillSaved = shown.filter((pick) => savedIds.has(keyOf(pick)))
  const link = savedToShare(SITE, suburbs, here, stillSaved, choices)
  const share = () => {
    if (!link) return
    sendLink(
      link,
      typeof navigator.share === 'function'
        ? (data) => navigator.share(data)
        : undefined,
      (text) => navigator.clipboard.writeText(text),
    ).then((said) => said && announce(said))
  }
  const noted = note && (
    <div className="nothing">
      <p>{note}</p>
    </div>
  )

  if (shown.length === 0) return noted

  return (
    <div className="saved">
      <div className="saved-top">
        <h2 className="saved-heading">Saved</h2>
        {link && (
          <button type="button" className="saved-share" onClick={share}>
            Share list
          </button>
        )}
      </div>
      {/* Safari drops the list role once list-style is none */}
      <ul className="saved-list" role="list">
        {shown.map((pick) => {
          const km = distanceKm(here, pick)
          return (
            <SavedRow
              key={pick.id}
              pick={pick}
              km={km}
              mode={timedBy(km, choices.mode)}
              when={choices.when}
              now={now}
              sunset={sunset}
              removed={!savedIds.has(keyOf(pick))}
              toggleSaved={() => toggleSaved(pick)}
            />
          )
        })}
      </ul>
      {noted}
      {isSafariTab(navigator as Navigator & { standalone?: boolean }) && (
        <p className="saved-keep">
          Safari can clear this list after a week without a visit. Add Out and
          About to your Home Screen from Safari's Share menu and it keeps a list
          of its own that doesn't get cleared.
        </p>
      )}
    </div>
  )
}

export default SavedPicks
