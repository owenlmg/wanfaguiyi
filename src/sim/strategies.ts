import { CARD_BY_ID, CARDS_48, SCHOOL_STARTER_LOADOUTS, UNIVERSAL_STARTER_AUX_IDS } from '../data/cards'
import { ENEMIES_44, getEnemyMaxHp, getTraitsForEnemy } from '../data/enemies'
import { canActivateDaoArt, getUnlockedTreasureSlots } from '../engine/card-helpers'
import { executeStrike, initBattle, toggleDaoArt, useTreasureActive, validateSelection } from '../engine/combat'
import { evaluateResonances } from '../engine/elements'
import { SeededRNG } from '../engine/rng'
import { EVOLUTION_TIER_KEYS } from '../engine/types'
import type {
  BattleState,
  CardGradeIndex,
  EnemyQuality,
  EnemyStyle,
  EvolutionOption,
  EvolutionTierKey,
  HandCardInstance,
  OwnedCardState,
  RealmIndex,
} from '../engine/types'

export type SimStrategyId =
  | 'random'      // 随机合法出牌（新玩家）
  | 'greedy'      // 当前伤害最大化（普通玩家）
  | 'resonance'   // 五行共鸣优先（法修倾向）
  | 'growth'      // 成长积累优先（体修倾向）
  | 'resource'    // 灵力与法宝管理（熟练玩家）
  | 'search'      // 多回合搜索最优组合（高水平玩家）

export type SimBuildTier = 'novice' | 'standard' | 'advanced'

export const ALL_MANUAL_IDS = ['card_01', 'card_02', 'card_03', 'card_04', 'card_05'] as const
export const ALL_ENEMY_STYLES: readonly EnemyStyle[] = ['剑', '法', '体', '器', '魔']
export const ALL_ENEMY_QUALITIES: readonly EnemyQuality[] = ['平庸', '普通', '精英', '天骄', '绝世']
export const REPRESENTATIVE_LAYERS = [1, 5, 9] as const
export const ALL_BUILD_TIERS: readonly SimBuildTier[] = ['novice', 'standard', 'advanced']

const GROWTH_AUX_IDS = new Set([
  'card_21', // 藏锋诀
  'card_22', // 剑心通明
  'card_25', // 青木灵种
  'card_27', // 长生诀
  'card_28', // 灵藤缠绕
  'card_29', // 沧海潮生
  'card_34', // 赤炎火种
  'card_35', // 星火燎原
  'card_38', // 地脉之力
  'card_39', // 不动如山
  'card_41', // 九霄劫雷
  'card_44', // 破军杀意
])

// Authentic curated builds per manual (using only valid V4 cards!)
const MANUAL_CURATED_LOADOUTS: Record<
  string,
  {
    equipmentId: string | null
    useBodyAsWeapon: boolean
    moveId: string
    treasures: string[]
    coreAux: string[]
    evoPref: EvolutionOption
  }
> = {
  card_01: {
    equipmentId: 'card_06', // 剑
    useBodyAsWeapon: false,
    moveId: 'card_11',      // 破军式
    treasures: ['card_14', 'card_16', 'card_15'],
    coreAux: [
      'card_19', 'card_20', 'card_21', 'card_22', 'card_23', 'card_24',
      'card_41', 'card_44', 'card_45', 'card_46', 'card_37', 'card_34',
    ],
    evoPref: 'A',
  },
  card_02: {
    equipmentId: 'card_09', // 幡 (共鸣+灵力)
    useBodyAsWeapon: false,
    moveId: 'card_13',      // 归元式 (共鸣强化)
    treasures: ['card_15', 'card_14', 'card_18'],
    // True 5-element resonance deck (金木水火土 balanced P+M+R!)
    coreAux: [
      'card_19', 'card_20', // 金 P/穿透
      'card_25', 'card_26', 'card_27', // 木 成长/灵力/延展
      'card_29', 'card_31', 'card_33', // 水 浪势/灵泉/上善若水
      'card_34', 'card_35', // 火 M爆发
      'card_37', 'card_38', // 土 磐石P/地脉
    ],
    evoPref: 'C',
  },
  card_03: {
    equipmentId: 'card_08', // 枪
    useBodyAsWeapon: true,  // 体修特色：以身为器
    moveId: 'card_11',      // 破军式
    treasures: ['card_16', 'card_17', 'card_18'],
    coreAux: [
      'card_19', 'card_25', 'card_26', 'card_27', 'card_29', 'card_34',
      'card_35', 'card_37', 'card_38', 'card_39', 'card_40', 'card_43',
    ],
    evoPref: 'A',
  },
  card_04: {
    equipmentId: 'card_10', // 印 (高基础P + 镇灵抗干扰)
    useBodyAsWeapon: false,
    moveId: 'card_12',      // 惊鸿式 (倍率+追击)
    treasures: ['card_17', 'card_16', 'card_14'],
    coreAux: [
      'card_19', 'card_20', 'card_26', 'card_27', 'card_29', 'card_31',
      'card_34', 'card_37', 'card_39', 'card_40', 'card_46', 'card_47',
    ],
    evoPref: 'A',
  },
  card_05: {
    equipmentId: 'card_07', // 刀 (P+M爆发)
    useBodyAsWeapon: false,
    moveId: 'card_11',      // 破军式
    treasures: ['card_14', 'card_16', 'card_17'],
    coreAux: [
      'card_19', 'card_20', 'card_23', 'card_24', 'card_34', 'card_35',
      'card_36', 'card_41', 'card_44', 'card_45', 'card_46', 'card_37',
    ],
    evoPref: 'B',
  },
}

