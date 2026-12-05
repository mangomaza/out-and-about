# ADR-006: A rough time from the straight-line distance

## Status

Accepted (decided 5 Dec 2026)

## Context

Each pick needs to say how far it is in a way that helps decide, and minutes say that better than kilometres. "Near" is already straight-line distance with haversine, 2 km for a walk and 15 km for a drive (PLAN.md). A real travel time needs a routing service. The free ones are demo servers with fair-use limits (OSRM's, OpenRouteService's free tier), and the good ones (Google's, Mapbox's) charge per request and need an API key, which can't sit in a site with no server (ADR-001). It would also send my location to someone else's server every time I open the app.

## Decision

The time is a rough guess worked out on the phone. It's the straight-line distance times 1.3 for the way roads and paths wind, at 5 km/h walking or 40 km/h driving, rounded to the nearest minute with a minimum of 1. It shows with a tilde ("~22 min walk") so it reads as an estimate. Distances under 10 km get one decimal place, and anything further is a whole number.

## Consequences

It's free, instant and private, and it's good enough for choosing between three places. It'll be wrong when the straight line crosses the river or a freeway with no way over, and a walk to a beach across the Swan could easily take twice as long as it says. Once you tap a pick, Google or Apple Maps gives the real route anyway. If the guesses turn out badly wrong on real outings, the 1.3 and the speeds are easy to tune. A routing API is the step after that. It'd be a query per person with a key, so unlike the events in slice 2 (ADR-014) it would need a small backend to keep the key on.
