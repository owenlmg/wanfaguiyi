import { HIDDEN_EVENTS_8 } from '../data/achievements'
import {
  CARDS_48,
  CARD_BY_ID,
  DEFAULT_STARTER_MANUAL_ID,
  INHERITANCE_CHALLENGES,
  SCHOOL_STARTER_LOADOUTS,
  UNIVERSAL_STARTER_AUX_IDS,
} from '../data/cards'
import {
  BREAKTHROUGH_TRIAL_IDS,
  ENEMIES_44,
  ENEMY_BY_ID,
  QUALITY_CONFIG,
  REALM_CARD_XP_FACTOR,
  REALM_COEFFICIENTS,
  REINCARNATION_STAGES,
  TRIBULATION_STAGES,
  getBreakthroughTrialConfig,
  getEndlessEnemyMaxHp,
  getEnemyMaxHp,
  getTraitsForEnemy,
} from '../data/enemies'
import {
  EVENT_BRANCH_BY_NAME,
  OPPORTUNITIES_75,
  OPPORTUNITY_BY_NAME,
  OPPORTUNITY_QUALITY_WEIGHTS,
} from '../data/opportunities'
import { getMaxNatalAuxSlots, getUnlockedTreasureSlots, hasEvo } from './card-helpers'
import { initBattle } from './combat'
import { SeededRNG } from './rng'
import { EVOLUTION_TIER_KEYS, GLOBAL_CAPS, REALM_NAMES } from './types'
import type {
  ActiveOpportunityState,
  BattleState,
  CardGradeIndex,
  EnemyCandidate,
  EnemyQuality,
  EvolutionOption,
  EvolutionTierKey,
  GameSettings,
  MainStageProgress,
  NextMainStageEncounter,
  OpportunityCategory,
  OpportunityChoice,
  OpportunityQuality,
  OwnedCardState,
  PendingVictoryReward,
  PlayerSaveState,
  PresetConfig,
  RealmIndex,
} from './types'

export const MAIN_STAGE_CONFIG = {
  /** 第一版每 5 场普通主线胜利后的下一场设为死战（可配置） */
  normalWinsPerLethal: 5,
} as const

export const CARD_BREAKTHROUGH_REQS: readonly {
  targetGrade: CardGradeIndex
  gradeName: string
  reqLevel: number
  reqRealm: RealmIndex
  reqMastery: number
}[] = [
  { targetGrade: 1, gradeName: '灵品', reqLevel: 10, reqRealm: 2, reqMastery: 10 },
  { targetGrade: 2, gradeName: '玄品', reqLevel: 20, reqRealm: 3, reqMastery: 25 },
  { targetGrade: 3, gradeName: '地品', reqLevel: 30, reqRealm: 4, reqMastery: 45 },
  { targetGrade: 4, gradeName: '天品', reqLevel: 40, reqRealm: 5, reqMastery: 70 },
  { targetGrade: 5, gradeName: '圣品', reqLevel: 50, reqRealm: 8, reqMastery: 100 },
  { targetGrade: 6, gradeName: '仙品', reqLevel: 60, reqRealm: 9, reqMastery: 150 },
]

export const RESPEC_DAO_YUAN_COST: Record<EvolutionTierKey, number> = {
  xuan: 1,
  di: 2,
  tian: 3,
  sheng: 4,
  xian: 5,
}
export const FULL_RESPEC_DAO_YUAN_COST = 10
export const REROLL_OPP_DAO_YUAN_COST = 2

export function getRequiredCultivation(realm: RealmIndex, layer: number): number {
  const kr = REALM_COEFFICIENTS[realm - 1]
  return Math.round(100 * kr * (3 + 2 * (realm - 1) + 0.25 * (layer - 1)))
}

export function getRequiredDaoExp(daoLevel: number): number {
  return Math.round(3000 * Math.pow(1 + 0.08 * daoLevel, 1.5))
}

export function getCardExpForNextLevel(level: number): number {
  return 20 + 5 * (level - 1)
}

export function getCardLevelCapForGrade(grade: CardGradeIndex): number {
  return Math.min(GLOBAL_CAPS.MAX_CARD_LEVEL, (grade + 1) * 10)
}

export function getDifficultyFactor(
  playerRealm: RealmIndex,
  playerLayer: number,
  enemyRealm: RealmIndex,
  enemyLayer: number,
): number {
  if (enemyRealm <= playerRealm - 1 && (playerRealm - enemyRealm >= 1 && (playerRealm - enemyRealm > 1 || playerLayer >= enemyLayer))) {
    // Check strict big-realm gap (>= 1 full big realm lower)
    if (playerRealm - enemyRealm >= 1 && (playerRealm - 1) * 9 + playerLayer - ((enemyRealm - 1) * 9 + enemyLayer) >= 9) {
      return 0.1
    }
  }
  const pTotal = (playerRealm - 1) * 9 + playerLayer
  const eTotal = (enemyRealm - 1) * 9 + enemyLayer
  const diff = eTotal - pTotal
  if (enemyRealm > playerRealm && diff >= 9) return 2.5
  if (enemyRealm < playerRealm && diff <= -9) return 0.1
  if (diff <= -4) return 0.4
  if (diff <= -1) return 0.7
  if (diff === 0) return 1.0
  if (diff <= 3) return 1.3
  if (diff <= 8) return 1.8
  return 2.5
}

export function computeCultivationReward(
  playerRealm: RealmIndex,
  playerLayer: number,
  enemyRealm: RealmIndex,
  enemyLayer: number,
  enemyQuality: EnemyQuality,
  perfFactor = 1.0,
): number {
  const kr = REALM_COEFFICIENTS[enemyRealm - 1]
  const diffF = getDifficultyFactor(playerRealm, playerLayer, enemyRealm, enemyLayer)
  const qF = QUALITY_CONFIG[enemyQuality].expMul
  return Math.max(1, Math.round(100 * kr * diffF * qF * perfFactor))
}

export function computeSpiritStonesReward(enemyRealm: RealmIndex, enemyQuality: EnemyQuality): number {
  const base = 30 * (1 + 0.35 * (enemyRealm - 1))
  return Math.max(10, Math.round(base * QUALITY_CONFIG[enemyQuality].stoneMul))
}

export function getCatchUpMultiplier(save: PlayerSaveState, cardId: string): number {
  const def = CARD_BY_ID[cardId]
  const owned = save.ownedCards[cardId]
  if (!def || !owned) return 1.0
  let maxLv = owned.level
  for (const c of Object.values(save.ownedCards)) {
    if (CARD_BY_ID[c.cardId]?.category === def.category && c.level > maxLv) {
      maxLv = c.level
    }
  }
  const gap = maxLv - owned.level
  if (gap >= 40) return 4.0 // +300%
  if (gap >= 30) return 3.0 // +200%
  if (gap >= 20) return 2.0 // +100%
  if (gap >= 10) return 1.5 // +50%
  return 1.0
}

export function defaultSettings(): GameSettings {
  return {
    musicEnabled: true,
    sfxEnabled: true,
    musicVolume: 0.35,
    sfxVolume: 0.6,
    animationSpeed: 'fast',
    screenShake: true,
    particles: true,
  }
}

function makeOwnedCard(cardId: string, now: number): OwnedCardState {
  return {
    cardId,
    level: 1,
    exp: 0,
    grade: 0,
    mastery: 0,
    evolutions: {},
    acquiredAt: now,
    timesPlayed: 0,
    timesWon: 0,
    bestContribution: 0,
  }
}

export function createNewPlayerSave(params: {
  slotId: 1 | 2 | 3
  name: string
  starterManualId?: string
  seed?: string
  lethalInterval?: number
}): PlayerSaveState {
  const now = Date.now()
  const seed = params.seed ?? `wfgy-${params.slotId}-${now}`
  const rng = new SeededRNG(seed)
  const manualKey = params.starterManualId ?? DEFAULT_STARTER_MANUAL_ID
  const starter = SCHOOL_STARTER_LOADOUTS[manualKey] ?? SCHOOL_STARTER_LOADOUTS[DEFAULT_STARTER_MANUAL_ID]
  const auxIds = [...UNIVERSAL_STARTER_AUX_IDS, ...starter.extraAuxIds]

  const ownedCards: Record<string, OwnedCardState> = {}
  ownedCards[starter.manualId] = makeOwnedCard(starter.manualId, now)
  ownedCards[starter.equipmentId] = makeOwnedCard(starter.equipmentId, now)
  ownedCards[starter.moveId] = makeOwnedCard(starter.moveId, now)
  for (const aid of auxIds) ownedCards[aid] = makeOwnedCard(aid, now)

  const basePreset: Omit<PresetConfig, 'id' | 'name'> = {
    manualId: starter.manualId,
    equipmentId: starter.useBodyAsWeapon ? null : starter.equipmentId,
    useBodyAsWeapon: starter.useBodyAsWeapon,
    moveId: starter.moveId,
    treasureIds: [],
    natalAuxIds: [],
    natalTreasureId: null,
    enabledAuxIds: auxIds.slice(),
  }

  const presets: PresetConfig[] = [1, 2, 3, 4, 5].map(id => ({
    ...basePreset,
    id,
    name: String(id),
    treasureIds: [],
    natalAuxIds: [],
    enabledAuxIds: auxIds.slice(),
  }))

  const save: PlayerSaveState = {
    schemaVersion: 4,
    contentVersion: '4.0.0',
    slotId: params.slotId,
    saveRevision: 1,
    createdAt: now,
    updatedAt: now,
    name: params.name.trim() || '问道修士',
    seed,
    rngState: rng.state,
    realm: 1,
    layer: 1,
    cultivation: 0,
    ascended: false,
    daoLevel: 0,
    daoExp: 0,
    spiritStones: 0,
    daoYuan: 0,
    ownedCards,
    presets,
    activePresetId: 1,
    firstTreasureClaimed: false,
    zaoHuaSlots: [],
    daoLawSlot: null,
    protectSlot: null,
    destinySlot: null,
    pendingEvent: null,
    winsSinceKuangShi: 0,
    earlyUnlockedInheritances: [],
    completedInheritances: [],
    enemyCandidates: [],
    activeBattle: null,
    pendingReward: null,
    reincarnation: null,
    tribulation: null,
    pendingPicker: null,
    endlessHighestFloor: 0,
    endlessSelectedFloor: 1,
    endlessManualRecords: {},
    stats: {
      totalBattles: 0,
      totalWins: 0,
      totalLosses: 0,
      peakDamage: 0,
      peakDamageEnemy: '',
      crossRealmWins: 0,
      reincarnationCount: 0,
      reincarnationPerfectCount: 0,
      reincarnationTrialWins: 0,
      neverDied: true,
      failedTribulationThenRevived: false,
    },
    enemyRecords: {},
    chronicles: [
      {
        id: `chr_${now}_start`,
        timestamp: now,
        kind: 'realm',
        title: '初入仙途',
        detail: `执「${CARD_BY_ID[starter.manualId]?.name}」踏上问道之路。`,
      },
    ],
    unlockedTitles: [],
    equippedTitle: null,
    unlockedEffects: [],
    unlockedCardBacks: [],
    hiddenEventsDone: [],
    lastSettlementId: null,
    settings: defaultSettings(),
  }

  const interval =
    typeof params.lethalInterval === 'number' && Number.isInteger(params.lethalInterval) && params.lethalInterval >= 1
      ? params.lethalInterval
      : MAIN_STAGE_CONFIG.normalWinsPerLethal

  save.mainStage = {
    stageNumber: 1,
    normalWinsSinceLethal: 0,
    lethalInterval: interval,
    lockedEnemy: null,
  }
  const firstEnemy = generateNextMainStageEnemy(save, false)
  save.mainStage.lockedEnemy = firstEnemy
  save.enemyCandidates = [firstEnemy]
  return save
}

