import AboutSheet from './AboutSheet.tsx'
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Event } from './event.ts'
import Icon, { type IconName } from './icons/Icon.tsx'
import type { KeptMap } from './map/MapView.tsx'
import type { MapPick } from './map/map-picks.ts'
import MapTab from './MapTab.tsx'
import { MOODS } from './mood.ts'
import Picks from './Picks.tsx'
import SavedPicks from './SavedPicks.tsx'
import type { Place, Suburb } from './place.ts'
import type { LookChoice } from './look.ts'
import { reachFor } from './ranking.ts'
import {
  loadFreeOnly,
  loadLook,
  loadMode,
  saveFreeOnly,
  saveLook,
  saveMode,
} from './remembered.ts'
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
import {
  describeFarAway,
  kmFromPerth,
  measuredFrom,
  starterSpots,
} from './spot.ts'
import SpotPicker from './SpotPicker.tsx'
import { describeSwitches } from './switch-line.ts'
import SwitchSheet from './SwitchSheet.tsx'
import { useEvents } from './use-events.ts'
import { useLocation, type LocationState } from './use-location.ts'
import { LookContext, useLook } from './use-look.ts'
import { useNow } from './use-now.ts'
import { usePlaces, type PlacesState } from './use-places.ts'
import { useSaved } from './use-saved.ts'
import { useWide } from './use-wide.ts'
import { useWeather } from './use-weather.ts'
import {
  describeWeather,
  forecastNear,
  type Forecast,
  type WeatherFile,
} from './weather.ts'
import {
  describeWhereAndWeather,
  speakWhereAndWeather,
} from './where-and-weather.ts'
import type { Choices } from './widen.ts'

