import type { Run } from '../engine'

/** IndexedDB keeps the original run key and phase. Older safe integers migrate exactly. */
export function migrateRun(saved: unknown): Run | null {
  if (saved == null) return null
  if (typeof saved !== 'object' || !('seed' in saved) || !('damage' in saved)) throw new Error('存档格式无效')
  const run = structuredClone(saved) as Run
  if (typeof run.damage === 'number') {
    const legacyTargets = [580, 590, 650, 735, 830, 900, 1010, 1130]
    run.legacyStageTarget ??= legacyTargets[run.stage]
    run.damage = BigInt(run.damage).toString()
  } else if (!/^\d+$/.test(run.damage)) {
    throw new Error('存档伤害格式无效')
  }
  run.gearLevels ??= {}
  run.resonanceLevels ??= {}
  run.permanentP ??= '0'
  run.cultivation ??= []
  run.breakthroughOffers ??= []
  run.drawBonus ??= 0
  run.redrawPending ??= false
  run.usedRedraws ??= Math.max(0, 2 - run.redraws)
  if (run.last) {
    run.last.p = typeof run.last.p === 'number' ? BigInt(run.last.p).toString() : String(run.last.p)
    run.last.damage = typeof run.last.damage === 'number' ? BigInt(run.last.damage).toString() : String(run.last.damage)
  }
  run.peakDamage ??= run.last?.damage ?? '0'
  return run
}