export function getActivePreset(save: PlayerSaveState): PresetConfig {
  return save.presets.find(p => p.id === save.activePresetId) ?? save.presets[0]
}

export function switchPreset(save: PlayerSaveState, presetId: number): boolean {
  const target = save.presets.find(p => p.id === presetId)
  if (!target) return false
  save.activePresetId = presetId
  normalizePreset(save, target)
  save.updatedAt = Date.now()
  return true
}

export function renamePreset(save: PlayerSaveState, presetId: number, name: string): boolean {
  const target = save.presets.find(p => p.id === presetId)
  if (!target) return false
  target.name = name.trim().slice(0, 12) || String(presetId)
  save.updatedAt = Date.now()
  return true
}

export function copyPresetTo(save: PlayerSaveState, fromId: number, toId: number): boolean {
  const from = save.presets.find(p => p.id === fromId)
  const to = save.presets.find(p => p.id === toId)
  if (!from || !to || fromId === toId) return false
  to.manualId = from.manualId
  to.equipmentId = from.equipmentId
  to.useBodyAsWeapon = from.useBodyAsWeapon
  to.moveId = from.moveId
  to.treasureIds = from.treasureIds.slice()
  to.natalAuxIds = from.natalAuxIds.slice()
  to.natalTreasureId = from.natalTreasureId
  to.enabledAuxIds = from.enabledAuxIds.slice()
  save.updatedAt = Date.now()
  return true
}

export function normalizePreset(save: PlayerSaveState, preset: PresetConfig): void {
  // Enforce valid manual, equipment, move
  if (!save.ownedCards[preset.manualId]) {
    preset.manualId = Object.keys(save.ownedCards).find(id => CARD_BY_ID[id]?.category === 'manual') ?? 'card_01'
  }
  if (preset.manualId !== 'card_03') preset.useBodyAsWeapon = false
  if (!preset.useBodyAsWeapon && (!preset.equipmentId || !save.ownedCards[preset.equipmentId])) {
    preset.equipmentId = Object.keys(save.ownedCards).find(id => CARD_BY_ID[id]?.category === 'equipment') ?? 'card_06'
  }
  if (!save.ownedCards[preset.moveId]) {
    preset.moveId = Object.keys(save.ownedCards).find(id => CARD_BY_ID[id]?.category === 'move') ?? 'card_11'
  }

  // Enforce treasure slot count
  const maxTreasures = getUnlockedTreasureSlots(save.realm, preset.manualId)
  preset.treasureIds = Array.from(new Set(preset.treasureIds.filter(id => save.ownedCards[id] && CARD_BY_ID[id]?.category === 'treasure'))).slice(0, maxTreasures)
  if (save.realm < 4 || !preset.natalTreasureId || !preset.treasureIds.includes(preset.natalTreasureId)) {
    preset.natalTreasureId = save.realm >= 4 && preset.treasureIds.length > 0 ? preset.treasureIds[0] : null
  }

  // Enforce enabledAuxIds 12..30 unique owned aux
  const ownedAux = Object.keys(save.ownedCards).filter(id => CARD_BY_ID[id]?.category === 'auxiliary')
  let enabled = Array.from(new Set(preset.enabledAuxIds.filter(id => save.ownedCards[id] && CARD_BY_ID[id]?.category === 'auxiliary')))
  for (const id of ownedAux) {
    if (enabled.length >= GLOBAL_CAPS.MIN_DECK_POOL_SIZE) break
    if (!enabled.includes(id)) enabled.push(id)
  }
  preset.enabledAuxIds = enabled.slice(0, GLOBAL_CAPS.MAX_DECK_POOL_SIZE)

  // Enforce natalAuxIds (must be in enabledAuxIds)
  const maxNatal = getMaxNatalAuxSlots(save.realm, preset.manualId, save.ownedCards[preset.manualId])
  preset.natalAuxIds = Array.from(new Set(preset.natalAuxIds.filter(id => preset.enabledAuxIds.includes(id)))).slice(0, maxNatal)
  if (maxNatal > 0 && preset.natalAuxIds.length === 0 && preset.enabledAuxIds.length > 0) {
    preset.natalAuxIds = [preset.enabledAuxIds[0]]
  }
}

export function addCardExp(card: OwnedCardState, expAmount: number): { levelBefore: number; levelAfter: number } {
  const levelBefore = card.level
  if (expAmount > 0) card.exp += Math.round(expAmount)
  const cap = getCardLevelCapForGrade(card.grade)
  while (card.level < cap) {
    const req = getCardExpForNextLevel(card.level)
    if (card.exp >= req) {
      card.exp -= req
      card.level += 1
    } else {
      break
    }
  }
  return { levelBefore, levelAfter: card.level }
}

export function cultivateCardWithStones(
  save: PlayerSaveState,
  cardId: string,
  kind: 'exp' | 'mastery',
  times = 1,
): { ok: boolean; message: string } {
  const card = save.ownedCards[cardId]
  if (!card) return { ok: false, message: '尚未拥有此卡牌' }
  const count = Math.max(1, Math.floor(times))
  const unitCost = kind === 'exp' ? 100 : 300
  const totalCost = unitCost * count
  if (save.spiritStones < totalCost) return { ok: false, message: `灵石不足（需要${totalCost}灵石）` }
  save.spiritStones -= totalCost
  if (kind === 'exp') {
    const res = addCardExp(card, 100 * count)
    checkCardLv70HiddenEvents(save)
    save.updatedAt = Date.now()
    return { ok: true, message: `注入${100 * count}经验（Lv.${res.levelBefore} → Lv.${res.levelAfter}）` }
  } else {
    card.mastery += 10 * count
    save.updatedAt = Date.now()
    return { ok: true, message: `参悟进度+${10 * count}（当前${card.mastery}）` }
  }
}

export function canBreakthroughCard(save: PlayerSaveState, cardId: string): {
  can: boolean
  reason?: string
  nextReq?: (typeof CARD_BREAKTHROUGH_REQS)[number]
} {
  const card = save.ownedCards[cardId]
  if (!card) return { can: false, reason: '未拥有此卡牌' }
  if (card.grade >= 6) return { can: false, reason: '已达仙品最高品阶' }
  const req = CARD_BREAKTHROUGH_REQS[card.grade]
  if (card.level < req.reqLevel) return { can: false, reason: `需卡牌达到Lv.${req.reqLevel}`, nextReq: req }
  if (save.realm < req.reqRealm && !save.ascended) {
    return { can: false, reason: `需人物达到${REALM_NAMES[req.reqRealm - 1]}境界`, nextReq: req }
  }
  if (card.mastery < req.reqMastery) {
    return { can: false, reason: `需累计参悟达到${req.reqMastery}次（当前${card.mastery}）`, nextReq: req }
  }
  return { can: true, nextReq: req }
}

export function breakthroughCard(
  save: PlayerSaveState,
  cardId: string,
  chosenOption?: EvolutionOption,
): { ok: boolean; message: string } {
  const check = canBreakthroughCard(save, cardId)
  if (!check.can || !check.nextReq) return { ok: false, message: check.reason ?? '未满足突破条件' }
  const card = save.ownedCards[cardId]!
  const targetGrade = check.nextReq.targetGrade
  if (targetGrade >= 2) {
    if (!chosenOption || !['A', 'B', 'C'].includes(chosenOption)) {
      return { ok: false, message: '请选择一项进化方向（A/B/C）' }
    }
    const tierKey = EVOLUTION_TIER_KEYS[targetGrade - 2]
    card.evolutions[tierKey] = chosenOption
  }
  card.grade = targetGrade
  // Apply any stored overflow XP up to the new level cap!
  addCardExp(card, 0)
  checkCardLv70HiddenEvents(save)
  save.chronicles.unshift({
    id: `chr_${Date.now()}_bt_${cardId}`,
    timestamp: Date.now(),
    kind: 'card',
    title: `卡牌突破 · ${check.nextReq.gradeName}`,
    detail: `「${CARD_BY_ID[cardId]?.name}」突破至${check.nextReq.gradeName}${chosenOption ? `（领悟进化${chosenOption}）` : '（灵品觉醒）'}`,
  })
  save.updatedAt = Date.now()
  return { ok: true, message: `突破至${check.nextReq.gradeName}成功！` }
}

export function respecCardEvolution(
  save: PlayerSaveState,
  cardId: string,
  scope: 'single' | 'full',
  tierKey?: EvolutionTierKey,
  newOption?: EvolutionOption,
  isFree = false,
): { ok: boolean; message: string } {
  const card = save.ownedCards[cardId]
  if (!card || card.grade < 2) return { ok: false, message: '该卡牌尚未解锁进化能力' }
  if (scope === 'single') {
    if (!tierKey || !newOption) return { ok: false, message: '请指定重修品阶与新方向' }
    const reqGrade = EVOLUTION_TIER_KEYS.indexOf(tierKey) + 2
    if (card.grade < reqGrade) return { ok: false, message: '该品阶尚未突破' }
    if (card.evolutions[tierKey] === newOption) return { ok: false, message: '新方向与当前选择相同' }
    const cost = isFree ? 0 : RESPEC_DAO_YUAN_COST[tierKey]
    if (save.daoYuan < cost) return { ok: false, message: `道源不足（需要${cost}点道源）` }
    save.daoYuan -= cost
    card.evolutions[tierKey] = newOption
    save.updatedAt = Date.now()
    return { ok: true, message: `已重修进化为 ${newOption}` }
  } else {
    const cost = isFree ? 0 : FULL_RESPEC_DAO_YUAN_COST
    if (save.daoYuan < cost) return { ok: false, message: `道源不足（需要${cost}点道源）` }
    save.daoYuan -= cost
    // Re-pick each unlocked tier using caller's option or rotate safely if single call
    // For full card respec with explicit map, use respecFullCardMap
    save.updatedAt = Date.now()
    return { ok: true, message: '已重置卡牌进化选择' }
  }
}

export function respecFullCardMap(
  save: PlayerSaveState,
  cardId: string,
  newMap: Partial<Record<EvolutionTierKey, EvolutionOption>>,
  isFree = false,
): { ok: boolean; message: string } {
  const card = save.ownedCards[cardId]
  if (!card || card.grade < 2) return { ok: false, message: '该卡牌尚未解锁进化能力' }
  const cost = isFree ? 0 : FULL_RESPEC_DAO_YUAN_COST
  if (save.daoYuan < cost) return { ok: false, message: `道源不足（需要${cost}点道源）` }
  save.daoYuan -= cost
  for (let i = 0; i < EVOLUTION_TIER_KEYS.length; i++) {
    const tk = EVOLUTION_TIER_KEYS[i]
    if (card.grade >= i + 2 && newMap[tk]) {
      card.evolutions[tk] = newMap[tk]
    }
  }
  save.updatedAt = Date.now()
  return { ok: true, message: '整张卡牌进化已重修完成！' }
}

function clampRealmLayer(r: RealmIndex, l: number): { realm: RealmIndex; layer: number } {
  let total = (r - 1) * 9 + (l - 1)
  total = Math.max(0, Math.min(80, total))
  return { realm: (Math.floor(total / 9) + 1) as RealmIndex, layer: (total % 9) + 1 }
}

/**
 * Deterministically generates ONE fixed opponent for the next mainline stage.
 * Once generated and stored in save.mainStage.lockedEnemy, it is NEVER rerolled on refresh, back, or defeat.
 */
