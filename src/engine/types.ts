// Canonical V4 Type Definitions for 《万法归一》

export type FiveElement = '金' | '木' | '水' | '火' | '土'
export type RareElement = '雷' | '风' | '阴' | '阳' | '时'
export type CardElement = FiveElement | RareElement | '无'

export type CardCategory = 'manual' | 'equipment' | 'move' | 'treasure' | 'auxiliary'

export type CardGradeIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6
export type CardGradeName = '凡品' | '灵品' | '玄品' | '地品' | '天品' | '圣品' | '仙品'
export type EvolutionTier = 1 | 2 | 3 | 4 | 5 // 1=玄, 2=地, 3=天, 4=圣, 5=仙
export type EvolutionOption = 'A' | 'B' | 'C'
export type EvolutionTierKey = 'xuan' | 'di' | 'tian' | 'sheng' | 'xian'

export const GRADE_NAMES: readonly CardGradeName[] = ['凡品', '灵品', '玄品', '地品', '天品', '圣品', '仙品']
export const EVOLUTION_TIER_KEYS: readonly EvolutionTierKey[] = ['xuan', 'di', 'tian', 'sheng', 'xian']
export const EVOLUTION_TIER_GRADES: readonly CardGradeName[] = ['玄品', '地品', '天品', '圣品', '仙品']

export const FIVE_ELEMENTS: readonly FiveElement[] = ['金', '木', '水', '火', '土']
export const RARE_ELEMENTS: readonly RareElement[] = ['雷', '风', '阴', '阳', '时']

export type RealmIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
export type RealmName = '炼气' | '筑基' | '金丹' | '元婴' | '化神' | '炼虚' | '合体' | '大乘' | '渡劫'

export const REALM_NAMES: readonly RealmName[] = [
  '炼气', '筑基', '金丹', '元婴', '化神', '炼虚', '合体', '大乘', '渡劫'
]

export type EnemyQuality = '平庸' | '普通' | '精英' | '天骄' | '绝世'
export type EnemyStyle = '剑' | '法' | '体' | '器' | '魔'
export type EnemyType = '核心修士' | '普通修士' | '灵兽' | '试炼'

export type OpportunityCategory =
  | '天地造化'
  | '大道法则'
  | '上古传承'
  | '修行奇遇'
  | '逆命机缘'
  | '天命奇缘'

export type OpportunityQuality = '寻常' | '灵妙' | '珍稀' | '旷世' | '天命'

export type BattleMode =
  | 'spar'          // 日常切磋（安全）
  | 'debate'        // 修士论道（安全）
  | 'duel'          // 生死斗法（有死亡风险）
  | 'cross_realm'   // 越境挑战（有死亡风险）
  | 'breakthrough'  // 境界突破试炼（有死亡风险）
  | 'tribulation'   // 九重天劫（3连战，有死亡风险）
  | 'reincarnation' // 三世轮回（3关，无奖励无嵌套）
  | 'endless'       // 无尽问道（安全，无死亡惩罚）
  | 'inheritance'   // 传承挑战（安全，首次胜利解锁卡牌）
  | 'event'         // 修行奇遇战斗（安全或致死视事件分支而定）

export const GLOBAL_CAPS = {
  MAX_HAND_SIZE: 10,
  MAX_PLAY_CARDS: 8,
  MAX_TREASURE_SLOTS: 3,
  MAX_EXTRA_ATTACKS_NORMAL: 3,
  MAX_EXTRA_ATTACKS_DESTINY: 2,
  MAX_BUFF_EXTEND_ROUNDS: 3,
  MAX_NORMAL_CRIT_CHANCE: 0.9,
  MAX_NORMAL_REDUCTION: 0.9,
  MAX_NORMAL_PIERCE: 0.9,
  MAX_SHIELD_SHRED: 0.8,
  MAX_DEBUFF_SUPPRESS: 0.9,
  MAX_NUMERICAL_RESIST: 1.0,
  MAX_BACKLASH_PENALTY: 0.6,
  MAX_TAIYIN_P_LOSS: 0.6,
  MIN_DAO_ART_COST: 50,
  MAX_BATTLE_RESETS: 1,
  MAX_CARD_LEVEL: 70,
  MIN_DECK_POOL_SIZE: 12,
  MAX_DECK_POOL_SIZE: 30,
  MULTI_CARD_EFFICIENCY: [1, 1, 1, 1, 0.9, 0.8, 0.72, 0.65, 0.6] as readonly number[],
} as const

