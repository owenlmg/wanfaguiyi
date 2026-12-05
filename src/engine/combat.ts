import { CARD_BY_ID } from '../data/cards'
import { ENEMY_BY_ID, TRAIT_BY_NAME, getEnemyMaxHp, getPlayerBaseP, getTraitsForEnemy } from '../data/enemies'
import { applyAuxBattleStart, applyAuxCleanseAndResist, applyAuxFloorsFAndDefense, applyAuxPostStrike, applyAuxRawValues, applyAuxSnapshotAndCritSetup } from './aux-effects'
import {
  areTreasuresAllowed,
  canActivateDaoArt,
  getDaoArtCost,
  getEffectiveCardState,
  getRoundHandAndPlayLimits,
  getTreasureNumericScale,
  hasAwakening,
  hasEvo,
  isTreasureEquipped,
  isTreasureWanBaoWeakened,
} from './card-helpers'
import { evaluateResonances, isFiveElement } from './elements'
import { applyFixedBattleStart, applyFixedCleanseAndResist, applyFixedPostStrike, applyFixedRawValues, applyFixedScalingAndFZones } from './fixed-effects'
import { SeededRNG } from './rng'
import type { StrikeContext } from './strike-context'
import { EVOLUTION_TIER_KEYS, FIVE_ELEMENTS, GLOBAL_CAPS } from './types'
import type {
  BattleActiveFlags,
  BattleMode,
  BattleState,
  EnemyBattleState,
  EnemyQuality,
  EvolutionOption,
  FiveElement,
  FollowUpHit,
  HandCardInstance,
  OwnedCardState,
  RealmIndex,
  StrikeChoreoEvent,
  StrikeSettlementLog,
} from './types'

export interface InitBattleParams {
  battleId: string
  mode: BattleMode
  isLethal: boolean
  seed: string
  rngState?: number
  playerRealm: RealmIndex
  playerLayer: number
  playerDaoLevel?: number
  playerAscended?: boolean
  manualId: string
  equipmentId: string | null
  useBodyAsWeapon: boolean
  moveId: string
  treasureIds: string[]
  natalAuxIds: string[]
  natalTreasureId: string | null
  enabledAuxIds: string[]
  cards: Record<string, OwnedCardState>
  enemyTemplateId: string
  enemyRealm: RealmIndex
  enemyLayer: number
  enemyQuality: EnemyQuality
  enemyOverrideHp?: number
  enemyOverrideTraits?: string[]
  enemyOverrideName?: string
  activeZaoHua?: string[]
  activeDaoLaw?: string | null
  activeDestiny?: string | null
  activeProtect?: string | null
  contextMeta?: BattleState['contextMeta']
}

const REINCARNATION_LAW_POOL = [
  '万法无拘', '天地开阔', '大道至简', '五行颠倒', '五行无界', '灵力无尽', '神通降世', '燃灵证道', '生死一线',
]

function createEmptyFlags(): BattleActiveFlags {
  return {
    daoArtArmed: false,
    sanmeiBurnQi: false,
    demonBurnAllQi: false,
    freePlayTargetUid: null,
    wanfaDesignatedCardId: null,
    wanfaUsedThisRound: false,
    gourdStoredQi: 0,
    gourdMaxStorage: 0,
    gourdUsedThisRound: false,
    mirrorCloneUsesLeft: 0,
    mirrorRetainUsesLeft: 0,
    mirrorSearchUsesLeft: 0,
    mirrorFirstRefreshElement: null,
    mirrorNextGuaranteedCardId: null,
    mirrorNextGuaranteedUsesLeft: 0,
    towerSealUsesLeft: 0,
    towerCounterUsed: false,
    cauldronRefineUsesLeft: 0,
    cauldronBorrowUsed: false,
    wheelTime: 0,
    wheelFirstExtendFreeUsed: false,
    wheelRecoverAllUsed: false,
    wheelRecoverUnconsumedUsed: false,
    wheelExtendAllUsed: false,
    wheelLastChanceUsed: false,
    treasureFirstUseTriggered: {},
    treasuresTriggeredThisBattle: [],
    swordFirstFreeAttackUsed: false,
    bodyLastStandUsed: false,
    demonFirstBacklashConverted: false,
    demonBurnAllQiUsed: false,
    sealImmunityUsed: false,
    lockImmunityUsed: false,
    immortalExtendAllUsed: false,
    immortalInheritAllUsed: false,
    immortalBaseInheritUsed: false,
    springFirstUsed: false,
    fireFirstUsed: false,
    fentianFirstUsed: false,
    earthFirstReleaseUsed: false,
    mountainFirstUsed: false,
    windFirstUsed: false,
    taiyinFirstUsed: false,
    echoFirstUsed: false,
    echoLastChanceUsed: false,
    needleSealUsed: false,
    destinyReviveUsed: false,
    battleResetUsed: false,
    destinyTriggered: false,
    swordEquipIntent: 0,
    bladeIntent: 0,
    spearIntent: 0,
    spearStackDmgPct: 0,
    bannerRunes: 0,
    sealRunes: 0,
    metalSwordIntent: 0,
    cangfengCharges: 0,
    cangfengStoredP: 0,
    tongmingStacks: 0,
    woodSeeds: [],
    waveStacks: 0,
    tidePrevUsed: false,
    fireSeedStacks: 0,
    flameMomentumStacks: 0,
    earthVeinP: 0,
    mountainStacks: 0,
    thunderIntent: 0,
    thunderMissStreak: 0,
    battleBonusP: 0,
    battleBonusM: 0,
    nextStrikeBacklashPPct: 0,
    nextStrikeFentianPenalty: 0,
    fentianTriggeredLastRound: false,
    demonLostDamageForNext: 0,
    nextStrikeBonusP: 0,
    nextStrikeBonusM: 0,
    nextStrikeBonusR: 0,
    nextStrikeBonusFPct: 0,
    nextRoundExtraDraw: 0,
    nextRoundExtraMaxPlay: 0,
    nextRoundFreePlaySlot: 0,
    nextRoundRetainCount: 0,
    lastStrikeRealAuxRawP: 0,
    lastStrikeRealAuxRawM: 0,
    lastStrikeRealAuxRawR: 0,
    maxHistoryRealAuxRawP: 0,
    prevRoundHandCardIds: [],
    lastRoundExpiredBuffs: [],
    lastRoundUnconsumedBuffs: [],
    missedNatalLastRound: false,
    extraAttacksNormalUsed: 0,
    extraAttacksDestinyUsed: 0,
    masteryGains: {},
    cardsPlayedCount: {},
    cardsDrawnSet: [],
    currentRoundHandSize: 5,
    currentRoundMaxPlay: 3,
  }
}

export function initBattle(params: InitBattleParams): BattleState {
  const rng = params.rngState ? SeededRNG.fromState(params.rngState) : new SeededRNG(params.seed)
  const tpl = ENEMY_BY_ID[params.enemyTemplateId] ?? ENEMY_BY_ID['enemy_01']
  const traits = params.enemyOverrideTraits
    ? params.enemyOverrideTraits.slice()
    : getTraitsForEnemy(tpl, params.enemyQuality, params.enemyRealm)
  const maxHp =
    params.enemyOverrideHp ?? getEnemyMaxHp(params.enemyRealm, params.enemyLayer, params.enemyQuality, tpl.hpFactor)

  const resistIndex = rng.int(0, 4)
  const initShield = traits.includes('灵宝护身') ? Math.round(maxHp * 0.15) : 0
  const baseReduction = traits.includes('剑气护体') ? 0.20 : 0

  const enemy: EnemyBattleState = {
    templateId: tpl.id,
    name: params.enemyOverrideName ?? tpl.name,
    type: tpl.type,
    style: tpl.style,
    quality: params.enemyQuality,
    realm: params.enemyRealm,
    layer: params.enemyLayer,
    element: tpl.element ?? '无',
    maxHp,
    hp: maxHp,
    shield: initShield,
    maxShield: initShield,
    baseReduction,
    growthReduction: 0,
    tempReductionMod: 0,
    exhaustedReduction: 0,
    traits,
    sealedTraits: {},
    currentResistElement: traits.includes('五行轮转') ? FIVE_ELEMENTS[resistIndex] : undefined,
    resistIndex,
    desperationTriggered: false,
    shieldBrokenLastRound: false,
    entangleStacks: 0,
    flawStacks: 0,
    suppressNextReductionGain: 0,
    suppressNextShieldGain: 0,
    suppressNextHeal: 0,
    blockNextDefenseGrowth: false,
    zhenyueSuppressPct: 0,
    zhenyueSuppressRounds: 0,
    zhenyueHealSuppressPct: 0,
  }

  const manualDef = CARD_BY_ID[params.manualId]
  const baseAttacks = manualDef?.manualConfig?.maxAttacks ?? 4
  const isReincarnation = params.mode === 'reincarnation'
  // Spec: 轮回试炼不消耗也不触发普通临时机缘
  const activeZaoHua = isReincarnation ? [] : (params.activeZaoHua ?? []).slice()
  const activeDaoLaw = isReincarnation ? null : (params.activeDaoLaw ?? null)
  const activeDestiny = isReincarnation ? null : (params.activeDestiny ?? null)
  const activeProtect = isReincarnation ? null : (params.activeProtect ?? null)

  // Deep copy card snapshots
  const cardsCopy: Record<string, OwnedCardState> = {}
  for (const [k, v] of Object.entries(params.cards)) {
    cardsCopy[k] = { ...v, evolutions: { ...v.evolutions } }
  }

  const state: BattleState = {
    battleId: params.battleId,
    mode: params.mode,
    isLethal: params.isLethal,
    seed: params.seed,
    rngState: rng.state,
    playerRealm: params.playerRealm,
    playerLayer: params.playerLayer,
    playerDaoLevel: params.playerDaoLevel ?? 0,
    playerAscended: Boolean(params.playerAscended),
    manualId: params.manualId,
    equipmentId: params.useBodyAsWeapon && params.manualId === 'card_03' ? null : params.equipmentId,
    useBodyAsWeapon: Boolean(params.useBodyAsWeapon && params.manualId === 'card_03'),
    moveId: params.moveId,
    treasureIds: params.treasureIds.slice(0, GLOBAL_CAPS.MAX_TREASURE_SLOTS),
    natalAuxIds: params.natalAuxIds.slice(),
    natalTreasureId: params.natalTreasureId,
    enabledAuxIds: Array.from(new Set(params.enabledAuxIds)),
    cards: cardsCopy,
    activeZaoHua,
    activeDaoLaw,
    activeDestiny,
    activeProtect,
    round: 1,
    attacksLeft: baseAttacks,
    maxAttacks: baseAttacks,
    attacksDone: 0,
    qi: 0,
    daoArtUnlocked: params.playerRealm >= 3 || Boolean(params.playerAscended),
    hand: [],
    tempBuffs: [],
    enemy,
    flags: createEmptyFlags(),
    status: 'ongoing',
    totalDamageDealt: 0,
    peakStrikeDamage: 0,
    lastStrike: null,
    contextMeta: params.contextMeta ? { ...params.contextMeta } : undefined,
  }

  // Apply battle-start opportunities
  if (activeZaoHua.includes('灵气灌体')) state.qi = Math.min(100, state.qi + 30)
  if (activeZaoHua.includes('万年灵乳') || activeDestiny === '星河入梦') state.qi = 100
  if (activeZaoHua.includes('九转金丹')) {
    state.maxAttacks += 1
    state.attacksLeft += 1
  }
  if (activeDaoLaw === '生死一线') {
    state.maxAttacks = Math.max(1, state.maxAttacks - 1)
    state.attacksLeft = Math.max(1, state.attacksLeft - 1)
  }
  if (activeDaoLaw === '天魔灌顶') {
    state.maxAttacks = Math.max(1, state.maxAttacks - 2)
    state.attacksLeft = Math.max(1, state.attacksLeft - 2)
  }
  if (activeDaoLaw === '仙人附体' && state.enabledAuxIds.length > 0) {
    const picked = rng.pick(state.enabledAuxIds)
    state.flags.immortalPossessionCardId = picked
    const opts: EvolutionOption[] = ['A', 'B', 'C']
    const evos: Partial<Record<(typeof EVOLUTION_TIER_KEYS)[number], EvolutionOption>> = {}
    for (const tk of EVOLUTION_TIER_KEYS) evos[tk] = rng.pick(opts)
    state.flags.immortalPossessionEvos = evos
  }

  // Apply fixed & aux battle-start evolutions
  applyFixedBattleStart(state)
  applyAuxBattleStart(state)

  // Draw initial hand (round 1)
  state.rngState = rng.state
  drawRoundHand(state)

  // Save initial snapshot for 逆转乾坤
  if (activeProtect === '逆转乾坤') {
    state.initialSnapshotJson = JSON.stringify({ ...state, initialSnapshotJson: undefined })
  }

  return state
}

/**
 * Draws a new round's hand deterministically (no discard pile; full refresh except retained cards).
 */
