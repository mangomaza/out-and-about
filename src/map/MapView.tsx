import { GeoJSONSource, MapLibreMap, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type Ref,
  type SetStateAction,
} from 'react'
import type { LatLon } from '../distance.ts'
import type { Event } from '../event.ts'
import type { Look } from '../look.ts'
import { canShare, shareUrlFor } from '../pick-details.ts'
import {
  PickActionSave,
  PickGo,
  PickKind,
  PickWays,
  ShareButton,
} from '../PickCard.tsx'
import { keyOf } from '../pick-key.ts'
import type { Place } from '../place.ts'
import type { Mode } from '../ranking.ts'
import type { When } from '../switches.ts'
import { LookContext } from '../use-look.ts'
import day from './day.json'
import { watchFirstLoad } from './first-load.ts'
import type { MapList, MapPick } from './map-picks.ts'
import { centerOutsideView } from './pin-camera.ts'
import { PIN_LAYERS, withPins, type Style } from './map-style.ts'
import './map-view.css'
import night from './night.json'
import { describePin, pinTap, rangeBounds, type PinText } from './pins.ts'

// MapLibre finds its worker next to its own file, which the bundle renames, so it gets the
// worker's hashed address from Vite instead
setWorkerUrl(workerUrl)

// Written by scripts/map-styles.ts from OpenFreeMap's Positron (ADR-032)
const STYLES: Record<Look, Style> = {
  day: day as Style,
  night: night as Style,
}

// Room round the walk or drive range, so a pin right on its edge isn't cut in half
const EDGE = 24
// A pin's only 22 px across, so a tap anywhere in the 44 px around it counts
const TAP = 22

// The chosen pin and where the map was looking, which App keeps so they're still there after a trip
// to another tab. The camera only counts for the walk or drive range it was on (ADR-036).
export interface KeptMap {
  chosenId?: string
  camera?: { center: [number, number]; zoom: number; range: string }
}

const rangeOf = ({ lat, lon }: LatLon, km: number) => `${lat},${lon},${km}`

export interface MapViewProps {
  picks: MapPick[]
  scope?: MapList
  top?: MapPick
  // Where the picks are measured from, the phone or a picked suburb
  here: LatLon
  mode: Mode
  rangeKm: number
  when: When
  now: Date
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
  kept: KeptMap
  keep: Dispatch<SetStateAction<KeptMap>>
  // OpenFreeMap's tile index or MapLibre's worker couldn't load, or nothing had after 15 s, which
  // nearly always means no signal
  failed: () => void
}

interface PinCardProps {
  pick: Place | Event
  text: PinText
  mode: Mode
  isSaved: boolean
  toggleSaved: () => void
  close: () => void
  ref: Ref<HTMLDivElement>
}

// Over a tapped pin, above the map's credit line.
function PinCard({
  pick,
  text,
  mode,
  isSaved,
  toggleSaved,
  close,
  ref,
}: PinCardProps) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') close()
  }
  return (
    <div
      ref={ref}
      className="map-card"
      data-kind={pick.kind}
      role="group"
      aria-labelledby="map-card-name"
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className="map-card-top">
        <PickKind kind={pick.kind} label={text.label} />
        {canShare && <ShareButton name={pick.name} url={shareUrlFor(pick)} />}
      </div>
      <h2 id="map-card-name" className="pick-name">
        {pick.name}
      </h2>
      <p className="map-card-detail">{text.detail}</p>
      <PickWays pick={pick} mode={mode} />
      <div className="map-card-buttons">
        <PickGo name={pick.name} href={text.href} opens={text.opens} />
        <PickActionSave
          name={pick.name}
          isSaved={isSaved}
          toggle={toggleSaved}
        />
      </div>
    </div>
  )
}

