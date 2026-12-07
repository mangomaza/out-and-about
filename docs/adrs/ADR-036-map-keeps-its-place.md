# ADR-036: The Map tab keeps its pin and its view in App

## Status

Accepted (7 Dec 2026).

## Context

The Map panel only draws while it's open (ADR-032), so MapLibre isn't downloaded until the tab's first used. That also meant `MapView` unmounted every time you left the tab and came back to a fresh map. On 7 Dec, near Northbridge on Walk, choosing Free Festive Flicks from the list, zooming in and going to Picks and back left no card and put the map back to the whole 2 km. Checking the deck and going back to the map is the main way the two tabs get used together, so losing your place each time is annoying.

There were two ways to fix it. One was to keep `MapView` mounted and just hide it, the way the Picks panel is. The other was to keep the two things worth remembering, the chosen pin and where the map was looking, somewhere that doesn't unmount, and make the map from them again.

## Decision

App holds a `KeptMap` in state, the chosen pin's id and a camera (centre, zoom and the walk or drive range it was on), and hands it and its setter down through `Body` and `MapTab` to `MapView`. Choosing a pin writes the id. When the map unmounts it writes its centre and zoom. When it's made again it starts from the kept camera if the range (here and Walk or Drive) is the same, and otherwise from the whole range, through MapLibre's own `bounds` option. A change of range while the tab's open still glides to the new one. The kept pin only shows a card while it's still one of the picks.

## Consequences

Going to Picks and back now finds the same card and the same view, and a switch to Drive while you were away still opens on the whole 15 km, since a view from Walk would be wrong for it. The map is still remade each time, which on a phone is a quick blink, and the tiles come from the browser's cache. It's about 50 bytes more in the main JS and four props through two components. Making the map with its start view instead of fitting it in a second effect also fixed a dev-only bug, where StrictMode's second run fitted with an animation on a fresh map and it opened on the whole world.

Keeping it mounted would skip the remake, but it would hold a WebGL context on the phone the whole time the app's open, even on the Picks tab where you never look at it. A hidden panel is 0 by 0, so a change of spot or mode while it's hidden would fit the range into nothing, and it'd need a resize and a refit on every open anyway. MapLibre would also keep redrawing pins every time the deck's choices or the clock changed, for a map no one can see. Keeping the state in a module variable in `MapView.tsx` would have been fewer props, but it'd be state React can't see and tests can't start fresh.