export function generateNextMainStageEnemy(
  save: PlayerSaveState,
  isLethal: boolean,
  excludeTemplateId?: string,
): EnemyCandidate {
  const rng = SeededRNG.fromState(save.rngState)
  const regularPool = ENEMIES_44.filter(e => e.type === '核心修士' || e.type === '普通修士')
  const corePool = ENEMIES_44.filter(e => e.type === '核心修士')
  const beastPool = ENEMIES_44.filter(e => e.type === '灵兽')
  const stageNum = save.mainStage?.stageNumber ?? Math.max(1, save.stats.totalWins + 1)

  const pickFrom = (pool: typeof ENEMIES_44[number][]) => {
    const filtered = excludeTemplateId ? pool.filter(e => e.id !== excludeTemplateId) : pool
    return rng.pick(filtered.length > 0 ? filtered : pool)
  }

  let tpl: (typeof ENEMIES_44)[number]
  let targetRealm: RealmIndex = save.realm
  let targetLayer: number = save.layer
  let quality: EnemyQuality
  let mode: EnemyCandidate['mode']
  let specialEncounter: string | undefined

  if (isLethal) {
    // Periodic lethal stage: named core cultivator (or rare spirit beast) slightly above or at peak layer
    const useBeast = stageNum > 6 && rng.chance(0.12)
    tpl = pickFrom(useBeast ? beastPool : corePool)
    const hiPos = clampRealmLayer(save.realm, save.layer + (save.layer < 9 ? 1 : 0))
    targetRealm = hiPos.realm
    targetLayer = hiPos.layer
    quality = save.realm === 1 && save.layer <= 2 ? '精英' : '天骄'
    mode = targetRealm > save.realm ? 'cross_realm' : 'duel'
    specialEncounter = '生死劫关'
  } else {
    // Normal mainline stage: safe, fixed progression opponent matching current realm/layer
    const useBeast = stageNum >= 3 && rng.chance(0.1)
    const preferPool = useBeast ? beastPool : stageNum === 1 ? regularPool : rng.chance(0.45) ? corePool : regularPool
    tpl = pickFrom(preferPool)
    targetRealm = save.realm
    targetLayer = save.layer
    if (stageNum === 1 && save.realm === 1 && save.layer === 1) {
      quality = '普通'
    } else {
      quality = rng.chance(0.4) ? '精英' : '普通'
    }
    mode = 'debate'
  }

  const traits = getTraitsForEnemy(tpl, quality, targetRealm)
  const maxHp = getEnemyMaxHp(targetRealm, targetLayer, quality, tpl.hpFactor)
  const cand: EnemyCandidate = {
    candidateId: `stage_${stageNum}_${isLethal ? 'lethal' : 'normal'}_${save.rngState}_${tpl.id}`,
    templateId: tpl.id,
    name: tpl.name,
    type: tpl.type,
    style: tpl.style,
    quality,
    realm: targetRealm,
    layer: targetLayer,
    element: tpl.element ?? '无',
    maxHp,
    traits,
    mode,
    isLethal,
    baseCultivation: computeCultivationReward(save.realm, save.layer, targetRealm, targetLayer, quality, 1.0),
    baseSpiritStones: computeSpiritStonesReward(targetRealm, quality),
    specialEncounter,
  }
  save.rngState = rng.state
  return cand
}

/**
 * Ensures save.mainStage exists and holds a valid locked opponent.
 * Migrates older V4 saves (which had 3-choice enemyCandidates and no mainStage) cleanly in-place.
 */
export function ensureMainStage(save: PlayerSaveState): MainStageProgress {
  if (!save.mainStage) {
    const existingSafe = Array.isArray(save.enemyCandidates)
      ? save.enemyCandidates.find(c => !c.isLethal) ?? save.enemyCandidates[0]
      : undefined
    let migratedEnemy: EnemyCandidate
    if (existingSafe && ENEMY_BY_ID[existingSafe.templateId]) {
      migratedEnemy = {
        ...existingSafe,
        mode: existingSafe.isLethal ? 'debate' : existingSafe.mode,
        isLethal: false,
      }
    } else {
      migratedEnemy = generateNextMainStageEnemy(save, false)
    }
    save.mainStage = {
      stageNumber: Math.max(1, save.stats.totalWins + 1),
      normalWinsSinceLethal: 0,
      lethalInterval: MAIN_STAGE_CONFIG.normalWinsPerLethal,
      lockedEnemy: migratedEnemy,
    }
    save.enemyCandidates = [migratedEnemy]
    return save.mainStage
  }

  const ms = save.mainStage
  if (!Number.isInteger(ms.stageNumber) || ms.stageNumber < 1) {
    ms.stageNumber = Math.max(1, save.stats.totalWins + 1)
  }
  if (!Number.isInteger(ms.normalWinsSinceLethal) || ms.normalWinsSinceLethal < 0) {
    ms.normalWinsSinceLethal = 0
  }
  if (!Number.isInteger(ms.lethalInterval) || ms.lethalInterval < 1) {
    ms.lethalInterval = MAIN_STAGE_CONFIG.normalWinsPerLethal
  }

  const isPeriodicLethalDue = ms.normalWinsSinceLethal >= ms.lethalInterval
  if (!ms.lockedEnemy || !ENEMY_BY_ID[ms.lockedEnemy.templateId] || ms.lockedEnemy.isLethal !== isPeriodicLethalDue) {
    ms.lockedEnemy = generateNextMainStageEnemy(save, isPeriodicLethalDue, ms.lockedEnemy?.templateId)
  }
  if (
    !Array.isArray(save.enemyCandidates) ||
    save.enemyCandidates.length !== 1 ||
    save.enemyCandidates[0]?.candidateId !== ms.lockedEnemy.candidateId
  ) {
    save.enemyCandidates = [ms.lockedEnemy]
  }
  return ms
}

/**
 * Single source of truth for the next mainline battle preview & launch.
 * If a realm breakthrough trial / nine-heaven tribulation is ready, it takes precedence as the next fight
 * AND replaces any periodic lethal battle due on the same stage (never forcing two lethal fights in a row).
 */
export function getNextMainStageEncounter(save: PlayerSaveState): NextMainStageEncounter {
  const ms = ensureMainStage(save)
  const bt = canStartRealmBreakthrough(save)
  const isPeriodicLethalDue = ms.normalWinsSinceLethal >= ms.lethalInterval

  if (bt.can) {
    const tribStage = bt.isTribulation ? (save.tribulation?.stage ?? 1) : undefined
    const spec = getBreakthroughTrialConfig(save.realm, tribStage ?? 1)
    const tpl = ENEMY_BY_ID[spec.templateId]
    return {
      kind: bt.isTribulation ? 'tribulation' : 'breakthrough',
      stageNumber: ms.stageNumber,
      normalWinsSinceLethal: ms.normalWinsSinceLethal,
      lethalInterval: ms.lethalInterval,
      replacesPeriodicLethal: isPeriodicLethalDue,
      isLethal: true,
      templateId: spec.templateId,
      name: spec.name,
      subtitle: tpl?.title,
      style: tpl?.style ?? '剑',
      quality: spec.quality,
      realm: spec.realm,
      layer: spec.layer,
      maxHp: spec.hp,
      traits: spec.traits.slice(),
      baseCultivation: 0,
      baseSpiritStones: computeSpiritStonesReward(spec.realm, spec.quality),
      tribulationStage: tribStage,
    }
  }

  const enemy = ms.lockedEnemy!
  return {
    kind: isPeriodicLethalDue ? 'periodic_lethal' : 'normal',
    stageNumber: ms.stageNumber,
    normalWinsSinceLethal: ms.normalWinsSinceLethal,
    lethalInterval: ms.lethalInterval,
    replacesPeriodicLethal: false,
    isLethal: enemy.isLethal,
    templateId: enemy.templateId,
    name: enemy.name,
    subtitle: ENEMY_BY_ID[enemy.templateId]?.title,
    style: enemy.style,
    quality: enemy.quality,
    realm: enemy.realm,
    layer: enemy.layer,
    maxHp: enemy.maxHp,
    traits: enemy.traits.slice(),
    baseCultivation: enemy.baseCultivation,
    baseSpiritStones: enemy.baseSpiritStones,
    candidateId: enemy.candidateId,
  }
}

/**
 * Starts the single fixed next mainline battle (normal, periodic lethal, breakthrough trial, or tribulation).
 */
export function startNextMainStageBattle(save: PlayerSaveState): BattleState {
  const enc = getNextMainStageEncounter(save)
  if (enc.kind === 'breakthrough' || enc.kind === 'tribulation') {
    return startBreakthroughBattle(save)
  }
  return startCandidateBattle(save, enc.candidateId!)
}

/**
 * Legacy helper retained for API/test compatibility: returns the single locked next mainline opponent.
 */
export function generateEnemyCandidates(save: PlayerSaveState): EnemyCandidate[] {
  const ms = ensureMainStage(save)
  return ms.lockedEnemy ? [ms.lockedEnemy] : [generateNextMainStageEnemy(save, false)]
}

/**
 * Starts a battle from a candidate, trial, tribulation, reincarnation, endless, inheritance, or event.
 * Consumes temporary opportunities on formal battle entry (NOT reincarnation!).
 */
function launchBattleInternal(
  save: PlayerSaveState,
  opts: {
    mode: BattleState['mode']
    isLethal: boolean
    enemyTemplateId: string
    enemyRealm: RealmIndex
    enemyLayer: number
    enemyQuality: EnemyQuality
    enemyOverrideHp?: number
    enemyOverrideTraits?: string[]
    enemyOverrideName?: string
    tempPresetOverride?: PresetConfig
    contextMeta?: BattleState['contextMeta']
  },
): BattleState {
  const preset = opts.tempPresetOverride ?? getActivePreset(save)
  normalizePreset(save, preset)

  const rng = SeededRNG.fromState(save.rngState)
  const battleSeed = `${save.seed}-b-${save.stats.totalBattles + 1}-${rng.state}`

  const isReincarnation = opts.mode === 'reincarnation'
  const activeZaoHua = isReincarnation ? [] : save.zaoHuaSlots.map(s => s.name)
  const activeDaoLaw = isReincarnation ? null : (save.daoLawSlot?.name ?? null)
  const activeDestiny = isReincarnation ? null : (save.destinySlot?.name ?? null)
  const activeProtect = isReincarnation ? null : (save.protectSlot?.name ?? null)

  // Consume 1 battle charge of temporary opportunities on entry to formal battle (NOT reincarnation!)
  if (!isReincarnation) {
    save.zaoHuaSlots = save.zaoHuaSlots
      .map(s => ({ ...s, remainingBattles: s.remainingBattles - 1 }))
      .filter(s => s.remainingBattles > 0)
    save.daoLawSlot = null
    if (save.destinySlot) {
      save.destinySlot.remainingBattles -= 1
      if (save.destinySlot.remainingBattles <= 0) save.destinySlot = null
    }
  }

  const battle = initBattle({
    battleId: `battle_${save.stats.totalBattles + 1}_${Date.now()}_${rng.state}`,
    mode: opts.mode,
    isLethal: opts.isLethal,
    seed: battleSeed,
    rngState: rng.state,
    playerRealm: save.realm,
    playerLayer: save.layer,
    playerDaoLevel: save.daoLevel,
    playerAscended: save.ascended,
    manualId: preset.manualId,
    equipmentId: preset.equipmentId,
    useBodyAsWeapon: preset.useBodyAsWeapon,
    moveId: preset.moveId,
    treasureIds: preset.treasureIds,
    natalAuxIds: preset.natalAuxIds,
    natalTreasureId: preset.natalTreasureId,
    enabledAuxIds: preset.enabledAuxIds,
    cards: save.ownedCards,
    enemyTemplateId: opts.enemyTemplateId,
    enemyRealm: opts.enemyRealm,
    enemyLayer: opts.enemyLayer,
    enemyQuality: opts.enemyQuality,
    enemyOverrideHp: opts.enemyOverrideHp,
    enemyOverrideTraits: opts.enemyOverrideTraits,
    enemyOverrideName: opts.enemyOverrideName,
    activeZaoHua,
    activeDaoLaw,
    activeDestiny,
    activeProtect,
    contextMeta: opts.contextMeta,
  })

  save.rngState = battle.rngState
  save.activeBattle = battle
  save.updatedAt = Date.now()
  return battle
}

