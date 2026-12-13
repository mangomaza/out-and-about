import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { readCoverage } from './coverage.ts'
import { toPerthIso } from '../src/perth-time.ts'
import type { Fetcher } from './events.ts'
import {
  compareSourceHealth,
  readSourceMemory,
  type SourceCounts,
} from './source-health.ts'

const title = 'Events sources that went quiet'
const label = 'source-health'

interface Issue {
  number: number
  title: string
  body: string | null
  pull_request?: unknown
}

export async function reportSourceHealth(
  report: SourceCounts,
  env: NodeJS.ProcessEnv,
  fetcher: Fetcher = fetch,
  drops?: string[],
) {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SERVER_URL, GITHUB_RUN_ID } =
    env
  if (
    !GITHUB_TOKEN ||
    !GITHUB_REPOSITORY ||
    !GITHUB_SERVER_URL ||
    !GITHUB_RUN_ID
  ) {
    throw new Error('Missing GitHub configuration for the source health report')
  }
  const repo = `${env.GITHUB_API_URL ?? 'https://api.github.com'}/repos/${GITHUB_REPOSITORY}`
  async function request(
    path: string,
    method = 'GET',
    payload?: object,
    missingOk = false,
  ) {
    const response = await fetcher(repo + path, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: payload && JSON.stringify(payload),
    })
    if (!response.ok && !(missingOk && response.status === 404)) {
      throw new Error(`GitHub ${method} ${path} returned ${response.status}`)
    }
    return response
  }

  let issue: Issue | undefined
  for (let page = 1; !issue; page++) {
    const response = await request(
      `/issues?state=all&labels=${label}&per_page=100&page=${page}`,
    )
    const issues = (await response.json()) as Issue[]
    issue = issues.find((item) => item.title === title && !item.pull_request)
    if (issues.length < 100) break
  }

  const date = toPerthIso(new Date(report.generated)).slice(0, 10)
  const result = compareSourceHealth(
    readSourceMemory(issue?.body ?? ''),
    report,
    date,
  )
  if (drops) {
    const places = drops.length
      ? drops.map((drop) => '- ' + drop).join('\n')
      : 'No kind lost coverage in more than 20 suburbs.'
    result.body += '\n\n## Places\n\n' + places
  }
  const changes = [
    ...result.newlyQuiet.map((source) => `- ${source} went quiet`),
    ...result.newlyFailed.map((source) => `- ${source} failed`),
  ]

  if (!issue) {
    if (
      (await request(`/labels/${label}`, 'GET', undefined, true)).status === 404
    ) {
      await request('/labels', 'POST', { name: label, color: 'd4c5f9' })
    }
    const created = await request('/issues', 'POST', {
      title,
      labels: [label],
      body: changes.length ? 'Checking event sources.' : result.body,
    })
    issue = (await created.json()) as Issue
    if (!changes.length) return
  }

  // Save the new state after notifying, so a failed comment can be retried.
  if (changes.length) {
    const run = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`
    await request(`/issues/${issue.number}/comments`, 'POST', {
      body: `${changes.join('\n')}\n\n[Deploy run](${run})`,
    })
  }
  await request(`/issues/${issue.number}`, 'PATCH', { body: result.body })
}

async function main(path: string) {
  let text: string
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
  const coverage = await readCoverage(join(dirname(path), 'coverage.json'))
  await reportSourceHealth(
    JSON.parse(text) as SourceCounts,
    process.env,
    fetch,
    coverage?.drops,
  )
}

if (import.meta.main) await main(process.argv[2] ?? 'data/source-counts.json')
