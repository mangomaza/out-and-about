import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { hourAt, weatherWord } from '../src/weather.ts'
import { fetchForecast, SPOTS } from './open-meteo.ts'

// Runs in every deploy and writes straight into the site, never onto a branch, like the events
// (ADR-019). The weather's extra, so when Open-Meteo's down or slow the site goes out without a
// weather.json and the run gets a warning, and the phone carries on as if there were no weather.
async function main(outputPath: string) {
  const now = new Date()
  let file
  try {
    file = await fetchForecast(fetch, SPOTS, now)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    // A GitHub Actions annotation, so it shows on the run's summary
    console.log(
      `::warning::Open-Meteo failed, so the site goes out without the weather: ${reason}`,
    )
    // So a laptop that had one from an earlier run builds the same as the deploy would
    await rm(outputPath, { force: true })
    return
  }

  const text = JSON.stringify(file)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, text)

  const startsAt = Date.parse(file.start)
  for (const point of file.points) {
    const hour = hourAt({ ...point, startsAt }, now)
    console.log(
      hour
        ? `  ${point.name}: ${hour.temperature}° ${weatherWord(hour.code) ?? `code ${hour.code}`}, ${hour.rainChance}% chance of rain`
        : `  ${point.name}: nothing for this hour`,
    )
  }
  console.log(
    `Wrote ${file.points.length} points, ${file.points[0]?.temperature.length ?? 0} hours each from ${file.start}, to ${outputPath} (${(text.length / 1024).toFixed(1)} KB)`,
  )
}

const outputPath = process.argv[2]
if (!outputPath) {
  console.error('Usage: node scripts/fetch-weather.ts <weather.json>')
  process.exit(1)
}
await main(outputPath)
