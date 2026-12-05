import type { Kind } from './place.ts'
import bar from './scenes/bar.svg'
import beach from './scenes/beach.svg'
import cafe from './scenes/cafe.svg'
import dessert from './scenes/dessert.svg'
import event from './scenes/event.svg'
import gallery from './scenes/gallery.svg'
import lookout from './scenes/lookout.svg'
import museum from './scenes/museum.svg'
import park from './scenes/park.svg'
import walk from './scenes/walk.svg'

// The open-now and events work brings in the last six, and their scenes are ready for them
type SceneKind =
  Kind | 'cafe' | 'dessert' | 'bar' | 'museum' | 'gallery' | 'event'

// Files rather than inline SVG, so they stay out of the JS and the worker keeps them by their hashed
// names. Each one carries its own dark palette (ADR-015).
const SCENES: Record<SceneKind, string> = {
  park,
  walk,
  lookout,
  beach,
  cafe,
  dessert,
  bar,
  museum,
  gallery,
  event,
}

// Decorative, since the kind label under it already says what it is
function Scene({ kind }: { kind: SceneKind }) {
  return <img className="pick-picture" src={SCENES[kind]} alt="" />
}

export default Scene
