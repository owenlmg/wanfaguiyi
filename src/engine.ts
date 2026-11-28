import branchConfig from './card-branches.json'
import progression from './progression.json'
import rawCards from './cards.json'
import rawCurses from './curses.json'
import rawEnemies from './enemies.json'
import rawResonances from './resonances.json'
import rawBreakthroughs from './breakthroughs.json'
import rawPaths from './paths.json'
import rawDaoArts from './dao-arts.json'
import { offer } from './legacy/roguelike'
import {
  BASE_BATTLE_RULES,
  manualConfigById,
  masteryInfoFor,
  resolveBattleRules,
  treasureConfigById
} from './rules'
import {
  corruptionById,
  corruptionStatuses,
  describeCorruptionStatus,
  isBoonLegalForRules,
  riskBoonById,
  tempBoonById
} from './corruptions'
import type {
  ActiveBacklash,
  ActiveBoon,
  BattleRules,
  BreakthroughChoice,
  Card,
  CardBattleStatus,
  CardSlot,
  Condition,
  CorruptionStatusDef,
  CurseBacklash,
  CurseCategory,
  CurseInHandRule,
  CurseMeta,
  CursePlayRule,
  DaoArtDefinition,
  DaoArtId,
  Effect,
  EffectOp,
  ElementType,
  Encounter,
  EncounterPhase,
  EnemyCorruptionConfig,
  FiveElement,
  ManualSchool,
  PathDefinition,
  Resonance,
  RiskBoonDef,
  TempBoonDef,
  Ward
} from './types'
import { elementCountering, elementGenerating, elementResistedBy, fiveElements } from './world'

export const SAME_ELEMENT_POWER_BONUSES = [0, 0, 0, 50, 100, 150] as const
export const SAME_ELEMENT_GEAR_POWER_BONUS = 15
export const FIVE_ELEMENTS_POWER_BONUS = 150

export type {
  ActiveBacklash,
  ActiveBoon,
  BattleRules,
  BreakthroughChoice,
  Card,
  CardBattleStatus,
  CardSlot,
  Condition,
  CorruptionStatusDef,
  CurseBacklash,
  CurseCategory,
  CurseInHandRule,
  CurseMeta,
  CursePlayRule,
  DaoArtDefinition,
  DaoArtId,
  Effect,
  EffectOp,
  ElementType,
  Encounter,
  EncounterPhase,
  EnemyCorruptionConfig,
  FiveElement,
  ManualSchool,
  PathDefinition,
  Resonance,
  RiskBoonDef,
  TempBoonDef,
  Ward
}

export const paths: PathDefinition[] = rawPaths
export const resonances: Resonance[] = rawResonances as Resonance[]
export const breakthroughs: BreakthroughChoice[] = rawBreakthroughs as BreakthroughChoice[]
export const daoArts: DaoArtDefinition[] = rawDaoArts as DaoArtDefinition[]
export const daoArtById = Object.fromEntries(daoArts.map(art => [art.id, art])) as Record<DaoArtId, DaoArtDefinition>
const cultivation = Object.fromEntries(breakthroughs.map(choice => [choice.id, choice]))

export const cards: Card[] = rawCards as Card[]
export const curseCards: Card[] = rawCurses as Card[]
export const allCards: Card[] = [...cards, ...curseCards]
export const catalog: Record<string, Card> = Object.fromEntries(allCards.map(card => [card.id, card]))
export const enemies = rawEnemies.filter(enemy => !enemy.rank)

// V2.0: 3 base fixed slots (主功法, 装备, 招式) + 1 conditional 法宝 slot
export const starterGear = ['breath', 'sword', 'palm']
export const gearSlots: CardSlot[] = ['主功法', '装备', '招式']
export const TREASURE_SLOT: CardSlot = '法宝'
export const TREASURE_SLOT_INDEX = 3
export { manualConfigById as manualById, treasureConfigById as treasureById } from './rules'
const starterDeckIds = ['flame', 'rain', 'blade', 'stone', 'bolt', 'wind', 'wood', 'ember', 'ice', 'dust', 'spark', 'leaf']
const starterDeck = starterDeckIds.map(id => catalog[id]).filter(Boolean)
export const branchLevels: number[] = branchConfig.levels
export const branchChoices: { id: string; name: string; effects: Effect[] }[] = branchConfig.choices as { id: string; name: string; effects: Effect[] }[]

export type Copy = {
  uid: number
  id: string
  level: number
  temporary?: boolean
  source?: 'owned' | 'enemy' | 'manual' | 'event'
}
export type Reward = { kind: 'add' | 'remove' | 'copy' | 'upgrade' | 'gear' | 'gearUpgrade' | 'resUpgrade'; id?: string }
export type ExpeditionConfig = {
  enemy: Encounter
  bonusM: string
  handSize: number
  redraws: number
  attacks: number
  campaignGrowth?: boolean
}
export type Run = {
  branchEffects?: Record<string, string[]>
  expedition?: ExpeditionConfig
  recordId?: string
  path?: string
  legacyStageTarget?: number
  peakDamage: string
  seed: string
  rng: number
  phase: 'battle' | 'reward' | 'lost' | 'won'
  stage: number
  damage: string
  attacks: number
  redraws: number
  deck: Copy[]
  gear: string[] // 3 base slots: [主功法, 装备, 招式]
  treasure?: string | null // optional 4th slot when rules.treasureSlots >= 1
  rules?: BattleRules // frozen rule snapshot for this battle
  manualClears?: number // clear count for manual mastery
  owned: string[]
  nextUid: number
  draw: number[]
  discard: number[]
  banished?: number[]
  hand: number[]
  selected: number[]
  gearLevels: Record<string, number>
  resonanceLevels: Record<string, number>
  permanentP: string
  cultivation: string[]
  breakthroughOffers: string[]
  drawBonus: number
  usedRedraws: number
  redrawPending: boolean
  discardOpsForNext?: number
  discardCardsForNext?: number
  freeDiscardUsed?: number
  extraRecyclesUsed?: number
  attacksCompleted?: number
  lastElements?: ElementType[]
  deckExhaustedOnce?: boolean
  activeBacklashes?: ActiveBacklash[]
  curseStacks?: Record<number, number>
  banishedCursesCount?: number
  manualInjectedCurses?: number
  lastCurseNotice?: string
  // V3.0 temporary card-instance corruption & battle boons (never modifies permanent card data!)
  cardStatuses?: Record<number, CardBattleStatus>
  corruptionBudget?: number
  corruptionsApplied?: number
  corruptionShields?: number
  triggeredEnemySkills?: string[]
  lastCorruptedUids?: number[]
  lastCorruptionNotice?: string
  discardedCorruptedForNext?: number
  playedCorruptedCount?: number
  activeBoons?: ActiveBoon[]
  rewards: Reward[]
  claimed: boolean
  last: Result | null
  shuffles: number
  qi?: number
  daoArt?: DaoArtId
  daoArtArmed?: boolean
  continued?: boolean
}

export type ScoreStep = {
  field: 'p' | 'm' | 'r' | 'pierce' | 'damage' | 'grow' | 'draw'
  value: number | string
  label: string
  sources?: string[]
  cue?: 'resonance' | 'ward' | 'dao' | 'expose'
}

export type WardBreakdown = {
  name: string
  ward: Ward
  triggered: boolean
}

export type ElementRelation = {
  enemyElement: FiveElement
  status: 'counter' | 'synergy-counter' | 'resisted' | 'exotic' | 'neutral'
  label: string
  sources: string[]
  exoticLabels?: string[]
}

export type Result = {
  scoreSteps?: ScoreStep[]
  gearR?: string
  auxiliaryR?: string
  rawR?: string
  p: string
  m: string
  r: string
  damage: string
  independentFactor?: string
  resonances: string[]
  steps: string[]
  cut: number
  pierce?: number
  prevented?: number
  matches?: { id: string; name: string; scope: string; sources: string[] }[]
  growth?: string
  insight?: Record<string, string>
  drawBonus?: number
  activeEffects?: Record<string, number[]>
  counter?: { text: string; sources: string[] }
  enemyPhase?: EncounterPhase
  exposed?: boolean
  qiGain?: number
  inHandQiLoss?: number
  hasRandomOutcome?: boolean
  curseNotes?: { kind: 'play' | 'backlash' | 'inHand' | 'banish' | 'gamble'; label: string; source?: string }[]
  wardBreakdown?: WardBreakdown[]
  elementRelation?: ElementRelation
  elementPowerCombos?: { name: string; percent: number; fixedMatches?: number }[]
}

const ratio = (value: number | bigint, precision = 1n) => {
  const scaled = BigInt(value)
  const absolute = scaled < 0n ? -scaled : scaled
  const unit = 100n * precision
  const fraction = String(absolute % unit).padStart(String(unit).length - 1, '0').replace(/0+$/, '')
  return (scaled < 0n ? '-' : '') + String(absolute / unit) + (fraction ? '.' + fraction : '')
}

const opLabel = (op: EffectOp, value: number | bigint, precision = 1n): string => {
  const num = BigInt(value)
  switch (op) {
    case 'p': return num < 0n ? '威力 ' + num : '威力 +' + num
    case 'm': return num < 0n ? '倍率 -' + ratio(-num) : '倍率 +' + ratio(num)
    case 'x': return '倍率 ×' + ratio(num, precision)
    case 'pScale': return '威力 ×' + ratio(num, precision)
    case 'mPerRes': return '每项已触发共鸣使倍率 +' + ratio(num, precision)
    case 'rForce': return '共鸣倍率 ×' + ratio(num, precision)
    case 'insight': return '首通胜利永久威力 +' + num + '（每种装备最多 +' + progression.insightLimit + '）'
    case 'grow': return '本场后续出招威力 +' + num
    case 'draw': return '下招多抽 ' + num + ' 张牌（手牌最多 7 张）'
    case 'echo': {
      const percent = precision === 1n ? String(num) : ratio(num)
      return num < 0n ? '最终伤害 ' + percent + '%' : '追加 ' + percent + '% 基础伤害'
    }
    case 'repeat': return '重触发其他辅助的前 ' + num + ' 项威力、加算倍率或破甲'
    case 'hand': return '每手多抽 ' + num + ' 张'
    case 'redraw': return '每关弃牌机会 +' + num
    case 'resBoost': return '已触发的每项共鸣系数 +' + num + ' 个百分点'
    case 'pierce': return '抵消减伤 ' + num + ' 个百分点'
    case 'pPerDiscard': return '本场每弃牌 1 次，威力 +' + num
    case 'mPerDiscard': return '本场每弃牌 1 次，倍率 +' + ratio(num)
    case 'mPerDistinct': return '每种不同属性辅助使倍率 +' + ratio(num)
    case 'qiGain': return '神通能量 +' + num
  }
}

const conditionLabel = ({ kind, value }: Condition): string => {
  switch (kind) {
    case 'all': return (value as Condition[]).map(conditionLabel).join('且')
    case 'boss': return '对阵首领'
    case 'enemyWard': return '敌人具有减伤能力'
    case 'gearResonance': return '触发至少 ' + value + ' 项配置共鸣'
    case 'weapon': return '装备' + value + '类武器'
    case 'gearTag': return '固定配置含' + value + '流派'
    case 'auxTag': return '辅助含' + value + '流派'
    case 'resonance': return '触发' + (resonances.find(item => item.id === value)?.name ?? value)
    case 'selected': return '恰选 ' + value + ' 张辅助'
    case 'minSelected': return '选至少 ' + value + ' 张辅助'
    case 'element': return '本招打出' + value + '系辅助'
    case 'afterRedraw': return '弃牌后的首次出招'
    case 'discarded': return '本关已弃牌至少 ' + value + ' 次'
    case 'attack': return '第 ' + value + ' 次出招'
    case 'diverse': return '辅助含 ' + value + ' 种属性'
    case 'samePrevElement': return '与上招含相同属性辅助'
    case 'qiMin': return '神通能量 ≥ ' + value
    case 'hasTreasureSlot': return '已开放法宝槽位'
    case 'deckEmpty': return '本场牌库曾耗尽'
    case 'handSizeMin': return '当前手牌 ≥ ' + value + ' 张'
    case 'playedCurse': return '本次打出劫煞牌'
    case 'banishedCurseMin': return '本场已放逐 ≥ ' + value + ' 张劫煞牌'
    case 'handCurseMin': return '手牌含 ≥ ' + value + ' 张劫煞牌'
  }
}

function effectPrecision(effect: Effect, campaignGrowth = false) {
  return campaignGrowth && effect.upgrade && Object.hasOwn(progression.scalingGrowthLimits, effect.op) ? 100n : 1n
}

function effectValue(effect: Effect, level: number, campaignGrowth = false, precision = 1n) {
  const gain = BigInt(level) * BigInt(effect.upgrade ?? 0)
  const limit = campaignGrowth ? (progression.scalingGrowthLimits as Record<string, number>)[effect.op] : undefined
  const bounded = limit === undefined ? gain * precision : gain * BigInt(limit) * precision / (gain + BigInt(limit))
  return BigInt(effect.value) * precision + bounded
}

function effectDescription(effect: Effect, level: number, campaignGrowth = false) {
  const precision = effectPrecision(effect, campaignGrowth)
  const value = effectValue(effect, level, campaignGrowth, precision)
  return (effect.when ? conditionLabel(effect.when) + '时，' : '') + opLabel(effect.op, value, precision)
}

export function describeEffects(effects: Effect[]) {
  return effects.map(effect => effectDescription(effect, 0)).join('；')
}

export function isDoubleEdgedCard(card: Card | undefined): boolean {
  return Boolean(card?.curse && (card.effects.some(effect => !effect.inHand) || card.curseMeta?.playRules?.length))
}

export function curseMetaFor(card: Card | undefined): CurseMeta | undefined {
  return card?.curseMeta
}

export function describe(card: Card, level = 0, campaignGrowth = false) {
  if (card.slot === '主功法' && manualConfigById[card.id]) {
    const base = card.effects.map(effect => effectDescription(effect, level, campaignGrowth)).join('；')
    return `${base} ｜ ${manualConfigById[card.id].summary}`
  }
  if (card.slot === '法宝' && treasureConfigById[card.id]) {
    const base = card.effects.map(effect => effectDescription(effect, level, campaignGrowth)).join('；')
    return `${base} ｜ ${treasureConfigById[card.id].summary}`
  }
  if (!card.curse) {
    return card.effects.map(effect => effectDescription(effect, level, campaignGrowth)).join('；')
  }
  const meta = card.curseMeta
  if (meta) {
    const parts: string[] = []
    if (meta.playText) parts.push(`出招：${meta.playText}`)
    if (meta.backlashText) parts.push(`反噬：${meta.backlashText}`)
    if (meta.inHandText) parts.push(`滞手：${meta.inHandText}`)
    if (meta.banishText) parts.push(`放逐：${meta.banishText}`)
    if (parts.length) return parts.join(' ｜ ')
  }
  const pos = card.effects.filter(e => !e.inHand).map(e => effectDescription(e, level, campaignGrowth)).join('；')
  const neg = card.effects.filter(e => e.inHand).map(e => effectDescription(e, 0, false)).join('；')
  if (pos && neg) return `出招：${pos} ｜ 滞手：${neg}（弃牌后本场放逐）`
  return `滞手：${neg || pos}（弃牌后本场放逐）`
}

