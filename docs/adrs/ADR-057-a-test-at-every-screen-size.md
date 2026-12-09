# ADR-057: A test at every screen size

## Status

Accepted

## Context

Let's go fell under the tab bar on short phones, the deck grew too tall on desktop and a mouse couldn't get to all the chips. Checking one phone size by hand missed all three.

## Decision

Use Playwright against the Vite preview build. Vitest's browser mode runs Playwright underneath anyway, but it's built for testing components one at a time. This test needs the whole app, with a project per size and browser, touch and mouse emulation, a granted location and every request routed. Vitest still runs the unit tests.

Measure the things that matter, like how much room the picture gets and whether a button fits above the tabs. Save screenshots for review. Pixel comparisons would fail on small font and rendering differences between a Mac and CI even with the same layout.

Commit small places, events and weather files. Live listings change with each deploy and what's open changes with the clock. The fixtures keep each look and size on the same cards and work with outside requests blocked.

## Consequences

CI can catch a layout that breaks at one size and show where it broke. The screenshots let me check things the numbers can't judge, like how a card reads at a glance. Native prompts and the Home Screen still need the iPhone.