// Representative enemy templates per style (chosen from ENEMIES_44)
export const STYLE_ENEMY_TEMPLATES: Record<EnemyStyle, string[]> = {
  剑: ENEMIES_44.filter(e => e.style === '剑' && e.type !== '试炼').map(e => e.id),
  法: ENEMIES_44.filter(e => e.style === '法' && e.type !== '试炼').map(e => e.id),
  体: ENEMIES_44.filter(e => e.style === '体' && e.type !== '试炼').map(e => e.id),
  器: ENEMIES_44.filter(e => e.style === '器' && e.type !== '试炼').map(e => e.id),
  魔: ENEMIES_44.filter(e => e.style === '魔' && e.type !== '试炼').map(e => e.id),
}

export interface SimLoadout {
  manualId: string
  equipmentId: string | null
  useBodyAsWeapon: boolean
  moveId: string
  treasureIds: string[]
  natalAuxIds: string[]
  natalTreasureId: string | null
  enabledAuxIds: string[]
  cards: Record<string, OwnedCardState>
}

/**
 * Generates an authentic player card collection & loadout matching realm/layer/tier progression:
 * - novice: lower grade/level, mostly starter cards, sub-optimal evos
 * - standard: expected grade/level for realm, coherent 12-card pool
 * - advanced: peak grade/level for realm, synergistic curated evos & natal slots
 */
