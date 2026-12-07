# Design

Out and About looks like a day at the pool: sky blue, pool teal, a coral swim ring and dark wet bark for the words. After sunset it turns into Pink Lake at night, plum and neon pink. It's a deck of cards on a phone, mostly opened in the evening, so night comes on when the sun goes down as well as when the phone is in dark mode (ADR-030). The code side of the app is in [docs/design.md](docs/design.md). This file is how it looks, and the CSS in `src/index.css` uses these names, never raw values.

The colours came out of a palette generator rather than my head, after the first look turned out to be the cream, forest green and serif that AI tools keep making. It made 1,260 palettes from random hues and from pixels picked at random out of ten Perth photos, threw out the ones that failed contrast or looked like the usual AI defaults, and I picked these two from six brand boards (ADR-030).

## Colour

Every token is `light-dark(day, night)`. The page follows the phone's mode until the app has worked out the time, then `src/use-look.ts` sets `data-look="day"` or `"night"` on the page, which pins `color-scheme` and with it every colour. Every pair of text and background passes 4.5:1 in both looks, pressed cards included. The lowest is `--primary` on the sky blue page by day, at 4.80:1.

| Token               | Day         | Night       | Role                                                                   |
| ------------------- | ----------- | ----------- | ---------------------------------------------------------------------- |
| `--paper`           | `#b5eaf5`   | `#2c0417`   | Page background and the browser bar (sky, plum)                        |
| `--card`            | `#ffffff`   | `#3e0a24`   | Cards, the tab bar, the sheet, the suburb picker, the round buttons    |
| `--card-pressed`    | `#dff5fa`   | `#521440`   | A card or outlined button while it's pressed                           |
| `--ink`             | `#220e0a`   | `#f7eeff`   | Text (wet bark, and a lavender white)                                  |
| `--muted`           | `#2f5c66`   | `#d2bcd9`   | Details, the Apple Maps link, status messages, the footer              |
| `--line`            | `#8dd3e3`   | `#5e1b45`   | Card borders and the spinner's track                                   |
| `--primary`         | `#006a7a`   | `#fe65aa`   | Switches, chips, tabs, links and focus rings (deep pool, lake pink)    |
| `--primary-pressed` | `#00515d`   | `#ff8cc0`   | The chosen side of a switch while pressed                              |
| `--on-primary`      | `#ffffff`   | `#2c0417`   | Text on `--primary`                                                    |
| `--accent`          | `#f9694f`   | `#fe65aa`   | The one thing to press, Let's go, and the Save stamp and swim ring     |
| `--accent-pressed`  | `#ff8a73`   | `#ff8cc0`   | Let's go and Start again while pressed                                 |
| `--on-accent`       | `#220e0a`   | `#2c0417`   | Text on `--accent`                                                     |
| `--scrim`           | `#220e0a66` | `#00000099` | The dimmed page behind the suburb picker and the switch sheet          |
| `--stripe`          | `#ffffff`   | `#f7eeff`   | The stripes on the wordmark's swim ring                                |
| `--stamp-skip`      | `#006a7a`   | `#8fe3ec`   | The Skip stamp (deep pool, and a light pool where `--primary` is pink) |
| `--on-stamp-skip`   | `#ffffff`   | `#2c0417`   | Text on the Skip stamp                                                 |
| `--grade-tint`      | `#0492a799` | `#fe65aa99` | A photo's soft grade, in `soft-light` (pool teal, lake pink)           |
| `--grade-shade`     | none        | `#2c041759` | A photo's night shade, in `multiply` (plum)                            |
| `--kind-park`       | `#2e6b1f`   | `#a8e08f`   | Park label                                                             |
| `--kind-walk`       | `#7a4a0c`   | `#f0c27a`   | Walking trail label                                                    |
| `--kind-lookout`    | `#a33a1c`   | `#ff9b7a`   | Lookout label                                                          |
| `--kind-beach`      | `#0b5c8c`   | `#8fd0ff`   | Beach label                                                            |
| `--kind-food`       | `#9a3b22`   | `#ffae8a`   | Café, ice cream and bar labels                                         |
| `--kind-culture`    | `#6a3f99`   | `#d8b8ff`   | Museum and gallery labels                                              |
| `--kind-event`      | `#006a7a`   | `#fe65aa`   | Event labels (the same as `--primary`)                                 |