export function cardFace(card: Card, level: number, campaignGrowth = false, status?: CardBattleStatus) {
  const statusDef = status ? corruptionById[status.id] : undefined
  const stEff = statusDef?.effects
  const witherPct = stEff?.selfNumericPctPerStack ? stEff.selfNumericPctPerStack * Math.min(statusDef!.maxStacks, status?.stacks ?? 0) : 0
  const applyStatusNumeric = (op: EffectOp, raw: bigint, precision: bigint): bigint => {
    if (!stEff || raw <= 0n) return raw
    let pctMod = witherPct
    if (stEff.selfNumericPct) pctMod += stEff.selfNumericPct
    if (op === 'p' && stEff.selfPowerPct) pctMod += stEff.selfPowerPct
    if ((op === 'm' || op === 'x') && stEff.selfMultPct) pctMod += stEff.selfMultPct
    if (pctMod === 0) return raw
    const scale = Math.max(20, 100 + pctMod)
    if (op === 'x') {
      const base = 100n * precision
      const bonus = raw - base
      if (bonus <= 0n) return raw
      return base + bonus * BigInt(scale) / 100n
    }
    return raw * BigInt(scale) / 100n
  }

  const badges: { op: EffectOp; text: string; description: string; negative?: boolean; modified?: 'buff' | 'debuff' }[] = []
  const special: { op: EffectOp; description: string; index: number; negative?: boolean; disabled?: boolean; role?: 'play' | 'backlash' | 'inHand' | 'banish' }[] = []
  for (let index = 0; index < card.effects.length; index++) {
    const effect = card.effects[index]
    const { op, when, inHand } = effect
    const baseDesc = effectDescription(effect, inHand ? 0 : level, inHand ? false : campaignGrowth)
    if (inHand) {
      const value = effectValue(effect, 0, false)
      const text =
        op === 'p' ? String(value) :
        op === 'm' ? (value < 0n ? '-' + ratio(-value) : '+' + ratio(value)) :
        op === 'x' || op === 'rForce' ? '×' + ratio(value) :
        op === 'echo' ? value + '%' : String(value)
      const description = '滞手：' + baseDesc
      badges.push({ op, text, description, negative: true })
      if (!card.curseMeta?.inHandText) {
        special.push({ op, description, index, negative: true, role: 'inHand' })
      }
      continue
    }
    const description = card.curse ? '出招：' + baseDesc : baseDesc
    if (when || (op !== 'p' && op !== 'm' && op !== 'x')) {
      if (!card.curseMeta?.playText) {
        special.push({ op, description, index, role: 'play', disabled: Boolean(when && stEff?.disableSpecial) })
      }
      continue
    }
    const precision = effectPrecision(effect, campaignGrowth)
    const rawValue = effectValue(effect, level, campaignGrowth, precision)
    const value = applyStatusNumeric(op, rawValue, precision)
    const modified = value > rawValue ? 'buff' : value < rawValue ? 'debuff' : undefined
    const symbol = op === 'x' ? '×' : value < 0n ? '' : '+'
    badges.push({ op, text: symbol + (op === 'p' ? value : ratio(value < 0n ? -value : value, precision)), description, modified })
  }
  if (card.curse && card.curseMeta) {
    const meta = card.curseMeta
    let idx = 100
    if (meta.playText) special.push({ op: 'x', description: '出招：' + meta.playText, index: idx++, role: 'play' })
    if (meta.backlashText) special.push({ op: 'rForce', description: '反噬：' + meta.backlashText, index: idx++, negative: true, role: 'backlash' })
    if (meta.inHandText) special.push({ op: 'm', description: '滞手：' + meta.inHandText, index: idx++, negative: true, role: 'inHand' })
    if (meta.banishText) special.push({ op: 'draw', description: '放逐：' + meta.banishText, index: idx++, role: 'banish' })
  }
  if (status && statusDef) {
    const desc = describeCorruptionStatus(status)
    special.push({
      op: statusDef.group === 'inHand' ? 'm' : 'rForce',
      description: desc,
      index: 200,
      negative: statusDef.category === 'negative',
      role: statusDef.group === 'inHand' ? 'inHand' : statusDef.category === 'doubleEdged' ? 'play' : 'backlash'
    })
  }
  return { badges, special }
}

export function rulesForRun(state: Run): BattleRules {
  if (state.rules) return state.rules
  return resolveBattleRules({
    manualId: state.gear[0] ?? 'breath',
    manualClears: state.manualClears ?? 0,
    treasureId: state.treasure ?? null,
    cultivationHandBonus: cultivationBonus(state, 'hand'),
    cultivationRedrawBonus: cultivationBonus(state, 'redraw')
  })
}

export function effectiveTurnLimits(state: Run): { maxPlayCards: number; handSize: number } {
  const rules = rulesForRun(state)
  let maxPlayDelta = 0
  let handSizeDelta = 0
  for (const bl of state.activeBacklashes ?? []) {
    if (bl.kind === 'maxPlayMod') maxPlayDelta += bl.value
    else if (bl.kind === 'handSizeMod') handSizeDelta += bl.value
  }
  const minPlayFloor = rules.allowZeroCards ? 0 : 1
  const maxPlayCards = Math.max(minPlayFloor, Math.min(5, rules.maxPlayCards + maxPlayDelta))
  const handSize = Math.max(2, Math.min(7, rules.handSize + handSizeDelta))
  return { maxPlayCards, handSize }
}

export type StrikeValidation = {
  ok: boolean
  reason?: string
  resourceError?: string
  qiCost: number
  redrawCost: number
  extraAttackCost: number
}

export function playSlotCostFor(state: Run, uid: number): number {
  const st = state.cardStatuses?.[uid]
  if (!st) return 1
  return corruptionById[st.id]?.effects.playSlotCost ?? 1
}

export function selectedSlotCount(state: Run, uids: number[] = state.selected): number {
  return uids.reduce((sum, uid) => sum + playSlotCostFor(state, uid), 0)
}

export function validateStrike(state: Run): StrikeValidation {
  if (state.phase !== 'battle' || state.attacks <= 0) {
    return { ok: false, reason: '当前无法出招', resourceError: '当前无法出招', qiCost: 0, redrawCost: 0, extraAttackCost: 0 }
  }
  const rules = rulesForRun(state)
  const limits = effectiveTurnLimits(state)
  const usedSlots = selectedSlotCount(state)
  if (usedSlots > limits.maxPlayCards) {
    const hasHeavy = state.selected.some(uid => playSlotCostFor(state, uid) > 1)
    const msg = hasHeavy
      ? `受「沉重」影响占用 ${usedSlots} 名额，超出本次出牌上限 ${limits.maxPlayCards}`
      : `本次出牌上限为 ${limits.maxPlayCards} 张`
    return { ok: false, reason: msg, resourceError: msg, qiCost: 0, redrawCost: 0, extraAttackCost: 0 }
  }

  let qiCost = 0
  let redrawCost = 0
  let extraAttackCost = 0
  const selectedCopies = state.selected
    .map(uid => state.deck.find(c => c.uid === uid))
    .filter((c): c is Copy => Boolean(c))

  for (const copy of selectedCopies) {
    const card = catalog[copy.id]
    const st = state.cardStatuses?.[copy.uid]
    const stDef = st ? corruptionById[st.id] : undefined
    if (stDef?.effects.spendQi) {
      qiCost += stDef.effects.spendQi
    }
    const meta = card?.curseMeta
    if (!meta) continue
    for (const bl of meta.backlashes ?? []) {
      if (bl.kind === 'spendQi') qiCost += bl.value
      else if (bl.kind === 'spendRedraw') redrawCost += bl.value
      else if (bl.kind === 'spendAttack') extraAttackCost += bl.value
    }
    for (const pr of meta.playRules ?? []) {
      if (pr.kind === 'chaosMutateOthers' && state.selected.length - 1 < pr.minOthers) {
        const msg = `${card.name}需至少 ${pr.minOthers} 张其他已选牌`
        return { ok: false, reason: msg, resourceError: msg, qiCost, redrawCost, extraAttackCost }
      }
    }
  }

  const availableQi = Math.max(0, (state.qi ?? 0) - (state.daoArtArmed && rules.allowSkill ? rules.skillEnergyMax : 0))
  if (qiCost > 0 && availableQi < qiCost) {
    const msg = `神通能量不足（需 ${qiCost} 点，当前可用 ${availableQi} 点）`
    return { ok: false, reason: msg, resourceError: msg, qiCost, redrawCost, extraAttackCost }
  }
  if (redrawCost > 0 && state.redraws < redrawCost) {
    const msg = `弃牌次数不足（需 ${redrawCost} 次，当前余 ${state.redraws} 次）`
    return { ok: false, reason: msg, resourceError: msg, qiCost, redrawCost, extraAttackCost }
  }
  if (extraAttackCost > 0 && state.attacks < 1 + extraAttackCost) {
    const msg = `剩余出招不足（需至少 ${1 + extraAttackCost} 次，当前余 ${state.attacks} 次）`
    return { ok: false, reason: msg, resourceError: msg, qiCost, redrawCost, extraAttackCost }
  }
  if (state.selected.length < rules.minPlayCards && !rules.allowZeroCards && state.hand.length > 0) {
    return { ok: false, reason: `至少需要选择 ${rules.minPlayCards} 张手牌`, qiCost, redrawCost, extraAttackCost }
  }
  return { ok: true, qiCost, redrawCost, extraAttackCost }
}

export function canStrike(state: Run): boolean {
  return validateStrike(state).ok
}

export function canRedraw(state: Run): boolean {
  if (state.phase !== 'battle' || !state.selected.length) return false
  const rules = rulesForRun(state)
  if (rules.maxDiscards <= 0) return false
  const hasFree = (state.freeDiscardUsed ?? 0) < rules.freeDiscardPerBattle
  return state.redraws > 0 || hasFree
}

export function roll(state: Run, max: number) {
  let x = state.rng
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  state.rng = x >>> 0
  return Math.floor(state.rng * max / 4294967296)
}

export function shuffle<T>(state: Run, source: T[]) {
  const items = [...source]
  for (let i = items.length - 1; i > 0; i--) {
    const j = roll(state, i + 1)
    const item = items[i]
    items[i] = items[j]
    items[j] = item
  }
  return items
}

function cultivationEffects(state: Run) {
  return state.cultivation.flatMap(id => cultivation[id].effects.map(effect => ({ effect, name: cultivation[id].name })))
}

function cultivationBonus(state: Run, op: EffectOp) {
  return cultivationEffects(state).reduce((sum, { effect }) => sum + (effect.op === op && !effect.when ? effect.value : 0), 0)
}

function fill(state: Run, size: number, options: { excludeCardIds?: ReadonlySet<string>; turnRefill?: boolean } = {}) {
  const rules = rulesForRun(state)
  const targetSize = Math.min(7, Math.max(0, size))
  const { excludeCardIds, turnRefill } = options
  // Active draws follow the recycle allowance. Turn refills keep play going while discard cards remain.
  const maxRecycles = 1 + rules.extraRecycleCount
  const deferred: number[] = []
  while (state.hand.length < targetSize) {
    if (!state.draw.length) {
      state.deckExhaustedOnce = true
      if (!state.discard.length) break
      if (!turnRefill && state.shuffles >= maxRecycles) break
      state.draw = shuffle(state, state.discard)
      state.discard = []
      state.shuffles++
      if (state.shuffles > 1 && state.shuffles <= maxRecycles) {
        state.extraRecyclesUsed = (state.extraRecyclesUsed ?? 0) + 1
      }
    }
    const next = state.draw.pop()
    if (next === undefined) break
    if (excludeCardIds && excludeCardIds.size > 0) {
      const cardId = state.deck.find(c => c.uid === next)?.id
      if (cardId && excludeCardIds.has(cardId)) {
        deferred.push(next)
        continue
      }
    }
    state.hand.push(next)
  }
  if (deferred.length) {
    state.draw.unshift(...deferred)
  }
}

export function targetFor(state: Run) {
  return state.expedition?.enemy.target ?? state.legacyStageTarget ?? enemies[state.stage].target
}

export function currentAttackNumber(state: Run) {
  const rules = rulesForRun(state)
  const maxAttacks = state.expedition?.attacks ?? rules.maxAttacks
  return Math.max(1, Math.min(maxAttacks, maxAttacks + 1 - state.attacks))
}

export function currentEnemyPhase(state: Run): EncounterPhase | undefined {
  const rhythm = state.expedition?.enemy.rhythm
  if (!rhythm?.length) return undefined
  const index = currentAttackNumber(state) - 1
  return rhythm[Math.min(index, rhythm.length - 1)]
}

function nextTempUid(state: Run): number {
  let maxUid = Math.max(state.nextUid ?? 0, 10000)
  for (const copy of state.deck) {
    if (copy.uid >= maxUid) maxUid = copy.uid + 1
  }
  state.nextUid = maxUid + 1
  return maxUid
}

/**
 * Inject temporary curse cards cleanly without ever overflowing active handSize.
 * Overflow goes into draw pile (shuffled/top). Temporary cards never enter player.collection.
 */
export function injectTemporaryCurses(
  state: Run,
  count: number,
  source: 'enemy' | 'manual' | 'event',
  toHandFirst = true,
  specificIds?: string[]
): Copy[] {
  const added: Copy[] = []
  const limits = effectiveTurnLimits(state)
  const handCap = Math.min(7, limits.handSize)
  for (let i = 0; i < count; i++) {
    const id = specificIds?.[i] ?? curseCards[roll(state, curseCards.length)].id
    if (!catalog[id]) continue
    const uid = nextTempUid(state)
    const copy: Copy = { uid, id, level: 0, temporary: true, source }
    state.deck.push(copy)
    if (toHandFirst && state.hand.length < handCap) {
      state.hand.push(uid)
    } else {
      const pos = state.draw.length ? roll(state, state.draw.length + 1) : 0
      state.draw.splice(pos, 0, uid)
    }
    added.push(copy)
  }
  return added
}

function activeBattleBoonsFor(state: Run): { id: string; kind: 'temp' | 'risk'; def: TempBoonDef | RiskBoonDef }[] {
  const rules = rulesForRun(state)
  const out: { id: string; kind: 'temp' | 'risk'; def: TempBoonDef | RiskBoonDef }[] = []
  for (const boon of state.activeBoons ?? []) {
    if (boon.remaining <= 0) continue
    const def = boon.kind === 'risk' ? riskBoonById[boon.id] : tempBoonById[boon.id]
    if (!def || def.duration !== 'nextBattle') continue
    if (boon.kind === 'risk' && boon.boundManualId && boon.boundManualId !== state.gear[0]) continue
    // Re-check legality (note: disableSkill/disableDiscard already applied to rules, so skip checking those mutated fields)
    out.push({ id: boon.id, kind: boon.kind, def })
  }
  void rules
  return out
}

function initBattleCorruption(state: Run) {
  const cfg = state.expedition?.enemy.corruption
  const rules = rulesForRun(state)
  const manual = manualConfigById[state.gear[0] ?? 'breath']
  const boons = activeBattleBoonsFor(state)

  let shields = 0
  let extraBudget = 0
  if (manual) {
    for (const mech of manual.mechanics) {
      if (mech.kind === 'negateFirstCorruption') shields += mech.count
      if (mech.kind === 'extraCorruptionBudget') extraBudget += mech.count
    }
  }
  for (const b of boons) {
    if (b.def.effects.negateCorruptions) shields += b.def.effects.negateCorruptions
    if (b.def.effects.extraCorruptions) extraBudget += b.def.effects.extraCorruptions
  }
  if (state.expedition?.enemy.affixes?.some(a => a.id === 'malediction')) {
    extraBudget += 1
  }

  let budget = 0
  if (cfg) {
    const span = Math.max(0, cfg.maxCorruptions - cfg.minCorruptions)
    budget = cfg.minCorruptions + (span > 0 ? roll(state, span + 1) : 0)
    // Scale lightly with hand size so 3-hand manuals aren't overwhelmed
    if (!state.expedition?.enemy.boss && rules.handSize <= 3 && budget > 1) {
      budget = Math.max(1, budget - 1)
    }
  }
  budget += extraBudget
  state.corruptionBudget = Math.max(0, budget)
  state.corruptionsApplied = 0
  state.corruptionShields = shields
  state.triggeredEnemySkills = []
  state.cardStatuses = {}
  state.lastCorruptedUids = []
  state.lastCorruptionNotice = undefined
}

