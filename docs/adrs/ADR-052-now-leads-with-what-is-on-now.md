# ADR-052: Now leads with what you can go to now

## Status

Accepted (7 Dec 2026)

## Context

Now means anything that's on now or later today (ADR-023), so at 10 am on a Saturday in Joondalup the deck had the Christmas Twilight Markets in it, which open at 4 pm. That's right, it's on today. But each round is sorted closest first, and the market was 300 m away, so it was the first card, above a park with a playground you could walk to straight away. With What's on picked, or anywhere with lots of events, the events' slots went to whichever were closest, even when one a bit further was on right then.

## Decision

For Now, an event that starts more than an hour from now counts as later (`startsLater` in `src/event-filters.ts`), and `roundsOf` puts what's later under everything else, both in its group's line and inside each round. So the events' slots go to what's on now first, and a later one still turns up, just at the bottom of its round. Tonight and This weekend don't do it, since there the whole point is things that start later.

## Consequences

The first card for Now is something you can head to, which is what the question "what can we do near here?" means at 10 am. The market still shows in the first round, so it isn't hidden, it just isn't first.

An hour is a guess at what still feels like now. A gig at 7:30 counts as now from 6:30, which seems right for deciding to go.

Alternatives: dropping later events from Now would lose the "there's a market on this arvo" find, which is one of the better things the app turns up. A separate "Later today" section would mean a new piece of screen for something a sort order handles. Ordering every pick by start time would put a 6 pm gig above a park that has no start at all, which is backwards for Now.