export function drawRoundHand(state: BattleState, explicitRetainUids: string[] = []): void {
  const rng = SeededRNG.fromState(state.rngState)
  state.flags.wanfaUsedThisRound = false
  state.flags.wanfaDesignatedCardId = null

  // Reincarnation Stage 3 random Dao Law per round
  if (state.mode === 'reincarnation' && state.contextMeta?.reincarnationStage === 3) {
    state.flags.currentReincarnationLaw = rng.pick(REINCARNATION_LAW_POOL)
  }

  const law = state.activeDaoLaw ?? state.flags.currentReincarnationLaw ?? null

  // Round-start enemy traits & laws
  if (law === '神通降世') state.qi = 100
  if (state.enemy.traits.includes('魔气侵染') && !state.enemy.sealedTraits['魔气侵染']) {
    state.qi = Math.max(0, state.qi - 10)
  }
  if (state.round > 1 && state.enemy.traits.includes('五行轮转') && !state.enemy.sealedTraits['五行轮转']) {
    state.enemy.resistIndex = (state.enemy.resistIndex + 1) % FIVE_ELEMENTS.length
    state.enemy.currentResistElement = FIVE_ELEMENTS[state.enemy.resistIndex]
  }
  if (state.round > 1 && state.round % 2 === 0 && state.enemy.traits.includes('法宝轮转') && !state.enemy.sealedTraits['法宝轮转']) {
    if (!state.enemy.blockNextDefenseGrowth) {
      let shieldGain = state.enemy.maxHp * 0.05
      let suppress = state.enemy.suppressNextShieldGain
      if (state.enemy.zhenyueSuppressRounds > 0) suppress += state.enemy.zhenyueSuppressPct
      if (state.enemy.entangleStacks > 0 && state.cards['card_26'] && hasEvo(state, 'card_26', 2, 'B')) {
        suppress += state.enemy.entangleStacks * 0.05
        if (state.enemy.entangleStacks >= 5 && hasEvo(state, 'card_26', 5, 'B')) suppress += 0.50
      }
      if (isTreasureEquipped(state, 'card_16')) {
        const eff16 = getEffectiveCardState(state, 'card_16')
        suppress += 0.10 + 0.003 * (eff16.level - 1)
        if (hasEvo(state, 'card_16', 3, 'B')) suppress += 0.40
        if (hasEvo(state, 'card_16', 5, 'B')) suppress += 0.80
      } else if (isTreasureWanBaoWeakened(state, 'card_16')) {
        const eff16 = getEffectiveCardState(state, 'card_16')
        suppress += (0.10 + 0.003 * (eff16.level - 1)) * 0.25
      }
      suppress = Math.min(GLOBAL_CAPS.MAX_DEBUFF_SUPPRESS, suppress)
      shieldGain = Math.round(shieldGain * (1 - suppress))
      state.enemy.suppressNextShieldGain = 0
      if (shieldGain > 0) {
        const prev = state.enemy.shield
        state.enemy.shield = Math.min(state.enemy.maxHp, state.enemy.shield + shieldGain)
        state.enemy.maxShield = Math.max(state.enemy.maxShield, state.enemy.shield)
        state.enemy.lastDefenseGain = { kind: 'shield', amount: state.enemy.shield - prev }
      }
    } else {
      state.enemy.blockNextDefenseGrowth = false
    }
  }

  // Compute handSize & maxPlay for this round
  let { handSize, maxPlay } = getRoundHandAndPlayLimits(state)
  // Reset one-round next-round bonuses now that they've been consumed
  state.flags.nextRoundExtraDraw = 0
  state.flags.nextRoundExtraMaxPlay = 0

  // 大道无常 (V4 ruling): 每轮手牌基准±1、出牌基准±1独立等概率，限制1至全局上限且出牌不超过手牌
  if (law === '大道无常') {
    handSize = Math.max(1, Math.min(GLOBAL_CAPS.MAX_HAND_SIZE, handSize + (rng.chance(0.5) ? 1 : -1)))
    maxPlay = Math.max(1, Math.min(GLOBAL_CAPS.MAX_PLAY_CARDS, maxPlay + (rng.chance(0.5) ? 1 : -1)))
    if (maxPlay > handSize) maxPlay = handSize
  }
  state.flags.currentRoundHandSize = handSize
  state.flags.currentRoundMaxPlay = maxPlay
  state.flags.gourdUsedThisRound = false

  // 光阴逆流: 偶数轮重新获得上一轮的原始手牌
  if (law === '光阴逆流' && state.round % 2 === 0 && state.flags.prevRoundHandCardIds.length > 0) {
    const restored: HandCardInstance[] = state.flags.prevRoundHandCardIds.slice(0, GLOBAL_CAPS.MAX_HAND_SIZE).map((cid, idx) => ({
      uid: `r${state.round}_${idx}_${cid}`,
      cardId: cid,
      isMirror: false,
      erodedPct: 0,
      locked: false,
      retained: false,
      refinedPct: 0,
      refinePersistent: false,
    }))
    state.hand = restored
    applyPostDrawModifiers(state, rng, law)
    state.rngState = rng.state
    return
  }

  const newHand: HandCardInstance[] = []
  const usedIds = new Set<string>()
  const pool = state.enabledAuxIds.length > 0 ? state.enabledAuxIds.slice() : ['card_19']

  // 1. Retained cards from previous round
  const retainLimit = Math.max(explicitRetainUids.length, state.flags.nextRoundRetainCount)
  if (retainLimit > 0 && state.hand.length > 0) {
    const candidates =
      explicitRetainUids.length > 0
        ? state.hand.filter(h => explicitRetainUids.includes(h.uid) && !h.isMirror)
        : state.hand
            .filter(h => !h.isMirror)
            .sort(
              (a, b) =>
                getEffectiveCardState(state, b.cardId, b).level - getEffectiveCardState(state, a.cardId, a).level ||
                a.cardId.localeCompare(b.cardId),
            )
    for (const h of candidates.slice(0, retainLimit)) {
      if (newHand.length >= handSize || usedIds.has(h.cardId)) continue
      usedIds.add(h.cardId)
      newHand.push({
        ...h,
        uid: `r${state.round}_ret_${newHand.length}_${h.cardId}`,
        erodedPct: 0,
        locked: false,
        retained: true,
        refinedPct: h.refinePersistent ? h.refinedPct : 0,
      })
    }
  }
  state.flags.nextRoundRetainCount = 0

  const addCardToHand = (cardId: string) => {
    if (newHand.length >= handSize || usedIds.has(cardId)) return false
    usedIds.add(cardId)
    newHand.push({
      uid: `r${state.round}_${newHand.length}_${cardId}`,
      cardId,
      isMirror: false,
      erodedPct: 0,
      locked: false,
      retained: false,
      refinedPct: 0,
      refinePersistent: false,
    })
    return true
  }

  // 2. Guaranteed card from 乾坤镜寻法 / 御风圣B / 万法随心
  if (state.flags.mirrorNextGuaranteedCardId && pool.includes(state.flags.mirrorNextGuaranteedCardId)) {
    addCardToHand(state.flags.mirrorNextGuaranteedCardId)
    state.flags.mirrorNextGuaranteedCardId = null
  }

  // 3. 本命灵牌 guarantee logic (V4 ruling: draw natal first, then without replacement, never duplicate!)
  const natalIds = state.natalAuxIds.filter(id => pool.includes(id))
  for (const natalId of natalIds) {
    if (usedIds.has(natalId) || newHand.length >= handSize) continue
    const guaranteed =
      state.round === 1 ||
      (state.manualId === 'card_01' && hasEvo(state, 'card_01', 5, 'C')) ||
      (state.manualId === 'card_01' && hasEvo(state, 'card_01', 4, 'C') && state.round % 2 === 1) ||
      (isTreasureEquipped(state, 'card_15') && hasEvo(state, 'card_15', 3, 'C') && state.flags.missedNatalLastRound)
    if (guaranteed) {
      addCardToHand(natalId)
    } else if (state.manualId === 'card_01' && hasEvo(state, 'card_01', 2, 'C')) {
      // V4 ruling: 非保证轮本命出现概率增加25个百分点，先抽本命再无放回补足
      const remainingSlots = Math.max(0, handSize - newHand.length)
      const remainingPool = Math.max(1, pool.filter(id => !usedIds.has(id)).length)
      const baseProb = Math.min(1, remainingSlots / remainingPool)
      if (rng.chance(Math.min(1, baseProb + 0.25))) {
        addCardToHand(natalId)
      }
    }
  }

  // 乾坤镜 玄C: 开局额外保证抽到一张本命灵牌同属性牌
  if (state.round === 1 && isTreasureEquipped(state, 'card_15') && hasEvo(state, 'card_15', 1, 'C') && natalIds.length > 0) {
    const natalEl = CARD_BY_ID[natalIds[0]]?.element
    const sameElCands = pool.filter(id => !usedIds.has(id) && CARD_BY_ID[id]?.element === natalEl)
    if (sameElCands.length > 0) addCardToHand(rng.pick(sameElCands))
  }

  // 乾坤镜 地C: 首次刷新手牌时保证抽到指定五行属性牌
  if (state.round === 2 && isTreasureEquipped(state, 'card_15') && hasEvo(state, 'card_15', 2, 'C')) {
    const targetEl = state.flags.mirrorFirstRefreshElement ?? (CARD_BY_ID[natalIds[0]]?.element as FiveElement | undefined) ?? '金'
    const cands = pool.filter(id => !usedIds.has(id) && CARD_BY_ID[id]?.element === targetEl)
    if (cands.length > 0) addCardToHand(rng.pick(cands))
  }

  // 4. Fill remaining slots without replacement
  const remaining = rng.shuffle(pool.filter(id => !usedIds.has(id)))
  // 万法通玄经仙A: 每轮优先抽取不同属性
  if (state.manualId === 'card_02' && hasEvo(state, 'card_02', 5, 'A')) {
    const seenEls = new Set(newHand.map(h => CARD_BY_ID[h.cardId]?.element))
    const distinctFirst = remaining.filter(id => {
      const el = CARD_BY_ID[id]?.element
      if (el && !seenEls.has(el)) {
        seenEls.add(el)
        return true
      }
      return false
    })
    const rest = remaining.filter(id => !distinctFirst.includes(id))
    for (const id of [...distinctFirst, ...rest]) {
      if (newHand.length >= handSize) break
      addCardToHand(id)
    }
  } else {
    for (const id of remaining) {
      if (newHand.length >= handSize) break
      addCardToHand(id)
    }
  }

  // Track if natal was missed this round (for 乾坤镜天C)
  state.flags.missedNatalLastRound = natalIds.length > 0 && !natalIds.some(id => usedIds.has(id))

  // Record original hand card IDs for 光阴逆流 & drawn set for 造化鼎地A
  state.flags.prevRoundHandCardIds = newHand.map(h => h.cardId)
  for (const h of newHand) {
    if (!state.flags.cardsDrawnSet.includes(h.cardId)) state.flags.cardsDrawnSet.push(h.cardId)
  }

  state.hand = newHand
  applyPostDrawModifiers(state, rng, law)
  state.rngState = rng.state
}

function applyPostDrawModifiers(state: BattleState, rng: SeededRNG, law: string | null): void {
  // 虚实相生: 每轮随机一张手牌生成弱化镜像（原始数值25%，占手牌槽）
  if (law === '虚实相生' && state.hand.length > 0 && state.hand.length < GLOBAL_CAPS.MAX_HAND_SIZE) {
    const reals = state.hand.filter(h => !h.isMirror)
    if (reals.length > 0) {
      const src = rng.pick(reals)
      state.hand.push({
        uid: `r${state.round}_mir_${src.cardId}`,
        cardId: src.cardId,
        isMirror: true,
        mirrorRatio: 0.25,
        sourceCardId: src.cardId,
        erodedPct: 0,
        locked: false,
        retained: false,
        refinedPct: 0,
        refinePersistent: false,
      })
    }
  }

  // 五行混沌: 每轮随机改变普通手牌属性
  if (law === '五行混沌') {
    for (const h of state.hand) {
      const def = CARD_BY_ID[h.cardId]
      if (def && isFiveElement(def.element)) {
        h.overrideElement = rng.pick(FIVE_ELEMENTS)
      }
    }
  }

  // 仙人附体 marker
  if (state.flags.immortalPossessionCardId) {
    for (const h of state.hand) {
      if (h.cardId === state.flags.immortalPossessionCardId && !h.isMirror) {
        h.tempMaxXian = true
        h.tempXianEvos = state.flags.immortalPossessionEvos
      }
    }
  }

  // Enemy 万法侵蚀: 每轮抽牌后从真实手牌均匀选一张，原始数值×0.7
  if (state.enemy.traits.includes('万法侵蚀') && !state.enemy.sealedTraits['万法侵蚀']) {
    const immuneFirst =
      !state.flags.sealImmunityUsed &&
      (state.activeZaoHua.includes('天心莲') ||
        (state.manualId === 'card_03' && hasEvo(state, 'card_03', 2, 'C')) ||
        (state.equipmentId === 'card_10' && !state.useBodyAsWeapon && hasEvo(state, 'card_10', 2, 'C')))
    if (immuneFirst) {
      state.flags.sealImmunityUsed = true
    } else {
      const reals = state.hand.filter(h => !h.isMirror)
      if (reals.length > 0) {
        const victim = rng.pick(reals)
        victim.erodedPct = 0.30
      }
    }
  }
}

export interface SelectionValidation {
  legal: boolean
  reason?: string
  effectiveMaxPlay: number
  freePlayUids: Set<string>
}

export function validateSelection(state: BattleState, selectedUids: readonly string[]): SelectionValidation {
  const effectiveMaxPlay = state.flags.currentRoundMaxPlay
  const freePlayUids = new Set<string>()
  if (state.status !== 'ongoing') {
    return { legal: false, reason: '当前战斗已结束', effectiveMaxPlay, freePlayUids }
  }
  if (selectedUids.length === 0) {
    return { legal: false, reason: '请至少选择1张手牌出招', effectiveMaxPlay, freePlayUids }
  }
  if (selectedUids.length > GLOBAL_CAPS.MAX_PLAY_CARDS) {
    return { legal: false, reason: `实际出牌不能超过${GLOBAL_CAPS.MAX_PLAY_CARDS}张`, effectiveMaxPlay, freePlayUids }
  }

  const byUid = new Map(state.hand.map(h => [h.uid, h]))
  const seen = new Set<string>()
  let normalUsed = 0
  let freeSlotsFromShangshan = state.flags.nextRoundFreePlaySlot
  let hasYufengXianA = false
  let yufengUid: string | null = null

  for (const uid of selectedUids) {
    if (seen.has(uid)) return { legal: false, reason: '不能重复选择同一张手牌', effectiveMaxPlay, freePlayUids }
    seen.add(uid)
    const card = byUid.get(uid)
    if (!card) return { legal: false, reason: '包含无效手牌', effectiveMaxPlay, freePlayUids }
    if (card.locked) return { legal: false, reason: `${CARD_BY_ID[card.cardId]?.name ?? '手牌'}被封禁，无法使用`, effectiveMaxPlay, freePlayUids }
    if (card.cardId === 'card_45' && !card.isMirror) {
      yufengUid = uid
      if (hasEvo(state, 'card_45', 5, 'A', card)) hasYufengXianA = true
    }
  }

  const law = state.activeDaoLaw ?? state.flags.currentReincarnationLaw ?? null
  if (law === '大道至简' && selectedUids.length > 1) {
    return { legal: false, reason: '大道至简法则：只能使用1张辅助牌', effectiveMaxPlay: 1, freePlayUids }
  }

  for (const uid of selectedUids) {
    const card = byUid.get(uid)!
    if (uid === yufengUid) {
      freePlayUids.add(uid)
      continue
    }
    if (hasYufengXianA && !card.isMirror && uid === state.flags.freePlayTargetUid) {
      freePlayUids.add(uid)
      continue
    }
    if (hasYufengXianA && !card.isMirror && !state.flags.freePlayTargetUid && freePlayUids.size < 2) {
      freePlayUids.add(uid)
      continue
    }
    if (freeSlotsFromShangshan > 0 && !card.isMirror) {
      freeSlotsFromShangshan--
      freePlayUids.add(uid)
      continue
    }
    normalUsed++
  }

  if (normalUsed > effectiveMaxPlay) {
    return {
      legal: false,
      reason: `普通出牌数量超过本轮上限（${effectiveMaxPlay}张）`,
      effectiveMaxPlay,
      freePlayUids,
    }
  }

  return { legal: true, effectiveMaxPlay, freePlayUids }
}