export function applyBattleCorruptions(
  state: Run,
  trigger: 'start' | 'refill' | 'lowHp',
  forcedStatusId?: string,
  forcedSkillName?: string
): number[] {
  const cfg = state.expedition?.enemy.corruption
  const budget = state.corruptionBudget ?? 0
  const applied = state.corruptionsApplied ?? 0
  if (!state.hand.length) return []
  if (applied >= budget && trigger !== 'lowHp') return []

  const rules = rulesForRun(state)
  const manual = manualConfigById[state.gear[0] ?? 'breath']
  const isYimo = manual?.id === 'yimo-zhengdao'
  state.cardStatuses = state.cardStatuses ?? {}
  state.lastCorruptedUids = []

  const maxCorruptedInHand = cfg?.allowBreakHalfLimit
    ? Math.max(1, state.hand.length - 1)
    : Math.max(1, state.hand.length - Math.ceil(state.hand.length / 2))

  const desiredCount =
    trigger === 'lowHp' ? 1 :
    trigger === 'start' ? (budget >= 4 && maxCorruptedInHand >= 2 ? 2 : 1) :
    1

  const newlyCorrupted: number[] = []
  const notices: string[] = []

  for (let i = 0; i < desiredCount; i++) {
    if ((state.corruptionsApplied ?? 0) >= budget && trigger !== 'lowHp') break
    const currentlyCorrupted = state.hand.filter(uid => Boolean(state.cardStatuses?.[uid])).length
    if (currentlyCorrupted >= maxCorruptedInHand) break

    // Eligible hand cards: uncorrupted non-curse instances
    const candidates = state.hand.filter(uid => !state.cardStatuses?.[uid])
    if (!candidates.length) break

    // Shield check (太上忘情录 / 清心玉符)
    if ((state.corruptionShields ?? 0) > 0) {
      state.corruptionShields = (state.corruptionShields ?? 0) - 1
      state.corruptionsApplied = (state.corruptionsApplied ?? 0) + 1
      notices.push(`护心抵消侵蚀（余 ${state.corruptionShields} 次）`)
      continue
    }

    // Target selection by enemy strategy
    const strategy = cfg?.targetStrategy ?? 'random'
    let pool = [...candidates]
    if (strategy === 'non-fire') {
      const nonFire = pool.filter(uid => {
        const c = state.deck.find(x => x.uid === uid)
        return c && catalog[c.id]?.element !== '火'
      })
      if (nonFire.length) pool = nonFire
    } else if (strategy === 'highest-power') {
      pool.sort((a, b) => {
        const ca = state.deck.find(x => x.uid === a)
        const cb = state.deck.find(x => x.uid === b)
        return (cb?.level ?? 0) - (ca?.level ?? 0)
      })
      pool = pool.slice(0, Math.min(2, pool.length))
    } else if (strategy === 'resonant') {
      const withSpecial = pool.filter(uid => {
        const c = state.deck.find(x => x.uid === uid)
        return Boolean(c && catalog[c.id]?.effects.some(e => e.when))
      })
      if (withSpecial.length) pool = withSpecial
    }
    const targetUid = pool[roll(state, pool.length)]

    // Choose status ID
    let statusId = forcedStatusId
    if (!statusId) {
      const doubleEdgedPool = corruptionStatuses.filter(s => s.category === 'doubleEdged').map(s => s.id)
      let allowed = cfg?.allowedStatuses?.length ? [...cfg.allowedStatuses] : corruptionStatuses.map(s => s.id)
      if (isYimo) {
        allowed = [...allowed, ...doubleEdgedPool, ...doubleEdgedPool]
      }
      if (state.expedition?.enemy.affixes?.some(a => a.id === 'malediction')) {
        allowed = [...allowed, 'demon-taint', 'heart-demon']
      }
      // Ordinary enemies avoid slapping 'heavy' (2 slots) onto maxPlayCards=1 manuals!
      if (rules.maxPlayCards <= 1 && !state.expedition?.enemy.boss) {
        allowed = allowed.filter(id => id !== 'heavy')
      }
      if (!allowed.length) allowed = ['seal-spirit', 'demon-taint']
      statusId = allowed[roll(state, allowed.length)]
    }
    const def = corruptionById[statusId]
    if (!def) continue

    state.cardStatuses[targetUid] = {
      id: def.id,
      sourceEnemyId: state.expedition?.enemy.template,
      stacks: def.stackOnEndTurn ? 1 : 1,
      appliedAtAttack: state.attacksCompleted ?? 0
    }
    state.corruptionsApplied = (state.corruptionsApplied ?? 0) + 1
    newlyCorrupted.push(targetUid)
    const copy = state.deck.find(c => c.uid === targetUid)
    const cardName = copy ? catalog[copy.id]?.name ?? copy.id : ''
    const skillLabel = forcedSkillName ?? cfg?.skillName ?? '敌方侵蚀'
    notices.push(`${skillLabel}：「${cardName}」陷入${def.name}`)
  }

  state.lastCorruptedUids = newlyCorrupted
  if (notices.length) {
    state.lastCorruptionNotice = notices.join(' · ')
  }
  return newlyCorrupted
}

function applyBattleStartManualInjections(state: Run) {
  // V3.0: Enemy & Demon-manual corruption replaces standalone temporary curse injection
  if (state.expedition?.enemy.corruption || (state.corruptionBudget ?? 0) > 0) {
    applyBattleCorruptions(state, 'start')
  }
}

export function setStage(state: Run) {
  delete state.legacyStageTarget
  // Clear any temporary curses from previous stage before resetting
  state.deck = state.deck.filter(c => !c.temporary)
  const rules = resolveBattleRules({
    manualId: state.gear[0] ?? 'breath',
    manualClears: state.manualClears ?? 0,
    treasureId: state.treasure ?? null,
    cultivationHandBonus: cultivationBonus(state, 'hand'),
    cultivationRedrawBonus: cultivationBonus(state, 'redraw')
  })
  Object.assign(state, {
    rules,
    phase: 'battle',
    damage: '0',
    attacks: rules.maxAttacks,
    redraws: rules.maxDiscards,
    usedRedraws: 0,
    redrawPending: false,
    discardOpsForNext: 0,
    discardCardsForNext: 0,
    freeDiscardUsed: 0,
    extraRecyclesUsed: 0,
    attacksCompleted: 0,
    lastElements: [],
    deckExhaustedOnce: false,
    activeBacklashes: [],
    curseStacks: {},
    banishedCursesCount: 0,
    manualInjectedCurses: 0,
    lastCurseNotice: undefined,
    drawBonus: 0,
    breakthroughOffers: [],
    shuffles: 0,
    discard: [],
    banished: [],
    hand: [],
    selected: [],
    rewards: [],
    claimed: false,
    last: null
  })
  state.draw = shuffle(state, state.deck.map(copy => copy.uid))
  applyBattleStartManualInjections(state)
  fill(state, rules.handSize)
}

export function newRun(seed: string, pathId?: string): Run {
  const path = paths.find(item => item.id === pathId)
  const gear = starterGear.map(id => path?.gear[id] ?? id)
  let hash = 2166136261
  for (const char of seed) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619)
  const state: Run = {
    peakDamage: '0',
    path: path?.id,
    seed,
    rng: (hash >>> 0) || 1,
    phase: 'battle',
    stage: 0,
    damage: '0',
    attacks: BASE_BATTLE_RULES.maxAttacks,
    redraws: BASE_BATTLE_RULES.maxDiscards,
    deck: starterDeck.map((card, uid) => ({ uid, id: path?.deck[card.id] ?? card.id, level: 0 })),
    gear,
    treasure: null,
    owned: [...gear],
    nextUid: starterDeck.length,
    draw: [],
    discard: [],
    banished: [],
    hand: [],
    selected: [],
    gearLevels: {},
    resonanceLevels: {},
    permanentP: '0',
    cultivation: [],
    breakthroughOffers: [],
    drawBonus: 0,
    usedRedraws: 0,
    redrawPending: false,
    rewards: [],
    claimed: false,
    last: null,
    shuffles: 0
  }
  setStage(state)
  return state
}

export function newEncounter(
  seed: string,
  expedition: ExpeditionConfig,
  loadout: Pick<Run, 'gear' | 'gearLevels' | 'resonanceLevels' | 'deck' | 'permanentP' | 'cultivation' | 'branchEffects'> & {
    daoArt?: DaoArtId
    treasure?: string | null
    rules?: BattleRules
    manualClears?: number
    activeBoons?: ActiveBoon[]
    carriedQi?: number
  }
): Run {
  const state = newRun(seed)
  const manualId = loadout.gear[0] ?? 'breath'
  const activeBoons = loadout.activeBoons ? loadout.activeBoons.map(b => ({ ...b })) : []
  const rules = loadout.rules ?? resolveBattleRules({
    manualId,
    manualClears: loadout.manualClears ?? 0,
    treasureId: loadout.treasure ?? null,
    activeBoons
  })
  const activeTreasure = rules.treasureSlots >= 1 ? (loadout.treasure ?? null) : null

  // Apply enemy HP modifier from Risk Boon (天道试炼 +50% HP) & startQi (聚灵仙丹 +50 Qi)
  let enemyHpPct = 0
  let startQi = loadout.carriedQi ?? 0
  for (const boon of activeBoons) {
    if (boon.remaining <= 0) continue
    const def = boon.kind === 'risk' ? riskBoonById[boon.id] : tempBoonById[boon.id]
    if (!def || def.duration !== 'nextBattle') continue
    if (boon.kind === 'risk' && boon.boundManualId && boon.boundManualId !== manualId) continue
    if (def.effects.enemyHpPct) enemyHpPct += def.effects.enemyHpPct
    if (def.effects.startQi && rules.allowSkill) startQi += def.effects.startQi
  }
  const adjustedEnemy = enemyHpPct > 0
    ? { ...expedition.enemy, target: String(BigInt(expedition.enemy.target) * BigInt(100 + enemyHpPct) / 100n) }
    : expedition.enemy

  const syncedExpedition: ExpeditionConfig = {
    ...expedition,
    enemy: adjustedEnemy,
    handSize: rules.handSize,
    redraws: rules.maxDiscards,
    attacks: rules.maxAttacks
  }
  const manualDef = manualConfigById[manualId]
  Object.assign(state, loadout, {
    expedition: syncedExpedition,
    rules,
    treasure: activeTreasure,
    manualClears: loadout.manualClears ?? 0,
    stage: adjustedEnemy.stage,
    attacks: rules.maxAttacks,
    redraws: rules.maxDiscards,
    hand: [],
    discard: [],
    banished: [],
    discardOpsForNext: 0,
    discardCardsForNext: 0,
    discardedCorruptedForNext: 0,
    playedCorruptedCount: 0,
    freeDiscardUsed: 0,
    extraRecyclesUsed: 0,
    attacksCompleted: 0,
    lastElements: [],
    deckExhaustedOnce: false,
    activeBacklashes: [],
    curseStacks: {},
    banishedCursesCount: 0,
    manualInjectedCurses: 0,
    lastCurseNotice: undefined,
    activeBoons,
    shuffles: 0,
    nextUid: Math.max(10000, ...loadout.deck.map(c => c.uid + 1)),
    qi: Math.min(rules.skillEnergyMax, startQi),
    daoArt: loadout.daoArt ?? manualDef?.ultimateSkillId ?? 'blade-surge',
    daoArtArmed: false
  })
  initBattleCorruption(state)
  state.draw = shuffle(state, state.deck.map(copy => copy.uid))
  fill(state, rules.handSize)
  applyBattleStartManualInjections(state)
  return state
}

export function toggle(state: Run, uid: number) {
  if (state.phase !== 'battle' || !state.hand.includes(uid)) return
  const limits = effectiveTurnLimits(state)
  if (state.selected.includes(uid)) {
    state.selected = state.selected.filter(id => id !== uid)
  } else {
    const needed = selectedSlotCount(state) + playSlotCostFor(state, uid)
    if (needed <= limits.maxPlayCards) state.selected.push(uid)
  }
}

export function redraw(state: Run) {
  if (!canRedraw(state)) return
  const rules = rulesForRun(state)
  const limits = effectiveTurnLimits(state)
  const size = Math.max(state.hand.length, limits.handSize)
  const retired = state.hand.filter(uid => state.selected.includes(uid))
  const banishedNow = retired.filter(uid => {
    const copy = state.deck.find(item => item.uid === uid)
    if (!copy) return false
    if (state.cardStatuses?.[uid]) return true
    return Boolean(catalog[copy.id]?.curse && (catalog[copy.id]?.curseMeta?.banishOnDiscard ?? true))
  })
  const banishedCardIds = new Set(
    banishedNow
      .map(uid => state.deck.find(item => item.uid === uid)?.id)
      .filter((id): id is string => Boolean(id))
  )
  const normalDiscards = retired.filter(uid => !banishedNow.includes(uid))
  state.hand = state.hand.filter(uid => !state.selected.includes(uid))

  // Free discard (e.g. 紫金葫芦) only triggers when rules.maxDiscards > 0 and freeDiscardUsed < freeDiscardPerBattle
  if ((state.freeDiscardUsed ?? 0) < rules.freeDiscardPerBattle) {
    state.freeDiscardUsed = (state.freeDiscardUsed ?? 0) + 1
  } else {
    state.redraws--
  }
  state.usedRedraws++
  state.redrawPending = true
  state.discardOpsForNext = (state.discardOpsForNext ?? 0) + 1
  state.discardCardsForNext = (state.discardCardsForNext ?? 0) + retired.length
  state.selected = []
  state.lastCorruptedUids = []

  if (state.expedition && state.qi !== undefined && rules.allowSkill) {
    const manual = manualConfigById[state.gear[0]]
    const mastery = masteryInfoFor(state.gear[0], state.manualClears ?? 0)
    const extraQi = manual?.mechanics.reduce((sum, mech) =>
      mech.kind === 'discardQiBonus' ? sum + mech.qi + mastery.mechanicDelta : sum, 0) ?? 0
    state.qi = Math.min(rules.skillEnergyMax, state.qi + 20 + extraQi)
  }
  if (banishedNow.length) {
    state.banished = [...(state.banished ?? []), ...banishedNow]
    state.banishedCursesCount = (state.banishedCursesCount ?? 0) + banishedNow.length
    state.discardedCorruptedForNext = (state.discardedCorruptedForNext ?? 0) + banishedNow.length
    if (state.curseStacks) {
      for (const uid of banishedNow) delete state.curseStacks[uid]
    }
    if (state.cardStatuses) {
      for (const uid of banishedNow) delete state.cardStatuses[uid]
    }
  }
  // Refill excluding just-banished card IDs (and NEVER triggers new enemy corruption!)
  fill(state, size, { excludeCardIds: banishedCardIds })
  state.discard.push(...normalDiscards)
  fill(state, size, { excludeCardIds: banishedCardIds })
}

export function toggleDaoArt(state: Run): boolean {
  if (state.phase !== 'battle' || !state.expedition || !state.daoArt) return false
  const rules = rulesForRun(state)
  if (!rules.allowSkill) return false
  const art = daoArtById[state.daoArt]
  if (!art) return false
  if (state.daoArtArmed) {
    state.daoArtArmed = false
    return true
  }
  const cost = rules.skillEnergyMax
  if ((state.qi ?? 0) < cost) return false
  if (art.instant) {
    state.qi = Math.max(0, (state.qi ?? 0) - cost)
    if (!(rules.locksDiscards && rules.maxDiscards === 0)) {
      state.redraws = Math.min(4, state.redraws + 1)
    }
    state.redrawPending = true
    const permGain = BigInt(Math.round(20 * rules.skillPowerMultiplier))
    state.permanentP = String(BigInt(state.permanentP) + permGain)
    const maxHand = Math.min(7, Math.max(state.hand.length, rules.handSize) + 2)
    fill(state, maxHand)
    return true
  }
  state.daoArtArmed = true
  return true
}

function formatFixed(value: bigint) {
  return (value / 10000n).toString() + '.' + (value % 10000n).toString().padStart(4, '0').replace(/0{1,2}$/, '')
}

