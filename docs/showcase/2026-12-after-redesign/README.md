# Out and About in December 2026, after the redesign

This is the app later the same day, 7 December 2026, once the redesign was built. It's shot the same way as [the before set](../2026-12-before-redesign/README.md) so each screen has a pair. Every screen is the live site with real data. I took them in headless Chrome at iPhone size (390 by 844) with the location and clock faked, so most of them are Northbridge at 6:40 pm on Saturday 12 December again. Numbers 01 to 18 match the before shots (there's still no 10), and 19 to 35 are screens the old app didn't have. The reasons come from the redesign table in PLAN.md and the ADRs it points to.

## The video

[![A 72 second tour of the redesigned app, with a caption for each part](video-poster.webp)](out-and-about-dec-2026-redesign.mp4)

[Watch the 72 second tour](out-and-about-dec-2026-redesign.mp4). It swipes through the deck, picks a mood and turns With kids on and off, opens the How and when sheet, taps a pin on the Map tab, shares the Saved list and opens the link, then jumps to 8:30 pm for the night look on the deck and the map.

## Screens

### One pick at a time

<img src="01-home.webp" width="300" alt="The deck with Russell Square on top, a big photo, its facilities and an after line"> <img src="02-cards.webp" width="300" alt="The next card, James Parker Sushi & Sake, a restaurant with a drawn scene">

The old first screen was rows of pills and a list of four cards, and it read like a form (ADR-031). Now it's a deck with one big pick at a time. Swipe right to save, left to skip, or tap Let's go for directions. The deck is the same rounds laid end to end, so you still get a mix of kinds and nothing comes up twice. Russell Square is still first, but its photo is a 4:3 crop with a soft grade, one CSS layer that pulls the real colours a little towards the palette so one file works by day and at night. Skip it and James Parker Sushi & Sake comes up, a restaurant, which is one of the new kinds.

The line above the card, "A mix of kinds, closest first", says why the picks are in this order, and it only brings up the sunset, rain or heat when one of them actually put something on top (ADR-026). Russell Square's facilities went from "Playground" to "Playground · shade · drinking water" (ADR-033), and its after line now goes to a restaurant, since a restaurant can be one from 5 pm (ADR-034).

The colours are Sky pool, picked from a palette generator seeded with Perth photos, and everything's in Gabarito (ADR-030). I didn't want to pick colours out of my own head again, since that's how the first look ended up like everything else.

### Swiping

<img src="19-swipe-save.webp" width="300" alt="The card dragged right, tilted, with a SAVE stamp"> <img src="20-swipe-skip.webp" width="300" alt="The card dragged left, tilted the other way, with a SKIP stamp">

The card tilts as you drag it, up to 8°, and gets a Save or Skip stamp. Past a third of its width it flies off, and otherwise it springs back. It's pointer events and CSS variables with no library, so a drag never re-renders React (ADR-031). Every gesture has a button as well, Skip, Let's go and Save under the deck, and the arrow keys do the same.

### How and when

<img src="22-how-and-when.webp" width="300" alt="The How and when sheet with Walk or Drive, Now, Tonight or This weekend, and Free only"> <img src="03-drive.webp" width="300" alt="Drive, with Two Rivers Lookout and the sun going down at 7:16 pm"> <img src="04-free-only.webp" width="300" alt="Free only, with Russell Square on top">

The rows of switches went into a sheet behind one line under the title, "Walking · Now · Any price", so the deck gets the screen (ADR-031). What they do hasn't changed. Drive still widens the search from 2 km to 15 km, Two Rivers Lookout still moves up before sunset and says the sun goes down at 7:16 pm, and Free only still keeps the outdoor places and the free events.

### Picking a mood

<img src="05-events.webp" width="300" alt="What's on, with a free film night labelled Film and Free"> <img src="06-food-drink.webp" width="300" alt="A drink, with Northbridge Brewing Company"> <img src="21-with-kids.webp" width="300" alt="With kids at 10:30 am, with a kids' show at Scitech">

