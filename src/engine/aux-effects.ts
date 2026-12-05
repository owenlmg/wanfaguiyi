import { CARD_BY_ID } from '../data/cards'
import { TRAIT_BY_NAME } from '../data/enemies'
import {
  getEffectiveCardState,
  getEquippedFixedSlotCount,
  getEquippedTianPlusCount,
  hasAwakening,
  hasEvo,
  hasXuanAutoMech,
} from './card-helpers'
import { getCounterModifier, isFiveElement } from './elements'
import type { CardRawContribution, StrikeContext } from './strike-context'
import { GLOBAL_CAPS } from './types'
import type { BattleState, CardElement, FiveElement, HandCardInstance } from './types'

/**
 * Battle-start passive triggers for enabled auxiliary cards in the deck pool.
 */
export function applyAuxBattleStart(state: BattleState): void {
  const pool = new Set(state.enabledAuxIds)
  // 庚金剑气 圣B: 开局获得3层剑意
  if (pool.has('card_19') && hasEvo(state, 'card_19', 4, 'B')) {
    state.flags.metalSwordIntent = 3
  }
  // 藏锋诀 地B: 开局自动获得一份锋芒
  if (pool.has('card_21') && hasEvo(state, 'card_21', 2, 'B')) {
    const eff = getEffectiveCardState(state, 'card_21')
    const baseStore = 50 + 3 * (eff.level - 1)
    let storePct = 1
    if (hasEvo(state, 'card_21', 1, 'A')) storePct += 0.5
    if (hasEvo(state, 'card_21', 3, 'A')) storePct += 1.0
    if (hasEvo(state, 'card_21', 5, 'A')) storePct += 2.0
    state.flags.cangfengCharges = 1
    state.flags.cangfengStoredP = Math.round(baseStore * storePct)
  }
  // 青木灵种 地B / 仙B: 开局自动种下灵种
  if (pool.has('card_24')) {
    const initPower =
      10 +
      (hasEvo(state, 'card_24', 1, 'A') ? 20 : 0) +
      (hasEvo(state, 'card_24', 3, 'A') ? 50 : 0)
    const maxSeeds =
      3 +
      (hasEvo(state, 'card_24', 1, 'B') ? 2 : 0) +
      (hasEvo(state, 'card_24', 4, 'B') ? 3 : 0)
    let startSeeds = 0
    if (hasEvo(state, 'card_24', 2, 'B')) startSeeds += 1
    if (hasEvo(state, 'card_24', 5, 'B')) startSeeds += 3
    for (let i = 0; i < Math.min(maxSeeds, startSeeds); i++) {
      state.flags.woodSeeds.push({ power: initPower })
    }
  }
  // 地脉之力 灵品觉醒 + 地A: 战斗开始时自动获得地脉威力
  if (pool.has('card_41')) {
    let startVein = 0
    if (hasAwakening(state, 'card_41')) startVein += 30
    if (hasEvo(state, 'card_41', 2, 'A')) startVein += 100
    state.flags.earthVeinP = startVein
  }
}

/**
 * Phase 2: Auxiliary card cleanses & resistance (不动如山 card_42, 纯阳真意 card_47).
 */
export function applyAuxCleanseAndResist(ctx: StrikeContext): void {
  const { state } = ctx

  // 不动如山 (card_42)
  const h42 = ctx.played.find(h => h.cardId === 'card_42' && !h.isMirror)
  if (h42) {
    const eff = getEffectiveCardState(state, 'card_42', h42)
    let resist = 0.25 + Math.floor((eff.level - 1) / 5) * 0.02
    if (hasEvo(state, 'card_42', 1, 'A', h42)) resist += 0.15
    if (hasEvo(state, 'card_42', 3, 'A', h42)) resist += 0.20
    ctx.numericalResist += resist
    if (hasEvo(state, 'card_42', 4, 'A', h42)) ctx.immuneNumericalDebuff = true

    // Cleanse hand negative statuses
    const cleanseAll = !state.flags.mountainFirstUsed && hasEvo(state, 'card_42', 5, 'A', h42)
    let cleanseBudget = 0
    if (!state.flags.mountainFirstUsed && hasAwakening(state, 'card_42', h42)) cleanseBudget += 1
    if (hasEvo(state, 'card_42', 2, 'A', h42)) cleanseBudget += 1
    if (cleanseAll) cleanseBudget = 99

    let localCleansed = 0
    for (const card of state.hand) {
      if (localCleansed >= cleanseBudget) break
      if (card.erodedPct > 0) {
        card.erodedPct = 0
        localCleansed++
        ctx.cleansedCount++
      } else if (card.locked) {
        card.locked = false
        localCleansed++
        ctx.cleansedCount++
      }
    }
    if (localCleansed > 0) {
      ctx.masteryTriggered.add('card_42')
      if (hasEvo(state, 'card_42', 3, 'B', h42)) ctx.qiGainFlat += localCleansed * 10
      ctx.steps.push({ phase: 'cleanse_resist_element', label: '不动如山净化', detail: `净化${localCleansed}项手牌负面状态`, sourceCardId: 'card_42' })
    }
    state.flags.mountainFirstUsed = true
  }

  // 纯阳真意 (card_47)
  const h47 = ctx.played.find(h => h.cardId === 'card_47' && !h.isMirror)
  if (h47) {
    const canCleanseSelf = hasEvo(state, 'card_47', 2, 'A', h47)
    const scopeAllHand = hasEvo(state, 'card_47', 3, 'A', h47) || hasEvo(state, 'card_47', 5, 'A', h47)
    const cleanseAll = hasEvo(state, 'card_47', 5, 'A', h47)
    const budget = cleanseAll ? 99 : 1 + (hasEvo(state, 'card_47', 1, 'A', h47) ? 1 : 0)
    const targets = scopeAllHand ? state.hand : ctx.played
    let localCleansed = 0
    for (const card of targets) {
      if (localCleansed >= budget) break
      if (card.uid === h47.uid && !canCleanseSelf) continue
      if (card.erodedPct > 0) {
        card.erodedPct = 0
        localCleansed++
        ctx.cleansedCount++
      } else if (card.locked) {
        card.locked = false
        localCleansed++
        ctx.cleansedCount++
      }
    }
    if (localCleansed > 0) {
      ctx.masteryTriggered.add('card_47')
      if (hasEvo(state, 'card_47', 1, 'C', h47)) ctx.totalP += localCleansed * 80
      if (hasEvo(state, 'card_47', 2, 'C', h47)) ctx.totalM += localCleansed * 0.3
      if (hasEvo(state, 'card_47', 3, 'C', h47)) ctx.qiGainFlat += localCleansed * 15
      if (hasEvo(state, 'card_47', 4, 'C', h47)) ctx.totalR += localCleansed * 0.3
      if (hasEvo(state, 'card_47', 5, 'C', h47)) {
        ctx.fCardBonus += 1.0 // ×2
        state.flags.nextRoundExtraDraw += 1
      }
      ctx.steps.push({ phase: 'cleanse_resist_element', label: '纯阳净世', detail: `净化${localCleansed}项负面状态`, sourceCardId: 'card_47' })
    }
    // Check pure state after cleanse (纯阳圣A: 本次出招结束前，已选牌免疫新增普通手牌负面状态)
    if (hasEvo(state, 'card_47', 4, 'A', h47)) {
      for (const card of ctx.played) {
        card.erodedPct = 0
        card.locked = false
      }
    }
    ctx.isPureState = ctx.played.every(c => c.erodedPct === 0 && !c.locked)
    if (ctx.isPureState && hasAwakening(state, 'card_47', h47)) {
      ctx.masteryTriggered.add('card_47')
    }
  }
}

/**
 * Helper: resolves an auxiliary card's raw base (P, M, R) BEFORE cross-card boosts (润物无声) and mirror scaling.
 * Strictly deterministic and non-recursive!
 */
