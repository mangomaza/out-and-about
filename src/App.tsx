import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Event } from './event.ts'
import { weekendName } from './event-filters.ts'
import Picks from './Picks.tsx'
import SavedPicks from './SavedPicks.tsx'
import type { Place, Suburb } from './place.ts'
import type { Mode } from './ranking.ts'
import { loadFreeOnly, loadMode, saveFreeOnly, saveMode } from './remembered.ts'
import { announce } from './announce.ts'
import {
  afterSwitch,
  closestSuburb,
  readLink,
  sharedChoices,
  stillOn,
  withoutSharedParams,
} from './shared-round.ts'
import SharedPicks, { SharedBanner } from './SharedPicks.tsx'
import { SHOW_OPTIONS, type Show } from './show.ts'
import { measuredFrom } from './spot.ts'
import SpotPicker from './SpotPicker.tsx'
import type { When } from './switches.ts'
import { useEvents } from './use-events.ts'
import { useLocation, type LocationState } from './use-location.ts'
import { LookContext, useLook } from './use-look.ts'
import { useNow } from './use-now.ts'
import { usePlaces, type PlacesState } from './use-places.ts'
import { useSaved } from './use-saved.ts'
import { useWeather } from './use-weather.ts'
import {
  describeWeather,
  forecastNear,
  type Forecast,
  type WeatherFile,
} from './weather.ts'
import { describeWhereAndWhen, speakWhereAndWhen } from './where-and-when.ts'
import type { Choices } from './widen.ts'

const MODES: PillOption<Mode>[] = [
  { value: 'walk', label: 'Walk' },
  { value: 'drive', label: 'Drive' },
]

// "This weekend" won't fit beside Tonight and Free only on a 375 px phone, so it says Weekend and
// VoiceOver still hears which one, which turns into Next weekend on a Sunday night (ADR-023)
const whensAt = (now: Date): PillOption<When>[] => [
  { value: 'now', label: 'Now' },
  { value: 'tonight', label: 'Tonight' },
  { value: 'weekend', label: 'Weekend', name: weekendName(now) },
]

// Eventfinda's terms want this link on any page showing their events (ADR-014), so it's there
// whenever events.json has one, and Visit Perth and the City of Fremantle get the same thanks
// when they're in (ADR-018, ADR-025)
const EVENTFINDA = 'eventfinda'
const VISIT_PERTH = 'visit-perth'
const FREMANTLE = 'fremantle'

interface PillOption<T extends string> {
  value: T
  label: string
  // What VoiceOver reads when it's more than the label on screen
  name?: string
}