export function buildSimLoadout(
  realm: RealmIndex,
  layer: number,
  manualId: string,
  tier: SimBuildTier,
  evoOverride?: { cardId: string; tierKey: EvolutionTierKey; option: EvolutionOption },
): SimLoadout {
  const curated = MANUAL_CURATED_LOADOUTS[manualId] ?? MANUAL_CURATED_LOADOUTS.card_01
  const starter = SCHOOL_STARTER_LOADOUTS[manualId] ?? SCHOOL_STARTER_LOADOUTS.card_01

  // Realistic grade & level curve by realm (1..9) and build tier
  // Realm 1(炼气)->凡/灵, 2(筑基)->灵/玄, 3(金丹)->玄, 4(元婴)->地, 5(化神)->天, 6(炼虚)->天/圣, 7(合体)->圣, 8(大乘)->圣/仙, 9(渡劫)->仙
  const stdGradeByRealm: CardGradeIndex[] = [0, 1, 2, 3, 4, 4, 5, 5, 6]
  const stdLevelByRealm = [5, 14, 24, 34, 44, 52, 58, 64, 70]

  const tierGradeDelta = tier === 'novice' ? -1 : tier === 'advanced' ? 1 : 0
  const tierLevelDelta = tier === 'novice' ? -4 : tier === 'advanced' ? 6 : 0
  const layerLevelDelta = Math.floor((layer - 1) * 0.6)

  const targetGrade = Math.max(0, Math.min(6, stdGradeByRealm[realm - 1] + tierGradeDelta)) as CardGradeIndex
  const gradeCaps = [10, 20, 30, 40, 50, 60, 70]
  const maxLvlForGrade = gradeCaps[targetGrade]
  const minLvlForGrade = targetGrade === 0 ? 1 : gradeCaps[targetGrade - 1] - 4
  const targetLevel = Math.max(
    1,
    Math.min(maxLvlForGrade, Math.max(minLvlForGrade, stdLevelByRealm[realm - 1] + tierLevelDelta + layerLevelDelta)),
  )

  const auxIds =
    tier === 'novice'
      ? [...new Set([...UNIVERSAL_STARTER_AUX_IDS, ...starter.extraAuxIds, ...curated.coreAux])].slice(0, 14)
      : curated.coreAux.slice(0, 12)

  // Treasure slots unlock by realm & manual (器修 extra slot at realm 4)
  const ownedCards: Record<string, OwnedCardState> = {}
  const evos: Partial<Record<EvolutionTierKey, EvolutionOption>> = {}
  for (let i = 0; i < EVOLUTION_TIER_KEYS.length; i++) {
    if (targetGrade >= i + 2) {
      evos[EVOLUTION_TIER_KEYS[i]] = tier === 'novice' ? 'C' : curated.evoPref
    }
  }

  const allNeededIds = new Set<string>([
    manualId,
    curated.moveId,
    ...auxIds,
    ...curated.treasures,
  ])
  if (curated.equipmentId) allNeededIds.add(curated.equipmentId)

  for (const cid of allNeededIds) {
    const cardEvos = { ...evos }
    if (evoOverride && evoOverride.cardId === cid) {
      cardEvos[evoOverride.tierKey] = evoOverride.option
    }
    ownedCards[cid] = {
      cardId: cid,
      level: targetLevel,
      exp: 0,
      mastery: targetLevel * 5,
      grade: targetGrade,
      evolutions: cardEvos,
      timesPlayed: 0,
      timesWon: 0,
      bestContribution: 0,
    }
  }

  // Ensure override card is included in enabled pool if it's an auxiliary card
  if (evoOverride) {
    const ovDef = CARD_BY_ID[evoOverride.cardId]
    if (!ownedCards[evoOverride.cardId]) {
      const reqGrade = Math.max(targetGrade, EVOLUTION_TIER_KEYS.indexOf(evoOverride.tierKey) + 2) as CardGradeIndex
      const ovEvos: Partial<Record<EvolutionTierKey, EvolutionOption>> = {}
      for (let i = 0; i < EVOLUTION_TIER_KEYS.length; i++) {
        if (reqGrade >= i + 2) ovEvos[EVOLUTION_TIER_KEYS[i]] = curated.evoPref
      }
      ovEvos[evoOverride.tierKey] = evoOverride.option
      ownedCards[evoOverride.cardId] = {
        cardId: evoOverride.cardId,
        level: Math.max(targetLevel, gradeCaps[reqGrade] - 5),
        exp: 0,
        mastery: 100,
        grade: reqGrade,
        evolutions: ovEvos,
        timesPlayed: 0,
        timesWon: 0,
        bestContribution: 0,
      }
    } else {
      const reqGrade = (EVOLUTION_TIER_KEYS.indexOf(evoOverride.tierKey) + 2) as CardGradeIndex
      if (ownedCards[evoOverride.cardId].grade < reqGrade) {
        ownedCards[evoOverride.cardId].grade = reqGrade
        ownedCards[evoOverride.cardId].level = Math.max(ownedCards[evoOverride.cardId].level, gradeCaps[reqGrade - 1])
      }
      ownedCards[evoOverride.cardId].evolutions[evoOverride.tierKey] = evoOverride.option
    }
    if (ovDef?.category === 'auxiliary' && !auxIds.includes(evoOverride.cardId)) {
      auxIds[auxIds.length - 1] = evoOverride.cardId
    }
  }

  const maxTreasureSlots = getUnlockedTreasureSlots(realm, manualId)
  const treasureIds = realm >= 2 ? curated.treasures.slice(0, maxTreasureSlots) : []

  const natalAuxIds = realm >= 3 ? [auxIds[0]] : []
  if (realm >= 6 && auxIds.length > 1) natalAuxIds.push(auxIds[1])
  const natalTreasureId = realm >= 5 && treasureIds.length > 0 ? treasureIds[0] : null

  return {
    manualId,
    equipmentId: curated.equipmentId,
    useBodyAsWeapon: curated.useBodyAsWeapon,
    moveId: curated.moveId,
    treasureIds,
    natalAuxIds,
    natalTreasureId,
    enabledAuxIds: auxIds,
    cards: ownedCards,
  }
}

/**
 * Picks optimal strategy automatically for a build tier (or explicit strategy).
 */
export function defaultStrategyForTier(tier: SimBuildTier, _manualId: string): SimStrategyId {
  if (tier === 'novice') return 'random'
  if (tier === 'standard') return 'resonance'
  return 'resource'
}