function computeSingleAuxRawBase(
  ctx: StrikeContext,
  h: HandCardInstance,
  overrideLevel?: number,
): { p: number; m: number; r: number } {
  const { state } = ctx
  const eff = getEffectiveCardState(state, h.cardId, h)
  const lv = overrideLevel ?? eff.level
  const cid = h.cardId
  let p = 0
  let m = 0
  let r = 0

  switch (cid) {
    case 'card_19': { // 庚金剑气
      p = 35 + 3 * (lv - 1)
      let pct = 1
      if (hasEvo(state, cid, 1, 'A', h)) pct += 0.50
      if (hasEvo(state, cid, 3, 'A', h)) pct += 1.00
      if (hasEvo(state, cid, 5, 'A', h)) pct += 2.00
      if (ctx.isSingleCard && hasEvo(state, cid, 1, 'C', h)) pct += 0.80
      p *= pct
      if (hasXuanAutoMech(state, cid, h) && state.flags.metalSwordIntent > 0) {
        p += state.flags.metalSwordIntent * (15 + (hasEvo(state, cid, 5, 'B', h) ? 30 : 0))
        if (hasEvo(state, cid, 3, 'B', h)) m += state.flags.metalSwordIntent * 0.10
      }
      break
    }
    case 'card_20': { // 破法金针
      p = 10 + 1 * (lv - 1)
      if (hasAwakening(state, cid, h) && (ctx.enemyHasShieldBefore || ctx.enemyRawReductionBefore > 0)) {
        p *= 2
      }
      if (hasEvo(state, cid, 2, 'C', h)) p += state.enemy.flawStacks * 20
      if (hasEvo(state, cid, 4, 'C', h)) m += state.enemy.flawStacks * 0.10
      break
    }
    case 'card_21': { // 藏锋诀
      p = 5
      break
    }
    case 'card_22': { // 分光剑影
      const otherAuxCount = ctx.played.filter(x => x.uid !== h.uid).length
      const otherMetalCount = ctx.played.filter(
        x => x.uid !== h.uid && (x.overrideElement ?? CARD_BY_ID[x.cardId]?.element) === '金',
      ).length
      let perOtherP = 15 + 1 * (lv - 1)
      if (hasEvo(state, cid, 3, 'B', h)) perOtherP *= 2
      if (hasEvo(state, cid, 1, 'B', h)) perOtherP += 20
      let pFromOthers = otherAuxCount * perOtherP + (hasEvo(state, cid, 1, 'A', h) ? otherMetalCount * 30 : 0)
      let mFromOthers =
        (hasEvo(state, cid, 2, 'B', h) ? otherAuxCount * 0.10 : 0) +
        (hasEvo(state, cid, 2, 'A', h) ? otherMetalCount * 0.15 : 0)
      let rFromOthers = hasEvo(state, cid, 4, 'B', h) ? otherAuxCount * 0.15 : 0
      if (hasEvo(state, cid, 5, 'B', h)) {
        pFromOthers *= 2
        mFromOthers *= 2
        rFromOthers *= 2
      }
      p = pFromOthers
      m = mFromOthers + (hasAwakening(state, cid, h) && otherAuxCount >= 2 ? 0.20 : 0)
      r = rFromOthers
      break
    }
    case 'card_23': { // 剑心通明
      if (hasEvo(state, cid, 2, 'C', h)) p += state.flags.tongmingStacks * 20
      if (hasEvo(state, cid, 4, 'C', h)) m += state.flags.tongmingStacks * 0.10
      if (hasEvo(state, cid, 5, 'C', h) && state.flags.tongmingStacks >= 5) r += 1.5
      break
    }
    case 'card_24': { // 青木灵种
      p = 15 + 1 * (lv - 1)
      break
    }
    case 'card_25': { // 枯木逢春
      const done = state.attacksDone
      let baseM = 0.15 + 0.01 * (lv - 1)
      let baseMPct = 1
      if (hasEvo(state, cid, 1, 'B', h)) baseMPct += 0.50
      if (hasEvo(state, cid, 3, 'B', h) && done >= 2) baseMPct += 1.00
      baseM *= baseMPct

      let perDoneM = 0.10
      if (hasEvo(state, cid, 1, 'A', h)) perDoneM += 0.15
      if (hasEvo(state, cid, 3, 'A', h)) perDoneM += 0.30
      if (hasEvo(state, cid, 2, 'B', h)) perDoneM *= 1.5

      let doneP = hasEvo(state, cid, 2, 'A', h) ? done * 30 : 0
      let doneM = done * perDoneM
      let doneR = hasEvo(state, cid, 4, 'A', h) ? done * 0.15 : 0
      if (hasEvo(state, cid, 5, 'A', h)) {
        doneP *= 2.5
        doneM *= 2.5
        doneR *= 2.5
      }

      p = doneP + (hasEvo(state, cid, 1, 'C', h) && state.attacksLeft <= 2 ? 100 : 0)
      m = baseM + doneM
      r = doneR + (hasEvo(state, cid, 2, 'C', h) && ctx.isLastStrike ? 0.5 : 0)
      if (hasAwakening(state, cid, h) && ctx.isLastStrike) m *= 1.5
      if (hasEvo(state, cid, 5, 'B', h) && done >= 4) {
        p *= 2
        m *= 2
        r *= 2
      }
      break
    }
    case 'card_26': { // 青藤缠丝
      p = 10 + 1 * (lv - 1)
      if (hasEvo(state, cid, 3, 'C', h)) p += state.enemy.entangleStacks * 30
      break
    }
    case 'card_27': { // 百草聚灵
      const d = ctx.distinctFiveElements.length
      p = d * (12 + 1 * (lv - 1) + (hasEvo(state, cid, 1, 'A', h) ? 20 : 0))
      m = (hasAwakening(state, cid, h) && d >= 3 ? 0.3 : 0) + (hasEvo(state, cid, 2, 'A', h) ? d * 0.1 : 0)
      r = hasEvo(state, cid, 3, 'A', h) ? d * 0.15 : 0
      if (hasEvo(state, cid, 4, 'C', h) && state.qi >= 100) m += 1.5
      break
    }
    case 'card_28': { // 长生真意
      p = 10 + 1 * (lv - 1)
      break
    }
    case 'card_29': { // 玄水灵泉
      p = 10 + 1 * (lv - 1)
      if (ctx.isDaoArt && hasEvo(state, cid, 2, 'C', h)) p *= 2
      if (ctx.isDaoArt && hasEvo(state, cid, 1, 'C', h)) m += 0.5
      if (ctx.isDaoArt && hasEvo(state, cid, 3, 'C', h)) r += 0.8
      break
    }
    case 'card_30': { // 水镜映月 (raw itself is 0; snapshot copy occurs in Phase 5!)
      break
    }
    case 'card_31': { // 沧海潮生
      const isOdd = (state.attacksDone + 1) % 2 === 1 // 奇数招涨潮，偶数招退潮
      let riseP = 30 + 2 * (lv - 1)
      let ebbM = 0.4 + Math.floor((lv - 1) / 5) * 0.05
      const tideRepeat = hasAwakening(state, cid, h) && state.flags.tidePrevUsed ? 1.2 : 1.0
      let riseScale = tideRepeat + (hasEvo(state, cid, 1, 'A', h) ? 0.5 : 0) + (hasEvo(state, cid, 3, 'A', h) ? 1.0 : 0)
      let ebbScale = tideRepeat + (hasEvo(state, cid, 1, 'B', h) ? 0.5 : 0) + (hasEvo(state, cid, 3, 'B', h) ? 1.0 : 0)

      const bothActive = hasEvo(state, cid, 5, 'C', h) && state.flags.waveStacks >= 6
      if (bothActive) {
        p = riseP * riseScale * 1.5
        m = ebbM * ebbScale * 1.5
      } else if (isOdd) {
        p = riseP * riseScale
        if (hasEvo(state, cid, 5, 'A', h)) m = ebbM * tideRepeat
      } else {
        m = ebbM * ebbScale
        if (hasEvo(state, cid, 5, 'B', h)) p = riseP * tideRepeat
        if (hasEvo(state, cid, 2, 'B', h)) r += 0.3
      }
      if (hasXuanAutoMech(state, cid, h) && state.flags.waveStacks > 0) {
        p += state.flags.waveStacks * (10 + (hasEvo(state, cid, 2, 'C', h) ? 20 : 0))
        if (hasEvo(state, cid, 3, 'C', h)) m += state.flags.waveStacks * 0.1
      }
      break
    }
    case 'card_32': { // 润物无声 (main boost applied to other aux cards; B route gives P/M per other card)
      const others = ctx.played.filter(x => x.uid !== h.uid).length
      if (hasEvo(state, cid, 2, 'B', h)) p += others * 20
      if (hasEvo(state, cid, 4, 'B', h)) m += others * 0.2
      break
    }
    case 'card_33': { // 上善若水
      p = 10 + 1 * (lv - 1)
      if (hasEvo(state, cid, 2, 'A', h) && ctx.shangshanElement && ctx.shangshanElement !== '水') {
        p *= 1.5
      }
      break
    }
    case 'card_34': { // 赤炎火种
      let baseM = 0.30 + 0.015 * (lv - 1)
      let mPct = 1
      if (!state.flags.fireFirstUsed && hasAwakening(state, cid, h)) mPct += 0.30
      if (!state.flags.fireFirstUsed && hasEvo(state, cid, 1, 'A', h)) mPct += 0.50
      if (hasEvo(state, cid, 1, 'B', h)) mPct += 0.30
      if (hasEvo(state, cid, 3, 'B', h)) mPct += 0.50
      if (hasEvo(state, cid, 5, 'B', h)) mPct += 1.00
      m = baseM * mPct
      if (hasEvo(state, cid, 2, 'B', h)) m += 0.3
      if (hasEvo(state, cid, 4, 'B', h)) r += 0.5
      if (ctx.isFirstStrike && hasEvo(state, cid, 2, 'A', h)) p += 100
      if (!state.flags.fireFirstUsed && hasEvo(state, cid, 3, 'A', h)) r += 0.8
      if (hasXuanAutoMech(state, cid, h) && state.flags.fireSeedStacks > 0) {
        m += state.flags.fireSeedStacks * (0.05 + (hasEvo(state, cid, 3, 'C', h) ? 0.10 : 0))
        if (hasEvo(state, cid, 2, 'C', h)) p += state.flags.fireSeedStacks * 20
      }
      if (hasEvo(state, cid, 5, 'C', h) && state.flags.fireSeedStacks >= 6) m *= 2
      break
    }
    case 'card_35': { // 星火燎原
      const basePerFire = 0.20 + 0.01 * (lv - 1)
      const fireScale = hasEvo(state, cid, 5, 'A', h) ? 2.5 : 1.0
      let otherFire = 0
      let otherWood = 0
      let otherMWT = 0
      for (const x of ctx.played) {
        if (x.uid === h.uid) continue
        const el = x.overrideElement ?? (x.cardId === 'card_33' && ctx.shangshanElement ? ctx.shangshanElement : CARD_BY_ID[x.cardId]?.element)
        if (el === '火') otherFire++
        else if (el === '木') otherWood++
        else if (el === '金' || el === '水' || el === '土') otherMWT++
      }
      m += otherFire * (basePerFire * fireScale + (hasEvo(state, cid, 1, 'A', h) ? 0.2 : 0))
      if (hasEvo(state, cid, 2, 'A', h)) p += otherFire * 40
      if (hasAwakening(state, cid, h)) {
        const woodRatio = hasEvo(state, cid, 1, 'B', h) ? 1.0 : 0.5
        m += otherWood * basePerFire * woodRatio
      }
      if (hasEvo(state, cid, 2, 'B', h)) m += otherMWT * basePerFire * 0.3
      if (hasEvo(state, cid, 3, 'B', h)) r += otherWood * 0.2
      if (hasXuanAutoMech(state, cid, h) && state.flags.flameMomentumStacks > 0) {
        m += state.flags.flameMomentumStacks * (0.10 + (hasEvo(state, cid, 3, 'C', h) ? 0.15 : 0))
        if (hasEvo(state, cid, 2, 'C', h)) p += state.flags.flameMomentumStacks * 25
      }
      if (hasEvo(state, cid, 5, 'C', h) && state.flags.flameMomentumStacks >= 6) m *= 2
      break
    }
    case 'card_36': { // 三昧真火
      const baseFullM = 0.8 + 0.02 * (lv - 1)
      let demonCostCardBonus = state.manualId === 'card_05' && hasEvo(state, 'card_05', 3, 'C') ? 1.4 : 1.0
      if (ctx.sanmeiPaidBase) {
        let mPct = 1
        if (hasEvo(state, cid, 5, 'A', h)) mPct += 1.5
        if (ctx.isDaoArt && hasEvo(state, cid, 3, 'C', h)) mPct += 1.0
        m = baseFullM * mPct * demonCostCardBonus
        if (hasEvo(state, cid, 2, 'A', h)) m += 0.5
      } else {
        m = (hasEvo(state, cid, 4, 'A', h) ? baseFullM * 0.5 : 0.15) * demonCostCardBonus
      }
      if (ctx.sanmeiExtraBurned > 0) {
        p += ctx.sanmeiExtraBurned * (10 + (hasEvo(state, cid, 2, 'B', h) ? 10 : 0)) * demonCostCardBonus
        if (hasEvo(state, cid, 3, 'B', h)) m += ctx.sanmeiExtraBurned * 0.03 * demonCostCardBonus
        if (hasEvo(state, cid, 4, 'B', h)) r += ctx.sanmeiExtraBurned * 0.02 * demonCostCardBonus
      }
      if (ctx.isDaoArt && hasEvo(state, cid, 1, 'C', h)) r += 0.5
      break
    }
    case 'card_37': { // 红莲业火
      const lostSteps = Math.floor(((1 - ctx.enemyHpRatioBefore) * 100) / 10)
      const perStepM = 0.12 + Math.floor((lv - 1) / 5) * 0.01 + (hasEvo(state, cid, 1, 'A', h) ? 0.08 : 0)
      m += lostSteps * perStepM
      if (hasAwakening(state, cid, h) && ctx.enemyHpRatioBefore < 0.30) m += 0.4
      if (hasEvo(state, cid, 2, 'A', h) && ctx.enemyHpRatioBefore < 0.50) p += 150
      if (hasEvo(state, cid, 3, 'A', h)) r += lostSteps * 0.08
      if (hasEvo(state, cid, 1, 'B', h) && ctx.enemyRawReductionBefore > 0) m += 0.4
      if (hasEvo(state, cid, 2, 'B', h)) p += Math.floor((ctx.enemyRawReductionBefore * 100) / 10) * 30
      if (hasEvo(state, cid, 1, 'C', h) && ctx.enemyRealmHigherSmall > 0) m += 0.3
      if (hasEvo(state, cid, 2, 'C', h) && ctx.enemyRealmHigherSmall > 0) p += Math.min(8, ctx.enemyRealmHigherSmall) * 30
      if (hasEvo(state, cid, 3, 'C', h) && ctx.enemyRealmHigherBig) m += 1.0
      if (hasEvo(state, cid, 4, 'B', h) && ctx.enemyRawReductionBefore >= 0.40) m *= 2
      break
    }
    case 'card_38': { // 焚天印
      if (hasAwakening(state, cid, h) && ctx.isLastStrike) m += 0.3
      if (ctx.fentianActualBacklashRatio > 0) {
        const tiers = Math.floor((ctx.fentianActualBacklashRatio * 100 + 1e-6) / 10)
        if (hasEvo(state, cid, 1, 'B', h)) p += tiers * 50
        if (hasEvo(state, cid, 2, 'B', h)) m += tiers * 0.2
        if (hasEvo(state, cid, 4, 'B', h)) r += tiers * 0.2
      }
      break
    }
    case 'card_39': { // 戊土灵石
      let baseP = 40 + 3 * (lv - 1)
      let pct = 1
      if (hasEvo(state, cid, 1, 'A', h)) pct += 0.30
      if (hasEvo(state, cid, 3, 'A', h)) pct += 0.50
      if (hasEvo(state, cid, 5, 'A', h)) pct += 1.00
      p = baseP * pct
      if (hasEvo(state, cid, 2, 'A', h)) p += 100
      if (hasEvo(state, cid, 4, 'A', h)) p += ctx.playerBaseP * 0.30
      break
    }
    case 'card_40': { // 镇岳真诀
      let baseP = 20 + 2 * (lv - 1)
      let pct = 1
      if (hasAwakening(state, cid, h)) {
        pct += Math.min(0.30, Math.floor((ctx.enemyRawReductionBefore * 100) / 10) * 0.10)
      }
      if (hasEvo(state, cid, 2, 'C', h) && ctx.enemyHasShieldBefore) pct += 0.50
      p = baseP * pct
      const redSteps = Math.floor((ctx.enemyRawReductionBefore * 100) / 10)
      if (hasEvo(state, cid, 1, 'C', h)) p += redSteps * 30
      if (hasEvo(state, cid, 3, 'C', h)) m += redSteps * 0.15
      if (hasEvo(state, cid, 4, 'C', h) && ctx.enemyRawReductionBefore >= 0.40) r += 1.0
      break
    }
    case 'card_41': { // 地脉之力
      p = state.flags.earthVeinP
      if (p > 0) {
        const hundreds = Math.floor(p / 100)
        if (hasEvo(state, cid, 1, 'C', h)) m += hundreds * 0.15
        if (hasEvo(state, cid, 2, 'C', h)) r += hundreds * 0.10
      }
      break
    }
    case 'card_42': { // 不动如山
      p = 15 + 1 * (lv - 1)
      if (hasXuanAutoMech(state, cid, h) && state.flags.mountainStacks > 0) {
        const mul = hasEvo(state, cid, 5, 'C', h) && state.flags.mountainStacks >= 5 ? 2 : 1
        p += state.flags.mountainStacks * (15 + (hasEvo(state, cid, 2, 'C', h) ? 30 : 0)) * mul
        if (hasEvo(state, cid, 3, 'C', h)) m += state.flags.mountainStacks * 0.10 * mul
      }
      break
    }
    case 'card_43': { // 厚德载物
      const fixedSlots = getEquippedFixedSlotCount(state)
      if (hasEvo(state, cid, 1, 'C', h)) p += fixedSlots * 30
      if (hasEvo(state, cid, 2, 'B', h)) m += state.treasureIds.length * 0.2
      if (hasEvo(state, cid, 3, 'C', h)) r += fixedSlots * 0.1
      if (hasEvo(state, cid, 4, 'C', h)) m += getEquippedTianPlusCount(state) * 0.3
      break
    }
    case 'card_44': { // 九霄劫雷
      p = 20 + 2 * (lv - 1)
      break
    }
    case 'card_45': { // 御风无痕
      let baseP = 15 + 2 * (lv - 1)
      let pct = 1
      if (hasEvo(state, cid, 1, 'A', h)) pct += 0.50
      if (hasEvo(state, cid, 3, 'A', h)) pct += 1.00
      p = baseP * pct
      if (hasEvo(state, cid, 2, 'A', h)) p += (ctx.played.length - 1) * 30
      const excessFree = Math.max(0, ctx.actualPlayCount - ctx.effectiveMaxPlay)
      if (hasEvo(state, cid, 1, 'C', h) && ctx.actualPlayCount >= ctx.effectiveMaxPlay) m += 0.3
      if (hasEvo(state, cid, 2, 'C', h) && excessFree > 0) r += 0.5
      if (hasEvo(state, cid, 3, 'C', h) && excessFree > 0) m += excessFree * 0.5
      break
    }
    case 'card_46': { // 太阴真意 (P->M conversion handled in Phase 5!)
      break
    }
    case 'card_47': { // 纯阳真意
      let baseP = 20 + 2 * (lv - 1)
      if (ctx.isPureState && hasEvo(state, cid, 2, 'B', h)) baseP *= 2
      p = baseP
      if (ctx.isPureState) {
        if (hasAwakening(state, cid, h)) m += 0.3
        if (hasEvo(state, cid, 1, 'B', h)) m += 0.3
        if (hasEvo(state, cid, 3, 'B', h)) r += 0.8
      }
      break
    }
    case 'card_48': { // 岁月回响 (history inheritance handled in Phase 5!)
      break
    }
  }

  return { p, m, r }
}