export function startCandidateBattle(save: PlayerSaveState, candidateId: string): BattleState {
  const cand = save.enemyCandidates.find(c => c.candidateId === candidateId)
  if (!cand) throw new Error('无效的挑战对手')
  return launchBattleInternal(save, {
    mode: cand.mode,
    isLethal: cand.isLethal,
    enemyTemplateId: cand.templateId,
    enemyRealm: cand.realm,
    enemyLayer: cand.layer,
    enemyQuality: cand.quality,
    enemyOverrideHp: cand.maxHp,
    enemyOverrideTraits: cand.traits,
    contextMeta: { enemyCandidateId: cand.candidateId },
  })
}

export function canStartRealmBreakthrough(save: PlayerSaveState): { can: boolean; isTribulation: boolean; reason?: string } {
  if (save.ascended) return { can: false, isTribulation: false, reason: '已渡劫飞升' }
  if (save.layer < 9) return { can: false, isTribulation: false, reason: `需修炼至${REALM_NAMES[save.realm - 1]}九层` }
  const req = getRequiredCultivation(save.realm, 9)
  if (save.cultivation < req) return { can: false, isTribulation: false, reason: `修为需达到 ${req}（当前 ${save.cultivation}）` }
  return { can: true, isTribulation: save.realm === 9 }
}

export function startBreakthroughBattle(save: PlayerSaveState): BattleState {
  const check = canStartRealmBreakthrough(save)
  if (!check.can) throw new Error(check.reason ?? '尚未满足境界突破条件')
  if (check.isTribulation) {
    if (!save.tribulation || !save.tribulation.active) {
      save.tribulation = { active: true, stage: 1, completedStages: 0 }
    }
    const spec = getBreakthroughTrialConfig(9, save.tribulation.stage)
    return launchBattleInternal(save, {
      mode: 'tribulation',
      isLethal: true,
      enemyTemplateId: spec.templateId,
      enemyRealm: spec.realm,
      enemyLayer: spec.layer,
      enemyQuality: spec.quality,
      enemyOverrideName: spec.name,
      enemyOverrideHp: spec.hp,
      enemyOverrideTraits: spec.traits,
      contextMeta: { tribulationStage: save.tribulation.stage },
    })
  } else {
    const spec = getBreakthroughTrialConfig(save.realm)
    return launchBattleInternal(save, {
      mode: 'breakthrough',
      isLethal: true,
      enemyTemplateId: spec.templateId,
      enemyRealm: spec.realm,
      enemyLayer: spec.layer,
      enemyQuality: spec.quality,
      enemyOverrideName: spec.name,
      enemyOverrideHp: spec.hp,
      enemyOverrideTraits: spec.traits,
    })
  }
}

export function startEndlessBattle(save: PlayerSaveState, floor?: number): BattleState {
  if (!save.ascended) throw new Error('飞升后解锁无尽问道')
  const targetFloor = Math.max(1, Math.min(save.endlessHighestFloor + 1, floor ?? save.endlessSelectedFloor))
  save.endlessSelectedFloor = targetFloor
  const rng = SeededRNG.fromState(save.rngState)
  const pool = ENEMIES_44.filter(e => e.type === '核心修士')
  const tpl = pool[(targetFloor - 1) % pool.length]
  const isSpecial = targetFloor % 10 === 0
  const quality: EnemyQuality = isSpecial ? '绝世' : '天骄'
  const hp = getEndlessEnemyMaxHp(targetFloor, tpl.hpFactor)
  save.rngState = rng.state
  return launchBattleInternal(save, {
    mode: 'endless',
    isLethal: false, // V4 ruling: 无尽问道统一安全，无死亡惩罚
    enemyTemplateId: tpl.id,
    enemyRealm: 9,
    enemyLayer: 9,
    enemyQuality: quality,
    enemyOverrideHp: hp,
    enemyOverrideName: isSpecial ? `问道试炼·第${targetFloor}层 ${tpl.name}` : `无尽第${targetFloor}层 · ${tpl.name}`,
    contextMeta: { endlessFloor: targetFloor },
  })
}

export function getAvailableInheritances(save: PlayerSaveState) {
  return INHERITANCE_CHALLENGES.map(ch => {
    const owned = Boolean(save.ownedCards[ch.cardId])
    const unlocked =
      save.ascended || save.realm >= ch.realm || save.earlyUnlockedInheritances.includes(ch.cardId)
    return { ...ch, owned, unlocked }
  })
}

export function startInheritanceBattle(save: PlayerSaveState, cardId: string): BattleState {
  const ch = INHERITANCE_CHALLENGES.find(c => c.cardId === cardId)
  if (!ch) throw new Error('无效的传承挑战')
  const unlocked = save.ascended || save.realm >= ch.realm || save.earlyUnlockedInheritances.includes(cardId)
  if (!unlocked) throw new Error(`需达到${REALM_NAMES[ch.realm - 1]}境界开放此传承挑战`)
  return launchBattleInternal(save, {
    mode: 'inheritance',
    isLethal: false,
    enemyTemplateId: ch.enemyTemplateId,
    enemyRealm: Math.min(save.realm, ch.realm) as RealmIndex,
    enemyLayer: 5,
    enemyQuality: ch.quality,
    enemyOverrideName: `${ch.title} · ${ENEMY_BY_ID[ch.enemyTemplateId]?.name}`,
    contextMeta: { inheritanceCardId: cardId },
  })
}

/**
 * Generates 3 distinct OpportunityChoices across at least 2 categories, enforcing:
 * - Quality weights by enemyQuality
 * - 30-win 旷世+ pity (winsSinceKuangShi >= 30)
 * - Filtering out already owned cosmetics/cards and invalid respecs
 */
export function generateOpportunityChoices(
  save: PlayerSaveState,
  enemyQuality: EnemyQuality,
  rng: SeededRNG,
  forceKuangShiPlus = false,
  updatePity = true,
): OpportunityChoice[] {
  const eligible = OPPORTUNITIES_75.filter(o => isOpportunityEligible(save, o.name))
  const weights = OPPORTUNITY_QUALITY_WEIGHTS[enemyQuality]
  const qualities: OpportunityQuality[] = ['寻常', '灵妙', '珍稀', '旷世', '天命']

  const pickQuality = (minKuangShi: boolean): OpportunityQuality => {
    if (minKuangShi) {
      const kW = weights['旷世']
      const tW = weights['天命']
      return rng.next() * (kW + tW) < tW ? '天命' : '旷世'
    }
    return rng.pickWeighted(qualities, q => weights[q])
  }

  const chosen: typeof OPPORTUNITIES_75[number][] = []
  const usedNames = new Set<string>()

  for (let i = 0; i < 3; i++) {
    const needKuangShi = i === 0 && (forceKuangShiPlus || save.winsSinceKuangShi >= 30)
    const targetQ = pickQuality(needKuangShi)
    let pool = eligible.filter(o => !usedNames.has(o.name) && o.quality === targetQ)
    // On 3rd choice, enforce at least 2 distinct categories across the 3 options
    if (i === 2 && chosen.length === 2 && chosen[0].category === chosen[1].category) {
      const diffCat = pool.filter(o => o.category !== chosen[0].category)
      if (diffCat.length > 0) pool = diffCat
      else {
        const anyDiffCat = eligible.filter(o => !usedNames.has(o.name) && o.category !== chosen[0].category)
        if (anyDiffCat.length > 0) pool = anyDiffCat
      }
    }
    if (pool.length === 0) {
      pool = eligible.filter(o => !usedNames.has(o.name))
    }
    if (pool.length === 0) break
    const pick = rng.pick(pool)
    usedNames.add(pick.name)
    chosen.push(pick)
  }

  if (updatePity) {
    const hasKuangShiPlus = chosen.some(c => c.quality === '旷世' || c.quality === '天命')
    if (hasKuangShiPlus) save.winsSinceKuangShi = 0
    else save.winsSinceKuangShi += 1
  }

  return chosen.map(o => ({
    id: o.id,
    name: o.name,
    category: o.category,
    quality: o.quality,
    ruleText: o.ruleText,
    duration: o.duration,
  }))
}

export function isOpportunityEligible(save: PlayerSaveState, oppName: string): boolean {
  const def = OPPORTUNITY_BY_NAME[oppName]
  if (!def) return false
  if (def.cosmeticType === 'title' && save.unlockedTitles.includes(def.cosmeticId!)) return false
  if (def.cosmeticType === 'effect' && save.unlockedEffects.includes(def.cosmeticId!)) return false
  if (def.cosmeticType === 'cardBack' && save.unlockedCardBacks.includes(def.cosmeticId!)) return false

  const unownedNormalAux = CARDS_48.filter(
    c => c.category === 'auxiliary' && c.unlockMethod !== 'inheritance' && (save.ascended || save.realm >= c.unlockRealm) && !save.ownedCards[c.id],
  )
  const unownedEquip = CARDS_48.filter(
    c => c.category === 'equipment' && (save.realm > 1 || save.layer >= 2 || save.ascended) && !save.ownedCards[c.id],
  )
  const unownedMoves = CARDS_48.filter(
    c => c.category === 'move' && (save.realm > 1 || save.layer >= 3 || save.ascended) && !save.ownedCards[c.id],
  )

  if (oppName === '无名古卷' || oppName === '五行秘藏' || oppName === '万象归藏') return unownedNormalAux.length > 0
  if (oppName === '神兵遗藏') return unownedEquip.length > 0
  if (oppName === '武道残篇') return unownedMoves.length > 0
  if (oppName === '仙人指路') {
    const nextRealmInh = INHERITANCE_CHALLENGES.filter(
      ch => ch.realm === save.realm + 1 && !save.ownedCards[ch.cardId] && !save.earlyUnlockedInheritances.includes(ch.cardId),
    )
    return nextRealmInh.length > 0
  }
  if (oppName === '洗灵归元') return Object.values(save.ownedCards).some(c => c.grade >= 2)
  if (oppName === '天道重塑' || oppName === '混元归一' || oppName === '一念通玄') {
    return Object.values(save.ownedCards).some(c => c.grade >= 2)
  }
  return true
}

function addCultivationWithAutoLayer(save: PlayerSaveState, amount: number): boolean {
  if (amount <= 0 || save.ascended) return false
  save.cultivation += Math.round(amount)
  let leveled = false
  while (save.layer < 9) {
    const req = getRequiredCultivation(save.realm, save.layer)
    if (save.cultivation >= req) {
      save.cultivation -= req
      save.layer += 1
      leveled = true
      // 炼气九层圆满时自动领悟仍未获得的招式 (原文 L17580)
      if (save.realm === 1 && save.layer === 9) {
        for (const mid of ['card_11', 'card_12', 'card_13']) {
          if (!save.ownedCards[mid]) save.ownedCards[mid] = makeOwnedCard(mid, Date.now())
        }
      }
    } else {
      break
    }
  }
  return leveled
}

function checkFirstTreasureUnlock(save: PlayerSaveState): void {
  if (save.firstTreasureClaimed) return
  const preset = getActivePreset(save)
  const slots = getUnlockedTreasureSlots(save.realm, preset.manualId)
  if (slots >= 1) {
    const eligible = save.realm >= 3 ? ['card_14', 'card_15', 'card_16', 'card_17'] : ['card_14', 'card_15']
    const unowned = eligible.filter(id => !save.ownedCards[id])
    if (unowned.length > 0 && !save.pendingPicker) {
      save.pendingPicker = {
        kind: 'pick_first_treasure',
        title: '初开法宝槽 · 任选一件传承法宝',
        options: unowned,
      }
    }
  }
}

