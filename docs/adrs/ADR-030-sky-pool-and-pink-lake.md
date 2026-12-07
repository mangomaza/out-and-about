# ADR-030: Sky pool by day and Pink Lake neon at night

## Status

Accepted (7 Dec 2026). Amends ADR-015. The rule for night is amended by ADR-055.

## Context

The first look was a field guide: warm cream paper, forest green, Young Serif for the names. It worked, but next to Visit Perth and Perth Spots it read like a form, and the colours were the ones AI tools keep making, which is a bad sign for a portfolio app I want people to remember. I wanted something that felt like summer in Perth without me picking colours from my own head, since that's how it ended up looking like everything else.

## Decision

The palettes came from a generator, `docs/brand/palettes.py`. It made 1,260 palettes in OKLab from random hues and from pixels picked at random out of ten Perth photos, then threw out anything that failed WCAG contrast for text or sat near the usual AI looks: cream and rust, black and acid green, indigo and amber, and the app's own green on cream. I picked from six brand boards. Day is Sky pool (seed 721069-12): sky `#b5eaf5`, pool `#0492a7`, coral float `#f9694f`, shallow end `#a6dbfc` and wet bark `#220e0a`. Night is Pink Lake neon (721069-42): plum `#2c0417`, lake pink `#fe65aa`, wet sand `#b17f5e` and lavender `#dfd6fd`. The tokens in DESIGN.md are those colours, with the text ones pushed deeper or lighter until they pass 4.5:1.

Night comes on in dark mode, and also after sunset in light mode, since that's when the app mostly gets opened. `src/look.ts` works it out from Perth's sunrise and sunset (`src/sun.ts`), and `src/use-look.ts` sets `data-look` on the page, before the first render and again whenever the time or the phone's mode changes. Every colour token is `light-dark(day, night)`, and `data-look` only pins `color-scheme`, so there's one list of tokens instead of two. The browser bar copies the page's real background colour, so the hex values only live in the CSS. The drawn scenes are images the CSS can't reach, so `Scene.tsx` picks the day or night file from the look instead of a media query (ADR-015).

Everything's in Gabarito, a round geometric sans that's self-hosted as one 34 KB variable file. The scenes were recoloured rather than redrawn, since each file keeps its palette in one `<style>` block. At night the trees and buildings are drawn in near-black and disappeared into the plum, so the scenes get a lighter dusk plum sky than the page. The icon became a coral swim ring on pool teal between lane ropes, picked from four directions.

## Consequences

The app has a look of its own and a story about how it got it, which is better interview material than "I liked green". The night look shows up on its own at sunset, so even someone in light mode sees both. There's no switch to turn that off, and if people ask for one it'd be a third value for `data-look`.

`light-dark()` needs Safari 17.5 or Chrome 123. In anything older the colour tokens don't resolve, so the page falls back to black text on white with no brand, which still works. iOS 17.5 came out in May 2024, so that's very few phones now. The night check is Perth's sunset, not the spot's, which is at most a minute off across the metro area.

Gabarito is 34 KB against Young Serif's 18.5 KB, but it replaces the system font as well, so every word is on brand. The JS grows by the look code and nothing else. Before JS runs, the page follows the phone's mode, so a light-mode phone after sunset could flash the sky blue for an instant. Setting the look before React renders makes that a frame at most, and an inline script in `index.html` would need its own copy of the sunset maths, so I left it.

I looked at keeping the field guide and just changing its colours, but it was the serif and paper feel as much as the green. A manual day/night toggle was the other option for night, but it's one more control on a screen that already has too many.