/**
 * Phase 3: Compute all played auxiliary cards' raw contributions (with counter mod, multi-card efficiency,
 * 润物无声 boosts, 独剑/本命/返璞归真/大道至简/天地造化 element boosts, erosion & resist).
 * Also adds passive ongoing aux effects (青木灵种, 青藤缠丝, 藏锋诀 release).
 */
export function applyAuxRawValues(ctx: StrikeContext): void {
  const { state } = ctx

  // 1. Check 润物无声 (card_32) presence for boosting other aux cards' raw values
  const h32 = ctx.played.find(h => h.cardId === 'card_32' && !h.isMirror)
  let runwuAllPct = 0
  let runwuLowestUid: string | null = null
  let runwuLowestExtraPct = 0
  let runwuLowestTempLevel: number | undefined = undefined
  if (h32) {
    const eff32 = getEffectiveCardState(state, 'card_32', h32)
    runwuAllPct = 0.10 + 0.003 * (eff32.level - 1)
    if (hasEvo(state, 'card_32', 1, 'B', h32)) runwuAllPct += 0.15
    if (hasEvo(state, 'card_32', 3, 'B', h32)) runwuAllPct += 0.25
    if (hasEvo(state, 'card_32', 5, 'B', h32)) runwuAllPct += 0.50

    // Find lowest level other real aux card (tie-break by stable cardId order per L20028)
    const otherReals = ctx.played
      .filter(x => x.uid !== h32.uid && !x.isMirror)
      .sort((a, b) => {
        const la = getEffectiveCardState(state, a.cardId, a).level
        const lb = getEffectiveCardState(state, b.cardId, b).level
        if (la !== lb) return la - lb
        return a.cardId.localeCompare(b.cardId)
      })
    if (otherReals.length > 0) {
      const target = otherReals[0]
      runwuLowestUid = target.uid
      const targetLv = getEffectiveCardState(state, target.cardId, target).level
      if (hasAwakening(state, 'card_32', h32)) runwuLowestExtraPct += 0.15
      if (hasEvo(state, 'card_32', 1, 'C', h32)) runwuLowestExtraPct += 0.30
      if (hasEvo(state, 'card_32', 2, 'C', h32) && eff32.level > targetLv) {
        runwuLowestExtraPct += Math.floor((eff32.level - targetLv) / 10) * 0.10
      }
      if (hasEvo(state, 'card_32', 4, 'C', h32)) runwuLowestExtraPct += 0.50
      if (hasEvo(state, 'card_32', 5, 'C', h32)) {
        runwuLowestTempLevel = Math.max(targetLv, eff32.level)
      } else if (hasEvo(state, 'card_32', 3, 'C', h32)) {
        runwuLowestTempLevel = Math.min(70, targetLv + 10)
      }
      ctx.masteryTriggered.add('card_32')
    }
    if (runwuAllPct > 0) {
      ctx.steps.push({
        phase: 'raw_values',
        label: '润物无声',
        detail: `他牌+${Math.round(runwuAllPct * 100)}%`,
        sourceCardId: 'card_32',
      })
    }
  }

  // 2. Determine 焚天印 actual backlash ratio BEFORE raw base calc (for 逆焰 B路线)
  const h38 = ctx.played.find(h => h.cardId === 'card_38' && !h.isMirror)
  if (h38) {
    const exemptFirst = !state.flags.fentianFirstUsed && hasEvo(state, 'card_38', 4, 'A', h38)
    if (exemptFirst) {
      ctx.fentianActualBacklashRatio = 0
    } else {
      let pen = 0.20
      if (hasEvo(state, 'card_38', 1, 'A', h38)) pen -= 0.05
      if (hasEvo(state, 'card_38', 3, 'A', h38)) pen -= 0.05
      if (hasEvo(state, 'card_38', 2, 'C', h38)) pen += 0.10
      if (hasEvo(state, 'card_38', 3, 'C', h38)) pen += 0.15
      if (hasEvo(state, 'card_38', 4, 'C', h38)) pen += 0.15
      if (hasEvo(state, 'card_38', 5, 'C', h38)) pen += 0.20
      if (hasEvo(state, 'card_38', 5, 'A', h38)) pen = Math.min(0.10, pen)
      // 天魔玄B reduces backlash by 25%
      if (state.manualId === 'card_05' && hasEvo(state, 'card_05', 1, 'B')) pen *= 0.75
      ctx.fentianActualBacklashRatio = Math.max(0, Math.min(GLOBAL_CAPS.MAX_BACKLASH_PENALTY, pen))
    }
  }

  // 3. Multi-card efficiency (威力分摊)
  const efficiency =
    GLOBAL_CAPS.MULTI_CARD_EFFICIENCY[Math.min(8, Math.max(1, ctx.actualPlayCount))] ?? 0.60

  // Enemy 同源压制 tracking
  const hasSameSuppress =
    state.enemy.traits.includes('同源压制') && !state.enemy.sealedTraits['同源压制']
  const seenElCount: Record<string, number> = {}
  // Enemy 五行轮转 resistance element
  const resistEl =
    state.enemy.traits.includes('五行轮转') && !state.enemy.sealedTraits['五行轮转']
      ? state.enemy.currentResistElement
      : undefined

  // 4. First pass: compute raw base for each played card
  const preBoostContribs: CardRawContribution[] = []
  const h45 = ctx.played.find(h => h.cardId === 'card_45' && !h.isMirror)
  const freeBoost50 = Boolean(h45 && hasEvo(state, 'card_45', 4, 'A', h45))

  for (const h of ctx.played) {
    const def = CARD_BY_ID[h.cardId]
    const eff = getEffectiveCardState(state, h.cardId, h)
    const lvOverride = h.uid === runwuLowestUid ? runwuLowestTempLevel : undefined

    let effectiveEl: CardElement = h.overrideElement ?? def.element
    if (h.cardId === 'card_33' && ctx.shangshanElement) {
      if (hasEvo(state, 'card_33', 1, 'A', h) || hasEvo(state, 'card_33', 5, 'A', h)) {
        effectiveEl = ctx.shangshanElement
      }
    }

    const base = computeSingleAuxRawBase(ctx, h, lvOverride)
    let rawP = base.p
    let rawM = base.m
    let rawR = base.r

    // Mirror cards only inherit mirrorRatio of raw base values!
    if (h.isMirror) {
      const ratio = h.mirrorRatio ?? 0.25
      rawP *= ratio
      rawM *= ratio
      rawR *= ratio
    }

    // Card-specific scale multipliers (additive!)
    let cardMul = 1.0
    // 独剑问天诀 玄A / 仙A (单牌基础收益) & 玄C (本命灵牌收益+25%)
    if (state.manualId === 'card_01') {
      if (ctx.isSingleCard && hasEvo(state, 'card_01', 1, 'A')) cardMul += 0.30
      if (ctx.isSingleCard && hasEvo(state, 'card_01', 5, 'A')) cardMul += 1.00
      if (state.natalAuxIds.includes(h.cardId) && hasEvo(state, 'card_01', 1, 'C')) cardMul += 0.25
    }
    // 归元式 圣C: 3种以上不同五行时辅助牌基础数值+30%
    if (state.moveId === 'card_13' && hasEvo(state, 'card_13', 4, 'C') && ctx.distinctFiveElements.length >= 3) {
      cardMul += 0.30
    }
    // 乾坤镜 圣B: 被保留的牌下次出招基础数值+30%
    if (h.retained && state.treasureIds.includes('card_15') && hasEvo(state, 'card_15', 4, 'B')) {
      cardMul += 0.30
    }
    // 造化鼎 炼法
    if (h.refinedPct > 0) cardMul += h.refinedPct
    // 御风无痕 圣A: 本牌及其他免费出牌原始数值+50%
    const isFree = ctx.freePlayUids.has(h.uid)
    if (freeBoost50 && isFree) cardMul += 0.50
    // 润物无声
    if (h32 && h.uid !== h32.uid) {
      cardMul += runwuAllPct
      if (h.uid === runwuLowestUid) cardMul += runwuLowestExtraPct
    }
    // 天地造化 element double (万剑朝宗/万木逢春/水天一色/赤阳当空/大地承道)
    if (effectiveEl === '金' && state.activeZaoHua.includes('万剑朝宗')) cardMul += 1.0
    if (effectiveEl === '木' && state.activeZaoHua.includes('万木逢春')) cardMul += 1.0
    if (effectiveEl === '水' && state.activeZaoHua.includes('水天一色')) cardMul += 1.0
    if (effectiveEl === '火' && state.activeZaoHua.includes('赤阳当空')) cardMul += 1.0
    if (effectiveEl === '土' && state.activeZaoHua.includes('大地承道')) cardMul += 1.0

    // Dao Laws affecting aux raw values
    const law = state.activeDaoLaw ?? state.flags.currentReincarnationLaw ?? null
    if (law === '大道至简' && ctx.isSingleCard) cardMul *= 4
    if (law === '燃灵证道') cardMul *= 2
    if (law === '返璞归真') cardMul *= 3

    // Element Counter vs Enemy (+25% / -20%)
    const immuneNegCounter = h.cardId === 'card_33' && hasEvo(state, 'card_33', 3, 'A', h)
    const counterMod = getCounterModifier(effectiveEl, state.enemy.element, ctx.invertedElements, immuneNegCounter)
    cardMul *= 1 + counterMod

    // Apply cardMul and multi-card efficiency
    rawP *= cardMul * efficiency
    rawM *= cardMul * efficiency
    rawR *= cardMul * efficiency

    // Numerical debuffs (万法侵蚀 / 五行轮转 / 同源压制) with card immunity & player resistance
    const cardImmune =
      (h.cardId === 'card_19' && hasAwakening(state, 'card_19', h)) ||
      (h.cardId === 'card_39' && hasAwakening(state, 'card_39', h)) ||
      ctx.immuneNumericalDebuff
    const resistFrac = cardImmune ? 1.0 : Math.min(GLOBAL_CAPS.MAX_NUMERICAL_RESIST, ctx.numericalResist)

    const applyNumericalDebuff = (penaltyPct: number) => {
      if (penaltyPct <= 0) return
      const effPen = penaltyPct * (1 - resistFrac)
      const resistedPart = penaltyPct - effPen
      if (resistedPart > 0) {
        ctx.resistedCount++
        ctx.resistedPLoss += rawP * resistedPart
      }
      rawP *= 1 - effPen
      rawM *= 1 - effPen
      rawR *= 1 - effPen
    }

    if (h.erodedPct > 0) applyNumericalDebuff(h.erodedPct)
    if (resistEl && effectiveEl === resistEl) applyNumericalDebuff(0.25)
    if (hasSameSuppress && isFiveElement(effectiveEl)) {
      seenElCount[effectiveEl] = (seenElCount[effectiveEl] ?? 0) + 1
      if (seenElCount[effectiveEl] >= 2) applyNumericalDebuff(0.15)
    }

    preBoostContribs.push({
      uid: h.uid,
      cardId: h.cardId,
      isMirror: h.isMirror,
      isRealAux: !h.isMirror,
      effectiveElement: effectiveEl,
      level: lvOverride ?? eff.level,
      rawP,
      rawM,
      rawR,
      eroded: h.erodedPct > 0,
      immuneNumericalDebuff: cardImmune,
      isFreePlay: isFree,
      counterMod,
    })
  }

  // 5. Apply 润物无声 A路线 (highest raw P / M / R other card extra boost; tie-break by cardId)
  if (h32) {
    const others = preBoostContribs.filter(c => c.uid !== h32.uid)
    if (others.length > 0) {
      const pickTop = (getter: (c: CardRawContribution) => number) =>
        others.slice().sort((a, b) => getter(b) - getter(a) || a.cardId.localeCompare(b.cardId))[0]
      const extraAll = (hasEvo(state, 'card_32', 4, 'A', h32) ? 0.50 : 0) + (hasEvo(state, 'card_32', 5, 'A', h32) ? 1.00 : 0)
      if (hasEvo(state, 'card_32', 1, 'A', h32) || extraAll > 0) {
        const topP = pickTop(c => c.rawP)
        if (topP.rawP > 0) topP.rawP *= 1 + (hasEvo(state, 'card_32', 1, 'A', h32) ? 0.30 : 0) + extraAll
      }
      if (hasEvo(state, 'card_32', 2, 'A', h32) || extraAll > 0) {
        const topM = pickTop(c => c.rawM)
        if (topM.rawM > 0) topM.rawM *= 1 + (hasEvo(state, 'card_32', 2, 'A', h32) ? 0.30 : 0) + extraAll
      }
      if (hasEvo(state, 'card_32', 3, 'A', h32) || extraAll > 0) {
        const topR = pickTop(c => c.rawR)
        if (topR.rawR > 0) topR.rawR *= 1 + (hasEvo(state, 'card_32', 3, 'A', h32) ? 0.50 : 0) + extraAll
      }
    }
  }

  // 6. Apply 惊鸿式 地A/圣A (辅助牌提供的基础M收益+25%/+50%) & 破军式 玄B/天B/仙B (基础P最高的辅助牌+30%/+50%/+150%)
  if (state.moveId === 'card_12') {
    let auxMBoost = 0
    if (hasEvo(state, 'card_12', 2, 'A')) auxMBoost += 0.25
    if (hasEvo(state, 'card_12', 4, 'A')) auxMBoost += 0.50
    if (auxMBoost > 0) {
      for (const c of preBoostContribs) c.rawM *= 1 + auxMBoost
    }
  }
  if (state.moveId === 'card_11' && preBoostContribs.length > 0) {
    let topAuxPBoost = 0
    if (hasEvo(state, 'card_11', 1, 'B')) topAuxPBoost += 0.30
    if (hasEvo(state, 'card_11', 3, 'B')) topAuxPBoost += 0.50
    if (hasEvo(state, 'card_11', 5, 'B')) topAuxPBoost += 1.50
    if (topAuxPBoost > 0) {
      const top = preBoostContribs.slice().sort((a, b) => b.rawP - a.rawP || a.cardId.localeCompare(b.cardId))[0]
      if (top.rawP > 0) top.rawP *= 1 + topAuxPBoost
    }
  }

  ctx.auxContribs = preBoostContribs

  // Sum aux raw values into totals
  for (const c of ctx.auxContribs) {
    ctx.totalP += c.rawP
    ctx.totalM += c.rawM
    ctx.totalR += c.rawR
    if (c.rawP > 0 || c.rawM > 0 || c.rawR > 0) {
      ctx.steps.push({
        phase: 'raw_values',
        label: CARD_BY_ID[c.cardId]?.name ?? c.cardId,
        detail: `${c.isMirror ? '[镜像] ' : ''}P+${Math.round(c.rawP)} M+${c.rawM.toFixed(2)} R+${c.rawR.toFixed(2)}`,
        deltaP: c.rawP,
        deltaM: c.rawM,
        deltaR: c.rawR,
        sourceCardId: c.cardId,
      })
    }
  }

  // 7. Passive ongoing aux effects (do NOT require being played this round!)
  // 青木灵种 (card_24): active planted wood seeds
  if (state.flags.woodSeeds.length > 0) {
    const seedPBoost = hasEvo(state, 'card_24', 5, 'A') ? 3.0 : 1.0
    const growthBonus =
      1 +
      (state.manualId === 'card_03' && hasEvo(state, 'card_03', 3, 'A') ? 0.25 : 0) +
      (state.activeZaoHua.includes('生机无尽') ? 0.50 : 0)
    const sumSeedP = state.flags.woodSeeds.reduce((s, sd) => s + sd.power, 0) * seedPBoost * growthBonus
    ctx.totalP += sumSeedP
    if (hasEvo(state, 'card_24', 1, 'C')) ctx.totalM += state.flags.woodSeeds.length * 0.10
    if (hasEvo(state, 'card_24', 3, 'C')) ctx.totalR += state.flags.woodSeeds.length * 0.15
    if (hasEvo(state, 'card_24', 4, 'C') && state.flags.woodSeeds.length >= 3) ctx.totalM += 0.8
    if (hasEvo(state, 'card_24', 5, 'C')) ctx.fCardBonus += state.flags.woodSeeds.length * 0.10
    ctx.masteryTriggered.add('card_24')
    ctx.steps.push({ phase: 'raw_values', label: '青木灵种', detail: `${state.flags.woodSeeds.length}颗灵种提供 P+${Math.round(sumSeedP)}`, deltaP: sumSeedP, sourceCardId: 'card_24' })
  }

  // 青藤缠丝 (card_26): existing entangle stacks on enemy
  if (state.enemy.entangleStacks > 0) {
    const stacks = state.enemy.entangleStacks
    const perPierce = 0.02 + (hasEvo(state, 'card_26', 3, 'A') ? 0.02 : 0) + (hasEvo(state, 'card_26', 5, 'A') ? 0.02 : 0)
    ctx.pierce += stacks * perPierce
    if (hasEvo(state, 'card_26', 1, 'C')) ctx.totalP += stacks * 15
    if (hasEvo(state, 'card_26', 2, 'C')) ctx.totalM += stacks * 0.05
    if (hasEvo(state, 'card_26', 4, 'C')) ctx.totalR += stacks * 0.10
    if (hasEvo(state, 'card_26', 5, 'C')) ctx.fCardBonus += stacks * 0.05
    ctx.masteryTriggered.add('card_26')
  }

  // 藏锋诀 (card_21): release stored锋芒 when NOT playing 藏锋诀 (or on last strike with 仙B!)
  const playedCangfeng = ctx.played.some(h => h.cardId === 'card_21' && !h.isMirror)
  const releaseOnLast = playedCangfeng && ctx.isLastStrike && hasEvo(state, 'card_21', 5, 'B')
  if (state.flags.cangfengStoredP > 0 && (!playedCangfeng || releaseOnLast)) {
    let releaseP = state.flags.cangfengStoredP
    if (releaseOnLast) {
      // 仙品B允许最后一次出招使用藏锋诀时，先储存再释放，释放部分威力翻倍
      const eff21 = getEffectiveCardState(state, 'card_21')
      const baseStore = 50 + 3 * (eff21.level - 1)
      let storePct = 1 + (hasEvo(state, 'card_21', 1, 'A') ? 0.5 : 0) + (hasEvo(state, 'card_21', 3, 'A') ? 1.0 : 0) + (hasEvo(state, 'card_21', 5, 'A') ? 2.0 : 0)
      releaseP += Math.round(baseStore * storePct)
    }
    if (ctx.isLastStrike && hasEvo(state, 'card_21', 5, 'B')) releaseP *= 2
    ctx.totalP += releaseP
    if (hasEvo(state, 'card_21', 1, 'B')) ctx.totalM += 0.5
    if (hasEvo(state, 'card_21', 3, 'B') && state.flags.cangfengCharges >= 2) ctx.totalR += 0.8
    if (hasEvo(state, 'card_21', 4, 'B')) ctx.pierce += 0.20
    if (hasEvo(state, 'card_21', 4, 'C')) state.flags.nextStrikeBonusM += 0.5

    // 余锋保留比例 (max 50%)
    let keepPct = 0
    if (hasEvo(state, 'card_21', 1, 'C')) keepPct += 0.15
    if (hasEvo(state, 'card_21', 3, 'C')) keepPct += 0.15
    if (hasEvo(state, 'card_21', 5, 'C')) keepPct += 0.20
    keepPct = Math.min(0.50, keepPct)
    if (keepPct > 0) {
      state.flags.cangfengStoredP = Math.round(state.flags.cangfengStoredP * keepPct)
      state.flags.cangfengCharges = state.flags.cangfengStoredP > 0 ? 1 : 0
    } else {
      state.flags.cangfengStoredP = 0
      state.flags.cangfengCharges = 0
    }
    ctx.masteryTriggered.add('card_21')
    ctx.steps.push({ phase: 'raw_values', label: '藏锋出鞘', detail: `释放锋芒 P+${Math.round(releaseP)}`, deltaP: releaseP, sourceCardId: 'card_21' })
  }

  // 8. Active tempBuffs (with 长生真意 灵品/B路线 amplification and 镇灵宝塔 enemy -20% suppression)
  const h28 = ctx.played.find(h => h.cardId === 'card_28' && !h.isMirror)
  let tempBuffScale = 1.0
  if (h28) {
    if (hasAwakening(state, 'card_28', h28)) tempBuffScale += 0.10
    if (hasEvo(state, 'card_28', 1, 'B', h28)) tempBuffScale += 0.20
    if (hasEvo(state, 'card_28', 3, 'B', h28)) tempBuffScale += 0.30
    if (hasEvo(state, 'card_28', 5, 'B', h28)) tempBuffScale += 1.00
  }
  const hasTowerSuppress = state.enemy.traits.includes('镇灵宝塔') && !state.enemy.sealedTraits['镇灵宝塔']
  const resistFrac = ctx.immuneNumericalDebuff ? 1 : Math.min(1, ctx.numericalResist)
  const towerMul = hasTowerSuppress ? 1 - 0.20 * (1 - resistFrac) : 1

  const validBuffs = state.tempBuffs.filter(b => !b.isVoluntaryCost && b.remainingRounds > 0)
  for (const buff of validBuffs) {
    const val = buff.value * tempBuffScale * towerMul
    if (buff.kind === 'p_flat') ctx.totalP += val
    else if (buff.kind === 'm_add') ctx.totalM += val
    else if (buff.kind === 'r_add') ctx.totalR += val
    else if (buff.kind === 'damage_pct') ctx.fCardBonus += val
  }
  if (h28 && validBuffs.length > 0) {
    if (hasEvo(state, 'card_28', 2, 'B', h28)) ctx.totalM += validBuffs.length * 0.15
    if (hasEvo(state, 'card_28', 4, 'B', h28)) ctx.totalM += validBuffs.length * 0.30
    ctx.masteryTriggered.add('card_28')
  }
}

