import { describe, expect, it, vi } from 'vitest'
import { reportSourceHealth } from './report-source-health.ts'
import {
  compareSourceHealth,
  readSourceMemory,
  type SourceMemoryByName,
} from './source-health.ts'

function compare(
  counts: Record<string, number>,
  memory?: SourceMemoryByName,
  date = '2026-12-09',
  failures: Record<string, string> = {},
) {
  return compareSourceHealth(memory, { counts, failures }, date)
}

describe('source health', () => {
  it('flags only failures on the first run', () => {
    const result = compare(
      { Fringe: 0, Trust: 9, Council: 0 },
      undefined,
      undefined,
      {
        Council: 'HTTP 503',
      },
    )
    expect(result.quiet).toEqual([])
    expect(result.failed).toEqual(['Council'])
    expect(result.newlyFailed).toEqual(['Council'])
    expect(result.body).toContain('HTTP 503')
  })

  it('flags a drop from nine to zero but leaves a never-active reader alone', () => {
    const first = compare({ Trust: 9, Fringe: 0 })
    const next = compare({ Trust: 0, Fringe: 0 }, first.memory, '2026-12-10')
    expect(next.quiet).toEqual(['Trust'])
    expect(next.newlyQuiet).toEqual(['Trust'])
    expect(next.body).toContain('| Trust | 0 | 9 | 2026-12-10 |')
  })

  it('leaves a reader alone when its one or two events end', () => {
    const first = compare({ Kwinana: 1, SouthPerth: 2, Gosnells: 3 })
    const next = compare(
      { Kwinana: 0, SouthPerth: 0, Gosnells: 0 },
      first.memory,
      '2026-12-10',
    )
    expect(next.quiet).toEqual(['Gosnells'])
    expect(next.body).not.toContain('| Kwinana |')
  })

  it('flags a drop below forty percent only from a baseline of at least ten', () => {
    const first = compare({ Big: 93, Small: 8, Boundary: 10 })
    const next = compare({ Big: 20, Small: 2, Boundary: 4 }, first.memory)
    expect(next.quiet).toEqual(['Big'])
  })

  it('keeps a quiet reader on the list with its first date and last good count', () => {
    const first = compare({ Trust: 93, Festival: 9 })
    const quiet = compare(
      { Trust: 20, Festival: 0 },
      first.memory,
      '2026-12-10',
    )
    const next = compare({ Trust: 20, Festival: 0 }, quiet.memory, '2026-12-11')
    expect(next.quiet).toEqual(['Festival', 'Trust'])
    expect(next.newlyQuiet).toEqual([])
    expect(next.body).toContain('| Trust | 20 | 93 | 2026-12-10 |')
    expect(next.body).toContain('| Festival | 0 | 9 | 2026-12-10 |')
  })

  it('drops recovered readers from the issue without a new alert', () => {
    const first = compare({ Trust: 9 })
    const quiet = compare({ Trust: 0 }, first.memory)
    const next = compare({ Trust: 3 }, quiet.memory)
    expect(next.quiet).toEqual([])
    expect(next.newlyQuiet).toEqual([])
    expect(next.body).toContain('No sources went quiet or failed.')
  })

  it('keeps a failure listed without announcing it again or losing the baseline', () => {
    const first = compare({ Trust: 9 })
    const failed = compare({ Trust: 0 }, first.memory, undefined, {
      Trust: 'Timeout',
    })
    const next = compare({ Trust: 0 }, failed.memory, '2026-12-10', {
      Trust: '503',
    })
    expect(next.failed).toEqual(['Trust'])
    expect(next.newlyFailed).toEqual([])
    expect(next.body).toContain('| Trust | Failed: 503 | 9 | 2026-12-09 |')
    expect(compare({ Trust: 0 }, next.memory).newlyQuiet).toEqual(['Trust'])
  })

  it('reads memory from its own issue body even when the failure contains markup', () => {
    const result = compare({ Trust: 0 }, undefined, undefined, {
      Trust: 'Uh oh -->\n@someone | <b>eek</b>',
    })
    expect(readSourceMemory(result.body)).toEqual(
      JSON.parse(JSON.stringify(result.memory)),
    )
    expect(result.body.match(/-->/g)).toHaveLength(1)
    expect(readSourceMemory('No memory yet.')).toBeUndefined()
  })

  it('creates the labelled issue, updates it and comments once on a new change', async () => {
    let issue: { number: number; title: string; body: string } | undefined
    const comments: string[] = []
    const fake = vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname.split('/').slice(4).join('/')
      const body = JSON.parse(String(init?.body ?? '{}'))
      if (path === 'issues' && init?.method === 'GET') {
        expect(new URL(url).searchParams.get('labels')).toBe('source-health')
        return Response.json(issue ? [issue] : [])
      }
      if (path === 'labels/source-health')
        return new Response(null, { status: 404 })
      if (path === 'labels') {
        expect(body.name).toBe('source-health')
        return Response.json(body)
      }
      if (path === 'issues' && init?.method === 'POST') {
        expect(body.labels).toEqual(['source-health'])
        issue = { number: 42, title: body.title, body: body.body }
        return Response.json(issue)
      }
      if (!issue) throw new Error('No issue')
      if (path === 'issues/42/comments') {
        comments.push(body.body)
        return Response.json(body)
      }
      if (path === 'issues/42' && init?.method === 'PATCH') {
        issue.body = body.body
        return Response.json(issue)
      }
      throw new Error(`Unexpected request: ${init?.method} ${url}`)
    })
    const env = {
      GITHUB_REPOSITORY: 'owner/repo',
      GITHUB_TOKEN: 'fake',
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_RUN_ID: '12',
    }
    const report = (count: number, drops?: string[]) =>
      reportSourceHealth(
        {
          generated: '2026-12-09T22:17:00Z',
          counts: { Trust: count },
          failures: {},
        },
        env,
        fake,
        drops,
      )

    await report(9)
    await report(0)
    await report(0)
    expect(issue?.title).toBe('Events sources that went quiet')
    expect(issue?.body).toContain('| Trust | 0 | 9 | 2026-12-10 |')
    expect(comments).toEqual([
      '- Trust went quiet\n\n[Deploy run](https://github.com/owner/repo/actions/runs/12)',
    ])
    await report(3, ['cafe within 2 km: 20 to 43'])
    expect(issue?.body).toContain('## Places')
    expect(issue?.body).toContain('cafe within 2 km: 20 to 43')
    expect(readSourceMemory(issue?.body ?? '')?.Trust.count).toBe(3)
    await report(3, [])
    expect(issue?.body).not.toContain('cafe within 2 km')
    expect(issue?.body).toContain('No sources went quiet or failed.')
    expect(comments).toHaveLength(1)
  })
})