function checkCardLv70HiddenEvents(save: PlayerSaveState): string[] {
  const triggered: string[] = []
  const max70Count = Object.values(save.ownedCards).filter(c => c.grade >= 6 && c.level >= 70).length
  if (max70Count >= 1 && !save.hiddenEventsDone.includes('he_first_lv70')) {
    save.hiddenEventsDone.push('he_first_lv70')
    if (!save.unlockedTitles.includes('一法万年')) save.unlockedTitles.push('一法万年')
    triggered.push('一法万年')
  }
  if (max70Count >= 48 && !save.hiddenEventsDone.includes('he_all_48_lv70')) {
    save.hiddenEventsDone.push('he_all_48_lv70')
    if (!save.unlockedTitles.includes('万法归一')) save.unlockedTitles.push('万法归一')
    if (!save.unlockedEffects.includes('万法归一')) save.unlockedEffects.push('万法归一')
    triggered.push('万法归一')
  }
  return triggered
}

/**
 * Settles a finished battle (victory or defeat). Strictly idempotent via battle.battleId!
 */
export function settleFinishedBattle(save: PlayerSaveState): {
  kind: 'victory' | 'defeat' | 'reincarnation_step' | 'tribulation_next' | 'event_done' | 'already_settled'
  message: string
} {
  const battle = save.activeBattle
  if (!battle || battle.status === 'ongoing') return { kind: 'already_settled', message: '战斗尚未结束' }
  if (save.lastSettlementId === battle.battleId) return { kind: 'already_settled', message: '已结算' }

  // Sync RNG & stats
  save.rngState = battle.rngState
  save.stats.totalBattles += 1
  if (battle.peakStrikeDamage > save.stats.peakDamage) {
    save.stats.peakDamage = battle.peakStrikeDamage
    save.stats.peakDamageEnemy = battle.enemy.name
  }
  // If protectSlot was consumed during battle (回天一念/向死而生/涅槃重生/逆转乾坤), clear it on save!
  if (battle.flags.destinyReviveUsed && save.protectSlot) {
    save.protectSlot = null
  }

  // Update enemy encounter record
  const rec = save.enemyRecords[battle.enemy.templateId] ?? {
    templateId: battle.enemy.templateId,
    encounters: 0,
    wins: 0,
    losses: 0,
    peakDamage: 0,
  }
  rec.encounters += 1
  if (battle.peakStrikeDamage > rec.peakDamage) rec.peakDamage = battle.peakStrikeDamage
  save.enemyRecords[battle.enemy.templateId] = rec

  const isWin = battle.status === 'victory'
  save.lastSettlementId = battle.battleId
  save.activeBattle = null

  // ---- Special Mode 1: Reincarnation (ZERO rewards, ZERO nesting!) ----
  if (battle.mode === 'reincarnation' && save.reincarnation) {
    const idx = (battle.contextMeta?.reincarnationStage ?? 1) - 1
    save.reincarnation.stageResults[idx] = isWin ? 'win' : 'loss'
    if (isWin) {
      save.reincarnation.wins += 1
      save.stats.reincarnationTrialWins += 1
    }
    if (save.reincarnation.stage < 3) {
      save.reincarnation.stage = (save.reincarnation.stage + 1) as 1 | 2 | 3
    } else {
      save.reincarnation.stage = 4
      finalizeReincarnation(save)
    }
    save.updatedAt = Date.now()
    return { kind: 'reincarnation_step', message: isWin ? '轮回试炼胜出' : '轮回试炼落败' }
  }

  // ---- Special Mode 2: Event Battle (NO normal 3-choice/cultivation/stones/card XP per V3/V4 spec!) ----
  if (battle.mode === 'event' && save.pendingEvent) {
    const evDef = EVENT_BRANCH_BY_NAME[save.pendingEvent.name]
    const ch = evDef?.choices[save.pendingEvent.chosenIndex ?? 0]
    if (isWin) {
      save.stats.totalWins += 1
      rec.wins += 1
      const totalFights = ch?.battleCount ?? 1
      if (save.pendingEvent.stage < totalFights) {
        save.pendingEvent.stage += 1
        save.updatedAt = Date.now()
        return { kind: 'event_done', message: `${save.pendingEvent.name} 第${save.pendingEvent.stage - 1}阵获胜，准备下一阵！` }
      }
      // Grant event reward once
      const rewardName =
        ch?.rewardOppName && isOpportunityEligible(save, ch.rewardOppName)
          ? ch.rewardOppName
          : (ch?.fallbackOppName ?? ch?.rewardOppName)
      save.pendingEvent.completed = true
      save.pendingEvent.resultSummary = rewardName ? `获胜！获得机缘「${rewardName}」` : '获胜！'
      if (rewardName) applyOpportunityReward(save, rewardName)
      save.pendingEvent = null
      save.updatedAt = Date.now()
      return { kind: 'event_done', message: rewardName ? `奇遇得胜，获得「${rewardName}」` : '奇遇得胜' }
    } else {
      save.stats.totalLosses += 1
      rec.losses += 1
      save.pendingEvent = null
      if (battle.isLethal) {
        return handleLethalDefeat(save, battle)
      }
      save.updatedAt = Date.now()
      return { kind: 'defeat', message: '奇遇挑战未成，安然退回。' }
    }
  }

  // ---- Defeat Handling ----
  if (!isWin) {
    save.stats.totalLosses += 1
    rec.losses += 1
    if (battle.isLethal) {
      return handleLethalDefeat(save, battle)
    }
    // Safe defeat: partial cultivation by enemy HP lost ratio + 50% card play XP, NO opportunities
    const lostRatio = Math.max(0, Math.min(1, (battle.enemy.maxHp - battle.enemy.hp) / Math.max(1, battle.enemy.maxHp)))
    let failPct = 0
    if (lostRatio >= 0.8) failPct = 0.20
    else if (lostRatio >= 0.6) failPct = 0.15
    else if (lostRatio >= 0.4) failPct = 0.10
    else if (lostRatio >= 0.2) failPct = 0.05
    if (failPct > 0 && battle.mode !== 'endless') {
      const baseCult = computeCultivationReward(save.realm, save.layer, battle.enemy.realm, battle.enemy.layer, battle.enemy.quality, failPct)
      addCultivationWithAutoLayer(save, baseCult)
    }
    grantBattleCardGrowth(save, battle, false)
    save.updatedAt = Date.now()
    return { kind: 'defeat', message: '此次斗法惜败，已结算部分参悟。' }
  }

  // ---- Victory Handling ----
  save.stats.totalWins += 1
  rec.wins += 1
  if (!rec.firstDefeatRealm) rec.firstDefeatRealm = `${REALM_NAMES[save.realm - 1]}${save.layer}层`
  if (battle.enemy.realm > save.realm) save.stats.crossRealmWins += 1

  // Hidden Events Check
  const hiddenTriggered: string[] = []
  const grantHidden = (id: string, title?: string, effect?: string, extraDaoYuan = 0) => {
    if (save.hiddenEventsDone.includes(id)) return
    save.hiddenEventsDone.push(id)
    if (title && !save.unlockedTitles.includes(title)) save.unlockedTitles.push(title)
    if (effect && !save.unlockedEffects.includes(effect)) save.unlockedEffects.push(effect)
    if (extraDaoYuan > 0) save.daoYuan += extraDaoYuan
    const def = HIDDEN_EVENTS_8.find(h => h.id === id)
    if (def) {
      hiddenTriggered.push(def.name)
      save.chronicles.unshift({
        id: `chr_${Date.now()}_${id}`,
        timestamp: Date.now(),
        kind: 'hidden',
        title: `隐藏奇缘 · ${def.name}`,
        detail: def.rewardText,
      })
    }
  }
  if (battle.lastStrike?.isOneShotKill && battle.enemy.quality === '天骄' && battle.enemy.realm >= save.realm) {
    grantHidden('he_oneshot_tianjiao', '一剑惊世')
  }
  if (battle.lastStrike?.resonances.some(g => g.name === '五行归一')) {
    grantHidden('he_five_unity', '五行证道')
  }
  if (battle.flags.destinyTriggered) {
    grantHidden('he_destiny_comeback', '向死而生', undefined, 2)
  }
  if (battle.flags.treasuresTriggeredThisBattle.length >= 3) {
    grantHidden('he_three_treasures', '万宝朝宗', '万宝朝宗')
  }
  if (battle.enemy.realm > save.realm && battle.enemy.quality === '绝世') {
    grantHidden('he_cross_jueshi', '逆境登仙', undefined, 5)
  }

  // Special Victory: 九重天劫 stages 1 & 2 -> advance stage (no duplicate rewards!)
  if (battle.mode === 'tribulation' && save.tribulation) {
    save.tribulation.completedStages += 1
    if (save.tribulation.stage < 3) {
      save.tribulation.stage = (save.tribulation.stage + 1) as 1 | 2 | 3
      save.updatedAt = Date.now()
      return { kind: 'tribulation_next', message: `渡过第${save.tribulation.stage - 1}重天劫！可调整配置迎战下一劫。` }
    } else {
      // ASCENSION!!
      save.tribulation = null
      save.ascended = true
      save.daoYuan += 10
      if (!save.unlockedTitles.includes('飞升道君')) save.unlockedTitles.push('飞升道君')
      if (save.stats.neverDied && !save.unlockedTitles.includes('不入轮回')) save.unlockedTitles.push('不入轮回')
      if (save.stats.failedTribulationThenRevived && !save.unlockedTitles.includes('命不由天')) save.unlockedTitles.push('命不由天')
      save.chronicles.unshift({
        id: `chr_${Date.now()}_ascend`,
        timestamp: Date.now(),
        kind: 'ascension',
        title: '渡劫飞升 · 万法归真',
        detail: '历经九重天劫，终证仙道，开启无尽问道！',
      })
    }
  }

  // Special Victory: Realm Breakthrough (1..8 -> next realm layer 1, preserve overflow cultivation!)
  let realmLeveledUp = false
  let daoYuanGained = 0
  if (battle.mode === 'breakthrough' && save.realm < 9) {
    const req = getRequiredCultivation(save.realm, 9)
    save.cultivation = Math.max(0, save.cultivation - req)
    save.realm = (save.realm + 1) as RealmIndex
    save.layer = 1
    realmLeveledUp = true
    daoYuanGained += 3
    save.daoYuan += 3
    // Re-apply any overflow cultivation to new realm layers
    addCultivationWithAutoLayer(save, 0)
    // 筑基期若仍有未拥有装备则允许选一件，且检查法宝槽解锁
    checkFirstTreasureUnlock(save)
    normalizePreset(save, getActivePreset(save))
    save.chronicles.unshift({
      id: `chr_${Date.now()}_realm_${save.realm}`,
      timestamp: Date.now(),
      kind: 'realm',
      title: `境界突破 · ${REALM_NAMES[save.realm - 1]}`,
      detail: `通过境界试炼，晋升${REALM_NAMES[save.realm - 1]}一层！`,
    })
  }

  // Special Victory: Inheritance Challenge unlocks target card!
  let newCardUnlocked: string | undefined
  if (battle.mode === 'inheritance' && battle.contextMeta?.inheritanceCardId) {
    const cid = battle.contextMeta.inheritanceCardId
    if (!save.ownedCards[cid]) {
      save.ownedCards[cid] = makeOwnedCard(cid, Date.now())
      newCardUnlocked = cid
      daoYuanGained += 2
      save.daoYuan += 2
    }
    if (!save.completedInheritances.includes(cid)) save.completedInheritances.push(cid)
  }

  // Special Victory: Endless Mode Dao Exp & independent manual record!
  let daoExpGained = 0
  let cultivationGained = 0
  if (battle.mode === 'endless') {
    const fl = battle.contextMeta?.endlessFloor ?? 1
    if (fl > save.endlessHighestFloor) save.endlessHighestFloor = fl
    const prevManualBest = save.endlessManualRecords[battle.manualId] ?? 0
    if (fl > prevManualBest) save.endlessManualRecords[battle.manualId] = fl
    save.endlessSelectedFloor = Math.min(save.endlessHighestFloor + 1, fl + 1)

    daoExpGained = Math.round(500 * (1 + 0.025 * (fl - 1))) * (fl % 10 === 0 ? 3 : 1)
    save.daoExp += daoExpGained
    while (save.daoExp >= getRequiredDaoExp(save.daoLevel)) {
      save.daoExp -= getRequiredDaoExp(save.daoLevel)
      save.daoLevel += 1
    }
  } else if (battle.mode !== 'breakthrough' && battle.mode !== 'tribulation') {
    cultivationGained = computeCultivationReward(
      save.realm,
      save.layer,
      battle.enemy.realm,
      battle.enemy.layer,
      battle.enemy.quality,
      1.0,
    )
    if (addCultivationWithAutoLayer(save, cultivationGained)) realmLeveledUp = true
  }

  const spiritStonesGained = computeSpiritStonesReward(battle.enemy.realm, battle.enemy.quality)
  save.spiritStones += spiritStonesGained

  const cardExpGains = grantBattleCardGrowth(save, battle, true)
  hiddenTriggered.push(...checkCardLv70HiddenEvents(save))
  checkFirstTreasureUnlock(save)

  // Generate persistent 3-choice opportunities
  const rng = SeededRNG.fromState(save.rngState)
  const choices = generateOpportunityChoices(save, battle.enemy.quality, rng)
  save.rngState = rng.state

  // Advance fixed mainline stage ONLY on mainline victories (NEVER on endless / inheritance / event!)
  const isMainlineVictory =
    battle.mode === 'spar' ||
    battle.mode === 'debate' ||
    battle.mode === 'duel' ||
    battle.mode === 'cross_realm' ||
    battle.mode === 'breakthrough' ||
    battle.mode === 'tribulation'
  if (isMainlineVictory) {
    const ms = ensureMainStage(save)
    ms.stageNumber += 1
    if (battle.isLethal || battle.mode === 'breakthrough' || battle.mode === 'tribulation') {
      // Winning a periodic lethal fight OR a breakthrough/tribulation trial resets the normal-win cycle
      ms.normalWinsSinceLethal = 0
    } else {
      ms.normalWinsSinceLethal += 1
    }
    const nextIsLethal = ms.normalWinsSinceLethal >= ms.lethalInterval
    ms.lockedEnemy = generateNextMainStageEnemy(save, nextIsLethal, battle.enemy.templateId)
    save.enemyCandidates = [ms.lockedEnemy]
  }

  const reward: PendingVictoryReward = {
    settlementId: battle.battleId,
    enemyName: battle.enemy.name,
    enemyQuality: battle.enemy.quality,
    enemyRealm: battle.enemy.realm,
    enemyLayer: battle.enemy.layer,
    battleMode: battle.mode,
    cultivationGained,
    daoExpGained,
    spiritStonesGained,
    daoYuanGained,
    cardExpGains,
    realmLeveledUp,
    choices,
    rerolled: false,
    claimed: false,
    newCardUnlocked,
    hiddenEventsTriggered: hiddenTriggered,
  }
  save.pendingReward = reward
  save.updatedAt = Date.now()
  return { kind: 'victory', message: '问道得胜！请选择天道机缘。' }
}

