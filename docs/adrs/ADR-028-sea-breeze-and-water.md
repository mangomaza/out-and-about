# ADR-028: The sea breeze and the water temperature on a beach's card

## Status

Accepted (7 Dec 2026)

## Context

What decides a Perth beach day is the Fremantle Doctor. On a summer day the morning's easterly lays the sea flat, then sometime around midday the wind swings round to the south-west and the beach gets choppy and sandy. When that happens, and how warm the water is, are the two things I'd want on a beach's card. Neither is in OpenStreetMap.

Open-Meteo already gives us the forecast at deploy (ADR-019). Its forecast API has the hourly wind speed and direction, and its marine API has the sea surface temperature from the E.U. Copernicus Marine Service's model, on an 8 km grid, for 8 days. Its docs ask for a Copernicus credit wherever that shows. Not every beach is on the sea, though. 7 of the 51 that ship are on the river or a lake, like Bicton Baths, Point Roe Beach and Champion Lakes Swimming Beach, and the sea's forecast means nothing there. A forecast of when the wind turns is a guess, too, and a worse one further out.

## Decision

The pull marks the beaches on the sea. Named beaches within 100 m of the coastline come out a second time through Overpass's `convert`, as a made-up `sea_beach` element with only the id and type, so the answer stays small, and `toPlaces` gives those places `sea: true`. Unnamed beaches only come in from the coast in the first place (ADR-003), so they all get it.

The deploy fetches the coast with the forecast. `scripts/sea.ts` asks for four spots down the coast, Yanchep, Sorrento, Cottesloe and Safety Bay, in two calls that go at the same time as the forecast's, each with the same 20 s limit. One asks the forecast API for the wind for 3 days at the nearest land cell (`cell_selection=nearest`), since the usual pick put Cottesloe's wind 6 km inland, past where the breeze arrives first. The other asks the marine API for the water for 8 days. `compactCoast` adds a `coast` list to `weather.json`, with each spot's name and position, `water` as the day's average in whole degrees for each day from today, and `breeze` as the hour the sea breeze comes in for today and the next two days, or null.

A day gets a breeze time when the wind from 6 to 8 am is off the land at least once, meaning from the north-north-east round to the south (20° to 180°), and never onshore at 10 km/h or more, and then turns onshore, from the south-south-west round to the north-west (190° to 320°), at 10 km/h or more for three hours in a row, starting between 9 am and 5 pm. A day that starts onshore is a southwesterly or a front with nothing to time, so it gets nothing, and so does a day that never turns or only turns for an hour or two. Past the third day there's no breeze time at all, since the water hardly changes from one day to the next but the hour the wind turns is too much of a guess.

On the phone, `describeSea` in `src/sea.ts` takes the spot nearest a beach with `sea` and writes "Water 23° · sea breeze from about 1 pm" on the card, on its own line under the facilities. The breeze only shows for Now before 6 pm. Tonight is after it, and This weekend shows Saturday's water, or the weekend day it is, without a breeze time. If either coast call fails, `weather.json` goes out without `coast` and the run gets a warning, while the forecast carries on as before. If the forecast fails there's no file at all, the same as ADR-019. `use-weather.ts` drops a `coast` that doesn't read. The footer adds "Sea temperatures generated using E.U. Copernicus Marine Service Information", linking to the model's DOI, whenever the file has a coast.

## Consequences

On the 7 Dec pull 44 of the 51 beaches that ship are on the sea, the 37 named ones within 100 m of the coastline and the 7 unnamed ones. The deploy at noon on 7 Dec, a hot easterly morning, gave water of 22 to 23° and the breeze at 1 pm at all four spots. Across Open-Meteo's hourly wind from 30 Nov to 14 Dec, the week before as the model had it and the week ahead, the rule gave three spots a time on 7 or 8 of the 15 days, all between 9 am and 1 pm, and nothing on the days that were onshore from the morning or northerly all day, or the light, mixed 8 Dec. `weather.json` grows by about 0.4 KB, or 150 bytes gzipped, and the deploy still waits 20 s at most.

The water is the model's sea a few km out, so the shallows can be a degree or two off, and it read warmer than I'd have guessed for early December. The breeze time is a model's hour, which is why the card says "about". Four spots is coarse, but the breeze comes in along the whole coast at much the same time and the water grid is 8 km anyway. Rockingham's beaches face north into Cockburn Sound, so the Doctor blows off the land there, and the line says when the breeze comes in, not whether it's in your face.

Showing the raw wind, like "SW 25 km/h", would be easier to get right but doesn't answer "when do I go". The Bureau of Meteorology's forecasts would be the local favourite, but there's no open API for them. Fetching for each beach would be 44 points for answers that come from the same few grid cells. And asking Open-Meteo from the phone was ruled out in ADR-019, since it would send the phone's location.
