import { CARD_BY_ID } from '../data/cards'
import { NUMERIC_BOOSTABLE_EVO_IDS, evoId, tierIndexToKey } from '../data/evolutions'
import { GLOBAL_CAPS } from './types'
import type {
  BattleState,
  CardGradeIndex,
  EvolutionOption,
  EvolutionTier,
  HandCardInstance,
  OwnedCardState,
} from './types'

/**
 * Returns the effective OwnedCardState of a card inside a battle, accounting for:
 * - 天道均衡 (all aux cards temp match highest owned aux level)
 * - 悟道茶 (aux cards temp +1 grade, max 6)
 * - 仙人附体 (chosen aux card temp Lv70 仙品 with random evolutions)
 */
export function getEffectiveCardState(
  state: BattleState,
  cardId: string,
  handCard?: HandCardInstance,
): { level: number; grade: CardGradeIndex; evolutions: OwnedCardState['evolutions'] } {
  const owned = state.cards[cardId]
  const def = CARD_BY_ID[cardId]
  if (!owned) {
    return { level: 1, grade: 0, evolutions: {} }
  }

  // 仙人附体 override
  if (
    def?.category === 'auxiliary' &&
    (handCard?.tempMaxXian || state.flags.immortalPossessionCardId === cardId)
  ) {
    return {
      level: 70,
      grade: 6,
      evolutions: handCard?.tempXianEvos ?? state.flags.immortalPossessionEvos ?? owned.evolutions,
    }
  }

  let level = owned.level
  let grade: CardGradeIndex = owned.grade

  if (def?.category === 'auxiliary') {
    // 天道均衡: 辅助牌临时提升至同类别最高卡牌等级
    if (state.activeDaoLaw === '天道均衡') {
      let maxAuxLv = level
      for (const [cid, c] of Object.entries(state.cards)) {
        if (CARD_BY_ID[cid]?.category === 'auxiliary' && c.level > maxAuxLv) {
          maxAuxLv = c.level
        }
      }
      level = maxAuxLv
    }
    // 悟道茶: 辅助牌临时提升一个品阶
    if (state.activeZaoHua.includes('悟道茶')) {
      grade = Math.min(6, grade + 1) as CardGradeIndex
    }
  }

  return { level, grade, evolutions: owned.evolutions }
}

/**
 * Checks if a card has unlocked its 灵品觉醒 (grade >= 1).
 * Respects 返璞归真 (disables aux evolutions & awakening? Spec: "禁用辅助牌进化能力，但基础数值×3" — keeps base only).
 */
export function hasAwakening(state: BattleState, cardId: string, handCard?: HandCardInstance): boolean {
  if (handCard?.isMirror) return false // Mirror cards never inherit awakening or evolutions!
  const def = CARD_BY_ID[cardId]
  if (def?.category === 'auxiliary' && state.activeDaoLaw === '返璞归真') return false
  const eff = getEffectiveCardState(state, cardId, handCard)
  return eff.grade >= 1
}

/**
 * Checks if a card has reached 玄品 (grade >= 2) for auto-unlocked stack mechanisms (剑意/破绽/通明/浪势/火种/炎势/山势/基础承续/R映照).
 */
export function hasXuanAutoMech(state: BattleState, cardId: string, handCard?: HandCardInstance): boolean {
  if (handCard?.isMirror) return false
  const def = CARD_BY_ID[cardId]
  if (def?.category === 'auxiliary' && state.activeDaoLaw === '返璞归真') return false
  const eff = getEffectiveCardState(state, cardId, handCard)
  return eff.grade >= 2
}

/**
 * Canonical evolution check used everywhere in the engine!
 * Handles:
 * - Mirror cards never have evolutions
 * - 返璞归真 disables auxiliary card evolutions
 * - 造化鼎仙C borrowed evolution on a hand card
 * - 天命奇缘·万法皆通 (all 3 numeric-boostable options of unlocked tiers active; rule-only options stay original)
 */
export function hasEvo(
  state: BattleState,
  cardId: string,
  tier: EvolutionTier,
  option: EvolutionOption,
  handCard?: HandCardInstance,
): boolean {
  if (handCard?.isMirror) return false
  const def = CARD_BY_ID[cardId]
  if (!def) return false
  if (def.category === 'auxiliary' && state.activeDaoLaw === '返璞归真') return false

  // Reincarnation stage 1: 前尘·忘川渡 disables treasures
  if (
    def.category === 'treasure' &&
    state.mode === 'reincarnation' &&
    state.contextMeta?.reincarnationStage === 1
  ) {
    return false
  }

  const eff = getEffectiveCardState(state, cardId, handCard)
  const requiredGrade = tier + 1 // tier 1(玄)=grade 2, ..., tier 5(仙)=grade 6
  if (eff.grade < requiredGrade) return false

  const tierKey = tierIndexToKey(tier)
  const chosen = eff.evolutions[tierKey]

  if (chosen === option) return true

  // 造化鼎仙C borrowed evo
  if (handCard?.borrowedEvo && handCard.borrowedEvo.tier === tierKey && handCard.borrowedEvo.option === option) {
    return true
  }

  // 天命奇缘·万法皆通: 已解锁进化层的三个数值型选项均生效；互斥规则仅原选项生效
  if (state.activeDestiny === '万法皆通') {
    const id = evoId(cardId, tier, option)
    if (NUMERIC_BOOSTABLE_EVO_IDS.has(id)) {
      return true
    }
  }

  return false
}