export type TreasureActiveAction =
  | { treasureId: 'card_14'; kind: 'transfer_qi' }
  | { treasureId: 'card_15'; kind: 'mirror_clone'; targetUid: string }
  | { treasureId: 'card_15'; kind: 'retain_card'; targetUid: string }
  | { treasureId: 'card_15'; kind: 'replace_draw'; replaceUid: string; targetCardId: string }
  | { treasureId: 'card_15'; kind: 'designate_next'; targetCardId: string }
  | { treasureId: 'card_16'; kind: 'seal_traits'; traitNames: string[] }
  | { treasureId: 'card_17'; kind: 'refine_card'; targetUid: string }
  | { treasureId: 'card_17'; kind: 'borrow_evo'; targetUid: string; tier: (typeof EVOLUTION_TIER_KEYS)[number]; option: EvolutionOption }
  | { treasureId: 'card_18'; kind: 'extend_buff'; all?: boolean }
  | { treasureId: 'card_18'; kind: 'recover_buff'; unconsumed?: boolean; all?: boolean }
  | { treasureId: 'card_18'; kind: 'undo_enemy_defense' }
  | { treasureId: 'card_18'; kind: 'add_attack' }

export function useTreasureActive(
  state: BattleState,
  action: TreasureActiveAction,
): { ok: boolean; message: string } {
  if (state.status !== 'ongoing') return { ok: false, message: '战斗已结束' }
  if (!isTreasureEquipped(state, action.treasureId)) return { ok: false, message: '未装备该法宝或当前禁止使用法宝' }

  const markUsed = (tid: string) => {
    const isFirst = !state.flags.treasureFirstUseTriggered[tid]
    state.flags.treasureFirstUseTriggered[tid] = true
    if (!state.flags.treasuresTriggeredThisBattle.includes(tid)) {
      state.flags.treasuresTriggeredThisBattle.push(tid)
    }
    state.flags.masteryGains[tid] = (state.flags.masteryGains[tid] ?? 0) + 1
    return isFirst
  }

  // 天工御宝经 天B: 法宝主动能力消耗降低25%
  const costMul = state.manualId === 'card_04' && hasEvo(state, 'card_04', 3, 'B') ? 0.75 : 1.0

  if (action.treasureId === 'card_14' && action.kind === 'transfer_qi') {
    if (state.flags.gourdUsedThisRound) return { ok: false, message: '每轮仅可使用一次引灵' }
    if (state.flags.gourdStoredQi <= 0) return { ok: false, message: '聚灵葫芦当前无储备灵力' }
    const need = Math.max(0, 100 - state.qi)
    if (need <= 0) return { ok: false, message: '当前神通能量已满' }
    const transfer = Math.min(need, state.flags.gourdStoredQi)
    state.flags.gourdStoredQi -= transfer
    state.qi += transfer
    state.flags.gourdUsedThisRound = true
    markUsed('card_14')
    return { ok: true, message: `引灵转移 ${transfer} 点灵力` }
  }

  if (action.treasureId === 'card_15') {
    if (action.kind === 'mirror_clone') {
      if (state.flags.mirrorCloneUsesLeft <= 0) return { ok: false, message: '本场映照次数已用尽' }
      if (state.hand.length >= GLOBAL_CAPS.MAX_HAND_SIZE) return { ok: false, message: '手牌已达10张上限' }
      const src = state.hand.find(h => h.uid === action.targetUid && !h.isMirror)
      if (!src) return { ok: false, message: '只能映照真实手牌' }
      const isFirst = markUsed('card_15')
      const eff = getEffectiveCardState(state, 'card_15')
      const tScale = getTreasureNumericScale(state, 'card_15', [], false, isFirst)
      let ratio = (0.20 + 0.005 * (eff.level - 1)) * tScale
      if (hasEvo(state, 'card_15', 1, 'A')) ratio += 0.15
      if (hasEvo(state, 'card_15', 3, 'A')) ratio += 0.20
      if (hasEvo(state, 'card_15', 5, 'A')) ratio = Math.max(1.0, ratio)
      state.hand.push({
        uid: `r${state.round}_qkmir_${state.hand.length}_${src.cardId}`,
        cardId: src.cardId,
        isMirror: true,
        mirrorRatio: ratio,
        sourceCardId: src.cardId,
        erodedPct: 0,
        locked: false,
        retained: false,
        refinedPct: 0,
        refinePersistent: false,
      })
      state.flags.mirrorCloneUsesLeft -= 1
      return { ok: true, message: `映照「${CARD_BY_ID[src.cardId]?.name}」（${Math.round(ratio * 100)}%）` }
    }
    if (action.kind === 'retain_card') {
      if (state.flags.mirrorRetainUsesLeft <= 0) return { ok: false, message: '留影次数已用尽' }
      const maxPerUse = hasEvo(state, 'card_15', 2, 'B') ? 2 : 1
      const target = state.hand.find(h => h.uid === action.targetUid && !h.isMirror)
      if (!target) return { ok: false, message: '无效留影目标' }
      state.flags.nextRoundRetainCount = Math.min(maxPerUse, state.flags.nextRoundRetainCount + 1)
      state.flags.mirrorRetainUsesLeft -= 1
      markUsed('card_15')
      return { ok: true, message: `已标记留影「${CARD_BY_ID[target.cardId]?.name}」` }
    }
    if (action.kind === 'replace_draw') {
      if (state.flags.mirrorSearchUsesLeft <= 0) return { ok: false, message: '本场寻法替换次数已用尽' }
      const idx = state.hand.findIndex(h => h.uid === action.replaceUid && !h.isMirror)
      if (idx < 0 || !state.enabledAuxIds.includes(action.targetCardId)) return { ok: false, message: '替换目标无效' }
      if (state.hand.some(h => !h.isMirror && h.cardId === action.targetCardId)) return { ok: false, message: '该牌已在手牌中' }
      state.hand[idx] = {
        uid: `r${state.round}_rep_${idx}_${action.targetCardId}`,
        cardId: action.targetCardId,
        isMirror: false,
        erodedPct: 0,
        locked: false,
        retained: false,
        refinedPct: 0,
        refinePersistent: false,
      }
      state.flags.mirrorSearchUsesLeft -= 1
      markUsed('card_15')
      return { ok: true, message: `寻法替换为「${CARD_BY_ID[action.targetCardId]?.name}」` }
    }
    if (action.kind === 'designate_next') {
      if (state.flags.mirrorNextGuaranteedUsesLeft <= 0) return { ok: false, message: '指定下轮抽牌次数已用尽' }
      if (!state.enabledAuxIds.includes(action.targetCardId)) return { ok: false, message: '该牌未在启用牌池中' }
      state.flags.mirrorNextGuaranteedCardId = action.targetCardId
      state.flags.mirrorNextGuaranteedUsesLeft -= 1
      markUsed('card_15')
      return { ok: true, message: `已指定下轮必抽「${CARD_BY_ID[action.targetCardId]?.name}」` }
    }
  }

  if (action.treasureId === 'card_16' && action.kind === 'seal_traits') {
    if (state.flags.towerSealUsesLeft <= 0) return { ok: false, message: '本场镇封次数已用尽' }
    const maxTargets = hasEvo(state, 'card_16', 3, 'A') ? 2 : 1
    const valid = action.traitNames.filter(
      t => state.enemy.traits.includes(t) && TRAIT_BY_NAME[t]?.sealable,
    ).slice(0, maxTargets)
    if (valid.length === 0) return { ok: false, message: '无合法可封印能力' }
    const isFirst = markUsed('card_16')
    const duration = isFirst && hasEvo(state, 'card_16', 5, 'A') ? -1 : 1 + (hasEvo(state, 'card_16', 2, 'A') ? 1 : 0)
    for (const t of valid) state.enemy.sealedTraits[t] = duration
    state.flags.towerSealUsesLeft -= 1
    return { ok: true, message: `镇天塔封印：${valid.join('、')}` }
  }

  if (action.treasureId === 'card_17') {
    if (action.kind === 'refine_card') {
      if (state.flags.cauldronRefineUsesLeft <= 0) return { ok: false, message: '本场炼法次数已用尽' }
      const target = state.hand.find(h => h.uid === action.targetUid && !h.isMirror)
      if (!target) return { ok: false, message: '请选择真实手牌' }
      const isFirst = markUsed('card_17')
      const tScale = getTreasureNumericScale(state, 'card_17', [], false, isFirst)
      let pct = 0.30 * tScale
      if (hasEvo(state, 'card_17', 1, 'C')) pct += 0.20
      if (hasEvo(state, 'card_17', 4, 'C')) pct += 0.50
      target.refinedPct += pct
      if (hasEvo(state, 'card_17', 2, 'C')) target.refinePersistent = true
      state.flags.cauldronRefineUsesLeft -= 1
      return { ok: true, message: `炼法强化「${CARD_BY_ID[target.cardId]?.name}」+${Math.round(pct * 100)}%` }
    }
    if (action.kind === 'borrow_evo') {
      if (!hasEvo(state, 'card_17', 5, 'C') || state.flags.cauldronBorrowUsed) return { ok: false, message: '造化借用不可用' }
      const target = state.hand.find(h => h.uid === action.targetUid && !h.isMirror)
      if (!target) return { ok: false, message: '无效手牌' }
      const owned = state.cards[target.cardId]
      const tierIdx = EVOLUTION_TIER_KEYS.indexOf(action.tier) + 1
      if (!owned || owned.grade < tierIdx + 1) return { ok: false, message: '该牌尚未解锁对应品阶' }
      target.borrowedEvo = { tier: action.tier, option: action.option }
      state.flags.cauldronBorrowUsed = true
      markUsed('card_17')
      return { ok: true, message: `临时借用进化 ${action.tier}-${action.option}` }
    }
  }

  if (action.treasureId === 'card_18') {
    if (action.kind === 'extend_buff') {
      if (!hasAwakening(state, 'card_18') && !hasEvo(state, 'card_18', 5, 'A')) return { ok: false, message: '尚未解锁回溯' }
      const freeFirst = hasEvo(state, 'card_18', 4, 'A') && !state.flags.wheelFirstExtendFreeUsed
      const baseCost = hasEvo(state, 'card_18', 2, 'A') ? 40 : 50
      const cost = freeFirst ? 0 : Math.round(baseCost * costMul)
      if (state.flags.wheelTime < cost) return { ok: false, message: `时光不足（需${cost}点）` }
      const extendAll = Boolean(action.all && hasEvo(state, 'card_18', 5, 'A') && !state.flags.wheelExtendAllUsed)
      const count = extendAll ? 99 : hasEvo(state, 'card_18', 3, 'A') ? 2 : 1
      const eligible = state.tempBuffs.filter(b => !b.isVoluntaryCost && b.extendedCount < GLOBAL_CAPS.MAX_BUFF_EXTEND_ROUNDS)
      if (eligible.length === 0) return { ok: false, message: '当前无可延长的普通临时增益' }
      for (const b of eligible.slice(0, count)) {
        b.remainingRounds += 1
        b.extendedCount += 1
      }
      state.flags.wheelTime -= cost
      if (freeFirst) state.flags.wheelFirstExtendFreeUsed = true
      if (extendAll) state.flags.wheelExtendAllUsed = true
      markUsed('card_18')
      return { ok: true, message: `光阴回溯延长 ${Math.min(count, eligible.length)} 项增益` }
    }
    if (action.kind === 'recover_buff') {
      const wantAll = Boolean(action.all && hasEvo(state, 'card_18', 5, 'B') && !state.flags.wheelRecoverAllUsed)
      const wantUnconsumed = Boolean(action.unconsumed && hasEvo(state, 'card_18', 4, 'B') && !state.flags.wheelRecoverUnconsumedUsed)
      if (!wantAll && !wantUnconsumed && !hasEvo(state, 'card_18', 1, 'B')) return { ok: false, message: '尚未解锁逆流' }
      const cost = wantAll || wantUnconsumed ? 0 : Math.round(30 * costMul)
      if (state.flags.wheelTime < cost) return { ok: false, message: `时光不足（需${cost}点）` }
      const src = wantUnconsumed ? state.flags.lastRoundUnconsumedBuffs : state.flags.lastRoundExpiredBuffs
      const eligible = src.filter(b => !b.isInherited && !b.isVoluntaryCost)
      if (eligible.length === 0) return { ok: false, message: '上一轮无符合条件可恢复增益' }
      const ratio = hasEvo(state, 'card_18', 2, 'B') ? 1.0 : 0.6
      for (const b of wantAll ? eligible : eligible.slice(0, 1)) {
        state.tempBuffs.push({ ...b, id: `${b.id}_wheel_${state.round}`, value: b.value * ratio, remainingRounds: 1, isInherited: true })
      }
      state.flags.wheelTime -= cost
      if (wantAll) state.flags.wheelRecoverAllUsed = true
      if (wantUnconsumed) state.flags.wheelRecoverUnconsumedUsed = true
      markUsed('card_18')
      return { ok: true, message: '光阴逆流恢复临时增益' }
    }
    if (action.kind === 'undo_enemy_defense') {
      if (!hasEvo(state, 'card_18', 3, 'B')) return { ok: false, message: '未解锁撤销敌方防御' }
      const cost = Math.round(50 * costMul)
      if (state.flags.wheelTime < cost) return { ok: false, message: `时光不足（需${cost}点）` }
      const last = state.enemy.lastDefenseGain
      if (!last || last.amount <= 0) return { ok: false, message: '对手近期无普通防御增益可撤销' }
      if (last.kind === 'shield') state.enemy.shield = Math.max(0, state.enemy.shield - last.amount)
      else state.enemy.growthReduction = Math.max(0, state.enemy.growthReduction - last.amount)
      state.enemy.lastDefenseGain = undefined
      state.flags.wheelTime -= cost
      markUsed('card_18')
      return { ok: true, message: '逆流撤销了对手最近一次普通防御增益' }
    }
    if (action.kind === 'add_attack') {
      if (!hasEvo(state, 'card_18', 2, 'C')) return { ok: false, message: '尚未解锁续命' }
      if (state.flags.extraAttacksNormalUsed >= GLOBAL_CAPS.MAX_EXTRA_ATTACKS_NORMAL) {
        return { ok: false, message: '已达本场普通额外出招上限（3次）' }
      }
      const baseCost = hasEvo(state, 'card_18', 4, 'C') ? 60 : 80
      const cost = Math.round(baseCost * costMul)
      if (state.flags.wheelTime < cost) return { ok: false, message: `时光不足（需${cost}点）` }
      state.flags.wheelTime -= cost
      state.attacksLeft += 1
      state.flags.extraAttacksNormalUsed += 1
      markUsed('card_18')
      return { ok: true, message: '光阴续命：出招次数+1' }
    }
  }

  return { ok: false, message: '无效法宝操作' }
}

