import type { Copy, Run } from '../engine'

export type BuildRecord = {
  id: string
  path?: string
  seed: string
  stage: number
  won: boolean
  peak: string
  date: number
  gear: string[]
  gearLevels: Record<string, number>
  resonanceLevels: Record<string, number>
  deck: Copy[]
  cultivation: string[]
}

export type Records = {
  highest: string
  clears: number
  builds: BuildRecord[]
}

export function emptyRecords(): Records {
  return { highest: '0', clears: 0, builds: [] }
}

export function recordRun(records: Records, run: Run): Records {
  const runPeak = run.peakDamage ?? String(run.last?.damage ?? '0')
  const highest = BigInt(runPeak) > BigInt(records.highest) ? runPeak : records.highest
  if (!run.recordId || (run.phase !== 'won' && run.phase !== 'lost') || records.builds.some(build => build.id === run.recordId)) {
    return highest === records.highest ? records : { ...records, highest }
  }
  const build: BuildRecord = {
    id: run.recordId,
    path: run.path,
    seed: run.seed,
    stage: run.stage + 1,
    won: run.phase === 'won',
    peak: run.peakDamage,
    date: Date.now(),
    gear: [...run.gear],
    gearLevels: { ...run.gearLevels },
    resonanceLevels: { ...run.resonanceLevels },
    deck: run.deck.map(copy => ({ ...copy })),
    cultivation: [...run.cultivation]
  }
  return { highest, clears: records.clears + Number(build.won), builds: [build, ...records.builds] }
}
