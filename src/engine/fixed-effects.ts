import { CARD_BY_ID } from '../data/cards'
import { TRAIT_BY_NAME } from '../data/enemies'
import {
  areTreasuresAllowed,
  getEffectiveCardState,
  getEquipmentBaseScale,
  getEquippedFixedSlotCount,
  getMoveScale,
  getTreasureNumericScale,
  hasAwakening,
  hasEvo,
  isTreasureEquipped,
  isTreasureWanBaoWeakened,
} from './card-helpers'
import type { StrikeContext } from './strike-context'
import { GLOBAL_CAPS } from './types'
import type { BattleState } from './types'

/**
 * Applies battle-start effects for all fixed cards (manuals, equipment, treasures).
 */
export function applyFixedBattleStart(state: BattleState): void {
  // ---- Manuals ----
  // 独剑问天诀 (card_01)
  if (state.manualId === 'card_01') {
    if (hasEvo(state, 'card_01', 3, 'B')) {
      state.maxAttacks += 1
      state.attacksLeft += 1
    }
  }
  // 九转玄功 (card_03)
  if (state.manualId === 'card_03') {
    if (hasEvo(state, 'card_03', 1, 'B')) {
      state.maxAttacks += 1
      state.attacksLeft += 1
    }
    if (hasEvo(state, 'card_03', 4, 'B')) {
      state.maxAttacks += 1
      state.attacksLeft += 1
    }
  }
  // 天魔逆命诀 (card_05)
  if (state.manualId === 'card_05') {
    if (hasEvo(state, 'card_05', 2, 'C')) {
      state.qi = Math.min(100, state.qi + 30)
    }
    if (hasEvo(state, 'card_05', 3, 'A')) {
      state.maxAttacks = Math.max(1, state.maxAttacks - 1)
      state.attacksLeft = Math.max(1, state.attacksLeft - 1)
    }
  }

  // ---- Equipment (when NOT using 以身为器) ----
  if (state.equipmentId && !state.useBodyAsWeapon) {
    if (state.equipmentId === 'card_06' && hasEvo(state, 'card_06', 1, 'B')) {
      state.flags.swordEquipIntent = 2
    }
    if (state.equipmentId === 'card_07' && hasEvo(state, 'card_07', 1, 'B')) {
      state.flags.bladeIntent = 2
    }
    if (state.equipmentId === 'card_08' && hasEvo(state, 'card_08', 1, 'B')) {
      state.flags.spearIntent = 2
    }
    if (state.equipmentId === 'card_09' && hasEvo(state, 'card_09', 2, 'B')) {
      state.flags.bannerRunes = 2
    }
    if (state.equipmentId === 'card_10' && hasEvo(state, 'card_10', 1, 'B')) {
      state.flags.sealRunes = 2
    }
  }

  // ---- Treasures ----
  if (areTreasuresAllowed(state)) {
    // 聚灵葫芦 (card_14)
    if (isTreasureEquipped(state, 'card_14')) {
      const eff = getEffectiveCardState(state, 'card_14')
      let cap = 20 + (eff.level - 1)
      if (hasEvo(state, 'card_14', 1, 'A')) cap += 30
      if (hasEvo(state, 'card_14', 3, 'A')) cap += 60
      let capPct = 1
      if (hasEvo(state, 'card_14', 2, 'A')) capPct += 0.5
      if (hasEvo(state, 'card_14', 4, 'A')) capPct += 1.0
      state.flags.gourdMaxStorage = Math.round(cap * capPct)

      if (hasEvo(state, 'card_14', 5, 'A')) {
        state.flags.gourdStoredQi = state.flags.gourdMaxStorage
      } else if (hasEvo(state, 'card_14', 1, 'B')) {
        state.flags.gourdStoredQi = Math.min(state.flags.gourdMaxStorage, 20)
      }
    } else if (isTreasureWanBaoWeakened(state, 'card_14')) {
      const eff = getEffectiveCardState(state, 'card_14')
      state.flags.gourdMaxStorage = Math.max(5, Math.round((20 + (eff.level - 1)) * 0.25))
    }

    // 乾坤镜 (card_15)
    if (isTreasureEquipped(state, 'card_15')) {
      state.flags.mirrorCloneUsesLeft = 1 + (hasEvo(state, 'card_15', 4, 'A') ? 1 : 0)
      state.flags.mirrorRetainUsesLeft =
        (hasAwakening(state, 'card_15') ? 1 : 0) +
        (hasEvo(state, 'card_15', 1, 'B') ? 1 : 0) +
        (hasEvo(state, 'card_15', 3, 'B') ? 2 : 0)
      state.flags.mirrorSearchUsesLeft = hasEvo(state, 'card_15', 4, 'C') ? 1 : 0
      state.flags.mirrorNextGuaranteedUsesLeft = hasEvo(state, 'card_15', 5, 'C') ? 2 : 0
    }

    // 镇天塔 (card_16)
    if (isTreasureEquipped(state, 'card_16')) {
      state.flags.towerSealUsesLeft =
        (hasAwakening(state, 'card_16') ? 1 : 0) +
        (hasEvo(state, 'card_16', 1, 'A') ? 1 : 0) +
        (hasEvo(state, 'card_16', 4, 'A') ? 1 : 0)
    }

    // 造化鼎 (card_17)
    if (isTreasureEquipped(state, 'card_17')) {
      state.flags.cauldronRefineUsesLeft =
        (hasAwakening(state, 'card_17') ? 1 : 0) +
        (hasEvo(state, 'card_17', 3, 'C') ? 1 : 0)
    }

    // 光阴轮 (card_18)
    if (isTreasureEquipped(state, 'card_18')) {
      let startTime = 0
      if (hasEvo(state, 'card_18', 1, 'A')) startTime += 20
      if (hasEvo(state, 'card_18', 3, 'C')) startTime += 30
      state.flags.wheelTime = Math.min(100, startTime)
    }
  }
}

/**
 * Phase 2: Cleanse & numerical debuff resistance from fixed cards (九转玄功, 印, 镇天塔, 体修以身为器).
 */
