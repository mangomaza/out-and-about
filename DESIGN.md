# Design

Out and About looks like a field guide: warm paper, forest green, place names set like a park sign, and a small drawn scene for each kind of place. It's one screen on a phone, mostly opened in the evening, so it follows the phone into dark mode, which reads as the same field guide after sunset. The code side of the app is in [docs/design.md](docs/design.md). This file is how it looks, and the CSS in `src/index.css` uses these names, never raw values.

## Colour

Every pair of text and background passes 4.5:1 in both modes, pressed cards included. The lowest is lookout orange on a pressed card in light mode, at 4.91:1, and on plain paper it's 5.27:1.

| Token               | Light       | Dark        | Role                                                      |
| ------------------- | ----------- | ----------- | --------------------------------------------------------- |
| `--paper`           | `#f6f4ee`   | `#131915`   | Page background, text on primary, and the theme colour    |
| `--card`            | `#fffdf8`   | `#1b231e`   | Pick cards, the problem card and the suburb picker        |
| `--card-pressed`    | `#f0ece2`   | `#26302a`   | A card or outlined button while it's pressed              |
| `--ink`             | `#1f2a24`   | `#e7ebe4`   | Text                                                      |
| `--muted`           | `#5b665f`   | `#a6b0a9`   | Details, the Apple Maps link, status messages, the footer |
| `--line`            | `#e2ddd0`   | `#2c3730`   | Card borders and the spinner's track                      |
| `--primary`         | `#2f6b4f`   | `#86c9a5`   | Shuffle, the Walk/Drive switch, links and focus rings     |
| `--primary-pressed` | `#25573f`   | `#6fb38e`   | Shuffle and the chosen side of a switch while pressed     |
| `--scrim`           | `#1f2a2466` | `#00000099` | The dimmed page behind the suburb picker                  |
| `--kind-park`       | `#3b6a2c`   | `#a3cf88`   | Park label                                                |
| `--kind-walk`       | `#875812`   | `#dfb15c`   | Walking trail label                                       |
| `--kind-lookout`    | `#ad4420`   | `#f0946c`   | Lookout label                                             |
| `--kind-beach`      | `#1d5d84`   | `#80bfe4`   | Beach label                                               |
| `--kind-food`       | `#8a4b2a`   | `#e3a27f`   | Café, ice cream and bar labels                            |
| `--kind-culture`    | `#6b4a8a`   | `#c3a6e3`   | Museum and gallery labels                                 |
| `--kind-event`      | `#2f6b4f`   | `#86c9a5`   | Event labels (the same as `--primary`)                    |

A card gets `data-kind` with its kind, and the CSS turns that into `--kind`, which the label uses. There's no separate success, warning or error colour. The only problems the app shows are a missing location or a failed download, and those read better as a plain sentence with a Try again button than as a red box.

The scenes have their own small palette, so they could be traced to it exactly. These are class names inside the SVG files (`class="leaf"`), not CSS variables, since a page's variables can't reach into an image.

| Name    | Light     | Dark      | Used for                     |
| ------- | --------- | --------- | ---------------------------- |
| `sky`   | `#f3e6c8` | `#22302a` | Sky                          |
| `sun`   | `#e9a15c` | `#e8a868` | Sun, sunset glow             |
| `leaf`  | `#3b6a2c` | `#5f8f4c` | Trees and bush               |
| `grass` | `#8fae5a` | `#3f5f35` | Lawns and low scrub          |
| `earth` | `#b98340` | `#8f6a36` | Paths, banksia cones, trunks |
| `water` | `#3f7ea6` | `#355f7c` | Ocean, river                 |
| `sand`  | `#ead3a2` | `#6d5e43` | Sand, dunes                  |
| `ink`   | `#1f2a24` | `#0d120f` | Outlines and shadow shapes   |

## Typography

Two families. Place names and the app's name use **Young Serif**, a sturdy Clarendon-style serif that looks like a park sign. It's one weight, a Latin subset from Google Fonts in `src/fonts/` with its SIL Open Font Licence next to it. `src/index.css` points at it with `font-display: swap`, so Vite gives it a hashed name, the service worker keeps it, and nothing asks Google for it. Everything else is the phone's own font (`system-ui`, so SF Pro on an iPhone), which needs no download and matches the keyboard and the share sheet.