export interface CardStaticDef {
  id: string // card_01 .. card_48
  name: string
  category: CardCategory
  element: CardElement
  roleTag: string
  flavor: string
  gradeNames: readonly [string, string, string, string, string, string, string]
  baseSummary: string
  awakeningName: string
  awakeningSummary: string
  masteryCondition: string
  unlockRealm: RealmIndex
  unlockLayer?: number
  unlockMethod: 'starter' | 'opportunity' | 'inheritance' | 'auto_realm' | 'first_treasure_slot'
  unlockNote: string
  artPath: string
  sourceTableLine: number
  /** For manuals only */
  manualConfig?: {
    handSize: number
    maxPlay: number
    maxAttacks: number
    basePMul: number
    finalDMul: number
    daoArtName: string
    daoArtDesc: string
  }
  /** For equipment only */
  weaponKind?: '剑' | '刀' | '枪' | '幡' | '印'
}

export type CombatPhase =
  | 'battle_start'
  | 'round_start'
  | 'draw'
  | 'legality_cost'
  | 'cleanse_resist_element'
  | 'raw_values'
  | 'condition_crit'
  | 'snapshot_convert'
  | 'percent_floor_cost'
  | 'independent_f'
  | 'reduction_shield'
  | 'damage_followup'
  | 'post_strike'
  | 'defeat_check'
  | 'post_battle'
  | 'treasure_active'

export interface EffectManifestEntry {
  id: string // e.g. card_01_1A or card_01_base
  card_id: string
  grade: CardGradeName | '基础'
  option?: EvolutionOption
  original_rule: string
  effective_rule: string
  source_line: number
  status: 'MAPPED'
  phase: CombatPhase
  trigger: string
  condition: string
  operation: string
  target: string
  value: number | string | Record<string, number | string | boolean>
  duration: string
  stackKey: string
  cap: string | number | null
  isNumericBoostable: boolean // true if eligible for "可强化数值" / 万法皆通
  testIds: [string, string]
}

export interface OwnedCardState {
  cardId: string
  level: number       // 1..70
  exp: number         // overflow preserved
  grade: CardGradeIndex // 0..6 (凡..仙)
  mastery: number     // cumulative, never reset
  evolutions: Partial<Record<EvolutionTierKey, EvolutionOption>>
  customName?: string
  // Dao Record stats per card
  acquiredAt?: number
  timesPlayed: number
  timesWon: number
  bestContribution: number
}

export interface PresetConfig {
  id: number // 1..5
  name: string // default '1'..'5' or custom
  manualId: string
  equipmentId: string | null // null when 体修 uses 以身为器
  useBodyAsWeapon: boolean   // only valid when manualId === 'card_03'
  moveId: string
  treasureIds: string[]      // up to unlocked slot limit (max 3)
  natalAuxIds: string[]      // 1 at 筑基+, up to 2 with card_02_3A
  natalTreasureId: string | null // unlocked at 元婴+
  enabledAuxIds: string[]    // 12..30 unique auxiliary card IDs
}

