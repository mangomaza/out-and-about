import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { SourceCounts } from './source-health.ts'
import type { EventsFile } from '../src/event.ts'
import type { Place, Suburb } from '../src/place.ts'
import { armadaleEvents } from './armadale.ts'
import { artGallery } from './art-gallery.ts'
import { bamboozled } from './bamboozled.ts'
import { bayswaterEvents } from './bayswater.ts'
import { belmontEvents } from './belmont.ts'
import { canningEvents } from './canning.ts'
import { communityCinemas, lunaOutdoor, rooftopMovies } from './cinemas.ts'
import { cityOfPerth } from './city-of-perth.ts'
import { CONNECT_COUNCILS, councilConnectEvents } from './council-connect.ts'
import { COUNCILS, councilEvents } from './councils.ts'
import { crownTheatre } from './crown-theatre.ts'
import { duxNuts } from './dux-nuts.ts'
import { credentialsFrom, eventfinda } from './eventfinda.ts'
import {
  collectEvents,
  countBySource,
  type EventSource,
  withoutDuplicates,
} from './events.ts'
import { fremantle } from './fremantle.ts'
import { fringeWorld } from './fringe-world.ts'
import {
  astorTheatre,
  lyricsUnderground,
  metroCity,
  racArena,
} from './gig-venues.ts'
import { gosnellsEvents } from './gosnells.ts'
import { southPerthEvents } from './south-perth.ts'
import { hbfPark } from './hbf-park.ts'
import { kingsParkEvents } from './kings-park.ts'
import { moshtixEvents } from './moshtix.ts'
import { perthFestival } from './perth-festival.ts'
import { quizmeisters } from './quizmeisters.ts'
import { rosemountEvents } from './rosemount.ts'
import { stateLibrary } from './state-library.ts'
import { subiacoEvents } from './subiaco.ts'
import { visitPerth } from './visit-perth.ts'
import { visitRockingham } from './visit-rockingham.ts'
import { waMuseum } from './wa-museum.ts'
import { waso } from './waso.ts'

// The deploy runs build-places first, so the site's places.json is next to events.json, and the
// councils look up the venues their table doesn't have among its parks (ADR-040), and the trivia
// companies their pubs, with its suburbs to tell a Perth one from a country one (ADR-051). On a
// laptop that hasn't run build-places it isn't there, and they go by the table alone.
async function shippedPlaces(
  path: string,
): Promise<{ places: Place[]; suburbs: Suburb[] }> {
  try {
    const file = JSON.parse(await readFile(path, 'utf8')) as {
      places?: Place[]
      suburbs?: Suburb[]
    }
    return {
      places: Array.isArray(file.places) ? file.places : [],
      suburbs: Array.isArray(file.suburbs) ? file.suburbs : [],
    }
  } catch {
    console.log(
      `No places at ${path}, so the councils only place venues from their own table`,
    )
    return { places: [], suburbs: [] }
  }
}

// Eventfinda needs its login, which only the deploy has, so CI and a laptop just skip it
function sourcesToFetch(places: Place[], suburbs: Suburb[]): EventSource[] {
  const credentials = credentialsFrom(process.env)
  const sources = [
    cityOfPerth,
    visitPerth(),
    fremantle(),
    fringeWorld(),
    perthFestival(),
    // Rockingham's bot check has blocked the City's search since 14 Dec 2026 (ADR-040).
    ...COUNCILS.filter(({ id }) => id !== 'rockingham').map((council) =>
      councilEvents(council, { places }),
    ),
    visitRockingham({ places }),
    canningEvents({ places }),
    subiacoEvents({ places }),
    armadaleEvents({ places }),
    belmontEvents({ places }),
    bayswaterEvents({ places }),
    gosnellsEvents({ places }),
    southPerthEvents({ places }),
    ...CONNECT_COUNCILS.map((council) =>
      councilConnectEvents(council, { places }),
    ),
    communityCinemas(),
    lunaOutdoor(),
    rooftopMovies(),
    waMuseum(),
    kingsParkEvents({ places }),
    racArena(),
    astorTheatre(),
    lyricsUnderground(),
    metroCity(),
    rosemountEvents(),
    moshtixEvents(),
    crownTheatre(),
    hbfPark(),
    waso(),
    artGallery(),
    stateLibrary(),
    // The Arts and Culture Trust is off, since its new site's robots.txt shut out every bot on
    // 13 Dec 2026 (ADR-049). It comes back on the CMS API and the box office if that opens up.
    duxNuts({ places, suburbs }),
    quizmeisters({ places, suburbs }),
    bamboozled({ places, suburbs }),
  ]
  if (credentials) return [...sources, eventfinda(credentials)]
  console.log(
    "Skipping Eventfinda, since EVENTFINDA_USERNAME and EVENTFINDA_PASSWORD aren't both set",
  )
  return sources
}

// Runs in every deploy and writes straight into the site, never onto a branch (ADR-014)
async function main(outputPath: string, countsPath: string) {
  const now = new Date()
  const { places, suburbs } = await shippedPlaces(
    join(dirname(outputPath), 'places.json'),
  )
  const collected = await collectEvents(
    sourcesToFetch(places, suburbs),
    fetch,
    now,
  )
  for (const { source, reason } of collected.failures) {
    // A GitHub Actions annotation, so it shows on the run's summary
    console.log(
      `::warning::${source} events failed, so the site goes out without them: ${reason}`,
    )
  }
  const events = withoutDuplicates(collected.events)

  const file: EventsFile = { generated: now.toISOString(), events }
  const text = JSON.stringify(file)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, text)

  const sourceCounts: SourceCounts = {
    generated: file.generated,
    counts: collected.counts,
    failures: Object.fromEntries(
      collected.failures.map(({ source, reason }) => [source, reason]),
    ),
  }
  try {
    await mkdir(dirname(countsPath), { recursive: true })
    await writeFile(countsPath, JSON.stringify(sourceCounts))
  } catch (error) {
    console.log(`::warning::Could not write source counts: ${error}`)
  }

  for (const event of events) {
    console.log(`  ${event.start.slice(0, 16)}  ${event.name} (${event.venue})`)
  }
  for (const count of countBySource(events)) {
    const { source, kept, timed, priced, free, typed } = count
    console.log(
      `${source}: ${kept} kept, ${timed} with a time, ${priced} with a price, ${free} free, ${typed} with a type`,
    )
  }
  const dropped = collected.events.filter((event) => !events.includes(event))
  const permits = dropped.filter(({ allDay }) => allDay)
  const listings = dropped.filter(({ allDay }) => !allDay)
  console.log(
    `${permits.length} permits lost days that a listing with times covers: ${permits.map(({ name }) => name).join(', ') || 'none'}`,
  )
  console.log(
    `${listings.length} listings were copies of another one: ${listings.map(({ name, source }) => `${name} (${source})`).join(', ') || 'none'}`,
  )
  console.log(
    `Wrote ${events.length} events to ${outputPath} (${(text.length / 1024).toFixed(1)} KB)`,
  )
}

const outputPath = process.argv[2]
if (!outputPath) {
  console.error(
    'Usage: node scripts/fetch-events.ts <events.json> [source-counts.json]',
  )
  process.exit(1)
}
await main(
  outputPath,
  process.argv[3] ?? join(dirname(outputPath), 'source-counts.json'),
)