| Token          | Size / line height | Family and weight                    | Used for                        |
| -------------- | ------------------ | ------------------------------------ | ------------------------------- |
| `--text-name`  | 28 / 1.15          | Young Serif                          | "Out and About"                 |
| `--text-pick`  | 20 / 1.25          | Young Serif                          | Place names                     |
| `--text-body`  | 17 / 1.5           | system-ui 400                        | Details, status messages        |
| `--text-ui`    | 17 / 1             | system-ui 600                        | Shuffle, Walk/Drive, Try again  |
| `--text-small` | 15 / 1.4           | system-ui 500                        | Apple Maps link, where and when |
| `--text-label` | 13 / 1.2           | system-ui 700, caps, 0.06em tracking | Kind labels (PARK, BEACH)       |
| `--text-foot`  | 13 / 1.5           | system-ui 400                        | Footer, credits, card's extras  |

Each token is a whole `font` shorthand, so a rule just says `font: var(--text-pick)`. 17 px is iOS's own body size, so nothing reads smaller than the rest of the phone.

## Spacing and shape

Spacing steps by 4: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 24, `--space-6` 32, `--space-7` 48. The page is `--page` (32rem) wide at most with `--gutter` (20 px) sides, plus the notch and home bar insets. Buttons and the Apple Maps link are at least `--tap` (44 px) tall.

Radius is `--radius-s` 8 px for small things like the Apple Maps link's focus ring, `--radius-m` 14 px for cards and buttons, and `--radius-pill` 999 px for the Walk/Drive switch. Cards sit flat on a 1 px `--line` border. The only shadow is `--shadow-float`, `0 6px 20px rgb(0 0 0 / 0.2)`, on Shuffle, the share button beside it and the suburb picker, because they float over the list.

## Components

**Where and when.** Under the title in `--text-small` and `--muted`, like "Northbridge · Fri 6:30 pm", or "Northbridge · This weekend". With a forecast it ends with the weather and drops the weekday, "Northbridge · 6:30 pm · 22° clear", and for This weekend the days' weather takes the place of "This weekend", "Northbridge · Sat 33° · Sun showers", so it has a chance of fitting beside Change at 375 px. Tonight is "Northbridge · Tonight · 24° clear", with the weather for when the evening starts. Once there are suburbs to pick from it's a button that opens Pick a spot, and a picked suburb shows its own name there.

**Switches.** Walk/Drive is a pill with a 1.5 px `--primary` border and a 2 px gap inside it. The chosen side fills with `--primary` as a smaller pill and its text turns `--paper`. Each side is 44 px tall with `--space-2` either side of its text. Now/Tonight/Weekend is the same pill with three sides, and Free only is a chip as tall as the pills, outlined when off and filled when on. The when pill and Free only are a pair, so on a phone they wrap together onto the row under Walk/Drive, and on one narrower than 375 px Free only goes on a third. Fitting them at 375 px is why the last side says Weekend rather than This weekend (VoiceOver still hears "This weekend" or "Next weekend"), why everything has `--space-2` rather than `--space-3` either side, and why Free only lost the small check it used to get when on, which made it 20 px wider. The row ends at 346 px, so there's 9 px to spare at 375 (ADR-023).

**Show.** A native `<select>` on the Walk/Drive row, to its right, styled as a chip like Free only: the same height, a 1.5 px `--primary` border, `--radius-pill`, `--text-ui` in `--primary`, with `--space-2` on the left and room on the right for a small drawn chevron. It's as wide as the option that's showing (`field-sizing: content`), so "All kinds" doesn't leave a gap where "Food & drink" would go. Outlined on All kinds, and filled with `--primary` and `--paper` text once it's on a group or Saved, so it's clear the picks are narrowed. Its label, "Show", is visually hidden. On an iPhone it opens the system's own picker, which is the point of it being a real select.

**Why this order.** One line between the switches and the first card, in `--text-foot` and `--muted`, like "A mix of kinds, closest first" or "Rain's likely, so outdoor spots go last" (ADR-026). It's `--space-3` under the switches and the cards sit `--space-2` under it, so it only pushes them down about 24 px. It's there on every round of the usual picks so the cards don't jump when it comes and goes, and it's plain text with nothing to tap. The Saved view and a shared round don't have it, since neither is ranked.