The pool teal itself, `#0492a7`, only shows up in the scenes and the icon. As text on the sky it's 2.83:1, so `--primary` is a deeper pool that passes. Coral with white text would fail too, so Let's go's words are wet bark.

A card gets `data-kind` with its kind, and the CSS turns that into `--kind`, which the label uses. There's no separate success, warning or error colour. The only problems the app shows are a missing location or a failed download, and those read better as a plain sentence with a Try again button than as a red box.

The scenes have their own small palette, so they could be traced to it exactly. These are class names inside the SVG files (`class="leaf"`), not CSS variables, since a page's variables can't reach into an image.

| Name    | Day       | Night     | Used for                      |
| ------- | --------- | --------- | ----------------------------- |
| `sky`   | `#b5eaf5` | `#521440` | Sky                           |
| `sun`   | `#f9694f` | `#fe65aa` | Sun, sunset glow, lit windows |
| `leaf`  | `#0492a7` | `#8a2b5e` | Trees and bush                |
| `grass` | `#7ed3e2` | `#6b1c4a` | Lawns and low scrub           |
| `earth` | `#f7a58f` | `#b17f5e` | Paths, banksia cones, walls   |
| `water` | `#3aa6cf` | `#8c7bd8` | Ocean, river                  |
| `sand`  | `#ffffff` | `#dfd6fd` | Sand, dunes, paths            |
| `ink`   | `#220e0a` | `#13000a` | Outlines and shadow shapes    |

The night sky in the scenes is lighter than the page's plum on purpose. On `#2c0417` the trunks, pines and buildings, which are all `ink`, vanished into it, and a dusk plum keeps their silhouettes.

## Typography

One family, **Gabarito**, a round, chunky geometric sans that suits a swim ring better than a serif did. It's a variable font, so every weight from 400 to 900 is in one 34 KB Latin file from Google Fonts in `src/fonts/`, with its SIL Open Font Licence next to it. `src/index.css` points at it with `font-display: swap`, so Vite gives it a hashed name, the service worker keeps it, and nothing asks Google for it. The phone's own font (`system-ui`) is the fallback while it loads.

| Token          | Size / line height | Weight                     | Used for                       |
| -------------- | ------------------ | -------------------------- | ------------------------------ |
| `--text-name`  | 30 / 1.1           | 900                        | "Out and About", the stamps    |
| `--text-pick`  | 21 / 1.2           | 800                        | Place names                    |
| `--text-body`  | 17 / 1.5           | 400                        | Details, status messages       |
| `--text-ui`    | 17 / 1             | 700                        | Let's go, Walk/Drive, chips    |
| `--text-small` | 15 / 1.4           | 500                        | Card links, where and when     |
| `--text-label` | 13 / 1.2           | 800, caps, 0.06em tracking | Kind labels (PARK, BEACH)      |
| `--text-foot`  | 13 / 1.5           | 400                        | Footer, credits, card's extras |

Each token is a whole `font` shorthand, so a rule just says `font: var(--text-pick)`. 17 px is iOS's own body size, so nothing reads smaller than the rest of the phone.

## Spacing and shape

Spacing steps by 4: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 24, `--space-6` 32, `--space-7` 48. The page is `--page` (32rem) wide at most with `--gutter` (20 px) sides, plus the notch and home bar insets. Every button and link is at least `--tap` (44 px) tall, except the links inside a sentence in the footer and the credits. The tab bar is `--tab-bar` tall (68 px) plus the home bar inset, and the page leaves that much room at the bottom.

The screen is a column the height of the phone: the header, then the deck taking whatever's left, then the tab bar. The deck is never shorter than 27rem, so on a short phone the page scrolls instead of the picture shrinking to nothing.

Radius is `--radius-s` 8 px for small things like the Apple Maps link's focus ring, `--radius-m` 18 px for cards and buttons, and `--radius-pill` 999 px for the switches, chips and Let's go. List cards sit flat on a 1 px `--line` border. The only shadow is `--shadow-float`, `0 6px 20px rgb(34 14 10 / 0.22)`, a wet bark shadow rather than grey, on the deck's cards, Let's go, the sheet and the suburb picker, because they float over the page.

Motion has three tokens. `--spring` is a `linear()` curve for a damped spring that goes about 9% past and settles, over `--spring-time` (550 ms), for a card going back after a short drag and the next card stepping up. `--fly-time` (260 ms) is a card flying off. With reduced motion there's none of it (ADR-031).

