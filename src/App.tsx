import { useState } from 'react'
import { loadMode, saveMode } from './mode.ts'
import Picks from './Picks.tsx'
import type { Mode } from './ranking.ts'
import { useLocation, type LocationState } from './use-location.ts'
import { usePlaces, type PlacesState } from './use-places.ts'

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'walk', label: 'Walk' },
  { mode: 'drive', label: 'Drive' },
]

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
  mode: Mode
}

function Body({ location, places, mode }: BodyProps) {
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
  if (location.status === 'locating' || places.status === 'loading') {
    return <p className="status loading">Finding where you are...</p>
  }

  const { here } = location
  return (
    <Picks
      key={`${mode}:${here.lat},${here.lon}`}
      places={places.places}
      here={here}
      mode={mode}
    />
  )
}

function App() {
  const [mode, setMode] = useState<Mode>(() => loadMode(() => localStorage))
  const location = useLocation()
  const places = usePlaces()

  const choose = (next: Mode) => {
    setMode(next)
    saveMode(() => localStorage, next)
  }

  return (
    <main>
      <header>
        <h1>Out and About</h1>
        <div className="modes" role="group" aria-label="How far to go">
          {MODES.map((option) => (
            <button
              key={option.mode}
              type="button"
              aria-pressed={mode === option.mode}
              onClick={() => choose(option.mode)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </header>
      {/* So VoiceOver reads out the picks once they load and after each Shuffle */}
      <div aria-live="polite">
        <Body location={location} places={places} mode={mode} />
      </div>
      <footer>
        Map data ©{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          OpenStreetMap contributors
        </a>
        {' · '}
        {/* Eventfinda's terms want this link on any page showing their events (ADR-014) */}
        <a
          href="https://www.eventfinda.com.au/"
          target="_blank"
          rel="noreferrer"
        >
          Powered by Eventfinda
        </a>
      </footer>
    </main>
  )
}

export default App