/** Whether treasures are active in this battle (disabled in Reincarnation Stage 1). */
export function areTreasuresAllowed(state: BattleState): boolean {
  return !(state.mode === 'reincarnation' && state.contextMeta?.reincarnationStage === 1)
}

/** Check if a specific treasure is equipped (or active as weakened unequipped via 万宝齐鸣). */
export function isTreasureEquipped(state: BattleState, treasureId: string): boolean {
  if (!areTreasuresAllowed(state)) return false
  return state.treasureIds.includes(treasureId)
}

/** Returns weakened unequipped treasures active via 大道法则·万宝齐鸣 (25% numeric base only). */
export function isTreasureWanBaoWeakened(state: BattleState, treasureId: string): boolean {
  if (!areTreasuresAllowed(state)) return false
  if (state.activeDaoLaw !== '万宝齐鸣') return false
  if (state.treasureIds.includes(treasureId)) return false
  return Boolean(state.cards[treasureId])
}

/**
 * Computes the effective Dao Art activation threshold & actual cost (V4 ruling: threshold == actual cost, min 50).
 */
export function getDaoArtCost(state: BattleState): number {
  let cost = 100
  if (isTreasureEquipped(state, 'card_14')) {
    if (hasEvo(state, 'card_14', 2, 'C')) cost -= 10 // 地C 神通消耗降低10点
    if (hasEvo(state, 'card_14', 4, 'C')) cost -= 15 // 圣C 神通消耗额外降低15点
    if (hasEvo(state, 'card_14', 1, 'C')) cost = Math.round(cost * 0.9) // 玄C 灵力消耗降低10%
  }
  return Math.max(GLOBAL_CAPS.MIN_DAO_ART_COST, cost)
}

/**
 * Checks whether player can activate Dao Art right now (including 聚灵葫芦仙C auto-supplement).
 */
export function canActivateDaoArt(state: BattleState): boolean {
  if (!state.daoArtUnlocked) return false
  if (state.activeDaoLaw === '燃灵证道') return false
  const cost = getDaoArtCost(state)
  if (state.qi >= cost) return true
  if (isTreasureEquipped(state, 'card_14') && hasEvo(state, 'card_14', 5, 'C')) {
    return state.qi + state.flags.gourdStoredQi >= cost
  }
  return false
}

/**
 * Computes additive base multiplier for a Treasure's boostable combat numbers.
 * Follows V4 additive scaling rule:
 * - 天工御宝经 base +25% (+10% 灵品觉醒)
 * - 天工御宝经 玄B +25%, 圣B +50%, 仙B first-use +50% (V4 ruling)
 * - 天工御宝经 万器归宗 仙C +50% on numeric evolutions (handled separately)
 * - 万器朝宗神通 +40%
 * - 厚德载物 灵品 +10%, 玄B +20%, 天B +30%, 圣B +50% (if natal treasure), 仙B +100%
 */
export function getTreasureNumericScale(
  state: BattleState,
  treasureId: string,
  playedCardIds: readonly string[],
  isDaoArt: boolean,
  isFirstUseThisBattle = false,
): number {
  let bonus = 0
  if (state.manualId === 'card_04') {
    bonus += 0.25 // 器修基础法宝数值×1.25
    if (hasAwakening(state, 'card_04')) bonus += 0.10
    if (hasEvo(state, 'card_04', 1, 'B')) bonus += 0.25
    if (hasEvo(state, 'card_04', 4, 'B')) bonus += 0.50
    if (isFirstUseThisBattle && hasEvo(state, 'card_04', 5, 'B')) bonus += 0.50 // V4 ruling 器修仙B
    if (isDaoArt) bonus += 0.40 // 万器朝宗神通
  }
  // 厚德载物 (card_43) when played this strike
  if (playedCardIds.includes('card_43')) {
    const c43 = state.hand.find(h => h.cardId === 'card_43' && !h.isMirror)
    if (hasAwakening(state, 'card_43', c43)) bonus += 0.10
    if (hasEvo(state, 'card_43', 1, 'B', c43)) bonus += 0.20
    if (hasEvo(state, 'card_43', 3, 'B', c43)) bonus += 0.30
    if (hasEvo(state, 'card_43', 4, 'B', c43) && state.natalTreasureId === treasureId) bonus += 0.50
    if (hasEvo(state, 'card_43', 5, 'B', c43)) bonus += 1.00
  }
  return 1 + bonus
}