## Components

**Wordmark.** "Out and About" in `--text-name`, with the O drawn as the swim ring from `public/favicon.svg`: a small inline SVG, an `--accent` ring with four `--stripe` stripes, about the size of a capital O and sat on the baseline. The real words are still there for VoiceOver in a visually hidden span, and the drawn version is hidden from it. At night the ring goes lake pink with `--accent`.

**Where and when.** Under the title in `--text-small` and `--muted`, like "Northbridge · Fri 6:30 pm", or "Northbridge · This weekend". With a forecast it ends with the weather and drops the weekday, "Northbridge · 6:30 pm · 22° clear", and for This weekend the days' weather takes the place of "This weekend", "Northbridge · Sat 33° · Sun showers", so it has a chance of fitting beside Change at 375 px. Tonight is "Northbridge · Tonight · 24° clear", with the weather for when the evening starts. Once there are suburbs to pick from it's a button that opens Pick a spot, and a picked suburb shows its own name there. VoiceOver hears "22 degrees" where the screen says "22°", so the screen's words go in an `aria-hidden` span and the spoken ones in a visually hidden one, which keeps the button's name matching what's on it.

**Switch line.** One button under where and when that sums up the switches, "Walking · Now · Any price", in `--text-small` at 700 and `--primary`, with the same small chevron as Change. It has the same 44 px tap area as the line above, made from padding with negative margins, so its text sits where it would anyway. VoiceOver hears the parts with commas instead of dots.

**Switch sheet.** The switch line opens a native modal `<dialog>` that comes up from the bottom, full width up to `--page`, on `--card` with a `--line` border, top corners at `--radius-m` and `--shadow-float`, over `--scrim`. Its title is "How and when" in `--text-pick` with a Done text button in `--primary` on the same row. Under it are three labelled rows, each label in `--text-label` caps and `--muted`: "How far to go" with Walk/Drive, "When" with Now/Tonight/This weekend, and "Price" with a Free only chip. A change updates the deck behind the scrim straight away. Escape, Done or a tap on the scrim closes it, and focus goes back to the switch line.

**Switches.** Walk/Drive is a pill with a 1.5 px `--primary` border and a 2 px gap inside it. The chosen side fills with `--primary` as a smaller pill and its text turns `--on-primary`. Each side is 44 px tall with `--space-2` either side of its text. Now/Tonight/This weekend is the same pill with three sides. In the sheet there's room for "This weekend" or "Next weekend" in full, which the old row under the title never had.

**Chips.** Free only, the mood chips and With kids are all the same chip: 44 px tall, `--radius-pill`, a 1.5 px `--primary` border, `--text-ui` in `--primary` with `--space-3` either side. Off is outlined and on fills with `--primary` and `--on-primary`. They're toggle buttons with `aria-pressed`.

**Mood chips.** One row under the switch line that scrolls sideways, running out to the edges of the phone with no scrollbar: With kids, a thin `--line` divider, then All, Fresh air, Coffee, Sweet treat, A drink, Culture and What's on. With kids comes first so it's never off the end of the row, and the divider says it's a different sort of thing, a toggle on top of whichever mood is chosen. Exactly one mood is on at a time. The row is a group named "What you're after". It only shows on the Picks tab.

**Deck.** The Picks tab is one card at a time. The top card fills the room between the chips and the action row, and the next card sits behind it at 94% and `--space-3` lower, so its bottom edge peeks out. The top card has `--shadow-float`, and at night a faint `--primary` glow round it that slowly breathes between 20% and 50% opacity. Only the opacity animates, so it never repaints, and with reduced motion it holds still. Dragging it sideways tips it up to 8° the way it's going, and a stamp fades in over the top of the picture: "Save" on `--accent` with `--on-accent` going right, tipped -12°, and "Skip" on `--stamp-skip` with `--on-stamp-skip` going left, tipped 12°, both in `--text-name` caps. They're filled rather than outlined so they read on any photo. Let go past a third of the card's width and it flies off in `--fly-time`. Short of that it springs back with `--spring`. The deck takes `touch-action: pan-y`, so a mostly up-and-down drag still scrolls the page. Left and right arrows do Skip and Save when focus is in the deck. VoiceOver hears each new top card as "Kings Park, park. 3 of 23."