The kind select became a row of mood chips, All, Fresh air, Coffee, Sweet treat, A drink, Dinner, Culture and What's on, with With kids on the front. Visit Perth, Perth Spots and Perth Attractions don't really do near me, but they're better at letting you choose by mood (PLAN.md), so now a mood is one tap (ADR-031). Event cards also say what the event is, so the film night is "Film · Free" instead of "Event · Free" (ADR-026). With kids at 10:30 am finds a kids' show at Scitech. It keeps the zoo, markets and public art, and leaves out the cafés, bars and restaurants (ADR-034).

### Now, tonight or this weekend

<img src="16-tonight-from-afternoon.webp" width="300" alt="At 2:15 pm, Tonight shows James Parker opening from 5:30 pm"> <img src="07-weekend.webp" width="300" alt="This weekend, with Sunday's weather in the top line">

Same three as before, now in the sheet. At 2:15 pm Tonight shows James Parker "from 5:30 pm, till 10:30 pm", so you can plan the evening, and This weekend looks at Saturday and Sunday.

### Saving, the end of the deck and the empty screen

<img src="08-saved.webp" width="300" alt="The Saved tab, a compact list of four saved picks with Share list"> <img src="28-end-of-deck.webp" width="300" alt="The end card: That's all 3 ice cream shops within 2 km right now, with Try Drive, Show all kinds and Start again"> <img src="09-nothing-here.webp" width="300" alt="Dinner at noon: Dinner picks start at 5 pm, with Try tonight">

Saved is a tab now, a compact list instead of a page that was mostly empty space, and Share list sends the whole list as one link. Comparing four cards at once went with the old list, so "which of these?" in a group chat now means saving a few and sharing them (ADR-031). When the deck runs out, the end card says what it went through, with the ways to find more and Start again to bring back the ones you skipped (PLAN.md). The empty screen still only offers buttons that would find something. Dinner at noon used to say there were no restaurants, so now it says "Dinner picks start at 5 pm." and Try tonight is the button that finds them (PLAN.md).

### Picking a spot

<img src="11-suburb-picker.webp" width="300" alt="The suburb search with fre typed in"> <img src="12-fremantle.webp" width="300" alt="Fremantle, with Bathers Beach, its facilities and the water temperature">

The suburb search is the same, still opened from the top line. Bathers Beach in Fremantle shows two of the new beach lines, what's there ("Accessible toilets · shade · drinking water · showers") and the water temperature (ADR-028, ADR-033). The sea breeze time only shows for Now before 6 pm, so at 6:40 it's just the water.

### Sharing a round, and location off

<img src="13-shared-round.webp" width="300" alt="A friend's view of a shared list, with Picks shared with you and Show picks near me"> <img src="18-location-off.webp" width="300" alt="Location off, explaining how to turn it on, with Try again and Pick a suburb">

A shared link still opens as a list rather than a deck, since it's a short list someone picked (ADR-031). It comes from Share list on the Saved tab now. Location off works the same as before.

### Photos and drawings

<img src="23-commons-photo.webp" width="300" alt="Government House Gardens with a photo found on Wikimedia Commons"> <img src="24-drawn-scene.webp" width="300" alt="Spiral, a piece of public art, with the new public art scene">

Only 160 places had a photo on the morning of 7 Dec, all from Wikidata. The app now also searches Wikimedia Commons for freely licensed photos taken near each place, and nothing it finds ships until I've checked it by eye (ADR-029). Government House Gardens is one of those. After three checks that day, 295 of the 1,719 places have a photo (PLAN.md). The rest still get a drawn scene for their kind. The old ten were recoloured rather than redrawn, and the new kinds got new drawings in the same eight colours, like the public art one on Spiral (PLAN.md).

### Beaches, parks and walks

