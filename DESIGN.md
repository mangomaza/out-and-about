# Design

Out and About looks like a day at the pool: sky blue, pool teal, a coral swim ring and dark wet bark for the words. After sunset it turns into Pink Lake at night, plum and neon pink. It's one screen on a phone, mostly opened in the evening, so night comes on when the sun goes down as well as when the phone is in dark mode (ADR-030). The code side of the app is in [docs/design.md](docs/design.md). This file is how it looks, and the CSS in `src/index.css` uses these names, never raw values.

The colours came out of a palette generator rather than my head, after the first look turned out to be the cream, forest green and serif that AI tools keep making. It made 1,260 palettes from random hues and from pixels picked at random out of ten Perth photos, threw out the ones that failed contrast or looked like the usual AI defaults, and I picked these two from six brand boards (ADR-030).

## Colour

Every token is `light-dark(day, night)`. The page follows the phone's mode until the app has worked out the time, then `src/use-look.ts` sets `data-look="day"` or `"night"` on the page, which pins `color-scheme` and with it every colour. Every pair of text and background passes 4.5:1 in both looks, pressed cards included. The lowest is `--primary` on the sky blue page by day, at 4.80:1.

| Token               | Day         | Night       | Role                                                                 |
| ------------------- | ----------- | ----------- | -------------------------------------------------------------------- |
| `--paper`           | `#b5eaf5`   | `#2c0417`   | Page background and the browser bar (sky, plum)                      |
| `--card`            | `#ffffff`   | `#3e0a24`   | Pick cards, the problem card, the suburb picker, the heart's backing |
| `--card-pressed`    | `#dff5fa`   | `#521440`   | A card or outlined button while it's pressed                         |
| `--ink`             | `#220e0a`   | `#f7eeff`   | Text (wet bark, and a lavender white)                                |
| `--muted`           | `#2f5c66`   | `#d2bcd9`   | Details, the Apple Maps link, status messages, the footer            |
| `--line`            | `#8dd3e3`   | `#5e1b45`   | Card borders and the spinner's track                                 |
| `--primary`         | `#006a7a`   | `#fe65aa`   | Switches, links and focus rings (deep pool, lake pink)               |
| `--primary-pressed` | `#00515d`   | `#ff8cc0`   | The chosen side of a switch while pressed                            |
| `--on-primary`      | `#ffffff`   | `#2c0417`   | Text on `--primary`                                                  |
| `--accent`          | `#f9694f`   | `#fe65aa`   | The one thing to press, Shuffle (coral float, lake pink)             |
| `--accent-pressed`  | `#ff8a73`   | `#ff8cc0`   | Shuffle while pressed                                                |
| `--on-accent`       | `#220e0a`   | `#2c0417`   | Text on `--accent`                                                   |
| `--scrim`           | `#220e0a66` | `#00000099` | The dimmed page behind the suburb picker                             |
| `--kind-park`       | `#2e6b1f`   | `#a8e08f`   | Park label                                                           |
| `--kind-walk`       | `#7a4a0c`   | `#f0c27a`   | Walking trail label                                                  |
| `--kind-lookout`    | `#a33a1c`   | `#ff9b7a`   | Lookout label                                                        |
| `--kind-beach`      | `#0b5c8c`   | `#8fd0ff`   | Beach label                                                          |
| `--kind-food`       | `#9a3b22`   | `#ffae8a`   | Café, ice cream and bar labels                                       |
| `--kind-culture`    | `#6a3f99`   | `#d8b8ff`   | Museum and gallery labels                                            |
| `--kind-event`      | `#006a7a`   | `#fe65aa`   | Event labels (the same as `--primary`)                               |

The pool teal itself, `#0492a7`, only shows up in the scenes and the icon. As text on the sky it's 2.83:1, so `--primary` is a deeper pool that passes. Coral with white text would fail too, so Shuffle's words are wet bark.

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

