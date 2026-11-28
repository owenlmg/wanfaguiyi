import rawManuals from './manuals.json'
import rawTreasures from './treasures.json'
import { isBoonLegalForRules, riskBoonById, tempBoonById } from './corruptions'
import type {
  ActiveBoon,
  BattleRules,
  Card,
  ManualConfig,
  MasteryBonus,
  MasteryStage,
  RuleModifier,
  TreasureConfig
} from './types'

export const BASE_BATTLE_RULES: Readonly<BattleRules> = {
  deckCapacity: 12,
  handSize: 5,
  minPlayCards: 1,
  maxPlayCards: 3,
  maxAttacks: 4,
  maxDiscards: 2,
  treasureSlots: 0,
  skillEnergyMax: 100,
  basePowerMultiplier: 1.0,
  finalDamageMultiplier: 1.0,
  skillPowerMultiplier: 1.0,
  allowSkill: true,
  allowZeroCards: false,
  extraRecycleCount: 0,
  equipmentPowerBonus: 0,
  treasureScaleBonus: 0,
  freeDiscardPerBattle: 0
}

export const RULE_BOUNDS = {
  deckCapacity: [8, 16] as const,
  handSize: [3, 7] as const,
  minPlayCards: [0, 1] as const,
  maxPlayCards: [1, 5] as const,
  maxAttacks: [2, 6] as const,
  maxDiscards: [0, 4] as const,
  treasureSlots: [0, 1] as const,
  skillEnergyMax: [60, 150] as const,
  extraRecycleCount: [0, 2] as const
}

export const MASTERY_THRESHOLDS: { stage: MasteryStage; clears: number }[] = [
  { stage: '入门', clears: 0 },
  { stage: '小成', clears: 10 },
  { stage: '大成', clears: 30 },
  { stage: '圆满', clears: 80 }
]

export const manualConfigs: ManualConfig[] = rawManuals as ManualConfig[]
export const manualConfigById: Record<string, ManualConfig> = Object.fromEntries(
  manualConfigs.map(item => [item.id, item])
)

export const treasureConfigs: TreasureConfig[] = rawTreasures as TreasureConfig[]
export const treasureConfigById: Record<string, TreasureConfig> = Object.fromEntries(
  treasureConfigs.map(item => [item.id, item])
)

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function masteryInfoFor(manualId: string, clears = 0): {
  stage: MasteryStage
  clears: number
  nextStage: MasteryStage | null
  nextClears: number | null
  bonus: MasteryBonus
  mechanicDelta: number
} {
  const config = manualConfigById[manualId]
  const tiers: MasteryBonus[] = config?.mastery?.length
    ? config.mastery
    : MASTERY_THRESHOLDS.map(t => ({ ...t, summary: t.stage === '入门' ? '基础规则' : `伤害系数 +${t.clears >= 80 ? 10 : t.clears >= 30 ? 6 : 3}%` }))
  let active: MasteryBonus = tiers[0]
  let nextStage: MasteryStage | null = null
  let nextClears: number | null = null
  for (let i = 0; i < tiers.length; i++) {
    if (clears >= tiers[i].clears) {
      active = tiers[i]
      nextStage = tiers[i + 1]?.stage ?? null
      nextClears = tiers[i + 1]?.clears ?? null
    }
  }
  return {
    stage: active.stage,
    clears,
    nextStage,
    nextClears,
    bonus: active,
    mechanicDelta: active.mechanicDelta ?? 0
  }
}

function applyRuleModifier(rules: BattleRules, mod: RuleModifier, isManual: boolean) {
  if (mod.key === 'allowSkill' || mod.key === 'allowZeroCards') {
    rules[mod.key] = Boolean(mod.value)
    return
  }
  if (mod.key === 'treasureSlots' && !isManual) {
    // Treasures cannot self-unlock treasure slots!
    return
  }
  if (mod.key === 'maxDiscards' && !isManual && rules.locksDiscards && rules.maxDiscards === 0) {
    // Hard ban on discards (e.g. 烈阳焚天诀 / 天衍四九经) cannot be bypassed by treasures/realms.
    return
  }
  if (mod.key === 'freeDiscardPerBattle' && rules.maxDiscards === 0) {
    return
  }
  const numVal = Number(mod.value)
  const current = Number(rules[mod.key])
  if (mod.mode === 'set') {
    rules[mod.key] = numVal
    if (isManual && mod.key === 'handSize') rules.locksHandSize = true
    if (isManual && mod.key === 'maxDiscards') rules.locksDiscards = true
  } else if (mod.mode === 'add') {
    rules[mod.key] = current + numVal
  } else if (mod.mode === 'mul') {
    rules[mod.key] = current * numVal
  }
}

