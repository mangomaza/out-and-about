# Spec: read the Arts and Culture Trust's new events grid

## Why

On 9 Dec 2026, between the 08:31 and 10:58 UTC deploys, the Trust's all-events page (`https://www.artsculturetrust.wa.gov.au/all-events`) changed. It used to list every show as a `div.slide` in genre sliders, and `readList` in `scripts/arts-culture-trust.ts` read 85 shows. Now the shows are cards in a grid, and only 7 leftover slides match, none of them the Trust's own shows on in the window, so the reader kept 0 sessions. It didn't throw, since the list wasn't empty, so nothing flagged it.

A copy of the live page from 9 Dec is at `scripts/fixtures/arts-culture-trust/all-events-live-2026-12-09.html`. The sandbox has no network, so use that.

## What the new markup looks like

Each show is a card like this (130 of them on the page, some shows more than once):

```html
<div class="grid-item event">
    <div class="grid-item-bg" style="background-image: url(...)"></div>
    <a href="/venues/his-majestys-theatre/whats-on/the-nutcracker/">
        <span class="featured-event-text">Featured event</span>   <!-- only on some -->
        <h3>The Nutcracker</h3>
        <span class="date">20 November - 13 December 2026</span>
    </a>
    <div class="now-showing-at">
        <a href="/venues/his-majestys-theatre/">His Majesty&#39;s Theatre</a>
    </div>
</div>
```

The link can be relative (the Trust's own venues) or absolute to another site (the Perth Cultural Centre's listings for the State Library, PICA and the museum). The name is the `h3`, the dates are `span.date` in the same text forms as before, and the place is the text of the link in `div.now-showing-at`.

## What to build

1. Change `readList` to read the grid cards and give the same `ListedShow` as now: name, absolute url, location and the days from `listDays`. Keep one entry per url, like now. The old slide markup is gone from the site, so drop the `SLIDE*` patterns rather than reading both.
2. Replace `scripts/fixtures/arts-culture-trust/all-events.html` with a trimmed copy of the live page: keep the cards the existing tests rely on (The Nutcracker, Mistletoe Murders, the carols on His Majesty's balcony, Morning Melodies), one card from the Perth Cultural Centre, one outside Perth if there is one, one listed twice, and a featured one. Then delete `all-events-live-2026-12-09.html`. Update the tests so `readList` still reads each show once with its link, dates and place, and the fetch test still passes.
3. Run the whole unit test file against the full live copy once before trimming, and check that the shows due by 19 Dec come out (the Nutcracker until 13 Dec and Morning Melodies on 17 Dec should be among them).
4. Add one sentence to `docs/adrs/ADR-049-arts-venues.md` under Consequences saying the list page moved from sliders to a grid on 9 Dec 2026 and the reader was changed to match.

Don't touch other readers. Run `npm test`, `npm run lint` and `npx tsc -b`, and commit on this branch as `fix: read the trust's new events grid` (lowercase, no AI trailer). Add a "Changes from the spec" section here for anything you did differently and why.

## Changes from the spec

- The saved page had 129 event cards with distinct URLs and one client-side card template. The trimmed fixture repeats The Nutcracker to exercise URL deduplication and keeps the four show-page fixtures in their existing test order.
- The full-snapshot run used the existing test assertions. Ten tests passed and four failed on the old fixture's count, order, or log contents. A separate list check for 9–19 Dec found six Trust shows at its Perth venues, including The Nutcracker through 13 Dec and Morning Melodies on 17 Dec. The updated tests use the trimmed grid.
- No `AGENTS.md` was present in the worktree, its parent directories, or the main checkout.
- `npm test` and `npx tsc -b` ran with a temporary local copy of the installed dependencies because the shared dependency directory was read-only in this session. The original symlink was restored.
- The commit is pending because the sandbox denied Git access to write the worktree index and the escalation request failed.