function wardApplies(
  ward: Ward,
  elements: Set<string>,
  active: { scope: string }[],
  selectedCount: number,
  fixedCards: Card[]
) {
  switch (ward.kind) {
    case 'always': return true
    case 'missing': return !elements.has(ward.value!)
    case 'noResonance': return !active.some(res => res.scope === 'aux')
    case 'gearNoResonance': return !active.some(res => res.scope === 'gear')
    case 'full': return selectedCount >= 3
    case 'solo': return selectedCount === 1
    case 'noWeapon': return !fixedCards.some(card => card.weapon === ward.value)
  }
}

function scaleByBps(value: bigint, bps: bigint): bigint {
  return value * bps / 10000n
}

export function calculate(state: Run, includeTrace = true, commitRng = false): Result {
  const rules = rulesForRun(state)
  const handCopies = state.hand.map(uid => state.deck.find(copy => copy.uid === uid)!).filter(Boolean)
  const isCorruptedCopy = (copy: Copy) => Boolean(state.cardStatuses?.[copy.uid] || catalog[copy.id]?.curse)
  const handCurses = handCopies.filter(isCorruptedCopy)
  const unselectedHandCurses = handCurses.filter(copy => !state.selected.includes(copy.uid))
  const rawSelected = handCopies.filter(copy => state.selected.includes(copy.uid))
  // All selected cards execute their play effects; played corrupted/curse cards do NOT trigger in-hand penalties!
  const selected = rawSelected
  const selectedCurses = selected.filter(copy => catalog[copy.id]?.curse)
  const selectedCorrupted = selected.filter(copy => Boolean(state.cardStatuses?.[copy.uid]))
  // 断脉 (sever-vein) excludes card from participating in aux resonance & five-element combos!
  const resonanceSelected = rawSelected.filter(copy => {
    if (catalog[copy.id]?.curse) return false
    const st = state.cardStatuses?.[copy.uid]
    if (st && corruptionById[st.id]?.effects.disableResonance) return false
    return true
  })
  const elements = new Set<string>(resonanceSelected.map(copy => catalog[copy.id].element))
  const allSelectedElements = new Set<string>(selected.map(copy => catalog[copy.id].element))

  const activeTreasureId = rules.treasureSlots >= 1 && state.treasure ? state.treasure : null
  const activeFixedIds = activeTreasureId ? [...state.gear, activeTreasureId] : [...state.gear]
  const fixedCards = activeFixedIds.map(id => catalog[id]).filter(Boolean)

  const manualId = state.gear[0] ?? 'breath'
  const manualCfg = manualConfigById[manualId]
  const mastery = masteryInfoFor(manualId, state.manualClears ?? 0)
  const treasureCfg = activeTreasureId ? treasureConfigById[activeTreasureId] : undefined
  const treasureScaleBps = BigInt(Math.round((1 + rules.treasureScaleBonus) * 10000))
  const battleBoons = activeBattleBoonsFor(state)

  // Manual corruption synergy modifiers (never scales booleans/rule counts/slots)
  let cursePlayNumericScaleBps = 10000n
  let corruptedPositiveBonusPct = 0
  let inHandPenaltyScaleBps = 10000n
  if (manualCfg) {
    for (const mech of manualCfg.mechanics) {
      if (mech.kind === 'cursePlayNumericScale') {
        cursePlayNumericScaleBps += BigInt(Math.round((mech.bonusPct + mastery.mechanicDelta) * 100))
      } else if (mech.kind === 'corruptedPlayNumericPct') {
        corruptedPositiveBonusPct += mech.pct
      } else if (mech.kind === 'unplayedCurseBonus') {
        inHandPenaltyScaleBps = BigInt(Math.round(mech.inHandPenaltyScale * 10000))
      } else if (mech.kind === 'inHandCorruptionScale') {
        inHandPenaltyScaleBps = BigInt(Math.round(mech.scale * 10000))
      }
    }
  }
  const scaleCursePositiveFactor = (factor: number): number => {
    if (factor <= 1.0 || cursePlayNumericScaleBps === 10000n) return factor
    const extra = factor - 1.0
    return 1.0 + extra * (Number(cursePlayNumericScaleBps) / 10000)
  }

  const active = resonances.filter(res => res.scope === 'gear'
    ? (res.cards ?? []).every(id => activeFixedIds.includes(id)) &&
      (!res.weapon || fixedCards.some(card => card.weapon === res.weapon)) &&
      (res.tags ?? []).every((tag, index, tags) => fixedCards.filter(card => card.tags.includes(tag)).length >= tags.slice(0, index + 1).filter(value => value === tag).length)
    : res.elements!.every(element => elements.has(element))
  ).map(res => ({
    ...res,
    sources: res.scope === 'gear'
      ? activeFixedIds.filter(id => res.cards?.includes(id) || res.tags?.some(tag => catalog[id].tags.includes(tag)) || Boolean(res.weapon && catalog[id].weapon === res.weapon)).map(id => 'g:' + id)
      : resonanceSelected.filter(copy => res.elements!.includes(catalog[copy.id].element)).map(copy => 'a:' + copy.uid)
  }))

  const enemyPhase = currentEnemyPhase(state)
  const exposed = enemyPhase?.kind === 'expose'
  const baseWard = state.expedition?.enemy.ward ?? (state.expedition ? null : enemies[state.stage].ward as Ward | null)
  const rhythmWard: { name: string; ward: Ward }[] =
    enemyPhase?.kind === 'fortify' ? [{ name: enemyPhase.name, ward: { kind: 'always', cut: 15 } }] :
    enemyPhase?.kind === 'suppress-full' ? [{ name: enemyPhase.name, ward: { kind: 'full', cut: 12 } }] :
    enemyPhase?.kind === 'require-res' ? [{ name: enemyPhase.name, ward: { kind: 'noResonance', cut: 12 } }] :
    []
  const wards: { name: string; ward: Ward }[] = [
    ...(baseWard ? [{ name: '护体', ward: baseWard }] : []),
    ...(state.expedition?.enemy.affixes ?? []).flatMap(affix => affix.ward ? [{ name: affix.name, ward: affix.ward }] : []),
    ...rhythmWard
  ]

  const activeEffects: Record<string, number[]> = {}
  const prevElements = new Set(state.lastElements ?? [])
  const currentAttackIdx = (state.attacksCompleted ?? 0) + 1
  const curseNotes: NonNullable<Result['curseNotes']> = []
  let hasRandomOutcome = false
  let inHandQiLoss = 0

  function matches(condition?: Condition): boolean {
    if (!condition) return true
    const { kind, value } = condition
    switch (kind) {
      case 'all': return (value as Condition[]).every(matches)
      case 'boss': return Boolean(state.expedition?.enemy.boss)
      case 'enemyWard': return wards.length > 0 && !exposed
      case 'gearResonance': return active.filter(res => res.scope === 'gear').length >= Number(value)
      case 'weapon': return fixedCards.some(card => card.weapon === value)
      case 'gearTag': return fixedCards.some(card => card.tags.includes(String(value)))
      case 'auxTag': return selected.some(copy => catalog[copy.id].tags.includes(String(value)))
      case 'resonance': return active.some(res => res.id === value)
      case 'selected': return selected.length === Number(value)
      case 'minSelected': return selected.length >= Number(value)
      case 'element': return elements.has(String(value))
      case 'afterRedraw': return state.redrawPending
      case 'discarded': return state.usedRedraws >= Number(value)
      case 'attack': return currentAttackIdx === Number(value)
      case 'diverse': return elements.size >= Number(value)
      case 'samePrevElement': return [...elements].some(el => prevElements.has(el as ElementType))
      case 'qiMin': return (state.qi ?? 0) >= Number(value)
      case 'hasTreasureSlot': return rules.treasureSlots >= Number(value)
      case 'deckEmpty': return Boolean(state.deckExhaustedOnce || state.draw.length === 0)
      case 'handSizeMin': return state.hand.length >= Number(value)
      case 'playedCurse': return selectedCurses.length > 0
      case 'banishedCurseMin': return (state.banishedCursesCount ?? 0) >= Number(value)
      case 'handCurseMin': return handCurses.length >= Number(value)
    }
  }

  // Raw base power of the Main Manual itself (non-recursive anchor for 枯荣生灭功 & 镇山印)
  const manualLevel = state.gearLevels[manualId] ?? 0
  const manualCard = catalog[manualId]
  const manualRawBaseP = manualCard
    ? manualCard.effects
        .filter(e => e.op === 'p' && !e.when && !e.inHand)
        .reduce((sum, e) => sum + effectValue(e, manualLevel, state.expedition?.campaignGrowth), 0n)
    : 30n

  // Compute equipment weapon base power bonus (天工炼器诀 + 万剑匣)
  const equipId = state.gear[1]
  const equipCard = equipId ? catalog[equipId] : undefined
  let equipPowerBonusBps = BigInt(Math.round(rules.equipmentPowerBonus * 10000))
  if (treasureCfg?.mechanics && equipCard) {
    for (const mech of treasureCfg.mechanics) {
      if (mech.kind === 'weaponBasePowerPct' && equipCard.weapon === mech.weapon) {
        equipPowerBonusBps += scaleByBps(BigInt(mech.pct * 100), treasureScaleBps)
      }
    }
  }

  // Compute per-auxiliary numeric scaling modifiers (五行破极经, 九劫雷典, 烈阳焚天诀, 定海珠)
  const enemyElement = state.expedition?.enemy.element
  const counterEl = enemyElement ? elementCountering(enemyElement) : undefined
  const resistedEl = enemyElement ? elementResistedBy(enemyElement) : undefined

  function auxValueScale(card: Card, op: EffectOp): bigint {
    if (!['p', 'm', 'pierce', 'echo', 'pPerDiscard', 'mPerDiscard'].includes(op)) return 10000n
    let scale = 10000n
    if (manualCfg) {
      for (const mech of manualCfg.mechanics) {
        if (mech.kind === 'counterAuxScale' && enemyElement) {
          if (card.element === counterEl) scale += BigInt((mech.counterBonus + mastery.mechanicDelta) * 100)
          else if (card.element === resistedEl) scale -= BigInt(mech.resistedPenalty * 100)
        } else if (mech.kind === 'elementAuxScale' && card.element === mech.element) {
          if (!mech.onlyMult || op === 'm' || op === 'mPerDiscard') {
            scale += BigInt((mech.bonus + mastery.mechanicDelta) * 100)
          }
        }
      }
    }
    if (treasureCfg?.mechanics) {
      for (const mech of treasureCfg.mechanics) {
        if (mech.kind === 'elementAuxScale' && card.element === mech.element) {
          scale += scaleByBps(BigInt(mech.bonus * 100), treasureScaleBps)
        }
      }
    }
    return scale < 2000n ? 2000n : scale
  }

  const fixedSources = activeFixedIds.map(id => ({ id, level: state.gearLevels[id] ?? 0, key: 'g:' + id, uid: -1 }))
  const auxSources = selected.map(copy => ({ ...copy, key: 'a:' + copy.uid }))
  const sources = [...fixedSources, ...auxSources]

  // Pre-roll deterministic Chaos status outcomes ONCE per selected card ONLY when commitRng=true!
  const chaosOutcomePct = new Map<number, number>()
  for (const copy of selectedCorrupted) {
    const st = state.cardStatuses?.[copy.uid]
    const def = st ? corruptionById[st.id] : undefined
    if (def?.effects.gambleNumeric) {
      hasRandomOutcome = true
      if (commitRng) {
        const win = roll(state, 100) < def.effects.gambleNumeric.chance
        chaosOutcomePct.set(copy.uid, win ? def.effects.gambleNumeric.winPct : def.effects.gambleNumeric.losePct)
      } else {
        // Preview never consumes or leaks RNG
        chaosOutcomePct.set(copy.uid, 0)
      }
    }
  }

  const operations: { op: EffectOp; value: bigint; precision?: bigint; name: string; key: string; trigger?: string; cue?: ScoreStep['cue'] }[] = sources.flatMap(({ id, level, key, uid }) => {
    const card = catalog[id]
    if (!card) return []
    const isAux = key.startsWith('a:')
    const isEquip = id === equipId && key.startsWith('g:')
    const status = isAux ? state.cardStatuses?.[uid] : undefined
    const statusDef = status ? corruptionById[status.id] : undefined
    const stEff = statusDef?.effects

    return card.effects.flatMap((effect, index) => {
      if (effect.inHand) return []
      // 禁法 (forbid-art): disables conditional special effects on this card
      if (stEff?.disableSpecial && effect.when) return []
      if (!matches(effect.when)) return []
      if (includeTrace && effect.when) (activeEffects[key] ??= []).push(index)
      const precision = effectPrecision(effect, state.expedition?.campaignGrowth)
      let val = effectValue(effect, level, state.expedition?.campaignGrowth, precision)
      if (isEquip && effect.op === 'p' && !effect.when && equipPowerBonusBps > 0n) {
        val = val * (10000n + equipPowerBonusBps) / 10000n
      }
      if (isAux) {
        const s = auxValueScale(card, effect.op)
        if (s !== 10000n) val = val * s / 10000n

        // Temp boon element numeric scaling (烈阳赐福 / 雷神赐福)
        for (const b of battleBoons) {
          const elMod = b.def.effects.elementNumericPct
          if (elMod && card.element === elMod.element && ['p', 'm', 'pierce', 'echo'].includes(effect.op) && val > 0n) {
            val = val * BigInt(100 + elMod.pct) / 100n
          }
        }

        // Legacy curse scaling
        if (card.curse && cursePlayNumericScaleBps !== 10000n) {
          if (['p', 'm', 'pierce', 'echo'].includes(effect.op) && val > 0n) {
            val = val * cursePlayNumericScaleBps / 10000n
          } else if (effect.op === 'x' && val > 100n * precision) {
            const base = 100n * precision
            val = base + (val - base) * cursePlayNumericScaleBps / 10000n
          }
        }

        // V3.0 temporary corruption status numeric modifiers (NEVER scales draw/repeat/extraAttack/slots/booleans!)
        if (status && statusDef && stEff && ['p', 'm', 'x', 'pierce', 'echo'].includes(effect.op)) {
          let pctMod = 0
          if (stEff.selfPowerPct && effect.op === 'p') pctMod += stEff.selfPowerPct
          if (stEff.selfMultPct && (effect.op === 'm' || effect.op === 'x')) pctMod += stEff.selfMultPct
          if (stEff.selfNumericPct) pctMod += stEff.selfNumericPct
          if (stEff.selfNumericPctPerStack) {
            pctMod += stEff.selfNumericPctPerStack * Math.min(statusDef.maxStacks, status.stacks)
          }
          if (stEff.soloNumeric) {
            pctMod += selected.length === 1 ? stEff.soloNumeric.soloPct : stEff.soloNumeric.groupPct
          }
          if (chaosOutcomePct.has(uid)) {
            pctMod += chaosOutcomePct.get(uid)!
          }
          // 以魔证道诀 amplifies double-edged positive pctMod (+60%); 寂灭魔经 adds +20% positive corrupted numeric bonus!
          if (pctMod > 0 && statusDef.category === 'doubleEdged' && cursePlayNumericScaleBps !== 10000n) {
            pctMod = Math.round(pctMod * Number(cursePlayNumericScaleBps) / 10000)
          }
          if (corruptedPositiveBonusPct > 0 && val > 0n) {
            pctMod += corruptedPositiveBonusPct
          }
          if (pctMod !== 0 && val > 0n) {
            const effScale = Math.max(20, 100 + pctMod)
            if (effect.op === 'x') {
              const base = 100n * precision
              if (val > base) val = base + (val - base) * BigInt(effScale) / 100n
            } else {
              val = val * BigInt(effScale) / 100n
            }
          }
        }
      }
      const stepLabel = statusDef && isAux ? `${card.name}（${statusDef.name}）` : card.name
      return [{ op: effect.op, value: val, precision, name: stepLabel, key }]
    })
  })

  // Apply played temporary corruption status current-turn side effects (e.g. 逆元 currentRFactor ×0.8)
  for (const copy of selectedCorrupted) {
    const st = state.cardStatuses?.[copy.uid]
    const stDef = st ? corruptionById[st.id] : undefined
    if (!stDef) continue
    const key = 'a:' + copy.uid
    if (stDef.effects.currentRFactor) {
      operations.push({
        op: 'rForce',
        value: BigInt(Math.round(stDef.effects.currentRFactor * 100)),
        name: `${stDef.name} · ${catalog[copy.id].name}`,
        key,
        cue: 'ward'
      })
    }
    if (includeTrace && (stDef.effects.nextDamageFactor || stDef.effects.nextHandSizeMod || stDef.effects.nextMaxPlayMod)) {
      curseNotes.push({ kind: 'backlash', label: `${stDef.name} · ${catalog[copy.id].name}：${stDef.shortText}`, source: key })
    }
  }

  // Played curse special rules that feed P / M / R / copy / chaos mutation
  const curseCondResRules: { copy: Copy; card: Card; key: string; minDistinct: number; passFactor: number; failFactor: number }[] = []
  const curseWardIgnoreChecks: { copy: Copy; card: Card; key: string; kind: 'cond' | 'gamble'; threshold?: number; chance?: number; failFactor: number }[] = []
  const curseIndFactors: { factor: number; label: string; key: string; cue: ScoreStep['cue'] }[] = []

  for (const copy of selectedCurses) {
    const card = catalog[copy.id]
    const meta = card?.curseMeta
    if (!meta) continue
    const key = 'a:' + copy.uid
    const lv = copy.level

    for (const pr of meta.playRules ?? []) {
      if (pr.kind === 'powerPct') {
        let pct = pr.value + lv * (pr.upgrade ?? 0)
        if (cursePlayNumericScaleBps !== 10000n) pct = Math.round(pct * Number(cursePlayNumericScaleBps) / 10000)
        operations.push({ op: 'pScale', value: BigInt(100 + pct), name: card.name + ' · 焚灵增威', key })
      } else if (pr.kind === 'parasiteStackPower') {
        const stacks = Math.min(meta.maxStacks ?? 4, state.curseStacks?.[copy.uid] ?? 0)
        if (stacks > 0) {
          let bonus = BigInt(stacks * (pr.perStack + lv * (pr.upgradePerStack ?? 0)))
          if (cursePlayNumericScaleBps !== 10000n) bonus = bonus * cursePlayNumericScaleBps / 10000n
          operations.push({ op: 'p', value: bonus, name: `${card.name} · 寄生${stacks}层`, key })
        }
      } else if (pr.kind === 'parasiteStackDamagePct') {
        const stacks = Math.min(meta.maxStacks ?? 4, state.curseStacks?.[copy.uid] ?? 0)
        if (stacks > 0) {
          const rawPct = stacks * (pr.perStackPct + lv * (pr.upgradePerStack ?? 0))
          const factor = scaleCursePositiveFactor(1 + rawPct / 100)
          curseIndFactors.push({ factor, label: `${card.name} · 执念${stacks}层 ×${factor.toFixed(2)}`, key, cue: 'resonance' })
        }
      } else if (pr.kind === 'damageFactor') {
        const baseF = pr.value + (lv * (pr.upgradePct ?? 0)) / 100
        const factor = scaleCursePositiveFactor(baseF)
        curseIndFactors.push({ factor, label: `${card.name} · 劫煞爆发 ×${factor.toFixed(2)}`, key, cue: 'resonance' })
      } else if (pr.kind === 'condDamageFactor') {
        if (pr.cond === 'enemyWardMin' && pr.ignoreWardOnPass) {
          curseWardIgnoreChecks.push({ copy, card, key, kind: 'cond', threshold: pr.threshold ?? 30, failFactor: pr.failFactor })
        } else {
          const passed = pr.cond === 'onlySelf' ? selected.length === 1 : pr.cond === 'lastAttack' ? state.attacks === 1 : false
          const rawF = passed ? pr.passFactor + (lv * (pr.upgradePct ?? 0)) / 100 : pr.failFactor
          const factor = passed ? scaleCursePositiveFactor(rawF) : rawF
          curseIndFactors.push({
            factor,
            label: `${card.name} · ${passed ? '条件达成' : '条件未满'} ×${factor.toFixed(2)}`,
            key,
            cue: passed ? 'resonance' : 'ward'
          })
        }
      } else if (pr.kind === 'condResFactor') {
        const passF = scaleCursePositiveFactor(pr.passFactor + (lv * (pr.upgradePct ?? 0)) / 100)
        curseCondResRules.push({ copy, card, key, minDistinct: pr.minDistinct, passFactor: passF, failFactor: pr.failFactor })
      } else if (pr.kind === 'gambleDamageFactor') {
        const winF = scaleCursePositiveFactor(pr.winFactor + (lv * (pr.upgradePct ?? 0)) / 100)
        if (commitRng) {
          const hit = roll(state, 100) < pr.chance
          const factor = hit ? winF : pr.loseFactor
          curseIndFactors.push({
            factor,
            label: `${card.name} · ${hit ? '吉运降临' : '厄运反噬'} ×${factor.toFixed(2)}`,
            key,
            cue: hit ? 'resonance' : 'ward'
          })
        } else {
          hasRandomOutcome = true
          curseNotes.push({ kind: 'gamble', label: `${card.name}：出招时 ${pr.chance}% ×${winF.toFixed(2)} / ×${pr.loseFactor}`, source: key })
        }
      } else if (pr.kind === 'gambleIgnoreWard') {
        if (commitRng) {
          curseWardIgnoreChecks.push({ copy, card, key, kind: 'gamble', chance: pr.chance, failFactor: pr.loseFactor })
        } else {
          hasRandomOutcome = true
          curseNotes.push({ kind: 'gamble', label: `${card.name}：出招时 ${pr.chance}% 无视减伤 / 否则 ×${pr.loseFactor}`, source: key })
        }
      } else if (pr.kind === 'gambleRangeFactor') {
        const maxF = scaleCursePositiveFactor(pr.max + (lv * (pr.upgradeMaxPct ?? 0)) / 100)
        if (commitRng) {
          const span = Math.max(1, Math.round((maxF - pr.min) * 100))
          const rolled = pr.min + roll(state, span + 1) / 100
          curseIndFactors.push({
            factor: rolled,
            label: `${card.name} · 改命系数 ×${rolled.toFixed(2)}`,
            key,
            cue: rolled >= 1.5 ? 'resonance' : 'dao'
          })
        } else {
          hasRandomOutcome = true
          curseNotes.push({ kind: 'gamble', label: `${card.name}：出招时在 ×${pr.min.toFixed(1)}~×${maxF.toFixed(2)} 间随机`, source: key })
        }
      } else if (pr.kind === 'chaosMutateOthers') {
        const others = selected.filter(c => c.uid !== copy.uid)
        if (others.length >= pr.minOthers) {
          if (commitRng) {
            const boostIdx = roll(state, others.length)
            let weakIdx = roll(state, others.length - 1)
            if (weakIdx >= boostIdx) weakIdx++
            const boostKey = 'a:' + others[boostIdx].uid
            const weakKey = 'a:' + others[weakIdx].uid
            const boostPct = Math.round((pr.boostPct + lv * (pr.upgradeBoost ?? 0)) * (Number(cursePlayNumericScaleBps) / 10000))
            const weakPct = pr.weakenPct
            for (const opItem of operations) {
              if (!['p', 'm', 'pierce', 'echo'].includes(opItem.op) || opItem.cue === 'ward') continue
              if (opItem.key === boostKey && opItem.value > 0n) {
                opItem.value = opItem.value * BigInt(100 + boostPct) / 100n
                opItem.name = `${opItem.name}（混沌+${boostPct}%）`
              } else if (opItem.key === weakKey && opItem.value > 0n) {
                opItem.value = opItem.value * BigInt(Math.max(10, 100 - weakPct)) / 100n
                opItem.name = `${opItem.name}（混沌-${weakPct}%）`
              }
            }
            curseNotes.push({
              kind: 'gamble',
              label: `${card.name}：强化 ${catalog[others[boostIdx].id].name} +${boostPct}%，削弱 ${catalog[others[weakIdx].id].name} -${weakPct}%`,
              source: key
            })
          } else {
            hasRandomOutcome = true
            curseNotes.push({ kind: 'gamble', label: `${card.name}：出招时随机强化 1 张 +${pr.boostPct}%、削弱另 1 张 -${pr.weakenPct}%`, source: key })
          }
        }
      } else if (pr.kind === 'copyNormalAuxNumeric') {
        // Strictly copy ONLY numeric gains (p, m, x, pierce, echo) from ONE other selected normal non-curse auxiliary card
        const target = selected.find(c => c.uid !== copy.uid && !catalog[c.id]?.curse)
        if (target) {
          const targetKey = 'a:' + target.uid
          const targetName = catalog[target.id].name
          const numericOps = operations.filter(opItem =>
            opItem.key === targetKey &&
            opItem.cue !== 'ward' &&
            ['p', 'm', 'x', 'pierce', 'echo'].includes(opItem.op) &&
            (opItem.op === 'x' ? opItem.value > 100n * (opItem.precision ?? 1n) : opItem.value > 0n)
          )
          for (const srcOp of numericOps) {
            operations.push({
              op: srcOp.op,
              value: srcOp.value,
              precision: srcOp.precision,
              name: `${card.name} · 复制「${targetName}」`,
              key
            })
          }
        }
        curseIndFactors.push({ factor: pr.selfDamageFactor, label: `${card.name} · 残魂反噬 ×${pr.selfDamageFactor.toFixed(2)}`, key, cue: 'ward' })
      }
    }

    // Immediate current-turn backlashes (e.g. 灵脉瘀滞 共鸣×0.8)
    for (const bl of meta.backlashes ?? []) {
      if (bl.scope === 'current' && bl.kind === 'rFactor') {
        operations.push({
          op: 'rForce',
          value: BigInt(Math.round(bl.value * 100)),
          name: `反噬 · ${card.name}`,
          key,
          cue: 'ward'
        })
      }
      if (includeTrace && bl.scope !== 'current') {
        curseNotes.push({ kind: 'backlash', label: `${card.name}：${meta.backlashText ?? '触发跨轮反噬'}`, source: key })
      }
    }
  }

  // Unselected in-hand corruption status & legacy curse penalties (NEVER triggered by selected/played cards!)
  let inHandResSub = 0n
  for (const curseCopy of unselectedHandCurses) {
    const key = 'a:' + curseCopy.uid
    const card = catalog[curseCopy.id]
    const st = state.cardStatuses?.[curseCopy.uid]
    const stDef = st ? corruptionById[st.id] : undefined
    if (st && stDef) {
      const se = stDef.effects
      if (se.inHandMultAdd) {
        const val = BigInt(Math.round(se.inHandMultAdd * Number(inHandPenaltyScaleBps) / 10000))
        operations.push({ op: 'm', value: val, name: `滞手·${stDef.name}（${card.name}）`, key, cue: 'ward' })
      }
      if (se.inHandLoseQi) {
        const loss = Math.max(1, Math.round(se.inHandLoseQi * Number(inHandPenaltyScaleBps) / 10000))
        inHandQiLoss += loss
        if (includeTrace) curseNotes.push({ kind: 'inHand', label: `滞手·${stDef.name}（${card.name}）：神通能量 -${loss}`, source: key })
      }
      if (se.inHandDamagePct) {
        const val = BigInt(Math.round(se.inHandDamagePct * Number(inHandPenaltyScaleBps) / 10000))
        operations.push({ op: 'echo', value: val, name: `滞手·${stDef.name}（${card.name}）`, key, cue: 'ward' })
      }
      if (se.inHandDamagePctPerStack) {
        const stacks = Math.min(stDef.maxStacks, Math.max(1, st.stacks))
        const val = BigInt(Math.round(se.inHandDamagePctPerStack * stacks * Number(inHandPenaltyScaleBps) / 10000))
        operations.push({ op: 'echo', value: val, name: `滞手·${stDef.name}${stacks}层（${card.name}）`, key, cue: 'ward' })
      }
      if (se.inHandResAdd) {
        const sub = BigInt(Math.round(Math.abs(se.inHandResAdd) * Number(inHandPenaltyScaleBps) / 10000)) * 100n
        inHandResSub += sub
        if (includeTrace) curseNotes.push({ kind: 'inHand', label: `滞手·${stDef.name}（${card.name}）：共鸣 R -${formatFixed(sub)}`, source: key })
      }
      continue
    }
    const meta = card.curseMeta
    if (meta?.inHandRules?.length) {
      for (let idx = 0; idx < meta.inHandRules.length; idx++) {
        const rule = meta.inHandRules[idx]
        if (includeTrace) (activeEffects[key] ??= []).push(idx)
        if (rule.kind === 'powerAdd') {
          const val = BigInt(Math.round(rule.value * Number(inHandPenaltyScaleBps) / 10000))
          operations.push({ op: 'p', value: val, name: '滞手 · ' + card.name, key, cue: 'ward' })
        } else if (rule.kind === 'multAdd') {
          const val = BigInt(Math.round(rule.value * Number(inHandPenaltyScaleBps) / 10000))
          operations.push({ op: 'm', value: val, name: '滞手 · ' + card.name, key, cue: 'ward' })
        } else if (rule.kind === 'multFactor') {
          const loss = (1 - rule.value) * (Number(inHandPenaltyScaleBps) / 10000)
          const eff = Math.max(20, Math.round((1 - loss) * 100))
          operations.push({ op: 'x', value: BigInt(eff), name: '滞手 · ' + card.name, key, cue: 'ward' })
        } else if (rule.kind === 'rFactor') {
          const loss = (1 - rule.value) * (Number(inHandPenaltyScaleBps) / 10000)
          const eff = Math.max(20, Math.round((1 - loss) * 100))
          operations.push({ op: 'rForce', value: BigInt(eff), name: '滞手 · ' + card.name, key, cue: 'ward' })
        } else if (rule.kind === 'damagePct') {
          const val = BigInt(Math.round(rule.value * Number(inHandPenaltyScaleBps) / 10000))
          operations.push({ op: 'echo', value: val, name: '滞手 · ' + card.name, key, cue: 'ward' })
        } else if (rule.kind === 'parasiteMultPerStack') {
          const stacks = Math.min(rule.maxStacks, state.curseStacks?.[curseCopy.uid] ?? 0)
          if (stacks > 0) {
            const val = BigInt(Math.round(rule.value * stacks * Number(inHandPenaltyScaleBps) / 10000))
            operations.push({ op: 'm', value: val, name: `滞手 · ${card.name}（${stacks}层）`, key, cue: 'ward' })
          }
        } else if (rule.kind === 'parasiteDamagePctPerStack') {
          const stacks = Math.min(rule.maxStacks, state.curseStacks?.[curseCopy.uid] ?? 0)
          if (stacks > 0) {
            const val = BigInt(Math.round(rule.value * stacks * Number(inHandPenaltyScaleBps) / 10000))
            operations.push({ op: 'echo', value: val, name: `滞手 · ${card.name}（${stacks}层）`, key, cue: 'ward' })
          }
        } else if (rule.kind === 'loseQiOnAttack') {
          const loss = Math.round(rule.value * Number(inHandPenaltyScaleBps) / 10000)
          inHandQiLoss += loss
          if (includeTrace) {
            curseNotes.push({ kind: 'inHand', label: `滞手 · ${card.name}：出招后损失 ${loss} 点神通能量`, source: key })
          }
        }
      }
    } else {
      for (let index = 0; index < card.effects.length; index++) {
        const effect = card.effects[index]
        if (!effect.inHand) continue
        if (includeTrace) (activeEffects[key] ??= []).push(index)
        let val = effectValue(effect, 0, false)
        if (inHandPenaltyScaleBps !== 10000n) {
          if (['p', 'm', 'echo'].includes(effect.op) && val < 0n) val = val * inHandPenaltyScaleBps / 10000n
          else if ((effect.op === 'x' || effect.op === 'rForce') && val < 100n) {
            val = 100n - (100n - val) * inHandPenaltyScaleBps / 10000n
            if (val < 20n) val = 20n
          }
        }
        operations.push({ op: effect.op, value: val, name: '滞手 · ' + card.name, key, cue: 'ward' })
      }
    }
  }

  // Level milestone branches
  for (const { id, key } of sources) {
    for (const branchId of state.branchEffects?.[key] ?? []) {
      const branch = branchChoices.find(choice => choice.id === branchId)
      if (!branch) continue
      for (const effect of branch.effects) {
        if (matches(effect.when)) {
          operations.push({ op: effect.op, value: effectValue(effect, 0), name: catalog[id].name + ' · ' + branch.name, key })
        }
      }
    }
  }

  for (const { effect, name } of cultivationEffects(state)) {
    if (matches(effect.when) && ['p', 'm', 'x', 'pierce', 'echo', 'repeat', 'draw'].includes(effect.op)) {
      operations.push({ op: effect.op, value: effectValue(effect, 0), name, key: '' })
    }
  }

  // Manual passive mechanics that feed P / M before final factor
  const discardOps = state.discardOpsForNext ?? 0
  const discardCards = state.discardCardsForNext ?? 0
  if (manualCfg) {
    const mKey = 'g:' + manualId
    for (const mech of manualCfg.mechanics) {
      if (mech.kind === 'mPerDistinctElement' && elements.size > 0) {
        const per = BigInt(mech.value + mastery.mechanicDelta)
        operations.push({ op: 'm', value: per * BigInt(elements.size), name: manualCfg.name + ' · 异属性', key: mKey })
      } else if (mech.kind === 'discardStackM' && discardOps > 0) {
        const per = BigInt(mech.perDiscard + mastery.mechanicDelta)
        operations.push({ op: 'm', value: per * BigInt(discardOps), name: manualCfg.name + ' · 弃牌叠势', key: mKey })
      } else if (mech.kind === 'discardCorruptedBonusM' && (state.discardedCorruptedForNext ?? 0) > 0) {
        const cnt = state.discardedCorruptedForNext ?? 0
        operations.push({ op: 'm', value: BigInt(mech.value * cnt), name: manualCfg.name + ` · 弃侵蚀×${cnt}`, key: mKey })
      } else if (mech.kind === 'discardCardPowerPct' && discardCards > 0) {
        const pct = BigInt(mech.pct + mastery.mechanicDelta)
        const bonusP = manualRawBaseP * pct * BigInt(discardCards) / 100n
        if (bonusP > 0n) {
          operations.push({ op: 'p', value: bonusP, name: manualCfg.name + ' · 枯荣蓄威', key: mKey })
        }
      }
    }
  }

  // Treasure P / M mechanics (scaled by 1 + rules.treasureScaleBonus)
  if (treasureCfg?.mechanics && activeTreasureId) {
    const tKey = 'g:' + activeTreasureId
    for (const mech of treasureCfg.mechanics) {
      if (mech.kind === 'discardNextPowerPct' && discardOps > 0) {
        const effPct = scaleByBps(BigInt(mech.pct * 100), treasureScaleBps)
        const bonusP = manualRawBaseP * effPct * BigInt(discardOps) / 1000000n
        if (bonusP > 0n) {
          operations.push({ op: 'p', value: bonusP, name: treasureCfg.name + ' · 镇岳蓄威', key: tKey })
        }
      } else if (mech.kind === 'firstFireMult') {
        const hasFire = selected.some(c => catalog[c.id].element === '火') || fixedCards.some(c => c.id !== activeTreasureId && c.element === '火')
        if (hasFire) {
          const bonusM = scaleByBps(BigInt(mech.value), treasureScaleBps)
          operations.push({ op: 'm', value: bonusM, name: treasureCfg.name + ' · 初焰增倍', key: tKey })
        }
      }
    }
  }

  // Armed Dao Art (scaled by rules.skillPowerMultiplier!)
  let daoResBoost = 0n
  const skillBps = BigInt(Math.round(rules.skillPowerMultiplier * 10000))
  if (rules.allowSkill && state.daoArtArmed && state.daoArt) {
    const art = daoArtById[state.daoArt]
    if (art) {
      for (const effect of art.effects) {
        if (effect.op === 'resBoost') {
          daoResBoost += scaleByBps(BigInt(effect.value), skillBps)
        } else if (effect.op === 'x') {
          // Scale the bonus above 1.00 (e.g. ×1.35 -> +0.35 * skillPowerMultiplier)
          const extra = BigInt(effect.value - 100)
          const scaledVal = 100n + scaleByBps(extra, skillBps)
          operations.push({ op: 'x', value: scaledVal, name: '神通 · ' + art.name, key: '', cue: 'dao' })
        } else {
          operations.push({ op: effect.op, value: scaleByBps(BigInt(effect.value), skillBps), name: '神通 · ' + art.name, key: '', cue: 'dao' })
        }
      }
    }
  }

  const repeatable = operations.filter(effect => effect.key.startsWith('a:') && effect.cue !== 'ward' && (effect.op === 'p' || effect.op === 'm' || effect.op === 'pierce'))
  for (const trigger of operations.filter(effect => effect.op === 'repeat')) {
    for (const effect of repeatable.filter(effect => effect.key !== trigger.key).slice(0, Number(trigger.value))) {
      operations.push({ ...effect, name: trigger.name + ' ↻ ' + effect.name, trigger: trigger.key })
    }
  }

  const scoreSteps: ScoreStep[] = []
  const steps = ['基础威力 0 · 基础倍率 1.00 · 基础共鸣 1.00']
  let p = BigInt(state.permanentP)
  if (includeTrace && p) {
    steps.push('永久威力 +' + p)
    scoreSteps.push({ field: 'p', value: String(p), label: '永久威力' })
  }
  let m = 10000n + BigInt(state.expedition?.bonusM ?? 0) * 100n
  if (includeTrace && m !== 10000n) steps.push('永久倍率 → M ' + formatFixed(m))
  let r = 10000n
  let pierce = 0n
  const thunderCopies = enemyElement ? resonanceSelected.filter(copy => catalog[copy.id].element === '雷') : []
  const windCopies = enemyElement ? resonanceSelected.filter(copy => catalog[copy.id].element === '风') : []
  const xuanCopies = enemyElement ? resonanceSelected.filter(copy => catalog[copy.id].element === '玄') : []
  const exoticLabels: string[] = []
  if (thunderCopies.length > 0) {
    pierce += 8n
    exoticLabels.push('天雷破障 +8%')
    if (includeTrace) {
      const thunderSources = thunderCopies.map(copy => 'a:' + copy.uid)
      scoreSteps.push({ field: 'pierce', value: String(pierce), label: '异灵根 · 天雷破障', sources: thunderSources })
      steps.push('异灵根 · 天雷破障 +8% → 破障 ' + pierce + '%')
    }
  }

  for (const op of ['p', 'pPerDiscard', 'pScale', 'm', 'mPerDiscard', 'mPerRes', 'x', 'pierce', 'rForce'] as const) {
    for (const effect of operations.filter(effect => effect.op === op)) {
      const { value, precision = 1n } = effect
      if (op === 'p') { p += value; if (p < 0n) p = 0n }
      if (op === 'pPerDiscard') {
        const delta = value * BigInt(state.usedRedraws)
        if (delta <= 0n) continue
        p += delta
      }
      if (op === 'pScale') p = p * value / (100n * precision)
      if (op === 'm') { m += value * 100n; if (m < 1000n) m = 1000n }
      if (op === 'mPerDiscard') {
        const delta = value * BigInt(state.usedRedraws)
        if (delta <= 0n) continue
        m += delta * 100n
      }
      if (op === 'mPerRes') m += value * 100n * BigInt(active.length) / precision
      if (op === 'rForce') { r = r * value / (100n * precision); if (r < 1000n) r = 1000n }
      if (op === 'x') { m = m * value / (100n * precision); if (m < 1000n) m = 1000n }
      if (op === 'pierce') pierce += value
      if (!includeTrace) continue
      const field = op === 'p' || op === 'pScale' || op === 'pPerDiscard' ? 'p' : op === 'rForce' ? 'r' : op === 'pierce' ? 'pierce' : 'm'
      const scoreValue = field === 'p' ? String(p) : field === 'pierce' ? String(pierce) : formatFixed(field === 'r' ? r : m)
      scoreSteps.push({
        field,
        value: scoreValue,
        label: effect.name,
        sources: [effect.key, ...(effect.trigger ? [effect.trigger] : [])].filter(Boolean),
        cue: effect.cue
      })
      const subtotal = field === 'pierce' ? '破障 ' + pierce + '%' : field.toUpperCase() + ' ' + scoreValue
      steps.push(effect.name + ' · ' + opLabel(op, value, precision) + ' → ' + subtotal)
    }
  }

  // Apply basePowerMultiplier from rules (e.g. 轮回衍天诀 0.80×) cleanly ONCE
  if (rules.basePowerMultiplier !== 1.0 && p > 0n) {
    const baseBps = BigInt(Math.round(rules.basePowerMultiplier * 10000))
    p = p * baseBps / 10000n
    if (includeTrace) {
      scoreSteps.push({ field: 'p', value: String(p), label: (manualCfg?.name ?? '功法') + ' · 基础威力修正', sources: ['g:' + manualId] })
      steps.push((manualCfg?.name ?? '功法') + ' · 基础威力 ×' + rules.basePowerMultiplier.toFixed(2) + ' → P ' + p)
    }
  }

  const comboBasePower = p
  let comboPercent = 0
  const elementPowerCombos: NonNullable<Result['elementPowerCombos']> = []
  const byElement = new Map<ElementType, string[]>()
  for (const copy of resonanceSelected) {
    const element = catalog[copy.id].element
    const source = 'a:' + copy.uid
    const sources = byElement.get(element)
    if (sources) sources.push(source)
    else byElement.set(element, [source])
  }

  function applyElementPower(name: string, percent: number, sources: string[], fixedMatches = 0) {
    elementPowerCombos.push(fixedMatches ? { name, percent, fixedMatches } : { name, percent })
    comboPercent += percent
    const previousPower = p
    p = comboBasePower + comboBasePower * BigInt(comboPercent) / 100n
    if (includeTrace) {
      scoreSteps.push({ field: 'p', value: String(p), label: name, sources })
      const fixedNote = fixedMatches ? ` · 固定配置同系 ${fixedMatches} 槽` : ''
      steps.push(`${name} · 威力 +${percent}%（+${p - previousPower}）${fixedNote} → P ${p}`)
    }
  }

  if (byElement.size === 1 && resonanceSelected.length === selected.length) {
    const [[element, sources]] = byElement
    const percent = SAME_ELEMENT_POWER_BONUSES[Math.min(sources.length, SAME_ELEMENT_POWER_BONUSES.length - 1)]
    if (percent) {
      const fixedSources = state.gear.slice(0, gearSlots.length)
        .filter(id => catalog[id]?.element === element)
        .map(id => 'g:' + id)
      applyElementPower(element + '系合击', percent + fixedSources.length * SAME_ELEMENT_GEAR_POWER_BONUS,
        [...sources, ...fixedSources], fixedSources.length)
    }
  }
  if (fiveElements.every(element => byElement.has(element))) {
    applyElementPower('五行齐聚', FIVE_ELEMENTS_POWER_BONUS, fiveElements.flatMap(element => byElement.get(element) ?? []))
  }

  let gearR = 10000n
  let auxiliaryR = 10000n
  const resBoost = BigInt(cultivationBonus(state, 'resBoost')) + daoResBoost
  let resGainPctBonus = 0
  for (const b of battleBoons) {
    if (b.def.effects.resonanceGainPct) resGainPctBonus += b.def.effects.resonanceGainPct
  }
  for (const resonance of active) {
    let factor = BigInt(resonance.factor) + BigInt(state.resonanceLevels[resonance.id] ?? 0) * BigInt(resonance.upgrade) + resBoost
    if (resGainPctBonus > 0 && factor > 100n) {
      factor = 100n + (factor - 100n) * BigInt(100 + resGainPctBonus) / 100n
    }
    r = r * factor / 100n
    if (resonance.scope === 'gear') gearR = gearR * factor / 100n
    else auxiliaryR = auxiliaryR * factor / 100n
    if (!includeTrace) continue
    scoreSteps.push({ field: 'r', value: formatFixed(r), label: resonance.name, sources: resonance.sources, cue: 'resonance' })
    steps.push(resonance.name + ' · 共鸣 ×' + ratio(factor) + ' → R ' + formatFixed(r))
  }
  if (inHandResSub > 0n) {
    r = r > inHandResSub + 1000n ? r - inHandResSub : 1000n
    if (includeTrace) {
      scoreSteps.push({ field: 'r', value: formatFixed(r), label: '灵压 · 滞手减共鸣', cue: 'ward' })
      steps.push(`滞手灵压 · 共鸣 -${formatFixed(inHandResSub)} → R ${formatFixed(r)}`)
    }
  }

  // Five-element generation resonance bonus (16 五行轮转诀)
  if (manualCfg) {
    for (const mech of manualCfg.mechanics) {
      if (mech.kind === 'fiveGenBonusR') {
        const genPairs: [FiveElement, FiveElement][] = [['木', '火'], ['火', '土'], ['土', '金'], ['金', '水'], ['水', '木']]
        const hitCount = Math.min(mech.maxPairs, genPairs.filter(([a, b]) => elements.has(a) && elements.has(b)).length)
        if (hitCount > 0) {
          const addR = BigInt((mech.perPair + mastery.mechanicDelta) * hitCount) * 100n
          r += addR
          auxiliaryR += addR
          if (includeTrace) {
            scoreSteps.push({ field: 'r', value: formatFixed(r), label: `${manualCfg.name} · 五行相生×${hitCount}`, sources: ['g:' + manualId], cue: 'resonance' })
            steps.push(`${manualCfg.name} · 触发 ${hitCount} 组五行相生，共鸣 +${formatFixed(addR)} → R ${formatFixed(r)}`)
          }
        }
      }
    }
  }

  // Treasure resonance bonus (12 混元鼎)
  if (treasureCfg?.mechanics && activeTreasureId) {
    for (const mech of treasureCfg.mechanics) {
      if (mech.kind === 'exactDistinctBonusR' && elements.size === mech.count) {
        const addR = scaleByBps(BigInt(mech.bonus * 100), treasureScaleBps)
        r += addR
        auxiliaryR += addR
        if (includeTrace) {
          scoreSteps.push({ field: 'r', value: formatFixed(r), label: treasureCfg.name + ' · 三元共鸣', sources: ['g:' + activeTreasureId], cue: 'resonance' })
          steps.push(`${treasureCfg.name} · 恰选 ${mech.count} 种属性，共鸣 +${formatFixed(addR)} → R ${formatFixed(r)}`)
        }
      }
    }
  }

  // Conditional resonance multipliers from curse cards (e.g. 五行逆乱)
  for (const cr of curseCondResRules) {
    const passed = allSelectedElements.size >= cr.minDistinct
    const factor = passed ? cr.passFactor : cr.failFactor
    const factorBps = BigInt(Math.round(factor * 10000))
    r = r * factorBps / 10000n
    if (r < 1000n) r = 1000n
    if (includeTrace) {
      const label = `${cr.card.name} · ${passed ? `${allSelectedElements.size}属性逆乱共鸣` : '属性不足反噬'} ×${factor.toFixed(2)}`
      scoreSteps.push({ field: 'r', value: formatFixed(r), label, sources: [cr.key], cue: passed ? 'resonance' : 'ward' })
      steps.push(`${label} → R ${formatFixed(r)}`)
    }
  }

  // Enemy wards + 玄黄塔 reduction + 破法邪瞳 / 劫雷引 ward-ignore checks
  let treasureWardCut = 0
  if (treasureCfg?.mechanics) {
    for (const mech of treasureCfg.mechanics) {
      if (mech.kind === 'enemyWardReduce') {
        treasureWardCut += Number(scaleByBps(BigInt(mech.cut), treasureScaleBps))
      }
    }
  }
  const wardBreakdown: WardBreakdown[] = wards.map(item => ({
    name: item.name,
    ward: item.ward,
    triggered: !exposed && wardApplies(item.ward, elements, active, selected.length, fixedCards)
  }))
  const triggered = wardBreakdown.filter(item => item.triggered)
  const totalWard = triggered.reduce((sum, { ward }) => sum + ward.cut, 0)

  let ignoreAllWards = false
  for (const check of curseWardIgnoreChecks) {
    if (check.kind === 'cond') {
      if (totalWard >= (check.threshold ?? 30)) {
        ignoreAllWards = true
        if (includeTrace) {
          scoreSteps.push({ field: 'pierce', value: '100', label: `${check.card.name} · 无视敌方减伤`, sources: [check.key], cue: 'resonance' })
          steps.push(`${check.card.name} · 敌方减伤达 ${totalWard}%，无视本次全部减伤`)
        }
      } else {
        curseIndFactors.push({
          factor: check.failFactor,
          label: `${check.card.name} · 敌方减伤不足${check.threshold ?? 30}% ×${check.failFactor.toFixed(2)}`,
          key: check.key,
          cue: 'ward'
        })
      }
    } else if (check.kind === 'gamble') {
      const hit = roll(state, 100) < (check.chance ?? 70)
      if (hit) {
        ignoreAllWards = true
        if (includeTrace) {
          scoreSteps.push({ field: 'pierce', value: '100', label: `${check.card.name} · 劫雷破法（无视减伤）`, sources: [check.key], cue: 'resonance' })
          steps.push(`${check.card.name} · 劫雷命中，无视本次全部减伤`)
        }
      } else {
        curseIndFactors.push({
          factor: check.failFactor,
          label: `${check.card.name} · 劫雷失手反噬 ×${check.failFactor.toFixed(2)}`,
          key: check.key,
          cue: 'ward'
        })
      }
    }
  }

  const effectivePierce = ignoreAllWards ? BigInt(totalWard) : pierce + BigInt(treasureWardCut)
  const prevented = Number(effectivePierce < BigInt(totalWard) ? effectivePierce : BigInt(totalWard))
  const cut = ignoreAllWards ? 0 : Math.max(0, Math.min(90, totalWard - prevented))
  const rawR = r
  if (triggered.length) {
    const protection = 100 - cut
    r = r * BigInt(protection) / 100n
    if (includeTrace) {
      const wardLabel = triggered.map(item => item.name).join('、')
      scoreSteps.push({ field: 'r', value: formatFixed(r), label: wardLabel, cue: 'ward' })
      steps.push(wardLabel + ' · 敌方减伤 ' + totalWard + '% · 破障/法宝抵消 ' + prevented + ' 个百分点 · 伤害系数 ×' + ratio(protection))
    }
  } else if (exposed && includeTrace) {
    steps.push('敌方破绽 · 本招护体失效')
  }

  // Base P * M * R
  const base = p * m * r / 100000000n
  if (includeTrace) steps.push('⌊' + p + ' × ' + formatFixed(m) + ' × ' + formatFixed(r) + '⌋ = ' + base)
  let total = base
  let growth = 0n
  const insight: Record<string, string> = {}
  let drawBonus = 0

  // Element relation (Five Elements + Exotic)
  let elementRelation: ElementRelation | undefined
  let elementQiBonus = 0
  let triggeredCounter = false
  if (enemyElement) {
    const assistEl = elementGenerating(counterEl!)
    const counterCopies = resonanceSelected.filter(copy => catalog[copy.id].element === counterEl)
    const assistCopies = resonanceSelected.filter(copy => catalog[copy.id].element === assistEl)
    const exoticAssistCopies = [...windCopies, ...xuanCopies]
    const allResisted = resonanceSelected.length > 0 && xuanCopies.length === 0 && resonanceSelected.every(copy => catalog[copy.id].element === resistedEl)

    if (counterCopies.length > 0 && (assistCopies.length > 0 || exoticAssistCopies.length > 0)) {
      triggeredCounter = true
      const bonus = base * 30n / 100n
      total += bonus
      elementQiBonus = 15
      const sourcesList = [...counterCopies, ...assistCopies, ...exoticAssistCopies].map(copy => 'a:' + copy.uid)
      const label = assistCopies.length > 0
        ? `${assistEl}生${counterEl}克${enemyElement} +30%`
        : windCopies.length > 0
          ? `乘风助${counterEl}克${enemyElement} +30%`
          : `太虚合${counterEl}克${enemyElement} +30%`
      elementRelation = { enemyElement, status: 'synergy-counter', label, sources: sourcesList, exoticLabels: exoticLabels.length ? exoticLabels : undefined }
      if (includeTrace) {
        scoreSteps.push({ field: 'damage', value: String(total), label: '五行相生助克 · ' + label, sources: sourcesList, cue: 'resonance' })
        steps.push(`五行助克（${label}）· 伤害 +${bonus}`)
      }
    } else if (counterCopies.length > 0) {
      triggeredCounter = true
      const bonus = base * 18n / 100n
      total += bonus
      elementQiBonus = 10
      const sourcesList = counterCopies.map(copy => 'a:' + copy.uid)
      const label = `${counterEl}克${enemyElement} +18%`
      elementRelation = { enemyElement, status: 'counter', label, sources: sourcesList, exoticLabels: exoticLabels.length ? exoticLabels : undefined }
      if (includeTrace) {
        scoreSteps.push({ field: 'damage', value: String(total), label: '五行相克 · ' + label, sources: sourcesList, cue: 'resonance' })
        steps.push(`五行相克（${counterEl}克${enemyElement}）· 伤害 +${bonus}`)
      }
    } else if (allResisted) {
      const penalty = base * 12n / 100n
      total = total > penalty ? total - penalty : 0n
      const sourcesList = resonanceSelected.map(copy => 'a:' + copy.uid)
      const label = `${enemyElement}克${resistedEl} -12%`
      elementRelation = { enemyElement, status: 'resisted', label, sources: sourcesList, exoticLabels: exoticLabels.length ? exoticLabels : undefined }
      if (includeTrace) {
        scoreSteps.push({ field: 'damage', value: String(total), label: '五行受克 · ' + label, sources: sourcesList, cue: 'ward' })
        steps.push(`五行受克（${enemyElement}克${resistedEl}）· 伤害 -${penalty}`)
      }
    } else {
      if (windCopies.length > 0) {
        elementQiBonus += 8
        exoticLabels.push('乘风聚气 +8韵')
      }
      if (xuanCopies.length > 0 && base > 0n) {
        const bonus = base * 10n / 100n
        total += bonus
        exoticLabels.push('太虚归元 +10%')
        if (includeTrace) {
          const xuanSources = xuanCopies.map(copy => 'a:' + copy.uid)
          scoreSteps.push({ field: 'damage', value: String(total), label: '异灵根 · 太虚归元 +10%', sources: xuanSources, cue: 'resonance' })
          steps.push(`异灵根 · 太虚归元 · 伤害 +${bonus}`)
        }
      } else if (xuanCopies.length > 0) {
        exoticLabels.push('太虚归元 +10%')
      }
      elementRelation = {
        enemyElement,
        status: exoticLabels.length ? 'exotic' : 'neutral',
        label: exoticLabels.length ? exoticLabels[0] : `${counterEl}克${enemyElement}`,
        sources: [...thunderCopies, ...windCopies, ...xuanCopies].map(copy => 'a:' + copy.uid),
        exoticLabels: exoticLabels.length ? exoticLabels : undefined
      }
    }
  }

  if (exposed && base > 0n) {
    const bonus = base * 25n / 100n
    total += bonus
    if (includeTrace) {
      scoreSteps.push({ field: 'damage', value: String(total), label: '破绽易伤 +25%', cue: 'expose' })
      steps.push('敌方破绽 · 易伤追加 +' + bonus)
    }
  }

  for (const effect of operations) {
    if (effect.op === 'echo') {
      const additional = base * effect.value / (100n * (effect.precision ?? 1n))
      total = total + additional > 0n ? total + additional : 0n
      if (includeTrace) {
        scoreSteps.push({ field: 'damage', value: String(total), label: effect.name, sources: effect.key ? [effect.key] : [], cue: effect.cue })
        steps.push(effect.name + (additional < 0n ? ' · 折损伤害 ' + additional : ' · 追加伤害 +' + additional))
      }
    } else if (effect.op === 'insight' && effect.key.startsWith('g:')) {
      const id = effect.key.slice(2)
      insight[id] = String(BigInt(insight[id] ?? 0) + effect.value)
      if (includeTrace) {
        scoreSteps.push({ field: 'grow', value: insight[id], label: effect.name + ' · 参悟', sources: [effect.key] })
        steps.push(effect.name + ' · 首通参悟 +' + effect.value)
      }
    } else if (effect.op === 'grow') {
      growth += effect.value
      if (includeTrace) {
        scoreSteps.push({ field: 'grow', value: String(growth), label: effect.name, sources: [effect.key] })
        steps.push(effect.name + ' · 本场后续出招威力 +' + effect.value)
      }
    } else if (effect.op === 'draw') {
      drawBonus = Math.min(2, drawBonus + Number(effect.value))
      if (includeTrace) {
        scoreSteps.push({ field: 'draw', value: drawBonus, label: effect.name, sources: [effect.key] })
        steps.push(effect.name + ' · 下次抽牌累计 +' + drawBonus)
      }
    }
  }

  // Step 10: Independent Manual & Treasure Damage Multipliers (applied cleanly ONCE, no double-counting!)
  let indFactor = rules.finalDamageMultiplier
  const indNotes: string[] = []
  if (rules.finalDamageMultiplier !== 1.0) {
    indNotes.push(`${manualCfg?.name ?? '主功法'} ×${rules.finalDamageMultiplier.toFixed(2)}`)
  }
  if (manualCfg) {
    const done = state.attacksCompleted ?? 0
    for (const mech of manualCfg.mechanics) {
      let factor: number | null = null
      let reason = ''
      if (mech.kind === 'rampAttackFactor') {
        factor = mech.start + done * (mech.step + mastery.mechanicDelta)
        reason = `第${done + 1}招渐进 ×${factor.toFixed(2)}`
      } else if (mech.kind === 'weaponMatchFactor') {
        if (equipCard?.weapon === mech.weapon) {
          factor = mech.factor + mastery.mechanicDelta
          reason = `${mech.weapon}类专属 ×${factor.toFixed(2)}`
        }
      } else if (mech.kind === 'exactSelectedFactor') {
        factor = selected.length === mech.count ? mech.factor + mastery.mechanicDelta : (mech.fallback ?? 1.0)
        reason = selected.length === mech.count ? `恰选${mech.count}张 ×${factor.toFixed(2)}` : ''
      } else if (mech.kind === 'exactDistinctFactor') {
        const hit = elements.size === mech.count && selected.length === mech.count
        factor = hit ? mech.factor + mastery.mechanicDelta : mech.fallback
        reason = hit ? `${mech.count}异属性 ×${factor.toFixed(2)}` : `未满${mech.count}异属性 ×${factor.toFixed(2)}`
      } else if (mech.kind === 'attackScheduleFactor') {
        const baseF = mech.factors[Math.min(done, mech.factors.length - 1)] ?? 1.0
        factor = baseF + mastery.mechanicDelta
        reason = `第${done + 1}招解体 ×${factor.toFixed(2)}`
      } else if (mech.kind === 'normalAttackFactor') {
        if (!state.daoArtArmed) {
          factor = mech.factor + mastery.mechanicDelta
          reason = `普攻蓄势 ×${factor.toFixed(2)}`
        }
      } else if (mech.kind === 'zeroAuxFactor') {
        factor = selected.length === 0 ? mech.zeroFactor + mastery.mechanicDelta : mech.withAuxFactor
        reason = selected.length === 0 ? `无相空手 ×${factor.toFixed(2)}` : `有相出招 ×${factor.toFixed(2)}`
      } else if (mech.kind === 'banishCurseDamagePct') {
        const stacks = Math.min(mech.maxStacks, state.banishedCursesCount ?? 0)
        if (stacks > 0) {
          factor = 1 + stacks * (mech.perBanish + mastery.mechanicDelta) / 100
          reason = `${manualCfg.name} · 吞魔${stacks}层 ×${factor.toFixed(2)}`
        }
      } else if (mech.kind === 'unplayedCurseBonus') {
        const cnt = Math.min(mech.maxCards, unselectedHandCurses.length)
        if (cnt > 0) {
          factor = 1 + cnt * (mech.pctPerCard + mastery.mechanicDelta) / 100
          reason = `${manualCfg.name} · 镇劫${cnt}张 ×${factor.toFixed(2)}`
        }
      }
      if (factor !== null && Math.abs(factor - 1.0) > 0.001) {
        indFactor *= factor
        if (reason) indNotes.push(reason)
      }
    }
  }
  if (treasureCfg?.mechanics && triggeredCounter) {
    for (const mech of treasureCfg.mechanics) {
      if (mech.kind === 'counterFirstFactor') {
        const extra = (mech.factor - 1) * (1 + rules.treasureScaleBonus)
        const f = 1 + extra
        indFactor *= f
        indNotes.push(`${treasureCfg.name}相克 ×${f.toFixed(2)}`)
      }
    }
  }

  // Apply played curse independent damage factors cleanly & trace each one!
  for (const cf of curseIndFactors) {
    if (Math.abs(cf.factor - 1.0) > 0.001) {
      indFactor *= cf.factor
      indNotes.push(cf.label)
      if (includeTrace) {
        curseNotes.push({ kind: cf.cue === 'ward' ? 'backlash' : 'play', label: cf.label, source: cf.key })
      }
    }
  }

  // Apply battle Temporary & High-Risk Opportunity independent damage multipliers (先天剑意 / 魔道传承 / 绝处逢生 / 心魔炼道 / 孤注一掷)
  for (const b of battleBoons) {
    const ef = b.def.effects
    const done = state.attacksCompleted ?? 0
    if (ef.damageFactor && Math.abs(ef.damageFactor - 1.0) > 0.001) {
      indFactor *= ef.damageFactor
      indNotes.push(`${b.def.name} ×${ef.damageFactor.toFixed(2)}`)
    }
    if (ef.firstAttackFactor && done === 0) {
      indFactor *= ef.firstAttackFactor
      indNotes.push(`${b.def.name} 首招 ×${ef.firstAttackFactor.toFixed(2)}`)
    }
    if (ef.afterFirstAttackFactor && done > 0) {
      indFactor *= ef.afterFirstAttackFactor
      indNotes.push(`${b.def.name} 后续 ×${ef.afterFirstAttackFactor.toFixed(2)}`)
    }
    if (ef.playCorruptedDamagePct) {
      const stacks = Math.min(ef.playCorruptedCap ?? 5, (state.playedCorruptedCount ?? 0) + selectedCorrupted.length)
      if (stacks > 0) {
        const f = 1 + stacks * ef.playCorruptedDamagePct / 100
        indFactor *= f
        indNotes.push(`${b.def.name} ${stacks}层 ×${f.toFixed(2)}`)
      }
    }
  }

  // Apply active cross-turn damage backlashes (multiplicative stacking with safe floor >= 0.25)
  const dmgBacklashes = (state.activeBacklashes ?? []).filter(bl => bl.kind === 'damageFactor')
  if (dmgBacklashes.length) {
    let blProd = 1.0
    for (const bl of dmgBacklashes) {
      blProd *= bl.value
      const label = `跨轮反噬 · ${bl.sourceName} ×${bl.value.toFixed(2)}`
      indNotes.push(label)
      if (includeTrace) curseNotes.push({ kind: 'backlash', label })
    }
    if (blProd < 0.25) blProd = 0.25
    indFactor *= blProd
  }

  if (Math.abs(indFactor - 1.0) > 0.001 && total > 0n) {
    const indBps = BigInt(Math.round(indFactor * 10000))
    total = total * indBps / 10000n
    if (includeTrace) {
      const label = indNotes.join(' · ') || `${manualCfg?.name ?? '功法'} 独立修正`
      scoreSteps.push({
        field: 'damage',
        value: String(total),
        label,
        sources: ['g:' + manualId, ...curseIndFactors.map(c => c.key)],
        cue: indFactor >= 1.0 ? 'resonance' : 'ward'
      })
      steps.push(`${label} → 最终伤害 ${total}`)
    }
  }

  // Skill energy gain (respecting allowSkill & 聚灵珠!)
  const auxResCount = active.filter(res => res.scope === 'aux').length
  const gearResCount = active.filter(res => res.scope === 'gear').length
  let treasureQi = 0
  if (treasureCfg?.mechanics) {
    for (const mech of treasureCfg.mechanics) {
      if (mech.kind === 'strikeQiBonus') {
        treasureQi += Number(scaleByBps(BigInt(mech.value), treasureScaleBps))
      }
    }
  }
  const qiGain = !state.expedition || !rules.allowSkill || state.daoArtArmed
    ? 0
    : Math.min(
      Math.max(60, Math.round(rules.skillEnergyMax * 0.65)),
      auxResCount * 25 +
      Math.min(20, gearResCount * 10) +
      (selected.length === 1 && auxResCount === 0 ? 20 : 0) +
      (exposed || (wards.length > 0 && cut === 0) ? 20 : 0) +
      elementQiBonus +
      treasureQi
    )

  const damage = String(total)
  const counter = (wards.length || exposed) && includeTrace ? {
    text: exposed ? '敌方破绽 · 伤害 +25%' : cut ? '敌方减伤 ' + cut + '%' : '护体已化解',
    sources: [
      ...operations.filter(effect => effect.op === 'pierce' && prevented > 0 && effect.key).map(effect => effect.key),
      ...selected.filter(copy => wards.some(({ ward }) => ward.kind === 'missing' && catalog[copy.id].element === ward.value)).map(copy => 'a:' + copy.uid),
      ...active.filter(res => wards.some(({ ward }) => res.scope === 'aux' ? ward.kind === 'noResonance' : ward.kind === 'gearNoResonance')).flatMap(res => res.sources),
      ...fixedCards.filter(card => wards.some(({ ward }) => ward.kind === 'noWeapon' && card.weapon === ward.value)).map(card => 'g:' + card.id)
    ]
  } : undefined

  if (includeTrace && total !== base) steps.push('含独立/额外结算 = ' + total)
  return {
    p: String(p),
    m: formatFixed(m),
    r: formatFixed(r),
    rawR: formatFixed(rawR),
    gearR: formatFixed(gearR),
    auxiliaryR: formatFixed(auxiliaryR),
    damage,
    independentFactor: Math.abs(indFactor - 1.0) > 0.001 ? indFactor.toFixed(2) : undefined,
    resonances: active.map(res => res.name),
    elementPowerCombos: elementPowerCombos.length ? elementPowerCombos : undefined,
    steps,
    scoreSteps,
    cut,
    pierce: Number(pierce),
    prevented,
    growth: String(growth),
    insight,
    drawBonus,
    matches: active,
    activeEffects,
    counter,
    enemyPhase,
    exposed,
    qiGain,
    inHandQiLoss: inHandQiLoss > 0 ? inHandQiLoss : undefined,
    hasRandomOutcome: hasRandomOutcome || undefined,
    curseNotes: includeTrace && curseNotes.length ? curseNotes : undefined,
    wardBreakdown: includeTrace ? wardBreakdown : undefined,
    elementRelation
  }
}