// Eventfinda's terms want this link on any page showing their events (ADR-014), so it's there
// whenever events.json has one, and the sites the deploy reads get the same thanks when they're
// in (ADR-018, ADR-025, ADR-035, ADR-040, ADR-042, ADR-043, ADR-044, ADR-047, ADR-048, ADR-049, ADR-050)
const EVENTFINDA = 'eventfinda'
const THANKED = [
  {
    source: 'visit-perth',
    name: 'Visit Perth',
    href: 'https://www.visitperth.com/',
  },
  {
    source: 'visit-rockingham',
    name: 'Visit Rockingham',
    href: 'https://www.visitrockingham.com.au/events',
  },
  {
    source: 'fremantle',
    the: true,
    name: 'City of Fremantle',
    href: 'https://www.fremantle.wa.gov.au/arts-and-culture/whats-on/',
  },
  {
    source: 'fringe-world',
    name: 'FRINGE WORLD',
    href: 'https://fringeworld.com.au/',
  },
  {
    source: 'perth-festival',
    name: 'Perth Festival',
    href: 'https://www.perthfestival.com.au/program',
  },
  {
    source: 'stirling',
    the: true,
    name: 'City of Stirling',
    href: 'https://www.stirling.wa.gov.au/attractions-and-recreation/arts-and-events/events-calendar',
  },
  {
    source: 'wanneroo',
    the: true,
    name: 'City of Wanneroo',
    href: 'https://www.wanneroo.wa.gov.au/things-to-do/event-calendar',
  },
  {
    source: 'joondalup',
    the: true,
    name: 'City of Joondalup',
    href: 'https://www.joondalup.wa.gov.au/whats-on/events-calendar',
  },
  {
    source: 'canning',
    the: true,
    name: 'City of Canning',
    href: 'https://www.canning.wa.gov.au/events/',
  },
  {
    source: 'subiaco',
    the: true,
    name: 'City of Subiaco',
    href: 'https://www.subiaco.wa.gov.au/see-do/good-to-know/events/',
  },
  {
    source: 'armadale',
    the: true,
    name: 'City of Armadale',
    href: 'https://my.armadale.wa.gov.au/events/',
  },
  {
    source: 'kwinana',
    the: true,
    name: 'City of Kwinana',
    href: 'https://www.kwinana.wa.gov.au/city-life/things-to-do/what-s-on',
  },
  {
    source: 'rockingham',
    the: true,
    name: 'City of Rockingham',
    href: 'https://rockingham.wa.gov.au/events,-culture-and-tourism/events/what-s-on-calendar',
  },
  {
    source: 'belmont',
    the: true,
    name: 'City of Belmont',
    href: 'https://www.belmont.wa.gov.au/discover/what-s-happening/events-in-the-city/events-calendar',
  },
  {
    source: 'bayswater',
    the: true,
    name: 'City of Bayswater',
    href: 'https://www.bayswater.wa.gov.au/arts-and-leisure/what-s-on-calendar',
  },
  {
    source: 'gosnells',
    the: true,
    name: 'City of Gosnells',
    href: 'https://www.gosnells.wa.gov.au/Leisure-and-Community/Whats-On/Event-calendar',
  },
  {
    source: 'south-perth',
    the: true,
    name: 'City of South Perth',
    href: 'https://southperth.wa.gov.au/discover/whats-on/Events',
  },
  {
    source: 'vincent',
    the: true,
    name: 'City of Vincent',
    href: 'https://www.vincent.wa.gov.au/events/',
  },
  {
    source: 'victoria-park',
    the: true,
    name: 'Town of Victoria Park',
    href: 'https://www.victoriapark.wa.gov.au/events/',
  },
  {
    source: 'community-cinemas',
    name: 'Telethon Community Cinemas',
    href: 'https://communitycinemas.com.au/',
  },
  {
    source: 'luna-outdoor',
    name: 'Luna Palace Cinemas',
    href: 'https://www.lunapalace.com.au/cinemas/outdoor',
  },
  {
    source: 'rooftop-movies',
    name: 'Rooftop Movies',
    href: 'https://rooftopmovies.com.au/whats-on',
  },
  {
    source: 'wa-museum',
    the: true,
    name: 'Western Australian Museum',
    href: 'https://visit.museum.wa.gov.au/boolabardip/whats-on',
  },
  {
    source: 'kings-park',
    the: true,
    name: 'Botanic Gardens and Parks Authority',
    href: 'https://www.bgpa.wa.gov.au/events',
  },
  {
    source: 'rac-arena',
    name: 'RAC Arena',
    href: 'https://www.racarena.com.au/whats-on/',
  },
  {
    source: 'astor-theatre',
    the: true,
    name: 'Astor Theatre',
    href: 'https://astortheatreperth.com/event/',
  },
  {
    source: 'lyrics-underground',
    name: "Lyric's Underground",
    href: 'https://www.lyriclane.com.au/lyrics-underground',
  },
  {
    source: 'metro-city',
    name: 'Metro City',
    href: 'https://metroconcertclub.com/events',
  },
  {
    source: 'rosemount',
    the: true,
    name: 'Rosemount Hotel',
    href: 'https://www.rosemounthotel.com.au/live-stuff/',
  },
  {
    source: 'mojos',
    name: 'Mojos Bar',
    href: 'https://www.mojosbar.com.au/shows',
  },
  {
    source: 'freo-social',
    name: 'Freo.Social',
    href: 'https://www.freo.social/',
  },
  {
    source: 'crown-theatre',
    name: 'Crown Theatre Perth',
    href: 'https://www.crownperth.com.au/entertainment/crown-theatre',
  },
  {
    source: 'hbf-park',
    name: 'HBF Park',
    href: 'https://www.hbfpark.com.au/events/upcoming-events',
  },
  {
    source: 'waso',
    the: true,
    name: 'West Australian Symphony Orchestra',
    href: 'https://www.waso.com.au/whats-on',
  },
  {
    source: 'art-gallery',
    the: true,
    name: 'Art Gallery of Western Australia',
    href: 'https://artgallery.wa.gov.au/whats-on/',
  },
  {
    source: 'state-library',
    the: true,
    name: 'State Library of Western Australia',
    href: 'https://slwa.wa.gov.au/whats-on/events',
  },
  {
    source: 'arts-culture-trust',
    the: true,
    name: 'Arts and Culture Trust',
    href: 'https://www.artsculturetrust.wa.gov.au/all-events',
  },
  {
    source: 'dux-nuts',
    name: 'Dux Nuts',
    href: 'https://duxnuts.com.au/venues/',
  },
  {
    source: 'quizmeisters',
    name: 'Quiz Meisters',
    href: 'https://www.quizmeisters.com/find-a-show/wa',
  },
  {
    source: 'bamboozled',
    name: 'Bamboozled Quizmasters',
    href: 'https://www.bamboozledquizmasters.com.au/find-a-quiz',
  },
]

type Tab = 'picks' | 'map' | 'saved'

const TABS: { value: Tab; label: string; icon: IconName; chosen: IconName }[] =
  [
    { value: 'picks', label: 'Picks', icon: 'deck', chosen: 'deck-fill' },
    { value: 'map', label: 'Map', icon: 'map', chosen: 'map-fill' },
    { value: 'saved', label: 'Saved', icon: 'saved', chosen: 'saved-fill' },
  ]