| Token          | Size / line height | Weight                     | Used for                        |
| -------------- | ------------------ | -------------------------- | ------------------------------- |
| `--text-name`  | 30 / 1.1           | 900                        | "Out and About"                 |
| `--text-pick`  | 21 / 1.2           | 800                        | Place names                     |
| `--text-body`  | 17 / 1.5           | 400                        | Details, status messages        |
| `--text-ui`    | 17 / 1             | 700                        | Shuffle, Walk/Drive, Try again  |
| `--text-small` | 15 / 1.4           | 500                        | Apple Maps link, where and when |
| `--text-label` | 13 / 1.2           | 800, caps, 0.06em tracking | Kind labels (PARK, BEACH)       |
| `--text-foot`  | 13 / 1.5           | 400                        | Footer, credits, card's extras  |

Each token is a whole `font` shorthand, so a rule just says `font: var(--text-pick)`. 17 px is iOS's own body size, so nothing reads smaller than the rest of the phone.

## Spacing and shape

Spacing steps by 4: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 24, `--space-6` 32, `--space-7` 48. The page is `--page` (32rem) wide at most with `--gutter` (20 px) sides, plus the notch and home bar insets. Buttons and the Apple Maps link are at least `--tap` (44 px) tall.

Radius is `--radius-s` 8 px for small things like the Apple Maps link's focus ring, `--radius-m` 18 px for cards and buttons, and `--radius-pill` 999 px for the Walk/Drive switch. Cards sit flat on a 1 px `--line` border. The only shadow is `--shadow-float`, `0 6px 20px rgb(34 14 10 / 0.22)`, a wet bark shadow rather than grey, on Shuffle, the share button beside it and the suburb picker, because they float over the list.

## Components

**Where and when.** Under the title in `--text-small` and `--muted`, like "Northbridge · Fri 6:30 pm", or "Northbridge · This weekend". With a forecast it ends with the weather and drops the weekday, "Northbridge · 6:30 pm · 22° clear", and for This weekend the days' weather takes the place of "This weekend", "Northbridge · Sat 33° · Sun showers", so it has a chance of fitting beside Change at 375 px. Tonight is "Northbridge · Tonight · 24° clear", with the weather for when the evening starts. Once there are suburbs to pick from it's a button that opens Pick a spot, and a picked suburb shows its own name there.

**Switches.** Walk/Drive is a pill with a 1.5 px `--primary` border and a 2 px gap inside it. The chosen side fills with `--primary` as a smaller pill and its text turns `--on-primary`. Each side is 44 px tall with `--space-2` either side of its text. Now/Tonight/Weekend is the same pill with three sides, and Free only is a chip as tall as the pills, outlined when off and filled when on. The when pill and Free only are a pair, so on a phone they wrap together onto the row under Walk/Drive, and on one narrower than 375 px Free only goes on a third. Fitting them at 375 px is why the last side says Weekend rather than This weekend (VoiceOver still hears "This weekend" or "Next weekend"), why everything has `--space-2` rather than `--space-3` either side, and why Free only lost the small check it used to get when on, which made it 20 px wider. The row ends at 346 px, so there's 9 px to spare at 375 (ADR-023).

**Show.** A native `<select>` on the Walk/Drive row, to its right, styled as a chip like Free only: the same height, a 1.5 px `--primary` border, `--radius-pill`, `--text-ui` in `--primary`, with `--space-2` on the left and room on the right for a small drawn chevron. It's as wide as the option that's showing (`field-sizing: content`), so "All kinds" doesn't leave a gap where "Food & drink" would go. Outlined on All kinds, and filled with `--primary` and `--on-primary` text once it's on a group or Saved, so it's clear the picks are narrowed. Its label, "Show", is visually hidden. On an iPhone it opens the system's own picker, which is the point of it being a real select.