/**
 * Grants battle card XP & mastery, implementing ALL 14 post-battle evolution nodes:
 * card_01_3C, card_04_2A, card_04_2B, card_17_1A..5A, card_17_1B..5B!
 */
function grantBattleCardGrowth(
  save: PlayerSaveState,
  battle: BattleState,
  isWin: boolean,
): PendingVictoryReward['cardExpGains'] {
  const realmFactor = REALM_CARD_XP_FACTOR[save.realm - 1]
  const diffFactor = getDifficultyFactor(save.realm, save.layer, battle.enemy.realm, battle.enemy.layer)
  const xpDiffMul = diffFactor <= 0.1 ? 0.2 : diffFactor < 1 ? 0.6 : diffFactor === 1 ? 1.0 : diffFactor < 2 ? 1.5 : 2.0
  const failScale = isWin ? 1.0 : 0.5

  const hasCauldron = battle.treasureIds.includes('card_17')
  const cauldron = hasCauldron ? battle.cards['card_17'] : undefined
  const cauldronAuxBonus = hasCauldron && cauldron ? 0.10 + 0.005 * (cauldron.level - 1) : 0
  const c17_1A = hasCauldron && hasEvo(battle, 'card_17', 1, 'A')
  const c17_2A = hasCauldron && hasEvo(battle, 'card_17', 2, 'A')
  const c17_3A = hasCauldron && hasEvo(battle, 'card_17', 3, 'A')
  const c17_4A = hasCauldron && hasEvo(battle, 'card_17', 4, 'A')
  const c17_5A = hasCauldron && hasEvo(battle, 'card_17', 5, 'A')
  const c17_1B = hasCauldron && hasEvo(battle, 'card_17', 1, 'B')
  const c17_2B = hasCauldron && hasEvo(battle, 'card_17', 2, 'B')
  const c17_3B = hasCauldron && hasEvo(battle, 'card_17', 3, 'B')
  const c17_4B = hasCauldron && hasEvo(battle, 'card_17', 4, 'B')
  const c17_5B = hasCauldron && hasEvo(battle, 'card_17', 5, 'B')

  const c01_3C = battle.manualId === 'card_01' && hasEvo(battle, 'card_01', 3, 'C')
  const c04_2A = battle.manualId === 'card_04' && hasEvo(battle, 'card_04', 2, 'A')
  const c04_2B = battle.manualId === 'card_04' && hasEvo(battle, 'card_04', 2, 'B')

  const gains: PendingVictoryReward['cardExpGains'] = []
  const playedAuxList = Object.keys(battle.flags.cardsPlayedCount).filter(id => CARD_BY_ID[id]?.category === 'auxiliary')

  const applyToCard = (cardId: string, baseExp: number, masteryAdd: number, wasPlayed: boolean) => {
    const owned = save.ownedCards[cardId]
    if (!owned) return
    const def = CARD_BY_ID[cardId]
    const catchUp = getCatchUpMultiplier(save, cardId)
    let bonusMul = 1.0
    if (def.category === 'auxiliary') {
      if (wasPlayed) bonusMul += cauldronAuxBonus + (c17_1A ? 0.20 : 0) + (c17_5A ? 1.0 : 0)
      if (battle.natalAuxIds.includes(cardId) && c01_3C) bonusMul += 1.0
    } else if (def.category === 'equipment') {
      if (c04_2A) bonusMul += 0.50
      if (c17_3A) bonusMul += 0.50
      if (c17_5A) bonusMul += 1.0
    } else if (def.category === 'treasure') {
      if (battle.manualId === 'card_04') bonusMul += 0.50 // 器修基础×1.5
      if (c04_2B) bonusMul += 0.50
      if (battle.natalTreasureId === cardId) bonusMul += 0.25
      if (c17_5A) bonusMul += 1.0
    } else if (def.category === 'manual' || def.category === 'move') {
      if (c17_3A) bonusMul += 0.50
      if (c17_5A) bonusMul += 1.0
    }
    if (c17_4A && catchUp >= 2.0) bonusMul += 1.0 // 低于同类最高20级+100%

    const finalExp = Math.round(baseExp * realmFactor * xpDiffMul * catchUp * bonusMul * failScale)
    let finalMastery = masteryAdd
    if (finalMastery > 0 && c17_3B) finalMastery += 1

    const { levelBefore, levelAfter } = addCardExp(owned, finalExp)
    owned.mastery += finalMastery
    if (wasPlayed) owned.timesPlayed += battle.flags.cardsPlayedCount[cardId] ?? 1
    if (isWin) owned.timesWon += 1
    if (battle.peakStrikeDamage > owned.bestContribution) owned.bestContribution = battle.peakStrikeDamage

    if (finalExp > 0 || finalMastery > 0) {
      gains.push({ cardId, exp: finalExp, mastery: finalMastery, levelBefore, levelAfter })
    }
  }

  // Fixed cards (manual +20, equip +15 [not 以身为器], move +15, treasures +15)
  applyToCard(battle.manualId, isWin ? 20 : 10, battle.flags.masteryGains[battle.manualId] ?? 0, true)
  if (battle.equipmentId && !battle.useBodyAsWeapon) {
    applyToCard(battle.equipmentId, isWin ? 15 : 8, battle.flags.masteryGains[battle.equipmentId] ?? 0, true)
  }
  applyToCard(battle.moveId, isWin ? 15 : 8, battle.flags.masteryGains[battle.moveId] ?? 0, true)
  for (const tid of battle.treasureIds) {
    applyToCard(tid, isWin ? 15 : 8, battle.flags.masteryGains[tid] ?? 0, true)
  }

  // Auxiliary cards drawn or played
  const auxToProcess = new Set([...battle.flags.cardsDrawnSet, ...playedAuxList])
  for (const cid of auxToProcess) {
    const playCount = battle.flags.cardsPlayedCount[cid] ?? 0
    const wasPlayed = playCount > 0
    let baseExp = wasPlayed ? playCount * 5 : 1 + (c17_2A ? 2 : 0)
    if (isWin && battle.natalAuxIds.includes(cid)) baseExp += 5
    let mGain = battle.flags.masteryGains[cid] ?? 0
    if (mGain > 0) baseExp += Math.min(playCount || 1, mGain) * 3
    if (isWin && battle.natalAuxIds.includes(cid)) {
      if (c17_1B) mGain += 1
      if (c17_4B) mGain += 3
    }
    if (isWin && wasPlayed && c17_5B) mGain += 2
    if (isWin && wasPlayed && c17_2B && cid === playedAuxList[0]) mGain += 2
    applyToCard(cid, baseExp, mGain, wasPlayed)
  }

  return gains
}

function handleLethalDefeat(save: PlayerSaveState, battle: BattleState): { kind: 'defeat'; message: string } {
  // Check death protection (金蝉脱壳 / 替死神符)
  if (save.protectSlot && (save.protectSlot.name === '金蝉脱壳' || save.protectSlot.name === '替死神符')) {
    const usedName = save.protectSlot.name
    save.protectSlot = null
    if (battle.mode === 'tribulation') save.tribulation = null
    save.updatedAt = Date.now()
    return { kind: 'defeat', message: `护命机缘「${usedName}」触发，无损脱离生死斗法！` }
  }

  const specialNoLoss = save.protectSlot?.name === '天命不绝'
  if (specialNoLoss) save.protectSlot = null

  save.stats.neverDied = false
  save.stats.reincarnationCount += 1
  if (!save.unlockedTitles.includes('初渡忘川')) save.unlockedTitles.push('初渡忘川')
  if (save.stats.reincarnationCount >= 9 && !save.unlockedTitles.includes('九世归来')) {
    save.unlockedTitles.push('九世归来')
  }

  const fromTribulation = battle.mode === 'tribulation'
  if (fromTribulation) save.tribulation = null

  // Do NOT prematurely regenerate mainStage.lockedEnemy here before reincarnation settles:
  // finalizeReincarnation() will update mainStage & lockedEnemy strictly AFTER the player's
  // final post-reincarnation realm/layer/cultivation is determined.
  save.reincarnation = {
    active: true,
    stage: 1,
    wins: 0,
    stageResults: ['pending', 'pending', 'pending'],
    deathRealm: save.realm,
    deathLayer: save.layer,
    deathCultivation: save.cultivation,
    deathCultivationReq: getRequiredCultivation(save.realm, save.layer),
    deathDaoLevel: save.daoLevel,
    ascended: save.ascended,
    fromTribulation,
    specialNoLoss,
    summaryApplied: false,
  }
  save.updatedAt = Date.now()
  return { kind: 'defeat', message: '身死道消，踏入三世轮回！' }
}

