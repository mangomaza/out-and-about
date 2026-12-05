import type { OverpassElement } from './places.ts'

// The main public instance first, then VK Maps' one, which the OSM wiki lists too (ADR-009).
// The pull job's timeout in deploy.yml has to fit servers x 2 goes x 4 minutes, plus the 2 minute
// pause, so adding a server means raising it.
export const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]

type Fetcher = (url: string, init: RequestInit) => Promise<Response>
type Pause = (ms: number) => Promise<void>

const wait: Pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Two goes at the list, two minutes apart. A 502 is sometimes a blip that's gone a minute later,
// and when it isn't, one more request per server is still going easy on them (ADR-009)
const GOES = 2
const PAUSE_MS = 120_000

async function fetchElements(
  query: string,
  url: string,
  fetcher: Fetcher,
): Promise<OverpassElement[]> {
  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent':
        'out-and-about (https://github.com/mangomaza/out-and-about)',
    },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(240_000),
  })
  if (!response.ok) {
    throw new Error(`answered ${response.status} ${response.statusText}`)
  }
  const body = (await response.json()) as {
    elements?: OverpassElement[]
    remark?: string
  }
  // Overpass reports a timeout or memory limit as a remark next to partial results
  if (body.remark) throw new Error(`stopped early: ${body.remark}`)
  if (!Array.isArray(body.elements)) throw new Error('sent no elements')
  return body.elements
}

export async function fetchFromAny(
  query: string,
  urls: string[],
  fetcher: Fetcher,
  pause: Pause = wait,
): Promise<OverpassElement[]> {
  const reasons: string[] = []
  for (let go = 0; go < GOES; go++) {
    if (go > 0) await pause(PAUSE_MS)
    for (const url of urls) {
      try {
        return await fetchElements(query, url, fetcher)
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        console.warn(`Overpass at ${url} failed: ${reason}`)
        reasons.push(`${url}: ${reason}`)
      }
    }
  }
  throw new Error(`No Overpass server gave the places:\n${reasons.join('\n')}`)
}
