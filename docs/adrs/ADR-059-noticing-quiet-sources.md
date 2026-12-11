# ADR-059: Notice when an events source goes quiet

## Status

Accepted

## Context

On 9 Dec the Arts and Culture Trust changed its list page, and the reader went from nine sessions to zero between deploys. It never threw, so the only way I found out was by reading the deploy log.

## Decision

Count what each reader brings in before deduplication. After the deploy, update one GitHub issue called “Events sources that went quiet”. Its body shows the current problems and holds the counts and dates in a hidden JSON comment. Add an issue comment with the run link when a reader newly goes quiet or fails, so I can hear about it without checking the log. When a reader recovers, just update the body.

A reader goes quiet if it turns up empty when its last good count was at least 3, or brings in under 40% of its last good count when that count was at least 10. Keep the date and baseline while it stays quiet. List readers that throw with their reasons. A reader that has never had any events can sit at zero until its program opens.

Keeping the counts on the data branch would add a commit every deploy and give the deploy job a token that can push. Comparing with the live events file would lose the alert once a broken reader had been missing for two runs. Waiting for zero would miss a half-broken reader. Failing the deploy would let one flaky council block every deploy.

## Consequences

The report can keep a seasonal reader on the issue for a while, with the date it went quiet. The floor of 3 came on 12 Dec, after Kwinana and South Perth each lost their only event in the window on 11 Dec and both emailed me while their readers were fine. A small reader that breaks while it has one or two events goes unnoticed until it would have had three. The deploy can still ship the events it has. Only the separate reporting job can write to issues, and it runs with Node alone.
