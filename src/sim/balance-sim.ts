import { mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { build } from 'esbuild'
import { CARD_BY_ID } from '../data/cards'
import {
  ALL_BUILD_TIERS,
  ALL_ENEMY_QUALITIES,
  ALL_ENEMY_STYLES,
  ALL_MANUAL_IDS,
} from './strategies'
import type { BucketStats, FailureSample, WorkerSliceInput, WorkerSliceOutput } from './balance-worker'
import type { RealmIndex } from '../engine/types'

function wilson95(wins: number, n: number): [number, number] {
  if (n <= 0) return [0, 0]
  const z = 1.95996398454
  const p = wins / n
  const denom = 1 + (z * z) / n
  const center = (p + (z * z) / (2 * n)) / denom
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom
  return [
    Number((Math.max(0, center - half) * 100).toFixed(2)),
    Number((Math.min(1, center + half) * 100).toFixed(2)),
  ]
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * q)))
  return sorted[idx]
}

function mergeBucket(target: BucketStats, src: BucketStats): void {
  target.wins += src.wins
  target.battles += src.battles
  target.strikesSum += src.strikesSum
  target.totalDmgSum += src.totalDmgSum
  if (src.maxDmg > target.maxDmg) target.maxDmg = src.maxDmg
  target.lossRemHpSum += src.lossRemHpSum
  target.losses += src.losses
}

function formatBucket(b: BucketStats) {
  const rate = b.battles > 0 ? Number(((b.wins / b.battles) * 100).toFixed(2)) : 0
  const ci95 = wilson95(b.wins, b.battles)
  return {
    wins: b.wins,
    battles: b.battles,
    winRatePct: rate,
    ci95Pct: ci95,
    avgStrikes: b.battles > 0 ? Number((b.strikesSum / b.battles).toFixed(2)) : 0,
    avgDamage: b.battles > 0 ? Math.round(b.totalDmgSum / b.battles) : 0,
    maxDamage: Math.round(b.maxDmg),
    avgLossRemHpPct: b.losses > 0 ? Number(((b.lossRemHpSum / b.losses) * 100).toFixed(1)) : 0,
  }
}