<img src="25-beach.webp" width="300" alt="Cottesloe Beach on a Wednesday morning, with its facilities, the water temperature and the sea breeze time"> <img src="26-park.webp" width="300" alt="Kings Park with playground, accessible toilets, BBQ, shade and drinking water"> <img src="27-walk.webp" width="300" alt="Lotterywest Federation Walkway, 0.8 km one way">

Those sites are also better at saying what a thing is (PLAN.md), so the cards say more. Cottesloe on a Wednesday morning has "Water 24° · sea breeze from about 11 am", from a forecast for four spots down the coast that's fetched at deploy time (ADR-028). Kings Park lists a playground, accessible toilets, BBQ, shade and drinking water, in that order so what you'd pick a park for comes first (ADR-033). Walks get their length and shape, so Lotterywest Federation Walkway is "0.8 km one way" (ADR-027).

### New kinds

<img src="31-market.webp" width="300" alt="Fremantle Markets under What's on, open till 6 pm"> <img src="32-zoo.webp" width="300" alt="Perth Zoo under Culture, open till 5 pm"> <img src="33-public-art.webp" width="300" alt="Spanda, a sculpture, with an after line to a café"> <img src="34-restaurant.webp" width="300" alt="Little Creatures in Fremantle at 7 pm under Dinner">

Markets, the zoo, public art and restaurants came in on 7 Dec (ADR-034). Markets go under What's on, since a market is on at set times like an event. The zoo goes under Culture and never gets an after line, since you're there for hours and there's food inside. Public art only ships if it's a sculpture, statue, mural or installation, which keeps the plaques out, and it does get an after line, because it's somewhere you'd walk to and then want a coffee, like Spanda and The Daily Board. Restaurants only show for Now from 5 pm, so a noon screen still gets cafés, and they have their own Dinner chip, since "where's dinner?" is the question at 6 pm.

### The Map tab

<img src="29-map-day.webp" width="300" alt="The Map tab around Fremantle in the morning, with the Fremantle Markets pin open"> <img src="30-map-night.webp" width="300" alt="The Map tab around Northbridge at 8:30 pm in the night look, with Russell Square's pin open">

A list can say how far away each pick is, but it can't show that three of them are on the same street or which side of the river they're on (ADR-032). The Map tab has the same picks as the deck, and the mood chips filter it too. Tapping a pin opens its card with Let's go, Train or bus and Save. It's MapLibre on OpenFreeMap's free tiles, restyled for both looks, and it only downloads the first time the tab opens, about 850 KB once, while the main JS only grows by about 1.8 KB. The tiles tell OpenFreeMap roughly where you're looking, so the tab says that, and the Picks tab still sends nothing.

### Night, dark mode and desktop

<img src="14-dark.webp" width="300" alt="The deck in dark mode, plum with lake pink"> <img src="15-dark-cards.webp" width="300" alt="The next card in dark mode, with the night version of the restaurant scene"> <img src="35-night.webp" width="300" alt="8:30 pm with the phone in light mode, already in the night look">

<img src="17-desktop.webp" width="640" alt="The app on a desktop browser at 2:15 pm, the deck in a column in the middle of the screen">

Night is Pink Lake neon, plum and lake pink, in dark mode and also after sunset in light mode, since that's when the app mostly gets opened (ADR-030). The 8:30 pm shot is a phone in light mode. At night the scenes get a lighter dusk plum sky so the trees and buildings don't disappear into the page. On a desktop it's still the phone layout in a column down the middle.

## What these shots showed up

Like last time, a few things only showed up while I was taking these. With kids leaves bars out of the deck, but the after line doesn't look at it, so Russell Square at 10:30 am with With kids on still offered Curate, a bar. Event names still come in capitals from the source ("FREE FESTIVE FLICKS FOR KIDS | ABOMINABLE"). The shared list says "0.0 km" for the film night, where a place that close says "here". When the after line's name gets cut short, its comma sits a space away from it, or wraps onto the next line on its own. And some Commons credits come through untidy, like "Sam Wilson (taken with Panasonic Lumix DMC-FT1)" on Little Creatures.