function MapView({
  picks,
  scope,
  top,
  here,
  mode,
  rangeKm,
  when,
  now,
  savedIds,
  toggleSaved,
  kept,
  keep,
  failed,
}: MapViewProps) {
  const look = use(LookContext)
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibreMap>(null)
  const card = useRef<HTMLDivElement>(null)
  const clusterRequest = useRef(0)
  // The list button that opened the card, so focus can go back to it
  const opener = useRef<HTMLButtonElement>(null)
  const [loaded, setLoaded] = useState(false)
  const [selection, setSelection] = useState({
    scope,
    id: scope === undefined ? kept.chosenId : undefined,
  })
  const cardId = scope
    ? selection.scope === scope
      ? selection.id
      : selection.scope === undefined && scope === 'picks'
        ? kept.chosenId
        : undefined
    : kept.chosenId
  if (selection.scope !== scope) setSelection({ scope, id: cardId })
  const setChosenId = (id: string | undefined) => {
    if (scope) setSelection({ scope, id })
    else keep((was) => ({ ...was, chosenId: id }))
  }
  const chosen = picks.find(({ id }) => id === cardId)
  const topId = picks.some(({ id }) => id === top?.id) ? top?.id : undefined
  const chosenId = topId ?? cardId
  // The map gets made once, in whatever look it opens in, and setStyle below keeps it up to date
  const [firstStyle] = useState(() =>
    withPins(STYLES[look], look, picks, here, chosenId, mode),
  )
  const fail = useEffectEvent(failed)
  const choosePin = useEffectEvent(setChosenId)

  // Back where it was if the range is the same as when the tab closed, and otherwise the whole walk
  // or drive in view
  const range = rangeOf(here, rangeKm)
  const startAt = useEffectEvent(() => {
    const { camera } = kept
    return camera?.range === range
      ? { center: camera.center, zoom: camera.zoom }
      : {
          bounds: rangeBounds(here, rangeKm),
          fitBoundsOptions: { padding: EDGE },
        }
  })
  const keepCamera = useEffectEvent((made: MapLibreMap) => {
    const { lng, lat } = made.getCenter()
    keep((was) => ({
      ...was,
      camera: { center: [lng, lat], zoom: made.getZoom(), range },
    }))
  })

  useEffect(() => {
    if (!container.current) return
    let made: MapLibreMap
    try {
      made = new MapLibreMap({
        container: container.current,
        style: firstStyle,
        ...startAt(),
        attributionControl: { compact: false },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
        renderWorldCopies: false,
      })
    } catch {
      // The Map tab checked for WebGL 2 first, so this is something like the phone being short of
      // graphics memory, and Try again might work
      fail()
      return
    }
    made.touchZoomRotate.disableRotation()
    // It's a visual extra, and the list does the same job for VoiceOver and keyboards
    const canvas = made.getCanvas()
    canvas.tabIndex = -1
    canvas.setAttribute('aria-hidden', 'true')

    let ready = false
    made.on('load', () => {
      ready = true
      setLoaded(true)
    })
    const stopWatching = watchFirstLoad(made, fail)
    made.on('click', async ({ point }) => {
      if (!ready) return
      const request = ++clusterRequest.current
      const near = made.queryRenderedFeatures(
        [
          [point.x - TAP, point.y - TAP],
          [point.x + TAP, point.y + TAP],
        ],
        { layers: PIN_LAYERS },
      )
      const hit = pinTap(near, (center) => made.project(center).dist(point))
      if (hit?.type === 'cluster') {
        const source = made.getSource('pins')
        if (!(source instanceof GeoJSONSource)) return
        try {
          const zoom = await source.getClusterExpansionZoom(hit.id)
          if (
            map.current === made &&
            request === clusterRequest.current &&
            made.getSource('pins') === source
          ) {
            made.easeTo({ center: hit.center, zoom })
          }
        } catch {
          // The pins can change while the worker is looking up the group.
        }
        return
      }
      opener.current = null
      choosePin(hit?.id)
    })
    map.current = made
    return () => {
      stopWatching()
      keepCamera(made)
      made.remove()
      map.current = null
    }
  }, [firstStyle])

  // Gliding to the whole walk or drive after a change while it's open
  const shownRange = useRef(range)
  const fittingRange = useRef(false)
  const fitRange = useEffectEvent(() => {
    const made = map.current
    if (!made) return
    made.fitBounds(rangeBounds(here, rangeKm), { padding: EDGE })
    fittingRange.current = made.isMoving()
    if (fittingRange.current)
      made.once('moveend', () => {
        fittingRange.current = false
      })
  })
  useEffect(() => {
    if (shownRange.current === range) return
    shownRange.current = range
    fitRange()
  }, [range])

  useEffect(() => {
    if (!loaded) return
    clusterRequest.current++
    map.current?.setStyle(
      withPins(STYLES[look], look, picks, here, chosenId, mode),
    )
  }, [loaded, look, picks, here, chosenId, mode])

  const bringIntoView = (pick: MapPick | undefined) => {
    const made = map.current
    if (!made) return
    const bounds = made.getBounds()
    const center = centerOutsideView(pick, (point) => bounds.contains(point))
    if (center) made.easeTo({ center })
  }
  const followTop = useEffectEvent(() => {
    // The new top card is inside the new range. Panning to it now would stop the zoom out.
    if (fittingRange.current) return
    map.current?.resize()
    bringIntoView(topId ? top : undefined)
  })
  const wasPhoneMap = useRef(false)
  useEffect(() => {
    if (!loaded) return
    // Widening the open Map tab keeps the user's camera until the deck advances.
    if (topId && !wasPhoneMap.current) followTop()
    wasPhoneMap.current = scope === undefined
  }, [loaded, scope, topId, top?.lat, top?.lon])

  // From the list, focus goes into the card, so VoiceOver reads it next
  useEffect(() => {
    if (cardId && opener.current) card.current?.focus()
  }, [cardId])

  const chooseFromList = (pick: MapPick, button: HTMLButtonElement) => {
    opener.current = button
    setChosenId(pick.id)
    bringIntoView(pick)
    if (pick.id === cardId) card.current?.focus()
  }
  const close = () => {
    setChosenId(undefined)
    opener.current?.focus()
  }

  return (
    <div className="map-view">
      <section className="map-list" aria-labelledby="map-list-name">
        <h2 id="map-list-name">On the map</h2>
        <ul role="list">
          {picks.map((pick) => {
            const { label, detail } = describePin(pick, here, mode, when, now)
            return (
              <li key={pick.id}>
                <button
                  type="button"
                  onClick={(event) => chooseFromList(pick, event.currentTarget)}
                >
                  {pick.name}
                  <span>
                    , {label}, {detail}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>
      <div ref={container} className="map-canvas" />
      {!loaded && (
        <p className="status loading map-loading">Loading the map...</p>
      )}
      {chosen ? (
        <PinCard
          ref={card}
          pick={chosen}
          mode={mode}
          text={describePin(chosen, here, mode, when, now)}
          isSaved={savedIds.has(keyOf(chosen))}
          toggleSaved={() => toggleSaved(chosen)}
          close={close}
        />
      ) : (
        <p className="map-note">
          {/* Beside an empty Saved list the list says so itself, and the Picks tab can't help */}
          {picks.length === 0 &&
            scope !== 'saved' &&
            'Nothing to pin with these choices, but the Picks tab can widen them. '}
          Map tiles come from OpenFreeMap, which sees the area you're looking
          at.
        </p>
      )}
    </div>
  )
}

export default MapView