**Pick card.** A link that holds the picture, the kind label in its kind colour, the place name in `--text-pick` and the detail line in `--muted`. The picture is a 9:2 strip across the top with `object-fit: cover`, short enough that three cards and the top of a fourth fit above Shuffle on a 390 by 844 screen. It's the place's own photo when it has a good openly licensed one, and the drawn scene for its kind otherwise, and a photo that won't load swaps to the scene. The scene is decorative (`alt=""`), since the kind label already says what it is. The Apple Maps link sits on the label's row as a quiet `--muted` link. The mockups had it on the detail's row, but there it squeezed every detail with an opening time onto two lines, and the label's row always has room. The card is a grid whose link shares its columns through subgrid, so Apple Maps can sit beside the label without being inside the link. Share sits just before it, a button that looks like the same quiet link and opens the phone's share sheet with the place's name and the link the card itself opens, so a place sends its Google Maps search and an event its listing. It only shows where the browser has a share sheet (`navigator.share`). The two are packed with `--space-1` either side, so "Event · from $125" still fits beside them on a 375 px phone. On a 320 px one a long label goes onto two lines. A photo gets a one-line credit under the detail in `--text-foot` ("Photo: J Smith, CC BY-SA 4.0", the name linking to its Commons page and the licence to its deed), in a row of its own outside the card's link. A park or beach can have a facilities line straight under the detail, in `--text-foot` and `--muted` ("Playground · toilets · BBQ", only the first word capitalised), saying what's there (ADR-024). Unlike the after line and the credit it's inside the card's link, since it's about the place and has no link of its own, and it's one line with an ellipsis. With all three the order is detail, facilities, after line, credit. A park, walk, beach or lookout can have an after line just above where the credit goes, in `--text-foot` and `--muted` and outside the link the same way, saying where to go next ("After: Gelare, ice cream · 200 m · till 10 pm"), with the name as a link and the kind in `--kind-food`. It stays on one line, so a long name gets an ellipsis before the rest does (ADR-020). Opening times go at the end of the detail line ("open till 10 pm", or for Tonight "till 9 pm", "from 4 pm, till 2 am"), and an event's label carries its price ("EVENT · FREE", "EVENT · FROM $25", or just "EVENT" when it's not known). In the hour and a half before sunset, or for Tonight when the sun goes down in the evening, a beach's or a lookout's detail line ends with the sunset time ("sunset 7:12 pm"), since that's what it's there for. In the Saved view a place can be shut, and its detail line says so ("shut now, opens 7 am", "shut tonight", "shut this weekend").

**Save.** A heart at the top right of the card's picture, over the photo or scene. It's a 20 px drawn heart in `--primary` on a round `--card` backing 34 px across, so it reads on any photo in light and dark, and the whole 44 px square around it takes the tap. It's an outline when it's off and filled with `--primary` when it's on, and the backing shows `--card-pressed` while it's pressed. It sits beside the card's link in the grid, never inside it, so a tap saves without opening Maps.

**Shuffle.** Filled `--accent` with `--on-accent` text, 48 px tall, fixed to the bottom of the screen with `--shadow-float`. It shares a bar with the round's share button, `--space-2` apart, and takes whatever width the button leaves, so it's 294 px at 390 px wide.

**Share the round.** A square button to the right of Shuffle in the same bar, 48 by 48, on `--card` with a 1.5 px `--primary` border, `--radius-m` and `--shadow-float`, so it floats like Shuffle but reads as the quieter of the two. Inside is the iOS share glyph drawn in `--primary`, a 22 px open box with an arrow coming up out of it, with a 2 px round-capped stroke. Its label is "Share these picks". It shows `--card-pressed` while it's pressed. It stays on its own at the right of the bar when there's only one round and Shuffle goes, and it hides with Shuffle in the Saved view and on a shared round (ADR-022).

**Shared banner.** On a shared round's link, a `--card` box with a `--line` border and `--radius-m` sits under the where and when line, `--space-3` below it. "Picks shared with you" is its heading in `--text-pick`, with a `--muted` sentence under it when some have gone ("1 of these has finished.", "These picks have all finished.", or "1 of these isn't in today's listings." when it can't tell) and a Show picks near me button outlined like Try again. It's a region named by its heading, so VoiceOver's rotor finds it. With nothing left to show it's just the banner and the switches above the footer.