export function startReincarnationStage(save: PlayerSaveState): BattleState {
  const r = save.reincarnation
  if (!r || !r.active || r.stage > 3) throw new Error('当前不在轮回试炼中')
  const stg = REINCARNATION_STAGES[r.stage - 1]
  const preset = getActivePreset(save)
  const rng = SeededRNG.fromState(save.rngState)

  // Stage 2: 今生·心魔劫 counter traits for current manual
  let traits: string[] | undefined
  if (r.stage === 2) {
    const counterByManual: Record<string, string[]> = {
      card_01: ['剑气护体', '金刚之躯'],
      card_02: ['五行轮转', '同源压制'],
      card_03: ['生生不息', '天魔威压'],
      card_04: ['镇灵宝塔', '万法侵蚀'],
      card_05: ['不灭道体', '魔气侵染'],
    }
    traits = counterByManual[preset.manualId] ?? ['剑气护体', '万法侵蚀']
  }

  const tpl = rng.pick(ENEMIES_44.filter(e => e.type === '核心修士'))
  const hp = getEnemyMaxHp(r.deathRealm, r.deathLayer, stg.quality, stg.hpFactor)
  save.rngState = rng.state

  return launchBattleInternal(save, {
    mode: 'reincarnation',
    isLethal: false, // NEVER nested reincarnation!
    enemyTemplateId: tpl.id,
    enemyRealm: r.deathRealm,
    enemyLayer: r.deathLayer,
    enemyQuality: stg.quality,
    enemyOverrideHp: hp,
    enemyOverrideName: `${stg.title} · ${stg.enemyName}`,
    enemyOverrideTraits: traits,
    contextMeta: { reincarnationStage: r.stage as 1 | 2 | 3 },
  })
}

/**
 * Applies V4 Reincarnation Penalty Ruling (exact 40% example!):
 * - 3 wins: 无损复生
 * - 2 wins: 当前层进度扣25个百分点，最低0，不降层
 * - 1 win:  当前层进度扣50个百分点，最低0，不降层
 * - 0 wins / skip: 降一小层并保留原进度百分比；若为大境第1层则大境保护、进度归零
 *
 * Single idempotent settlement funnel shared by 3-stage completion AND active abandonment (skipReincarnation).
 * Strictly computes final realm/layer/cultivation FIRST, clears any stale battle/reward state,
 * and THEN regenerates mainStage.lockedEnemy & enemyCandidates for the settled progression!
 */
export function finalizeReincarnation(save: PlayerSaveState): string {
  const r = save.reincarnation
  if (!r || r.summaryApplied) return r?.resultText ?? ''

  // Clear any stale unfinished battle or pending reward before settling post-reincarnation progression
  save.activeBattle = null
  save.pendingReward = null

  const origReq = Math.max(1, r.deathCultivationReq)
  const origPct = Math.min(1, r.deathCultivation / origReq)
  let summary = ''

  if (r.specialNoLoss || r.wins >= 3) {
    summary = r.wins >= 3 ? '圆满归来：三关全胜，无损复生！' : '天命不绝：无修为损失复生！'
    if (r.wins >= 3) {
      save.stats.reincarnationPerfectCount += 1
      if (!save.unlockedTitles.includes('道心不灭')) save.unlockedTitles.push('道心不灭')
      if (!save.hiddenEventsDone.includes('he_perfect_reincarnation')) save.hiddenEventsDone.push('he_perfect_reincarnation')
      if (r.fromTribulation) save.stats.failedTribulationThenRevived = true
    }
  } else if (r.wins === 2) {
    const newPct = Math.max(0, origPct - 0.25)
    save.cultivation = Math.round(origReq * newPct)
    summary = `道心不灭（2胜）：当前层修为进度扣除25个百分点（保留${Math.round(newPct * 100)}%），不降层。`
  } else if (r.wins === 1) {
    const newPct = Math.max(0, origPct - 0.50)
    save.cultivation = Math.round(origReq * newPct)
    summary = `残魂归来（1胜）：当前层修为进度扣除50个百分点（保留${Math.round(newPct * 100)}%），不降层。`
  } else {
    // 0 wins or skipped
    if (save.layer > 1) {
      save.layer -= 1
      const newReq = getRequiredCultivation(save.realm, save.layer)
      save.cultivation = Math.round(newReq * origPct)
      summary = `转世重生（0胜）：修为降至${REALM_NAMES[save.realm - 1]}${save.layer}层，保留${Math.round(origPct * 100)}%进度。`
    } else {
      // 大境保护: stays at layer 1, progress -> 0 (never drops an extra realm!)
      save.cultivation = 0
      summary = `转世重生（0胜）：受大境保护不跌落${REALM_NAMES[save.realm - 1]}境界，当前层进度归零。`
    }
  }

  // Synchronize mainline stage & next locked opponent strictly from the FINAL settled realm/layer!
  // Reset periodic lethal cycle so downgraded/revived players resume normal stages at their settled layer,
  // and naturally re-enter periodic lethal / breakthrough once they climb back through the normal schedule.
  const ms = ensureMainStage(save)
  const prevTemplateId = ms.lockedEnemy?.templateId
  ms.normalWinsSinceLethal = 0
  ms.lockedEnemy = generateNextMainStageEnemy(save, false, prevTemplateId)
  save.enemyCandidates = [ms.lockedEnemy]

  r.summaryApplied = true
  r.resultText = summary
  save.chronicles.unshift({
    id: `chr_${Date.now()}_reinc`,
    timestamp: Date.now(),
    kind: 'reincarnation',
    title: `三世轮回 · ${r.wins}胜归来`,
    detail: summary,
  })
  save.updatedAt = Date.now()
  return summary
}

export function skipReincarnation(save: PlayerSaveState): string {
  const r = save.reincarnation
  if (!r) return ''
  if (r.summaryApplied) return r.resultText ?? ''
  r.wins = 0
  r.stage = 4
  return finalizeReincarnation(save)
}

export function closeReincarnationSummary(save: PlayerSaveState): void {
  if (save.reincarnation?.summaryApplied) {
    save.reincarnation = null
    save.updatedAt = Date.now()
  }
}

export function rerollVictoryOpportunities(save: PlayerSaveState): { ok: boolean; message: string } {
  const rew = save.pendingReward
  if (!rew || rew.claimed) return { ok: false, message: '当前无待领取机缘' }
  if (rew.rerolled) return { ok: false, message: '每次胜利最多重抽一次机缘' }
  if (save.daoYuan < REROLL_OPP_DAO_YUAN_COST) return { ok: false, message: `道源不足（需要${REROLL_OPP_DAO_YUAN_COST}点道源）` }
  save.daoYuan -= REROLL_OPP_DAO_YUAN_COST
  const rng = SeededRNG.fromState(save.rngState)
  // WF-002: Rerolling NEVER counts as a new valid victory toward 30-win pity!
  rew.choices = generateOpportunityChoices(save, rew.enemyQuality, rng, false, false)
  rew.rerolled = true
  save.rngState = rng.state
  save.updatedAt = Date.now()
  return { ok: true, message: '已消耗2点道源重抽机缘！' }
}

export function claimOpportunityChoice(save: PlayerSaveState, oppName: string): { ok: boolean; message: string } {
  const rew = save.pendingReward
  if (!rew || rew.claimed) return { ok: false, message: '机缘已领取或不存在' }
  const picked = rew.choices.find(c => c.name === oppName)
  if (!picked) return { ok: false, message: '无效机缘选项' }
  rew.claimed = true
  save.pendingReward = null
  const oppMsg = applyOpportunityReward(save, picked.name)

  // If the same battle also granted distinct automatic bonuses (breakthrough/inheritance/hidden), list their source separately
  const autoExtras: string[] = []
  if (rew.daoYuanGained > 0) {
    autoExtras.push(`战斗结算道源 +${rew.daoYuanGained}`)
  }
  if (rew.newCardUnlocked) {
    autoExtras.push(`传承解锁「${CARD_BY_ID[rew.newCardUnlocked]?.name ?? rew.newCardUnlocked}」`)
  }
  if (rew.hiddenEventsTriggered.length > 0) {
    autoExtras.push(`隐藏奇缘「${rew.hiddenEventsTriggered.join('、')}」`)
  }

  save.updatedAt = Date.now()
  const message = autoExtras.length > 0 ? `${oppMsg}｜本场自动结算：${autoExtras.join('，')}` : oppMsg
  return { ok: true, message }
}