/**
 * Phase 4 & 5: Snapshot Copies & Conversions (水镜映月 card_30, 岁月回响 card_48, 太阴真意 card_46)
 * & Crit Evaluation setup (九霄劫雷 card_44).
 * Strictly reads ONLY real aux raw snapshots — ZERO recursion!
 */
export function applyAuxSnapshotAndCritSetup(ctx: StrikeContext): void {
  const { state } = ctx

  // 1. 水镜映月 (card_30): copies ONLY real aux cards' raw snapshot (excludes itself & mirrors!)
  const h30 = ctx.played.find(h => h.cardId === 'card_30' && !h.isMirror)
  if (h30) {
    const eff = getEffectiveCardState(state, 'card_30', h30)
    const others = ctx.auxContribs.filter(c => c.uid !== h30.uid && c.isRealAux)
    if (others.length > 0) {
      const pSorted = others.map(c => c.rawP).sort((a, b) => b - a)
      const mSorted = others.map(c => c.rawM).sort((a, b) => b - a)
      const rSorted = others.map(c => c.rawR).sort((a, b) => b - a)

      let pRatio = 0.30 + 0.005 * (eff.level - 1)
      if (hasEvo(state, 'card_30', 1, 'A', h30)) pRatio += 0.20
      if (hasEvo(state, 'card_30', 3, 'A', h30)) pRatio += 0.30
      if (hasEvo(state, 'card_30', 5, 'A', h30)) pRatio += 1.00

      let mRatio = hasAwakening(state, 'card_30', h30) ? 0.10 : 0
      if (hasEvo(state, 'card_30', 1, 'B', h30)) mRatio += 0.15
      if (hasEvo(state, 'card_30', 3, 'B', h30)) mRatio += 0.25
      if (hasEvo(state, 'card_30', 5, 'B', h30)) mRatio += 0.50

      let rRatio = hasXuanAutoMech(state, 'card_30', h30) ? 0.10 : 0
      if (hasEvo(state, 'card_30', 2, 'B', h30)) rRatio = Math.max(rRatio, 0.20)
      if (hasEvo(state, 'card_30', 4, 'B', h30)) rRatio += 0.30
      if (hasEvo(state, 'card_30', 5, 'B', h30)) rRatio += 0.30

      let copyP = (pSorted[0] ?? 0) * pRatio
      let copyM = (mSorted[0] ?? 0) * mRatio
      let copyR = (rSorted[0] ?? 0) * rRatio

      if (hasEvo(state, 'card_30', 1, 'C', h30)) copyP += (pSorted[1] ?? 0) * 0.20
      if (hasEvo(state, 'card_30', 2, 'C', h30)) copyM += (mSorted[1] ?? 0) * 0.20
      if (hasEvo(state, 'card_30', 3, 'C', h30)) copyR += (rSorted[1] ?? 0) * 0.20
      if (hasEvo(state, 'card_30', 4, 'A', h30)) copyP += ctx.equipRawP * 0.50
      if (hasEvo(state, 'card_30', 4, 'C', h30)) copyP += pSorted.reduce((s, v) => s + v, 0) * 0.20
      if (hasEvo(state, 'card_30', 5, 'C', h30)) {
        copyM += mSorted.reduce((s, v) => s + v, 0) * 0.50
        copyR += rSorted.reduce((s, v) => s + v, 0) * 0.50
      }
      if (hasEvo(state, 'card_30', 2, 'A', h30)) copyP *= 1.30

      ctx.totalP += copyP
      ctx.totalM += copyM
      ctx.totalR += copyR
      if (copyP > 0 || copyM > 0 || copyR > 0) ctx.masteryTriggered.add('card_30')
      ctx.steps.push({
        phase: 'snapshot_convert',
        label: '水镜映月',
        detail: `映照原始值 P+${Math.round(copyP)} M+${copyM.toFixed(2)} R+${copyR.toFixed(2)}`,
        deltaP: copyP,
        deltaM: copyM,
        deltaR: copyR,
        sourceCardId: 'card_30',
      })
    }
  }

  // 2. 岁月回响 (card_48): inherits previous strike's real aux raw P/M/R snapshot (no recursion!)
  const h48 = ctx.played.find(h => h.cardId === 'card_48' && !h.isMirror)
  if (h48) {
    const eff = getEffectiveCardState(state, 'card_48', h48)
    let histP = state.flags.lastStrikeRealAuxRawP
    let histM = state.flags.lastStrikeRealAuxRawM
    let histR = state.flags.lastStrikeRealAuxRawR
    // 灵品觉醒 初见岁月: 本场尚未出招时，改为获得本次其他真实辅助牌原始P总和的20%
    if (state.attacksDone === 0 && hasAwakening(state, 'card_48', h48)) {
      const curOthers = ctx.auxContribs.filter(c => c.uid !== h48.uid && c.isRealAux)
      histP = curOthers.reduce((s, c) => s + c.rawP, 0)
      histM = curOthers.reduce((s, c) => s + c.rawM, 0)
      histR = curOthers.reduce((s, c) => s + c.rawR, 0)
    }
    let pRatio = 0.20 + 0.004 * (eff.level - 1)
    if (hasEvo(state, 'card_48', 1, 'A', h48)) pRatio += 0.20
    if (hasEvo(state, 'card_48', 2, 'A', h48)) pRatio += 0.30
    if (hasEvo(state, 'card_48', 3, 'A', h48)) pRatio += 0.50
    if (hasEvo(state, 'card_48', 5, 'A', h48)) pRatio += 1.00

    let mRatio = 0
    if (hasEvo(state, 'card_48', 1, 'B', h48)) mRatio += 0.20
    if (hasEvo(state, 'card_48', 3, 'B', h48)) mRatio += 0.30
    if (hasEvo(state, 'card_48', 5, 'B', h48)) mRatio += 0.50

    let rRatio = 0
    if (hasEvo(state, 'card_48', 2, 'B', h48)) rRatio += 0.20
    if (hasEvo(state, 'card_48', 4, 'B', h48)) rRatio += 0.50
    if (hasEvo(state, 'card_48', 5, 'B', h48)) rRatio += 0.50

    let gainP = histP * pRatio
    if (hasEvo(state, 'card_48', 4, 'A', h48)) gainP += state.flags.maxHistoryRealAuxRawP * 0.30
    const gainM = histM * mRatio
    const gainR = histR * rRatio

    ctx.totalP += gainP
    ctx.totalM += gainM
    ctx.totalR += gainR
    if (gainP > 0 || gainM > 0 || gainR > 0) ctx.masteryTriggered.add('card_48')
    ctx.steps.push({
      phase: 'snapshot_convert',
      label: '岁月回响',
      detail: `继承历史 P+${Math.round(gainP)} M+${gainM.toFixed(2)} R+${gainR.toFixed(2)}`,
      deltaP: gainP,
      deltaM: gainM,
      deltaR: gainR,
      sourceCardId: 'card_48',
    })
  }

  // 3. 九霄劫雷 (card_44) crit parameters setup (actual RNG roll happens in combat.ts Phase 4!)
  const h44 = ctx.played.find(h => h.cardId === 'card_44' && !h.isMirror)
  if (h44) {
    const eff = getEffectiveCardState(state, 'card_44', h44)
    ctx.critEnabled = true
    let chance = 0.20 + Math.floor((eff.level - 1) / 5) * 0.01
    if (hasAwakening(state, 'card_44', h44)) {
      chance += state.flags.thunderIntent * (0.10 + (hasEvo(state, 'card_44', 2, 'A', h44) ? 0.05 : 0))
    }
    if (hasEvo(state, 'card_44', 1, 'A', h44)) chance += 0.10
    if (hasEvo(state, 'card_44', 2, 'C', h44) && ctx.enemyHasShieldBefore) chance += 0.15
    if (hasEvo(state, 'card_44', 3, 'A', h44)) chance += 0.15
    if (hasEvo(state, 'card_44', 5, 'A', h44)) chance += 0.25
    ctx.critChance = Math.min(GLOBAL_CAPS.MAX_NORMAL_CRIT_CHANCE, chance)

    if (hasEvo(state, 'card_44', 4, 'A', h44) && state.flags.thunderMissStreak >= 2) {
      ctx.guaranteedCrit = true
    }

    let cMul = 1.8
    if (hasEvo(state, 'card_44', 1, 'B', h44)) cMul += 0.4
    if (hasEvo(state, 'card_44', 3, 'B', h44)) cMul += 0.8
    if (hasEvo(state, 'card_44', 5, 'B', h44)) cMul += 1.5
    ctx.critMultiplier = cMul
  }

  // 4. 太阴真意 (card_46): voluntary P loss -> total M boost (reads snapshot; cannot be negated by floor or resist)
  const h46 = ctx.played.find(h => h.cardId === 'card_46' && !h.isMirror)
  if (h46) {
    const eff = getEffectiveCardState(state, 'card_46', h46)
    let pLoss = hasAwakening(state, 'card_46', h46) ? 0.15 : 0.20
    if (hasEvo(state, 'card_46', 1, 'A', h46)) pLoss -= 0.05
    if (hasEvo(state, 'card_46', 3, 'A', h46)) pLoss -= 0.05
    if (hasEvo(state, 'card_46', 2, 'C', h46)) pLoss += 0.05
    if (hasEvo(state, 'card_46', 3, 'C', h46)) pLoss += 0.10
    if (hasEvo(state, 'card_46', 4, 'C', h46)) pLoss += 0.10
    if (hasEvo(state, 'card_46', 5, 'C', h46)) pLoss += 0.15
    if (hasEvo(state, 'card_46', 5, 'A', h46)) pLoss = Math.min(0.10, pLoss)
    if (!state.flags.taiyinFirstUsed && hasEvo(state, 'card_46', 4, 'A', h46)) pLoss = 0
    ctx.taiyinPLossRatio = Math.max(0, Math.min(GLOBAL_CAPS.MAX_TAIYIN_P_LOSS, pLoss))

    let mBoostPct = 0.30 + 0.005 * (eff.level - 1)
    if (hasEvo(state, 'card_46', 1, 'C', h46)) mBoostPct += 0.20
    if (hasEvo(state, 'card_46', 2, 'A', h46)) mBoostPct += 0.15
    if (hasEvo(state, 'card_46', 2, 'C', h46)) mBoostPct += 0.30
    if (hasEvo(state, 'card_46', 3, 'C', h46)) mBoostPct += 0.50
    if (hasEvo(state, 'card_46', 4, 'C', h46)) mBoostPct += 0.80
    if (hasEvo(state, 'card_46', 5, 'A', h46)) mBoostPct += 0.50
    if (hasEvo(state, 'card_46', 5, 'C', h46)) mBoostPct += 1.50
    ctx.totalMPctBonus += mBoostPct

    // Compute snapshot P lost for B路线 conversions
    const actualLost = ctx.totalP * ctx.taiyinPLossRatio
    ctx.taiyinActualPLost = actualLost
    if (actualLost > 0) {
      const units = Math.floor(actualLost / 100)
      if (hasEvo(state, 'card_46', 1, 'B', h46)) ctx.totalM += units * 0.15
      if (hasEvo(state, 'card_46', 2, 'B', h46)) ctx.totalR += units * 0.10
      if (hasEvo(state, 'card_46', 3, 'B', h46)) ctx.totalM += units * 0.25
      if (hasEvo(state, 'card_46', 4, 'B', h46) && actualLost >= 300) ctx.fCardBonus += 0.50
      if (hasEvo(state, 'card_46', 5, 'B', h46)) ctx.fCardBonus += Math.min(1.50, units * 0.10)
    }
    ctx.masteryTriggered.add('card_46')
    state.flags.taiyinFirstUsed = true
  }
}

