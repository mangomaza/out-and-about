// The part of MapLibre's error event that says whether it was about one tile
export interface MapError {
  tile?: unknown
}

// The two map events this needs, so the tests can pass in a fake map
export interface Loading {
  on(type: 'load' | 'error', listener: (event: MapError) => void): unknown
}

// Calls failed when the map can't be drawn at all, because OpenFreeMap's tile index, the style or
// MapLibre's worker didn't come. A tile or a range of label glyphs that fails is just a gap that
// MapLibre tries again, so it never counts, even before the first full draw (ADR-032).
export function watchFirstLoad(map: Loading, failed: () => void): void {
  let settled = false
  map.on('load', () => {
    settled = true
  })
  map.on('error', (event) => {
    if (settled || event.tile !== undefined) return
    settled = true
    failed()
  })
}