**Pick card.** A link that holds the picture, the kind label in its kind colour, the place name in the serif and the detail line in `--muted`. The picture is a 9:2 strip across the top with `object-fit: cover`, short enough that three cards and the top of a fourth fit above Shuffle on a 390 by 844 screen. It's the place's own photo when it has a good openly licensed one, and the drawn scene for its kind otherwise, and a photo that won't load swaps to the scene. The scene is decorative (`alt=""`), since the kind label already says what it is. The Apple Maps link sits on the label's row as a quiet `--muted` link. The mockups had it on the detail's row, but there it squeezed every detail with an opening time onto two lines, and the label's row always has room. The card is a grid whose link shares its columns through subgrid, so Apple Maps can sit beside the label without being inside the link. Share sits just before it, a button that looks like the same quiet link and opens the phone's share sheet with the place's name and the link the card itself opens, so a place sends its Google Maps search and an event its listing. It only shows where the browser has a share sheet (`navigator.share`). The two are packed with `--space-1` either side, so "Event · from $125" still fits beside them on a 375 px phone. On a 320 px one a long label goes onto two lines. A photo gets a one-line credit under the detail in `--text-foot` ("Photo: J Smith, CC BY-SA 4.0", the name linking to its Commons page and the licence to its deed), in a row of its own outside the card's link. A park or beach can have a facilities line straight under the detail, in `--text-foot` and `--muted` ("Playground · toilets · BBQ", only the first word capitalised), saying what's there (ADR-024). Unlike the after line and the credit it's inside the card's link, since it's about the place and has no link of its own, and it's one line with an ellipsis. Any place can have a line between the detail and the facilities saying what's on there, like "Comedy here tonight, 8 pm" (ADR-026), which looks and sits the same way as the facilities line. With all four the order is detail, what's on, facilities, after line, credit. A park, walk, beach or lookout can have an after line just above where the credit goes, in `--text-foot` and `--muted` and outside the link the same way, saying where to go next ("After: Gelare, ice cream · 200 m · till 10 pm"), with the name as a link and the kind in `--kind-food`. It stays on one line, so a long name gets an ellipsis before the rest does (ADR-020). Opening times go at the end of the detail line ("open till 10 pm", or for Tonight "till 9 pm", "from 4 pm, till 2 am"), and an event's label carries its type and price ("MUSIC · FROM $25", "KIDS · FREE", or just "EVENT" when neither's known). The types are one word where they can be, so the label stays on one line beside Share and Apple Maps at 390 px. In the hour and a half before sunset, or for Tonight when the sun goes down in the evening, a beach's or a lookout's detail line ends with the sunset time ("sunset 7:12 pm"), since that's what it's there for. In the Saved view a place can be shut, and its detail line says so ("shut now, opens 7 am", "shut tonight", "shut this weekend").

**Save.** A heart at the top right of the card's picture, over the photo or scene. It's a 20 px drawn heart in `--primary` on a round `--paper` backing 34 px across, so it reads on any photo in light and dark, and the whole 44 px square around it takes the tap. It's an outline when it's off and filled with `--primary` when it's on, and the backing shows `--card-pressed` while it's pressed. It sits beside the card's link in the grid, never inside it, so a tap saves without opening Maps.

**Shuffle.** Filled `--primary` with `--paper` text, 48 px tall, fixed to the bottom of the screen with `--shadow-float`. It shares a bar with the round's share button, `--space-2` apart, and takes whatever width the button leaves, so it's 294 px at 390 px wide.

**Share the round.** A square button to the right of Shuffle in the same bar, 48 by 48, on `--card` with a 1.5 px `--primary` border, `--radius-m` and `--shadow-float`, so it floats like Shuffle but reads as the quieter of the two. Inside is the iOS share glyph drawn in `--primary`, a 22 px open box with an arrow coming up out of it, with a 2 px round-capped stroke. Its label is "Share these picks". It shows `--card-pressed` while it's pressed. It stays on its own at the right of the bar when there's only one round and Shuffle goes, and it hides with Shuffle in the Saved view and on a shared round (ADR-022).

**Shared banner.** On a shared round's link, a `--card` box with a `--line` border and `--radius-m` sits under the where and when line, `--space-3` below it. "Picks shared with you" is its heading in `--text-pick`, with a `--muted` sentence under it when some have gone ("1 of these has finished.", "These picks have all finished.", or "1 of these isn't in today's listings." when it can't tell) and a Show picks near me button outlined like Try again. It's a region named by its heading, so VoiceOver's rotor finds it. With nothing left to show it's just the banner and the switches above the footer.

**Status.** "Finding where you are..." sits in the middle in `--muted` under a small spinner, a `--line` ring with a `--primary` arc. With reduced motion turned on, the spinner stays still.

**Nothing to show.** One sentence in the middle in `--muted`, like "Nothing free within 2 km right now.", or "No free events within 2 km tonight." with a group chosen, and a button for each switch that would find something ("Try Drive", "Show all kinds", "Try this weekend", "Show paid ones too"), outlined like Try again and wrapping in a centred row. When no switch would help it says the app only covers Perth for now instead. An empty Saved view is the same sentence style with no buttons, "Nothing saved yet. Tap the heart on a card to keep it here.", or "2 saved picks aren't in today's listings." when they're only missing from today's data, which sits under the cards too when some do show.

**Problem.** A `--card` box with the sentence and a Try again button, outlined in `--primary` and transparent inside. When location's off or can't be found, a Pick a suburb button sits beside Try again, outlined the same, and the two wrap onto two rows if they don't fit.