export function toggleDaoArt(state: BattleState, arm?: boolean): boolean {
  const next = arm ?? !state.flags.daoArtArmed
  if (next && !canActivateDaoArt(state)) return false
  state.flags.daoArtArmed = next
  return state.flags.daoArtArmed
}

/**
 * WF-003: 万法随心 (Dao Law) — Once per round, player may designate 1 enabled auxiliary card
 * to enter the current round's hand, occupying 1 real hand slot (respects MAX_HAND_SIZE,
 * deduplicates with natal/existing hand cards, rejects disabled/unowned cards, deterministic!).
 */
export function designateWanfaCard(
  state: BattleState,
  cardId: string,
): { ok: boolean; message: string } {
  if (state.status !== 'ongoing') return { ok: false, message: '战斗已结束' }
  const activeLaw = state.activeDaoLaw ?? state.flags.currentReincarnationLaw ?? null
  if (activeLaw !== '万法随心') {
    return { ok: false, message: '当前未激活大道法则「万法随心」' }
  }
  if (state.flags.wanfaUsedThisRound) {
    return { ok: false, message: '本轮已使用过万法随心指定手牌' }
  }
  const def = CARD_BY_ID[cardId]
  if (!def || def.category !== 'auxiliary' || !state.enabledAuxIds.includes(cardId)) {
    return { ok: false, message: '只能指定当前牌池已启用的辅助牌' }
  }

  // If already in hand (e.g., guaranteed natal draw), mark designated without duplicating
  if (state.hand.some(h => h.cardId === cardId && !h.isMirror)) {
    state.flags.wanfaDesignatedCardId = cardId
    state.flags.wanfaUsedThisRound = true
    return { ok: true, message: `「${def.name}」已在手牌中，万法随心本轮已生效` }
  }

  const newCard: HandCardInstance = {
    uid: `r${state.round}_wf_${cardId}`,
    cardId,
    isMirror: false,
    erodedPct: 0,
    locked: false,
    retained: false,
    refinedPct: 0,
    refinePersistent: false,
  }

  const cap = Math.min(GLOBAL_CAPS.MAX_HAND_SIZE, Math.max(1, state.flags.currentRoundHandSize))
  if (state.hand.length < cap) {
    state.hand.push(newCard)
  } else {
    let replaceIdx = -1
    for (let i = state.hand.length - 1; i >= 0; i--) {
      const h = state.hand[i]
      if (!h.locked && !h.retained && !h.isMirror && !state.natalAuxIds.includes(h.cardId)) {
        replaceIdx = i
        break
      }
    }
    if (replaceIdx < 0) {
      for (let i = state.hand.length - 1; i >= 0; i--) {
        if (!state.hand[i].locked) {
          replaceIdx = i
          break
        }
      }
    }
    if (replaceIdx < 0) {
      return { ok: false, message: '当前无可用手牌槽位可替换' }
    }
    state.hand[replaceIdx] = newCard
  }

  state.flags.wanfaDesignatedCardId = cardId
  state.flags.wanfaUsedThisRound = true
  return { ok: true, message: `万法随心：已将「${def.name}」纳入本轮手牌` }
}

export const STRIKE_INTENSITY_CONFIG = {
  /** Baseline multiplier relative to realm base P (initialPlayerP * baselineMult, min 85 at Qi Refining L1) */
  baselineMult: 5.6,
  /** Tier 2 (强力一击) threshold ratio relative to realm baseline damage (~123 at 炼气一层) */
  strongRatio: 1.45,
  /** Tier 3 (高爆发) threshold ratio relative to realm baseline damage (~200 at 炼气一层) */
  burstRatio: 2.35,
} as const

export function getStrikeIntensityTier(cumulativeDamage: number, baselineDamage: number): 1 | 2 | 3 {
  const base = Math.max(85, baselineDamage)
  if (cumulativeDamage >= base * STRIKE_INTENSITY_CONFIG.burstRatio) return 3
  if (cumulativeDamage >= base * STRIKE_INTENSITY_CONFIG.strongRatio) return 2
  return 1
}

function getCardChoreoReason(
  cardId: string,
  strikeIndex: number,
  matchedSteps: { label: string; detail: string }[],
): { reason?: string; isConditional?: boolean } {
  const joined = matchedSteps.map(s => `${s.label} ${s.detail}`).join(' ')
  switch (cardId) {
    case 'card_31':
      return strikeIndex % 2 === 1
        ? { reason: '涨潮触发', isConditional: true }
        : { reason: '退潮触发', isConditional: true }
    case 'card_24':
      return { reason: '种下灵种', isConditional: true }
    case 'card_32':
      return { reason: '同出增幅', isConditional: true }
    case 'card_20':
      return { reason: '穿透减伤', isConditional: true }
    case 'card_40':
      return { reason: '压制敌防', isConditional: true }
    case 'card_29':
      return { reason: '出招聚灵', isConditional: false }
    case 'card_23':
      return { reason: '招式增幅', isConditional: true }
    case 'card_43':
      return { reason: '装备增幅', isConditional: true }
    case 'card_25':
      return { reason: '愈战愈强', isConditional: true }
    case 'card_26':
      return { reason: '缠绕破甲', isConditional: true }
    case 'card_27':
      return { reason: '五行聚势', isConditional: true }
    case 'card_30':
      return { reason: '映照他牌', isConditional: true }
    case 'card_33':
      return { reason: '随水化形', isConditional: true }
    case 'card_35':
      return { reason: '火势相助', isConditional: true }
    case 'card_36':
      return { reason: joined.includes('灵力') ? '耗灵爆发' : '余焰微燃', isConditional: true }
    case 'card_37':
      return { reason: '乘胜追击', isConditional: true }
    case 'card_38':
      return { reason: '焚元燃血', isConditional: true }
    case 'card_41':
      return { reason: '地脉释放', isConditional: true }
    case 'card_44':
      return { reason: '引雷破敌', isConditional: true }
    case 'card_45':
      return { reason: '御风免耗', isConditional: true }
    case 'card_46':
      return { reason: '太阴换倍率', isConditional: true }
    case 'card_47':
      return { reason: '纯阳净世', isConditional: true }
    case 'card_48':
      return { reason: '承接上招', isConditional: true }
    default:
      return {}
  }
}

/**
 * Executes ONE deterministic strike through the strict 10-phase V4 combat pipeline!
 */