/**
 * Phase 6, 7 & 8: Aux floors (戊土灵石), F-card zone bonuses, pierce/shield/reduction caps.
 */
export function applyAuxFloorsFAndDefense(ctx: StrikeContext): void {
  const { state } = ctx

  // ---- Floors (戊土灵石 card_39 B/C路线) ----
  const h39 = ctx.played.find(h => h.cardId === 'card_39' && !h.isMirror)
  if (h39) {
    if (hasEvo(state, 'card_39', 1, 'B', h39)) ctx.mFloor = Math.max(ctx.mFloor, 1.5)
    if (hasEvo(state, 'card_39', 2, 'B', h39)) ctx.mFloor = Math.max(ctx.mFloor, 2.0)
    if (hasEvo(state, 'card_39', 3, 'B', h39)) ctx.mFloor = Math.max(ctx.mFloor, 2.5)
    if (hasEvo(state, 'card_39', 5, 'B', h39)) ctx.mFloor = Math.max(ctx.mFloor, 4.0)
    if (hasEvo(state, 'card_39', 1, 'C', h39)) ctx.rFloor = Math.max(ctx.rFloor, 1.3)
    if (hasEvo(state, 'card_39', 2, 'C', h39)) ctx.rFloor = Math.max(ctx.rFloor, 1.5)
    if (hasEvo(state, 'card_39', 3, 'C', h39)) ctx.rFloor = Math.max(ctx.rFloor, 1.8)
    if (hasEvo(state, 'card_39', 5, 'C', h39)) ctx.rFloor = Math.max(ctx.rFloor, 3.0)
    ctx.masteryTriggered.add('card_39')
  }

  // ---- Post-Crit bonuses (九霄劫雷 card_44) ----
  const h44 = ctx.played.find(h => h.cardId === 'card_44' && !h.isMirror)
  if (h44 && ctx.isCrit) {
    if (hasEvo(state, 'card_44', 2, 'B', h44)) ctx.totalP += 200
    if (hasEvo(state, 'card_44', 4, 'B', h44)) ctx.totalR += 1.0
    if (hasEvo(state, 'card_44', 1, 'C', h44)) ctx.pierce += 0.10
    if (hasEvo(state, 'card_44', 3, 'C', h44)) ctx.pierce += 0.20
    if (hasEvo(state, 'card_44', 4, 'C', h44)) ctx.ignoreRemainingReductionHalf = true
    if (hasEvo(state, 'card_44', 5, 'C', h44) && ctx.enemyRealmHigherBig) ctx.fCardBonus += 1.0
    ctx.masteryTriggered.add('card_44')
  }

  // ---- Post-Resonance bonuses (百草聚灵 / 上善若水 / 分光剑影 / 星火燎原) ----
  const res = ctx.resonanceResult
  const h27 = ctx.played.find(h => h.cardId === 'card_27' && !h.isMirror)
  if (h27) {
    if (res) {
      const genCount = res.groups.filter(g => g.kind === 'gen').length
      if (hasEvo(state, 'card_27', 1, 'B', h27) && genCount > 0) ctx.totalR += genCount * 0.2
      if (hasEvo(state, 'card_27', 3, 'B', h27) && res.hasGenChain3Plus) ctx.totalM += 0.8
      if (hasEvo(state, 'card_27', 5, 'B', h27) && res.hasFiveElementUnity) ctx.fCardBonus += 1.5
    }
    if (hasEvo(state, 'card_27', 4, 'A', h27) && ctx.distinctFiveElements.length >= 4) ctx.fCardBonus += 0.50
    if (hasEvo(state, 'card_27', 5, 'A', h27)) ctx.fCardBonus += ctx.distinctFiveElements.length * 0.25
    if (ctx.distinctFiveElements.length >= 3) ctx.masteryTriggered.add('card_27')
  }

  const h33 = ctx.played.find(h => h.cardId === 'card_33' && !h.isMirror)
  if (h33 && res) {
    const inGen = res.groups.some(g => g.kind === 'gen' && g.cardUids.includes(h33.uid))
    const inSame = res.groups.some(g => g.kind === 'same' && g.cardUids.includes(h33.uid))
    if (inGen && hasAwakening(state, 'card_33', h33)) ctx.totalR += 0.2
    if (inSame && hasEvo(state, 'card_33', 2, 'B', h33)) ctx.totalR += 0.5
    if (inGen && hasEvo(state, 'card_33', 4, 'B', h33)) ctx.totalR += 1.0
    if (inGen || inSame) ctx.masteryTriggered.add('card_33')
    const c33 = ctx.auxContribs.find(c => c.uid === h33.uid)
    if (c33 && c33.counterMod > 0 && hasEvo(state, 'card_33', 4, 'A', h33)) ctx.fCardBonus += 0.50
  }

  // ---- F-Card Zone bonuses for all played aux cards ----
  const h19 = ctx.played.find(h => h.cardId === 'card_19' && !h.isMirror)
  if (h19) {
    if (hasEvo(state, 'card_19', 2, 'A', h19)) ctx.pierce += 0.10
    if (hasEvo(state, 'card_19', 4, 'A', h19)) ctx.pierce += 0.15
    if (ctx.isSingleCard) {
      if (hasEvo(state, 'card_19', 2, 'C', h19)) ctx.totalM += 0.6
      if (hasEvo(state, 'card_19', 3, 'C', h19)) ctx.totalR += 0.5
      if (hasEvo(state, 'card_19', 4, 'C', h19)) ctx.fCardBonus += 0.50
      if (hasEvo(state, 'card_19', 5, 'C', h19)) ctx.fCardBonus += 0.80
    }
    ctx.masteryTriggered.add('card_19')
  }

  const h20 = ctx.played.find(h => h.cardId === 'card_20' && !h.isMirror)
  if (h20) {
    const eff20 = getEffectiveCardState(state, 'card_20', h20)
    // DD-03: 5% + 0.5%/Lv
    ctx.pierce += 0.05 + 0.005 * (eff20.level - 1)
    if (hasXuanAutoMech(state, 'card_20', h20)) ctx.pierce += state.enemy.flawStacks * 0.02
    if (hasEvo(state, 'card_20', 1, 'A', h20)) ctx.shieldDamageBonusPct += 0.50
    if (hasEvo(state, 'card_20', 3, 'A', h20)) ctx.shieldDamageBonusPct += 1.00
    if (hasEvo(state, 'card_20', 2, 'A', h20)) ctx.shieldShredPct += 0.20
    if (hasEvo(state, 'card_20', 5, 'A', h20)) ctx.shieldShredPct += 0.50
    if (hasEvo(state, 'card_20', 4, 'A', h20)) ctx.shieldBreakOverflowPct += 0.50
    if (hasEvo(state, 'card_20', 5, 'C', h20) && state.enemy.flawStacks >= 5) ctx.ignoreRemainingReductionHalf = true
    if (ctx.enemyHasShieldBefore || ctx.enemyRawReductionBefore > 0) ctx.masteryTriggered.add('card_20')
  }

  const h22 = ctx.played.find(h => h.cardId === 'card_22' && !h.isMirror)
  if (h22) {
    const metalCount = ctx.auxContribs.filter(c => c.effectiveElement === '金').length
    if (ctx.actualPlayCount >= 3 && hasEvo(state, 'card_22', 1, 'C', h22)) ctx.totalR += 0.3
    if (ctx.actualPlayCount >= 4 && hasEvo(state, 'card_22', 2, 'C', h22)) ctx.pierce += 0.10
    if (ctx.actualPlayCount >= 4 && hasEvo(state, 'card_22', 3, 'C', h22)) ctx.totalR += 0.8
    if (metalCount >= 3 && hasEvo(state, 'card_22', 4, 'A', h22)) ctx.fCardBonus += 0.50
    if (ctx.actualPlayCount >= 5 && hasEvo(state, 'card_22', 4, 'C', h22)) ctx.fCardBonus += 0.50
    if (ctx.actualPlayCount >= 5 && hasEvo(state, 'card_22', 5, 'C', h22)) ctx.fCardBonus += 1.00
    if (ctx.actualPlayCount >= 3) ctx.masteryTriggered.add('card_22')
  }

  const h23 = ctx.played.find(h => h.cardId === 'card_23' && !h.isMirror)
  if (h23) ctx.masteryTriggered.add('card_23')

  const h25 = ctx.played.find(h => h.cardId === 'card_25' && !h.isMirror)
  if (h25) {
    if (state.attacksLeft <= 2 && hasEvo(state, 'card_25', 3, 'C', h25)) ctx.pierce += 0.15
    if (state.attacksDone >= 3 && hasEvo(state, 'card_25', 4, 'B', h25)) ctx.fCardBonus += 0.50
    if (ctx.isLastStrike && hasEvo(state, 'card_25', 4, 'C', h25)) ctx.fCardBonus += 0.80
    if (ctx.isLastStrike && hasEvo(state, 'card_25', 5, 'C', h25)) ctx.fCardBonus += 1.00
    if (state.attacksDone >= 2 || ctx.isLastStrike) ctx.masteryTriggered.add('card_25')
  }

  const h29 = ctx.played.find(h => h.cardId === 'card_29' && !h.isMirror)
  if (h29 && ctx.isDaoArt && hasEvo(state, 'card_29', 5, 'C', h29)) ctx.fCardBonus += 1.00

  const h31 = ctx.played.find(h => h.cardId === 'card_31' && !h.isMirror)
  if (h31) {
    const isOdd = (state.attacksDone + 1) % 2 === 1
    if (isOdd && hasEvo(state, 'card_31', 2, 'A', h31)) ctx.pierce += 0.10
    if (isOdd && hasEvo(state, 'card_31', 4, 'A', h31)) ctx.fCardBonus += 0.50
    if (!isOdd && hasEvo(state, 'card_31', 4, 'B', h31)) ctx.fCardBonus += 0.50
    ctx.masteryTriggered.add('card_31')
  }

  const h34 = ctx.played.find(h => h.cardId === 'card_34' && !h.isMirror)
  if (h34) {
    if (ctx.isFirstStrike && hasEvo(state, 'card_34', 4, 'A', h34)) ctx.fCardBonus += 0.80
    if (!state.flags.fireFirstUsed && hasEvo(state, 'card_34', 5, 'A', h34)) ctx.fCardBonus += 1.00
    ctx.masteryTriggered.add('card_34')
  }

  const h35 = ctx.played.find(h => h.cardId === 'card_35' && !h.isMirror)
  if (h35) {
    const fireCount = ctx.auxContribs.filter(c => c.effectiveElement === '火').length
    const nonFireDistinct = new Set(ctx.auxContribs.filter(c => isFiveElement(c.effectiveElement) && c.effectiveElement !== '火').map(c => c.effectiveElement)).size
    if (fireCount >= 3 && hasEvo(state, 'card_35', 4, 'A', h35)) ctx.fCardBonus += 0.80
    if (nonFireDistinct > 0 && hasEvo(state, 'card_35', 5, 'B', h35)) ctx.fCardBonus += nonFireDistinct * 0.25
    if (ctx.played.length >= 2) ctx.masteryTriggered.add('card_35')
  }

  const h36 = ctx.played.find(h => h.cardId === 'card_36' && !h.isMirror)
  if (h36) {
    if (ctx.sanmeiExtraBurned > 0 && hasEvo(state, 'card_36', 5, 'B', h36)) {
      ctx.fCardBonus += Math.min(1.50, ctx.sanmeiExtraBurned * 0.02)
    }
    if (ctx.isDaoArt && hasEvo(state, 'card_36', 5, 'C', h36)) ctx.fCardBonus += 1.00
    if (ctx.sanmeiPaidBase || ctx.sanmeiExtraBurned > 0 || ctx.isDaoArt) ctx.masteryTriggered.add('card_36')
  }

  const h37 = ctx.played.find(h => h.cardId === 'card_37' && !h.isMirror)
  if (h37) {
    if (hasEvo(state, 'card_37', 3, 'B', h37)) ctx.pierce += 0.15
    if (ctx.enemyHpRatioBefore < 0.30 && hasEvo(state, 'card_37', 4, 'A', h37)) ctx.fCardBonus += 0.80
    if (ctx.enemyHpRatioBefore < 0.20 && hasEvo(state, 'card_37', 5, 'A', h37)) ctx.fCardBonus += 1.50
    if (hasEvo(state, 'card_37', 5, 'B', h37)) ctx.fCardBonus += Math.floor((ctx.enemyRawReductionBefore * 100) / 10) * 0.15
    if (ctx.enemyRealmHigherBig && hasEvo(state, 'card_37', 4, 'C', h37)) ctx.fCardBonus += 0.50
    if (ctx.enemyRealmHigherBig && hasEvo(state, 'card_37', 5, 'C', h37)) ctx.fCardBonus += 1.00
    if (ctx.enemyHpRatioBefore < 0.50 || ctx.enemyRawReductionBefore > 0 || ctx.enemyRealmHigherSmall > 0) {
      ctx.masteryTriggered.add('card_37')
    }
  }

  const h38 = ctx.played.find(h => h.cardId === 'card_38' && !h.isMirror)
  if (h38) {
    const eff38 = getEffectiveCardState(state, 'card_38', h38)
    let bonus = 0.35 + 0.005 * (eff38.level - 1)
    if (hasEvo(state, 'card_38', 2, 'A', h38)) bonus += 0.15
    if (hasEvo(state, 'card_38', 5, 'A', h38)) bonus += 0.50
    if (hasEvo(state, 'card_38', 1, 'C', h38)) bonus += 0.25
    if (hasEvo(state, 'card_38', 2, 'C', h38)) bonus += 0.30
    if (hasEvo(state, 'card_38', 3, 'C', h38)) bonus += 0.50
    if (hasEvo(state, 'card_38', 4, 'C', h38)) bonus += 0.80
    if (hasEvo(state, 'card_38', 5, 'C', h38)) bonus += 1.50
    ctx.fCardBonus += bonus
    ctx.masteryTriggered.add('card_38')
  }
  // 焚天印 仙B: 上一轮反噬生效后，本轮最终伤害×1.5
  if (state.flags.fentianTriggeredLastRound && state.cards['card_38'] && hasEvo(state, 'card_38', 5, 'B')) {
    ctx.fCardBonus += 0.50
    state.flags.fentianTriggeredLastRound = false
  }

  const h40 = ctx.played.find(h => h.cardId === 'card_40' && !h.isMirror)
  if (h40) {
    if (hasEvo(state, 'card_40', 1, 'B', h40)) ctx.enemyReductionCap = Math.min(ctx.enemyReductionCap, 0.70)
    if (hasEvo(state, 'card_40', 2, 'B', h40)) ctx.enemyReductionCap = Math.min(ctx.enemyReductionCap, 0.60)
    if (hasEvo(state, 'card_40', 3, 'B', h40)) ctx.enemyReductionCap = Math.min(ctx.enemyReductionCap, 0.50)
    if (hasEvo(state, 'card_40', 4, 'B', h40)) ctx.enemyReductionCap = Math.min(ctx.enemyReductionCap, 0.40)
    if (hasEvo(state, 'card_40', 5, 'B', h40)) ctx.enemyReductionCap = Math.min(ctx.enemyReductionCap, 0.25)
    if (ctx.enemyRawReductionBefore >= 0.50 && hasEvo(state, 'card_40', 5, 'C', h40)) ctx.fCardBonus += 1.00
    ctx.masteryTriggered.add('card_40')
  }

  const h41 = ctx.played.find(h => h.cardId === 'card_41' && !h.isMirror)
  if (h41 && state.flags.earthVeinP > 0) {
    if (state.flags.earthVeinP >= 300 && hasEvo(state, 'card_41', 3, 'C', h41)) ctx.pierce += 0.15
    if (state.flags.earthVeinP >= 500 && hasEvo(state, 'card_41', 4, 'C', h41)) ctx.fCardBonus += 0.50
    if (hasEvo(state, 'card_41', 5, 'C', h41)) ctx.fCardBonus += Math.min(2.0, Math.floor(state.flags.earthVeinP / 100) * 0.10)
    const eff41 = getEffectiveCardState(state, 'card_41', h41)
    if (state.flags.earthVeinP >= 15 + (eff41.level - 1)) ctx.masteryTriggered.add('card_41')
  }

  const h42 = ctx.played.find(h => h.cardId === 'card_42' && !h.isMirror)
  if (h42) {
    if (ctx.resistedCount > 0) {
      if (hasEvo(state, 'card_42', 1, 'B', h42)) ctx.totalP += ctx.resistedCount * 50
      if (hasEvo(state, 'card_42', 2, 'B', h42)) ctx.totalM += ctx.resistedCount * 0.2
      if (hasEvo(state, 'card_42', 4, 'B', h42)) ctx.totalR += ctx.resistedCount * 0.3
      ctx.masteryTriggered.add('card_42')
    }
    if ((ctx.resistedCount > 0 || ctx.cleansedCount > 0) && hasEvo(state, 'card_42', 5, 'B', h42)) {
      ctx.fCardBonus += 1.00
    }
    if (hasEvo(state, 'card_42', 4, 'C', h42) && state.flags.mountainStacks > 0) {
      const mul = hasEvo(state, 'card_42', 5, 'C', h42) && state.flags.mountainStacks >= 5 ? 2 : 1
      ctx.pierce += state.flags.mountainStacks * 0.02 * mul
    }
  }

  const h43 = ctx.played.find(h => h.cardId === 'card_43' && !h.isMirror)
  if (h43) {
    if (hasEvo(state, 'card_43', 5, 'C', h43)) ctx.fCardBonus += getEquippedFixedSlotCount(state) * 0.15
    ctx.masteryTriggered.add('card_43')
  }

  const h45 = ctx.played.find(h => h.cardId === 'card_45' && !h.isMirror)
  if (h45) {
    const excessFree = Math.max(0, ctx.actualPlayCount - ctx.effectiveMaxPlay)
    if (ctx.actualPlayCount >= 5 && hasEvo(state, 'card_45', 4, 'C', h45)) ctx.fCardBonus += 0.50
    if (excessFree > 0 && hasEvo(state, 'card_45', 5, 'C', h45)) ctx.fCardBonus += excessFree * 0.50
    ctx.masteryTriggered.add('card_45')
  }

  const h47 = ctx.played.find(h => h.cardId === 'card_47' && !h.isMirror)
  if (h47 && ctx.isPureState) {
    if (hasEvo(state, 'card_47', 4, 'B', h47)) ctx.fCardBonus += 0.50
    if (hasEvo(state, 'card_47', 5, 'B', h47)) ctx.fCardBonus += 0.80
  }

  // Carryover 玄水灵泉仙B nextStrikeBonusFPct
  if (state.flags.nextStrikeBonusFPct > 0) {
    ctx.fCardBonus += state.flags.nextStrikeBonusFPct
    state.flags.nextStrikeBonusFPct = 0
  }
}

