import type { OverpassElement } from './places.ts'

// The main public instance first, then VK Maps' one, which the OSM wiki lists too (ADR-009)
export const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]

type Fetcher = (url: string, init: RequestInit) => Promise<Response>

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

// One try per server, since a server that's down tends to stay down for hours (5 Dec)
export async function fetchFromAny(
  query: string,
  urls: string[],
  fetcher: Fetcher,
): Promise<OverpassElement[]> {
  const reasons: string[] = []
  for (const url of urls) {
    try {
      return await fetchElements(query, url, fetcher)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      console.warn(`Overpass at ${url} failed: ${reason}`)
      reasons.push(`${url}: ${reason}`)
    }
  }
  throw new Error(`No Overpass server gave the places:\n${reasons.join('\n')}`)
}