/**
 * Computes additive equipment base numerical scale (used for 剑/刀/枪/幡/印; NOT applied to 以身为器!).
 */
export function getEquipmentBaseScale(
  state: BattleState,
  playedCardIds: readonly string[],
  isDaoArt: boolean,
): { baseScale: number; evoScale: number; swordExtraPScale: number } {
  if (state.useBodyAsWeapon || !state.equipmentId) {
    return { baseScale: 1, evoScale: 1, swordExtraPScale: 0 }
  }
  let baseBonus = 0
  let evoBonus = 0
  let swordExtraP = 0

  // 天工御宝经 (card_04)
  if (state.manualId === 'card_04') {
    if (hasEvo(state, 'card_04', 1, 'A')) baseBonus += 0.25
    if (hasEvo(state, 'card_04', 4, 'A')) baseBonus += 0.50
    if (hasEvo(state, 'card_04', 5, 'A')) baseBonus += 1.00 // 翻倍 (+100%)
    if (hasEvo(state, 'card_04', 3, 'A')) evoBonus += 0.30
    if (hasEvo(state, 'card_04', 5, 'C')) evoBonus += 0.50
    if (isDaoArt) baseBonus += 0.40 // 万器朝宗神通
  }

  // 天地造化·造化玉露: 装备数值型进化效果提高50%
  if (state.activeZaoHua.includes('造化玉露')) {
    evoBonus += 0.50
  }

  // 剑心通明 (card_23) B路线
  if (playedCardIds.includes('card_23')) {
    const c23 = state.hand.find(h => h.cardId === 'card_23' && !h.isMirror)
    if (hasEvo(state, 'card_23', 1, 'B', c23)) baseBonus += 0.20
    if (hasEvo(state, 'card_23', 2, 'B', c23) && state.equipmentId === 'card_06') swordExtraP += 0.30
    if (hasEvo(state, 'card_23', 3, 'B', c23)) evoBonus += 0.30
    if (hasEvo(state, 'card_23', 4, 'B', c23)) baseBonus += 0.50
    if (hasEvo(state, 'card_23', 5, 'B', c23)) baseBonus += 1.00
  }

  // 厚德载物 (card_43) base & A路线
  if (playedCardIds.includes('card_43')) {
    const c43 = state.hand.find(h => h.cardId === 'card_43' && !h.isMirror)
    const eff43 = getEffectiveCardState(state, 'card_43', c43)
    baseBonus += 0.15 + 0.005 * (eff43.level - 1)
    if (hasEvo(state, 'card_43', 1, 'A', c43)) baseBonus += 0.25
    if (hasEvo(state, 'card_43', 2, 'A', c43)) evoBonus += 0.25
    if (hasEvo(state, 'card_43', 3, 'A', c43)) baseBonus += 0.50
    if (hasEvo(state, 'card_43', 4, 'A', c43)) evoBonus += 0.50
    if (hasEvo(state, 'card_43', 5, 'A', c43)) baseBonus += 1.00
  }

  return {
    baseScale: 1 + baseBonus,
    evoScale: 1 + evoBonus,
    swordExtraPScale: swordExtraP,
  }
}

/**
 * Computes additive move (招式) base & boostable evolution scale (from 剑心通明 & 厚德载物).
 */
export function getMoveScale(
  state: BattleState,
  playedCardIds: readonly string[],
): { baseScale: number; evoScale: number } {
  let baseBonus = 0
  let evoBonus = 0

  // 剑心通明 (card_23)
  if (playedCardIds.includes('card_23')) {
    const c23 = state.hand.find(h => h.cardId === 'card_23' && !h.isMirror)
    const eff23 = getEffectiveCardState(state, 'card_23', c23)
    baseBonus += 0.10 + 0.005 * (eff23.level - 1)
    if (hasAwakening(state, 'card_23', c23) && state.equipmentId === 'card_06' && !state.useBodyAsWeapon) {
      baseBonus += 0.30
    }
    if (hasXuanAutoMech(state, 'card_23', c23)) {
      baseBonus += state.flags.tongmingStacks * 0.05
    }
    if (hasEvo(state, 'card_23', 1, 'A', c23)) baseBonus += 0.30
    if (hasEvo(state, 'card_23', 2, 'A', c23)) evoBonus += 0.20
    if (hasEvo(state, 'card_23', 3, 'A', c23)) baseBonus += 0.50
    if (hasEvo(state, 'card_23', 4, 'A', c23)) evoBonus += 0.40
    if (hasEvo(state, 'card_23', 4, 'B', c23)) baseBonus += 0.50
    if (hasEvo(state, 'card_23', 5, 'A', c23)) baseBonus += 1.00
  }

  // 厚德载物 (card_43) 地C: 招式原始数值提高30%
  if (playedCardIds.includes('card_43')) {
    const c43 = state.hand.find(h => h.cardId === 'card_43' && !h.isMirror)
    if (hasEvo(state, 'card_43', 2, 'C', c43)) baseBonus += 0.30
  }

  return { baseScale: 1 + baseBonus, evoScale: 1 + evoBonus }
}