/**
 * Phase 10: Post-strike auxiliary card updates (stacks, seeds, earth vein, qi gains, buff extensions, next-round draw/retain).
 */
export function applyAuxPostStrike(ctx: StrikeContext): void {
  const { state } = ctx

  // ---- Played aux card post-strike updates ----
  // 庚金剑气 (card_19) 剑意积累
  const h19 = ctx.played.find(h => h.cardId === 'card_19' && !h.isMirror)
  if (h19 && hasXuanAutoMech(state, 'card_19', h19)) {
    const cap = 5 + (hasEvo(state, 'card_19', 5, 'B', h19) ? 5 : 0)
    const gain = 1 + (hasEvo(state, 'card_19', 1, 'B', h19) ? 1 : 0) + (hasEvo(state, 'card_19', 2, 'B', h19) ? 1 : 0)
    state.flags.metalSwordIntent = Math.min(cap, state.flags.metalSwordIntent + gain)
  }

  // 破法金针 (card_20) 破绽 & 封御
  const h20 = ctx.played.find(h => h.cardId === 'card_20' && !h.isMirror)
  if (h20) {
    if (hasXuanAutoMech(state, 'card_20', h20) && (ctx.enemyHasShieldBefore || ctx.enemyRawReductionBefore > 0)) {
      const cap = 5 + (hasEvo(state, 'card_20', 3, 'C', h20) ? 3 : 0)
      const gain = 1 + (hasEvo(state, 'card_20', 1, 'C', h20) ? 1 : 0)
      state.enemy.flawStacks = Math.min(cap, state.enemy.flawStacks + gain)
    }
    if (hasEvo(state, 'card_20', 1, 'B', h20)) state.enemy.suppressNextReductionGain = Math.min(0.9, state.enemy.suppressNextReductionGain + 0.30)
    if (hasEvo(state, 'card_20', 2, 'B', h20)) state.enemy.suppressNextShieldGain = Math.min(0.9, state.enemy.suppressNextShieldGain + 0.50)
    if (hasEvo(state, 'card_20', 3, 'B', h20)) state.enemy.suppressNextHeal = Math.min(0.9, state.enemy.suppressNextHeal + 0.50)
    if (hasEvo(state, 'card_20', 4, 'B', h20)) state.enemy.blockNextDefenseGrowth = true
    if (hasEvo(state, 'card_20', 5, 'B', h20) && !state.flags.needleSealUsed) {
      const defTrait = state.enemy.traits.find(
        t => (TRAIT_BY_NAME[t]?.group === 'defense' || TRAIT_BY_NAME[t]?.group === 'growth') && TRAIT_BY_NAME[t]?.sealable && !state.enemy.sealedTraits[t],
      )
      if (defTrait) {
        state.enemy.sealedTraits[defTrait] = 2
        state.flags.needleSealUsed = true
      }
    }
  }

  // 藏锋诀 (card_21) store charges
  const h21 = ctx.played.find(h => h.cardId === 'card_21' && !h.isMirror)
  if (h21 && !(ctx.isLastStrike && hasEvo(state, 'card_21', 5, 'B', h21))) {
    const eff21 = getEffectiveCardState(state, 'card_21', h21)
    const maxCharges =
      (hasAwakening(state, 'card_21', h21) ? 2 : 1) +
      (hasEvo(state, 'card_21', 2, 'A', h21) ? 1 : 0) +
      (hasEvo(state, 'card_21', 4, 'A', h21) ? 2 : 0)
    if (state.flags.cangfengCharges < maxCharges) {
      const baseStore = 50 + 3 * (eff21.level - 1)
      let storePct = 1
      if (hasEvo(state, 'card_21', 1, 'A', h21)) storePct += 0.5
      if (hasEvo(state, 'card_21', 3, 'A', h21)) storePct += 1.0
      if (hasEvo(state, 'card_21', 5, 'A', h21)) storePct += 2.0
      state.flags.cangfengCharges += 1
      state.flags.cangfengStoredP += Math.round(baseStore * storePct)
      if (hasEvo(state, 'card_21', 2, 'C', h21)) ctx.qiGainFlat += 10
    }
  }

  // 剑心通明 (card_23) 通明积累
  const h23 = ctx.played.find(h => h.cardId === 'card_23' && !h.isMirror)
  if (h23 && hasXuanAutoMech(state, 'card_23', h23)) {
    const cap = 5 + (hasEvo(state, 'card_23', 3, 'C', h23) ? 3 : 0)
    const gain = 1 + (hasEvo(state, 'card_23', 1, 'C', h23) ? 1 : 0)
    state.flags.tongmingStacks = Math.min(cap, state.flags.tongmingStacks + gain)
  }

  // 青木灵种 (card_24): grow existing seeds & plant new ones
  if (state.flags.woodSeeds.length > 0) {
    const growPerRound =
      (hasAwakening(state, 'card_24') ? 5 : 0) +
      (hasEvo(state, 'card_24', 2, 'A') ? 10 : 0) +
      (hasEvo(state, 'card_24', 4, 'A') ? 20 : 0)
    if (growPerRound > 0) {
      for (const sd of state.flags.woodSeeds) sd.power += growPerRound
    }
    if (hasEvo(state, 'card_24', 2, 'C')) ctx.qiGainFlat += state.flags.woodSeeds.length * 3
  }
  const h24 = ctx.played.find(h => h.cardId === 'card_24' && !h.isMirror)
  if (h24) {
    const maxSeeds = 3 + (hasEvo(state, 'card_24', 1, 'B', h24) ? 2 : 0) + (hasEvo(state, 'card_24', 4, 'B', h24) ? 3 : 0)
    const plantCount = hasEvo(state, 'card_24', 3, 'B', h24) ? 2 : 1
    const initPower = 10 + (hasEvo(state, 'card_24', 1, 'A', h24) ? 20 : 0) + (hasEvo(state, 'card_24', 3, 'A', h24) ? 50 : 0)
    for (let i = 0; i < plantCount && state.flags.woodSeeds.length < maxSeeds; i++) {
      state.flags.woodSeeds.push({ power: initPower })
    }
  }

  // 青藤缠丝 (card_26): apply entangle stacks
  const h26 = ctx.played.find(h => h.cardId === 'card_26' && !h.isMirror)
  if (h26) {
    const cap = 5 + (hasEvo(state, 'card_26', 2, 'A', h26) ? 3 : 0) + (hasEvo(state, 'card_26', 5, 'A', h26) ? 5 : 0)
    const isFirst = (state.flags.cardsPlayedCount['card_26'] ?? 0) === 0
    const gain =
      1 +
      (isFirst && hasAwakening(state, 'card_26', h26) ? 1 : 0) +
      (hasEvo(state, 'card_26', 1, 'A', h26) ? 1 : 0) +
      (hasEvo(state, 'card_26', 4, 'A', h26) ? 2 : 0)
    state.enemy.entangleStacks = Math.min(cap, state.enemy.entangleStacks + gain)
    ctx.masteryTriggered.add('card_26')
  }

  // 百草聚灵 (card_27): qi gain
  const h27 = ctx.played.find(h => h.cardId === 'card_27' && !h.isMirror)
  if (h27) {
    const d = ctx.distinctFiveElements.length
    let q = (hasEvo(state, 'card_27', 1, 'C', h27) ? d * 3 : 0) + (hasEvo(state, 'card_27', 2, 'C', h27) && d >= 3 ? 10 : 0)
    if (hasEvo(state, 'card_27', 3, 'C', h27)) q *= 2
    if (q > 0) {
      ctx.qiGainFlat += q
      if (hasEvo(state, 'card_27', 5, 'C', h27)) state.flags.nextStrikeBonusP += q * 10
    }
  }

  // 长生真意 (card_28): extend & inherit temp buffs
  const h28 = ctx.played.find(h => h.cardId === 'card_28' && !h.isMirror)
  if (h28) {
    const extendAll = !state.flags.immortalExtendAllUsed && hasEvo(state, 'card_28', 5, 'A', h28)
    const countLimit = extendAll ? 99 : 1 + (hasEvo(state, 'card_28', 1, 'A', h28) ? 1 : 0) + (hasEvo(state, 'card_28', 3, 'A', h28) ? 1 : 0)
    const roundsAdd = 1 + (hasEvo(state, 'card_28', 2, 'A', h28) ? 1 : 0)
    let extended = 0
    for (const buff of state.tempBuffs) {
      if (extended >= countLimit) break
      if (buff.isVoluntaryCost || buff.extendedCount >= GLOBAL_CAPS.MAX_BUFF_EXTEND_ROUNDS) continue
      const allowedAdd = Math.min(roundsAdd, GLOBAL_CAPS.MAX_BUFF_EXTEND_ROUNDS - buff.extendedCount)
      if (allowedAdd > 0) {
        buff.remainingRounds += allowedAdd
        buff.extendedCount += allowedAdd
        if (hasEvo(state, 'card_28', 4, 'A', h28)) buff.value *= 1.3
        extended++
      }
    }
    if (extendAll && extended > 0) state.flags.immortalExtendAllUsed = true

    // Inherit expired buffs from last round (玄品自动基础承续25%每场一次, 地C每次50%, 圣C+50%, 仙C首次全部)
    let inherited = 0
    const canInherit =
      (hasEvo(state, 'card_28', 2, 'C', h28)) ||
      (hasXuanAutoMech(state, 'card_28', h28) && !state.flags.immortalBaseInheritUsed) ||
      (!state.flags.immortalInheritAllUsed && hasEvo(state, 'card_28', 5, 'C', h28))
    if (canInherit && state.flags.lastRoundExpiredBuffs.length > 0) {
      const eligible = state.flags.lastRoundExpiredBuffs.filter(b => !b.isInherited && !b.isVoluntaryCost)
      const inheritAll = !state.flags.immortalInheritAllUsed && hasEvo(state, 'card_28', 5, 'C', h28)
      const ratio = Math.min(
        1.0,
        (hasEvo(state, 'card_28', 2, 'C', h28) ? 0.50 : 0.25) + (hasEvo(state, 'card_28', 4, 'C', h28) ? 0.50 : 0),
      )
      for (const eb of inheritAll ? eligible : eligible.slice(0, 1)) {
        state.tempBuffs.push({
          ...eb,
          id: `${eb.id}_inh_${state.round}`,
          value: eb.value * ratio,
          remainingRounds: 2,
          isInherited: true,
        })
        inherited++
      }
      if (inherited > 0) {
        state.flags.immortalBaseInheritUsed = true
        if (inheritAll) state.flags.immortalInheritAllUsed = true
      }
    }
    if (extended > 0 && hasEvo(state, 'card_28', 1, 'C', h28)) state.flags.nextStrikeBonusP += extended * 50
    if ((extended + inherited) > 0 && hasEvo(state, 'card_28', 3, 'C', h28)) state.flags.nextStrikeBonusR += (extended + inherited) * 0.3
    if (extended + inherited > 0) ctx.masteryTriggered.add('card_28')
  }

  // 玄水灵泉 (card_29): qi gain
  const h29 = ctx.played.find(h => h.cardId === 'card_29' && !h.isMirror)
  if (h29) {
    const eff29 = getEffectiveCardState(state, 'card_29', h29)
    let q = 15 + Math.floor((eff29.level - 1) / 5)
    if (hasEvo(state, 'card_29', 2, 'A', h29)) q += 10
    let scale = 1
    if (state.qi < 50 && hasAwakening(state, 'card_29', h29)) scale += 0.30
    if (hasEvo(state, 'card_29', 1, 'A', h29)) scale += 0.50
    if (hasEvo(state, 'card_29', 3, 'A', h29)) scale += 1.00
    if (hasEvo(state, 'card_29', 5, 'A', h29)) scale += 2.00
    let totalSpringQi = Math.round(q * scale)
    if (!state.flags.springFirstUsed && hasEvo(state, 'card_29', 4, 'A', h29)) {
      totalSpringQi += 30
      state.flags.springFirstUsed = true
    }
    if (ctx.isDaoArt && hasEvo(state, 'card_29', 4, 'C', h29)) totalSpringQi += 20
    ctx.springQiProduced = totalSpringQi
    ctx.qiGainFlat += totalSpringQi
    ctx.masteryTriggered.add('card_29')
  }

  // 沧海潮生 (card_31): 浪势 & 潮汐相续
  const h31 = ctx.played.find(h => h.cardId === 'card_31' && !h.isMirror)
  if (h31) {
    state.flags.tidePrevUsed = true
    if (hasXuanAutoMech(state, 'card_31', h31)) {
      const cap = 6 + (hasEvo(state, 'card_31', 4, 'C', h31) ? 4 : 0)
      const gain = 1 + (hasEvo(state, 'card_31', 1, 'C', h31) ? 1 : 0)
      state.flags.waveStacks = Math.min(cap, state.flags.waveStacks + gain)
    }
  } else {
    state.flags.tidePrevUsed = false
  }

  // 上善若水 (card_33) C路线: next round draw/retain/maxPlay/freeSlot
  const h33 = ctx.played.find(h => h.cardId === 'card_33' && !h.isMirror)
  if (h33) {
    if (hasEvo(state, 'card_33', 1, 'C', h33)) {
      state.flags.nextRoundExtraDraw += 1
      ctx.masteryTriggered.add('card_33')
    }
    if (hasEvo(state, 'card_33', 2, 'C', h33)) {
      state.flags.nextRoundRetainCount += 1
      ctx.masteryTriggered.add('card_33')
    }
    if (hasEvo(state, 'card_33', 3, 'C', h33)) {
      state.flags.nextRoundExtraMaxPlay += 1
      ctx.masteryTriggered.add('card_33')
    }
    if (hasEvo(state, 'card_33', 4, 'C', h33)) {
      state.flags.nextRoundExtraDraw += 2
      ctx.masteryTriggered.add('card_33')
    }
    if (hasEvo(state, 'card_33', 5, 'C', h33)) {
      state.flags.nextRoundFreePlaySlot += 1
      ctx.masteryTriggered.add('card_33')
    }
  }

  // 赤炎火种 (card_34) 火种积累
  const h34 = ctx.played.find(h => h.cardId === 'card_34' && !h.isMirror)
  if (h34) {
    state.flags.fireFirstUsed = true
    if (hasXuanAutoMech(state, 'card_34', h34)) {
      const cap = 6 + (hasEvo(state, 'card_34', 4, 'C', h34) ? 4 : 0)
      const gain = 1 + (hasEvo(state, 'card_34', 1, 'C', h34) ? 1 : 0)
      state.flags.fireSeedStacks = Math.min(cap, state.flags.fireSeedStacks + gain)
    }
  }

  // 星火燎原 (card_35) 炎势积累
  const h35 = ctx.played.find(h => h.cardId === 'card_35' && !h.isMirror)
  if (h35 && hasXuanAutoMech(state, 'card_35', h35)) {
    const cap = 6 + (hasEvo(state, 'card_35', 4, 'C', h35) ? 4 : 0)
    const gain = 1 + (hasEvo(state, 'card_35', 1, 'C', h35) ? 1 : 0)
    state.flags.flameMomentumStacks = Math.min(cap, state.flags.flameMomentumStacks + gain)
  }

  // 三昧真火 (card_36) 圣C: 释放神通后恢复25点灵力
  const h36 = ctx.played.find(h => h.cardId === 'card_36' && !h.isMirror)
  if (h36 && ctx.isDaoArt && hasEvo(state, 'card_36', 4, 'C', h36)) {
    ctx.qiGainFlat += 25
  }

  // 焚天印 (card_38) set next-strike penalty
  const h38 = ctx.played.find(h => h.cardId === 'card_38' && !h.isMirror)
  if (h38) {
    state.flags.fentianFirstUsed = true
    if (ctx.fentianActualBacklashRatio > 0) {
      state.flags.nextStrikeFentianPenalty = Math.min(
        GLOBAL_CAPS.MAX_BACKLASH_PENALTY,
        state.flags.nextStrikeFentianPenalty + ctx.fentianActualBacklashRatio,
      )
    }
  }

  // 镇岳真诀 (card_40): set enemy defense gain suppression
  const h40 = ctx.played.find(h => h.cardId === 'card_40' && !h.isMirror)
  if (h40) {
    let pct = 0.20
    if (hasEvo(state, 'card_40', 1, 'A', h40)) pct += 0.15
    if (hasEvo(state, 'card_40', 3, 'A', h40)) pct += 0.25
    if (hasEvo(state, 'card_40', 5, 'A', h40)) pct += 0.30
    state.enemy.zhenyueSuppressPct = Math.min(GLOBAL_CAPS.MAX_DEBUFF_SUPPRESS, pct)
    state.enemy.zhenyueSuppressRounds = Math.max(state.enemy.zhenyueSuppressRounds, hasEvo(state, 'card_40', 4, 'A', h40) ? 2 : 1)
    if (hasEvo(state, 'card_40', 2, 'A', h40)) state.enemy.zhenyueHealSuppressPct = 0.30
  }

  // 地脉之力 (card_41): release -> retain -> accumulate (if in enabledAuxIds!)
  const h41 = ctx.played.find(h => h.cardId === 'card_41' && !h.isMirror)
  if (state.enabledAuxIds.includes('card_41')) {
    const eff41 = getEffectiveCardState(state, 'card_41', h41)
    const baseGain = 15 + 1 * (eff41.level - 1)
    const maxVein = baseGain * (hasEvo(state, 'card_41', 4, 'A', h41) ? 24 : 12)
    if (h41) {
      let keepPct = 0
      if (hasEvo(state, 'card_41', 1, 'B', h41)) keepPct += 0.20
      if (hasEvo(state, 'card_41', 3, 'B', h41)) keepPct += 0.20
      if (hasEvo(state, 'card_41', 5, 'B', h41)) keepPct += 0.30
      state.flags.earthVeinP = Math.round(state.flags.earthVeinP * Math.min(0.70, keepPct))
      if (!state.flags.earthFirstReleaseUsed && hasEvo(state, 'card_41', 4, 'B', h41)) {
        state.flags.earthVeinP += 100
        state.flags.earthFirstReleaseUsed = true
      }
    }
    let gainScale = 1
    if (hasEvo(state, 'card_41', 1, 'A', h41)) gainScale += 0.5
    if (hasEvo(state, 'card_41', 3, 'A', h41)) gainScale += 1.0
    if (hasEvo(state, 'card_41', 5, 'A', h41)) gainScale += 2.0
    if (h41 && hasEvo(state, 'card_41', 2, 'B', h41)) gainScale += 1.0
    state.flags.earthVeinP = Math.min(maxVein, Math.round(state.flags.earthVeinP + baseGain * gainScale))
  }

  // 不动如山 (card_42): 山势积累
  const h42 = ctx.played.find(h => h.cardId === 'card_42' && !h.isMirror)
  if (h42 && hasXuanAutoMech(state, 'card_42', h42) && ctx.resistedCount > 0) {
    const gain = 1 + (hasEvo(state, 'card_42', 1, 'C', h42) ? 1 : 0)
    state.flags.mountainStacks = Math.min(5, state.flags.mountainStacks + gain)
  }

  // 九霄劫雷 (card_44): 雷意 update
  const h44 = ctx.played.find(h => h.cardId === 'card_44' && !h.isMirror)
  if (h44) {
    if (ctx.isCrit) {
      state.flags.thunderIntent = 0
      state.flags.thunderMissStreak = 0
    } else {
      state.flags.thunderMissStreak += 1
      if (hasAwakening(state, 'card_44', h44)) {
        state.flags.thunderIntent = Math.min(3, state.flags.thunderIntent + 1)
      }
    }
  }

  // 御风无痕 (card_45): next round draw/retain/maxPlay
  const h45 = ctx.played.find(h => h.cardId === 'card_45' && !h.isMirror)
  if (h45) {
    if (hasAwakening(state, 'card_45', h45)) state.flags.nextRoundExtraDraw += 1
    if (hasEvo(state, 'card_45', 1, 'B', h45)) state.flags.nextRoundExtraDraw += 1
    if (hasEvo(state, 'card_45', 2, 'B', h45)) state.flags.nextRoundRetainCount += 1
    if (hasEvo(state, 'card_45', 3, 'B', h45)) state.flags.nextRoundExtraMaxPlay += 1
    if (hasEvo(state, 'card_45', 5, 'B', h45)) {
      state.flags.nextRoundExtraDraw += 2
      state.flags.nextRoundExtraMaxPlay += 1
    }
    if (!state.flags.windFirstUsed && hasEvo(state, 'card_45', 4, 'B', h45)) {
      state.flags.windFirstUsed = true
      state.flags.mirrorNextGuaranteedUsesLeft += 1 // allows player/sim to pick guaranteed draw next round
    }
  }

  // 岁月回响 (card_48): C路线 time rules & history snapshot
  const h48 = ctx.played.find(h => h.cardId === 'card_48' && !h.isMirror)
  if (h48) {
    if (hasEvo(state, 'card_48', 1, 'C', h48)) {
      state.flags.nextRoundExtraDraw += 1
      ctx.masteryTriggered.add('card_48')
    }
    if (hasEvo(state, 'card_48', 2, 'C', h48)) {
      state.flags.nextRoundRetainCount += 1
      ctx.masteryTriggered.add('card_48')
    }
    if (!state.flags.echoFirstUsed && hasEvo(state, 'card_48', 3, 'C', h48) && state.flags.lastRoundExpiredBuffs.length > 0) {
      const target = state.flags.lastRoundExpiredBuffs.find(b => !b.isInherited && !b.isVoluntaryCost)
      if (target) {
        state.tempBuffs.push({ ...target, id: `${target.id}_echo_${state.round}`, remainingRounds: 2, isInherited: true })
        ctx.masteryTriggered.add('card_48')
      }
    }
    if (!state.flags.echoFirstUsed && hasEvo(state, 'card_48', 4, 'C', h48)) {
      if (state.flags.extraAttacksNormalUsed < GLOBAL_CAPS.MAX_EXTRA_ATTACKS_NORMAL) {
        state.flags.extraAttacksNormalUsed += 1
        ctx.consumeAttack = false
        ctx.masteryTriggered.add('card_48')
      }
    }
    state.flags.echoFirstUsed = true
  }

  // Update history snapshot of REAL aux cards (excluding 岁月回响 & 水镜映月 to prevent copy loops)
  const realAuxThisStrike = ctx.auxContribs.filter(
    c => c.isRealAux && c.cardId !== 'card_48' && c.cardId !== 'card_30',
  )
  const sumRealP = realAuxThisStrike.reduce((s, c) => s + c.rawP, 0)
  const sumRealM = realAuxThisStrike.reduce((s, c) => s + c.rawM, 0)
  const sumRealR = realAuxThisStrike.reduce((s, c) => s + c.rawR, 0)
  state.flags.lastStrikeRealAuxRawP = sumRealP
  state.flags.lastStrikeRealAuxRawM = sumRealM
  state.flags.lastStrikeRealAuxRawR = sumRealR
  if (sumRealP > state.flags.maxHistoryRealAuxRawP) {
    state.flags.maxHistoryRealAuxRawP = sumRealP
  }
}
