import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { announce } from './announce.ts'
import { canDrawMaps } from './map/can-draw.ts'
import type { MapViewProps } from './map/MapView.tsx'

// MapLibre is several times the size of the rest of the app, so it's only fetched the first time
// the Map tab opens, and the service worker keeps it from then on (ADR-032). A fresh lazy() each
// time, since one that failed stays failed.
const loadMapView = () => lazy(() => import('./map/MapView.tsx'))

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

function MapTab(props: Omit<MapViewProps, 'failed'>) {
  const [drawable] = useState(() =>
    canDrawMaps(document.createElement('canvas')),
  )
  const [MapView, setMapView] = useState(loadMapView)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const fail = () => setFailed(true)
  const retry = () => {
    setMapView(() => loadMapView())
    setAttempt((count) => count + 1)
    setFailed(false)
  }

  if (!drawable) return <MapProblem text={CANT_DRAW} />
  if (failed) return <MapProblem text={NO_SIGNAL} retry={retry} />
  return (
    <CatchFailedDownload key={attempt} failed={fail}>
      <Suspense fallback={<p className="status loading">Loading the map...</p>}>
        <MapView {...props} failed={fail} />
      </Suspense>
    </CatchFailedDownload>
  )
}

export default MapTab