export function applyFixedCleanseAndResist(ctx: StrikeContext): void {
  const { state } = ctx

  // 九转玄功 (card_03)
  if (state.manualId === 'card_03') {
    if (hasEvo(state, 'card_03', 1, 'C')) ctx.numericalResist += 0.20
    if (hasEvo(state, 'card_03', 3, 'C')) ctx.numericalResist += 0.30
    if (hasEvo(state, 'card_03', 5, 'C')) ctx.immuneNumericalDebuff = true
    // 体修以身为器 玄品: 抵消20%普通数值削弱
    if (state.useBodyAsWeapon && getEffectiveCardState(state, 'card_03').grade >= 2) {
      ctx.numericalResist += 0.20
    }
  }

  // 印 (card_10)
  if (state.equipmentId === 'card_10' && !state.useBodyAsWeapon) {
    if (hasAwakening(state, 'card_10')) ctx.numericalResist += 0.20
    if (hasEvo(state, 'card_10', 1, 'C')) ctx.numericalResist += 0.20
    if (hasEvo(state, 'card_10', 4, 'C')) ctx.numericalResist += 0.30
    if (hasEvo(state, 'card_10', 5, 'C')) ctx.immuneNumericalDebuff = true
  }

  // 九转归真神通净化1项普通侵蚀
  if (ctx.isDaoArt && state.manualId === 'card_03') {
    const eroded = ctx.played.find(h => h.erodedPct > 0)
    if (eroded) {
      eroded.erodedPct = 0
      ctx.cleansedCount += 1
      ctx.steps.push({ phase: 'cleanse_resist_element', label: '九转归真', detail: '神通净化1项手牌侵蚀', sourceCardId: 'card_03' })
    }
  }

  // 镇天塔 (card_16) 玄C: 首次遭受手牌侵蚀自动解除; 圣C: 解除侵蚀后本轮+50%
  if (isTreasureEquipped(state, 'card_16') && hasEvo(state, 'card_16', 1, 'C') && !state.flags.sealImmunityUsed) {
    const eroded = state.hand.find(h => h.erodedPct > 0)
    if (eroded) {
      eroded.erodedPct = 0
      state.flags.sealImmunityUsed = true
      ctx.cleansedCount += 1
      if (hasEvo(state, 'card_16', 3, 'C')) ctx.qiGainFlat += 15
      if (hasEvo(state, 'card_16', 4, 'C')) eroded.refinedPct += 0.50
      ctx.masteryTriggered.add('card_16')
      ctx.steps.push({ phase: 'cleanse_resist_element', label: '镇天塔反制', detail: '自动解除首次手牌侵蚀', sourceCardId: 'card_16' })
    }
  }
  // 镇天塔 地C: 每场首次遭受普通封禁时自动解除
  if (isTreasureEquipped(state, 'card_16') && hasEvo(state, 'card_16', 2, 'C') && !state.flags.lockImmunityUsed) {
    const locked = state.hand.find(h => h.locked)
    if (locked) {
      locked.locked = false
      state.flags.lockImmunityUsed = true
      ctx.cleansedCount += 1
      if (hasEvo(state, 'card_16', 3, 'C')) ctx.qiGainFlat += 15
      ctx.masteryTriggered.add('card_16')
      ctx.steps.push({ phase: 'cleanse_resist_element', label: '镇天塔解封', detail: '自动解除首次手牌封禁', sourceCardId: 'card_16' })
    }
  }
  // 镇天塔 仙C: 每场一次自动反制一项敌方压制能力并封印2轮
  if (isTreasureEquipped(state, 'card_16') && hasEvo(state, 'card_16', 5, 'C') && !state.flags.towerCounterUsed) {
    const disruptTrait = state.enemy.traits.find(
      t => TRAIT_BY_NAME[t]?.group === 'disrupt' && TRAIT_BY_NAME[t]?.sealable && !state.enemy.sealedTraits[t],
    )
    if (disruptTrait) {
      state.enemy.sealedTraits[disruptTrait] = 2
      state.flags.towerCounterUsed = true
      ctx.masteryTriggered.add('card_16')
      ctx.steps.push({ phase: 'cleanse_resist_element', label: '镇天塔仙C', detail: `自动反制并封印「${disruptTrait}」2轮`, sourceCardId: 'card_16' })
    }
  }
}

/**
 * Phase 3: Compute Equipment (or 体修以身为器), Move, and Manual base contributions.
 */