export interface TempBuff {
  id: string
  sourceCardId: string
  name: string
  kind: 'p_flat' | 'p_pct' | 'm_add' | 'r_add' | 'f_pct' | 'damage_pct' | 'extra_draw' | 'extra_max_play' | 'card_boost_pct'
  value: number
  remainingRounds: number // 1 = expires at end of this round
  extendedCount: number   // max GLOBAL_CAPS.MAX_BUFF_EXTEND_ROUNDS (3)
  isInherited: boolean    // cannot be re-inherited
  isVoluntaryCost?: boolean // cannot be extended/cleansed/resisted
  targetCardId?: string
}

export interface HandCardInstance {
  uid: string
  cardId: string
  isMirror: boolean
  mirrorRatio?: number // e.g. 0.25 or 0.40
  sourceCardId?: string
  overrideElement?: FiveElement
  erodedPct: number // 0 or 0.30 from 万法侵蚀
  locked: boolean   // ordinary seal debuff
  retained: boolean // retained from previous round (乾坤镜留影 / 上善若水 / 御风 / 岁月)
  refinedPct: number // 造化鼎炼法 boost
  refinePersistent: boolean
  borrowedEvo?: { tier: EvolutionTierKey; option: EvolutionOption } // 造化鼎仙C
  tempMaxXian?: boolean // 仙人附体 temporary Lv70 仙品
  tempXianEvos?: Partial<Record<EvolutionTierKey, EvolutionOption>>
  freePlayAssigned?: boolean // 御风仙A designated free card
}

export interface EnemyTemplate {
  id: string // enemy_01 .. enemy_44
  name: string
  type: EnemyType
  style: EnemyStyle
  traitOrder: readonly string[]
  hpFactor: number
  realmMin: RealmIndex
  element?: FiveElement
  title?: string
  artPath: string
  dialogues?: {
    intro: string
    rematchWin?: string
    rematchLoss?: string
  }
}

export interface EnemyTraitDef {
  name: string
  group: 'defense' | 'disrupt' | 'growth' | 'weakness'
  rule: string
  supplement?: string
  sourceLine: number
  sealable: boolean
}

export interface EnemyBattleState {
  templateId: string
  name: string
  type: EnemyType
  style: EnemyStyle
  quality: EnemyQuality
  realm: RealmIndex
  layer: number
  element: FiveElement | '无'
  maxHp: number
  hp: number
  shield: number
  maxShield: number
  baseReduction: number       // e.g. 0.20 from 剑气护体
  growthReduction: number     // e.g. from 剑意渐盛 (max +0.20)
  tempReductionMod: number    // e.g. -0.15 from 器灵反噬, +0.20 from 逆命挣扎
  exhaustedReduction: number  // -0.15 after 3rd attack from 气血衰竭
  traits: string[]
  sealedTraits: Record<string, number> // traitName -> remaining rounds (-1 = permanent)
  currentResistElement?: FiveElement   // 五行轮转
  resistIndex: number
  desperationTriggered: boolean        // 逆命挣扎 triggered once
  shieldBrokenLastRound: boolean       // 器灵反噬 / 枪天C
  // Debuffs on enemy from player cards
  entangleStacks: number      // 青藤缠丝 缠绕
  flawStacks: number          // 破法金针 破绽
  suppressNextReductionGain: number // 破法金针玄B
  suppressNextShieldGain: number    // 破法金针地B
  suppressNextHeal: number          // 破法金针天B
  blockNextDefenseGrowth: boolean   // 破法金针圣B
  zhenyueSuppressPct: number        // 镇岳真诀新增防御削弱
  zhenyueSuppressRounds: number
  zhenyueHealSuppressPct: number    // 镇岳地A
  // For 逆流撤销最近一次防御增益
  lastDefenseGain?: { kind: 'shield' | 'reduction'; amount: number }
}

export interface ActiveOpportunityState {
  id: string
  name: string
  category: OpportunityCategory
  quality: OpportunityQuality
  remainingBattles: number // -1 for destiny/护命 until triggered
}