**Why this order.** One line over the deck, in `--text-foot` and `--muted`, like "A mix of kinds, closest first" or "Rain's likely, so outdoor spots go last" (ADR-026). It's for the round the top card came from, so it changes as the deck moves into the next round, and the deck sits `--space-2` under it. It's plain text with nothing to tap. The Saved tab and a shared link's list don't have it, since neither is ranked.

**Deck card.** The same card as a list's, stretched: the picture takes whatever height the words leave, usually about 60% of the card, and the kind label is a pill outlined in its kind colour with its Phosphor icon in front, like a coffee cup before "CAFÉ". The name is `--text-pick` at 26 px. Everything a list card has is still there, in the same order: Share and Apple Maps on the label's row, the detail line, what's on there, the walk, facilities and sea lines, Train or bus, the after line and the photo credit. The deck card isn't a link, since Let's go is, and a press doesn't darken it.

**Action row.** Under the deck, centred with `--space-4` between: Skip, an x in a 56 px round button outlined in 1.5 px `--primary` on `--card`; Let's go, a 56 px tall `--radius-pill` button up to 13rem wide, filled `--accent` with `--on-accent` words in `--text-ui` at 19 px, an arrow after them and `--shadow-float`; and Save, a heart in a round button like Skip that fills with `--accent` once it's saved. Let's go opens the same place the card would, Google Maps directions or an event's listing. Skip and Save fly the card off the same way a drag does.

**End of the deck.** An end card the same size as a card, on `--card` with a `--line` border: "That's all 23 within 2 km right now." in `--text-pick`, then a button for each switch that would bring up new cards (Try Drive, Try this weekend, Show paid ones too, Show all kinds), outlined like Try again, and Start again filled with `--accent`. Start again brings back what was skipped, in the same order, and only shows when there's something to bring back. The action row goes while it's up.

**Pick card.** In a list, like a shared link's, the card is a link that holds the picture, the kind label in its kind colour with its icon, the place name in `--text-pick` and the detail line in `--muted`. The picture is a 9:2 strip across the top with `object-fit: cover`. It's the place's own photo when it has a good openly licensed one, and the drawn scene for its kind otherwise, and a photo that won't load swaps to the scene. The scene is decorative (`alt=""`), since the kind label already says what it is. The heart sits over the top right of the picture (see Save). The Apple Maps link sits on the label's row as a quiet `--muted` link. The mockups had it on the detail's row, but there it squeezed every detail with an opening time onto two lines, and the label's row always has room. The card is a grid whose link shares its columns through subgrid, so Apple Maps can sit beside the label without being inside the link. Share sits just before it, a button that looks like the same quiet link and opens the phone's share sheet with the place's name and its link, a Google Maps search for a place and the listing for an event, never directions from where the sender was. It only shows where the browser has a share sheet (`navigator.share`). The two are packed with `--space-1` either side, so "Event · from $125" still fits beside them on a 375 px phone. The card and Apple Maps both open directions, walking or driving the way the switch says (ADR-007). Under the detail is Train or bus, a quieter link in `--text-small` at 700 and `--primary` with a small train in front, for transit directions in Google Maps. A photo gets a one-line credit at the bottom in `--text-foot` ("Photo: J Smith, CC BY-SA 4.0, colours changed", the name linking to its Commons page and the licence to its deed), in a row of its own outside the card's link. A park or beach can have a facilities line straight under the detail, in `--text-foot` and `--muted` ("Playground · toilets · BBQ", only the first word capitalised), saying what's there (ADR-024). Unlike the after line and the credit it's inside the card's link, since it's about the place and has no link of its own, and it's one line with an ellipsis. A walking trail's length goes in the same spot ("15 km loop", ADR-027), and a beach on the sea gets the water and when the sea breeze comes in on a second line just like it, under its facilities ("Water 23° · sea breeze from about 1 pm", ADR-028), each with its own ellipsis. Any place can have a line between the detail and the facilities saying what's on there, like "Comedy here tonight, 8 pm" (ADR-026), which looks and sits the same way as the facilities line. With everything the order is detail, what's on, facilities, Train or bus, after line, credit. A park, walk, beach or lookout can have an after line just above the credit, in `--text-foot` and `--muted` and outside the link the same way, saying where to go next ("After: Gelare, ice cream · 200 m · till 10 pm"), with the name as a link and the kind in `--kind-food`. It stays on one line, so a long name gets an ellipsis before the rest does (ADR-020). Opening times go at the end of the detail line ("open till 10 pm", or for Tonight "till 9 pm", "from 4 pm, till 2 am"), and an event's label carries its type and price ("LIVE MUSIC · FROM $25", "KIDS · FREE", or just "EVENT" when neither's known). Kids and food are one word, so at 390 px a label only goes onto two lines beside Share and Apple Maps with a price in cents, like "Live music · from $12.50". In the hour and a half before sunset, or for Tonight when the sun goes down in the evening, a beach's or a lookout's detail line ends with the sunset time ("sunset 7:12 pm"), since that's what it's there for.

