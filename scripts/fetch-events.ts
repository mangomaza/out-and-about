import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { EventsFile } from '../src/event.ts'
import { cityOfPerth } from './city-of-perth.ts'
import { collectEvents, type EventSource } from './events.ts'

// Eventfinda goes here once its key's approved (PLAN.md)
const SOURCES: EventSource[] = [cityOfPerth]

// Runs in every deploy and writes straight into the site, never onto a branch (ADR-014)
async function main(outputPath: string) {
  const now = new Date()
  const { events, failures } = await collectEvents(SOURCES, fetch, now)
  for (const { source, reason } of failures) {
    // A GitHub Actions annotation, so it shows on the run's summary
    console.log(
      `::warning::${source} events failed, so the site goes out without them: ${reason}`,
    )
  }

  const file: EventsFile = { generated: now.toISOString(), events }
  const text = JSON.stringify(file)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, text)

  for (const event of events) {
    console.log(`  ${event.start.slice(0, 10)}  ${event.name} (${event.venue})`)
  }
  console.log(
    `Wrote ${events.length} events to ${outputPath} (${(text.length / 1024).toFixed(1)} KB)`,
  )
}

const outputPath = process.argv[2]
if (!outputPath) {
  console.error('Usage: node scripts/fetch-events.ts <events.json>')
  process.exit(1)
}
await main(outputPath)