**Map.** The Map tab is one map filling the room between the header and the tab bar, drawn with MapLibre on OpenFreeMap's tiles (ADR-032). MapLibre can't read CSS variables, so its colours are hex values in `scripts/restyle-map.ts`, taken from the same palettes. By day the ground is a pale sky `#eef9fc`, water is `#8ed6ea`, parks and grass `#cdefdd`, roads white on a `#c9e3ec` edge and motorways a pale coral `#ffd3c9`. At night the ground is plum `#2c0417`, water a deep violet `#2a1450`, parks `#3b0e2b`, roads `#4f1534` and `#6e2149` and motorways `#b0397a`. Its labels are wet bark on a white halo by day and lavender on a plum halo at night, with water names in `#0b5c69` and `#b6a8f0`, all over 4 to 1 on their fill. They're all in Noto Sans Bold from OpenFreeMap's label server, since the map can't use the page's Gabarito without hosting its glyphs, and one font means one download for the labels. A pick is a ring like the icon's swim ring, a 5 px coral `#f9694f` ring round a 6 px white middle with a wet bark shadow 2 px under it by day, and a lake pink `#fe65aa` ring round a plum middle with a pink glow at night. The chosen one is bigger, an 8 px ring round a 9 px middle. You're a pool teal dot with a white ring and a faint halo, or lavender with a plum ring at night. Tapping a pin opens a card `--space-3` in from the sides, on `--card` with a `--line` border, `--radius-m` and `--shadow-float`: the kind label in its kind colour, the name in `--text-pick`, the detail line in `--muted`, then Let's go, 48 px tall and filled `--accent` like Shuffle, with a 48 px square Save beside it outlined in `--primary` with the card's heart. With nothing chosen the same spot has one line in `--text-foot` and `--muted` on a see-through `--card`, "Map tiles come from OpenFreeMap, which sees the area you're looking at." OpenFreeMap's credit sits centred under both on a small see-through `--card` pill and is never covered. "Loading the map..." sits in the middle until the first tiles are in. With no signal the tab is a Problem box saying "The map needs signal. Your picks are still on the Picks tab." with Try again, and in a browser without WebGL 2 it says "This browser can't draw the map. Your picks are still on the Picks tab." with no button, since trying again won't help. The pins are also a visually hidden list of buttons, "Russell Square, Park, 0.3 km · ~4 min walk", which shows as a `--card` panel over the top of the map once one of them has focus, and choosing one moves focus into the card, where Escape closes it.

**Status.** "Finding where you are..." sits in the middle in `--muted` under a small spinner, a `--line` ring with a `--primary` arc. With reduced motion turned on, the spinner stays still.

**Nothing to show.** One sentence in the middle in `--muted`, like "Nothing free within 2 km right now.", or "No free events within 2 km tonight." with a group chosen, and a button for each switch that would find something ("Try Drive", "Show all kinds", "Try this weekend", "Show paid ones too"), outlined like Try again and wrapping in a centred row. When no switch would help it says the app only covers Perth for now instead. An empty Saved view is the same sentence style with no buttons, "Nothing saved yet. Tap the heart on a card to keep it here.", or "2 saved picks aren't in today's listings." when they're only missing from today's data, which sits under the cards too when some do show.

**Problem.** A `--card` box with the sentence and a Try again button, outlined in `--primary` and transparent inside. When location's off or can't be found, a Pick a suburb button sits beside Try again, outlined the same, and the two wrap onto two rows if they don't fit.

