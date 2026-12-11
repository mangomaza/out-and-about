export interface SourceCounts {
  generated: string
  counts: Record<string, number>
  failures: Record<string, string>
}

interface SourceMemory {
  count: number
  lastGoodCount?: number
  lastSeen?: string
  quietSince?: string
  failedSince?: string
  failure?: string
}

export type SourceMemoryByName = Record<string, SourceMemory>

export function readSourceMemory(body: string): SourceMemoryByName | undefined {
  const block = body.match(/^<!-- source-health (.+) -->$/m)
  return block ? (JSON.parse(block[1]) as SourceMemoryByName) : undefined
}

// Scraper errors can contain markup, line breaks or mentions from the upstream site.
function tableText(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(
      /[&<>|@\x60*_[\]~\\]/g,
      (character) => `&#${character.charCodeAt(0)};`,
    )
}

export function compareSourceHealth(
  previous: SourceMemoryByName | undefined,
  { counts, failures }: Pick<SourceCounts, 'counts' | 'failures'>,
  date: string,
) {
  const memory = new Map(Object.entries(previous ?? {}))
  const sources = [
    ...new Set([...Object.keys(counts), ...Object.keys(failures)]),
  ].sort((a, b) => a.localeCompare(b))
  const quiet: string[] = []
  const failed: string[] = []
  const newlyQuiet: string[] = []
  const newlyFailed: string[] = []
  const rows: string[] = []

  for (const source of sources) {
    const before = memory.get(source)
    const count = counts[source] ?? 0
    const lastGood = before?.lastGoodCount ?? 0
    const failure = Object.hasOwn(failures, source)
      ? failures[source]
      : undefined
    let current: SourceMemory

    if (failure !== undefined) {
      failed.push(source)
      if (!before?.failedSince) newlyFailed.push(source)
      current = {
        ...before,
        count,
        failure,
        failedSince: before?.failedSince ?? date,
      }
    } else {
      // A small council with one or two events in the window hits zero whenever they end.
      const isQuiet =
        count === 0
          ? Boolean(before?.lastSeen) && lastGood >= 3
          : lastGood >= 10 && count * 5 < lastGood * 2
      current = { count, lastSeen: count > 0 ? date : before?.lastSeen }
      if (isQuiet) {
        quiet.push(source)
        if (!before?.quietSince) newlyQuiet.push(source)
        current.quietSince = before?.quietSince ?? date
      }
      current.lastGoodCount = isQuiet ? before?.lastGoodCount : count
    }

    memory.set(source, current)
    if (current.failedSince || current.quietSince) {
      const now =
        failure === undefined ? count : `Failed: ${tableText(failure)}`
      rows.push(
        `| ${tableText(source)} | ${now} | ${current.lastGoodCount ?? 'none'} | ${current.quietSince ?? current.failedSince} |`,
      )
    }
  }

  const nextMemory = Object.fromEntries(memory)
  // A failure reason must not be able to terminate the HTML comment.
  const json = JSON.stringify(nextMemory)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
  const summary = rows.length
    ? [
        '| Source | Now | Last good count | Quiet since |',
        '| --- | --- | --- | --- |',
        ...rows,
      ].join('\n')
    : 'No sources went quiet or failed.'
  return {
    memory: nextMemory,
    quiet,
    failed,
    newlyQuiet,
    newlyFailed,
    body: `${summary}\n\n<!-- source-health ${json} -->`,
  }
}
