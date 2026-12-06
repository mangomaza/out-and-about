# ADR-023: Tonight as a third when, the evening from 6 pm to midnight

## Status

Accepted (7 Dec 2026)

## Context

The app is for "what can we do near here tonight?", but Now only knows about right now. At 2 pm in Northbridge it shows cafés that shut at 4 and a museum that shuts at 5, and the bars that open at 4 or 6 don't show at all, so planning the evening from the afternoon meant waiting until the evening. This weekend doesn't help either, since it's about Saturday and Sunday. What I wanted was a way to look at this evening from earlier in the day, without the app turning into a booking form.

The switches already fill two rows on a phone, Walk/Drive and the Show select on the first, Now/This weekend and Free only on the second (ADR-021), and the picks screen needs three cards above Shuffle, so there was no room for a third row.

## Decision

The when pill becomes Now, Tonight and Weekend, in that order, and like before every open starts on Now. On screen the last one says Weekend, because "This weekend" next to Tonight made the pill 287 px wide and pushed Free only onto a third row at 375 and 390 px. VoiceOver still hears "This weekend", or "Next weekend" from Sunday evening, through an `aria-label` on that option. Weekend on its own still wasn't enough at 375 px, so every pill side, the Free only chip and the Show select went from `--space-3` to `--space-2` either side of their text, and the small check on Free only when it's on went too, since it made the chip 20 px wider the moment you turned it on. Free only still fills when it's on and says so through `aria-pressed`. Measured in headless Chrome with SF Pro, the second row now ends at 346 px, with 9 px to spare at 375 and 24 px at 390.

Tonight is a window, not a moment. `tonight(now)` in `src/event-filters.ts` is 6 pm to midnight of today in Perth, or now to midnight once it's past 6, on Perth's clock through `src/perth-time.ts`, so a phone set to London gets the same answer. After midnight it means the coming evening.

A place counts when it's open for an hour from some point in that window (`isOpenTonight` in `src/hours.ts`, `OPEN_TONIGHT_FOR` in `src/switches.ts`). That's the same hour the after line wants, and longer than Now's 30 minutes because you're planning a night rather than ducking in. The hour can run past midnight, so a bar that opens at 11:30 pm counts, and a café that shuts at 6:45 pm doesn't. `describeTonight` writes the card's text. A place that's open now and stays open into the evening says when it shuts, "till 9 pm". One that's shut now says when it opens as well, "from 4 pm, till 2 am", even when it'll be open by 6, because at 2 pm "till midnight" on its own reads like it's open now. One that opens later in the evening says "from 8 pm, till midnight", and somewhere that never shuts says "open all night". In the Saved view a place with nothing tonight says "shut tonight". An event counts when it's on at some point in the window with half an hour left, the same `overlaps` as Now and This weekend, and the rule about shows that have already started still goes by the real now. Its card keeps its time, "7:30 pm".

Tonight ranks the way Now would at the start of the window. `conditionsFor` checks the forecast for the hour the window starts, so rain at 6 pm puts the cafés and bars over the parks, and the heat rule never fires since it stops at 6 pm (ADR-019). The sunset boost and "sunset 7:14 pm" on a beach or lookout come on whenever the sun goes down inside the window, which in summer means all afternoon, and walking trails drop out when the window starts after dark, so in winter, when it's dark by 6, Tonight never has them (ADR-017). The line under the title says "Northbridge · Tonight · 29° cloudy" with the weather for the start of the window, and VoiceOver reads "Northbridge · Tonight, 29 degrees, cloudy". The after line looks for somewhere open for the hour from 7 pm, or from the start of the window once that's later, the same 7 pm the weekend evenings use (ADR-020).

The share link carries `when=tonight` and reads it back (ADR-022), so a friend sees the cards for their own evening. The empty state says "Nothing within 2 km tonight." and keeps its ways out, including Try this weekend.

## Consequences

The afternoon is useful now. At 2 pm on a Tuesday in Northbridge, Tonight drops the museum and every café that shuts before 7, and An Sibin shows "from 3 pm, till midnight" instead of not showing at all. The cost is a pill that says Weekend instead of This weekend, tighter switches all round and no check on Free only. The row has 9 px to spare at 375 px, so a bigger text size or a wider font could still put Free only on its own row, which DESIGN.md already accepts below 375. The JS grew by about 0.4 KB gzipped.

On a Sunday evening the pill used to say Next weekend on screen. Now only VoiceOver, the empty sentence and its button say next weekend, and the line under the title shows next weekend's weather without saying so. A shared Tonight link opened the next day shows that day's evening, which is the same thing a This weekend link does.

A time picker would let me plan any hour, but it's another control on rows that are already full, it takes more taps than the app's meant to need, and picking 7:15 pm is more precise than "the evening" ever is. Remembering Tonight between opens was the other option for the switch, but the next morning the app would open on the evening and hide the cafés that are open right then, which is why This weekend isn't remembered either. A fixed 7 pm moment instead of a window was the simplest version, just Now's rules at 7 pm, but it would miss a bar that opens at 9, keep a café that shuts at 7:30, and lose a show at 8:30 that's still to come. Showing "till midnight" for a bar that's shut now but open by 6, which is how I first described it, would have been shorter, but it made the afternoon cards look open, so the card says when it opens.
