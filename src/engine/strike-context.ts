import type { ResonanceEvalResult } from './elements'
import type {
  BattleState,
  CardElement,
  FiveElement,
  HandCardInstance,
  StrikeLogStep,
} from './types'

export interface CardRawContribution {
  uid: string
  cardId: string
  isMirror: boolean
  isRealAux: boolean
  effectiveElement: CardElement
  level: number
  rawP: number
  rawM: number
  rawR: number
  eroded: boolean
  immuneNumericalDebuff: boolean
  isFreePlay: boolean
  counterMod: number
}

export interface StrikeContext {
  state: BattleState
  played: HandCardInstance[]
  playedIds: string[]
  isDaoArt: boolean
  daoArtCostPaid: number
  totalQiSpentThisStrike: number
  sanmeiPaidBase: boolean
  sanmeiExtraBurned: number
  demonBurnedQi: number
  // Effective limits & flags
  effectiveMaxPlay: number
  actualPlayCount: number
  freePlayUids: Set<string>
  isSingleCard: boolean
  isFirstStrike: boolean
  isLastStrike: boolean
  isSecondHalf: boolean
  enemyHpRatioBefore: number
  enemyHasShieldBefore: boolean
  enemyRawReductionBefore: number
  enemyRealmHigherSmall: number // in layers
  enemyRealmHigherBig: boolean
  // Cleanse & resist tracking
  numericalResist: number // 0..1.0
  immuneNumericalDebuff: boolean
  cleansedCount: number
  resistedCount: number
  resistedPLoss: number
  isPureState: boolean // 纯阳无垢: all selected cards have no ordinary debuff after cleanse
  // Element & resonance
  invertedElements: boolean
  shangshanElement?: FiveElement
  resonanceResult?: ResonanceEvalResult
  distinctFiveElements: FiveElement[]
  // Snapshot of raw values (Phase 3 -> Phase 5)
  playerBaseP: number
  equipRawP: number
  equipRawM: number
  equipRawR: number
  moveRawP: number
  moveRawM: number
  moveRawR: number
  auxContribs: CardRawContribution[]
  // Accumulators across phases
  totalP: number
  totalM: number
  totalR: number
  // Percentage bonuses (additive within category, applied in Phase 6)
  totalPPctBonus: number
  totalMPctBonus: number
  totalRPctBonus: number
  // Floors (Phase 6 - highest wins, never negates voluntary costs)
  mFloor: number
  rFloor: number
  // Voluntary costs applied AFTER floors (cannot be cancelled by floor or resist!)
  taiyinPLossRatio: number
  taiyinActualPLost: number
  // 5 F-multiplier zones (Phase 7: additive bonus within each zone, zones multiply!)
  fManualBonus: number     // zone starts at manual base F (e.g. 1.3 for sword) + additive bonuses
  fManualMulExtra: number  // explicit multiplicative exceptions (e.g. 逆天证道 ×2.5)
  fCardBonus: number       // starts at 1.0 + additive bonuses
  fCritMul: number         // 1.0 or critMultiplier
  fDaoArtMul: number       // 1.0 or Dao Art multiplier
  fOppBonus: number        // starts at 1.0 + additive bonuses from opportunities/laws
  fOppMulExtra: number     // explicit multiplicative laws (破釜沉舟 ×10, etc.)
  // Crit (Phase 4)
  critEnabled: boolean
  critChance: number
  guaranteedCrit: boolean
  critMultiplier: number
  isCrit: boolean
  // Defense / Pierce / Shield (Phase 8 & 9)
  pierce: number                 // 0..0.90
  ignoreRemainingReductionHalf: boolean // 剑仙A / 破法金针仙C / 九霄劫雷圣C
  enemyReductionCap: number      // default 0.90, lowered by 镇岳真诀 B线
  shieldShredPct: number         // additive up to 0.80 (破法金针地A/仙A)
  shieldDamageBonusPct: number   // additive +% damage to shield (枪地C, 破法金针玄A/天A)
  shieldBreakOverflowPct: number // 破法金针圣A +50% remaining damage after shield break
  // Follow-ups (惊鸿式)
  followUpRatios: { label: string; ratio: number }[]
  // Qi gain & post-strike flags
  qiGainFlat: number
  qiGainScalePct: number
  springQiProduced: number
  extraAttacksThisStrike: number
  consumeAttack: boolean
  backlashOccurred: boolean
  backlashEffectiveRatio: number
  fentianActualBacklashRatio: number
  // Tracking masteries triggered this strike (cardId -> true, max once per strike)
  masteryTriggered: Set<string>
  // Immutable settlement steps log
  steps: StrikeLogStep[]
}
