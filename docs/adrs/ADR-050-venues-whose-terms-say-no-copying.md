# ADR-050: Venues whose terms say no copying

## Status

Accepted (7 Dec 2026)

## Context

Six more places have their own list of what's on: the Rosemount Hotel in North Perth, Mojos in North Fremantle, Freo.Social in Fremantle, Crown Theatre, HBF Park and Perth Zoo. None of them has an API, but each page reads its list from somewhere a reader can too. The Rosemount's gig page searches Oztix's Algolia index from the browser with a public search key. Mojos' and Freo.Social's pages each show a Moshtix RSS feed for that venue. Crown Theatre's page carries a card grid in its React props, with each show's run and categories, and each show's page has its run as JSON-LD and the running times in a table. HBF Park's upcoming events list has the day and start in words, and Perth Zoo's events page has a card per event with its days in words.

Their robots.txt files all allow those pages. The Rosemount's only disallows `/wp-admin/`, Moshtix's only its images, Crown's only `/rewards`, HBF Park's only system folders, and the zoo's allows everything. Mojos' and Freo.Social's Squarespace ones block a list of AI crawlers and paths like `/api/`, but the app isn't on the list and the feeds are on moshtix.com.au anyway.

The terms are a different story. All five sites have terms that say no copying, and unlike Kwinana's in ADR-040 or the museum's and Kings Park's in ADR-047, there isn't much room to read them as being about something other than the listings.

Oztix's [terms and conditions](https://oztix.com.au/legal/terms-conditions/), which cover the Rosemount's outlet: "The images, text, logos, and artwork contained within the Presenters website and the Oztix website site are copyright to Presenter, Oztix and/or the relevant licensors. Unauthorised use by way of copying, storage, reproduction, publishing electronically or otherwise transmitting in any form or by any means in whole or in part is prohibited."

Moshtix's [terms and conditions](https://www.moshtix.com.au/v2/termsandconditions), clause 2a, for Mojos and Freo.Social: "You agree that you are only authorised to visit, view and to retain a copy of pages of the Moshtix platform for your own personal use, and that you shall not duplicate, download, publish, modify or otherwise distribute the material on this site for any purpose other than to review an event and its promotional information, for personal use, or to purchase tickets (including resale tickets) for your personal use, unless otherwise specifically authorised by Moshtix to do so."

Crown Perth's [terms of use](https://www.crownperth.com.au/general/policies/terms-of-use): "No Material contained on the Website may be modified, copied, transmitted, distributed or reproduced without our prior written approval."

HBF Park's [copyright page](https://www.hbfpark.com.au/copyright), from VenuesWest: "Apart from any fair dealing for the purposes of private study, research, criticism or review, as permitted under the Copyright Act 1968, no part may be reproduced or reused for any purposes whatsoever without prior written permission from VenuesWest." And: "Permission is not granted to reproduce, frame or reformat any content, files, pages, images, information or materials from any VenuesWest website."

Perth Zoo's [terms and conditions](https://perthzoo.wa.gov.au/terms-conditions): "No part of this site may be reproduced by any process other than personal use without written permission from Perth Zoo." And: "You agree not to use, reproduce, make available, communicate to the public, distribute or commercialise any content that is published on the website or within any email correspondence that you receive from Perth Zoo except as permitted by these Terms and Conditions of Use, by law or with the prior written consent of Perth Zoo."

## Decision

It was Asad's call on 7 Dec 2026 to add all six anyway, having read those clauses. The app keeps only facts about each event: its name, day and time, venue, type and whether it's paid (with the cheapest price when there is one) or free. No blurbs, line-ups, pictures or anything else the sites wrote. Every event links back to the source's own page, on Oztix or Moshtix for the first three and on the venue's site for the rest, and the footer names each venue whenever any of its events are in.

Each reader asks for what its venue's page asks for and nothing more, with the app's User-Agent, a second between requests to one site, no logins or sign-ups, and the only POST being the Rosemount's own search. `rosemount.ts` makes that one search. `moshtix.ts` reads the two feeds one after the other, since they're one site. `crown-theatre.ts`, `hbf-park.ts` and `perth-zoo.ts` read the list, then only the pages of events on in the 10 days. The days and times in words go through a small shared `venue-times.ts`. At the gig venues the name decides and a gig is live music when it doesn't say (`showType` from ADR-048, with live music as the hint), and a single, album or EP launch is now live music rather than a talk. Crown's Musical, Concert, Tribute and Dance categories give the type, but its Comedy only hints, since it has the Everly Brothers and Roy Orbison tribute in it too, so the name and then the show's own blurb come first. HBF Park is sport unless the name says otherwise, and a Moshtix gig with an age limit of 18+ is marked adults only (ADR-048). All six venues go on the dedupe's list of first choices with the venues in ADR-048, so the venue's own copy stays over Eventfinda's or Visit Perth's, since the venue has its own times.

A source comes out, in one PR, if the site's owner asks for that, or if the site starts blocking the app (a 403, a challenge page or the feed going away). The app won't try to get around a block.

## Consequences

The live run on 7 Dec kept 28 sessions from 9 requests. The Rosemount's search sent all 67 of its gigs and 17 were in the window, 8 of them free. Mojos' feed had 18 and kept 4, Freo.Social's had 12 and kept 3. Crown had 19 shows and none on before 18 Dec, so it only took the list. HBF Park kept Perth Glory v Melbourne City FC (from $25) and the free Perth Bears Fan Day, and Perth Zoo kept Meet Santa on 12 and 13 Dec at $20. Merged with that day's live file, nothing of Eventfinda's or Visit Perth's matched any of them. The only copy was inside the Rosemount's own list, Rock Wax Thursdays and its CBGB special at the same time, which became one card.

That run also caught a bug in the dedupe. The Chats in the Rosemount's band room and Alexandria in its front bar both start at 8 pm on 12 Dec and both have "Australia Tour" in their names, so they matched as one gig. Two listings from the same source now need the same venue name as well as the same start to count as copies.

What's given up: the clauses are plain, so this rests on facts not being what they protect, and on the owners being fine with a free app that sends people to their pages. If one isn't, that source just goes. The readers all read markup, embedded data or a search key that can change, so a count that drops to nothing in the log means a reader wants a look. HBF Park's list only shows the next three events. Freo.Social's feed has no prices, so its gigs show as not sure.

Alternatives: asking each owner first would be the cleanest, and it's still worth doing if the app gets used much. Eventfinda has a few of these gigs under its licence, but it misses most of them and sometimes has the wrong time (ADR-048). Leaving them out means the app misses some of the busiest venues in Perth.

Update, 7 Dec 2026: Perth Zoo answered 406 to GitHub's runners on all six deploys after it went in, while the same request from home got a 200, so the zoo blocks cloud servers. That's the block this ADR said would take a source out, so `scripts/perth-zoo.ts` came out in one PR rather than getting a different User-Agent or a proxy. The other five are unchanged.
