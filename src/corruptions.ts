import rawStatuses from './corruption-statuses.json'
import rawEnemyCorruptions from './enemy-corruptions.json'
import rawTempOpportunities from './temp-opportunities.json'
import rawOpportunityConfig from './opportunity-config.json'
import type {
  BattleRules,
  BoonRequires,
  CardBattleStatus,
  CorruptionStatusDef,
  EnemyCorruptionConfig,
  EnemyRank,
  FiveElement,
  RiskBoonDef,
  TempBoonDef
} from './types'

export const corruptionStatuses: CorruptionStatusDef[] = rawStatuses as CorruptionStatusDef[]
export const corruptionById: Record<string, CorruptionStatusDef> = Object.fromEntries(
  corruptionStatuses.map(s => [s.id, s])
)

export const tempBoons: TempBoonDef[] = rawTempOpportunities.tempBoons as TempBoonDef[]
export const riskBoons: RiskBoonDef[] = rawTempOpportunities.riskBoons as RiskBoonDef[]
export const tempBoonById: Record<string, TempBoonDef> = Object.fromEntries(tempBoons.map(b => [b.id, b]))
export const riskBoonById: Record<string, RiskBoonDef> = Object.fromEntries(riskBoons.map(b => [b.id, b]))

export const opportunityConfig = rawOpportunityConfig

type EnemyCorruptionTable = {
  budgets: Record<'normal' | 'elite' | 'rare' | 'boss' | 'special', { min: number; max: number }>
  elementPools: Record<string, {
    statuses: string[]
    skillName: string
    skillText: string
    targetStrategy: EnemyCorruptionConfig['targetStrategy']
  }>
  templateOverrides: Record<string, {
    skillName: string
    skillText: string
    statuses: string[]
    targetStrategy: EnemyCorruptionConfig['targetStrategy']
    allowBreakHalfLimit?: boolean
    lowHpSkill?: EnemyCorruptionConfig['lowHpSkill']
  }>
}

const enemyCorruptionTable = rawEnemyCorruptions as EnemyCorruptionTable

export function buildEnemyCorruptionConfig(params: {
  template: string
  element?: FiveElement
  boss: boolean
  rank?: EnemyRank
}): EnemyCorruptionConfig {
  const tier: keyof EnemyCorruptionTable['budgets'] = params.boss
    ? 'boss'
    : params.rank === 'rare'
      ? 'rare'
      : params.rank === 'elite'
        ? 'elite'
        : params.rank === 'special'
          ? 'special'
          : 'normal'
  const budget = enemyCorruptionTable.budgets[tier]
  const override = enemyCorruptionTable.templateOverrides[params.template]
  const byElement = params.element ? enemyCorruptionTable.elementPools[params.element] : undefined
  const picked = override ?? byElement ?? enemyCorruptionTable.elementPools['金']
  return {
    minCorruptions: budget.min,
    maxCorruptions: budget.max,
    allowedStatuses: [...picked.statuses],
    skillName: picked.skillName,
    skillText: picked.skillText,
    targetStrategy: picked.targetStrategy,
    ...(override?.allowBreakHalfLimit ? { allowBreakHalfLimit: true } : {}),
    ...(override?.lowHpSkill ? { lowHpSkill: { ...override.lowHpSkill } } : {})
  }
}

export function isBoonLegalForRules(requires: BoonRequires | undefined, rules: BattleRules): boolean {
  if (!requires) return true
  if (requires.allowSkill && !rules.allowSkill) return false
  if (requires.allowDiscard && (rules.maxDiscards <= 0 || rules.locksDiscards)) return false
  if (requires.minAttacks !== undefined && rules.maxAttacks < requires.minAttacks) return false
  if (requires.minHandSize !== undefined && rules.handSize < requires.minHandSize) return false
  return true
}

export function formatCorruptionBadge(status: CardBattleStatus): string {
  const def = corruptionById[status.id]
  if (!def) return status.id
  return def.maxStacks > 1 && status.stacks > 1 ? `${def.name}${status.stacks}层` : def.name
}

export function describeCorruptionStatus(status: CardBattleStatus): string {
  const def = corruptionById[status.id]
  if (!def) return ''
  if (def.id === 'wither') {
    const pct = Math.min(def.maxStacks, Math.max(0, status.stacks)) * 20
    return pct > 0 ? `枯竭(${status.stacks}层)：自身数值 -${pct}%` : '枯竭：每滞留1轮数值 -20%（最多3层）'
  }
  if (def.id === 'chill-poison') {
    const pct = Math.min(def.maxStacks, Math.max(0, status.stacks)) * 5
    return pct > 0 ? `寒毒(${status.stacks}层)：滞手终伤 -${pct}%` : '寒毒：每滞留1轮滞手终伤 -5%（最多3层）'
  }
  return `${def.name}：${def.shortText}`
}