// Lightweight heuristic value for a single card in hand (for fast selection in 2M sims)
function scoreCardHeuristic(state: BattleState, h: HandCardInstance, preferGrowth: boolean): number {
  const def = CARD_BY_ID[h.cardId]
  if (!def) return 0
  let s = 10
  if (state.natalAuxIds.includes(h.cardId)) s += 6
  if (h.cardId === 'card_45' || h.freePlayAssigned) s += 10
  if (h.erodedPct > 0) s -= 6
  if (h.isMirror) s -= 2
  if (def.element === '金' || def.element === '火' || def.element === '雷') s += 4
  if (preferGrowth && GROWTH_AUX_IDS.has(h.cardId)) {
    s += state.attacksLeft > 2 ? 12 : 2
  }
  // Element counter bonus against enemy
  const enemyEl = state.enemy.element
  if (
    (def.element === '金' && enemyEl === '木') ||
    (def.element === '木' && enemyEl === '土') ||
    (def.element === '土' && enemyEl === '水') ||
    (def.element === '水' && enemyEl === '火') ||
    (def.element === '火' && enemyEl === '金')
  ) {
    s += 7
  }
  return s
}

function quickResonanceScore(state: BattleState, cards: HandCardInstance[]): number {
  const inputs = cards.map(h => {
    const def = CARD_BY_ID[h.cardId]
    return {
      uid: h.uid,
      cardId: h.cardId,
      element: h.overrideElement ?? def?.element ?? '无',
      isShangshan: h.cardId === 'card_33' && !h.isMirror,
      eligible: !h.isMirror,
    }
  })
  const res = evaluateResonances(inputs, {
    inverted: false,
    boundlessSame: false,
    rareSpecialResonance: false,
    sameScaleBonus: 0,
    genScaleBonus: 0,
    allResScaleBonus: 0,
    metalSameScaleBonus: 0,
    woodFireGenScaleBonus: 0,
    fireSameScaleBonus: 0,
    shangshanResScaleBonus: 0,
    globalResMultiplier: 1,
    equippedTreasureCount: state.treasureIds.length,
    enableArtificerTreasureRes: false,
    artificerTreasureResScale: 0,
  })
  return res.totalFinalR
}

function generateLegalSubsets(
  state: BattleState,
  maxPickCount: number,
  capSubsets = 16,
): string[][] {
  const hand = state.hand.filter(h => !h.locked)
  if (hand.length === 0) return []
  const hasFreeWind = hand.some(h => h.cardId === 'card_45' && !h.isMirror)
  const effectiveTarget = Math.min(hand.length, Math.max(1, maxPickCount + (hasFreeWind ? 1 : 0)))
  const results: string[][] = []

  if (effectiveTarget === 1) {
    for (let i = 0; i < hand.length; i++) results.push([hand[i].uid])
    return results
  }

  // Fast subset generation without repeated Map allocation when standard rules apply
  const comb = (start: number, targetLen: number, cur: string[]) => {
    if (results.length >= capSubsets) return
    if (cur.length === targetLen) {
      if (!hasFreeWind || validateSelection(state, cur).legal) results.push(cur.slice())
      return
    }
    for (let i = start; i < hand.length; i++) {
      cur.push(hand[i].uid)
      comb(i + 1, targetLen, cur)
      cur.pop()
      if (results.length >= capSubsets) return
    }
  }

  comb(0, effectiveTarget, [])
  if (results.length === 0 && effectiveTarget > 1) {
    comb(0, Math.min(hand.length, maxPickCount), [])
  }
  if (results.length === 0) results.push([hand[0].uid])
  return results
}

