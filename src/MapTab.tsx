import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { announce } from './announce.ts'
import { roundsToDeal } from './deal.ts'
import { deckOf } from './deck.ts'
import type { LatLon } from './distance.ts'
import type { Event } from './event.ts'
import { canDrawMaps } from './map/can-draw.ts'
import type { KeptMap } from './map/MapView.tsx'
import type { Place } from './place.ts'
import { sunTimes } from './sun.ts'
import type { Forecast } from './weather.ts'
import type { Choices } from './widen.ts'

// MapLibre is several times the size of the rest of the app, so it's only fetched the first time
// the Map tab opens, and the service worker keeps it from then on (ADR-032). A fresh lazy() for Try
// again, since one that failed stays failed, and the last one is kept here, so once it's loaded the
// map draws straight away each time the tab opens.
const loadMapView = () => lazy(() => import('./map/MapView.tsx'))
let latestLoad = loadMapView()
const loadAgain = () => {
  latestLoad = loadMapView()
  return latestLoad
}

const NO_SIGNAL = 'The map needs signal. Your picks are still on the Picks tab.'
const CANT_DRAW =
  "This browser can't draw the map. Your picks are still on the Picks tab."

// Try again only when it might help, since a browser without WebGL 2 won't get it by trying
function MapProblem({ text, retry }: { text: string; retry?: () => void }) {
  useEffect(() => announce(text), [text])
  return (
    <div className="problem">
      <p>{text}</p>
      {retry && (
        <button type="button" className="retry" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  )
}

interface CatchProps {
  failed: () => void
  children: ReactNode
}

// A lazy chunk that can't download throws while it renders, and only a class can catch that
class CatchFailedDownload extends Component<CatchProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.failed()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

interface MapTabProps {
  places: Place[]
  events: Event[]
  here: LatLon
  choices: Choices
  now: Date
  forecast: Forecast | undefined
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
  keptMap: KeptMap
  keepMap: Dispatch<SetStateAction<KeptMap>>
}

// The deck's picks as pins: the same list it deals from, after the switches, the mood and With kids
function MapTab({
  places,
  events,
  here,
  choices,
  now,
  forecast,
  savedIds,
  toggleSaved,
  keptMap,
  keepMap,
}: MapTabProps) {
  const sun = useMemo(() => sunTimes(now, here), [now, here])
  const picks = useMemo(
    () =>
      deckOf(
        roundsToDeal(choices, { places, events, here, now, sun, forecast }),
      ),
    [choices, places, events, here, now, sun, forecast],
  )
  const [drawable] = useState(() =>
    canDrawMaps(document.createElement('canvas')),
  )
  const [MapView, setMapView] = useState(() => latestLoad)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const fail = () => setFailed(true)
  const retry = () => {
    setMapView(loadAgain)
    setAttempt((count) => count + 1)
    setFailed(false)
  }

  if (!drawable) return <MapProblem text={CANT_DRAW} />
  if (failed) return <MapProblem text={NO_SIGNAL} retry={retry} />
  return (
    <CatchFailedDownload key={attempt} failed={fail}>
      <Suspense fallback={<p className="status loading">Loading the map...</p>}>
        <MapView
          picks={picks}
          here={here}
          mode={choices.mode}
          when={choices.when}
          now={now}
          savedIds={savedIds}
          toggleSaved={toggleSaved}
          kept={keptMap}
          keep={keepMap}
          failed={fail}
        />
      </Suspense>
    </CatchFailedDownload>
  )
}

export default MapTab