/**
 * Computes total effective hand size & max play count for the current round.
 */
export function getRoundHandAndPlayLimits(state: BattleState): { handSize: number; maxPlay: number } {
  const manual = CARD_BY_ID[state.manualId]
  let handSize = manual?.manualConfig?.handSize ?? 5
  let maxPlay = manual?.manualConfig?.maxPlay ?? 3

  // Manual evolutions
  if (state.manualId === 'card_01') {
    if (hasEvo(state, 'card_01', 1, 'B')) handSize += 1
    if (hasEvo(state, 'card_01', 2, 'B') && state.attacksDone === 0) maxPlay = Math.max(maxPlay, 2)
    if (hasEvo(state, 'card_01', 5, 'B')) maxPlay += 1
  }
  if (state.manualId === 'card_02') {
    if (hasEvo(state, 'card_02', 1, 'A')) handSize += 1
    if (hasEvo(state, 'card_02', 1, 'B')) maxPlay += 1
    if (hasEvo(state, 'card_02', 4, 'A')) handSize += 1
    if (hasEvo(state, 'card_02', 4, 'B') && state.attacksDone === 0) maxPlay += 2
    if (hasEvo(state, 'card_02', 5, 'B')) maxPlay += 2
  }

  // Next-round bonuses from previous strike (上善若水 / 御风无痕 / 纯阳真意 / 岁月回响)
  handSize += state.flags.nextRoundExtraDraw
  maxPlay += state.flags.nextRoundExtraMaxPlay

  // Dao Laws (including reincarnation stage 3 random law)
  const law = state.activeDaoLaw ?? state.flags.currentReincarnationLaw ?? null
  if (law === '万法无拘') maxPlay += 2
  if (law === '天地开阔') handSize += 3
  if (law === '大道至简') maxPlay = 1

  // Clamp to global caps
  handSize = Math.max(1, Math.min(GLOBAL_CAPS.MAX_HAND_SIZE, handSize))
  maxPlay = Math.max(1, Math.min(GLOBAL_CAPS.MAX_PLAY_CARDS, maxPlay))
  if (maxPlay > handSize) maxPlay = handSize

  return { handSize, maxPlay }
}

/** Returns count of equipped fixed slots (功法 + 装备 + 招式 + 已装备法宝). */
export function getEquippedFixedSlotCount(state: BattleState): number {
  let count = 2 // manual + move
  if (state.equipmentId && !state.useBodyAsWeapon) count += 1
  if (areTreasuresAllowed(state)) count += state.treasureIds.length
  return count
}

/** Returns count of equipped fixed cards with grade >= 天品 (grade >= 4). */
export function getEquippedTianPlusCount(state: BattleState): number {
  const ids = [state.manualId, state.moveId]
  if (state.equipmentId && !state.useBodyAsWeapon) ids.push(state.equipmentId)
  if (areTreasuresAllowed(state)) ids.push(...state.treasureIds)
  let count = 0
  for (const id of ids) {
    if ((state.cards[id]?.grade ?? 0) >= 4) count++
  }
  return count
}

/** Returns max natal auxiliary card slots (1 at 筑基+, +1 with 万法通玄经天A). */
export function getMaxNatalAuxSlots(realm: number, manualId: string, manualCard?: OwnedCardState): number {
  if (realm < 2) return 0
  let slots = 1
  if (manualId === 'card_02' && manualCard && manualCard.grade >= 4 && manualCard.evolutions.tian === 'A') {
    slots += 1
  }
  return slots
}

/** Returns unlocked treasure slot count per V4 总体与成长.md */
export function getUnlockedTreasureSlots(realm: number, manualId: string): number {
  const isArtificer = manualId === 'card_04'
  if (isArtificer) {
    if (realm <= 1) return 0
    if (realm <= 3) return 1 // 筑基..金丹
    if (realm <= 6) return 2 // 元婴..炼虚
    return 3 // 合体+
  }
  if (realm <= 2) return 0 // 炼气..筑基
  if (realm <= 6) return 1 // 金丹..炼虚
  return 2 // 合体+
}
