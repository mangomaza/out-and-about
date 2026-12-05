import type { Kind } from './place.ts'
import barDark from './scenes/bar-dark.svg'
import bar from './scenes/bar.svg'
import beachDark from './scenes/beach-dark.svg'
import beach from './scenes/beach.svg'
import cafeDark from './scenes/cafe-dark.svg'
import cafe from './scenes/cafe.svg'
import dessertDark from './scenes/dessert-dark.svg'
import dessert from './scenes/dessert.svg'
import eventDark from './scenes/event-dark.svg'
import event from './scenes/event.svg'
import galleryDark from './scenes/gallery-dark.svg'
import gallery from './scenes/gallery.svg'
import lookoutDark from './scenes/lookout-dark.svg'
import lookout from './scenes/lookout.svg'
import museumDark from './scenes/museum-dark.svg'
import museum from './scenes/museum.svg'
import parkDark from './scenes/park-dark.svg'
import park from './scenes/park.svg'
import walkDark from './scenes/walk-dark.svg'
import walk from './scenes/walk.svg'

// The open-now and events work brings in the last six, and their scenes are ready for them
type SceneKind =
  Kind | 'cafe' | 'dessert' | 'bar' | 'museum' | 'gallery' | 'event'

// Files rather than inline SVG, so they stay out of the JS and the worker keeps them by their hashed
// names. Each scene has a light and a dark file, since Safari doesn't reliably apply a dark mode
// media query inside an SVG shown with <img> (ADR-015).
const SCENES: Record<SceneKind, { light: string; dark: string }> = {
  park: { light: park, dark: parkDark },
  walk: { light: walk, dark: walkDark },
  lookout: { light: lookout, dark: lookoutDark },
  beach: { light: beach, dark: beachDark },
  cafe: { light: cafe, dark: cafeDark },
  dessert: { light: dessert, dark: dessertDark },
  bar: { light: bar, dark: barDark },
  museum: { light: museum, dark: museumDark },
  gallery: { light: gallery, dark: galleryDark },
  event: { light: event, dark: eventDark },
}

// Decorative, since the kind label under it already says what it is
function Scene({ kind }: { kind: SceneKind }) {
  const { light, dark } = SCENES[kind]
  return (
    <picture className="pick-picture">
      <source srcSet={dark} media="(prefers-color-scheme: dark)" />
      <img src={light} alt="" />
    </picture>
  )
}

export default Scene
