# ADR-053: The map groups crowded pins

## Status

Accepted (7 Dec 2026)

## Context

Drive can put hundreds of picks on the map within 15 km. At that zoom the pins cover each other, and tapping one is guesswork. Walk mostly works with the rings it already has.

## Decision

Use MapLibre's GeoJSON clustering in Drive with a 40 px radius and a maximum cluster zoom of 14. In a 390 px-wide preview with raw central Perth places, 30 px left more circles on the Drive map and 50 px merged more of them into large groups. At 40 px the counts had room and there were still groups spread across the range. The same preview put the 2 km Walk view around zoom 12, where even 40 px grouped most of the raw places. Walk keeps individual pins at every zoom.

The circles use the rings' coral or pink, with a dark count and an edge in the map's background colour. A tap picks the nearest centre and a group tap asks MapLibre how far to zoom to break it apart. A chosen pin and its halo draw from a separate source so they stay visible while the other pins group around them.

## Consequences

The map and the list still cover the same picks. A group count excludes the separately drawn chosen pin. Drive can take more than one tap to reach a place in a dense area, and pins at the same coordinates can still overlap once the groups break apart.

Capping the map at the first few rounds would hide places the list still has. Shrinking the pins would still leave a blob in busy parts of the 15 km view. A separate library like Supercluster would repeat the work MapLibre already does in its worker and add another index to keep in sync.