interface TabBarProps {
  tab: Tab
  choose: (tab: Tab) => void
  wide?: boolean
}

function TabBar({ tab, choose, wide }: TabBarProps) {
  const options = wide ? TABS.filter(({ value }) => value !== 'map') : TABS
  const tabs = useRef<HTMLDivElement>(null)
  const move = (by: number) => {
    const at = options.findIndex(({ value }) => value === tab)
    const next = options[(at + by + options.length) % options.length]
    choose(next.value)
    tabs.current?.querySelector<HTMLElement>(`#tab-${next.value}`)?.focus()
  }
  return (
    <nav className={wide ? 'wide-tabs' : 'tabs'}>
      <div
        className={wide ? 'pill' : undefined}
        ref={tabs}
        role="tablist"
        aria-label="Views"
        onKeyDown={(event) => {
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
          event.preventDefault()
          move(event.key === 'ArrowRight' ? 1 : -1)
        }}
      >
        {options.map(({ value, label, icon, chosen }) => (
          <button
            key={value}
            id={`tab-${value}`}
            type="button"
            role="tab"
            aria-selected={tab === value}
            aria-controls={`panel-${value}`}
            tabIndex={tab === value ? 0 : -1}
            onClick={() => choose(value)}
          >
            {!wide && <Icon name={tab === value ? chosen : icon} />}
            {label}
          </button>
        ))}
      </div>
    </nav>
  )
}

// The O is the swim ring from the app icon (public/favicon.svg), drawn small. VoiceOver reads the
// name from the hidden text, since the ring isn't a letter to it.
function Wordmark() {
  return (
    <>
      <span className="visually-hidden">Out and About</span>
      <span className="wordmark" aria-hidden="true">
        <svg className="wordmark-ring" viewBox="37 37 106 106">
          <circle className="wordmark-float" cx="90" cy="90" r="40" />
          <circle
            className="wordmark-stripes"
            cx="90"
            cy="90"
            r="40"
            transform="rotate(-25 90 90)"
          />
        </svg>
        ut and About
      </span>
    </>
  )
}

interface MoodChipsProps {
  choices: Choices
  change: (next: Partial<Choices>) => void
}