export interface BattleActiveFlags {
  // Active player toggles before strike
  daoArtArmed: boolean
  sanmeiBurnQi: boolean     // 三昧真火额外燃灵开关
  demonBurnAllQi: boolean   // 天魔仙C焚灵成魔开关
  freePlayTargetUid: string | null // 御风仙A指定另一张免费牌
  wanfaDesignatedCardId?: string | null // 万法随心本轮已指定的辅助牌ID
  wanfaUsedThisRound?: boolean          // 万法随心本轮是否已使用指定抽牌
  // Treasure active state
  gourdStoredQi: number
  gourdMaxStorage: number
  gourdUsedThisRound: boolean
  mirrorCloneUsesLeft: number
  mirrorRetainUsesLeft: number
  mirrorSearchUsesLeft: number
  mirrorFirstRefreshElement: FiveElement | null
  mirrorNextGuaranteedCardId: string | null
  mirrorNextGuaranteedUsesLeft: number
  towerSealUsesLeft: number
  towerCounterUsed: boolean
  cauldronRefineUsesLeft: number
  cauldronBorrowUsed: boolean
  wheelTime: number         // 0..100
  wheelFirstExtendFreeUsed: boolean
  wheelRecoverAllUsed: boolean
  wheelRecoverUnconsumedUsed: boolean
  wheelExtendAllUsed: boolean
  wheelLastChanceUsed: boolean
  treasureFirstUseTriggered: Record<string, boolean> // 器修仙B
  treasuresTriggeredThisBattle: string[] // for 万宝朝宗 hidden event
  // One-time / per-battle flags
  swordFirstFreeAttackUsed: boolean  // 独剑圣B
  bodyLastStandUsed: boolean         // 九转仙B
  demonFirstBacklashConverted: boolean // 天魔圣B
  demonBurnAllQiUsed: boolean        // 天魔仙C
  sealImmunityUsed: boolean          // 印地C / 九转地C / 镇天塔玄C / 天心莲
  lockImmunityUsed: boolean          // 镇天塔地C
  immortalExtendAllUsed: boolean     // 长生仙A
  immortalInheritAllUsed: boolean    // 长生仙C
  immortalBaseInheritUsed: boolean   // 长生玄品基础承续
  springFirstUsed: boolean           // 玄水灵泉圣A
  fireFirstUsed: boolean             // 赤炎火种灵/玄A/天A/仙A
  fentianFirstUsed: boolean          // 焚天印圣A
  earthFirstReleaseUsed: boolean     // 地脉之力圣B
  mountainFirstUsed: boolean         // 不动如山灵/仙A
  windFirstUsed: boolean             // 御风无痕圣B
  taiyinFirstUsed: boolean           // 太阴真意圣A
  echoFirstUsed: boolean             // 岁月回响天C/圣C
  echoLastChanceUsed: boolean        // 岁月回响仙C
  needleSealUsed: boolean            // 破法金针仙B
  destinyReviveUsed: boolean         // 逆命续战每场一次
  battleResetUsed: boolean           // 逆转乾坤每场一次
  destinyTriggered: boolean          // 触发过逆命机缘（生死悟道成就）
  // Stacks
  swordEquipIntent: number           // 装备剑 剑意
  bladeIntent: number                // 装备刀 刀势
  spearIntent: number                // 装备枪 枪势
  spearStackDmgPct: number           // 枪圣B 累积+10%
  bannerRunes: number                // 装备幡 灵纹
  sealRunes: number                  // 装备印 镇灵
  metalSwordIntent: number           // 庚金剑气 剑意
  cangfengCharges: number            // 藏锋诀 锋芒份数
  cangfengStoredP: number            // 藏锋诀 锋芒储存总量
  tongmingStacks: number             // 剑心通明 通明
  woodSeeds: { power: number }[]     // 青木灵种 灵种列表
  waveStacks: number                 // 沧海潮生 浪势
  tidePrevUsed: boolean              // 沧海潮生 灵品潮汐相续
  fireSeedStacks: number             // 赤炎火种 火种
  flameMomentumStacks: number        // 星火燎原 炎势
  earthVeinP: number                 // 地脉之力 储存威力
  mountainStacks: number             // 不动如山 山势
  thunderIntent: number              // 九霄劫雷 雷意
  thunderMissStreak: number          // 九霄劫雷 连续未暴击计数
  // Ongoing per-battle accumulators
  battleBonusP: number               // 九转地A/圣C、天魔地B、肉身灵品等本场累加P
  battleBonusM: number               // 天魔天B、肉身地品等本场累加M
  nextStrikeBacklashPPct: number     // 魔修基础反噬下一轮P-10% (不累计)
  nextStrikeFentianPenalty: number   // 焚天印下一轮最终伤害降低比例 (最高0.6)
  fentianTriggeredLastRound: boolean // 焚天印仙B
  demonLostDamageForNext: number     // 天魔仙B 转化下一招增益
  nextStrikeBonusP: number           // 幡圣B/印天C/玄水灵泉B
  nextStrikeBonusM: number           // 枪天C/藏锋圣C/玄水灵泉地B
  nextStrikeBonusR: number           // 玄水灵泉圣B
  nextStrikeBonusFPct: number        // 玄水灵泉仙B
  nextRoundExtraDraw: number         // 上善若水/御风/纯阳/岁月
  nextRoundExtraMaxPlay: number      // 上善若水天C/御风天B/仙B
  nextRoundFreePlaySlot: number      // 上善若水仙C
  nextRoundRetainCount: number       // 上善若水地C/御风地B/岁月地C
  // History for 岁月回响 & 光阴逆流 & 乾坤镜寻法
  lastStrikeRealAuxRawP: number
  lastStrikeRealAuxRawM: number
  lastStrikeRealAuxRawR: number
  maxHistoryRealAuxRawP: number
  prevRoundHandCardIds: string[]
  lastRoundExpiredBuffs: TempBuff[]
  lastRoundUnconsumedBuffs: TempBuff[]
  missedNatalLastRound: boolean      // 乾坤镜天C
  // Global counters
  extraAttacksNormalUsed: number     // max 3
  extraAttacksDestinyUsed: number    // max 2
  // Masteries earned this battle (cardId -> count)
  masteryGains: Record<string, number>
  // Card play counts in this battle
  cardsPlayedCount: Record<string, number>
  cardsDrawnSet: string[]
  // Current round dynamic rules (e.g. 大道无常)
  currentRoundHandSize: number
  currentRoundMaxPlay: number
  // Wheel of Time Dao Law in reincarnation stage 3
  currentReincarnationLaw?: string
  // 悟道茶 / 天道均衡 / 仙人附体 battle-scoped snapshots
  immortalPossessionCardId?: string
  immortalPossessionEvos?: Partial<Record<EvolutionTierKey, EvolutionOption>>
}