export function executeStrike(
  state: BattleState,
  selectedUids: readonly string[],
): { state: BattleState; log: StrikeSettlementLog } {
  const validation = validateSelection(state, selectedUids)
  if (!validation.legal) {
    throw new Error(validation.reason ?? '非法出牌选择')
  }

  const rng = SeededRNG.fromState(state.rngState)
  const played = selectedUids.map(uid => state.hand.find(h => h.uid === uid)!)
  const playedIds = played.map(h => h.cardId)
  const law = state.activeDaoLaw ?? state.flags.currentReincarnationLaw ?? null

  const enemyHpBefore = state.enemy.hp
  const enemyShieldBefore = state.enemy.shield
  const qiBefore = state.qi

  const playerRealmTotal = (state.playerRealm - 1) * 9 + state.playerLayer
  const enemyRealmTotal = (state.enemy.realm - 1) * 9 + state.enemy.layer

  const ctx: StrikeContext = {
    state,
    played,
    playedIds,
    isDaoArt: false,
    daoArtCostPaid: 0,
    totalQiSpentThisStrike: 0,
    sanmeiPaidBase: false,
    sanmeiExtraBurned: 0,
    demonBurnedQi: 0,
    effectiveMaxPlay: validation.effectiveMaxPlay,
    actualPlayCount: played.length,
    freePlayUids: validation.freePlayUids,
    isSingleCard: played.length === 1,
    isFirstStrike: state.attacksDone === 0,
    isLastStrike: state.attacksLeft === 1,
    isSecondHalf: state.attacksDone >= Math.floor(state.maxAttacks / 2),
    enemyHpRatioBefore: state.enemy.maxHp > 0 ? state.enemy.hp / state.enemy.maxHp : 1,
    enemyHasShieldBefore: state.enemy.shield > 0,
    enemyRawReductionBefore: Math.max(
      0,
      Math.min(
        GLOBAL_CAPS.MAX_NORMAL_REDUCTION,
        state.enemy.baseReduction + state.enemy.growthReduction + state.enemy.tempReductionMod + state.enemy.exhaustedReduction,
      ),
    ),
    enemyRealmHigherSmall: Math.max(0, enemyRealmTotal - playerRealmTotal),
    enemyRealmHigherBig: state.enemy.realm > state.playerRealm,
    numericalResist: 0,
    immuneNumericalDebuff: false,
    cleansedCount: 0,
    resistedCount: 0,
    resistedPLoss: 0,
    isPureState: played.every(c => c.erodedPct === 0 && !c.locked),
    invertedElements: law === '五行颠倒',
    distinctFiveElements: [],
    playerBaseP: getPlayerBaseP(state.playerRealm, state.playerLayer, state.playerAscended, state.playerDaoLevel),
    equipRawP: 0,
    equipRawM: 0,
    equipRawR: 0,
    moveRawP: 0,
    moveRawM: 0,
    moveRawR: 0,
    auxContribs: [],
    totalP: 0,
    totalM: 1.0,
    totalR: 1.0,
    totalPPctBonus: 0,
    totalMPctBonus: 0,
    totalRPctBonus: 0,
    mFloor: 0,
    rFloor: 0,
    taiyinPLossRatio: 0,
    taiyinActualPLost: 0,
    fManualBonus: CARD_BY_ID[state.manualId]?.manualConfig?.finalDMul ?? 1.0,
    fManualMulExtra: 1.0,
    fCardBonus: 1.0,
    fCritMul: 1.0,
    fDaoArtMul: 1.0,
    fOppBonus: 1.0,
    fOppMulExtra: 1.0,
    critEnabled: false,
    critChance: 0,
    guaranteedCrit: false,
    critMultiplier: 1.8,
    isCrit: false,
    pierce: 0,
    ignoreRemainingReductionHalf: false,
    enemyReductionCap: GLOBAL_CAPS.MAX_NORMAL_REDUCTION,
    shieldShredPct: 0,
    shieldDamageBonusPct: 0,
    shieldBreakOverflowPct: 0,
    followUpRatios: [],
    qiGainFlat: 0,
    qiGainScalePct: 0,
    springQiProduced: 0,
    extraAttacksThisStrike: 0,
    consumeAttack: true,
    backlashOccurred: false,
    backlashEffectiveRatio: 0,
    fentianActualBacklashRatio: 0,
    masteryTriggered: new Set<string>(),
    steps: [],
  }

  // ==================== PHASE 1: Legality & Voluntary Costs ====================
  // 1a. Dao Art activation & cost deduction (with 聚灵葫芦仙C auto-supplement)
  if (state.flags.daoArtArmed && canActivateDaoArt(state)) {
    const cost = getDaoArtCost(state)
    let fromQi = Math.min(state.qi, cost)
    let fromGourd = cost - fromQi
    state.qi -= fromQi
    if (fromGourd > 0) state.flags.gourdStoredQi = Math.max(0, state.flags.gourdStoredQi - fromGourd)
    ctx.isDaoArt = true
    ctx.daoArtCostPaid = cost
    ctx.totalQiSpentThisStrike += cost
    state.flags.daoArtArmed = false
    ctx.steps.push({
      phase: 'legality_cost',
      label: CARD_BY_ID[state.manualId]?.manualConfig?.daoArtName ?? '神通',
      detail: `消耗${cost}点灵力发动本命神通`,
      sourceCardId: state.manualId,
    })
  } else {
    state.flags.daoArtArmed = false
  }

  // 1b. 三昧真火 (card_36) qi cost & voluntary burn
  const h36 = played.find(h => h.cardId === 'card_36' && !h.isMirror)
  if (h36) {
    const noCost = law === '灵力无尽' || (ctx.isDaoArt && hasEvo(state, 'card_36', 2, 'C', h36))
    let baseCost = hasAwakening(state, 'card_36', h36) ? 15 : 20
    if (hasEvo(state, 'card_36', 1, 'A', h36)) baseCost -= 5
    if (hasEvo(state, 'card_36', 3, 'A', h36)) baseCost -= 5
    if (isTreasureEquipped(state, 'card_14') && hasEvo(state, 'card_14', 1, 'C')) baseCost = Math.round(baseCost * 0.9)
    baseCost = Math.max(0, baseCost)

    if (noCost) {
      ctx.sanmeiPaidBase = true
    } else if (state.qi >= baseCost) {
      state.qi -= baseCost
      ctx.sanmeiPaidBase = true
      ctx.totalQiSpentThisStrike += baseCost
      // 聚灵葫芦 天C: 消耗灵力的辅助牌返还20%实际消耗
      if (isTreasureEquipped(state, 'card_14') && hasEvo(state, 'card_14', 3, 'C') && baseCost > 0) {
        ctx.qiGainFlat += Math.round(baseCost * 0.2)
      }
    }
    if (state.flags.sanmeiBurnQi && state.qi > 0 && (hasEvo(state, 'card_36', 1, 'B', h36) || hasEvo(state, 'card_36', 3, 'B', h36))) {
      const cap = (hasEvo(state, 'card_36', 1, 'B', h36) ? 10 : 0) + (hasEvo(state, 'card_36', 3, 'B', h36) ? 20 : 0)
      const burn = Math.min(state.qi, Math.max(10, cap))
      state.qi -= burn
      ctx.sanmeiExtraBurned = burn
      ctx.totalQiSpentThisStrike += burn
    }
  }

  // 1c. 天魔仙C 焚灵成魔 voluntary switch (V4 ruling: per-battle once, max 20 qi counted)
  if (
    state.manualId === 'card_05' &&
    state.flags.demonBurnAllQi &&
    !state.flags.demonBurnAllQiUsed &&
    hasEvo(state, 'card_05', 5, 'C') &&
    state.qi > 0
  ) {
    ctx.demonBurnedQi = state.qi
    ctx.totalQiSpentThisStrike += state.qi
    state.qi = 0
    state.flags.demonBurnAllQiUsed = true
    state.flags.demonBurnAllQi = false
  }

  // ==================== PHASE 2: Status Cleanse / Resistance / Element ====================
  applyFixedCleanseAndResist(ctx)
  applyAuxCleanseAndResist(ctx)

  // Evaluate resonances (also resolves 上善若水 optimal element!)
  const mirrorCanResonate = isTreasureEquipped(state, 'card_15') && hasEvo(state, 'card_15', 2, 'A')
  const resInputs = played.map(h => ({
    uid: h.uid,
    cardId: h.cardId,
    element: h.overrideElement ?? CARD_BY_ID[h.cardId]?.element ?? '无',
    eligible: !h.isMirror || mirrorCanResonate,
    isShangshan: h.cardId === 'card_33' && !h.isMirror,
  }))

  let sameScale = 0
  let genScale = 0
  let allResScale = 0
  let metalSameScale = 0
  let woodFireGenScale = 0
  let fireSameScale = 0
  let shangshanResScale = 0

  if (state.manualId === 'card_02') {
    if (hasEvo(state, 'card_02', 1, 'C')) genScale += 0.25
    if (hasEvo(state, 'card_02', 2, 'C')) sameScale += 0.30
    if (hasEvo(state, 'card_02', 4, 'C')) genScale += 0.50
    if (ctx.isDaoArt) allResScale += 0.40 // 万象归一神通
  }
  if (state.equipmentId === 'card_09' && !state.useBodyAsWeapon) {
    if (hasEvo(state, 'card_09', 1, 'A')) allResScale += 0.20
    if (hasEvo(state, 'card_09', 3, 'A')) allResScale += 0.30
    if (hasEvo(state, 'card_09', 5, 'A')) allResScale += 1.00
  }
  if (state.moveId === 'card_13') {
    if (hasEvo(state, 'card_13', 1, 'A')) sameScale += 0.30
    if (hasEvo(state, 'card_13', 3, 'A')) sameScale += 0.50
    if (hasEvo(state, 'card_13', 5, 'A')) sameScale += 1.00
    if (hasEvo(state, 'card_13', 1, 'B')) genScale += 0.30
    if (hasEvo(state, 'card_13', 3, 'B')) genScale += 0.50
    if (hasEvo(state, 'card_13', 5, 'B')) genScale += 1.00
  }
  const h22 = played.find(h => h.cardId === 'card_22' && !h.isMirror)
  if (h22) {
    if (hasEvo(state, 'card_22', 3, 'A', h22)) metalSameScale += 0.50
    if (hasEvo(state, 'card_22', 5, 'A', h22)) metalSameScale += 1.00
  }
  const h27 = played.find(h => h.cardId === 'card_27' && !h.isMirror)
  if (h27) {
    if (hasEvo(state, 'card_27', 2, 'B', h27)) genScale += 0.30
    if (hasEvo(state, 'card_27', 4, 'B', h27)) genScale += 0.50
  }
  const h33 = played.find(h => h.cardId === 'card_33' && !h.isMirror)
  if (h33) {
    if (hasEvo(state, 'card_33', 1, 'B', h33)) shangshanResScale += 0.30
    if (hasEvo(state, 'card_33', 3, 'B', h33)) shangshanResScale += 0.50
    if (hasEvo(state, 'card_33', 5, 'B', h33)) shangshanResScale += 1.00
  }
  const h35 = played.find(h => h.cardId === 'card_35' && !h.isMirror)
  if (h35) {
    if (hasEvo(state, 'card_35', 3, 'A', h35)) fireSameScale += 0.50
    if (hasEvo(state, 'card_35', 4, 'B', h35)) woodFireGenScale += 1.00
  }

  let globalResMul = 1.0
  if (state.activeZaoHua.includes('五行灵果')) globalResMul *= 2.0
  if (law === '五行混沌') globalResMul *= 3.0
  if (state.activeDestiny === '天地同契') globalResMul *= 2.0

  const resResult = evaluateResonances(resInputs, {
    inverted: ctx.invertedElements,
    boundlessSame: law === '五行无界',
    rareSpecialResonance: state.manualId === 'card_02' && hasEvo(state, 'card_02', 3, 'C'),
    sameScaleBonus: sameScale,
    genScaleBonus: genScale,
    allResScaleBonus: allResScale,
    metalSameScaleBonus: metalSameScale,
    woodFireGenScaleBonus: woodFireGenScale,
    fireSameScaleBonus: fireSameScale,
    shangshanResScaleBonus: shangshanResScale,
    globalResMultiplier: globalResMul,
    equippedTreasureCount: areTreasuresAllowed(state) ? state.treasureIds.length : 0,
    enableArtificerTreasureRes: state.manualId === 'card_04' && hasEvo(state, 'card_04', 1, 'C'),
    artificerTreasureResScale: state.manualId === 'card_04' && hasEvo(state, 'card_04', 3, 'C') ? 0.50 : 0,
  })
  ctx.resonanceResult = resResult
  ctx.shangshanElement = resResult.shangshanResolvedElement

  // Distinct ordinary 5 elements among played cards
  const distinctSet = new Set<FiveElement>()
  for (const h of played) {
    let el = h.overrideElement ?? CARD_BY_ID[h.cardId]?.element ?? '无'
    if (h.cardId === 'card_33' && ctx.shangshanElement && hasEvo(state, 'card_33', 5, 'A', h)) {
      el = ctx.shangshanElement
    }
    if (isFiveElement(el)) distinctSet.add(el)
  }
  ctx.distinctFiveElements = Array.from(distinctSet)

  // ==================== PHASE 3: Raw Base Values ====================
  const manualBasePMul = CARD_BY_ID[state.manualId]?.manualConfig?.basePMul ?? 1.0
  let playerPMul = manualBasePMul
  if (state.manualId === 'card_03') {
    let pAdd = 0
    if (hasEvo(state, 'card_03', 1, 'A')) pAdd += 0.20
    if (hasEvo(state, 'card_03', 4, 'A')) pAdd += 0.40
    if (hasEvo(state, 'card_03', 5, 'A')) pAdd += 1.00
    playerPMul *= 1 + pAdd
  }
  if (state.activeZaoHua.includes('龙血菩提')) playerPMul *= 1.5
  const initialPlayerP = ctx.playerBaseP * playerPMul
  ctx.totalP += initialPlayerP
  ctx.steps.push({
    phase: 'raw_values',
    label: '人物基础威力',
    detail: `境界基准×功法系数 P+${Math.round(initialPlayerP)}`,
    deltaP: initialPlayerP,
  })

  applyFixedRawValues(ctx)
  applyAuxRawValues(ctx)

  // Apply resonance R bonus
  if (resResult.totalFinalR > 0) {
    ctx.totalR += resResult.totalFinalR
    ctx.steps.push({
      phase: 'condition_crit',
      label: resResult.groups.map(g => g.name).join(' · '),
      detail: `五行共鸣 R+${resResult.totalFinalR.toFixed(2)}`,
      deltaR: resResult.totalFinalR,
    })
  }

  // ==================== PHASE 4 & 5: Conditions, Crit Roll & Snapshot Conversions ====================
  applyAuxSnapshotAndCritSetup(ctx)

  // Roll crit deterministically BEFORE crit-dependent P/R/pierce bonuses!
  if (ctx.critEnabled) {
    ctx.isCrit = ctx.guaranteedCrit || rng.chance(ctx.critChance)
    if (ctx.isCrit) {
      ctx.fCritMul = ctx.critMultiplier
      ctx.steps.push({
        phase: 'condition_crit',
        label: '九霄天罚·暴击',
        detail: `触发暴击 ×${ctx.critMultiplier.toFixed(2)}`,
        deltaF: ctx.critMultiplier,
        sourceCardId: 'card_44',
      })
    }
  }

  applyFixedScalingAndFZones(ctx)
  applyAuxFloorsFAndDefense(ctx)

  // ==================== PHASE 6: Percentage Scaling, Floors, Enemy Disrupts & Voluntary Costs ====================
  ctx.totalP *= 1 + ctx.totalPPctBonus
  ctx.totalM *= 1 + ctx.totalMPctBonus
  ctx.totalR *= 1 + ctx.totalRPctBonus

  // Enemy 天魔威压: 前两轮玩家总P×0.8 (subject to numerical resistance)
  if (state.round <= 2 && state.enemy.traits.includes('天魔威压') && !state.enemy.sealedTraits['天魔威压']) {
    const resistFrac = ctx.immuneNumericalDebuff ? 1 : Math.min(1, ctx.numericalResist)
    const effPen = 0.20 * (1 - resistFrac)
    if (0.20 - effPen > 0) {
      ctx.resistedCount++
      ctx.resistedPLoss += ctx.totalP * (0.20 - effPen)
    }
    ctx.totalP *= 1 - effPen
  }
  // Enemy 独剑争锋: 使用3张及以上牌时，玩家M降低15% (subject to numerical resistance)
  if (ctx.actualPlayCount >= 3 && state.enemy.traits.includes('独剑争锋') && !state.enemy.sealedTraits['独剑争锋']) {
    const resistFrac = ctx.immuneNumericalDebuff ? 1 : Math.min(1, ctx.numericalResist)
    const effPen = 0.15 * (1 - resistFrac)
    if (0.15 - effPen > 0) ctx.resistedCount++
    ctx.totalM *= 1 - effPen
  }

  // Apply 戊土灵石 M/R floors BEFORE voluntary costs (voluntary costs can NEVER be negated by floors!)
  const h39 = played.find(h => h.cardId === 'card_39' && !h.isMirror)
  if (ctx.mFloor > 0 && ctx.totalM < ctx.mFloor) {
    ctx.totalM = ctx.mFloor
    if (h39 && hasEvo(state, 'card_39', 4, 'B', h39)) ctx.totalP += 200
  }
  if (ctx.rFloor > 0 && ctx.totalR < ctx.rFloor) {
    ctx.totalR = ctx.rFloor
    if (h39 && hasEvo(state, 'card_39', 4, 'C', h39)) ctx.totalP += 200
  }

  // Voluntary cost 1: 太阴真意 P loss (cannot be cancelled by floor or resist!)
  if (ctx.taiyinPLossRatio > 0) {
    ctx.totalP *= 1 - ctx.taiyinPLossRatio
  }

  // Voluntary cost 2: 魔修基础反噬 (nextStrikeBacklashPPct = 0.10, reduced 25% by 玄B, first converted to positive by 圣B)
  if (state.flags.nextStrikeBacklashPPct > 0) {
    let ratio = state.flags.nextStrikeBacklashPPct
    state.flags.nextStrikeBacklashPPct = 0
    if (state.manualId === 'card_05' && hasEvo(state, 'card_05', 1, 'B')) ratio *= 0.75
    if (state.manualId === 'card_05' && hasEvo(state, 'card_05', 4, 'B') && !state.flags.demonFirstBacklashConverted) {
      state.flags.demonFirstBacklashConverted = true
      ctx.totalP *= 1 + ratio
      ctx.steps.push({ phase: 'percent_floor_cost', label: '天魔圣B', detail: `首次反噬转化为 P+${Math.round(ratio * 100)}%`, sourceCardId: 'card_05' })
    } else {
      ctx.totalP *= 1 - ratio
      ctx.backlashOccurred = true
      ctx.backlashEffectiveRatio = ratio
      if (state.manualId === 'card_05' && hasAwakening(state, 'card_05')) ctx.totalM += 0.2
      ctx.steps.push({ phase: 'percent_floor_cost', label: '魔修反噬', detail: `承受反噬 P-${Math.round(ratio * 100)}%`, sourceCardId: 'card_05' })
    }
  }

  // ==================== PHASE 7: Independent F Multiplier (5 Zones) ====================
  // Opportunities & Dao Laws in fOpp zone
  if (ctx.isFirstStrike && state.activeZaoHua.includes('紫气东来')) ctx.fOppMulExtra *= 2.0
  if (ctx.isFirstStrike && state.activeDestiny === '天道垂青') ctx.fOppMulExtra *= 2.0
  if (law === '生死一线') ctx.fOppMulExtra *= 2.5
  if (law === '天魔灌顶') ctx.fOppMulExtra *= 3.0
  if (law === '破釜沉舟') ctx.fOppMulExtra *= ctx.isLastStrike ? 10.0 : 0.5
  // Enemy 魔功反噬: 偶数出招轮受伤×1.3
  if ((state.attacksDone + 1) % 2 === 0 && state.enemy.traits.includes('魔功反噬') && !state.enemy.sealedTraits['魔功反噬']) {
    ctx.fOppMulExtra *= 1.3
  }

  // Voluntary cost 3: 焚天印 previous-round final damage penalty
  let fentianPenaltyFactor = 1.0
  if (state.flags.nextStrikeFentianPenalty > 0) {
    const pen = Math.min(GLOBAL_CAPS.MAX_BACKLASH_PENALTY, state.flags.nextStrikeFentianPenalty)
    state.flags.nextStrikeFentianPenalty = 0
    fentianPenaltyFactor = 1 - pen
    state.flags.fentianTriggeredLastRound = true
    ctx.backlashOccurred = true
    ctx.backlashEffectiveRatio = Math.max(ctx.backlashEffectiveRatio, pen)
    // 焚天印天B: 本牌反噬生效时额外获得20点灵力
    if (state.cards['card_38'] && hasEvo(state, 'card_38', 3, 'B')) ctx.qiGainFlat += 20
    ctx.steps.push({ phase: 'independent_f', label: '焚天反噬', detail: `透支代价 最终伤害-${Math.round(pen * 100)}%`, sourceCardId: 'card_38' })
  }

  const fManual = Math.max(0.1, ctx.fManualBonus) * ctx.fManualMulExtra
  const fCard = Math.max(0.1, ctx.fCardBonus) * fentianPenaltyFactor
  const fCrit = ctx.fCritMul
  const fDaoArt = ctx.fDaoArtMul
  const fOpp = Math.max(0.1, ctx.fOppBonus) * ctx.fOppMulExtra
  const totalF = fManual * fCard * fCrit * fDaoArt * fOpp

  // ==================== PHASE 8: Defense, Pierce, Reduction Cap & Shield Shred ====================
  // Shield shred (破法金针地A/仙A, additive cap 80%)
  if (ctx.shieldShredPct > 0 && state.enemy.shield > 0) {
    const shred = Math.min(GLOBAL_CAPS.MAX_SHIELD_SHRED, ctx.shieldShredPct)
    const cut = Math.round(state.enemy.shield * shred)
    state.enemy.shield = Math.max(0, state.enemy.shield - cut)
    ctx.steps.push({ phase: 'reduction_shield', label: '破障削盾', detail: `出招前削除护盾 ${cut}`, sourceCardId: 'card_20' })
  }

  // Enemy weakness: 剑心破绽 (single card -> -10pp reduction)
  let rawRed = ctx.enemyRawReductionBefore
  if (ctx.isSingleCard && state.enemy.traits.includes('剑心破绽') && !state.enemy.sealedTraits['剑心破绽']) {
    rawRed = Math.max(0, rawRed - 0.10)
  }

  const cappedPierce = Math.min(GLOBAL_CAPS.MAX_NORMAL_PIERCE, ctx.pierce)
  let effRed = Math.max(0, rawRed - cappedPierce)
  if (ctx.ignoreRemainingReductionHalf) effRed *= 0.5
  // Spec L20859: 镇岳真诀减伤上限在普通穿透结算之后应用
  effRed = Math.max(0, Math.min(ctx.enemyReductionCap, effRed))

  const preReductionDamage = Math.max(1, ctx.totalP * ctx.totalM * ctx.totalR * totalF)
  let mainDamage = Math.max(1, Math.round(preReductionDamage * (1 - effRed)))

  // ==================== PHASE 9: Damage Application, Fixed Absorb, Shield & Follow-ups ====================
  // Enemy 金刚之躯 fixed absorb pool for this strike (3% maxHp shared with follow-ups)
  let fixedAbsorbLeft =
    state.enemy.traits.includes('金刚之躯') && !state.enemy.sealedTraits['金刚之躯']
      ? Math.round(state.enemy.maxHp * 0.03)
      : 0
  const hasUndyingCap =
    state.enemy.traits.includes('不灭道体') && !state.enemy.sealedTraits['不灭道体']
  const undyingThreshold = Math.round(state.enemy.maxHp * 0.40)

  const applyDamagePacket = (
    rawAmt: number,
  ): {
    finalDmg: number
    appliedDmg: number
    shieldAbs: number
    hpDmg: number
    overflowDmg: number
    brokeShield: boolean
    fixedAbsorbed: number
    undyingCut: number
    hpBefore: number
    hpAfter: number
    shieldBefore: number
    shieldAfter: number
  } => {
    const hpBefore = state.enemy.hp
    const shieldBefore = state.enemy.shield
    let amt = Math.max(0, Math.round(rawAmt))
    let fixedAbsorbed = 0
    if (fixedAbsorbLeft > 0) {
      fixedAbsorbed = Math.min(amt, fixedAbsorbLeft)
      amt -= fixedAbsorbed
      fixedAbsorbLeft -= fixedAbsorbed
    }
    let undyingCut = 0
    if (hasUndyingCap && amt > undyingThreshold) {
      const capped = undyingThreshold + Math.round((amt - undyingThreshold) * 0.5)
      undyingCut = amt - capped
      amt = capped
    }
    let shieldAbs = 0
    let hpDmg = 0
    let finalDmg = 0
    let overflowDmg = 0
    let brokeShield = false
    if (state.enemy.shield > 0 && amt > 0) {
      const shieldMul = 1 + ctx.shieldDamageBonusPct
      const effShieldDmg = Math.round(amt * shieldMul)
      if (effShieldDmg >= state.enemy.shield) {
        shieldAbs = state.enemy.shield
        const usedRaw = Math.ceil(state.enemy.shield / shieldMul)
        state.enemy.shield = 0
        brokeShield = true
        let rem = Math.max(0, amt - usedRaw)
        if (ctx.shieldBreakOverflowPct > 0) rem = Math.round(rem * (1 + ctx.shieldBreakOverflowPct))
        hpDmg = Math.min(state.enemy.hp, rem)
        state.enemy.hp = Math.max(0, state.enemy.hp - hpDmg)
        finalDmg = shieldAbs + rem
        overflowDmg = Math.max(0, rem - hpDmg)
      } else {
        shieldAbs = effShieldDmg
        state.enemy.shield -= effShieldDmg
        finalDmg = effShieldDmg
      }
    } else if (amt > 0) {
      hpDmg = Math.min(state.enemy.hp, amt)
      state.enemy.hp = Math.max(0, state.enemy.hp - hpDmg)
      finalDmg = amt
      overflowDmg = Math.max(0, amt - hpDmg)
    }
    return {
      finalDmg,
      appliedDmg: shieldAbs + hpDmg,
      shieldAbs,
      hpDmg,
      overflowDmg,
      brokeShield,
      fixedAbsorbed,
      undyingCut,
      hpBefore,
      hpAfter: state.enemy.hp,
      shieldBefore,
      shieldAfter: state.enemy.shield,
    }
  }

  const mainRes = applyDamagePacket(mainDamage)
  let shieldBrokenThisStrike = mainRes.brokeShield
  let totalStrikeDamage = mainRes.finalDmg
  let totalOverflowDamage = mainRes.overflowDmg

  const hitSegments: {
    label: string
    damage: number
    hpBefore: number
    hpAfter: number
    shieldBefore: number
    shieldAfter: number
    killed: boolean
  }[] = [
    {
      label: '主击命中',
      damage: mainRes.finalDmg,
      hpBefore: mainRes.hpBefore,
      hpAfter: mainRes.hpAfter,
      shieldBefore: mainRes.shieldBefore,
      shieldAfter: mainRes.shieldAfter,
      killed: mainRes.hpAfter <= 0,
    },
  ]

  // Follow-ups (惊鸿式): no attack cost, no qi gain, no recursive triggers, stops immediately if enemy dies!
  const followUps: FollowUpHit[] = []
  for (const fu of ctx.followUpRatios) {
    if (state.enemy.hp <= 0) break
    const fuRaw = Math.max(1, Math.round(mainDamage * fu.ratio))
    const fuRes = applyDamagePacket(fuRaw)
    if (fuRes.brokeShield) shieldBrokenThisStrike = true
    totalStrikeDamage += fuRes.finalDmg
    totalOverflowDamage += fuRes.overflowDmg
    followUps.push({
      label: fu.label,
      ratio: fu.ratio,
      damage: fuRes.finalDmg,
      shieldAbsorbed: fuRes.shieldAbs,
      hpDamage: fuRes.hpDmg,
      killed: state.enemy.hp <= 0,
    })
    hitSegments.push({
      label: fu.label,
      damage: fuRes.finalDmg,
      hpBefore: fuRes.hpBefore,
      hpAfter: fuRes.hpAfter,
      shieldBefore: fuRes.shieldBefore,
      shieldAfter: fuRes.shieldAfter,
      killed: fuRes.hpAfter <= 0,
    })
  }

  state.totalDamageDealt += totalStrikeDamage
  if (totalStrikeDamage > state.peakStrikeDamage) state.peakStrikeDamage = totalStrikeDamage

  // ==================== PHASE 10: Victory / Defeat / Post-Strike State Update ====================
  // Update play counts & record mastery
  for (const h of played) {
    if (!h.isMirror) {
      state.flags.cardsPlayedCount[h.cardId] = (state.flags.cardsPlayedCount[h.cardId] ?? 0) + 1
    }
  }

  // 天命·岁月赠礼: 首次正常出招不消耗次数（计入普通额外次数上限）
  if (
    ctx.isFirstStrike &&
    state.activeDestiny === '岁月赠礼' &&
    ctx.consumeAttack &&
    state.flags.extraAttacksNormalUsed < GLOBAL_CAPS.MAX_EXTRA_ATTACKS_NORMAL
  ) {
    state.flags.extraAttacksNormalUsed += 1
    ctx.consumeAttack = false
  }

  applyFixedPostStrike(ctx, mainDamage, shieldBrokenThisStrike)
  applyAuxPostStrike(ctx)

  // Flush mastery triggers (once per card per strike!)
  for (const cid of ctx.masteryTriggered) {
    state.flags.masteryGains[cid] = (state.flags.masteryGains[cid] ?? 0) + 1
  }

  // Qi charging (+25 base + flat bonuses; 灵力封禁 reduces by 30%; overflow -> 聚灵葫芦 / 幡圣B / 玄水灵泉B)
  let rawQiGain = 25 + ctx.qiGainFlat + (state.activeZaoHua.includes('星辰垂照') ? 15 : 0)
  if (state.enemy.traits.includes('灵力封禁') && !state.enemy.sealedTraits['灵力封禁']) {
    const resistFrac = ctx.immuneNumericalDebuff ? 1 : Math.min(1, ctx.numericalResist)
    rawQiGain = Math.round(rawQiGain * (1 - 0.30 * (1 - resistFrac)))
  }
  const qiSum = state.qi + rawQiGain
  const overflowQi = Math.max(0, qiSum - 100)
  state.qi = Math.min(100, qiSum)

  if (overflowQi > 0) {
    // 聚灵葫芦灵品觉醒: 自动储存100%溢出灵力
    if (isTreasureEquipped(state, 'card_14') && hasAwakening(state, 'card_14')) {
      state.flags.gourdStoredQi = Math.min(state.flags.gourdMaxStorage, state.flags.gourdStoredQi + overflowQi)
    } else if (isTreasureWanBaoWeakened(state, 'card_14')) {
      state.flags.gourdStoredQi = Math.min(state.flags.gourdMaxStorage, state.flags.gourdStoredQi + Math.round(overflowQi * 0.25))
    }
    // 幡圣B: 每点溢出能量转化为3点下轮P
    if (state.equipmentId === 'card_09' && !state.useBodyAsWeapon && hasEvo(state, 'card_09', 4, 'B')) {
      state.flags.nextStrikeBonusP += overflowQi * 3
    }
    // 玄水灵泉 B路线 overflow conversions
    const h29 = played.find(h => h.cardId === 'card_29' && !h.isMirror)
    if (h29) {
      if (hasEvo(state, 'card_29', 1, 'B', h29)) state.flags.nextStrikeBonusP += overflowQi * 5
      if (hasEvo(state, 'card_29', 3, 'B', h29)) state.flags.nextStrikeBonusP += overflowQi * 10
      if (hasEvo(state, 'card_29', 2, 'B', h29) && overflowQi >= 10) state.flags.nextStrikeBonusM += 0.3
      if (hasEvo(state, 'card_29', 4, 'B', h29) && overflowQi >= 20) state.flags.nextStrikeBonusR += 0.5
      if (hasEvo(state, 'card_29', 5, 'B', h29)) state.flags.nextStrikeBonusFPct += Math.min(1.0, overflowQi * 0.01)
    }
  }

  // Update attack counters
  state.attacksDone += 1
  if (ctx.consumeAttack) state.attacksLeft = Math.max(0, state.attacksLeft - 1)

  // Enemy post-strike traits (only if enemy survived!)
  let victory = state.enemy.hp <= 0
  let defeat = false
  let destinySaved: string | undefined

  if (!victory) {
    // Decrement temp reduction mods & sealed trait timers
    state.enemy.tempReductionMod = 0
    for (const [t, rem] of Object.entries(state.enemy.sealedTraits)) {
      if (rem > 0) {
        if (rem <= 1) delete state.enemy.sealedTraits[t]
        else state.enemy.sealedTraits[t] = rem - 1
      }
    }
    if (state.enemy.zhenyueSuppressRounds > 0) state.enemy.zhenyueSuppressRounds -= 1

    // 器灵反噬: 护盾被击破时，下一轮减伤-15个百分点
    if (shieldBrokenThisStrike && state.enemy.traits.includes('器灵反噬')) {
      state.enemy.tempReductionMod -= 0.15
    }
    // 气血衰竭: 第3次出招后持续减伤-15个百分点
    if (state.attacksDone >= 3 && state.enemy.traits.includes('气血衰竭')) {
      state.enemy.exhaustedReduction = -0.15
    }
    // 剑意渐盛: 每次出招后减伤+5pp (max 20pp)
    if (state.enemy.traits.includes('剑意渐盛') && !state.enemy.sealedTraits['剑意渐盛']) {
      if (!state.enemy.blockNextDefenseGrowth) {
        let gain = 0.05
        let sup = state.enemy.suppressNextReductionGain
        if (state.enemy.zhenyueSuppressRounds > 0) sup += state.enemy.zhenyueSuppressPct
        if (state.enemy.entangleStacks > 0 && state.cards['card_26'] && hasEvo(state, 'card_26', 3, 'B')) {
          sup += state.enemy.entangleStacks * 0.05
          if (state.enemy.entangleStacks >= 5 && hasEvo(state, 'card_26', 5, 'B')) sup += 0.50
        }
        if (isTreasureEquipped(state, 'card_16')) {
          const eff16 = getEffectiveCardState(state, 'card_16')
          sup += 0.10 + 0.003 * (eff16.level - 1)
          if (hasEvo(state, 'card_16', 1, 'B')) sup += 0.20
          if (hasEvo(state, 'card_16', 5, 'B')) sup += 0.80
        }
        sup = Math.min(GLOBAL_CAPS.MAX_DEBUFF_SUPPRESS, sup)
        gain *= 1 - sup
        state.enemy.suppressNextReductionGain = 0
        const prev = state.enemy.growthReduction
        state.enemy.growthReduction = Math.min(0.20, state.enemy.growthReduction + gain)
        state.enemy.lastDefenseGain = { kind: 'reduction', amount: state.enemy.growthReduction - prev }
      } else {
        state.enemy.blockNextDefenseGrowth = false
      }
    }
    // 生生不息: 每轮结束恢复3%最大生命
    if (state.enemy.traits.includes('生生不息') && !state.enemy.sealedTraits['生生不息']) {
      let heal = state.enemy.maxHp * 0.03
      let sup = state.enemy.suppressNextHeal + (state.enemy.zhenyueSuppressRounds > 0 ? state.enemy.zhenyueHealSuppressPct : 0)
      if (state.enemy.entangleStacks > 0 && state.cards['card_26'] && hasEvo(state, 'card_26', 1, 'B')) {
        sup += state.enemy.entangleStacks * 0.05
      }
      if (isTreasureEquipped(state, 'card_16') && hasEvo(state, 'card_16', 2, 'B')) sup += 0.30
      sup = Math.min(GLOBAL_CAPS.MAX_DEBUFF_SUPPRESS, sup)
      state.enemy.suppressNextHeal = 0
      state.enemy.hp = Math.min(state.enemy.maxHp, state.enemy.hp + Math.round(heal * (1 - sup)))
    }
    // 逆命挣扎: 首次存活且HP低于20%时，下一轮减伤+20pp
    // (镇天塔圣B / 青藤缠丝圣B 达到5层缠绕: 敌人普通增益持续时间减少1轮 -> 直接抵消1轮持续性临时减伤!)
    const reduceEnemyBuffDur =
      (isTreasureEquipped(state, 'card_16') && hasEvo(state, 'card_16', 4, 'B')) ||
      (state.enemy.entangleStacks >= 5 && Boolean(state.cards['card_26']) && hasEvo(state, 'card_26', 4, 'B'))
    if (
      !state.enemy.desperationTriggered &&
      state.enemy.hp / state.enemy.maxHp < 0.20 &&
      state.enemy.traits.includes('逆命挣扎') &&
      !state.enemy.sealedTraits['逆命挣扎']
    ) {
      state.enemy.desperationTriggered = true
      if (!reduceEnemyBuffDur) {
        state.enemy.tempReductionMod += 0.20
      }
    }

    // Expire tempBuffs & save expired list for 长生真意 / 光阴轮
    const expired: typeof state.tempBuffs = []
    const unconsumed: typeof state.tempBuffs = []
    const kept: typeof state.tempBuffs = []
    for (const b of state.tempBuffs) {
      b.remainingRounds -= 1
      if (b.remainingRounds <= 0) expired.push({ ...b, remainingRounds: 1 })
      else {
        kept.push(b)
        unconsumed.push({ ...b })
      }
    }
    state.flags.lastRoundExpiredBuffs = expired
    state.flags.lastRoundUnconsumedBuffs = unconsumed
    state.tempBuffs = kept

    // Check attacksLeft == 0: Priority order per V4 spec:
    // 1. Normal extra attack triggers (光阴轮仙C, 九转仙B, 岁月回响仙C) — capped at 3 normal extra attacks
    // 2. Destiny continue-fight opportunities (回天一念, 向死而生, 涅槃重生, 逆转乾坤) — independent cap 2, once per battle
    if (state.attacksLeft <= 0) {
      // 1a. 光阴轮 仙C: 时光>=50消耗50增加1次出招
      if (
        isTreasureEquipped(state, 'card_18') &&
        hasEvo(state, 'card_18', 5, 'C') &&
        !state.flags.wheelLastChanceUsed &&
        state.flags.wheelTime >= 50 &&
        state.flags.extraAttacksNormalUsed < GLOBAL_CAPS.MAX_EXTRA_ATTACKS_NORMAL
      ) {
        state.flags.wheelTime -= 50
        state.flags.wheelLastChanceUsed = true
        state.flags.extraAttacksNormalUsed += 1
        state.attacksLeft += 1
        destinySaved = '光阴轮·续命（消耗50时光+1出招）'
      }
      // 1b. 九转玄功 仙B: 最后一招未取胜时额外出招2次（每场一次）
      else if (
        state.manualId === 'card_03' &&
        hasEvo(state, 'card_03', 5, 'B') &&
        !state.flags.bodyLastStandUsed &&
        state.flags.extraAttacksNormalUsed < GLOBAL_CAPS.MAX_EXTRA_ATTACKS_NORMAL
      ) {
        const grant = Math.min(2, GLOBAL_CAPS.MAX_EXTRA_ATTACKS_NORMAL - state.flags.extraAttacksNormalUsed)
        state.flags.bodyLastStandUsed = true
        state.flags.extraAttacksNormalUsed += grant
        state.attacksLeft += grant
        destinySaved = `九转不灭（额外+${grant}次出招）`
      }
      // 1c. 岁月回响 仙C: 本次使用了岁月回响且最后一招未击败，+1次出招
      else if (
        played.some(h => h.cardId === 'card_48' && !h.isMirror && hasEvo(state, 'card_48', 5, 'C', h)) &&
        !state.flags.echoLastChanceUsed &&
        state.flags.extraAttacksNormalUsed < GLOBAL_CAPS.MAX_EXTRA_ATTACKS_NORMAL
      ) {
        state.flags.echoLastChanceUsed = true
        state.flags.extraAttacksNormalUsed += 1
        state.attacksLeft += 1
        destinySaved = '岁月回响·逆时（额外+1次出招）'
      }
      // 2. 逆命续战机缘 (auto-trigger on lethal battles, or anytime when equipped in non-reincarnation)
      else if (state.activeProtect && !state.flags.destinyReviveUsed && state.isLethal) {
        if (state.activeProtect === '回天一念') {
          state.flags.destinyReviveUsed = true
          state.flags.destinyTriggered = true
          state.flags.extraAttacksDestinyUsed += 1
          state.attacksLeft += 1
          state.activeProtect = null
          destinySaved = '逆命机缘·回天一念（+1次出招）'
        } else if (state.activeProtect === '向死而生') {
          state.flags.destinyReviveUsed = true
          state.flags.destinyTriggered = true
          state.flags.extraAttacksDestinyUsed += 2
          state.attacksLeft += 2
          state.activeProtect = null
          destinySaved = '逆命机缘·向死而生（+2次出招并刷新手牌）'
        } else if (state.activeProtect === '涅槃重生') {
          state.flags.destinyReviveUsed = true
          state.flags.destinyTriggered = true
          state.flags.extraAttacksDestinyUsed += 2
          state.attacksLeft += 2
          state.qi = 100
          state.activeProtect = null
          destinySaved = '逆命机缘·涅槃重生（+2次出招、灵力全满、净化负面）'
        } else if (state.activeProtect === '逆转乾坤' && state.initialSnapshotJson && !state.flags.battleResetUsed) {
          const restored: BattleState = JSON.parse(state.initialSnapshotJson)
          Object.assign(state, restored)
          state.flags.battleResetUsed = true
          state.flags.destinyReviveUsed = true
          state.flags.destinyTriggered = true
          state.activeProtect = null
          destinySaved = '逆命机缘·逆转乾坤（重置本场战斗）'
        }
      }

      if (state.attacksLeft <= 0) {
        defeat = true
      }
    }
  }

  state.rngState = rng.state

  if (victory) {
    state.status = 'victory'
  } else if (defeat) {
    state.status = 'defeat'
  } else if (destinySaved !== '逆命机缘·逆转乾坤（重置本场战斗）') {
    // Advance to next round & draw fresh hand
    state.round += 1
    drawRoundHand(state)
  }

  // Build single-source-of-truth choreography timeline strictly from this settlement's real values
  // Uses exact unrounded math at every step so P × M × R × F × (1 - effRed) - absorb + followUps reconciles 100%!
  const choreographyEvents: StrikeChoreoEvent[] = []
  let runP = initialPlayerP
  let runM = 1.0
  let runR = 1.0
  let runF = 1.0
  let runRedFactor = 1.0
  const effMul = () => Number((runM * runR * runF * runRedFactor).toFixed(3))
  const curTotal = () => Math.max(1, Math.round(runP * runM * runR * runF * runRedFactor))
  const choreoInitP = Math.round(runP)
  const choreoInitMul = effMul()
  const choreoBaselineDamage = Math.max(85, Math.round(initialPlayerP * STRIKE_INTENSITY_CONFIG.baselineMult))
  let evIdx = 0

  // 1. Individual Fixed Slot Contributions (功法 / 装备 / 招式 / 法宝 light up from their own positions!)
  const fixedEntries: { cardId: string; sourceType: 'manual' | 'equipment' | 'move' | 'treasure'; slotTag: string }[] = [
    { cardId: state.manualId, sourceType: 'manual', slotTag: '功法加持' },
    ...(state.equipmentId && !state.useBodyAsWeapon
      ? [{ cardId: state.equipmentId, sourceType: 'equipment' as const, slotTag: '装备加持' }]
      : []),
    { cardId: state.moveId, sourceType: 'move', slotTag: '招式起手' },
    ...state.treasureIds.map(tid => ({ cardId: tid, sourceType: 'treasure' as const, slotTag: '法宝催动' })),
  ]

  for (const fe of fixedEntries) {
    let dp = 0
    let dm = 0
    let dr = 0
    for (const s of ctx.steps) {
      if (s.phase !== 'raw_values' || s.sourceCardId !== fe.cardId) continue
      dp += s.deltaP ?? 0
      dm += s.deltaM ?? 0
      dr += s.deltaR ?? 0
    }
    if (Math.round(dp) === 0 && Math.abs(dm) < 0.005 && Math.abs(dr) < 0.005) continue
    const pBefore = Math.round(runP)
    const mBefore = Number(runM.toFixed(2))
    const rBefore = Number(runR.toFixed(2))
    const fCur = Number(runF.toFixed(2))
    const redCur = Math.round((1 - runRedFactor) * 100)
    const mulBefore = effMul()
    const totalBefore = curTotal()
    runP += dp
    runM += dm
    runR += dr
    const pAfter = Math.round(runP)
    const mAfter = Number(runM.toFixed(2))
    const rAfter = Number(runR.toFixed(2))
    const mulAfter = effMul()
    const totalAfter = curTotal()
    const parts: string[] = []
    if (Math.round(dp) !== 0) parts.push(`威力 ${dp > 0 ? '+' : ''}${Math.round(dp)}`)
    if (Math.abs(dm) >= 0.005) parts.push(`倍率 ${dm > 0 ? '+' : ''}${dm.toFixed(2)}`)
    if (Math.abs(dr) >= 0.005) parts.push(`共鸣 ${dr > 0 ? '+' : ''}${dr.toFixed(2)}`)
    const pChanged = pAfter !== pBefore
    const mChanged = Math.abs(mAfter - mBefore) >= 0.005
    const rChanged = Math.abs(rAfter - rBefore) >= 0.005
    const flyValue = rChanged && !pChanged && !mChanged
      ? `${dr >= 0 ? '+' : ''}${dr.toFixed(2)}`
      : mChanged && !pChanged
        ? `${dm >= 0 ? '+' : ''}${dm.toFixed(2)}`
        : `${dp >= 0 ? '+' : ''}${Math.round(dp)}`
    const flyTone = rChanged && !pChanged && !mChanged ? 'res' : mChanged && !pChanged ? 'mul' : 'power'
    const affected =
      (pChanged && (mChanged || rChanged)) || (mChanged && rChanged)
        ? 'both'
        : rChanged
          ? 'r'
          : mChanged
            ? 'mul'
            : pChanged
              ? 'p'
              : 'none'
    choreographyEvents.push({
      id: `ce_${evIdx++}`,
      kind: 'fixed',
      sourceType: fe.sourceType,
      category: 'gear',
      categoryLabel: '固定装备',
      sourceLabel: CARD_BY_ID[fe.cardId]?.name ?? fe.slotTag,
      sourceCardId: fe.cardId,
      deltaText: parts.join(' · '),
      reason: fe.slotTag,
      flyValue,
      flyTone,
      affected,
      pBefore,
      pAfter,
      mBefore,
      mAfter,
      rBefore,
      rAfter,
      fBefore: fCur,
      fAfter: fCur,
      redBefore: redCur,
      redAfter: redCur,
      mulBefore,
      mulAfter,
      totalBefore,
      totalAfter,
    })
  }

  // 2. Played hand cards strictly in actual played order
  for (const h of played) {
    const cardName = CARD_BY_ID[h.cardId]?.name ?? h.cardId
    const matched = ctx.steps.filter(s => s.sourceCardId === h.cardId && s.phase !== 'independent_f' && s.label !== '九霄天罚·暴击')
    let dp = 0
    let dm = 0
    let dr = 0
    let fallbackDetail = ''
    for (const s of matched) {
      if (typeof s.deltaP === 'number') dp += s.deltaP
      if (typeof s.deltaM === 'number') dm += s.deltaM
      if (typeof s.deltaR === 'number') dr += s.deltaR
      if (!fallbackDetail && s.detail) fallbackDetail = s.detail
    }
    const pBefore = Math.round(runP)
    const mBefore = Number(runM.toFixed(2))
    const rBefore = Number(runR.toFixed(2))
    const fCur = Number(runF.toFixed(2))
    const redCur = Math.round((1 - runRedFactor) * 100)
    const mulBefore = effMul()
    const totalBefore = curTotal()
    runP += dp
    runM += dm
    runR += dr
    const pAfter = Math.round(runP)
    const mAfter = Number(runM.toFixed(2))
    const rAfter = Number(runR.toFixed(2))
    const mulAfter = effMul()
    const totalAfter = curTotal()

    const parts: string[] = []
    if (Math.round(dp) !== 0) parts.push(`威力 ${dp > 0 ? '+' : ''}${Math.round(dp)}`)
    if (Math.abs(dm) >= 0.005) parts.push(`倍率 ${dm > 0 ? '+' : ''}${dm.toFixed(2)}`)
    if (Math.abs(dr) >= 0.005) parts.push(`共鸣 ${dr > 0 ? '+' : ''}${dr.toFixed(2)}`)
    const deltaText =
      parts.length > 0
        ? parts.join(' · ')
        : fallbackDetail
          ? fallbackDetail.slice(0, 14)
          : (CARD_BY_ID[h.cardId]?.roleTag.split('·')[1]?.trim() ?? '效果触发')
    const pChanged = pAfter !== pBefore
    const mChanged = Math.abs(mAfter - mBefore) >= 0.005
    const rChanged = Math.abs(rAfter - rBefore) >= 0.005
    const { reason, isConditional } = getCardChoreoReason(h.cardId, state.attacksDone, matched)
    const flyValue = rChanged && !pChanged && !mChanged
      ? `${dr >= 0 ? '+' : ''}${dr.toFixed(2)}`
      : mChanged && !pChanged
        ? `${dm >= 0 ? '+' : ''}${dm.toFixed(2)}`
        : pChanged
          ? `${dp >= 0 ? '+' : ''}${Math.round(dp)}`
          : reason ?? '触发'
    const flyTone = rChanged && !pChanged && !mChanged ? 'res' : mChanged && !pChanged ? 'mul' : pChanged ? 'power' : 'util'
    const affected =
      (pChanged && (mChanged || rChanged)) || (mChanged && rChanged)
        ? 'both'
        : rChanged
          ? 'r'
          : mChanged
            ? 'mul'
            : pChanged
              ? 'p'
              : 'none'

    choreographyEvents.push({
      id: `ce_${evIdx++}`,
      kind: 'card',
      sourceType: 'card',
      category: 'aux',
      categoryLabel: '辅助手牌',
      sourceLabel: cardName,
      sourceCardId: h.cardId,
      uid: h.uid,
      deltaText,
      reason,
      flyValue,
      flyTone,
      affected,
      pBefore,
      pAfter,
      mBefore,
      mAfter,
      rBefore,
      rAfter,
      fBefore: fCur,
      fAfter: fCur,
      redBefore: redCur,
      redAfter: redCur,
      mulBefore,
      mulAfter,
      totalBefore,
      totalAfter,
      isConditional,
    })
  }

  // Reconcile any percentage scaling / floor / enemy disrupt adjustments on P & M before resonance
  const finalPRounded = Math.round(ctx.totalP)
  const curPRounded = Math.round(runP)
  if (Math.abs(finalPRounded - curPRounded) >= 1 || Math.abs(ctx.totalM - runM) >= 0.005) {
    const pBefore = curPRounded
    const mBefore = Number(runM.toFixed(2))
    const rBefore = Number(runR.toFixed(2))
    const fCur = Number(runF.toFixed(2))
    const redCur = Math.round((1 - runRedFactor) * 100)
    const mulBefore = effMul()
    const totalBefore = curTotal()
    const dpAdj = finalPRounded - pBefore
    const dmAdj = ctx.totalM - runM
    runP = ctx.totalP
    runM = ctx.totalM
    const pAfter = Math.round(runP)
    const mAfter = Number(runM.toFixed(2))
    const rAfter = Number(runR.toFixed(2))
    const mulAfter = effMul()
    const totalAfter = curTotal()
    const parts: string[] = []
    if (dpAdj !== 0) parts.push(`威力 ${dpAdj > 0 ? '+' : ''}${dpAdj}`)
    if (Math.abs(dmAdj) >= 0.005) parts.push(`倍率 ${dmAdj > 0 ? '+' : ''}${dmAdj.toFixed(2)}`)
    if (parts.length > 0) {
      const pChanged = pAfter !== pBefore
      const mChanged = Math.abs(mAfter - mBefore) >= 0.005
      const isNeg = dpAdj < 0 || dmAdj < 0
      choreographyEvents.push({
        id: `ce_${evIdx++}`,
        kind: 'fixed',
        sourceType: isNeg ? 'other' : 'manual',
        category: isNeg ? 'ward' : 'gear',
        categoryLabel: isNeg ? '敌方压制' : '固定装备',
        sourceCardId: isNeg ? undefined : state.manualId,
        sourceLabel: isNeg ? '敌方压制/反噬' : (CARD_BY_ID[state.manualId]?.name ?? '功法增益'),
        deltaText: parts.join(' · '),
        reason: isNeg ? '数值削弱生效' : '百分比增幅',
        flyValue: mChanged && !pChanged ? `${dmAdj >= 0 ? '+' : ''}${dmAdj.toFixed(2)}` : `${dpAdj >= 0 ? '+' : ''}${dpAdj}`,
        flyTone: isNeg ? 'neg' : mChanged && !pChanged ? 'mul' : 'power',
        affected: pChanged && mChanged ? 'both' : mChanged ? 'mul' : 'p',
        pBefore,
        pAfter,
        mBefore,
        mAfter,
        rBefore,
        rAfter,
        fBefore: fCur,
        fAfter: fCur,
        redBefore: redCur,
        redAfter: redCur,
        mulBefore,
        mulAfter,
        totalBefore,
        totalAfter,
        isMajor: Math.abs(totalAfter - totalBefore) >= 12 || isNeg,
        isNegative: isNeg,
      })
    }
  } else {
    runP = ctx.totalP
    runM = ctx.totalM
  }

  // 3. Five-Element Resonance (updates independent R column!)
  if (resResult.totalFinalR > 0.005 || Math.abs(ctx.totalR - runR) >= 0.005) {
    const pCur = Math.round(runP)
    const mCur = Number(runM.toFixed(2))
    const rBefore = Number(runR.toFixed(2))
    const fCur = Number(runF.toFixed(2))
    const redCur = Math.round((1 - runRedFactor) * 100)
    const mulBefore = effMul()
    const totalBefore = curTotal()
    runR = ctx.totalR
    const rAfter = Number(runR.toFixed(2))
    const mulAfter = effMul()
    const totalAfter = curTotal()
    const resName = resResult.groups.map(g => g.name).join('·') || '五行共鸣'
    choreographyEvents.push({
      id: `ce_${evIdx++}`,
      kind: 'resonance',
      sourceType: 'resonance',
      category: 'resonance',
      categoryLabel: '五行共鸣',
      sourceLabel: resName,
      deltaText: `共鸣 ×${rAfter.toFixed(2)}`,
      reason: `${resName}触发`,
      flyValue: `×${rAfter.toFixed(2)}`,
      flyTone: 'res',
      affected: 'r',
      pBefore: pCur,
      pAfter: pCur,
      mBefore: mCur,
      mAfter: mCur,
      rBefore,
      rAfter,
      fBefore: fCur,
      fAfter: fCur,
      redBefore: redCur,
      redAfter: redCur,
      mulBefore,
      mulAfter,
      totalBefore,
      totalAfter,
      isResonance: true,
      isConditional: true,
      isMajor: true,
    })
  } else {
    runR = ctx.totalR
  }

  // 4. Independent F multipliers — split cleanly by real triggered zone so player sees EVERY factor!
  const pushFZoneEvent = (
    factor: number,
    kind: 'f_bonus' | 'crit' | 'dao_art',
    sourceType: StrikeChoreoEvent['sourceType'],
    category: StrikeChoreoEvent['category'],
    categoryLabel: string,
    sourceLabel: string,
    deltaPrefix: string,
    reason: string,
    sourceCardId?: string,
  ) => {
    if (Math.abs(factor - 1) < 0.005) return
    const pCur = Math.round(runP)
    const mCur = Number(runM.toFixed(2))
    const rCur = Number(runR.toFixed(2))
    const fBefore = Number(runF.toFixed(2))
    const redCur = Math.round((1 - runRedFactor) * 100)
    const mulBefore = effMul()
    const totalBefore = curTotal()
    runF *= factor
    const fAfter = Number(runF.toFixed(2))
    const mulAfter = effMul()
    const totalAfter = curTotal()
    choreographyEvents.push({
      id: `ce_${evIdx++}`,
      kind,
      sourceType,
      category,
      categoryLabel,
      sourceCardId,
      sourceLabel,
      deltaText: `${deltaPrefix} ×${factor.toFixed(2)}`,
      reason,
      flyValue: `×${factor.toFixed(2)}`,
      flyTone: factor < 1 ? 'neg' : kind === 'f_bonus' ? 'mul' : 'res',
      affected: 'none',
      pBefore: pCur,
      pAfter: pCur,
      mBefore: mCur,
      mAfter: mCur,
      rBefore: rCur,
      rAfter: rCur,
      fBefore,
      fAfter,
      redBefore: redCur,
      redAfter: redCur,
      mulBefore,
      mulAfter,
      totalBefore,
      totalAfter,
      isConditional: true,
      isMajor: true,
      isNegative: factor < 1,
    })
  }

  const manualName = CARD_BY_ID[state.manualId]?.name ?? '功法系数'
  pushFZoneEvent(fManual, 'f_bonus', 'manual', fManual < 1 ? 'ward' : 'gear', fManual < 1 ? '功法修正' : '功法终伤', manualName, '终伤', '功法最终修正', state.manualId)
  pushFZoneEvent(fCard, 'f_bonus', 'other', fCard < 1 ? 'ward' : 'special', fCard < 1 ? '反噬代价' : '卡牌终伤', fCard < 1 ? '卡牌代价' : '卡牌增伤', '终伤', fCard < 1 ? '透支代价生效' : '独立乘区生效')
  pushFZoneEvent(fOpp, 'f_bonus', 'other', fOpp < 1 ? 'ward' : 'special', '机缘法则', '机缘/法则修正', '终伤', '机缘法则生效')
  if (ctx.isCrit) {
    pushFZoneEvent(fCrit, 'crit', 'crit', 'special', '暴击触发', '会心暴击', '暴击', '会心一击')
  }
  if (ctx.isDaoArt) {
    const daoName = CARD_BY_ID[state.manualId]?.manualConfig?.daoArtName ?? '神通爆发'
    pushFZoneEvent(fDaoArt, 'dao_art', 'dao_art', 'dao', '本命神通', daoName, '神通', '神通爆发', state.manualId)
  }

  // 5. Enemy Effective Reduction (clearly shows pre-reduction subtotal -> post-reduction subtotal!)
  if (effRed > 0.005) {
    const pCur = Math.round(runP)
    const mCur = Number(runM.toFixed(2))
    const rCur = Number(runR.toFixed(2))
    const fCur = Number(runF.toFixed(2))
    const redBefore = Math.round((1 - runRedFactor) * 100)
    const mulBefore = effMul()
    const totalBefore = curTotal()
    runRedFactor = 1 - effRed
    const redAfter = Math.round(effRed * 100)
    const mulAfter = effMul()
    const totalAfter = curTotal()
    choreographyEvents.push({
      id: `ce_${evIdx++}`,
      kind: 'reduction',
      sourceType: 'reduction',
      category: 'ward',
      categoryLabel: '敌方护体',
      sourceLabel: '敌方减伤',
      deltaText: `敌方减伤 -${redAfter}%`,
      reason: `护体减伤 ${totalBefore} → ${totalAfter}`,
      flyValue: `-${redAfter}%`,
      flyTone: 'neg',
      affected: 'none',
      pBefore: pCur,
      pAfter: pCur,
      mBefore: mCur,
      mAfter: mCur,
      rBefore: rCur,
      rAfter: rCur,
      fBefore: fCur,
      fAfter: fCur,
      redBefore,
      redAfter,
      mulBefore,
      mulAfter,
      totalBefore,
      totalAfter,
      isMajor: true,
      isNegative: true,
    })
  }

  // 6. Enemy Fixed Absorb (金刚之躯) & Undying Cap (不灭道体) — ONLY when they actually cut damage!
  let runningFinalDmg = mainDamage
  if (mainRes.fixedAbsorbed > 0) {
    const pCur = Math.round(runP)
    const mCur = Number(runM.toFixed(2))
    const rCur = Number(runR.toFixed(2))
    const fCur = Number(runF.toFixed(2))
    const redCur = Math.round((1 - runRedFactor) * 100)
    const totalBefore = runningFinalDmg
    runningFinalDmg = Math.max(0, runningFinalDmg - mainRes.fixedAbsorbed)
    choreographyEvents.push({
      id: `ce_${evIdx++}`,
      kind: 'absorb',
      sourceType: 'reduction',
      category: 'ward',
      categoryLabel: '敌方护体',
      sourceLabel: '金刚之躯',
      deltaText: `固定抵消 -${mainRes.fixedAbsorbed}`,
      reason: `抵消伤害 ${totalBefore} → ${runningFinalDmg}`,
      flyValue: `-${mainRes.fixedAbsorbed}`,
      flyTone: 'neg',
      affected: 'none',
      pBefore: pCur,
      pAfter: pCur,
      mBefore: mCur,
      mAfter: mCur,
      rBefore: rCur,
      rAfter: rCur,
      fBefore: fCur,
      fAfter: fCur,
      redBefore: redCur,
      redAfter: redCur,
      mulBefore: effMul(),
      mulAfter: effMul(),
      totalBefore,
      totalAfter: runningFinalDmg,
      isMajor: true,
      isNegative: true,
    })
  }
  if (mainRes.undyingCut > 0) {
    const pCur = Math.round(runP)
    const mCur = Number(runM.toFixed(2))
    const rCur = Number(runR.toFixed(2))
    const fCur = Number(runF.toFixed(2))
    const redCur = Math.round((1 - runRedFactor) * 100)
    const totalBefore = runningFinalDmg
    runningFinalDmg = Math.max(0, runningFinalDmg - mainRes.undyingCut)
    choreographyEvents.push({
      id: `ce_${evIdx++}`,
      kind: 'absorb',
      sourceType: 'reduction',
      category: 'ward',
      categoryLabel: '敌方护体',
      sourceLabel: '不灭道体',
      deltaText: `超额减半 -${mainRes.undyingCut}`,
      reason: `道体压制 ${totalBefore} → ${runningFinalDmg}`,
      flyValue: `-${mainRes.undyingCut}`,
      flyTone: 'neg',
      affected: 'none',
      pBefore: pCur,
      pAfter: pCur,
      mBefore: mCur,
      mAfter: mCur,
      rBefore: rCur,
      rAfter: rCur,
      fBefore: fCur,
      fAfter: fCur,
      redBefore: redCur,
      redAfter: redCur,
      mulBefore: effMul(),
      mulAfter: effMul(),
      totalBefore,
      totalAfter: runningFinalDmg,
      isMajor: true,
      isNegative: true,
    })
  }
  // If shield bonus/overflow modified mainRes.finalDmg slightly, align cleanly before follow-ups
  runningFinalDmg = mainRes.finalDmg

  // 7. True Multi-Hit Follow-Ups (惊鸿式追击 etc.)
  for (const fu of followUps) {
    const pCur = Math.round(runP)
    const mCur = Number(runM.toFixed(2))
    const rCur = Number(runR.toFixed(2))
    const fCur = Number(runF.toFixed(2))
    const redCur = Math.round((1 - runRedFactor) * 100)
    const totalBefore = runningFinalDmg
    runningFinalDmg += fu.damage
    choreographyEvents.push({
      id: `ce_${evIdx++}`,
      kind: 'followup',
      sourceType: 'move',
      category: 'gear',
      categoryLabel: '追击连段',
      sourceCardId: state.moveId,
      sourceLabel: fu.label,
      deltaText: `追击 +${fu.damage}`,
      reason: `多段追击 ${totalBefore} → ${runningFinalDmg}`,
      flyValue: `+${fu.damage}`,
      flyTone: 'power',
      affected: 'none',
      pBefore: pCur,
      pAfter: pCur,
      mBefore: mCur,
      mAfter: mCur,
      rBefore: rCur,
      rAfter: rCur,
      fBefore: fCur,
      fAfter: fCur,
      redBefore: redCur,
      redAfter: redCur,
      mulBefore: effMul(),
      mulAfter: effMul(),
      totalBefore,
      totalAfter: runningFinalDmg,
      isMajor: true,
    })
  }

  // Final guard: ensure last event lands on exact engine totalStrikeDamage
  if (choreographyEvents.length > 0) {
    choreographyEvents[choreographyEvents.length - 1].totalAfter = totalStrikeDamage
  }

  const log: StrikeSettlementLog = {
    strikeIndex: state.attacksDone,
    playedUids: selectedUids.slice(),
    playedCardIds: playedIds,
    isDaoArt: ctx.isDaoArt,
    isCrit: ctx.isCrit,
    critMultiplier: ctx.fCritMul,
    resonances: resResult.groups,
    finalP: Math.round(ctx.totalP),
    finalM: Number(ctx.totalM.toFixed(3)),
    finalR: Number(ctx.totalR.toFixed(3)),
    fZones: {
      manual: Number(fManual.toFixed(3)),
      card: Number(fCard.toFixed(3)),
      crit: Number(fCrit.toFixed(3)),
      daoArt: Number(fDaoArt.toFixed(3)),
      opportunity: Number(fOpp.toFixed(3)),
      total: Number(totalF.toFixed(3)),
    },
    enemyRawReduction: Number(rawRed.toFixed(4)),
    pierceTotal: Number(cappedPierce.toFixed(4)),
    effectiveReduction: Number(effRed.toFixed(4)),
    preReductionDamage: Math.round(preReductionDamage),
    mainDamage: mainRes.finalDmg,
    shieldAbsorbed: mainRes.shieldAbs + followUps.reduce((s, f) => s + f.shieldAbsorbed, 0),
    hpDamage: mainRes.hpDmg + followUps.reduce((s, f) => s + f.hpDamage, 0),
    overflowDamage: totalOverflowDamage,
    followUps,
    hitSegments,
    totalDamage: totalStrikeDamage,
    enemyHpBefore,
    enemyHpAfter: state.enemy.hp,
    enemyShieldBefore,
    enemyShieldAfter: state.enemy.shield,
    qiBefore,
    qiAfter: state.qi,
    steps: ctx.steps,
    choreoInitP,
    choreoInitMul,
    choreoBaselineDamage,
    choreographyEvents,
    victory,
    defeat,
    destinySaved,
    isOneShotKill: victory && state.attacksDone === 1,
  }

  state.lastStrike = log
  return { state, log }
}