// One row of kinds that scrolls sideways.
function MoodChips({ choices, change }: MoodChipsProps) {
  return (
    <div className="moods" role="group" aria-label="What you're after">
      {MOODS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          className="chip"
          aria-pressed={choices.mood === value}
          onClick={() => {
            // Tapping the one that's already on isn't a change, so it doesn't leave a shared link
            if (choices.mood !== value) change({ mood: value })
          }}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// Opens the picker, and focus goes back to the button that opened it when there's no line to go to
type StartPicking = (opener: HTMLElement) => void

// A few suburbs to tap straight into, and the picker for any other
interface Starters {
  spots: Suburb[]
  pick: (suburb: Suburb) => void
  open: StartPicking
}

interface ProblemProps {
  text: string
  retry?: () => void
  starters?: Starters
}

function Problem({ text, retry, starters }: ProblemProps) {
  useEffect(() => announce(text), [text])
  const pickSuburb = starters?.open
  return (
    <div className="problem">
      <p>{text}</p>
      <div className="problem-buttons">
        {retry && (
          <button type="button" className="retry" onClick={retry}>
            Try again
          </button>
        )}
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
      {starters && starters.spots.length > 0 && (
        <StarterSpots spots={starters.spots} pick={starters.pick} />
      )}
    </div>
  )
}

function StarterSpots({
  spots,
  pick,
}: {
  spots: Suburb[]
  pick: (suburb: Suburb) => void
}) {
  const label = useId()
  return (
    <div className="starters" role="group" aria-labelledby={label}>
      <p id={label}>Or have a look around</p>
      <div className="starter-chips">
        {spots.map((spot) => (
          <button
            key={spot.name}
            type="button"
            className="chip"
            onClick={() => pick(spot)}
          >
            {spot.name}
          </button>
        ))}
      </div>
    </div>
  )
}

// The 15 second timeout only starts once there's permission, and a laptop's browser leaves its
// prompt up by the address bar for as long as it's ignored, so the wait could go on for good.
// After a few seconds the suburbs come up as a way in that doesn't need it (ADR-038).
const SLOW_FIX_MS = 5000

function Finding({
  waitingOnFix,
  starters,
}: {
  waitingOnFix: boolean
  starters?: Starters
}) {
  const [isSlow, setIsSlow] = useState(false)
  useEffect(() => {
    if (!waitingOnFix) return
    const timer = setTimeout(() => setIsSlow(true), SLOW_FIX_MS)
    return () => clearTimeout(timer)
  }, [waitingOnFix])
  if (isSlow && waitingOnFix && starters) {
    return (
      <Problem
        text="Still finding where you are. If the browser's asking to use your location, the question might be up by the address bar."
        starters={starters}
      />
    )
  }
  return <p className="status loading">Finding where you are...</p>
}

interface BodyProps {
  tab: Tab
  location: LocationState
  places: PlacesState
  events: Event[] | undefined
  // Undefined while it loads, and null when there's none (ADR-019)
  weather: WeatherFile | null | undefined
  forecast: Forecast | undefined
  choices: Choices
  now: Date
  choose: (choices: Choices) => void
  starters?: Starters
  farAway?: string
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
  onTop: (pick: MapPick | undefined) => void
  // A friend's round, once the places and events are in to look its ids up in (ADR-022)
  shared?: { picks: (Place | Event)[]; finished: number; missing: number }
}

// The same as Body's checks before it draws the panels. The tab bar waits for them too, so its tabs
// never point at a panel that isn't there.
function canDeal(
  location: LocationState,
  places: PlacesState,
  events: Event[] | undefined,
  weather: WeatherFile | null | undefined,
): boolean {
  return (
    location.status === 'found' &&
    kmFromPerth(location.here) === undefined &&
    places.status === 'ready' &&
    events !== undefined &&
    weather !== undefined
  )
}

function Body({
  tab,
  location,
  places,
  events,
  weather,
  forecast,
  choices,
  now,
  choose,
  starters,
  farAway,
  savedIds,
  toggleSaved,
  onTop,
  shared,
}: BodyProps) {
  // A location that's off or can't be found isn't a dead end, since a suburb can stand in for it
  if (location.status === 'denied') {
    return (
      <Problem
        text="Out and About needs your location to find places near you. Turn it on in Settings, then Privacy & Security, then Location Services, then Safari Websites."
        retry={location.retry}
        starters={starters}
      />
    )
  }
  if (location.status === 'failed') {
    return (
      <Problem
        text="Couldn't find where you are."
        retry={location.retry}
        starters={starters}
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
    return (
      <Finding
        waitingOnFix={location.status === 'locating'}
        starters={starters}
      />
    )
  }

  const { here } = location
  // Somewhere the app has nothing for, so a deck that could only ever be empty
  const distance = kmFromPerth(here)
  if (distance !== undefined) {
    return <Problem text={describeFarAway(distance)} starters={starters} />
  }
  const { mode, when, freeOnly, mood, withKids } = choices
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
  // The deck stays drawn under the Saved tab, so where you were in it is still there coming back.
  // The saved list only draws while it's open, and starts over when the app catches up with the
  // time, so an ended event goes.
  return (
    <>
      <div
        id="panel-picks"
        className="panel"
        role="tabpanel"
        aria-labelledby="tab-picks"
        hidden={tab !== 'picks'}
      >
        <Picks
          key={`${reachFor(choices)}:${when}:${freeOnly}:${mood}:${withKids}:${here.lat},${here.lon}`}
          places={places.places}
          events={events}
          here={here}
          choices={choices}
          now={now}
          weather={weather}
          forecast={forecast}
          farAway={farAway}
          choose={choose}
          savedIds={savedIds}
          toggleSaved={toggleSaved}
          onTop={onTop}
        />
      </div>
      <div
        id="panel-saved"
        className="panel"
        role="tabpanel"
        aria-labelledby="tab-saved"
        hidden={tab !== 'saved'}
      >
        {tab === 'saved' && (
          <SavedPicks
            key={`${mode}:${when}:${here.lat},${here.lon}:${now.getTime()}`}
            places={places.places}
            events={events}
            suburbs={places.suburbs}
            here={here}
            choices={choices}
            now={now}
            forecast={forecast}
            savedIds={savedIds}
            toggleSaved={toggleSaved}
          />
        )}
      </div>
    </>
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
  const thanked = THANKED.filter(({ source }) =>
    events?.some((event) => event.source === source),
  )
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
        {thanked.map(({ source, the, name, href }, index) => (
          <Fragment key={source}>
            {index === thanked.length - 1 ? ' and ' : ', '}
            {the && 'the '}
            <a href={href} target="_blank" rel="noreferrer">
              {name}
            </a>
          </Fragment>
        ))}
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
  // Walk or Drive and Free only stick between opens, and it's always Now and All without With kids
  // to start, since the app's mostly about right now and what you're after changes each time
  const [choices, setChoices] = useState<Choices>(() => ({
    mode: loadMode(() => localStorage),
    when: 'now',
    freeOnly: loadFreeOnly(() => localStorage),
    mood: 'all',
    withKids: false,
  }))
  const wide = useWide()
  const [selectedTab, setTab] = useState<Tab>('picks')
  const tab = wide && selectedTab === 'map' ? 'picks' : selectedTab
  if (tab !== selectedTab) setTab(tab)
  const [topPick, setTopPick] = useState<MapPick>()
  const [keptMap, keepMap] = useState<KeptMap>({})
  const [isSwitching, setIsSwitching] = useState(false)
  const [isAboutOpen, setIsAboutOpen] = useState(false)
  // A friend's round or ?at= on its own, read once as the app opens. A shared round's mode and when
  // only last while it's showing, and never go into choices, so they're never remembered (ADR-022).
  const [link] = useState(() => readLink(window.location.search))
  const [shared, setShared] = useState(link.shared)
  const location = useLocation(link.demo, !shared)
  const now = useNow()
  const [lookChoice, setLookChoice] = useState(() =>
    loadLook(() => localStorage),
  )
  const look = useLook(now, lookChoice)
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
  const switches = useRef<HTMLButtonElement>(null)
  const about = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLElement>(null)
  // Until a weekly pull has saved the suburbs there's nothing to pick, so the line stays plain text
  const suburbs = places.status === 'ready' ? places.suburbs : []
  const starters = starterSpots(suburbs)
  const distance =
    location.status === 'found' && !shared && !picked
      ? kmFromPerth(location.here)
      : undefined
  const standIn = distance === undefined ? undefined : starters[0]
  const start = measuredFrom(shared?.at ?? picked ?? standIn, location)
  const farAway =
    standIn && distance !== undefined
      ? describeFarAway(distance, standIn.name)
      : undefined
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
  // A starter suburb on the problem card takes the card away with it, so focus goes to the line
  // that names the suburb
  const pickedStarter = useRef(false)
  const pickStarter = (suburb: Suburb) => {
    pickedStarter.current = true
    pick(suburb)
  }
  useEffect(() => {
    if (pickedStarter.current && picked) {
      pickedStarter.current = false
      line.current?.focus()
    }
  }, [picked])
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
    if (!next.extendedDrive) saveMode(() => localStorage, next.mode)
    saveFreeOnly(() => localStorage, next.freeOnly)
  }
  const changeLook = (choice: LookChoice) => {
    setLookChoice(choice)
    saveLook(() => localStorage, choice)
  }
  // On a shared round a filter change leaves it, then changes your own choices
  const change = (next: Partial<Choices>) => {
    leaveShared()
    choose(afterSwitch(choices, next))
  }

  const ready = canDeal(start, places, events, weather)
  const here = start.status === 'found' ? start.here : undefined
  const placeList = places.status === 'ready' ? places.places : undefined
  // A shared round's point is a suburb's, so the line goes by that suburb's name like a picked one
  const pickedName = shared
    ? closestSuburb(suburbs, shared.at)?.name
    : (picked ?? standIn)?.name
  // The nearest of the five forecast points to wherever the picks are measured from (ADR-019)
  const forecast = useMemo(
    () => (weather && here ? forecastNear(weather, here) : undefined),
    [weather, here],
  )
  const when = shown.when
  const whereAndWeather = useMemo(() => {
    // Waits for the weather too, so the line doesn't grow a moment after it shows
    if (!here || !placeList || weather === undefined) return undefined
    const note = forecast && describeWeather(forecast, when, now)
    return {
      text: describeWhereAndWeather(placeList, here, pickedName, note),
      // Only with the weather on it, so without any the button reads the way it always has. It's
      // hidden text rather than an aria-label, since a name that doesn't hold the words on screen,
      // like "22 degrees" for "22°", trips up voice control.
      spoken: note && speakWhereAndWeather(placeList, here, pickedName, note),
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

  const whereAndWeatherText = whereAndWeather?.spoken ? (
    <>
      <span aria-hidden="true">{whereAndWeather.text}</span>
      <span className="visually-hidden">{whereAndWeather.spoken}</span>
    </>
  ) : (
    whereAndWeather?.text
  )
  const savedView = !shared && tab === 'saved'
  const switchLine = describeSwitches(shown, now, savedView)
  const showTabs = !shared && ready
  const showMap = ready && (wide || tab === 'map')

  return (
    <LookContext value={look}>
      <main>
        <div className="screen">
          <header>
            <div className="title-row">
              <h1 ref={title} tabIndex={-1}>
                <Wordmark />
              </h1>
              {/* On a wide screen Picks and Saved share the title row, so the deck keeps the room */}
              {wide && showTabs && <TabBar tab={tab} choose={setTab} wide />}
              <button
                ref={about}
                type="button"
                className="about-button"
                aria-label="About"
                aria-haspopup="dialog"
                onClick={() => setIsAboutOpen(true)}
              >
                <Icon name="info" />
              </button>
            </div>
            {whereAndWeather &&
              (canPick ? (
                <button
                  ref={line}
                  type="button"
                  className="where-weather"
                  aria-haspopup="dialog"
                  onClick={(event) => startPicking(event.currentTarget)}
                >
                  <span>{whereAndWeatherText}</span>
                  <span className="where-weather-change">
                    Change
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M4.5 6.5 8 10l3.5-3.5" />
                    </svg>
                  </span>
                </button>
              ) : (
                <p className="where-weather">{whereAndWeatherText}</p>
              ))}
            {whereAndWeather && sharedPicks && (
              <SharedBanner
                showing={sharedPicks.picks.length}
                finished={sharedPicks.finished}
                missing={sharedPicks.missing}
                leave={showMine}
              />
            )}
            <button
              ref={switches}
              type="button"
              className="switch-line"
              aria-haspopup="dialog"
              onClick={() => setIsSwitching(true)}
            >
              {switchLine.map((part, index) => (
                <Fragment key={part}>
                  {index > 0 && <span aria-hidden="true">&nbsp;· </span>}
                  {index > 0 && <span className="visually-hidden">, </span>}
                  {index === switchLine.length - 1 ? (
                    <span className="switch-line-end">
                      {part}
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M4.5 6.5 8 10l3.5-3.5" />
                      </svg>
                    </span>
                  ) : (
                    part
                  )}
                </Fragment>
              ))}
            </button>
            {/* The map filters with them too, so they stay on the Map tab */}
            {!savedView && <MoodChips choices={shown} change={change} />}
          </header>
          <div className="panels" hidden={!wide && showMap}>
            <Body
              tab={tab}
              location={start}
              places={places}
              events={events}
              weather={weather}
              forecast={forecast}
              choices={shown}
              now={now}
              choose={choose}
              starters={
                canPick
                  ? {
                      spots: starters,
                      pick: pickStarter,
                      open: startPicking,
                    }
                  : undefined
              }
              farAway={farAway}
              savedIds={savedIds}
              toggleSaved={toggleSaved}
              onTop={setTopPick}
              shared={sharedPicks}
            />
          </div>
          {(wide || showTabs) && (
            <div
              id={wide ? undefined : 'panel-map'}
              className={wide ? 'wide-map' : 'panel'}
              role={wide ? 'region' : 'tabpanel'}
              aria-label={wide ? 'Map' : undefined}
              aria-labelledby={wide ? undefined : 'tab-map'}
              hidden={!wide && tab !== 'map'}
            >
              {showMap && here && placeList && events && (
                <MapTab
                  places={placeList}
                  events={events}
                  here={here}
                  choices={shown}
                  now={now}
                  forecast={forecast}
                  savedIds={savedIds}
                  toggleSaved={toggleSaved}
                  keptMap={keptMap}
                  keepMap={keepMap}
                  list={shared ? 'shared' : savedView ? 'saved' : 'picks'}
                  shared={sharedPicks?.picks}
                  wide={wide}
                  top={wide && !shared && !savedView ? topPick : undefined}
                />
              )}
            </div>
          )}
        </div>
        <Credits
          events={events}
          hasWeather={Boolean(weather)}
          hasSea={Boolean(weather?.coast)}
        />
        {!wide && showTabs && <TabBar tab={tab} choose={setTab} />}
        <SwitchSheet
          open={isSwitching}
          choices={shown}
          now={now}
          saved={savedView}
          opener={switches}
          change={change}
          close={() => setIsSwitching(false)}
        />
        <AboutSheet
          open={isAboutOpen}
          opener={about}
          lookChoice={lookChoice}
          changeLook={changeLook}
          close={() => setIsAboutOpen(false)}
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