export function applyFixedRawValues(ctx: StrikeContext): void {
  const { state } = ctx
  const equipScale = getEquipmentBaseScale(state, ctx.playedIds, ctx.isDaoArt)
  const moveScale = getMoveScale(state, ctx.playedIds)

  // ---- 1. Equipment or 体修以身为器 ----
  if (state.useBodyAsWeapon && state.manualId === 'card_03') {
    const mEff = getEffectiveCardState(state, 'card_03')
    let bodyBaseP = 30 + 4 * (mEff.level - 1)
    let bodyPct = 1
    if (mEff.grade >= 4) bodyPct += 0.50 // 天品 肉身基础P+50%
    if (mEff.grade >= 6) bodyPct += 1.00 // 仙品 肉身基础P额外+100%
    ctx.equipRawP = bodyBaseP * bodyPct
    ctx.totalP += ctx.equipRawP
    ctx.steps.push({ phase: 'raw_values', label: '以身为器', detail: `肉身基础威力 P+${Math.round(ctx.equipRawP)}`, deltaP: ctx.equipRawP, sourceCardId: 'card_03' })
  } else if (state.equipmentId) {
    const eid = state.equipmentId
    const eff = getEffectiveCardState(state, eid)
    let baseP = 0
    let baseM = 0
    let baseR = 0
    let evoP = 0
    let evoM = 0
    let evoR = 0

    if (eid === 'card_06') {
      // 剑: P+25, +3/Lv
      baseP = 25 + 3 * (eff.level - 1)
      let selfPBonus = 0
      if (hasEvo(state, 'card_06', 4, 'A') && ctx.enemyRawReductionBefore > 0.40) selfPBonus += 1.0 // 装备基础P翻倍
      if (hasEvo(state, 'card_06', 5, 'B')) selfPBonus += state.flags.swordEquipIntent * 0.05
      baseP *= (equipScale.baseScale + equipScale.swordExtraPScale + selfPBonus)
      if (hasEvo(state, 'card_06', 2, 'A')) {
        evoP += Math.floor((ctx.enemyRawReductionBefore * 100) / 10) * 15
      }
      if (hasEvo(state, 'card_06', 3, 'B')) evoP += state.flags.swordEquipIntent * 20
      if (hasEvo(state, 'card_06', 4, 'B')) evoM += state.flags.swordEquipIntent * 0.15
      if (hasEvo(state, 'card_06', 2, 'C') && ctx.isSingleCard) evoM += 0.5
      if (hasEvo(state, 'card_06', 3, 'C') && ctx.isSingleCard) evoR += 0.5
    } else if (eid === 'card_07') {
      // 刀: P+15 +2/Lv, M+0.2 +0.01/Lv
      let rawP = 15 + 2 * (eff.level - 1)
      let rawM = 0.2 + 0.01 * (eff.level - 1)
      let pPct = 0
      let mPct = 0
      if (hasAwakening(state, 'card_07')) mPct += state.flags.bladeIntent * 0.10
      if (hasEvo(state, 'card_07', 2, 'A')) pPct += 0.50
      if (hasEvo(state, 'card_07', 3, 'A')) mPct += 0.50
      if (hasEvo(state, 'card_07', 3, 'C') && ctx.enemyHpRatioBefore < 0.50) mPct += 1.00
      if (hasEvo(state, 'card_07', 5, 'A')) mPct += 1.00
      baseP = rawP * (equipScale.baseScale + pPct)
      baseM = rawM * (equipScale.baseScale + mPct)
      if (hasEvo(state, 'card_07', 1, 'A')) evoM += 0.3
      if (hasEvo(state, 'card_07', 4, 'A')) evoM += 1.0
      if (hasEvo(state, 'card_07', 2, 'B')) evoP += state.flags.bladeIntent * 20
      if (hasEvo(state, 'card_07', 4, 'B')) evoM += state.flags.bladeIntent * 0.15
      if (hasEvo(state, 'card_07', 5, 'B')) evoR += state.flags.bladeIntent * 0.15
      if (hasEvo(state, 'card_07', 1, 'C') && ctx.enemyHpRatioBefore < 0.50) evoM += 0.4
      if (hasEvo(state, 'card_07', 2, 'C') && ctx.enemyHpRatioBefore < 0.30) evoR += 0.4
    } else if (eid === 'card_08') {
      // 枪: P+30 +3/Lv
      let rawP = 30 + 3 * (eff.level - 1)
      let pPct = 0
      if (hasEvo(state, 'card_08', 1, 'A')) pPct += 0.30
      if (hasEvo(state, 'card_08', 3, 'A')) pPct += 0.50
      if (hasEvo(state, 'card_08', 5, 'A') && state.flags.spearIntent >= 6) pPct += 1.00
      baseP = rawP * (equipScale.baseScale + pPct)
      if (hasAwakening(state, 'card_08')) evoP += state.flags.spearIntent * 20
      if (hasEvo(state, 'card_08', 2, 'A')) evoP += state.flags.spearIntent * 15
      if (hasEvo(state, 'card_08', 4, 'A')) evoM += state.flags.spearIntent * 0.20
      if (hasEvo(state, 'card_08', 5, 'B')) evoR += state.flags.spearIntent * 0.25
      if (hasEvo(state, 'card_08', 1, 'C') && ctx.enemyHasShieldBefore) evoP += 60
      if (hasEvo(state, 'card_08', 4, 'C') && !ctx.enemyHasShieldBefore) evoR += 0.8
    } else if (eid === 'card_09') {
      // 幡: P+10 +1/Lv, R+0.15 +0.01/Lv
      baseP = (10 + 1 * (eff.level - 1)) * equipScale.baseScale
      baseR = (0.15 + 0.01 * (eff.level - 1)) * equipScale.baseScale
      if (hasEvo(state, 'card_09', 5, 'B')) evoM += state.flags.bannerRunes * 0.10
      if (hasEvo(state, 'card_09', 2, 'C') && ctx.isDaoArt) evoM += 0.5
      if (hasEvo(state, 'card_09', 4, 'C') && ctx.isDaoArt) evoR += 1.0
    } else if (eid === 'card_10') {
      // 印: P+45 +4/Lv
      let rawP = 45 + 4 * (eff.level - 1)
      let pPct = 0
      if (hasEvo(state, 'card_10', 1, 'A')) pPct += 0.30
      if (hasEvo(state, 'card_10', 3, 'A')) pPct += 0.50
      if (hasEvo(state, 'card_10', 5, 'A')) pPct += 1.00
      baseP = rawP * (equipScale.baseScale + pPct)
      if (hasAwakening(state, 'card_10')) evoP += state.flags.sealRunes * 25
      if (hasEvo(state, 'card_10', 2, 'A')) evoP += 80
      if (hasEvo(state, 'card_10', 2, 'B')) evoP += state.flags.sealRunes * 20
      if (hasEvo(state, 'card_10', 4, 'B')) evoM += state.flags.sealRunes * 0.20
      if (hasEvo(state, 'card_10', 5, 'B')) evoR += state.flags.sealRunes * 0.25
    }

    ctx.equipRawP = baseP
    ctx.equipRawM = baseM
    ctx.equipRawR = baseR
    const finalEquipP = baseP + evoP * equipScale.evoScale
    const finalEquipM = baseM + evoM * equipScale.evoScale
    const finalEquipR = baseR + evoR * equipScale.evoScale
    ctx.totalP += finalEquipP
    ctx.totalM += finalEquipM
    ctx.totalR += finalEquipR
    ctx.steps.push({
      phase: 'raw_values',
      label: CARD_BY_ID[eid]?.name ?? '装备',
      detail: `装备提供 P+${Math.round(finalEquipP)}${finalEquipM > 0 ? ` M+${finalEquipM.toFixed(2)}` : ''}${finalEquipR > 0 ? ` R+${finalEquipR.toFixed(2)}` : ''}`,
      deltaP: finalEquipP,
      deltaM: finalEquipM,
      deltaR: finalEquipR,
      sourceCardId: eid,
    })
    if (ctx.playedIds.includes('card_43') && equipScale.baseScale > 1) {
      ctx.steps.push({
        phase: 'raw_values',
        label: '厚德载物',
        detail: `装备+${Math.round((equipScale.baseScale - 1) * 100)}%`,
        sourceCardId: 'card_43',
      })
    }
  }

  // ---- 2. Move (招式: card_11 / card_12 / card_13) ----
  const mid = state.moveId
  const mEff = getEffectiveCardState(state, mid)
  if (mid === 'card_11') {
    // 破军式: P+20 +2/Lv
    let baseP = 20 + 2 * (mEff.level - 1)
    let pPct = 0
    if (hasEvo(state, 'card_11', 2, 'A')) pPct += 0.50
    const finalP = baseP * (moveScale.baseScale + pPct)
    ctx.moveRawP = baseP
    ctx.totalP += finalP
    if (hasEvo(state, 'card_11', 3, 'C') && ctx.totalQiSpentThisStrike > 0) {
      const bonus = ctx.totalQiSpentThisStrike * 5 * moveScale.evoScale
      ctx.totalP += bonus
      ctx.steps.push({ phase: 'raw_values', label: '破军化力', detail: `消耗灵力转化为 P+${Math.round(bonus)}`, deltaP: bonus, sourceCardId: 'card_11' })
    }
    ctx.steps.push({ phase: 'raw_values', label: '破军式', detail: `招式基础 P+${Math.round(finalP)}`, deltaP: finalP, sourceCardId: 'card_11' })
  } else if (mid === 'card_12') {
    // 惊鸿式: M+0.25 +0.015/Lv
    const baseM = 0.25 + 0.015 * (mEff.level - 1)
    let evoM = 0
    if (hasEvo(state, 'card_12', 1, 'A')) evoM += 0.3
    if (hasEvo(state, 'card_12', 3, 'A')) evoM += 0.8
    if (hasEvo(state, 'card_12', 1, 'C') && ctx.isFirstStrike) evoM += 0.5
    if (hasEvo(state, 'card_12', 3, 'C') && ctx.isDaoArt) evoM += 1.0
    const finalM = baseM * moveScale.baseScale + evoM * moveScale.evoScale
    ctx.moveRawM = baseM
    ctx.totalM += finalM
    ctx.steps.push({ phase: 'raw_values', label: '惊鸿式', detail: `招式倍率 M+${finalM.toFixed(2)}`, deltaM: finalM, sourceCardId: 'card_12' })
  } else if (mid === 'card_13') {
    // 归元式: R+0.15 +0.01/Lv
    const baseR = 0.15 + 0.01 * (mEff.level - 1)
    const finalR = baseR * moveScale.baseScale
    ctx.moveRawR = baseR
    ctx.totalR += finalR
    ctx.steps.push({ phase: 'raw_values', label: '归元式', detail: `招式共鸣 R+${finalR.toFixed(2)}`, deltaR: finalR, sourceCardId: 'card_13' })
  }
  if (ctx.playedIds.includes('card_23') && moveScale.baseScale > 1) {
    ctx.steps.push({
      phase: 'raw_values',
      label: '剑心通明',
      detail: `招式+${Math.round((moveScale.baseScale - 1) * 100)}%`,
      sourceCardId: 'card_23',
    })
  }

  // ---- 3. Manual static/accumulated P/M contributions ----
  // 九转玄功 (card_03): battleBonusP / M
  if (state.manualId === 'card_03') {
    if (hasEvo(state, 'card_03', 2, 'B') && ctx.isSecondHalf) {
      ctx.totalM += 0.3
      ctx.steps.push({ phase: 'raw_values', label: '九转后半场', detail: 'M+0.30', deltaM: 0.3, sourceCardId: 'card_03' })
    }
  }
  // 天工御宝经 (card_04): 地C 每个已装备槽位 P+20; 圣C 装备和法宝每个高于凡品品阶 P+20 (V4裁决)
  if (state.manualId === 'card_04') {
    if (hasEvo(state, 'card_04', 2, 'C')) {
      const slots = getEquippedFixedSlotCount(state)
      const bonusP = slots * 20
      ctx.totalP += bonusP
      ctx.steps.push({ phase: 'raw_values', label: '天工地C', detail: `${slots}个已装备槽位 P+${bonusP}`, deltaP: bonusP, sourceCardId: 'card_04' })
    }
    if (hasEvo(state, 'card_04', 4, 'C')) {
      let gradeSum = 0
      if (state.equipmentId && !state.useBodyAsWeapon) gradeSum += Math.max(0, state.cards[state.equipmentId]?.grade ?? 0)
      if (areTreasuresAllowed(state)) {
        for (const tid of state.treasureIds) gradeSum += Math.max(0, state.cards[tid]?.grade ?? 0)
      }
      if (gradeSum > 0) {
        const bonusP = gradeSum * 20
        ctx.totalP += bonusP
        ctx.steps.push({ phase: 'raw_values', label: '天工圣C', detail: `装备/法宝品阶提供 P+${bonusP}`, deltaP: bonusP, sourceCardId: 'card_04' })
      }
    }
  }
  // 天魔逆命诀 (card_05)
  if (state.manualId === 'card_05') {
    if (hasEvo(state, 'card_05', 1, 'C') && ctx.totalQiSpentThisStrike >= 10) {
      const mBonus = Math.floor(ctx.totalQiSpentThisStrike / 10) * 0.15
      ctx.totalM += mBonus
      ctx.steps.push({ phase: 'raw_values', label: '天魔玄C', detail: `消耗灵力获得 M+${mBonus.toFixed(2)}`, deltaM: mBonus, sourceCardId: 'card_05' })
    }
    if (ctx.demonBurnedQi > 0) {
      // V4裁决: 焚灵额外消耗的每点灵力增加P5，最多20点
      const pBonus = Math.min(20, ctx.demonBurnedQi) * 5
      ctx.totalP += pBonus
      ctx.steps.push({ phase: 'raw_values', label: '焚灵成魔', detail: `焚灵提供 P+${pBonus}`, deltaP: pBonus, sourceCardId: 'card_05' })
    }
  }
  // 独剑问天诀 (card_01) 地A: 单牌出招额外M+0.5
  if (state.manualId === 'card_01' && ctx.isSingleCard && hasEvo(state, 'card_01', 2, 'A')) {
    ctx.totalM += 0.5
    ctx.steps.push({ phase: 'raw_values', label: '独剑地A', detail: '单牌出招 M+0.50', deltaM: 0.5, sourceCardId: 'card_01' })
  }
  // 万法通玄经 (card_02)
  if (state.manualId === 'card_02') {
    if (hasEvo(state, 'card_02', 2, 'B')) {
      const bonusM = ctx.actualPlayCount * 0.1
      ctx.totalM += bonusM
      ctx.steps.push({ phase: 'raw_values', label: '万法地B', detail: `已选${ctx.actualPlayCount}张牌 M+${bonusM.toFixed(2)}`, deltaM: bonusM, sourceCardId: 'card_02' })
    }
    if (hasEvo(state, 'card_02', 3, 'B') && ctx.actualPlayCount >= ctx.effectiveMaxPlay) {
      ctx.totalM += 0.8
      ctx.steps.push({ phase: 'raw_values', label: '万法天B', detail: '打满出牌上限 M+0.80', deltaM: 0.8, sourceCardId: 'card_02' })
    }
  }

  // Accumulated battleBonusP/M & next-strike carryover bonuses
  let growthScale = 1
  if (state.manualId === 'card_03' && hasEvo(state, 'card_03', 3, 'A')) growthScale += 0.25
  if (state.activeZaoHua.includes('生机无尽')) growthScale += 0.50
  if (state.flags.battleBonusP > 0) {
    const val = state.flags.battleBonusP * growthScale
    ctx.totalP += val
    ctx.steps.push({ phase: 'raw_values', label: '战斗蓄势', detail: `累计威力 P+${Math.round(val)}`, deltaP: val })
  }
  if (state.flags.battleBonusM > 0) {
    const val = state.flags.battleBonusM * growthScale
    ctx.totalM += val
  }
  if (state.flags.nextStrikeBonusP > 0) {
    ctx.totalP += state.flags.nextStrikeBonusP
    state.flags.nextStrikeBonusP = 0
  }
  if (state.flags.nextStrikeBonusM > 0) {
    ctx.totalM += state.flags.nextStrikeBonusM
    state.flags.nextStrikeBonusM = 0
  }
  if (state.flags.nextStrikeBonusR > 0) {
    ctx.totalR += state.flags.nextStrikeBonusR
    state.flags.nextStrikeBonusR = 0
  }
}