**Save.** On a list card, a heart at the top right of the picture. It's a 20 px Phosphor heart in `--primary` on a round `--card` backing 34 px across, so it reads on any photo in light and dark, and the whole 44 px square around it takes the tap. It's Bold when it's off and Fill when it's on, and the backing shows `--card-pressed` while it's pressed. It sits beside the card's link in the grid, never inside it, so a tap saves without opening Maps. On the deck the heart is the round button in the action row instead.

**Tab bar.** Fixed to the bottom on `--card` with a `--line` rule along the top and the home bar inset under it. Picks (Phosphor cards) and Saved (a heart), each an icon over a `--text-label` word, in `--muted`, and the chosen one in `--primary` with its Fill icon. It's a real `tablist`, so VoiceOver says "tab, 1 of 2" and the arrow keys move between them. A third tab, like a Map, can go on the end without anything else changing. It's hidden on a shared link's page, which has nothing to switch to.

**Saved list.** The Saved tab's heading, "Saved" in `--text-pick`, with Share list as a `--primary` text button on its right, which sends the whole saved list as one link the same way a shared round works (ADR-022). Under it, a compact row per pick on `--card` with a `--line` border and `--radius-m`: a 64 px square picture with `--radius-s` corners, the name in `--text-ui` cut short with an ellipsis, the detail in `--text-small` and `--muted`, and a 44 px x to take it off. The row is a link to the same place the card would open. A row taken off dims to 45% and its x turns into Undo until the tab's opened again (ADR-021). A photo's credit goes under its row. A saved place can be shut, and its detail line says so ("shut now, opens 7 am", "shut tonight", "shut this weekend").

**Shared banner.** On a shared round's link, a `--card` box with a `--line` border and `--radius-m` sits under the where and when line, `--space-3` either side of it. "Picks shared with you" is its heading in `--text-pick`, with a `--muted` sentence under it when some have gone ("1 of these has finished.", "These picks have all finished.", or "1 of these isn't in today's listings." when it can't tell) and a Show picks near me button outlined like Try again. It's a region named by its heading, so VoiceOver's rotor finds it. The picks under it are a list of cards rather than a deck, since it's a short list someone chose. With nothing left to show it's just the banner and the switches above the footer.

**Map.** The Map tab is one map filling the room between the header and the tab bar, drawn with MapLibre on OpenFreeMap's tiles (ADR-032). MapLibre can't read CSS variables, so its colours are hex values in `scripts/restyle-map.ts`, taken from the same palettes. By day the ground is a pale sky `#eef9fc`, water is `#8ed6ea`, parks and grass `#cdefdd`, roads white on a `#c9e3ec` edge and motorways a pale coral `#ffd3c9`. At night the ground is plum `#2c0417`, water a deep violet `#2a1450`, parks `#3b0e2b`, roads `#4f1534` and `#6e2149` and motorways `#b0397a`. Its labels are wet bark on a white halo by day and lavender on a plum halo at night, with water names in `#0b5c69` and `#b6a8f0`, all over 4 to 1 on their fill. They're all in Noto Sans Bold from OpenFreeMap's label server, since the map can't use the page's Gabarito without hosting its glyphs, and one font means one download for the labels. A pick is a ring like the icon's swim ring, a 5 px coral `#f9694f` ring round a 6 px white middle with a wet bark shadow 2 px under it by day, and a lake pink `#fe65aa` ring round a plum middle with a pink glow at night. The chosen one is bigger, an 8 px ring round a 9 px middle. You're a pool teal dot with a white ring and a faint halo, or lavender with a plum ring at night. Tapping a pin opens a card `--space-3` in from the sides, on `--card` with a `--line` border, `--radius-m` and `--shadow-float`: the kind label in its kind colour, the name in `--text-pick`, the detail line in `--muted`, then Let's go, 48 px tall and filled `--accent` like Shuffle, with a 48 px square Save beside it outlined in `--primary` with the card's heart. With nothing chosen the same spot has one line in `--text-foot` and `--muted` on a see-through `--card`, "Map tiles come from OpenFreeMap, which sees the area you're looking at." OpenFreeMap's credit sits centred under both on a small see-through `--card` pill and is never covered. "Loading the map..." sits in the middle until the first tiles are in. With no signal the tab is a Problem box saying "The map needs signal. Your picks are still on the Picks tab." with Try again, and in a browser without WebGL 2 it says "This browser can't draw the map. Your picks are still on the Picks tab." with no button, since trying again won't help. The pins are also a visually hidden list of buttons, "Russell Square, Park, 0.3 km · ~4 min walk", which shows as a `--card` panel over the top of the map once one of them has focus, and choosing one moves focus into the card, where Escape closes it.

