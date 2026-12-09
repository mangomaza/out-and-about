# ADR-060: A script for the showcase

## Status

Accepted

## Context

The first two showcase sets were shot by hand in headless Chrome. The setup was never saved, so each reshoot meant setting up the clock, location and screen sizes again.

## Decision

Keep a Playwright script that takes the set in one command. It uses the live site for real places, photos and events, with the clock set to Saturday evening in Perth and the location set to Northbridge. It borrows the sizes and selectors from the screen size test and saves each viewport as a WebP.

## Consequences

The set is easy to reshoot, and the cards can change with the live listings. The script can break if the app's selectors change. Using the same selectors as the size test gives us one pattern to follow when they do.

Taking the shots by hand again would leave the same setup work for next time. The size test's own screenshots are full-page shots of fixtures without photos.