/**
 * Phase 4/5/6: Post-resonance fixed bonuses, 破军式 conversions, percentage scaling & F zones.
 */
export function applyFixedScalingAndFZones(ctx: StrikeContext): void {
  const { state } = ctx
  const moveScale = getMoveScale(state, ctx.playedIds)
  const res = ctx.resonanceResult
  const distinctCount = ctx.distinctFiveElements.length

  // ---- Post-resonance fixed bonuses ----
  // 万法通玄经 灵品觉醒 + 地A + 仙C
  if (state.manualId === 'card_02') {
    if (hasAwakening(state, 'card_02') && res && res.groups.length > 0) {
      ctx.totalR += 0.15
    }
    if (hasEvo(state, 'card_02', 2, 'A') && distinctCount > 0) {
      ctx.totalP += distinctCount * 20
    }
    if (hasEvo(state, 'card_02', 5, 'C') && res?.hasFiveElementUnity) {
      ctx.fManualMulExtra *= 2
      ctx.steps.push({ phase: 'independent_f', label: '五行归一·仙', detail: '集齐五行最终伤害×2', deltaF: 2, sourceCardId: 'card_02' })
    }
  }

  // 幡 (card_09) 地A / 圣A
  if (state.equipmentId === 'card_09' && !state.useBodyAsWeapon && res) {
    const equipScale = getEquipmentBaseScale(state, ctx.playedIds, ctx.isDaoArt)
    if (hasEvo(state, 'card_09', 2, 'A') && res.participatingElements.length > 0) {
      ctx.totalP += res.participatingElements.length * 20 * equipScale.evoScale
    }
    if (hasEvo(state, 'card_09', 4, 'A') && res.groups.length > 0) {
      ctx.totalR += res.groups.length * 0.3 * equipScale.evoScale
    }
  }

  // 归元式 (card_13) 灵品觉醒 & C路线 & A/B路线
  if (state.moveId === 'card_13') {
    const eScale = moveScale.evoScale
    if (hasAwakening(state, 'card_13') && distinctCount > 0) {
      ctx.totalR += distinctCount * 0.1 * eScale
    }
    if (hasEvo(state, 'card_13', 1, 'C') && distinctCount > 0) {
      ctx.totalP += distinctCount * 20 * eScale
    }
    if (hasEvo(state, 'card_13', 2, 'C') && distinctCount > 0) {
      ctx.totalM += distinctCount * 0.1 * eScale
    }
    if (hasEvo(state, 'card_13', 3, 'C') && distinctCount > 0) {
      ctx.totalR += distinctCount * 0.15 * eScale
    }
    if (hasEvo(state, 'card_13', 5, 'C') && distinctCount > 0) {
      ctx.fCardBonus += distinctCount * 0.20
    }
    if (hasEvo(state, 'card_13', 2, 'A')) {
      // 每张重复属性牌额外提供M+0.15
      const elCounts: Record<string, number> = {}
      let dupCards = 0
      for (const c of ctx.auxContribs) {
        if (c.effectiveElement === '无') continue
        elCounts[c.effectiveElement] = (elCounts[c.effectiveElement] ?? 0) + 1
        if (elCounts[c.effectiveElement] >= 2) dupCards++
      }
      if (dupCards > 0) ctx.totalM += dupCards * 0.15 * eScale
    }
    if (hasEvo(state, 'card_13', 4, 'A') && res?.hasSame3Plus) {
      ctx.totalR += 1.0 * eScale
    }
    if (hasEvo(state, 'card_13', 2, 'B') && res) {
      const genCount = res.groups.filter(g => g.kind === 'gen').length
      if (genCount > 0) ctx.totalM += genCount * 0.3 * eScale
    }
    if (hasEvo(state, 'card_13', 4, 'B') && res?.hasGenChain3Plus) {
      ctx.totalR += 1.0 * eScale
    }
  }

  // ---- Snapshot Conversions for 破军式 (card_11) C路线 (Phase 5) ----
  if (state.moveId === 'card_11') {
    const snapP = ctx.totalP
    const extraM = Math.max(0, ctx.totalM - 1)
    const extraR = Math.max(0, ctx.totalR - 1)
    const eScale = moveScale.evoScale
    let convP = 0
    if (hasEvo(state, 'card_11', 1, 'C') && extraM > 0) convP += extraM * 30 * eScale
    if (hasEvo(state, 'card_11', 2, 'C') && extraR > 0) convP += extraR * 40 * eScale
    if (hasEvo(state, 'card_11', 4, 'C') && extraM > 0) convP += extraM * snapP * 0.05
    if (hasEvo(state, 'card_11', 5, 'C') && extraR > 0) convP += extraR * snapP * 0.15
    if (convP > 0) {
      ctx.totalP += convP
      ctx.steps.push({ phase: 'snapshot_convert', label: '破军化力', detail: `额外M/R快照转化为 P+${Math.round(convP)}`, deltaP: convP, sourceCardId: 'card_11' })
    }
  }

  // ---- Percentage scaling (Phase 6) ----
  // 破军式 灵品觉醒 + A路线 + B路线
  if (state.moveId === 'card_11') {
    if (hasAwakening(state, 'card_11')) ctx.totalPPctBonus += 0.10
    if (hasEvo(state, 'card_11', 1, 'A')) ctx.totalPPctBonus += 0.15
    if (hasEvo(state, 'card_11', 3, 'A')) ctx.totalPPctBonus += 0.25
    if (hasEvo(state, 'card_11', 4, 'A')) ctx.totalPPctBonus += 0.40
    if (hasEvo(state, 'card_11', 5, 'A')) ctx.totalPPctBonus += 1.00
    if (hasEvo(state, 'card_11', 2, 'B') && ctx.isSingleCard) ctx.totalPPctBonus += 0.25
    if (hasEvo(state, 'card_11', 4, 'B') && ctx.actualPlayCount <= 2) ctx.totalPPctBonus += 0.50
  }
  // 剑 玄C: 单牌出招P+30%
  if (state.equipmentId === 'card_06' && !state.useBodyAsWeapon && ctx.isSingleCard && hasEvo(state, 'card_06', 1, 'C')) {
    ctx.totalPPctBonus += 0.30
  }
  // 印 圣A: P+20%
  if (state.equipmentId === 'card_10' && !state.useBodyAsWeapon && hasEvo(state, 'card_10', 4, 'A')) {
    ctx.totalPPctBonus += 0.20
  }
  // 惊鸿式 仙A: 本次总M提高50%
  if (state.moveId === 'card_12' && hasEvo(state, 'card_12', 5, 'A')) {
    ctx.totalMPctBonus += 0.50
  }

  // ---- F Multiplier Zones (Phase 7) ----
  // 独剑问天诀
  if (state.manualId === 'card_01') {
    if (ctx.isSingleCard && hasAwakening(state, 'card_01')) ctx.fManualBonus += 0.10
    if (ctx.isSingleCard && hasEvo(state, 'card_01', 4, 'A')) ctx.fManualBonus += 0.40
  }
  // 九转玄功
  if (state.manualId === 'card_03') {
    if (hasEvo(state, 'card_03', 3, 'B') && state.attacksLeft <= 2) ctx.fManualBonus += 0.30
    if (state.useBodyAsWeapon) {
      const mGrade = getEffectiveCardState(state, 'card_03').grade
      if (mGrade >= 5 && ctx.isSecondHalf) ctx.fManualBonus += 0.30
      if (mGrade >= 6 && ctx.isLastStrike) ctx.fManualMulExtra *= 1.5
    }
  }
  // 天魔逆命诀
  if (state.manualId === 'card_05') {
    if (hasEvo(state, 'card_05', 1, 'A') && ctx.isFirstStrike) ctx.fManualBonus += 0.40
    if (hasEvo(state, 'card_05', 2, 'A') && ctx.isLastStrike) ctx.fManualBonus += 0.50
    if (hasEvo(state, 'card_05', 3, 'A')) ctx.fManualBonus += 0.50
    if (hasEvo(state, 'card_05', 4, 'A') && ctx.enemyRealmHigherSmall > 0) ctx.fManualBonus += 0.50
    if (hasEvo(state, 'card_05', 5, 'A') && ctx.isLastStrike) ctx.fManualMulExtra *= 2.5
    if (state.flags.demonLostDamageForNext > 0) {
      // 天魔仙B: 反噬伤害损失转化为下一招增益（最高+150%避免异常）
      const convBonus = Math.min(1.5, state.flags.demonLostDamageForNext)
      ctx.fManualBonus += convBonus
      state.flags.demonLostDamageForNext = 0
    }
  }

  // Equipment F-card bonuses
  if (state.equipmentId && !state.useBodyAsWeapon) {
    if (state.equipmentId === 'card_06' && ctx.isSingleCard) {
      if (hasEvo(state, 'card_06', 4, 'C')) ctx.fCardBonus += 0.40
      if (hasEvo(state, 'card_06', 5, 'C')) ctx.fCardBonus += 0.80
    }
    if (state.equipmentId === 'card_07') {
      if (hasEvo(state, 'card_07', 4, 'C') && ctx.enemyHpRatioBefore < 0.20) ctx.fCardBonus += 0.50
      if (hasEvo(state, 'card_07', 5, 'C') && ctx.enemyHpRatioBefore < 0.30) ctx.fCardBonus += 1.00
    }
    if (state.equipmentId === 'card_08') {
      if (state.flags.spearStackDmgPct > 0) ctx.fCardBonus += state.flags.spearStackDmgPct
      if (hasEvo(state, 'card_08', 5, 'C') && !ctx.enemyHasShieldBefore) ctx.fCardBonus += 0.80
    }
    if (state.equipmentId === 'card_09' && ctx.isDaoArt) {
      if (hasEvo(state, 'card_09', 1, 'C')) ctx.fCardBonus += 0.20
      if (hasEvo(state, 'card_09', 5, 'C')) ctx.fCardBonus += 0.80
    }
    if (state.equipmentId === 'card_10' && hasEvo(state, 'card_10', 5, 'C') && ctx.resistedCount > 0) {
      ctx.fCardBonus += 0.50
    }
  }

  // Move F-card bonuses (惊鸿式 C路线)
  if (state.moveId === 'card_12') {
    if (hasEvo(state, 'card_12', 2, 'C') && ctx.isFirstStrike) ctx.fCardBonus += 0.25
    if (hasEvo(state, 'card_12', 4, 'C') && (ctx.isFirstStrike || ctx.isLastStrike)) ctx.fCardBonus += 0.40
    if (hasEvo(state, 'card_12', 5, 'C') && ctx.isDaoArt && state.attacksDone === 0) ctx.fCardBonus += 1.00
  }

  // Dao Art Zone (神通乘区)
  if (ctx.isDaoArt) {
    const mLv = getEffectiveCardState(state, state.manualId).level
    let daoMul = 1.35 + 0.005 * (mLv - 1)
    if (state.manualId === 'card_01') daoMul = 1.45 + 0.005 * (mLv - 1)
    else if (state.manualId === 'card_02') daoMul = 1.30 + 0.005 * (mLv - 1)
    else if (state.manualId === 'card_05') daoMul = 1.65 + 0.006 * (mLv - 1)
    if (state.manualId === 'card_05' && hasEvo(state, 'card_05', 4, 'C')) daoMul += 0.80
    ctx.fDaoArtMul = daoMul
  }

  // ---- Phase 8: Fixed Pierce & Shield Damage ----
  if (state.manualId === 'card_01') {
    if (ctx.isSingleCard && hasEvo(state, 'card_01', 3, 'A')) ctx.pierce += 0.15
    if (ctx.isDaoArt && ctx.isSingleCard) ctx.pierce += 0.15 // 一剑开天
  }
  if (state.equipmentId === 'card_06' && !state.useBodyAsWeapon) {
    if (hasAwakening(state, 'card_06')) ctx.pierce += state.flags.swordEquipIntent * 0.03
    if (hasEvo(state, 'card_06', 1, 'A')) ctx.pierce += 0.10
    if (hasEvo(state, 'card_06', 3, 'A')) ctx.pierce += 0.15
    if (hasEvo(state, 'card_06', 5, 'A')) ctx.ignoreRemainingReductionHalf = true
  }
  if (state.equipmentId === 'card_08' && !state.useBodyAsWeapon) {
    if (hasEvo(state, 'card_08', 2, 'C')) ctx.shieldDamageBonusPct += 0.50
  }

  // ---- Phase 9: 惊鸿式 Follow-ups (追击) ----
  if (state.moveId === 'card_12') {
    const eScale = moveScale.evoScale
    let mainFollowRatio = hasAwakening(state, 'card_12') ? 0.10 : 0
    if (hasEvo(state, 'card_12', 1, 'B')) mainFollowRatio += 0.10
    if (hasEvo(state, 'card_12', 3, 'B')) mainFollowRatio += 0.20
    const followBoost = hasEvo(state, 'card_12', 4, 'B') ? 1.5 : 1.0
    if (mainFollowRatio > 0) {
      ctx.followUpRatios.push({ label: '惊鸿追击', ratio: mainFollowRatio * eScale * followBoost })
    }
    if (hasEvo(state, 'card_12', 2, 'B')) {
      ctx.followUpRatios.push({ label: '惊鸿连影', ratio: 0.05 * followBoost })
    }
    if (hasEvo(state, 'card_12', 5, 'B')) {
      ctx.followUpRatios.push({ label: '一念惊鸿', ratio: 0.50 * followBoost })
    }
  }
}