async function main() {
  const args = process.argv.slice(2)
  const battlesArg = args.find(a => a.startsWith('--battlesPerCell='))
  const outArg = args.find(a => a.startsWith('--out='))
  const seedArg = args.find(a => a.startsWith('--seed='))

  const battlesPerCell = battlesArg ? Math.max(1, Number(battlesArg.split('=')[1])) : 200
  const outPath = outArg ? outArg.split('=')[1] : 'reports/v4-balance-sim.json'
  const seedPrefix = seedArg ? seedArg.split('=')[1] : 'v4-bal'

  const totalPlanned = 9 * 3 * 5 * 5 * 5 * 3 * battlesPerCell
  const numWorkers = Math.max(1, Math.min(9, os.cpus().length))
  console.log(`[V4 Balance Sim] Building worker bundle (battlesPerCell=${battlesPerCell}, total=${totalPlanned.toLocaleString()}, workers=${numWorkers})...`)

  const tmpDir = path.resolve('.sim-cache')
  mkdirSync(tmpDir, { recursive: true })
  const workerBundlePath = path.join(tmpDir, 'balance-worker.mjs')

  await build({
    entryPoints: [path.resolve('src/sim/balance-worker.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outfile: workerBundlePath,
    minify: false,
  })

  // Partition 9 realms across available workers balanced by workload (higher realms slightly heavier)
  const realmsAll: RealmIndex[] = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  const buckets: RealmIndex[][] = Array.from({ length: numWorkers }, () => [])
  // Interleave realms so every worker gets mixed low/high realms
  for (let i = 0; i < realmsAll.length; i++) {
    buckets[i % numWorkers].push(realmsAll[i])
  }

  const t0 = performance.now()
  const workerPromises = buckets.map((realms, idx) => {
    return new Promise<WorkerSliceOutput>((resolve, reject) => {
      const payload: WorkerSliceInput = {
        workerId: idx,
        realms,
        battlesPerCell,
        seedPrefix,
      }
      const w = new Worker(workerBundlePath, { workerData: payload })
      w.on('message', (msg: WorkerSliceOutput) => resolve(msg))
      w.on('error', err => reject(err))
      w.on('exit', code => {
        if (code !== 0) reject(new Error(`Worker ${idx} exited with code ${code}`))
      })
    })
  })

  const slices = await Promise.all(workerPromises)
  const elapsedSec = (performance.now() - t0) / 1000

  // Aggregate all worker slices
  let totalBattles = 0
  let overflowCount = 0
  let infiniteGuardCount = 0
  const byManual: Record<string, BucketStats> = {}
  const byManualStandard: Record<string, BucketStats> = {}
  const byQuality: Record<string, BucketStats> = {}
  const byQualityStandard: Record<string, BucketStats> = {}
  const byRealm: Record<number, BucketStats> = {}
  const byRealmStandard: Record<number, BucketStats> = {}
  const byTier: Record<string, BucketStats> = {}
  const byManualStyle: Record<string, BucketStats> = {}
  const byManualQuality: Record<string, BucketStats> = {}
  const cardStats: Record<string, { plays: number; winBattles: number; battles: number }> = {}
  const manualDmgSamples: Record<string, number[]> = {}
  const failureSamples: FailureSample[] = []

  const mergeMap = (dest: Record<string, BucketStats>, src: Record<string, BucketStats>) => {
    for (const [k, v] of Object.entries(src)) {
      if (!dest[k]) {
        dest[k] = { ...v }
      } else {
        mergeBucket(dest[k], v)
      }
    }
  }

  for (const s of slices) {
    totalBattles += s.totalBattles
    overflowCount += s.overflowCount
    infiniteGuardCount += s.infiniteGuardCount
    mergeMap(byManual, s.byManual)
    mergeMap(byManualStandard, s.byManualStandard)
    mergeMap(byQuality, s.byQuality)
    mergeMap(byQualityStandard, s.byQualityStandard)
    mergeMap(byRealm as Record<string, BucketStats>, s.byRealm as Record<string, BucketStats>)
    mergeMap(byRealmStandard as Record<string, BucketStats>, s.byRealmStandard as Record<string, BucketStats>)
    mergeMap(byTier, s.byTier)
    mergeMap(byManualStyle, s.byManualStyle)
    mergeMap(byManualQuality, s.byManualQuality)
    for (const [cid, cs] of Object.entries(s.cardStats)) {
      const dst = (cardStats[cid] ??= { plays: 0, winBattles: 0, battles: 0 })
      dst.plays += cs.plays
      dst.winBattles += cs.winBattles
      dst.battles += cs.battles
    }
    for (const [m, arr] of Object.entries(s.manualDmgSamples)) {
      ;(manualDmgSamples[m] ??= []).push(...arr)
    }
    failureSamples.push(...s.failureSamples)
  }

  const manualStdSummary = Object.fromEntries(
    ALL_MANUAL_IDS.map(m => {
      const formatted = formatBucket(byManualStandard[m])
      const sorted = (manualDmgSamples[m] ?? []).slice().sort((a, b) => a - b)
      return [
        m,
        {
          name: CARD_BY_ID[m]?.name ?? m,
          ...formatted,
          p50Damage: quantile(sorted, 0.5),
          p95Damage: quantile(sorted, 0.95),
        },
      ]
    }),
  )

  const stdRates = Object.values(manualStdSummary).map(x => x.winRatePct)
  const crossManualSpreadPct = Number((Math.max(...stdRates) - Math.min(...stdRates)).toFixed(2))

  const report = {
    meta: {
      seedPrefix,
      battlesPerCell,
      totalBattles,
      elapsedSeconds: Number(elapsedSec.toFixed(2)),
      battlesPerSecond: Math.round(totalBattles / Math.max(0.01, elapsedSec)),
      workers: numWorkers,
      overflowCount,
      infiniteGuardCount,
      generatedAt: new Date().toISOString(),
    },
    gates: {
      crossManualSpreadPct,
      normalWinRateStdPct: formatBucket(byQualityStandard['普通']).winRatePct,
      eliteWinRateStdPct: formatBucket(byQualityStandard['精英']).winRatePct,
      tianjiaoWinRateStdPct: formatBucket(byQualityStandard['天骄']).winRatePct,
      jueshiWinRateStdPct: formatBucket(byQualityStandard['绝世']).winRatePct,
    },
    byManualAllTiers: Object.fromEntries(ALL_MANUAL_IDS.map(m => [m, { name: CARD_BY_ID[m]?.name, ...formatBucket(byManual[m]) }])),
    byManualStandard: manualStdSummary,
    byQualityAllTiers: Object.fromEntries(ALL_ENEMY_QUALITIES.map(q => [q, formatBucket(byQuality[q])])),
    byQualityStandard: Object.fromEntries(ALL_ENEMY_QUALITIES.map(q => [q, formatBucket(byQualityStandard[q])])),
    byRealmAllTiers: Object.fromEntries(realmsAll.map(r => [r, formatBucket(byRealm[r])])),
    byRealmStandard: Object.fromEntries(realmsAll.map(r => [r, formatBucket(byRealmStandard[r])])),
    byTier: Object.fromEntries(ALL_BUILD_TIERS.map(t => [t, formatBucket(byTier[t])])),
    matchupMatrixStandard: Object.fromEntries(
      ALL_MANUAL_IDS.map(m => [
        m,
        Object.fromEntries(ALL_ENEMY_STYLES.map(st => [st, formatBucket(byManualStyle[`${m}|${st}`])])),
      ]),
    ),
    manualQualityMatrixStandard: Object.fromEntries(
      ALL_MANUAL_IDS.map(m => [
        m,
        Object.fromEntries(ALL_ENEMY_QUALITIES.map(q => [q, formatBucket(byManualQuality[`${m}|${q}`])])),
      ]),
    ),
    topCards: Object.entries(cardStats)
      .map(([cid, cs]) => ({
        cardId: cid,
        name: CARD_BY_ID[cid]?.name ?? cid,
        plays: cs.plays,
        winRateWhenPlayedPct: cs.battles > 0 ? Number(((cs.winBattles / cs.battles) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.plays - a.plays),
    failureSamples: failureSamples.slice(0, 30),
  }

  mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true })
  writeFileSync(path.resolve(outPath), JSON.stringify(report, null, 2), 'utf8')

  console.log(`\n[V4 Balance Sim] Done! ${totalBattles.toLocaleString()} battles in ${elapsedSec.toFixed(2)}s (${report.meta.battlesPerSecond.toLocaleString()} battles/sec)`)
  console.log('--- Standard Tier Quality Win Rates (Targets: 普通85-95%, 精英65-80%, 天骄35-55%, 绝世10-25%) ---')
  for (const q of ALL_ENEMY_QUALITIES) {
    const x = report.byQualityStandard[q]
    console.log(`  ${q}: ${x.winRatePct}% (95% CI ${x.ci95Pct[0]}%..${x.ci95Pct[1]}%) avgStrikes=${x.avgStrikes} lossRemHP=${x.avgLossRemHpPct}%`)
  }
  console.log(`--- Standard Tier Manual Win Rates (Spread: ${crossManualSpreadPct} pp, Target <= 10 pp) ---`)
  for (const m of ALL_MANUAL_IDS) {
    const x = report.byManualStandard[m]
    console.log(`  ${m} ${x.name}: ${x.winRatePct}% (CI ${x.ci95Pct[0]}..${x.ci95Pct[1]}%) P50=${x.p50Damage} P95=${x.p95Damage} Max=${x.maxDamage}`)
  }
  console.log('--- Standard Tier By Realm ---')
  console.log(realmsAll.map(r => `R${r}:${report.byRealmStandard[r].winRatePct}%`).join(' | '))
  console.log(`Overflow=${overflowCount}, InfiniteGuard=${infiniteGuardCount}, Saved to ${outPath}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