export function maybeUseTreasuresAndDaoArt(state: BattleState, strategy: SimStrategyId): void {
  // Dao Art usage: arm whenever ready (resource/search saves if enemy has <15% HP & attacksLeft>1)
  if (canActivateDaoArt(state) && !state.flags.daoArtArmed) {
    if (strategy === 'resource' || strategy === 'search') {
      const hpRatio = state.enemy.hp / Math.max(1, state.enemy.maxHp)
      if (hpRatio > 0.12 || state.attacksLeft <= 1) {
        toggleDaoArt(state, true)
      }
    } else {
      toggleDaoArt(state, true)
    }
  }

  if (strategy === 'random') return

  // Treasure active management for proficient strategies
  if (state.treasureIds.includes('card_16') && state.flags.towerSealUsesLeft > 0) {
    const defTrait = state.enemy.traits.find(
      t =>
        !(state.enemy.sealedTraits[t] > 0) &&
        (t === '剑气护体' || t === '金刚之躯' || t === '不灭道体' || t === '生生不息' || t === '灵宝护身'),
    )
    if (defTrait) {
      useTreasureActive(state, { treasureId: 'card_16', kind: 'seal_traits', traitNames: [defTrait] })
    }
  }

  if (state.treasureIds.includes('card_15') && state.flags.mirrorCloneUsesLeft > 0 && state.hand.length > 0) {
    const best = state.hand
      .filter(h => !h.locked && !h.isMirror)
      .sort((a, b) => scoreCardHeuristic(state, b, false) - scoreCardHeuristic(state, a, false))[0]
    if (best) {
      useTreasureActive(state, { treasureId: 'card_15', kind: 'mirror_clone', targetUid: best.uid })
    }
  }

  if (state.treasureIds.includes('card_17') && state.flags.cauldronRefineUsesLeft > 0 && state.hand.length > 0) {
    const best = state.hand.find(h => !h.locked && !h.isMirror)
    if (best) {
      useTreasureActive(state, { treasureId: 'card_17', kind: 'refine_card', targetUid: best.uid })
    }
  }

  if (state.treasureIds.includes('card_14') && !state.flags.gourdUsedThisRound) {
    if (state.flags.gourdStoredQi > 0 && state.qi < 100) {
      useTreasureActive(state, { treasureId: 'card_14', kind: 'transfer_qi' })
    }
  }

  if (state.treasureIds.includes('card_18') && state.flags.wheelTime >= 25 && state.tempBuffs.length > 0) {
    useTreasureActive(state, { treasureId: 'card_18', kind: 'extend_buff' })
  }
}

export function pickStrikeUids(
  state: BattleState,
  strategy: SimStrategyId,
  rng: SeededRNG,
): string[] {
  const maxPlay = state.flags.currentRoundMaxPlay
  const available = state.hand.filter(h => !h.locked)
  if (available.length === 0) return []

  if (strategy === 'random') {
    const count = Math.min(available.length, Math.max(1, maxPlay))
    const pool = available.slice()
    const picked: string[] = []
    while (picked.length < count && pool.length > 0) {
      const idx = rng.int(0, pool.length - 1)
      picked.push(pool.splice(idx, 1)[0].uid)
    }
    if (validateSelection(state, picked).legal) return picked
    return [available[0].uid]
  }

  const subsets = generateLegalSubsets(state, maxPlay, strategy === 'search' ? 12 : strategy === 'resonance' ? 12 : 8)
  if (subsets.length === 0) return [available[0].uid]
  if (subsets.length === 1) return subsets[0]

  if (strategy === 'resonance') {
    let best = subsets[0]
    let bestScore = -1e9
    for (const sub of subsets) {
      const cards = sub.map(uid => state.hand.find(h => h.uid === uid)!).filter(Boolean)
      const rSum = quickResonanceScore(state, cards)
      const hSum = cards.reduce((a, c) => a + scoreCardHeuristic(state, c, false), 0)
      const score = rSum * 40 + hSum
      if (score > bestScore) {
        bestScore = score
        best = sub
      }
    }
    return best
  }

  if (strategy === 'growth') {
    let best = subsets[0]
    let bestScore = -1e9
    for (const sub of subsets) {
      const cards = sub.map(uid => state.hand.find(h => h.uid === uid)!).filter(Boolean)
      const score = cards.reduce((a, c) => a + scoreCardHeuristic(state, c, true), 0)
      if (score > bestScore) {
        bestScore = score
        best = sub
      }
    }
    return best
  }

  if (strategy === 'search') {
    let best = subsets[0]
    let bestScore = -Infinity
    for (const sub of subsets) {
      if (!validateSelection(state, sub).legal) continue
      const first = structuredClone(state)
      const { log } = executeStrike(first, sub)
      if (first.status === 'victory') return sub
      let futureDamage = 0
      if (first.status === 'ongoing') {
        maybeUseTreasuresAndDaoArt(first, strategy)
        for (const next of generateLegalSubsets(first, first.flags.currentRoundMaxPlay, 4)) {
          if (!validateSelection(first, next).legal) continue
          const second = structuredClone(first)
          const resolved = executeStrike(second, next).log
          futureDamage = Math.max(futureDamage, resolved.totalDamage)
        }
      }
      const score = log.totalDamage + 0.85 * futureDamage
      if (score > bestScore) {
        bestScore = score
        best = sub
      }
    }
    return best
  }

  // 'greedy' / 'resource': fast top-K card heuristic + element pair bonus (exact combat engine runs all math!)
  let best = subsets[0]
  let bestScore = -1e9
  const byUid = new Map<string, HandCardInstance>()
  for (let i = 0; i < state.hand.length; i++) byUid.set(state.hand[i].uid, state.hand[i])
  for (const sub of subsets) {
    let hSum = 0
    let elMask = 0
    let sameBonus = 0
    for (let i = 0; i < sub.length; i++) {
      const c = byUid.get(sub[i])
      if (!c) continue
      hSum += scoreCardHeuristic(state, c, false)
      const el = CARD_BY_ID[c.cardId]?.element
      const bit = el === '金' ? 1 : el === '木' ? 2 : el === '水' ? 4 : el === '火' ? 8 : el === '土' ? 16 : 0
      if (bit) {
        if (elMask & bit) sameBonus += 4
        elMask |= bit
      }
    }
    const score = hSum + sameBonus
    if (score > bestScore) {
      bestScore = score
      best = sub
    }
  }
  return best
}

