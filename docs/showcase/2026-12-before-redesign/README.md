# Out and About in December 2026, before the redesign

This is a record of the app on 7 December 2026, the day I decided to redesign it. It's for interviews, so I can show what the app did, why each part works the way it does, and why I changed the look. Every screen is the live site with real data. I took them in headless Chrome at iPhone size (390 by 844) with the location and clock faked, so most of them are Northbridge at 6:40 pm on Saturday 12 December.

## The video

[![A 69 second tour of the app, with a caption for each feature](video-poster.webp)](out-and-about-dec-2026.mp4)

[Watch the 69 second tour](out-and-about-dec-2026.mp4). It goes through the picks, Make a night of it, Walk and Drive, Now, Tonight and This weekend, the kind filter, Free only, saving, picking a suburb, sharing a round and dark mode. Each one gets a caption about why it's there.

## Screens

### Picks near you

<img src="01-home.webp" width="300" alt="The home screen with Russell Square, Northbridge Brewing Company and a free film night"> <img src="02-cards.webp" width="300" alt="Further down: a free event, The Commonage walking trail and the credits">

The app answers one question, what can we do near here right now, so it opens straight onto four picks within a walk. They're ranked on the phone from a static JSON file, so there's no server and your location never leaves the phone (ADR-001). Each round goes through four groups (outdoors, food and drink, culture, events), so you get a mix instead of four parks (ADR-013), and Shuffle never repeats a place until it wraps around (ADR-008).

The line under the title has the suburb, the time and the weather. The forecast comes from Open-Meteo at deploy time for five fixed spots, so the phone never asks a weather API where it is (ADR-019). Russell Square shows three more things. Its photo is from Wikimedia Commons with the photographer and licence credited (ADR-011). Its facilities line comes from matching OpenStreetMap playgrounds and toilets to the park (ADR-024). And "After: An Sibin, bar, 250 m, till 1 am" is Make a night of it, the nearest place that's open for the hour after (ADR-020). Places without a photo get a drawn scene for their kind (ADR-015).

### Walk or drive, and free only

<img src="03-drive.webp" width="300" alt="Drive mode with Two Rivers Lookout and Shelley Beach showing sunset at 7:16 pm"> <img src="04-free-only.webp" width="300" alt="Free only, with parks and free events">

Drive widens the search from 2 km to 15 km. Times are straight-line distance times 1.3 at walking or driving speed, which is free, instant and private, and wrong across the river (ADR-006). In the 90 minutes before sunset, beaches and lookouts move up and their cards say when the sun goes down, worked out on the phone with NOAA's equations (ADR-017). Free only keeps the outdoor places and the events whose source says they're free.

### Choosing a kind

<img src="05-events.webp" width="300" alt="The kind filter set to Events"> <img src="06-food-drink.webp" width="300" alt="The kind filter set to Food and drink, with bars and a café">

One native select styled as a chip, so an iPhone opens its own picker and it doesn't cost the screen a row (ADR-021). Events come from four sources, the City of Perth's permits, Eventfinda, Visit Perth's event pages and the City of Fremantle. A scheduled GitHub Action builds them four times a day, and the API login lives in Actions secrets, so even the source with a login doesn't need a backend (ADR-014, ADR-018, ADR-025). Cafés and bars only show when OpenStreetMap has their hours, read into a weekly timetable at deploy (ADR-012).

### Now, tonight or this weekend

<img src="16-tonight-from-afternoon.webp" width="300" alt="At 2:15 pm, Tonight shows what's open from 6 pm"> <img src="07-weekend.webp" width="300" alt="This weekend, with Saturday and Sunday hours on each card">

The app always opens on Now, because opening on last night's choice would hide what's open right now. Tonight covers 6 pm to midnight, so at 2:15 pm you can plan the evening (ADR-023). This weekend checks Saturday and Sunday, and the weather line gives both days.

### Saving, and the empty screen

<img src="08-saved.webp" width="300" alt="The Saved view with Russell Square"> <img src="09-nothing-here.webp" width="300" alt="No museums open within 2 km, with buttons to show all kinds or try this weekend">

Saved picks are ids in localStorage, with no accounts, looked up in today's data so the hours are never stale (ADR-021). When nothing matches, the empty screen tries each switch on its own and only offers the ones that would find something, so a button never leads to another empty screen.

### Picking a spot

<img src="11-suburb-picker.webp" width="300" alt="The suburb search with fre typed in, showing Fremantle and nearby suburbs"> <img src="12-fremantle.webp" width="300" alt="Picks around Fremantle with Bathers Beach first">

Tapping the line under the title searches 337 Perth suburbs. The points ship in the places file, so the search runs on the phone and no geocoder sees what you type (ADR-016). This is also the way out when location is off.

### Sharing a round, and location off

<img src="13-shared-round.webp" width="300" alt="A friend's view of a shared round, with Picks shared with you and a Show picks near me button"> <img src="18-location-off.webp" width="300" alt="Location off, explaining how to turn it on, with Try again and Pick a suburb">

The share button sends one link that opens the same four picks on a friend's phone. My first version shared the four picks on screen, and since the ranking is the same on every phone, those four could pin the sender down to about 100 m. Now the link's picks are ranked again from the suburb's centre, so it only gives away the suburb (ADR-022). Location off explains exactly where the setting is on an iPhone and offers a suburb instead of a dead end.

### Dark mode and desktop

<img src="14-dark.webp" width="300" alt="The home screen in dark mode"> <img src="15-dark-cards.webp" width="300" alt="Dark mode further down, with night versions of the drawn scenes">

<img src="17-desktop.webp" width="640" alt="The app on a desktop browser, a single column in the middle of the screen">

Dark mode follows the phone. Each scene is a light and a dark SVG picked by `<picture>`, because WebKit ignores dark mode inside an SVG in an `<img>` (ADR-015). On a desktop it's the phone layout in a centred column.

## Why it's getting a redesign

It works, but it doesn't look like something you'd want to open. Next to Visit Perth and Perth Spots it reads like a form. Four rows of pills take the top 180 px before you see a single place, the cards are small, and every card has the same layout whatever it is. Some things only showed up in these screenshots. Event names arrive in capitals from the source ("FREE FESTIVE FLICKS FOR KIDS"), the saved view is mostly empty space, and on a desktop it's a narrow strip.

The new direction is a swipe deck with one big pick at a time, a map tab and a saved tab. Its colours came out of a random palette generator seeded from Perth photos, filtered for contrast and for the colour schemes AI tools keep making. Sky pool is the day look and Pink Lake neon is the night look. The plan is in PLAN.md, and the same shots taken again afterwards are in [2026-12-after-redesign](../2026-12-after-redesign/README.md).