export interface ResonanceGroup {
  kind: 'same' | 'gen' | 'rare' | 'treasure_aux'
  name: string
  elements: CardElement[]
  cardUids: string[]
  baseBonusR: number
  finalBonusR: number
}

export interface StrikeLogStep {
  phase: CombatPhase
  label: string
  detail: string
  deltaP?: number
  deltaM?: number
  deltaR?: number
  deltaF?: number
  sourceCardId?: string
}

export interface FollowUpHit {
  label: string
  ratio: number
  damage: number
  shieldAbsorbed: number
  hpDamage: number
  killed: boolean
}

export interface StrikeHitSegment {
  label: string
  damage: number
  hpBefore: number
  hpAfter: number
  shieldBefore: number
  shieldAfter: number
  killed: boolean
}

export interface StrikeAnimPayload {
  key: number
  mode: 'full' | 'fast' | 'instant'
  log: StrikeSettlementLog
  preHand: HandCardInstance[]
  preSelectedUids: string[]
  preEnemyHp: number
  preEnemyMaxHp: number
  preEnemyShield: number
  preAttacksLeft: number
  preQi: number
  previousPeakDamage?: number
}

export interface StrikeSettlementLog {
  strikeIndex: number
  playedUids: string[]
  playedCardIds: string[]
  isDaoArt: boolean
  isCrit: boolean
  critMultiplier: number
  resonances: ResonanceGroup[]
  finalP: number
  finalM: number
  finalR: number
  fZones: {
    manual: number
    card: number
    crit: number
    daoArt: number
    opportunity: number
    total: number
  }
  enemyRawReduction: number
  pierceTotal: number
  effectiveReduction: number
  preReductionDamage: number
  mainDamage: number
  shieldAbsorbed: number
  hpDamage: number
  overflowDamage?: number
  followUps: FollowUpHit[]
  hitSegments?: StrikeHitSegment[]
  totalDamage: number
  enemyHpBefore: number
  enemyHpAfter: number
  enemyShieldBefore: number
  enemyShieldAfter: number
  qiBefore: number
  qiAfter: number
  steps: StrikeLogStep[]
  choreoInitP?: number
  choreoInitMul?: number
  choreoBaselineDamage?: number
  choreographyEvents?: StrikeChoreoEvent[]
  victory: boolean
  defeat: boolean
  destinySaved?: string
  isOneShotKill: boolean
}