export function resolveBattleRules(options: {
  manualId: string
  manualClears?: number
  treasureId?: string | null
  extraTreasureSlotUnlocked?: boolean
  realmHandBonus?: number
  realmRedrawBonus?: number
  cultivationHandBonus?: number
  cultivationRedrawBonus?: number
  activeBoons?: ActiveBoon[]
}): BattleRules {
  const rules: BattleRules = { ...BASE_BATTLE_RULES }
  const manual = manualConfigById[options.manualId]

  // 1. Main manual rules (also resolves treasureSlots before treasures!)
  if (manual) {
    for (const mod of manual.ruleModifiers) applyRuleModifier(rules, mod, true)
  }

  // Optional external opportunity unlock for treasure slot
  if (options.extraTreasureSlotUnlocked) {
    rules.treasureSlots = Math.min(1, rules.treasureSlots + 1)
  }

  // 2. Manual mastery modifiers (never infinitely scales hand/play/slots)
  const mastery = masteryInfoFor(options.manualId, options.manualClears ?? 0)
  if (mastery.bonus?.ruleModifiers) {
    for (const mod of mastery.bonus.ruleModifiers) {
      if (mod.key === 'handSize' || mod.key === 'maxPlayCards' || mod.key === 'treasureSlots' || mod.key === 'maxAttacks') continue
      applyRuleModifier(rules, mod, false)
    }
  } else if (!manual && mastery.clears >= 10) {
    // Gentle mastery curve for legacy manuals
    const bump = mastery.clears >= 80 ? 0.10 : mastery.clears >= 30 ? 0.06 : 0.03
    rules.finalDamageMultiplier += bump
  }

  // 3. Treasure rules (ONLY when treasure slot is open AND treasure equipped; cannot self-unlock!)
  if (rules.treasureSlots >= 1 && options.treasureId) {
    const treasure = treasureConfigById[options.treasureId]
    if (treasure?.ruleModifiers) {
      for (const mod of treasure.ruleModifiers) applyRuleModifier(rules, mod, false)
    }
  }

  // 4. Realm & legacy cultivation bonuses (respect manual hard locks!)
  const handBonus = (options.realmHandBonus ?? 0) + (options.cultivationHandBonus ?? 0)
  if (handBonus > 0 && !rules.locksHandSize) {
    rules.handSize += handBonus
  }
  const redrawBonus = (options.realmRedrawBonus ?? 0) + (options.cultivationRedrawBonus ?? 0)
  if (redrawBonus > 0 && !(rules.locksDiscards && rules.maxDiscards === 0)) {
    rules.maxDiscards += redrawBonus
  }

  // 5. Temporary & High-Risk Opportunity rules (strictly respecting core manual locks & paired benefit/cost!)
  if (options.activeBoons?.length) {
    for (const boon of options.activeBoons) {
      if (boon.remaining <= 0) continue
      const def = boon.kind === 'risk' ? riskBoonById[boon.id] : tempBoonById[boon.id]
      if (!def || def.duration !== 'nextBattle') continue
      // Anti-cheese check: risk boon benefit & cost only apply if current rules still pay the cost!
      if (!isBoonLegalForRules(def.requires, rules)) continue
      const eff = def.effects
      if (eff.handSizeBonus) rules.handSize += eff.handSizeBonus
      if (eff.handSizeMod) rules.handSize += eff.handSizeMod
      if (eff.maxPlayBonus) rules.maxPlayCards += eff.maxPlayBonus
      if (eff.discardBonus && !(rules.locksDiscards && rules.maxDiscards === 0)) {
        rules.maxDiscards += eff.discardBonus
      }
      if (eff.disableDiscard) {
        rules.maxDiscards = 0
        rules.locksDiscards = true
      }
      if (eff.attackBonus) rules.maxAttacks += eff.attackBonus
      if (eff.attackMod) rules.maxAttacks += eff.attackMod
      if (eff.basePowerPct) rules.basePowerMultiplier += eff.basePowerPct / 100
      if (eff.disableSkill) rules.allowSkill = false
    }
  }

  // 6. Legal clamping & invariants
  rules.deckCapacity = clamp(Math.round(rules.deckCapacity), RULE_BOUNDS.deckCapacity[0], RULE_BOUNDS.deckCapacity[1])
  rules.handSize = clamp(Math.round(rules.handSize), RULE_BOUNDS.handSize[0], RULE_BOUNDS.handSize[1])
  rules.maxPlayCards = clamp(Math.round(rules.maxPlayCards), RULE_BOUNDS.maxPlayCards[0], Math.min(RULE_BOUNDS.maxPlayCards[1], rules.handSize))
  rules.minPlayCards = rules.allowZeroCards ? 0 : clamp(Math.round(rules.minPlayCards), 0, rules.maxPlayCards)
  rules.maxAttacks = clamp(Math.round(rules.maxAttacks), RULE_BOUNDS.maxAttacks[0], RULE_BOUNDS.maxAttacks[1])
  rules.maxDiscards = clamp(Math.round(rules.maxDiscards), RULE_BOUNDS.maxDiscards[0], RULE_BOUNDS.maxDiscards[1])
  rules.treasureSlots = clamp(Math.round(rules.treasureSlots), RULE_BOUNDS.treasureSlots[0], RULE_BOUNDS.treasureSlots[1])
  rules.skillEnergyMax = clamp(Math.round(rules.skillEnergyMax), RULE_BOUNDS.skillEnergyMax[0], RULE_BOUNDS.skillEnergyMax[1])
  rules.extraRecycleCount = clamp(Math.round(rules.extraRecycleCount), RULE_BOUNDS.extraRecycleCount[0], RULE_BOUNDS.extraRecycleCount[1])
  rules.freeDiscardPerBattle = rules.maxDiscards > 0 ? clamp(Math.round(rules.freeDiscardPerBattle), 0, 1) : 0
  rules.basePowerMultiplier = Math.max(0.2, Math.round(rules.basePowerMultiplier * 1000) / 1000)
  rules.finalDamageMultiplier = Math.max(0.2, Math.round(rules.finalDamageMultiplier * 1000) / 1000)
  rules.skillPowerMultiplier = Math.max(0.5, Math.round(rules.skillPowerMultiplier * 1000) / 1000)

  return rules
}