/**
 * Phase 10: Post-strike stack accumulation, qi recharge, time gain, and fixed mastery triggers.
 */
export function applyFixedPostStrike(ctx: StrikeContext, mainDamage: number, shieldBrokenThisStrike: boolean): void {
  const { state } = ctx

  // ---- Manual post-strike ----
  if (state.manualId === 'card_01') {
    if (ctx.isSingleCard) ctx.masteryTriggered.add('card_01')
    // 独剑圣B: 每场首次出招不消耗出招次数（计入普通额外出招上限3）
    if (ctx.isFirstStrike && hasEvo(state, 'card_01', 4, 'B') && !state.flags.swordFirstFreeAttackUsed) {
      if (state.flags.extraAttacksNormalUsed < GLOBAL_CAPS.MAX_EXTRA_ATTACKS_NORMAL) {
        state.flags.swordFirstFreeAttackUsed = true
        state.flags.extraAttacksNormalUsed += 1
        ctx.consumeAttack = false
      }
    }
  }
  if (state.manualId === 'card_02') {
    if (ctx.resonanceResult && ctx.resonanceResult.groups.length > 0) ctx.masteryTriggered.add('card_02')
  }
  if (state.manualId === 'card_03') {
    if (hasAwakening(state, 'card_03')) state.flags.battleBonusP += 10
    if (hasEvo(state, 'card_03', 2, 'A')) state.flags.battleBonusP += 30
    if (hasEvo(state, 'card_03', 4, 'C') && ctx.resistedPLoss > 0) {
      state.flags.battleBonusP += Math.round(ctx.resistedPLoss)
    }
    if (ctx.isDaoArt) {
      const mLv = getEffectiveCardState(state, 'card_03').level
      state.flags.battleBonusP += 40 + 2 * mLv
    }
    // 体修以身为器 灵品/地品
    if (state.useBodyAsWeapon) {
      const mGrade = getEffectiveCardState(state, 'card_03').grade
      if (mGrade >= 1) state.flags.battleBonusP += 20
      if (mGrade >= 3) state.flags.battleBonusM += 0.15
    }
    if (state.attacksDone >= 2 || ctx.resistedCount > 0) ctx.masteryTriggered.add('card_03')
  }
  if (state.manualId === 'card_04') {
    if (state.treasureIds.length > 0 || state.equipmentId) ctx.masteryTriggered.add('card_04')
  }
  if (state.manualId === 'card_05') {
    // V4 ruling: 魔修基础反噬 — 每次出招后下一轮 P-10%，不累计
    state.flags.nextStrikeBacklashPPct = 0.10
    if (ctx.backlashOccurred) {
      ctx.masteryTriggered.add('card_05')
      if (hasEvo(state, 'card_05', 2, 'B')) state.flags.battleBonusP += 50
      if (hasEvo(state, 'card_05', 3, 'B')) state.flags.battleBonusM += 0.3
      if (hasEvo(state, 'card_05', 5, 'B') && ctx.backlashEffectiveRatio > 0) {
        state.flags.demonLostDamageForNext = Math.min(1.5, ctx.backlashEffectiveRatio * 2.5)
      }
    } else if (mainDamage > 0) {
      ctx.masteryTriggered.add('card_05')
    }
  }

  // ---- Equipment post-strike stacks ----
  if (state.equipmentId && !state.useBodyAsWeapon) {
    const eid = state.equipmentId
    if (eid === 'card_06') {
      const maxIntent = 5 + (hasEvo(state, 'card_06', 2, 'B') ? 3 : 0)
      if (hasAwakening(state, 'card_06')) {
        state.flags.swordEquipIntent = Math.min(maxIntent, state.flags.swordEquipIntent + 1)
      }
      if (ctx.pierce > 0 || state.flags.swordEquipIntent > 0) ctx.masteryTriggered.add('card_06')
    } else if (eid === 'card_07') {
      const maxIntent = 5 + (hasEvo(state, 'card_07', 3, 'B') ? 3 : 0)
      if (hasAwakening(state, 'card_07')) {
        state.flags.bladeIntent = Math.min(maxIntent, state.flags.bladeIntent + 1)
      }
      if (state.flags.bladeIntent > 0 || ctx.enemyHpRatioBefore < 0.5) ctx.masteryTriggered.add('card_07')
    } else if (eid === 'card_08') {
      const maxIntent = 8 + (hasEvo(state, 'card_08', 3, 'B') ? 4 : 0)
      if (hasAwakening(state, 'card_08')) {
        const gain = 1 + (hasEvo(state, 'card_08', 2, 'B') ? 1 : 0)
        state.flags.spearIntent = Math.min(maxIntent, state.flags.spearIntent + gain)
      }
      if (hasEvo(state, 'card_08', 4, 'B')) {
        state.flags.spearStackDmgPct += 0.10
      }
      if (shieldBrokenThisStrike && hasEvo(state, 'card_08', 3, 'C')) {
        state.flags.nextStrikeBonusM += 0.8
      }
      if (state.flags.spearIntent > 0 || shieldBrokenThisStrike) ctx.masteryTriggered.add('card_08')
    } else if (eid === 'card_09') {
      const maxRunes = 5 + (hasEvo(state, 'card_09', 3, 'B') ? 3 : 0)
      if (hasAwakening(state, 'card_09') && ctx.resonanceResult && ctx.resonanceResult.groups.length > 0) {
        state.flags.bannerRunes = Math.min(maxRunes, state.flags.bannerRunes + 1)
      }
      if (hasAwakening(state, 'card_09') && state.flags.bannerRunes > 0) {
        ctx.qiGainFlat += state.flags.bannerRunes * 3
      }
      if (hasEvo(state, 'card_09', 1, 'B')) ctx.qiGainFlat += 5
      if (ctx.isDaoArt && hasEvo(state, 'card_09', 3, 'C')) ctx.qiGainFlat += 20
      if ((ctx.resonanceResult && ctx.resonanceResult.groups.length > 0) || ctx.isDaoArt) ctx.masteryTriggered.add('card_09')
    } else if (eid === 'card_10') {
      const maxRunes = 5
      if (hasAwakening(state, 'card_10') && (ctx.resistedCount > 0 || hasEvo(state, 'card_10', 3, 'B'))) {
        state.flags.sealRunes = Math.min(maxRunes, state.flags.sealRunes + 1)
      }
      if (hasEvo(state, 'card_10', 3, 'C') && ctx.resistedPLoss > 0) {
        state.flags.nextStrikeBonusP += Math.round(ctx.resistedPLoss)
      }
      if (ctx.resistedCount > 0 || state.flags.sealRunes > 0) ctx.masteryTriggered.add('card_10')
    }
  }

  // ---- Move mastery triggers ----
  if (state.moveId === 'card_11' && ctx.totalP >= ctx.playerBaseP * 2) ctx.masteryTriggered.add('card_11')
  if (state.moveId === 'card_12' && (ctx.totalM >= 2 || ctx.followUpRatios.length > 0)) ctx.masteryTriggered.add('card_12')
  if (state.moveId === 'card_13' && ctx.resonanceResult && ctx.resonanceResult.groups.length > 0) ctx.masteryTriggered.add('card_13')

  // ---- Treasure post-strike passives ----
  if (areTreasuresAllowed(state)) {
    // 聚灵葫芦 (card_14) B路线自动储存
    if (isTreasureEquipped(state, 'card_14')) {
      const tScale = getTreasureNumericScale(state, 'card_14', ctx.playedIds, ctx.isDaoArt)
      let extraStore = 0
      if (hasEvo(state, 'card_14', 2, 'B')) extraStore += 5 * tScale
      if (hasEvo(state, 'card_14', 3, 'B') && ctx.resonanceResult && ctx.resonanceResult.groups.length > 0) {
        extraStore += 10 * tScale
      }
      if (hasEvo(state, 'card_14', 4, 'B') && state.flags.gourdStoredQi > 0) {
        extraStore += state.flags.gourdStoredQi * 0.10
      }
      if (hasEvo(state, 'card_14', 5, 'B') && ctx.isDaoArt) {
        extraStore += 30 * tScale
      }
      if (extraStore > 0) {
        state.flags.gourdStoredQi = Math.min(state.flags.gourdMaxStorage, Math.round(state.flags.gourdStoredQi + extraStore))
        ctx.masteryTriggered.add('card_14')
      }
    }

    // 光阴轮 (card_18) 积累时光
    if (isTreasureEquipped(state, 'card_18')) {
      const eff = getEffectiveCardState(state, 'card_18')
      const tScale = getTreasureNumericScale(state, 'card_18', ctx.playedIds, ctx.isDaoArt)
      let timeGain = (10 + 0.2 * (eff.level - 1)) * tScale
      if (hasEvo(state, 'card_18', 1, 'C')) timeGain += 5
      state.flags.wheelTime = Math.min(100, Math.round((state.flags.wheelTime + timeGain) * 10) / 10)
    } else if (isTreasureWanBaoWeakened(state, 'card_18')) {
      const eff = getEffectiveCardState(state, 'card_18')
      state.flags.wheelTime = Math.min(100, Math.round((state.flags.wheelTime + (10 + 0.2 * (eff.level - 1)) * 0.25) * 10) / 10)
    }

    // 乾坤镜 (card_15) 仙B: 每次出招后均可保留一张未使用牌
    if (isTreasureEquipped(state, 'card_15') && hasEvo(state, 'card_15', 5, 'B')) {
      state.flags.nextRoundRetainCount = Math.max(state.flags.nextRoundRetainCount, 1)
    }
  }
}
