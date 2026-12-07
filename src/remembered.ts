import type { LookChoice } from './look.ts'
import type { Mode } from './ranking.ts'

const MODE_KEY = 'out-and-about:mode'

// The app opens on whichever mode I used last, and Walk the first time.
// Storage comes in as a getter because Safari throws on touching localStorage at all when it blocks every cookie.
export function loadMode(storage: () => Pick<Storage, 'getItem'>): Mode {
  try {
    return storage().getItem(MODE_KEY) === 'drive' ? 'drive' : 'walk'
  } catch {
    return 'walk'
  }
}

export function saveMode(
  storage: () => Pick<Storage, 'setItem'>,
  mode: Mode,
): void {
  try {
    storage().setItem(MODE_KEY, mode)
  } catch {
    // Blocked storage only means the mode isn't remembered next time
  }
}

const FREE_ONLY_KEY = 'out-and-about:free-only'

// Free only sticks between opens like the mode does. Now, Tonight or This weekend doesn't, since
// the app's mostly about right now.
export function loadFreeOnly(storage: () => Pick<Storage, 'getItem'>): boolean {
  try {
    return storage().getItem(FREE_ONLY_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveFreeOnly(
  storage: () => Pick<Storage, 'setItem'>,
  freeOnly: boolean,
): void {
  try {
    storage().setItem(FREE_ONLY_KEY, String(freeOnly))
  } catch {
    // Blocked storage only means it isn't remembered next time
  }
}

const LOOK_KEY = 'out-and-about:look'

export function loadLook(storage: () => Pick<Storage, 'getItem'>): LookChoice {
  try {
    const value = storage().getItem(LOOK_KEY)
    return value === 'day' || value === 'night' ? value : 'auto'
  } catch {
    return 'auto'
  }
}

export function saveLook(
  storage: () => Pick<Storage, 'setItem'>,
  choice: LookChoice,
): void {
  try {
    storage().setItem(LOOK_KEY, choice)
  } catch {
    // Blocked storage only means the look isn't remembered next time
  }
}