**Pick a spot.** The where and when line as a button: the line as before, then "Change" and a small drawn chevron in `--primary`. Its tap area is `--tap` tall, from padding above and below the text, with negative margins so the text and everything under it stay where they were. When the line's too long for Change to fit beside it, Change goes onto a second row and the cards move down a line, while the first row stays put. It shows `--card-pressed` while it's pressed. Without suburbs in `places.json` it's plain text with no Change. It opens a native modal `<dialog>` near the top of the screen, so the phone's keyboard never covers the field. The dialog is a `--card` box with a `--line` border, `--radius-m` corners and `--shadow-float`, over a `--scrim` backdrop. The field's label, "Search a suburb", is its title in `--text-pick`, with a Close text button in `--primary` on the same row. The field is `--text-body`, since iOS zooms into any field under 16 px, on `--paper` with a 1.5 px `--line` border and a `--muted` placeholder. Under it is a list of 44 px rows split by `--line` rules, "Use my location" first in `--primary` and `--text-ui` with a small drawn arrow, then up to 8 suburbs in `--ink`. When nothing matches, one `--muted` sentence says so. Escape, Close or a tap on the dimmed page shuts it, and focus goes back to the line.

**Footer.** The credits, centred in `--text-foot` and `--muted`: OpenStreetMap contributors, the City of Perth's events under CC BY 4.0 and Wikimedia Commons for the photos, plus "Powered by Eventfinda" on a line of its own whenever `events.json` has one of its events. "Weather from Open-Meteo (CC BY 4.0)" goes on the end of the first line whenever `weather.json` loaded.

**Links.** `--primary`, underlined. The Apple Maps link is the one exception, in `--muted`, so it doesn't compete with the card.

**Focus.** Every link and button gets a 2 px `--primary` outline, 2 px out, on `:focus-visible`. A card's ring goes round the whole card. The heart's ring goes round its round backing instead of the square, with a band of `--paper` either side of it so it shows up on a busy photo.

**Pressed.** A phone has no hover, so a card or outlined button shows `--card-pressed` while it's pressed and its picture darkens a touch, and a filled one shows `--primary-pressed`. In light mode that's darker, and in dark mode a pressed card goes a little lighter, the way iOS lists do after dark. iOS's own grey tap flash is turned off so the two don't fight.

## Imagery

Each card's picture is a real photo when the place has a good openly licensed one on Wikimedia Commons (ADR-011), and one of ten drawn scenes otherwise, one per kind. The scenes are flat, limited-palette drawings like a field guide plate or a linocut, and they look like Perth.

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

They started as ChatGPT images, then got traced to the eight scene colours and cleaned up by hand: the paper border cropped off, and the river's sandbar and the middle market stall moved from `sky` to `sand` so they stay light after dark. The README says so.

At 9:2 the strip shows about half of a scene's height, so each kind has a `--scene-y` in `src/index.css` that moves the strip down to its subject: the fig's trunk and the sun for a park, the path for a walk, the skyline for a lookout, the pines and the ocean for a beach, the awning for a café, the cone for ice cream, the verandah for a bar, the pediment for a museum, the paintings for a gallery and the stalls for an event. Photos stay centred.

Each scene ships as two SVG files in `src/scenes/`, `park.svg` and `park-dark.svg`, with the same shapes and a `<style>` holding one palette or the other. `src/Scene.tsx` imports them, so Vite gives them hashed names and the service worker keeps them, and shows them with `<picture>`, whose dark `<source>` has `media="(prefers-color-scheme: dark)"`. One file with a dark media query inside would be half the bytes, but Safari doesn't reliably apply it to an SVG shown with `<img>` (ADR-015). Each file is under 8 KB gzipped, and all twenty come to about 80 KB, of which a phone only shows the ten for its mode.

The app icon is drawn from the same palette and style: a Norfolk Island pine against a low sun, on cream with a green hill. It's `public/favicon.svg`, plus 180, 192 and 512 px PNGs and a 512 px maskable PNG with the pine and sun pulled in a little, all on a solid square, since iOS turns transparent corners black. The PNGs were rendered once from the SVG with resvg (`uv run --with resvg-py`) and committed.

The link preview, `public/og.png`, is 1200 by 630 on `--paper`: the icon, "Out and About" and one line about it in Young Serif on the left, and the beach, park, lookout and event scenes in a two by two grid of rounded cards on the right. It was made once with Pillow and resvg from the icon, the font and the scenes, and committed like the icons. `index.html` points the Open Graph tags at it, so a link sent in Messages or LinkedIn shows a card instead of a bare URL.

There are no emoji, no gradients and no icon font.