export function attack(state: Run, includeTrace = true) {
  if (state.phase !== 'battle') return
  const validation = validateStrike(state)
  if (validation.resourceError) return
  const rules = rulesForRun(state)
  const spentDaoArt = Boolean(rules.allowSkill && state.daoArtArmed && state.daoArt)
  const selectedCopies = state.selected
    .map(uid => state.deck.find(copy => copy.uid === uid))
    .filter((copy): copy is Copy => Boolean(copy))
  const unselectedUids = state.hand.filter(uid => !state.selected.includes(uid))
  const playedElements = [...new Set(
    selectedCopies
      .filter(copy => !catalog[copy.id]?.curse)
      .map(copy => catalog[copy.id].element)
  )]

  // Commit calculation ONCE with deterministic RNG!
  state.last = calculate(state, includeTrace, true)
  state.lastCurseNotice = undefined
  state.lastCorruptionNotice = undefined
  state.lastCorruptedUids = []
  state.redrawPending = false
  state.discardOpsForNext = 0
  state.discardCardsForNext = 0
  state.discardedCorruptedForNext = 0
  state.lastElements = playedElements
  state.attacksCompleted = (state.attacksCompleted ?? 0) + 1

  // 1. Qi updates (Dao Art spend / normal gain / curse spendQi / clearQi / in-hand 九幽寒毒 qi loss)
  if (spentDaoArt && state.daoArt) {
    state.qi = Math.max(0, (state.qi ?? 0) - rules.skillEnergyMax)
    state.daoArtArmed = false
  } else if (state.expedition && state.qi !== undefined && rules.allowSkill) {
    state.qi = Math.min(rules.skillEnergyMax, state.qi + (state.last.qiGain ?? 0))
  }
  if (state.qi !== undefined) {
    if (validation.qiCost > 0) state.qi = Math.max(0, state.qi - validation.qiCost)
    if (state.last.inHandQiLoss) state.qi = Math.max(0, state.qi - state.last.inHandQiLoss)
    const clearsQi = selectedCopies.some(c => catalog[c.id]?.curseMeta?.backlashes?.some(b => b.kind === 'clearQi'))
    if (clearsQi) state.qi = 0
  }

  // 2. Redraw cost (e.g. 断魂符)
  if (validation.redrawCost > 0) {
    state.redraws = Math.max(0, state.redraws - validation.redrawCost)
  }

  // 3. Decrement existing cross-turn backlashes (consumed by this completed attack)
  const survivingBacklashes: ActiveBacklash[] = []
  for (const bl of state.activeBacklashes ?? []) {
    if (bl.remaining < 0) survivingBacklashes.push(bl)
    else if (bl.remaining > 1) survivingBacklashes.push({ ...bl, remaining: bl.remaining - 1 })
  }
  // Check manual cross-turn backlash mitigation (长生不灭经: 30% reduction)
  const attackManualCfg = manualConfigById[state.gear[0] ?? 'breath']
  const backlashReducePct = attackManualCfg?.mechanics.reduce(
    (sum, m) => m.kind === 'crossTurnBacklashReducePct' ? sum + m.pct : sum, 0
  ) ?? 0
  const mitigateFactor = (rawFactor: number): number => {
    if (backlashReducePct <= 0 || rawFactor >= 1.0) return rawFactor
    const loss = (1.0 - rawFactor) * (100 - backlashReducePct) / 100
    return Math.round((1.0 - loss) * 100) / 100
  }

  // Register NEW cross-turn backlashes generated by played corrupted statuses & legacy curse cards (take effect on NEXT attack!)
  let blSeq = state.attacksCompleted * 10
  let playedCorruptedNow = 0
  for (const copy of selectedCopies) {
    const card = catalog[copy.id]
    const st = state.cardStatuses?.[copy.uid]
    const stDef = st ? corruptionById[st.id] : undefined
    if (st && stDef) {
      playedCorruptedNow++
      if (stDef.effects.nextDamageFactor) {
        survivingBacklashes.push({
          id: `${stDef.id}-${++blSeq}`,
          sourceId: copy.id,
          sourceName: `${stDef.name}(${card.name})`,
          kind: 'damageFactor',
          value: mitigateFactor(stDef.effects.nextDamageFactor),
          remaining: 1
        })
      }
      if (stDef.effects.nextHandSizeMod) {
        survivingBacklashes.push({
          id: `${stDef.id}-${++blSeq}`,
          sourceId: copy.id,
          sourceName: `${stDef.name}(${card.name})`,
          kind: 'handSizeMod',
          value: stDef.effects.nextHandSizeMod,
          remaining: 1
        })
      }
      if (stDef.effects.nextMaxPlayMod) {
        survivingBacklashes.push({
          id: `${stDef.id}-${++blSeq}`,
          sourceId: copy.id,
          sourceName: `${stDef.name}(${card.name})`,
          kind: 'maxPlayMod',
          value: stDef.effects.nextMaxPlayMod,
          remaining: 1
        })
      }
    }
    for (const bl of card?.curseMeta?.backlashes ?? []) {
      if (bl.scope === 'next' || bl.scope === 'remaining') {
        survivingBacklashes.push({
          id: `${card.id}-${++blSeq}`,
          sourceId: card.id,
          sourceName: card.name,
          kind: bl.kind,
          value: bl.kind === 'damageFactor' ? mitigateFactor(bl.value) : bl.value,
          remaining: bl.scope === 'remaining' ? -1 : (bl.charges ?? 1)
        })
      }
    }
  }
  if (playedCorruptedNow > 0) {
    state.playedCorruptedCount = (state.playedCorruptedCount ?? 0) + playedCorruptedNow
  }
  state.activeBacklashes = survivingBacklashes

  // 4. Increment stackable corruption statuses (枯竭 / 寒毒) & legacy parasite stacks ONLY for unselected hand cards!
  state.curseStacks = state.curseStacks ?? {}
  for (const uid of unselectedUids) {
    const st = state.cardStatuses?.[uid]
    const stDef = st ? corruptionById[st.id] : undefined
    if (st && stDef?.stackOnEndTurn && st.stacks < stDef.maxStacks) {
      st.stacks = Math.min(stDef.maxStacks, st.stacks + 1)
    }
    const copy = state.deck.find(c => c.uid === uid)
    const card = copy ? catalog[copy.id] : undefined
    if (card?.curse && (card.curseMeta?.maxStacks ?? 0) > 0) {
      const cap = card.curseMeta!.maxStacks!
      state.curseStacks[uid] = Math.min(cap, (state.curseStacks[uid] ?? 0) + 1)
    }
  }
  // Played cards clear their temporary status upon leaving hand to discard!
  for (const uid of state.selected) {
    delete state.curseStacks[uid]
    if (state.cardStatuses) delete state.cardStatuses[uid]
  }

  // 5. Commit damage, growth, drawBonus, and attack consumption (including extraAttackCost e.g. 舍身证道)
  if (BigInt(state.last.damage) > BigInt(state.peakDamage)) state.peakDamage = state.last.damage
  state.damage = (BigInt(state.damage) + BigInt(state.last.damage)).toString()
  state.permanentP = String(BigInt(state.permanentP) + BigInt(state.last.growth ?? 0))
  state.drawBonus = state.last.drawBonus ?? 0
  state.attacks = Math.max(0, state.attacks - 1 - validation.extraAttackCost)

  // 6. Banish-on-play (噬灵魔种, 九幽寒毒, 心魔缠身) and banishRandomUnselected (血祭之契)
  const banishedNow = new Set<number>()
  for (const copy of selectedCopies) {
    const card = catalog[copy.id]
    for (const bl of card?.curseMeta?.backlashes ?? []) {
      if (bl.kind === 'banishSelfOnPlay') {
        banishedNow.add(copy.uid)
      } else if (bl.kind === 'banishRandomUnselected') {
        const pool = unselectedUids.filter(uid => !banishedNow.has(uid))
        const count = bl.count ?? 1
        for (let i = 0; i < count && pool.length > 0; i++) {
          const pickIdx = roll(state, pool.length)
          const [pickedUid] = pool.splice(pickIdx, 1)
          banishedNow.add(pickedUid)
        }
      }
    }
  }
  if (banishedNow.size > 0) {
    const list = [...banishedNow]
    state.banished = [...(state.banished ?? []), ...list]
    const banishedCurseDelta = list.filter(uid => {
      const c = state.deck.find(item => item.uid === uid)
      return Boolean(c && catalog[c.id]?.curse)
    }).length
    if (banishedCurseDelta > 0) {
      state.banishedCursesCount = (state.banishedCursesCount ?? 0) + banishedCurseDelta
    }
    for (const uid of list) delete state.curseStacks[uid]
  }

  // 7. Hand disposal / single-card retention (banished cards NEVER enter discard; discarded cards lose temporary status!)
  if (state.selected.length === 1) {
    const used = state.selected[0]
    if (!banishedNow.has(used)) state.discard.push(used)
    state.hand = state.hand.filter(uid => uid !== used && !banishedNow.has(uid))
  } else if (state.selected.length > 1) {
    const toDiscard = state.hand.filter(uid => !banishedNow.has(uid))
    if (state.cardStatuses) {
      for (const uid of toDiscard) delete state.cardStatuses[uid]
    }
    state.discard.push(...toDiscard)
    state.hand = []
  } else if (banishedNow.size > 0) {
    state.hand = state.hand.filter(uid => !banishedNow.has(uid))
  }
  state.selected = []

  // 8. Check victory / defeat / next-turn refill + V3.0 Enemy Corruption triggers
  const purgeTempBattleCurses = () => {
    state.cardStatuses = {}
    state.lastCorruptedUids = []
    state.lastCorruptionNotice = undefined
    const tempUids = new Set(state.deck.filter(c => c.temporary).map(c => c.uid))
    if (!tempUids.size) return
    state.deck = state.deck.filter(c => !tempUids.has(c.uid))
    state.hand = state.hand.filter(uid => !tempUids.has(uid))
    state.draw = state.draw.filter(uid => !tempUids.has(uid))
    state.discard = state.discard.filter(uid => !tempUids.has(uid))
    if (state.banished) state.banished = state.banished.filter(uid => !tempUids.has(uid))
  }
  if (BigInt(state.damage) >= BigInt(targetFor(state))) {
    state.phase = !state.expedition && state.stage === enemies.length - 1 ? 'won' : 'reward'
    state.activeBacklashes = []
    state.curseStacks = {}
    purgeTempBattleCurses()
    if (state.phase === 'reward' && !state.expedition) {
      state.rewards = offer(state)
      if (state.stage === 2 || state.stage === 5) {
        state.breakthroughOffers = shuffle(state, breakthroughs.filter(choice => !state.cultivation.includes(choice.id)).map(choice => choice.id)).slice(0, 3)
      }
    }
  } else if (!state.attacks) {
    state.phase = 'lost'
    state.activeBacklashes = []
    state.curseStacks = {}
    purgeTempBattleCurses()
  } else {
    const nextLimits = effectiveTurnLimits(state)
    const targetHand = Math.min(7, Math.max(2, nextLimits.handSize + state.drawBonus))
    fill(state, targetHand, { turnRefill: true })

    // Check low-HP boss/elite corruption trigger (once per battle!)
    const corrCfg = state.expedition?.enemy.corruption
    let lowHpTriggered = false
    if (corrCfg?.lowHpSkill) {
      const skillKey = `lowHp:${corrCfg.lowHpSkill.name}`
      const targetBig = BigInt(targetFor(state))
      const dealtBig = BigInt(state.damage)
      const remainingPct = targetBig > 0n ? Number((targetBig - dealtBig) * 100n / targetBig) : 100
      if (remainingPct < corrCfg.lowHpSkill.thresholdPct && !(state.triggeredEnemySkills ?? []).includes(skillKey)) {
        state.triggeredEnemySkills = [...(state.triggeredEnemySkills ?? []), skillKey]
        applyBattleCorruptions(state, 'lowHp', corrCfg.lowHpSkill.statusId, corrCfg.lowHpSkill.name)
        lowHpTriggered = true
      }
    }
    // Normal post-attack refill corruption (respects budget & hand-cap)
    if (!lowHpTriggered && (corrCfg || (state.corruptionBudget ?? 0) > 0)) {
      applyBattleCorruptions(state, 'refill')
    }
  }
}

export function resumeRun(state: Run, extraAttacks = 2, extraRedraws = 1) {
  if (state.phase !== 'lost' || state.continued) return false
  const rules = rulesForRun(state)
  state.phase = 'battle'
  state.continued = true
  state.attacks = extraAttacks
  if (!(rules.locksDiscards && rules.maxDiscards === 0)) {
    state.redraws = Math.min(4, state.redraws + extraRedraws)
  }
  state.redrawPending = false
  state.selected = []
  state.discard.push(...state.hand)
  state.hand = []
  fill(state, rules.handSize, { turnRefill: true })
  return true
}

export { claim, claimBreakthrough, describeBreakthrough, equip, nextStage } from './legacy/roguelike'