export interface StrikeChoreoEvent {
  id: string
  kind: 'fixed' | 'card' | 'resonance' | 'crit' | 'dao_art' | 'f_bonus' | 'reduction' | 'absorb' | 'followup'
  sourceType?: 'manual' | 'equipment' | 'move' | 'treasure' | 'card' | 'resonance' | 'crit' | 'dao_art' | 'reduction' | 'other'
  category?: 'gear' | 'aux' | 'resonance' | 'ward' | 'special' | 'dao'
  categoryLabel?: string
  sourceLabel: string
  sourceCardId?: string
  uid?: string
  deltaText: string
  reason?: string
  flyValue?: string
  flyTone?: 'power' | 'mul' | 'util' | 'res' | 'neg'
  affected: 'p' | 'mul' | 'r' | 'both' | 'none'
  pBefore: number
  pAfter: number
  mBefore?: number
  mAfter?: number
  rBefore?: number
  rAfter?: number
  fBefore?: number
  fAfter?: number
  redBefore?: number
  redAfter?: number
  mulBefore: number
  mulAfter: number
  totalBefore?: number
  totalAfter?: number
  isResonance?: boolean
  isConditional?: boolean
  isMajor?: boolean
  isNegative?: boolean
}

export interface BattleState {
  battleId: string
  mode: BattleMode
  isLethal: boolean
  seed: string
  rngState: number
  playerRealm: RealmIndex
  playerLayer: number
  playerDaoLevel: number
  playerAscended: boolean
  manualId: string
  equipmentId: string | null
  useBodyAsWeapon: boolean
  moveId: string
  treasureIds: string[]
  natalAuxIds: string[]
  natalTreasureId: string | null
  enabledAuxIds: string[]
  // Card snapshot for this battle (level/grade/evolutions)
  cards: Record<string, OwnedCardState>
  // Active opportunities for this battle (already consumed on battle entry)
  activeZaoHua: string[] // 天地造化 names
  activeDaoLaw: string | null // 大道法则 name
  activeDestiny: string | null // 持续天命 name (e.g. 万法皆通, 天道垂青, 星河入梦, 天地同契, 岁月赠礼)
  activeProtect: string | null // 护命机缘 name
  // Core counters
  round: number // 1-indexed
  attacksLeft: number
  maxAttacks: number
  attacksDone: number
  qi: number // 0..100
  daoArtUnlocked: boolean
  hand: HandCardInstance[]
  tempBuffs: TempBuff[]
  enemy: EnemyBattleState
  flags: BattleActiveFlags
  status: 'ongoing' | 'victory' | 'defeat'
  totalDamageDealt: number
  peakStrikeDamage: number
  lastStrike: StrikeSettlementLog | null
  // Initial snapshot for 逆转乾坤 (reset battle once)
  initialSnapshotJson?: string
  // Context for multi-stage / special modes
  contextMeta?: {
    tribulationStage?: 1 | 2 | 3
    reincarnationStage?: 1 | 2 | 3
    endlessFloor?: number
    inheritanceCardId?: string
    eventName?: string
    eventStage?: number
    enemyCandidateId?: string
  }
}