export type RuleDiffRow = {
  label: string
  before: string
  after: string
  changed: boolean
}

export function compareManualRules(current: BattleRules, candidate: BattleRules): RuleDiffRow[] {
  const fmtPct = (v: number) => '×' + v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  const rows: [string, string, string][] = [
    ['手牌数量', `${current.handSize} 张`, `${candidate.handSize} 张`],
    ['出牌上限', `${current.maxPlayCards} 张`, `${candidate.maxPlayCards} 张`],
    ['出招次数', `${current.maxAttacks} 次`, `${candidate.maxAttacks} 次`],
    ['弃牌次数', `${current.maxDiscards} 次`, `${candidate.maxDiscards} 次`],
    ['牌组容量', `${current.deckCapacity} 张`, `${candidate.deckCapacity} 张`],
    ['伤害修正', fmtPct(current.finalDamageMultiplier), fmtPct(candidate.finalDamageMultiplier)],
    ['神通规则', current.allowSkill ? `上限 ${current.skillEnergyMax}` : '禁用', candidate.allowSkill ? `上限 ${candidate.skillEnergyMax}` : '禁用'],
    ['法宝槽位', `${current.treasureSlots} 个`, `${candidate.treasureSlots} 个`]
  ]
  return rows.map(([label, before, after]) => ({ label, before, after, changed: before !== after }))
}

/** Identify obvious condition mismatches between an auxiliary card and the current BattleRules / Equipment */
export function cardRuleMismatchReason(card: Card, rules: BattleRules, equippedWeapon?: string): string | null {
  if (card.slot !== '辅助' || card.curse) return null
  for (const eff of card.effects) {
    const cond = eff.when
    if (!cond) continue
    if (cond.kind === 'selected' && Number(cond.value) > rules.maxPlayCards) {
      return `需恰选 ${cond.value} 张，当前出牌上限 ${rules.maxPlayCards}`
    }
    if (cond.kind === 'minSelected' && Number(cond.value) > rules.maxPlayCards) {
      return `需至少 ${cond.value} 张，当前出牌上限 ${rules.maxPlayCards}`
    }
    if (cond.kind === 'diverse' && Number(cond.value) > rules.maxPlayCards) {
      return `需 ${cond.value} 种属性，当前出牌上限 ${rules.maxPlayCards}`
    }
    if ((cond.kind === 'afterRedraw' || cond.kind === 'discarded') && rules.maxDiscards === 0) {
      return '需弃牌触发，当前功法禁止弃牌'
    }
    if (cond.kind === 'attack' && Number(cond.value) > rules.maxAttacks) {
      return `需第 ${cond.value} 招触发，当前出招上限 ${rules.maxAttacks}`
    }
    if (cond.kind === 'hasTreasureSlot' && rules.treasureSlots === 0) {
      return '需开放法宝槽位'
    }
    if (cond.kind === 'qiMin' && !rules.allowSkill) {
      return '当前功法禁用神通'
    }
    if (cond.kind === 'weapon' && equippedWeapon && cond.value !== equippedWeapon) {
      return `需装备${cond.value}类武器`
    }
  }
  return null
}