export function applyOpportunityReward(save: PlayerSaveState, oppName: string): string {
  const def = OPPORTUNITY_BY_NAME[oppName]
  if (!def) return '未知机缘'
  const rng = SeededRNG.fromState(save.rngState)

  if (def.category === '天地造化') {
    const existing = save.zaoHuaSlots.find(s => s.name === def.name)
    if (existing) {
      existing.remainingBattles = def.duration ?? 3
      return `刷新「${def.name}」持续场数至 ${existing.remainingBattles} 场`
    }
    const incoming: ActiveOpportunityState = {
      id: def.id,
      name: def.name,
      category: def.category,
      quality: def.quality,
      remainingBattles: def.duration ?? 3,
    }
    if (save.zaoHuaSlots.length < 2) {
      save.zaoHuaSlots.push(incoming)
      return `吸收天地造化「${def.name}」（持续${incoming.remainingBattles}场）`
    }
    save.pendingPicker = {
      kind: 'replace_slot',
      title: `天地造化槽已满 · 选择替换或放弃「${def.name}」`,
      options: save.zaoHuaSlots.map(s => s.name),
      incomingOpp: incoming,
    }
    return `天地造化槽位已满，请选择替换项`
  }

  if (def.category === '大道法则') {
    const incoming: ActiveOpportunityState = {
      id: def.id,
      name: def.name,
      category: def.category,
      quality: def.quality,
      remainingBattles: 1,
    }
    if (!save.daoLawSlot || save.daoLawSlot.name === def.name) {
      save.daoLawSlot = incoming
      return `感悟大道法则「${def.name}」（下场战斗生效）`
    }
    save.pendingPicker = {
      kind: 'replace_slot',
      title: `大道法则槽已有「${save.daoLawSlot.name}」 · 确认替换为「${def.name}」？`,
      options: [save.daoLawSlot.name],
      incomingOpp: incoming,
    }
    return `大道法则槽已占用，请确认是否替换`
  }

  if (def.category === '逆命机缘') {
    const incoming: ActiveOpportunityState = {
      id: def.id,
      name: def.name,
      category: def.category,
      quality: def.quality,
      remainingBattles: -1,
    }
    if (!save.protectSlot || save.protectSlot.name === def.name) {
      save.protectSlot = incoming
      return `获得护命机缘「${def.name}」`
    }
    save.pendingPicker = {
      kind: 'replace_slot',
      title: `护命槽已有「${save.protectSlot.name}」 · 确认替换为「${def.name}」？`,
      options: [save.protectSlot.name],
      incomingOpp: incoming,
    }
    return `护命槽位已占用，请确认是否替换`
  }

  if (def.category === '修行奇遇') {
    save.pendingEvent = {
      eventId: `ev_${Date.now()}_${rng.state}`,
      name: def.name,
      stage: 0,
      completed: false,
    }
    save.rngState = rng.state
    return `触发修行奇遇「${def.name}」`
  }

  if (def.category === '天命奇缘') {
    if (def.cosmeticType === 'title' && def.cosmeticId) {
      if (!save.unlockedTitles.includes(def.cosmeticId)) save.unlockedTitles.push(def.cosmeticId)
      return `解锁天命称号「${def.cosmeticId}」`
    }
    if (def.cosmeticType === 'effect' && def.cosmeticId) {
      if (!save.unlockedEffects.includes(def.cosmeticId)) save.unlockedEffects.push(def.cosmeticId)
      if (!save.equippedEffect) save.equippedEffect = def.cosmeticId
      return `解锁并启用专属特效「${def.cosmeticId}」`
    }
    if (def.cosmeticType === 'cardBack' && def.cosmeticId) {
      if (!save.unlockedCardBacks.includes(def.cosmeticId)) save.unlockedCardBacks.push(def.cosmeticId)
      if (!save.equippedCardBack) save.equippedCardBack = def.cosmeticId
      return `解锁并启用专属卡背「${def.cosmeticId}」`
    }
    if (def.name === '万象归藏') {
      const cands = CARDS_48.filter(c => c.category === 'auxiliary' && c.unlockMethod !== 'inheritance' && (save.ascended || save.realm >= c.unlockRealm) && !save.ownedCards[c.id]).map(c => c.id)
      if (cands.length > 0) {
        save.pendingPicker = { kind: 'pick_any_aux', title: '万象归藏 · 任选一张未拥有普通辅助牌', options: cands }
        return '请任选一张未拥有普通辅助牌'
      }
      save.daoYuan += 5
      return '普通辅助牌已集齐，转化为5点道源'
    }
    if (def.name === '一念通玄') {
      const respecCands = Object.values(save.ownedCards).filter(c => c.grade >= 2).map(c => c.cardId)
      if (respecCands.length > 0) {
        save.pendingPicker = { kind: 'pick_free_respec', title: '一念通玄 · 选择一张卡牌免费全重修', options: respecCands, respecScope: 'full_card' }
        return '请选择一张卡牌免费重修'
      }
      save.daoYuan += 5
      return '暂无可重修卡牌，转化为5点道源'
    }
    // Continuous Destiny (slot max 1)
    const incoming: ActiveOpportunityState = {
      id: def.id,
      name: def.name,
      category: def.category,
      quality: def.quality,
      remainingBattles: def.duration ?? 3,
    }
    if (!save.destinySlot || save.destinySlot.name === def.name) {
      save.destinySlot = incoming
      return `降临天命奇缘「${def.name}」（持续${incoming.remainingBattles}场）`
    }
    save.pendingPicker = {
      kind: 'replace_slot',
      title: `持续天命槽已有「${save.destinySlot.name}」 · 确认替换为「${def.name}」？`,
      options: [save.destinySlot.name],
      incomingOpp: incoming,
    }
    return `持续天命槽已满，请确认是否替换`
  }

  // 上古传承 (10 items)
  if (def.name === '大道馈赠') {
    save.daoYuan += 2
    return '大道馈赠 · 道源 +2'
  }
  if (def.name === '天道遗藏') {
    save.daoYuan += 5
    return '天道遗藏 · 道源 +5'
  }
  if (def.name === '无名古卷') {
    const cands = CARDS_48.filter(c => c.category === 'auxiliary' && c.unlockMethod !== 'inheritance' && (save.ascended || save.realm >= c.unlockRealm) && !save.ownedCards[c.id])
    if (cands.length > 0) {
      const picked = rng.pick(cands)
      save.ownedCards[picked.id] = makeOwnedCard(picked.id, Date.now())
      save.rngState = rng.state
      return `无名古卷 · 获得新辅助牌「${picked.name}」（凡品Lv.1，默认未启用）`
    }
    save.daoYuan += 2
    return '无名古卷 · 普通辅助牌已集齐，转化为道源 +2'
  }
  if (def.name === '五行秘藏') {
    const cands = rng.shuffle(
      CARDS_48.filter(c => c.category === 'auxiliary' && c.unlockMethod !== 'inheritance' && (save.ascended || save.realm >= c.unlockRealm) && !save.ownedCards[c.id]).map(c => c.id),
    ).slice(0, 3)
    save.rngState = rng.state
    if (cands.length > 0) {
      save.pendingPicker = { kind: 'pick_new_aux', title: '五行秘藏 · 从中择一收录', options: cands }
      return '请从候选辅助牌中选择一张'
    }
    save.daoYuan += 2
    return '普通辅助牌已集齐，转化为2点道源'
  }
  if (def.name === '神兵遗藏') {
    const cands = CARDS_48.filter(c => c.category === 'equipment' && !save.ownedCards[c.id])
    if (cands.length > 0) {
      const picked = rng.pick(cands)
      save.ownedCards[picked.id] = makeOwnedCard(picked.id, Date.now())
      save.rngState = rng.state
      return `获得新装备「${picked.gradeNames[0]}」`
    }
    save.daoYuan += 2
    return '装备已集齐，转化为2点道源'
  }
  if (def.name === '武道残篇') {
    const cands = CARDS_48.filter(c => c.category === 'move' && !save.ownedCards[c.id])
    if (cands.length > 0) {
      const picked = rng.pick(cands)
      save.ownedCards[picked.id] = makeOwnedCard(picked.id, Date.now())
      save.rngState = rng.state
      return `领悟新招式「${picked.name}」`
    }
    save.daoYuan += 2
    return '招式已集齐，转化为2点道源'
  }
  if (def.name === '仙人指路') {
    const nextInh = INHERITANCE_CHALLENGES.filter(
      ch => ch.realm === save.realm + 1 && !save.ownedCards[ch.cardId] && !save.earlyUnlockedInheritances.includes(ch.cardId),
    )
    if (nextInh.length > 0) {
      const picked = rng.pick(nextInh)
      save.earlyUnlockedInheritances.push(picked.cardId)
      save.rngState = rng.state
      return `提前开放传承挑战「${picked.title}」`
    }
    save.daoYuan += 2
    return '暂无可提前开放的传承，转化为2点道源'
  }
  if (def.name === '洗灵归元' || def.name === '天道重塑' || def.name === '混元归一') {
    const scope = def.name === '洗灵归元' ? 'xuan' : def.name === '天道重塑' ? 'any_tier' : 'full_card'
    const cands = Object.values(save.ownedCards).filter(c => c.grade >= 2).map(c => c.cardId)
    if (cands.length > 0) {
      save.pendingPicker = { kind: 'pick_free_respec', title: `${def.name} · 选择卡牌免费重塑`, options: cands, respecScope: scope }
      return '请选择要免费重塑的卡牌'
    }
    save.daoYuan += 2
    return '暂无可重塑卡牌，转化为2点道源'
  }

  return `获得「${def.name}」`
}

export function resolvePendingPicker(
  save: PlayerSaveState,
  selectedOption: string | null, // null = decline replacement
): { ok: boolean; message: string } {
  const picker = save.pendingPicker
  if (!picker) return { ok: false, message: '无待处理选择' }

  if (picker.kind === 'replace_slot') {
    const inc = picker.incomingOpp
    save.pendingPicker = null
    if (!selectedOption || !inc) {
      save.updatedAt = Date.now()
      return { ok: true, message: '已保留原机缘槽位' }
    }
    if (inc.category === '天地造化') {
      const idx = save.zaoHuaSlots.findIndex(s => s.name === selectedOption)
      if (idx >= 0) save.zaoHuaSlots[idx] = inc
      else save.zaoHuaSlots[0] = inc
    } else if (inc.category === '大道法则') {
      save.daoLawSlot = inc
    } else if (inc.category === '逆命机缘') {
      save.protectSlot = inc
    } else if (inc.category === '天命奇缘') {
      save.destinySlot = inc
    }
    save.updatedAt = Date.now()
    return { ok: true, message: `已替换为「${inc.name}」` }
  }

  if (picker.kind === 'pick_first_treasure') {
    if (!selectedOption || !picker.options.includes(selectedOption)) return { ok: false, message: '请选择一件法宝' }
    save.ownedCards[selectedOption] = makeOwnedCard(selectedOption, Date.now())
    save.firstTreasureClaimed = true
    const preset = getActivePreset(save)
    if (preset.treasureIds.length < getUnlockedTreasureSlots(save.realm, preset.manualId)) {
      preset.treasureIds.push(selectedOption)
    }
    save.pendingPicker = null
    save.updatedAt = Date.now()
    return { ok: true, message: `获得首件法宝「${CARD_BY_ID[selectedOption]?.name}」并已装备` }
  }

  if (picker.kind === 'pick_new_aux' || picker.kind === 'pick_any_aux') {
    if (!selectedOption || !picker.options.includes(selectedOption)) return { ok: false, message: '请选择一张辅助牌' }
    if (!save.ownedCards[selectedOption]) {
      save.ownedCards[selectedOption] = makeOwnedCard(selectedOption, Date.now())
    }
    save.pendingPicker = null
    save.updatedAt = Date.now()
    return { ok: true, message: `已收录辅助牌「${CARD_BY_ID[selectedOption]?.name}」（默认未启用）` }
  }

  save.pendingPicker = null
  save.updatedAt = Date.now()
  return { ok: true, message: '处理完成' }
}

/**
 * Executes a branch choice for one of the 12修行奇遇 events.
 * Enforces explicit risk confirmation for lethal branches!
 */
export function resolveEventBranch(
  save: PlayerSaveState,
  choiceIndex: 0 | 1,
  confirmedRisk = false,
): { ok: boolean; needsRiskConfirm?: boolean; startedBattle?: BattleState; message: string } {
  const ev = save.pendingEvent
  if (!ev) return { ok: false, message: '当前无待处理奇遇' }
  const def = EVENT_BRANCH_BY_NAME[ev.name]
  if (!def) {
    save.pendingEvent = null
    return { ok: false, message: '无效奇遇事件' }
  }
  const choice = def.choices[choiceIndex]
  if (!choice) return { ok: false, message: '无效分支' }

  if (choice.kind === 'leave') {
    save.pendingEvent = null
    save.updatedAt = Date.now()
    return { ok: true, message: choice.resultText }
  }

  if (choice.kind === 'grant_opp') {
    save.pendingEvent = null
    const msg = choice.rewardOppName ? applyOpportunityReward(save, choice.rewardOppName) : '奇遇完成'
    save.updatedAt = Date.now()
    return { ok: true, message: msg }
  }

  // Battle branch
  if (choice.isLethal && !confirmedRisk) {
    ev.chosenIndex = choiceIndex
    ev.awaitingRiskConfirm = true
    return { ok: false, needsRiskConfirm: true, message: '此战存在死亡风险（战败将进入三世轮回），请二次确认！' }
  }

  ev.chosenIndex = choiceIndex
  ev.awaitingRiskConfirm = false
  if (ev.stage === 0) ev.stage = 1

  const rng = SeededRNG.fromState(save.rngState)
  const tpl = rng.pick(ENEMIES_44.filter(e => e.type === '核心修士'))
  save.rngState = rng.state

  // Temporary preset switch for 古战场遗迹 (does NOT mutate permanent presets!)
  let tempPreset: PresetConfig | undefined
  if (choice.tempSwitchPreset) {
    const cur = getActivePreset(save)
    const otherManual = Object.keys(save.ownedCards).find(id => CARD_BY_ID[id]?.category === 'manual' && id !== cur.manualId)
    if (otherManual) {
      tempPreset = { ...cur, manualId: otherManual, useBodyAsWeapon: false }
    }
  }

  // Counter-manual traits for 心魔来袭
  let overrideTraits: string[] | undefined
  if (choice.counterManual) {
    const curManual = getActivePreset(save).manualId
    const map: Record<string, string[]> = {
      card_01: ['剑气护体', '金刚之躯'],
      card_02: ['五行轮转', '同源压制'],
      card_03: ['生生不息', '天魔威压'],
      card_04: ['镇灵宝塔', '万法侵蚀'],
      card_05: ['不灭道体', '魔气侵染'],
    }
    overrideTraits = map[curManual]
  }

  const battle = launchBattleInternal(save, {
    mode: 'event',
    isLethal: Boolean(choice.isLethal),
    enemyTemplateId: tpl.id,
    enemyRealm: save.realm,
    enemyLayer: save.layer,
    enemyQuality: choice.battleQuality ?? '精英',
    enemyOverrideTraits: overrideTraits,
    enemyOverrideName: `${ev.name} · ${tpl.name}`,
    tempPresetOverride: tempPreset,
    contextMeta: { eventName: ev.name, eventStage: ev.stage },
  })

  return { ok: true, startedBattle: battle, message: `进入奇遇战斗「${ev.name}」` }
}
