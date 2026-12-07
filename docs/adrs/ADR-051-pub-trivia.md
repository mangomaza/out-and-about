# ADR-051: Pub trivia from Dux Nuts, Quiz Meisters and Bamboozled Quizmasters

## Status

Accepted (7 Dec 2026)

## Context

With What's on picked on a weeknight, most suburbs showed nothing. Pub trivia is the thing that's on in the suburbs Monday to Thursday, and a survey found three companies that publish their whole Perth list with each venue's night and start. Dux Nuts' venues page is WordPress HTML with the street address, how often, when to register and when the quiz starts, plus a what's on page with dated themed specials. Quiz Meisters' WA page is Webflow cards with only the suburb, the night and the time, and it also has a schema.org block, but that one's out of date, with venues the cards have dropped. Bamboozled Quizmasters' find a quiz page is Squarespace HTML, a banner for each night and a section per venue.

The rules were checked first. All three robots.txt files allow those pages. Bamboozled's shuts out Squarespace's `?format=json`, so the HTML is all the app reads. Their terms are about playing, like Dux Nuts' entry rules, Quiz Meisters owning its quiz formats and Bamboozled's venue agreement, and none says anything about a site listing when the quizzes are on. Quiz Meisters' site is behind Cloudflare, though a plain request got the page.

None of them says when a quiz ends, and most of the pubs aren't among the app's places, since the companies only give an address or a suburb.

## Decision

A reader each, `scripts/dux-nuts.ts`, `scripts/quizmeisters.ts` and `scripts/bamboozled.ts`, turns its page into weekly quiz nights, and `scripts/trivia.ts` does the rest for all three. A night becomes a session on each matching day in the 10 day window at its start, typed quiz, with the price the page gives (Quiz Meisters' and Bamboozled's say free, and Dux Nuts' home page says every weekly quiz night in Perth is free to play, so its are free too). Every quiz runs two hours. Quiz Meisters says its shows are two fun-filled hours, and for Dux Nuts and Bamboozled that's a guess (`GUESSED_MINUTES`), like AGWA's hour for a tour. Each event links to the company's page, the venue's own page for Quiz Meisters, and the footer names the company.

Only every-week nights come in. Bamboozled's fortnightly nights don't say which weeks, so they're out, and its monthly ones, like the first Wednesday at the Last Drop, are out with them for now, even though the date could be worked out, since that's four pubs and it can come later if they're missed. Anything on a break, closed, back later or returning is out, and a Quiz Meisters "Trivia returns" badge with a date starts that venue from the date. A Dux Nuts special at a weekly venue takes that week's quiz's place on its own night and comes in as a one-off on any other night, and music bingo isn't a quiz.

**7 Dec 2026 update.** Monthly nights from Dux Nuts and Bamboozled are in. The reader takes the weekday and its place in the month, then checks each date in the window in Perth time. The last Tuesday, for example, is the Tuesday whose next Tuesday falls in the following month. This adds Bar Apothecary in Murdoch, Last Drop Elizabethan in Bedfordale, Serpentine Falls Tavern in Serpentine and Secret Harbour Golf Links in Secret Harbour. Fortnightly nights still stay out because the pages don't give the weeks.

The pub's point comes from the app's own places first: a place within 3 km of the listed suburb whose name agrees by ADR-026's `nameMatch`, a bar for a close match or a café or restaurant for the very same name, and only when exactly one does, so its card says there's a quiz on. Otherwise it's `TRIVIA_VENUES` in `scripts/trivia-venues.ts`, built once from OpenStreetMap with one Overpass query by name in the Perth box and a few Nominatim address lookups at one every 1.5 s, each entry with its element in a comment. A venue in neither is left out and named in the log. A suburb that isn't one of the app's, like Ringwood in Victoria, Mandurah, Broome or Bunbury, is outside Perth.

If Quiz Meisters starts answering with a 403 or Cloudflare's check page, which has no cards, the source throws, the run warns and ships none of its quizzes. Nothing gets around it.

For the merge, the companies go after the venues in `FIRST_CHOICES`, so their copy beats Visit Perth's and the councils', since Dux Nuts has Stories at 6:30 pm where Visit Perth has 6 pm and the Central in Butler at 6:30 where Wanneroo has 5. And a quiz only matches another when their venues share a word that says which place, since every name is "Quiz night at" its pub, and once the venue's words are out the Sandbar's and the Galway Hooker's quizzes a few doors apart on the Esplanade are both "quiz night".

## Consequences

Most suburbs get something on a weeknight. The first run kept 96 Dux Nuts, 36 Quiz Meisters and 15 Bamboozled sessions, with 7 pubs from the app's places, 74 from the table and 17 left out, where OpenStreetMap had only the street. Those want looking up by hand, and so does any new venue, which shows up in the log first. The two hours is wrong for some quizzes, which only matters for whether a quiz that's started still shows, since a quiz's card says "Started 7 pm" and never an end (ADR-026).

parkrun stays out. It'd be a nice Saturday morning event, but it asks not to be scraped (https://www.parkrun.com/scraping), and the council copies like the Lake Joondalup parkrun are all the app shows. The rest of the survey was looked at and left out too. Perth Open Mic's venues page is a paragraph a venue, like "Wednesdays from 7pm", with no dates to tell a night that's stopped, and an open mic is more for whoever's playing. X-Press Magazine's events API had nine events in the window, nearly all gigs the venue sources already have, and one rooftop quiz. Eat Drink Cheap's trivia list is a copy of the companies' own lists, so the companies are the better source. The ALH Group's pages list its hotels but not what's on at them, and one site in the survey sent a bot check, so it's out on the same rule as Cloudflare.
