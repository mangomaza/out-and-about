# ADR-065: Try 25 km

## Status

Accepted (14 Dec 2026)

## Context

On boards 7 and 8 on 12 Dec, What's on in Armadale at 7:30 pm on a Tuesday offered only Show all kinds. The closest event was 18.7 km away. Drive stopped at 15 km and there were eight events within 25 km. I wanted to keep looking for events, so I picked B on board 8.

## Decision

Keep ADR-006's 2 km walk and 15 km drive. On the empty card and the end card, offer Try 25 km after Try Drive only when it finds more than 15 km would. It can stand alone if Drive finds nothing or is already on. From Walk, if Drive finds two and 25 km finds five, the buttons say two and five. At the end of that Drive the longer one says "3 more".

The tap starts a fresh deck and fits the map to 25 km. It's still Drive for directions and ADR-006's rough minutes, so a place 20 km away says "20 km · ~39 min drive". Events keep their session times. The switch line says "Driving 25 km" and both cards say "within 25 km". VoiceOver gets "Try 25 km, 8 picks, by car", then the usual first card and position after the tap. It reads the same switch line and card sentences.

Keep the extra distance in React until I change Walk/Drive or open the app afresh. I can change suburb or filters without losing it. Leave the remembered mode alone so trying one long drive from Walk still lets me open on Walk tomorrow. A shared link carries Drive and the picks as usual. It already names each pick, so it doesn't need a radius.

## Consequences

Making every drive 25 km would lengthen every deck and zoom the map out for people happy with 15 km. This way the extra button earns its space, at the cost of counting one more deck when I run out. To get 15 km back straight away I have to tap Walk then Drive.

Redesign package (a) will look at setting both walking and driving in steps. The button can then offer the next step that finds something. There's no need to settle minutes versus kilometres or add a third choice to How and when now.