**Pick a spot.** The where and when line as a button: the line as before, then "Change" and a small drawn chevron in `--primary`. Its tap area is `--tap` tall, from padding above and below the text, with negative margins so the text and everything under it stay where they were. When the line's too long for Change to fit beside it, Change goes onto a second row and the cards move down a line, while the first row stays put. It shows `--card-pressed` while it's pressed. Without suburbs in `places.json` it's plain text with no Change. It opens a native modal `<dialog>` near the top of the screen, so the phone's keyboard never covers the field. The dialog is a `--card` box with a `--line` border, `--radius-m` corners and `--shadow-float`, over a `--scrim` backdrop. The field's label, "Search a suburb", is its title in `--text-pick`, with a Close text button in `--primary` on the same row. The field is `--text-body`, since iOS zooms into any field under 16 px, on `--paper` with a 1.5 px `--line` border and a `--muted` placeholder. Under it is a list of 44 px rows split by `--line` rules, "Use my location" first in `--primary` and `--text-ui` with a small drawn arrow, then up to 8 suburbs in `--ink`. When nothing matches, one `--muted` sentence says so. Escape, Close or a tap on the dimmed page shuts it, and focus goes back to the line.

**Footer.** The credits, centred in `--text-foot` and `--muted`: OpenStreetMap contributors, the City of Perth's events under CC BY 4.0 and Wikimedia Commons for the photos, plus "Powered by Eventfinda" on a line of its own whenever `events.json` has one of its events. "Weather from Open-Meteo (CC BY 4.0)" goes on the end of the first line whenever `weather.json` loaded.

**Links.** `--primary`, underlined. The Apple Maps link is the one exception, in `--muted`, so it doesn't compete with the card.

**Focus.** Every link and button gets a 2 px `--primary` outline, 2 px out, on `:focus-visible`. A card's ring goes round the whole card. The heart's ring goes round its round backing instead of the square, with a band of `--card` either side of it so it shows up on a busy photo.

**Pressed.** A phone has no hover, so a card or outlined button shows `--card-pressed` while it's pressed and its picture darkens a touch, and a filled one shows `--primary-pressed` or `--accent-pressed`. By day a pressed card is a touch darker, and at night it goes a little lighter, the way iOS lists do after dark. iOS's own grey tap flash is turned off so the two don't fight.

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

At 9:2 the strip shows about half of a scene's height, so each kind has a `--scene-y` in `src/index.css` that moves the strip down to its subject: the fig's trunk and the sun for a park, the path for a walk, the skyline for a lookout, the pines and the ocean for a beach, the awning for a café, the cone for ice cream, the verandah for a bar, the pediment for a museum, the paintings for a gallery and the stalls for an event. Photos stay centred.

Each scene ships as two SVG files in `src/scenes/`, `park.svg` and `park-night.svg`, with the same shapes and a `<style>` holding one palette or the other. `src/Scene.tsx` imports them, so Vite gives them hashed names and the service worker keeps them, and picks the file from the app's look, since night also comes on after sunset, which no media query knows about (ADR-015, ADR-030). Each file is under 8 KB gzipped, and all twenty come to about 80 KB, of which a phone only shows the ten for its look.

The app icon is a coral and white swim ring floating between two dashed lane ropes on pool teal. It reads at 60 px on a home screen with no words, and nothing else on a phone looks like it. A home screen app only gets one icon for both looks, so it's the day colours on any wallpaper. It's `public/favicon.svg`, plus 180, 192 and 512 px PNGs and a 512 px maskable PNG, all on a solid square, since iOS turns transparent corners black. The ring sits well inside Android's maskable circle, so the maskable one is the same drawing. The PNGs were rendered from the SVG with resvg (`uv run --with resvg-py`) and committed.

The link preview, `public/og.png`, is 1200 by 630 on the day `--paper` with faint white lane lines: the icon, "Out and About" in Gabarito 900 and one line about it on the left, and the beach, park, lookout and event scenes in a two by two grid of white-edged cards on the right. It was made once from a small HTML page screenshotted in headless Chrome, and committed like the icons. `index.html` points the Open Graph tags at it, so a link sent in Messages or LinkedIn shows a card instead of a bare URL.

There are no emoji, no gradients and no icon font.
