import { use } from 'react'
import type { SceneName } from './scene-for.ts'
import { LookContext } from './use-look.ts'
import aquariumNight from './scenes/aquarium-night.svg'
import aquarium from './scenes/aquarium.svg'
import artNight from './scenes/art-night.svg'
import art from './scenes/art.svg'
import barNight from './scenes/bar-night.svg'
import bar from './scenes/bar.svg'
import beachNight from './scenes/beach-night.svg'
import beach from './scenes/beach.svg'
import cafeNight from './scenes/cafe-night.svg'
import cafe from './scenes/cafe.svg'
import dessertNight from './scenes/dessert-night.svg'
import dessert from './scenes/dessert.svg'
import eventNight from './scenes/event-night.svg'
import event from './scenes/event.svg'
import filmNight from './scenes/film-night.svg'
import film from './scenes/film.svg'
import galleryNight from './scenes/gallery-night.svg'
import gallery from './scenes/gallery.svg'
import lookoutNight from './scenes/lookout-night.svg'
import lookout from './scenes/lookout.svg'
import marketNight from './scenes/market-night.svg'
import market from './scenes/market.svg'
import museumNight from './scenes/museum-night.svg'
import museum from './scenes/museum.svg'
import musicNight from './scenes/music-night.svg'
import music from './scenes/music.svg'
import parkNight from './scenes/park-night.svg'
import park from './scenes/park.svg'
import restaurantNight from './scenes/restaurant-night.svg'
import restaurant from './scenes/restaurant.svg'
import walkNight from './scenes/walk-night.svg'
import walk from './scenes/walk.svg'
import zooNight from './scenes/zoo-night.svg'
import zoo from './scenes/zoo.svg'

// Files rather than inline SVG, so they stay out of the JS and the worker keeps them by their hashed
// names. Each scene has a day and a night file, picked by the app's look rather than a media query,
// since night also comes on after sunset (ADR-015, ADR-030).
const SCENES: Record<SceneName, { day: string; night: string }> = {
  park: { day: park, night: parkNight },
  walk: { day: walk, night: walkNight },
  lookout: { day: lookout, night: lookoutNight },
  beach: { day: beach, night: beachNight },
  cafe: { day: cafe, night: cafeNight },
  dessert: { day: dessert, night: dessertNight },
  bar: { day: bar, night: barNight },
  museum: { day: museum, night: museumNight },
  gallery: { day: gallery, night: galleryNight },
  restaurant: { day: restaurant, night: restaurantNight },
  market: { day: market, night: marketNight },
  art: { day: art, night: artNight },
  zoo: { day: zoo, night: zooNight },
  aquarium: { day: aquarium, night: aquariumNight },
  event: { day: event, night: eventNight },
  film: { day: film, night: filmNight },
  music: { day: music, night: musicNight },
}

// Decorative, since the kind label under it already says what it is
function Scene({ scene }: { scene: SceneName }) {
  const look = use(LookContext)
  return (
    <picture className="pick-picture pick-scene">
      <img src={SCENES[scene][look]} alt="" />
    </picture>
  )
}

export default Scene
