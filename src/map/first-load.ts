// The part of MapLibre's error event that says whether it was about one tile
export interface MapError {
  tile?: unknown
}

// The two map events this needs, so the tests can pass in a fake map
export interface Loading {
  on(type: 'load' | 'error', listener: (event: MapError) => void): unknown
}

// Long enough for a slow phone on 4G to get the tile index and the first 400 KB of tiles
export const LOAD_WAIT_MS = 15_000

// Calls failed when the map can't be drawn at all, because OpenFreeMap's tile index, the style or
// MapLibre's worker didn't come, or nothing's loaded within 15 s. A tile or a range of label glyphs
// that fails is just a gap that MapLibre tries again, so it never counts, even before the first full
// draw (ADR-032). Returns a stop for the clock, for when the view goes.
export function watchFirstLoad(map: Loading, failed: () => void): () => void {
  let settled = false
  const giveUp = () => {
    if (settled) return
    settled = true
    failed()
  }
  const timer = setTimeout(giveUp, LOAD_WAIT_MS)
  map.on('load', () => {
    settled = true
    clearTimeout(timer)
  })
  map.on('error', (event) => {
    if (event.tile === undefined) giveUp()
  })
  return () => clearTimeout(timer)
}
