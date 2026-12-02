import { parentPort, workerData } from 'node:worker_threads'
import {
  ALL_BUILD_TIERS,
  ALL_ENEMY_QUALITIES,
  ALL_ENEMY_STYLES,
  ALL_MANUAL_IDS,
  REPRESENTATIVE_LAYERS,
  STYLE_ENEMY_TEMPLATES,
  buildSimLoadout,
  defaultStrategyForTier,
  runSimulatedBattle,
} from './strategies'
import type { EnemyQuality, EnemyStyle, RealmIndex } from '../engine/types'

export interface WorkerSliceInput {
  workerId: number
  realms: RealmIndex[]
  battlesPerCell: number
  seedPrefix: string
}

export interface BucketStats {
  wins: number
  battles: number
  strikesSum: number
  totalDmgSum: number
  maxDmg: number
  lossRemHpSum: number
  losses: number
}

export interface FailureSample {
  seed: string
  realm: RealmIndex
  layer: number
  manualId: string
  style: EnemyStyle
  quality: EnemyQuality
  tier: string
  remainingHpRatio: number
  totalDamage: number
}

export interface WorkerSliceOutput {
  totalBattles: number
  overflowCount: number
  infiniteGuardCount: number
  byManual: Record<string, BucketStats>
  byManualStandard: Record<string, BucketStats>
  byQuality: Record<string, BucketStats>
  byQualityStandard: Record<string, BucketStats>
  byRealm: Record<number, BucketStats>
  byRealmStandard: Record<number, BucketStats>
  byTier: Record<string, BucketStats>
  byManualStyle: Record<string, BucketStats> // `${manualId}|${style}` (standard tier)
  byManualQuality: Record<string, BucketStats> // `${manualId}|${quality}` (standard tier)
  cardStats: Record<string, { plays: number; winBattles: number; battles: number }>
  // Reservoir sample of totalDamage per manual (standard tier) for P50/P95
  manualDmgSamples: Record<string, number[]>
  failureSamples: FailureSample[]
}

function emptyBucket(): BucketStats {
  return { wins: 0, battles: 0, strikesSum: 0, totalDmgSum: 0, maxDmg: 0, lossRemHpSum: 0, losses: 0 }
}

function addBucket(
  b: BucketStats,
  victory: boolean,
  strikes: number,
  totalDamage: number,
  remainingHpRatio: number,
): void {
  b.battles++
  if (victory) b.wins++
  else {
    b.losses++
    b.lossRemHpSum += remainingHpRatio
  }
  b.strikesSum += strikes
  b.totalDmgSum += totalDamage
  if (totalDamage > b.maxDmg) b.maxDmg = totalDamage
}

function runSlice(input: WorkerSliceInput): WorkerSliceOutput {
  const out: WorkerSliceOutput = {
    totalBattles: 0,
    overflowCount: 0,
    infiniteGuardCount: 0,
    byManual: {},
    byManualStandard: {},
    byQuality: {},
    byQualityStandard: {},
    byRealm: {},
    byRealmStandard: {},
    byTier: {},
    byManualStyle: {},
    byManualQuality: {},
    cardStats: {},
    manualDmgSamples: {},
    failureSamples: [],
  }

  for (const m of ALL_MANUAL_IDS) {
    out.byManual[m] = emptyBucket()
    out.byManualStandard[m] = emptyBucket()
    out.manualDmgSamples[m] = []
  }
  for (const q of ALL_ENEMY_QUALITIES) {
    out.byQuality[q] = emptyBucket()
    out.byQualityStandard[q] = emptyBucket()
  }
  for (const t of ALL_BUILD_TIERS) out.byTier[t] = emptyBucket()

  const sampleStride = Math.max(1, Math.floor(input.battlesPerCell / 5))

  for (const realm of input.realms) {
    out.byRealm[realm] = emptyBucket()
    out.byRealmStandard[realm] = emptyBucket()

    for (const layer of REPRESENTATIVE_LAYERS) {
      for (const tier of ALL_BUILD_TIERS) {
        const isStd = tier === 'standard'
        for (const manualId of ALL_MANUAL_IDS) {
          const loadout = buildSimLoadout(realm, layer, manualId, tier)
          const strategy = defaultStrategyForTier(tier, manualId)

          for (const style of ALL_ENEMY_STYLES) {
            const templates = STYLE_ENEMY_TEMPLATES[style]
            const msKey = `${manualId}|${style}`
            if (isStd && !out.byManualStyle[msKey]) out.byManualStyle[msKey] = emptyBucket()

            for (const quality of ALL_ENEMY_QUALITIES) {
              const mqKey = `${manualId}|${quality}`
              if (isStd && !out.byManualQuality[mqKey]) out.byManualQuality[mqKey] = emptyBucket()

              for (let i = 0; i < input.battlesPerCell; i++) {
                const tplId = templates[i % templates.length]
                // True paired-seed across all 5 manuals (WF-006): omit manualId from seed!
                const seed = `${input.seedPrefix}-${realm}-${layer}-${style}-${quality}-${tier}-${i}`
                const res = runSimulatedBattle({
                  realm,
                  layer,
                  loadout,
                  enemyTemplateId: tplId,
                  enemyQuality: quality,
                  strategy,
                  seed,
                })

                out.totalBattles++
                if (res.hadOverflow) out.overflowCount++
                if (res.hadInfiniteGuard) out.infiniteGuardCount++

                addBucket(out.byManual[manualId], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)
                addBucket(out.byQuality[quality], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)
                addBucket(out.byRealm[realm], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)
                addBucket(out.byTier[tier], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)

                if (isStd) {
                  addBucket(out.byManualStandard[manualId], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)
                  addBucket(out.byQualityStandard[quality], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)
                  addBucket(out.byRealmStandard[realm], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)
                  addBucket(out.byManualStyle[msKey], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)
                  addBucket(out.byManualQuality[mqKey], res.victory, res.strikes, res.totalDamage, res.remainingHpRatio)

                  if (i % sampleStride === 0 && out.manualDmgSamples[manualId].length < 4000) {
                    out.manualDmgSamples[manualId].push(Math.round(res.totalDamage))
                  }
                  if (!res.victory && quality === '普通' && out.failureSamples.length < 25) {
                    out.failureSamples.push({
                      seed,
                      realm,
                      layer,
                      manualId,
                      style,
                      quality,
                      tier,
                      remainingHpRatio: Number(res.remainingHpRatio.toFixed(3)),
                      totalDamage: Math.round(res.totalDamage),
                    })
                  }
                }

                // Track card contribution (sampled every 5 battles to keep overhead minimal)
                if (i % 5 === 0) {
                  for (const [cid, plays] of Object.entries(res.cardsPlayedCount)) {
                    const cs = (out.cardStats[cid] ??= { plays: 0, winBattles: 0, battles: 0 })
                    cs.plays += plays
                    cs.battles += 1
                    if (res.victory) cs.winBattles += 1
                  }
                }
              }
            }
          }
        }
      }
    }
    // End of realm loop progress log
    console.log(`[Worker ${input.workerId}] Realm ${realm} finished (${out.totalBattles.toLocaleString()} battles so far)`)
  }

  return out
}

if (parentPort && workerData) {
  const result = runSlice(workerData as WorkerSliceInput)
  parentPort.postMessage(result)
}
