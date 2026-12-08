# ADR-055: A switch for the look

## Status

Accepted (8 Dec 2026). Amends ADR-030. Where it lives is amended by ADR-056.

## Context

Sky pool is the redesign's main look, with sky blue, pool teal and a coral swim ring. ADR-030 brought in Pink Lake for dark mode and for anyone opening the app after sunset. My phone is always in dark mode, so I never saw Sky pool on it.

## Decision

Auto is how the app opens the first time. It shows Sky pool from sunrise until sunset in Perth, and Pink Lake from sunset until sunrise, whatever mode the phone is in. The Look row at the bottom of the How and when sheet has Auto, Day and Night. Day keeps Sky pool on and Night keeps Pink Lake on. The page and scenes change while the sheet is still open.

The app remembers Look on the phone, like Walk or Drive, and uses it before React renders. The choice stays with the phone when someone shares a round, and changing it keeps the same picks on screen. This is the switch ADR-030's Consequences left for if anyone asked. The page's `data-look` still gets the resolved day or night value.

## Consequences

Someone who keeps their phone in dark mode gets Sky pool in daylight and can pin Pink Lake for every open. The sheet has one more row, and the line under the title still describes the picks. The phone's mode supplies the colours before the app's JavaScript runs, as it did in ADR-030.

Following the phone's mode alone would be closest to what apps usually do, but I'd still never see Sky pool on my phone. Following the sun without a switch would leave someone who wants a dark screen stuck with blue during the day. Keeping ADR-030's rule would still give a phone in dark mode Pink Lake all day.