**Status.** "Finding where you are..." sits in the middle in `--muted` under a small spinner, a `--line` ring with a `--primary` arc. With reduced motion turned on, the spinner stays still.

**Nothing to show.** One sentence in the middle in `--muted`, like "Nothing free within 2 km right now.", or "No free museums or galleries for kids within 2 km tonight." with a mood chosen, and a button for each switch that would find something ("Try Drive", "Show all kinds", "Try this weekend", "Show paid ones too"), outlined like Try again and wrapping in a centred row. When no switch would help it says the app only covers Perth for now instead. An empty Saved tab is the same sentence style with no buttons, "Nothing saved yet. Tap the heart on a card to keep it here.", or "2 saved picks aren't in today's listings." when they're only missing from today's data, which sits under the rows too when some do show.

**Problem.** A `--card` box with the sentence and a Try again button, outlined in `--primary` and transparent inside. When location's off or can't be found, a Pick a suburb button sits beside Try again, outlined the same, and the two wrap onto two rows if they don't fit.

**Pick a spot.** The where and when line as a button: the line as before, then "Change" and a small drawn chevron in `--primary`. Its tap area is `--tap` tall, from padding above and below the text, with negative margins so the text and everything under it stay where they were. When the line's too long for Change to fit beside it, Change goes onto a second row and everything moves down a line, while the first row stays put. It shows `--card-pressed` while it's pressed. Without suburbs in `places.json` it's plain text with no Change. It opens a native modal `<dialog>` near the top of the screen, so the phone's keyboard never covers the field. The dialog is a `--card` box with a `--line` border, `--radius-m` corners and `--shadow-float`, over a `--scrim` backdrop. The field's label, "Search a suburb", is its title in `--text-pick`, with a Close text button in `--primary` on the same row. The field is `--text-body`, since iOS zooms into any field under 16 px, on `--paper` with a 1.5 px `--line` border and a `--muted` placeholder. Under it is a list of 44 px rows split by `--line` rules, "Use my location" first in `--primary` and `--text-ui` with a small drawn arrow, then up to 8 suburbs in `--ink`. When nothing matches, one `--muted` sentence says so. Escape, Close or a tap on the dimmed page shuts it, and focus goes back to the line.

**Footer.** The credits, centred in `--text-foot` and `--muted`: OpenStreetMap contributors, the City of Perth's events under CC BY 4.0 and Wikimedia Commons for the photos, plus "Powered by Eventfinda" on a line of its own whenever `events.json` has one of its events. "Weather from Open-Meteo (CC BY 4.0)" goes on the end of the first line whenever `weather.json` loaded. It's below the deck, so it's a scroll away.

**Icons.** Phosphor (MIT), Bold for everything and Fill for the chosen tab and a saved heart, copied as path data into `src/icons/Icon.tsx` with the licence next to it, so there's no package and no request. Each one draws in `currentColor`, so it takes the colour of the words beside it, and it's always next to words that say the same thing, so VoiceOver skips it. The kinds are a tree, a hiker, binoculars, a beach umbrella, a coffee cup, an ice cream, a beer stein, a bank for a museum, a framed picture for a gallery and a ticket for an event.

**Links.** `--primary`, underlined. Share and Apple Maps are the exception, in `--muted`, so they don't compete with the card, and Train or bus is `--primary` without the underline, since it has an icon and sits on its own line.

**Focus.** Every link and button gets a 2 px `--primary` outline, 2 px out, on `:focus-visible`. A card's ring goes round the whole card. The heart's ring goes round its round backing instead of the square, with a band of `--card` either side of it so it shows up on a busy photo. The tabs' ring sits inside the tab.