export interface EnemyCandidate {
  candidateId: string
  templateId: string
  name: string
  type: EnemyType
  style: EnemyStyle
  quality: EnemyQuality
  realm: RealmIndex
  layer: number
  element: FiveElement | '无'
  maxHp: number
  traits: string[]
  mode: 'spar' | 'debate' | 'duel' | 'cross_realm'
  isLethal: boolean
  baseCultivation: number
  baseSpiritStones: number
  specialEncounter?: string
}

export interface MainStageProgress {
  /** Current mainline stage index (starts at 1, advances +1 only on mainline victory) */
  stageNumber: number
  /** Consecutive normal mainline wins since last lethal mainline victory (0..lethalInterval) */
  normalWinsSinceLethal: number
  /** Configurable number of normal wins before the next periodic lethal fight (default 5) */
  lethalInterval: number
  /** Locked next opponent for normal / periodic lethal mainline stage (never rerolled on refresh/back/defeat) */
  lockedEnemy: EnemyCandidate | null
}

export interface NextMainStageEncounter {
  kind: 'normal' | 'periodic_lethal' | 'breakthrough' | 'tribulation'
  stageNumber: number
  normalWinsSinceLethal: number
  lethalInterval: number
  replacesPeriodicLethal: boolean
  isLethal: boolean
  templateId: string
  name: string
  subtitle?: string
  style: EnemyStyle
  quality: EnemyQuality
  realm: RealmIndex
  layer: number
  maxHp: number
  traits: string[]
  baseCultivation: number
  baseSpiritStones: number
  tribulationStage?: 1 | 2 | 3
  candidateId?: string
}

export interface OpportunityChoice {
  id: string
  name: string
  category: OpportunityCategory
  quality: OpportunityQuality
  ruleText: string
  duration?: number
  // For immediate choices that need sub-selection or target info
  previewNote?: string
}

export interface PendingVictoryReward {
  settlementId: string
  enemyName: string
  enemyQuality: EnemyQuality
  enemyRealm: RealmIndex
  enemyLayer: number
  battleMode: BattleMode
  cultivationGained: number
  daoExpGained: number
  spiritStonesGained: number
  daoYuanGained: number
  cardExpGains: { cardId: string; exp: number; mastery: number; levelBefore: number; levelAfter: number }[]
  realmLeveledUp: boolean
  choices: OpportunityChoice[]
  rerolled: boolean
  claimed: boolean
  newCardUnlocked?: string
  hiddenEventsTriggered: string[]
}

export interface PendingEventState {
  eventId: string
  name: string
  stage: number // 0 = choose branch, 1..3 = multi-fight (e.g. 天骄盛会)
  chosenIndex?: number
  awaitingRiskConfirm?: boolean
  completed: boolean
  resultSummary?: string
}

export interface ReincarnationSession {
  active: boolean
  stage: 1 | 2 | 3 | 4 // 4 = completed, awaiting summary confirm
  wins: number
  stageResults: ('pending' | 'win' | 'loss')[]
  deathRealm: RealmIndex
  deathLayer: number
  deathCultivation: number
  deathCultivationReq: number
  deathDaoLevel: number
  ascended: boolean
  fromTribulation: boolean
  specialNoLoss: boolean // 天命不绝
  summaryApplied: boolean
  resultText?: string
}

export interface TribulationSession {
  active: boolean
  stage: 1 | 2 | 3 // 肉身之劫 / 万法之劫 / 大道之劫
  completedStages: number
}

