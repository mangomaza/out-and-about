import { useMemo, useState } from 'react'
import type { Event } from './event.ts'
import Picks from './Picks.tsx'
import type { Mode } from './ranking.ts'
import { loadFreeOnly, loadMode, saveFreeOnly, saveMode } from './remembered.ts'
import type { When } from './switches.ts'
import { useEvents } from './use-events.ts'
import { useLocation, type LocationState } from './use-location.ts'
import { useNow } from './use-now.ts'
import { usePlaces, type PlacesState } from './use-places.ts'
import { describeWhereAndWhen } from './where-and-when.ts'
import type { Choices } from './widen.ts'

const MODES: { value: Mode; label: string }[] = [
  { value: 'walk', label: 'Walk' },
  { value: 'drive', label: 'Drive' },
]

const WHENS: { value: When; label: string }[] = [
  { value: 'now', label: 'Now' },
  { value: 'weekend', label: 'This weekend' },
]

// Eventfinda's terms want its name on the screen whenever its events are (the source an event
// came from is on each one in events.json)
const EVENTFINDA = 'eventfinda'

interface PillProps<T extends string> {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

function Pill<T extends string>({
  label,
  options,
  value,
  onChange,
}: PillProps<T>) {
  return (
    <div className="pill" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function Problem({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div className="problem">
      <p>{text}</p>
      <button type="button" className="retry" onClick={retry}>
        Try again
      </button>
    </div>
  )
}

interface BodyProps {
  location: LocationState
  places: PlacesState
  events: Event[] | undefined
  choices: Choices
  now: Date
  choose: (choices: Choices) => void
}

function Body({ location, places, events, choices, now, choose }: BodyProps) {
  if (location.status === 'denied') {
    return (
      <Problem
        text="Out and About needs your location to find places near you. Turn it on in Settings, then Privacy & Security, then Location Services, then Safari Websites."
        retry={location.retry}
      />
    )
  }
  if (location.status === 'failed') {
    return (
      <Problem text="Couldn't find where you are." retry={location.retry} />
    )
  }
  if (places.status === 'failed') {
    return <Problem text="Couldn't load the places." retry={places.retry} />
  }
  if (
    location.status === 'locating' ||
    places.status === 'loading' ||
    !events
  ) {
    return <p className="status loading">Finding where you are...</p>
  }

  const { here } = location
  const { mode, when, freeOnly } = choices
  return (
    <Picks
      key={`${mode}:${when}:${freeOnly}:${here.lat},${here.lon}`}
      places={places.places}
      events={events}
      here={here}
      choices={choices}
      now={now}
      choose={choose}
    />
  )
}

function Credits({ events }: { events: Event[] | undefined }) {
  const hasEventfinda = events?.some(({ source }) => source === EVENTFINDA)
  return (
    <footer>
      <p>
        Map data ©{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          OpenStreetMap contributors
        </a>
        . Events from the{' '}
        <a
          href="https://catalogue.data.wa.gov.au/dataset/perth-xb-events-in-the-city-app"
          target="_blank"
          rel="noreferrer"
        >
          City of Perth
        </a>
        , CC BY 4.0. Photos from{' '}
        <a
          href="https://commons.wikimedia.org"
          target="_blank"
          rel="noreferrer"
        >
          Wikimedia Commons
        </a>
        .
      </p>
      {hasEventfinda && (
        <p>
          Powered by{' '}
          <a
            href="https://www.eventfinda.com.au"
            target="_blank"
            rel="noreferrer"
          >
            Eventfinda
          </a>
        </p>
      )}
    </footer>
  )
}

function App() {
  // Walk or Drive and Free only stick between opens, and it's always Now to start, since the app's
  // mostly about tonight
  const [choices, setChoices] = useState<Choices>(() => ({
    mode: loadMode(() => localStorage),
    when: 'now',
    freeOnly: loadFreeOnly(() => localStorage),
  }))
  const location = useLocation()
  const places = usePlaces()
  const events = useEvents()
  const now = useNow()

  const choose = (next: Choices) => {
    setChoices(next)
    saveMode(() => localStorage, next.mode)
    saveFreeOnly(() => localStorage, next.freeOnly)
  }

  const here = location.status === 'found' ? location.here : undefined
  const placeList = places.status === 'ready' ? places.places : undefined
  const whereAndWhen = useMemo(
    () =>
      here &&
      placeList &&
      describeWhereAndWhen(placeList, here, choices.when, now),
    [here, placeList, choices.when, now],
  )

  return (
    <main>
      <header>
        <h1>Out and About</h1>
        {whereAndWhen && <p className="where-when">{whereAndWhen}</p>}
        <div className="switches">
          <Pill
            label="How far to go"
            options={MODES}
            value={choices.mode}
            onChange={(mode) => choose({ ...choices, mode })}
          />
          {/* Together, so they wrap as a pair under Walk/Drive on a phone */}
          <div className="switches">
            <Pill
              label="When"
              options={WHENS}
              value={choices.when}
              onChange={(when) => choose({ ...choices, when })}
            />
            <button
              type="button"
              className="chip"
              aria-pressed={choices.freeOnly}
              onClick={() =>
                choose({ ...choices, freeOnly: !choices.freeOnly })
              }
            >
              {choices.freeOnly && (
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 8.5l3.2 3L13 4.5" />
                </svg>
              )}
              Free only
            </button>
          </div>
        </div>
      </header>
      {/* So VoiceOver reads out the picks once they load and after each Shuffle */}
      <div aria-live="polite">
        <Body
          location={location}
          places={places}
          events={events}
          choices={choices}
          now={now}
          choose={choose}
        />
      </div>
      <Credits events={events} />
    </main>
  )
}

export default App