**Pressed.** A phone has no hover, so a list card or outlined button shows `--card-pressed` while it's pressed and a list card's picture darkens a touch, and a filled one shows `--primary-pressed` or `--accent-pressed`. By day a pressed card is a touch darker, and at night it goes a little lighter, the way iOS lists do after dark. iOS's own grey tap flash is turned off so the two don't fight.

## Imagery

Each card's picture is a real photo when the place has a good openly licensed one on Wikimedia Commons (ADR-011), and one of ten drawn scenes otherwise, one per kind. The scenes are flat, limited-palette drawings like a riso print or a linocut poster, and they look like Perth.

| Kind      | Scene                                        |
| --------- | -------------------------------------------- |
| `park`    | A big Moreton Bay fig over a lawn            |
| `walk`    | A sandy path through banksia and grass trees |
| `lookout` | The river and the city from a hill           |
| `beach`   | Norfolk pines and the Indian Ocean at sunset |
| `cafe`    | A corner café with a striped awning          |
| `dessert` | An ice cream cone on the beach promenade     |
| `museum`  | A sandstone heritage building                |
| `gallery` | Three paintings and a bench                  |
| `bar`     | An old corner pub with a verandah            |
| `event`   | An evening market under festoon lights       |

They started as ChatGPT images, then got traced to the eight scene colours and cleaned up by hand: the paper border cropped off, and the river's sandbar and the middle market stall moved from `sky` to `sand` so they stay light after dark. The README says so. For Sky pool and Pink Lake they weren't redrawn, only recoloured, since each file keeps its palette in one `<style>` block, so swapping eight colours restyles every shape (ADR-030).

On the deck the picture is taller than the 4:3 files and shows most of a scene. In a list's 9:2 strip it's about half of a scene's height, so each kind has a `--scene-y` in `src/index.css` that moves the picture down to its subject: the fig's trunk and the sun for a park, the path for a walk, the skyline for a lookout, the pines and the ocean for a beach, the awning for a café, the cone for ice cream, the verandah for a bar, the pediment for a museum, the paintings for a gallery and the stalls for an event. Photos stay centred.

Photos get a soft grade so they sit with the palette instead of fighting it, done in CSS so one file does both looks. By day it's `saturate(0.85) contrast(1.05)` and a `--grade-tint` pool teal layer in `soft-light` at 60%. At night it's `saturate(0.75) brightness(0.92)`, a `--grade-shade` plum layer in `multiply` at 35% and a lake pink `--grade-tint` in `soft-light` at 60%. The layers are the photo's `::before` and `::after`, so nothing's baked into the file. Scenes don't get it, since they're already drawn in the palette. Because it changes the photo, the credit says "colours changed", which CC BY and BY-SA ask for (ADR-031).

Each scene ships as two SVG files in `src/scenes/`, `park.svg` and `park-night.svg`, with the same shapes and a `<style>` holding one palette or the other. `src/Scene.tsx` imports them, so Vite gives them hashed names and the service worker keeps them, and picks the file from the app's look, since night also comes on after sunset, which no media query knows about (ADR-015, ADR-030). Each file is under 8 KB gzipped, and all twenty come to about 80 KB, of which a phone only shows the ten for its look.

The app icon is a coral and white swim ring floating between two dashed lane ropes on pool teal. It reads at 60 px on a home screen with no words, and nothing else on a phone looks like it. A home screen app only gets one icon for both looks, so it's the day colours on any wallpaper. It's `public/favicon.svg`, plus 180, 192 and 512 px PNGs and a 512 px maskable PNG, all on a solid square, since iOS turns transparent corners black. The ring sits well inside Android's maskable circle, so the maskable one is the same drawing. The PNGs were rendered from the SVG with resvg (`uv run --with resvg-py`) and committed.

The link preview, `public/og.png`, is 1200 by 630 on the day `--paper` with faint white lane lines: the icon, "Out and About" in Gabarito 900 and one line about it on the left, and the beach, park, lookout and event scenes in a two by two grid of white-edged cards on the right. It was made once from a small HTML page screenshotted in headless Chrome, and committed like the icons. `index.html` points the Open Graph tags at it, so a link sent in Messages or LinkedIn shows a card instead of a bare URL.

There are no emoji, no gradients and no icon font. The icons are Phosphor's, as inline SVG (see Icons).