export interface EnemyEncounterRecord {
  templateId: string
  encounters: number
  wins: number
  losses: number
  firstDefeatRealm?: string
  peakDamage: number
}

export interface ChronicleEntry {
  id: string
  timestamp: number
  kind: 'realm' | 'battle' | 'card' | 'reincarnation' | 'ascension' | 'endless' | 'hidden'
  title: string
  detail: string
}

export interface GameSettings {
  musicEnabled: boolean
  sfxEnabled: boolean
  musicVolume: number
  sfxVolume: number
  animationSpeed: 'full' | 'fast' | 'instant'
  screenShake: boolean
  particles: boolean
}

export interface PlayerSaveState {
  schemaVersion: 4
  contentVersion: '4.0.0'
  slotId: 1 | 2 | 3
  saveRevision?: number // Monotonic per-slot revision for cross-tab optimistic locking
  createdAt: number
  updatedAt: number
  name: string
  seed: string
  rngState: number
  // Realm & progression
  realm: RealmIndex
  layer: number // 1..9
  cultivation: number
  ascended: boolean
  daoLevel: number
  daoExp: number
  // Currencies (ONLY 2!)
  spiritStones: number
  daoYuan: number
  // Cards & presets
  ownedCards: Record<string, OwnedCardState>
  presets: PresetConfig[] // length 5
  activePresetId: number  // 1..5
  firstTreasureClaimed: boolean
  // Opportunities held
  zaoHuaSlots: ActiveOpportunityState[] // max 2
  daoLawSlot: ActiveOpportunityState | null // max 1
  protectSlot: ActiveOpportunityState | null // max 1 (逆命机缘)
  destinySlot: ActiveOpportunityState | null // max 1 (持续天命)
  pendingEvent: PendingEventState | null // max 1
  // Pity counter
  winsSinceKuangShi: number // 30 -> guaranteed 旷世+
  // Advance unlocked inheritance challenges (仙人指路)
  earlyUnlockedInheritances: string[]
  completedInheritances: string[]
  // Current enemies & battle & rewards
  enemyCandidates: EnemyCandidate[]
  mainStage?: MainStageProgress
  activeBattle: BattleState | null
  pendingReward: PendingVictoryReward | null
  reincarnation: ReincarnationSession | null
  tribulation: TribulationSession | null
  // Pending sub-pickers (e.g. 五行秘藏 pick 1 of 3, free respec, 首次法宝选择)
  pendingPicker: {
    kind: 'pick_new_aux' | 'pick_any_aux' | 'pick_first_treasure' | 'pick_free_respec' | 'replace_slot'
    title: string
    options: string[]
    respecScope?: 'xuan' | 'any_tier' | 'full_card'
    incomingOpp?: ActiveOpportunityState
  } | null
  // Endless mode
  endlessHighestFloor: number
  endlessSelectedFloor: number
  endlessManualRecords: Record<string, number> // manualId -> highest floor cleared
  // Records & cosmetics (ZERO stat bonuses!)
  stats: {
    totalBattles: number
    totalWins: number
    totalLosses: number
    peakDamage: number
    peakDamageEnemy: string
    crossRealmWins: number
    reincarnationCount: number
    reincarnationPerfectCount: number
    reincarnationTrialWins: number
    neverDied: boolean
    failedTribulationThenRevived: boolean
  }
  enemyRecords: Record<string, EnemyEncounterRecord>
  chronicles: ChronicleEntry[]
  unlockedTitles: string[]
  equippedTitle: string | null
  unlockedEffects: string[] // 紫霄仙光, 万法归一
  equippedEffect?: string | null
  unlockedCardBacks: string[] // 仙缘照影
  equippedCardBack?: string | null
  hiddenEventsDone: string[]
  // Last claimed settlement ID for idempotency
  lastSettlementId: string | null
  settings: GameSettings
}
