# Out and About at every size, December 2026

The [after set](../2026-12-after-redesign/README.md) shows the app on 7 December 2026, the evening the redesign was built. Over the next two days it changed in ways that set doesn't show. The Look switch got its own home, a few things moved to where they belong, and on a laptop the app stopped being a phone column in the middle of the window. These are the screens that changed, first taken on 9 December and taken again on 12 December, after the next card's buttons stopped peeking out from under the top one and the app started opening on Northbridge outside Perth.

This time a script took them, `npm run showcase -- docs/showcase/2026-12-every-size` (ADR-060), so the next set is one command instead of an afternoon. It opens the live site with real data in Chromium, sets the location to Northbridge and the clock to the coming Saturday at 6:40 pm, which was 12 December both times, and saves the screen at the sizes the size test uses (ADR-057). Phones and the iPad are at twice their size, like a real screen, and the laptops are at their own size.

## The deck beside the map

<img src="01-desktop-day.webp" width="760" alt="A 1920 by 1080 window with the deck on the left and a map of the city filling the rest, with a pin for every pick">

<img src="02-desktop-night.webp" width="760" alt="The same window in the night look, with a plum and pink map">

On a laptop the old app was a phone column with empty space either side, which is what a recruiter opening the link at their desk would see first. From 64rem wide, the left side is the phone app and the map fills the rest of the window (ADR-058). The map isn't a tab there, it's just always on. The top card gets the big pin, and the map only moves when that pin goes out of view, so swiping doesn't throw the map around. Picks and Saved sit on the title row there, and the map comes in both looks.

## A MacBook and a short window

<img src="03-macbook.webp" width="500" alt="A 1470 by 956 window with the deck and the map"> <img src="04-macbook-saved.webp" width="500" alt="Saved on the same window, two saved picks in a list and only their two pins on the map">

<img src="05-short-laptop.webp" width="500" alt="A 1280 by 600 window where the picture is a short strip but Let's go is still on screen">

In a 1512 by 797 Chrome window on my MacBook, the picture had shrunk to 80 px, because the left side had stopped stretching and the tabs took a row. With the tabs on the title row the deck stretches like it does on a phone. On Saved the map only shows what's saved, so it works as a plan for the night. In a short window, 1280 by 600, the picture gives up its height first, down to a strip, so Let's go never ends up under the bottom of the screen. The size test fails if the deck leaves more than 48 px unused under Let's go, or if Let's go goes under the tab bar on a window at least 664 px tall.

## Phones, an iPad and a phone on its side

<img src="08-iphone.webp" width="250" alt="The deck at iPhone size in the day look"> <img src="09-iphone-night.webp" width="250" alt="The same deck in the night look"> <img src="10-iphone-safari.webp" width="250" alt="The deck at 390 by 664, the space Safari leaves with its toolbars showing, with the whole card and Let's go above the tab bar">

The line under the title is just the suburb and the weather now, "Northbridge · 21° cloudy", without the time it used to have (ADR-056). Train or bus and Apple Maps share one Or by row at the bottom of the card, where before they were split between a link at the top and one under the details. The third shot is 390 by 664, the space my iPhone gets in Safari with its toolbars showing. On 8 Dec that size put Let's go under the tab bar, so the deck shrinks the picture first now, and the whole card, Skip, Let's go and Save all fit with nothing scrolled.

<img src="06-ipad.webp" width="380" alt="The deck on an iPad, a big card with the chips in one row"> <img src="07-phone-side.webp" width="500" alt="A phone on its side in the night look, with the card cut off by the tab bar and scrolling">

An iPad gets the phone layout with a bigger card, since 820 px is under the 64rem where the map comes in. The card stops at 42rem tall, so on a big screen it doesn't stretch to a thousand pixels. On a phone on its side there's only 390 px of height, so that's the one place the deck scrolls, and the size test checks that nothing's left under the tab bar when it's scrolled to the bottom.

## Where things go

<img src="11-how-and-when.webp" width="250" alt="The How and when sheet with How far to go, When, Price and a new Who row with With kids"> <img src="12-about.webp" width="250" alt="The About sheet in the night look, with Look set to Night, how picks are chosen and what happens to your location"> <img src="13-pin-card.webp" width="250" alt="The Map tab at iPhone size with a pin's card open, matching the deck's card">

On 8 Dec the Look switch landed in the filter sheet under Price, which is a filter it isn't. That made me ask for the screen to grow on purpose, so now every kind of thing has a home, written down in DESIGN.md's "Where things go" (ADR-056). The How and when sheet is for what you want to find, and With kids moved off the front of the chip row into a Who row there. About, behind the round (i) by the title, is for how the app itself works: the Look switch with Auto, Day and Night (ADR-055), how picks are chosen and what happens to your location. My phone is always in dark mode, so under the old rule I never saw the day look at all. Auto goes by Perth's sun now, whatever the phone's set to. The Map tab's pin card used to be its own smaller design, and it's built from the deck card's pieces now, with the same Or by row, a pill Let's go and a round heart.

## Opening it from Sydney

<img src="14-far-away.webp" width="760" alt="A 1470 by 956 window opened from Sydney, starting on Northbridge with a line over the deck saying it's 3,290 km from Perth, and the map full of Northbridge's pins">

Until 12 Dec, anywhere more than 60 km from Perth got a card saying how far away it was with four suburbs to tap, and on a laptop the rest of the window was empty map. That's what a recruiter in Sydney would get from the link on my CV. Now it opens straight on Northbridge, and the line over the deck says why, "You're 3,290 km from Perth, so here's Northbridge.", so it's still clear the app knows where you are (ADR-061). Change picks another suburb. This shot is opened with `?at=` set to Sydney.