interface PillProps<T extends string> {
  label: string
  options: PillOption<T>[]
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
          aria-label={option.name}
          aria-pressed={value === option.value}
          onClick={() => {
            // Tapping the side that's already on isn't a change, so it doesn't leave a shared round
            if (option.value !== value) onChange(option.value)
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

interface ShowSelectProps {
  value: Show
  onChange: (show: Show) => void
}

// A native select dressed as a chip, so an iPhone opens its own picker for it, and it fits on Walk
// and Drive's row instead of costing the screen a row of its own (ADR-021)
function ShowSelect({ value, onChange }: ShowSelectProps) {
  return (
    <span className="show" data-chosen={value !== 'all'}>
      <label htmlFor="show" className="visually-hidden">
        Show
      </label>
      <select
        id="show"
        value={value}
        onChange={(event) => onChange(event.target.value as Show)}
      >
        {SHOW_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M4.5 6.5 8 10l3.5-3.5" />
      </svg>
    </span>
  )
}

// Opens the picker, and focus goes back to the button that opened it when there's no line to go to
type StartPicking = (opener: HTMLElement) => void

interface ProblemProps {
  text: string
  retry: () => void
  pickSuburb?: StartPicking
}

function Problem({ text, retry, pickSuburb }: ProblemProps) {
  useEffect(() => announce(text), [text])
  return (
    <div className="problem">
      <p>{text}</p>
      <div className="problem-buttons">
        <button type="button" className="retry" onClick={retry}>
          Try again
        </button>
        {pickSuburb && (
          <button
            type="button"
            className="retry"
            aria-haspopup="dialog"
            onClick={(event) => pickSuburb(event.currentTarget)}
          >
            Pick a suburb
          </button>
        )}
      </div>
    </div>
  )
}

interface BodyProps {
  location: LocationState
  places: PlacesState
  events: Event[] | undefined
  // Undefined while it loads, and null when there's none (ADR-019)
  weather: WeatherFile | null | undefined
  forecast: Forecast | undefined
  choices: Choices
  now: Date
  choose: (choices: Choices) => void
  pickSuburb?: StartPicking
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
  // A friend's round, once the places and events are in to look its ids up in (ADR-022)
  shared?: { picks: (Place | Event)[]; finished: number; missing: number }
}

function Body({
  location,
  places,
  events,
  weather,
  forecast,
  choices,
  now,
  choose,
  pickSuburb,
  savedIds,
  toggleSaved,
  shared,
}: BodyProps) {
  // A location that's off or can't be found isn't a dead end, since a suburb can stand in for it
  if (location.status === 'denied') {
    return (
      <Problem
        text="Out and About needs your location to find places near you. Turn it on in Settings, then Privacy & Security, then Location Services, then Safari Websites."
        retry={location.retry}
        pickSuburb={pickSuburb}
      />
    )
  }
  if (location.status === 'failed') {
    return (
      <Problem
        text="Couldn't find where you are."
        retry={location.retry}
        pickSuburb={pickSuburb}
      />
    )
  }
  if (places.status === 'failed') {
    return <Problem text="Couldn't load the places." retry={places.retry} />
  }
  if (
    location.status === 'locating' ||
    places.status === 'loading' ||
    !events ||
    weather === undefined
  ) {
    return <p className="status loading">Finding where you are...</p>
  }

  const { here } = location
  const { mode, when, freeOnly, show } = choices
  if (shared) {
    return (
      <SharedPicks
        picks={shared.picks}
        finished={shared.finished}
        missing={shared.missing}
        places={places.places}
        here={here}
        choices={choices}
        now={now}
        weather={weather}
        forecast={forecast}
        savedIds={savedIds}
        toggleSaved={toggleSaved}
      />
    )
  }
  // The saved list starts over when the app catches up with the time, so an ended event goes
  if (show === 'saved') {
    return (
      <SavedPicks
        key={`${mode}:${when}:${here.lat},${here.lon}:${now.getTime()}`}
        places={places.places}
        events={events}
        here={here}
        choices={choices}
        now={now}
        weather={weather}
        forecast={forecast}
        savedIds={savedIds}
        toggleSaved={toggleSaved}
      />
    )
  }
  return (
    <Picks
      key={`${mode}:${when}:${freeOnly}:${show}:${here.lat},${here.lon}`}
      places={places.places}
      events={events}
      suburbs={places.suburbs}
      here={here}
      choices={choices}
      now={now}
      weather={weather}
      choose={choose}
      savedIds={savedIds}
      toggleSaved={toggleSaved}
    />
  )
}

interface CreditsProps {
  events: Event[] | undefined
  hasWeather: boolean
  hasSea: boolean
}

// Open-Meteo's CC BY 4.0 licence wants its credit wherever its forecast shows (ADR-019), and the
// sea temperature it passes on from Copernicus wants Copernicus named as well (ADR-028)
function Credits({ events, hasWeather, hasSea }: CreditsProps) {
  const hasEventfinda = events?.some(({ source }) => source === EVENTFINDA)
  const hasVisitPerth = events?.some(({ source }) => source === VISIT_PERTH)
  const hasFremantle = events?.some(({ source }) => source === FREMANTLE)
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
        . Photos from{' '}
        <a
          href="https://commons.wikimedia.org"
          target="_blank"
          rel="noreferrer"
        >
          Wikimedia Commons
        </a>
        .
        {hasWeather && (
          <>
            {' '}
            Weather from{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>{' '}
            (CC BY 4.0).
          </>
        )}
        {hasSea && (
          <>
            {' '}
            Sea temperatures generated using{' '}
            <a
              href="https://doi.org/10.48670/moi-00016"
              target="_blank"
              rel="noreferrer"
            >
              E.U. Copernicus Marine Service Information
            </a>
            .
          </>
        )}
      </p>
      <p>
        Events from the{' '}
        <a
          href="https://catalogue.data.wa.gov.au/dataset/perth-xb-events-in-the-city-app"
          target="_blank"
          rel="noreferrer"
        >
          City of Perth
        </a>{' '}
        (CC BY 4.0)
        {hasVisitPerth && (
          <>
            {hasFremantle ? ', ' : ' and '}
            <a
              href="https://www.visitperth.com/"
              target="_blank"
              rel="noreferrer"
            >
              Visit Perth
            </a>
          </>
        )}
        {hasFremantle && (
          <>
            {' '}
            and the{' '}
            <a
              href="https://www.fremantle.wa.gov.au/arts-and-culture/whats-on/"
              target="_blank"
              rel="noreferrer"
            >
              City of Fremantle
            </a>
          </>
        )}
        .
      </p>
      {hasEventfinda && (
        <p>
          Powered by{' '}
          <a
            href="https://www.eventfinda.com.au/"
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
  // Walk or Drive and Free only stick between opens, and it's always Now and All kinds to start,
  // since the app's mostly about right now and what you're after changes each time
  const [choices, setChoices] = useState<Choices>(() => ({
    mode: loadMode(() => localStorage),
    when: 'now',
    freeOnly: loadFreeOnly(() => localStorage),
    show: 'all',
  }))
  // A friend's round or ?at= on its own, read once as the app opens. A shared round's mode and when
  // only last while it's showing, and never go into choices, so they're never remembered (ADR-022).
  const [link] = useState(() => readLink(window.location.search))
  const [shared, setShared] = useState(link.shared)
  const location = useLocation(link.demo, !shared)
  const now = useNow()
  const look = useLook(now)
  const places = usePlaces(now)
  const events = useEvents(now)
  const weather = useWeather(now)
  const { saved, toggle: toggleSaved } = useSaved(now, events)
  const savedIds = useMemo(() => new Set(saved.map(({ id }) => id)), [saved])

  // Only kept in React, so every open starts from the phone's location again (ADR-016)
  const [picked, setPicked] = useState<Suburb>()
  const [isPicking, setIsPicking] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const line = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLElement>(null)
  const start = measuredFrom(shared?.at ?? picked, location)
  // Until a weekly pull has saved the suburbs there's nothing to pick, so the line stays plain text
  const suburbs = places.status === 'ready' ? places.suburbs : []
  const canPick = suburbs.length > 0
  const shown = shared ? sharedChoices(shared) : choices

  // Back to your own picks from the phone's location, with the address back to plain so a reload
  // doesn't open the round again
  const leaveShared = () => {
    if (!shared) return
    history.replaceState(
      history.state,
      '',
      withoutSharedParams(window.location.href),
    )
    setShared(undefined)
  }
  // The banner goes with it, so focus goes to the title rather than getting lost
  const showMine = () => {
    leaveShared()
    title.current?.focus()
  }

  // Straight away rather than after the tap, since iOS only brings the keyboard up for a field that
  // gets focus during one
  const startPicking: StartPicking = (from) => {
    opener.current = from
    flushSync(() => setIsPicking(true))
  }
  const pick = (suburb: Suburb) => {
    leaveShared()
    setPicked(suburb)
    setIsPicking(false)
  }
  const backToLocation = () => {
    leaveShared()
    setPicked(undefined)
    setIsPicking(false)
    if (location.status === 'denied' || location.status === 'failed') {
      location.retry()
    }
  }
  // Once it's shut and drawn, focus goes back to the line, which picking a suburb from the problem
  // card brings in, or to Pick a suburb when there's still no line. Use my location from the problem
  // card takes that button away while it looks again, so then it's the title.
  const wasPicking = useRef(false)
  useEffect(() => {
    if (wasPicking.current && !isPicking) {
      const backTo =
        line.current ??
        (opener.current?.isConnected ? opener.current : title.current)
      backTo?.focus()
    }
    wasPicking.current = isPicking
  }, [isPicking])

  const choose = (next: Choices) => {
    setChoices(next)
    saveMode(() => localStorage, next.mode)
    saveFreeOnly(() => localStorage, next.freeOnly)
  }
  // On a shared round any switch leaves it, then makes the change to your own choices
  const change = (next: Partial<Choices>) => {
    leaveShared()
    choose(afterSwitch(choices, next))
  }

  const here = start.status === 'found' ? start.here : undefined
  const placeList = places.status === 'ready' ? places.places : undefined
  // A shared round's point is a suburb's, so the line goes by that suburb's name like a picked one
  const pickedName = shared
    ? closestSuburb(suburbs, shared.at)?.name
    : picked?.name
  // The nearest of the five forecast points to wherever the picks are measured from (ADR-019)
  const forecast = useMemo(
    () => (weather && here ? forecastNear(weather, here) : undefined),
    [weather, here],
  )
  const when = shown.when
  const whereAndWhen = useMemo(() => {
    // Waits for the weather too, so the line doesn't grow a moment after it shows
    if (!here || !placeList || weather === undefined) return undefined
    const note = forecast && describeWeather(forecast, when, now)
    return {
      text: describeWhereAndWhen(placeList, here, when, now, pickedName, note),
      // Only with the weather on it, so without any the button reads the way it always has
      label:
        note &&
        `${speakWhereAndWhen(placeList, here, when, now, pickedName, note)}, Change`,
    }
  }, [here, placeList, weather, when, now, pickedName, forecast])
  // Waits for the places and events, so an id that's gone can't be taken for one still loading
  const sharedPicks = useMemo(
    () =>
      shared && placeList && events
        ? stillOn(shared.ids, placeList, events, shared.when, now)
        : undefined,
    [shared, placeList, events, now],
  )

  return (
    <LookContext value={look}>
      <main>
        <header>
          <h1 ref={title} tabIndex={-1}>
            Out and About
          </h1>
          {whereAndWhen &&
            (canPick ? (
              <button
                ref={line}
                type="button"
                className="where-when"
                aria-haspopup="dialog"
                aria-label={whereAndWhen.label}
                onClick={(event) => startPicking(event.currentTarget)}
              >
                {whereAndWhen.text}
                <span className="where-when-change">
                  Change
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M4.5 6.5 8 10l3.5-3.5" />
                  </svg>
                </span>
              </button>
            ) : (
              <p className="where-when">{whereAndWhen.text}</p>
            ))}
          {whereAndWhen && sharedPicks && (
            <SharedBanner
              showing={sharedPicks.picks.length}
              finished={sharedPicks.finished}
              missing={sharedPicks.missing}
              leave={showMine}
            />
          )}
          <div className="switches">
            <Pill
              label="How far to go"
              options={MODES}
              value={shown.mode}
              onChange={(mode) => change({ mode })}
            />
            <ShowSelect
              value={shown.show}
              onChange={(show) => change({ show })}
            />
            {/* Together, so they wrap as a pair under Walk/Drive and the select on a phone */}
            <div className="switches">
              <Pill
                label="When"
                options={whensAt(now)}
                value={shown.when}
                onChange={(when) => change({ when })}
              />
              <button
                type="button"
                className="chip"
                aria-pressed={shown.freeOnly}
                onClick={() => change({ freeOnly: !shown.freeOnly })}
              >
                Free only
              </button>
            </div>
          </div>
        </header>
        <div>
          <Body
            location={start}
            places={places}
            events={events}
            weather={weather}
            forecast={forecast}
            choices={shown}
            now={now}
            choose={choose}
            pickSuburb={canPick ? startPicking : undefined}
            savedIds={savedIds}
            toggleSaved={toggleSaved}
            shared={sharedPicks}
          />
        </div>
        <Credits
          events={events}
          hasWeather={Boolean(weather)}
          hasSea={Boolean(weather?.coast)}
        />
        {canPick && (
          <SpotPicker
            open={isPicking}
            suburbs={suburbs}
            pick={pick}
            backToLocation={backToLocation}
            close={() => setIsPicking(false)}
          />
        )}
      </main>
    </LookContext>
  )
}

export default App