export interface SingleBattleSimResult {
  victory: boolean
  strikes: number
  totalDamage: number
  peakStrikeDamage: number
  remainingHpRatio: number
  cardsPlayedCount: Record<string, number>
  hadOverflow: boolean
  hadInfiniteGuard: boolean
}

export function runSimulatedBattle(params: {
  realm: RealmIndex
  layer: number
  loadout: SimLoadout
  enemyTemplateId: string
  enemyQuality: EnemyQuality
  strategy: SimStrategyId
  seed: string
  maxHpOverride?: number
  mode?: BattleState['mode']
  endlessFloor?: number
  playerDaoLevel?: number
  playerAscended?: boolean
}): SingleBattleSimResult {
  const tpl = ENEMIES_44.find(e => e.id === params.enemyTemplateId) ?? ENEMIES_44[0]
  const traits = getTraitsForEnemy(tpl, params.enemyQuality, params.realm)
  const maxHp =
    params.maxHpOverride ??
    getEnemyMaxHp(params.realm, params.layer, params.enemyQuality, tpl.hpFactor)

  const state = initBattle({
    battleId: `sim-${params.seed}`,
    mode: params.mode ?? 'spar',
    isLethal: false,
    seed: params.seed,
    playerRealm: params.realm,
    playerLayer: params.layer,
    playerDaoLevel: params.playerDaoLevel ?? 0,
    playerAscended: params.playerAscended ?? false,
    manualId: params.loadout.manualId,
    equipmentId: params.loadout.equipmentId,
    useBodyAsWeapon: params.loadout.useBodyAsWeapon,
    moveId: params.loadout.moveId,
    treasureIds: params.loadout.treasureIds,
    natalAuxIds: params.loadout.natalAuxIds,
    natalTreasureId: params.loadout.natalTreasureId,
    enabledAuxIds: params.loadout.enabledAuxIds,
    cards: params.loadout.cards,
    enemyTemplateId: tpl.id,
    enemyQuality: params.enemyQuality,
    enemyRealm: params.realm,
    enemyLayer: params.layer,
    enemyOverrideHp: params.maxHpOverride,
    enemyOverrideTraits: traits,
  })

  const aiRng = new SeededRNG(`${params.seed}-ai`)
  let guard = 0
  let hadOverflow = false

  while (state.status === 'ongoing' && guard < 25) {
    guard++
    maybeUseTreasuresAndDaoArt(state, params.strategy)
    const uids = pickStrikeUids(state, params.strategy, aiRng)
    if (uids.length === 0) break
    const { log } = executeStrike(state, uids)
    if (!Number.isFinite(log.totalDamage) || Number.isNaN(log.totalDamage) || log.totalDamage > 1e15) {
      hadOverflow = true
    }
  }

  return {
    victory: state.status === 'victory',
    strikes: state.attacksDone,
    totalDamage: state.totalDamageDealt,
    peakStrikeDamage: state.peakStrikeDamage,
    remainingHpRatio: state.enemy.hp / Math.max(1, state.enemy.maxHp),
    cardsPlayedCount: state.flags.cardsPlayedCount,
    hadOverflow,
    hadInfiniteGuard: guard >= 25,
  }
}

export function getAllCardIds(): string[] {
  return CARDS_48.map(c => c.id)
}
