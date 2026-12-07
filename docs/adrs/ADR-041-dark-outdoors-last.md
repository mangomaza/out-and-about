# ADR-041: After dark, outdoor spots go last

## Status

Accepted (7 Dec 2026). It changes what ADR-017 left alone, the order of the parks, beaches and lookouts once it's dark.

## Context

ADR-017 took the walking trails out after dark and kept the parks, beaches and lookouts, since a lit park or the foreshore is still somewhere to go. But each round takes one from each group and then goes closest first (ADR-013), and a park is nearly always the closest thing, so at night a park came out on top. I swept 20 suburbs on the live site on 7 Dec with the clock set to 9 pm on a Friday, and 16 of the 20 top cards were a park, a beach or a statue. Northbridge led with Russell Square, Scarborough with Abbett Park ahead of the bars on the beach, Fremantle with a statue of John Gerovich and Baldivis with Tamworth Hill Swamp. Friday night is when the app gets opened most, and the question then is where to go, not which park is closest.

## Decision

`conditionsFor` in `src/switches.ts` gets a fifth condition, `dark`, from half an hour after sunset until sunrise, the same line ADR-017 drew for the trails. It's checked after the rain and the sunset and before the heat, so a hot night still counts as dark, and the sunset beach stays on top until half an hour after the sun's gone. `roundsOf` treats it the way it treats rain (ADR-019). The outdoor places, public art, the zoo and markets go under everything with a roof in each round, and the outdoors line moves after food and drink and culture, so a spare slot goes to a bar before a second park. Events keep their place, since there's no knowing if they're inside. The line over the deck says "It's dark, so outdoor spots go last" when that moved something. Tonight goes by the hour its evening starts, so in winter it's dark from 6 pm.

## Consequences

Parks still show at night, just under the bars, restaurants, dessert places and events, and a park card still gets its After line. Where nothing's open after dark, like most of Yanchep or Ellenbrook at 9 pm, the deck's the same as before, since the parks are all there is. Sharing rain's order instead of making a night order of its own keeps it one rule to test and explain. I thought about taking the parks out after dark like the trails, but that empties the deck in the quieter suburbs, and a beach on a summer night is a real outing. Moving them down one place instead of to the bottom would be a second order for not much difference.
