export type CardSlot = '主功法' | '装备' | '招式' | '法宝' | '辅助'
export type LegacyCardSlot = CardSlot | '外功' | '武器' | '心法'
export type FiveElement = '金' | '木' | '水' | '火' | '土'
export type ElementType = FiveElement | '风' | '雷' | '玄'

export type ManualSchool =
  | '均衡流'
  | '多牌组合流'
  | '单牌爆发流'
  | '法宝御器流'
  | '弃牌运转流'
  | '五行生克流'
  | '速攻流'
  | '持久战流'
  | '神通蓄力流'
  | '特殊规则流'
  | '魔修流'

export type MasteryStage = '入门' | '小成' | '大成' | '圆满'

export type EffectOp =
  | 'p'
  | 'm'
  | 'x'
  | 'pScale'
  | 'mPerRes'
  | 'rForce'
  | 'insight'
  | 'grow'
  | 'draw'
  | 'echo'
  | 'repeat'
  | 'hand'
  | 'redraw'
  | 'resBoost'
  | 'pierce'
  | 'pPerDiscard'
  | 'mPerDiscard'
  | 'mPerDistinct'
  | 'qiGain'

export type ConditionKind =
  | 'all'
  | 'boss'
  | 'enemyWard'
  | 'gearResonance'
  | 'weapon'
  | 'gearTag'
  | 'auxTag'
  | 'resonance'
  | 'selected'
  | 'minSelected'
  | 'element'
  | 'afterRedraw'
  | 'discarded'
  | 'attack'
  | 'diverse'
  | 'samePrevElement'
  | 'qiMin'
  | 'hasTreasureSlot'
  | 'deckEmpty'
  | 'handSizeMin'
  | 'playedCurse'
  | 'banishedCurseMin'
  | 'handCurseMin'

export type Condition = {
  kind: ConditionKind
  value: string | number | Condition[]
}

export type Effect = {
  op: EffectOp
  value: number
  when?: Condition
  upgrade?: number
  inHand?: boolean
}

export type CurseCategory = '透支' | '牺牲' | '条件' | '赌博' | '寄生' | '双刃' | '心魔'

export type CurseBacklashScope = 'current' | 'next' | 'remaining'

export type CurseBacklash =
  | { kind: 'rFactor'; scope: 'current'; value: number }
  | { kind: 'damageFactor'; scope: 'next' | 'remaining'; value: number; charges?: number }
  | { kind: 'maxPlayMod'; scope: 'next' | 'remaining'; value: number; charges?: number }
  | { kind: 'handSizeMod'; scope: 'next' | 'remaining'; value: number; charges?: number }
  | { kind: 'clearQi'; scope: 'current' }
  | { kind: 'spendQi'; scope: 'current'; value: number }
  | { kind: 'spendRedraw'; scope: 'current'; value: number }
  | { kind: 'spendAttack'; scope: 'current'; value: number }
  | { kind: 'banishRandomUnselected'; scope: 'current'; count?: number }
  | { kind: 'banishSelfOnPlay'; scope: 'current' }

export type CursePlayRule =
  | { kind: 'damageFactor'; value: number; upgradePct?: number }
  | { kind: 'powerPct'; value: number; upgrade?: number }
  | { kind: 'condDamageFactor'; cond: 'onlySelf' | 'lastAttack' | 'enemyWardMin'; threshold?: number; passFactor: number; failFactor: number; upgradePct?: number; ignoreWardOnPass?: boolean }
  | { kind: 'condResFactor'; minDistinct: number; passFactor: number; failFactor: number; upgradePct?: number }
  | { kind: 'gambleDamageFactor'; chance: number; winFactor: number; loseFactor: number; upgradePct?: number }
  | { kind: 'gambleIgnoreWard'; chance: number; loseFactor: number }
  | { kind: 'gambleRangeFactor'; min: number; max: number; upgradeMaxPct?: number }
  | { kind: 'chaosMutateOthers'; boostPct: number; weakenPct: number; minOthers: number; upgradeBoost?: number }
  | { kind: 'parasiteStackPower'; perStack: number; upgradePerStack?: number }
  | { kind: 'parasiteStackDamagePct'; perStackPct: number; upgradePerStack?: number }
  | { kind: 'copyNormalAuxNumeric'; selfDamageFactor: number }

export type CurseInHandRule =
  | { kind: 'multAdd'; value: number }
  | { kind: 'multFactor'; value: number }
  | { kind: 'powerAdd'; value: number }
  | { kind: 'rFactor'; value: number }
  | { kind: 'damagePct'; value: number }
  | { kind: 'parasiteMultPerStack'; value: number; maxStacks: number }
  | { kind: 'parasiteDamagePctPerStack'; value: number; maxStacks: number }
  | { kind: 'loseQiOnAttack'; value: number }
  | { kind: 'occupyOnly' }

export type CurseMeta = {
  category: CurseCategory
  banishOnDiscard?: boolean
  maxStacks?: number
  playRules?: CursePlayRule[]
  backlashes?: CurseBacklash[]
  inHandRules?: CurseInHandRule[]
  playText?: string
  backlashText?: string
  inHandText?: string
  banishText?: string
}

export type ActiveBacklash = {
  id: string
  sourceId: string
  sourceName: string
  kind: 'damageFactor' | 'maxPlayMod' | 'handSizeMod'
  value: number
  remaining: number // -1 means entire remaining battle
}

export type Card = {
  id: string
  name: string
  slot: CardSlot
  element: ElementType
  icon: string
  artId?: string
  quality?: number
  minRealm?: number
  curse?: boolean
  curseMeta?: CurseMeta
  school?: ManualSchool
  ultimateSkillId?: DaoArtId
  tags: string[]
  weapon?: string
  effects: Effect[]
}

export type BattleRules = {
  deckCapacity: number
  handSize: number
  minPlayCards: number
  maxPlayCards: number
  maxAttacks: number
  maxDiscards: number
  treasureSlots: number
  skillEnergyMax: number
  basePowerMultiplier: number
  finalDamageMultiplier: number
  skillPowerMultiplier: number
  allowSkill: boolean
  allowZeroCards: boolean
  extraRecycleCount: number
  equipmentPowerBonus: number
  treasureScaleBonus: number
  freeDiscardPerBattle: number
  locksHandSize?: boolean
  locksDiscards?: boolean
}

export type RuleModifier =
  | { key: 'deckCapacity' | 'handSize' | 'minPlayCards' | 'maxPlayCards' | 'maxAttacks' | 'maxDiscards' | 'treasureSlots' | 'skillEnergyMax' | 'extraRecycleCount' | 'freeDiscardPerBattle'; mode: 'set' | 'add'; value: number }
  | { key: 'basePowerMultiplier' | 'finalDamageMultiplier' | 'skillPowerMultiplier' | 'equipmentPowerBonus' | 'treasureScaleBonus'; mode: 'set' | 'add' | 'mul'; value: number }
  | { key: 'allowSkill' | 'allowZeroCards'; mode: 'set'; value: boolean }

export type ManualMechanic =
  | { kind: 'mPerDistinctElement'; value: number } // 02 混元一气功: +0.15 M per distinct aux element
  | { kind: 'rampAttackFactor'; start: number; step: number } // 03 九转玄功 / 23 滴水穿石诀
  | { kind: 'weaponMatchFactor'; weapon: string; factor: number } // 07 独剑问天诀
  | { kind: 'exactSelectedFactor'; count: number; factor: number; fallback?: number } // 09 一念斩仙诀
  | { kind: 'discardStackM'; perDiscard: number } // 13 轮回衍天诀
  | { kind: 'discardCardPowerPct'; pct: number } // 14 枯荣生灭功
  | { kind: 'discardQiBonus'; qi: number } // 15 天机易数诀
  | { kind: 'fiveGenBonusR'; perPair: number; maxPairs: number } // 16 五行轮转诀
  | { kind: 'counterAuxScale'; counterBonus: number; resistedPenalty: number } // 17 五行破极经
  | { kind: 'exactDistinctFactor'; count: number; factor: number; fallback: number } // 18 混沌化生诀 / 29 阴阳两仪诀
  | { kind: 'elementAuxScale'; element: ElementType; bonus: number; onlyMult?: boolean } // 19 九劫雷典 / 20 烈阳焚天诀
  | { kind: 'attackScheduleFactor'; factors: number[] } // 21 天魔解体经
  | { kind: 'normalAttackFactor'; factor: number } // 25 聚灵归元诀 / 27 大道鸿蒙经
  | { kind: 'zeroAuxFactor'; zeroFactor: number; withAuxFactor: number } // 28 无相心经
  | { kind: 'battleStartInjectCurses'; count: number } // legacy hook
  | { kind: 'banishCurseDamagePct'; perBanish: number; maxStacks: number } // 31 吞魔噬天诀: 放逐受侵蚀牌增伤
  | { kind: 'unplayedCurseBonus'; pctPerCard: number; maxCards: number; inHandPenaltyScale: number } // 32 九劫不灭经: 留手受侵蚀牌增伤
  | { kind: 'cursePlayNumericScale'; bonusPct: number } // 33 以魔证道诀: 强化双刃侵蚀正面收益
  | { kind: 'refillInjectCurse'; perTurn: number; maxPerBattle: number } // legacy hook
  | { kind: 'backlashFactorMod'; addFactor: number } // Generic backlash modifier hook
  | { kind: 'negateFirstCorruption'; count: number } // 太上忘情录: 每场抵消前 N 次侵蚀
  | { kind: 'inHandCorruptionScale'; scale: number } // 混元一气功: 滞手负面数值比例 (0.7)
  | { kind: 'discardCorruptedBonusM'; value: number } // 轮回衍天诀: 弃掉受侵蚀牌额外倍率 M
  | { kind: 'corruptedPlayNumericPct'; pct: number } // 寂灭魔经: 受侵蚀牌正面数值收益提高
  | { kind: 'crossTurnBacklashReducePct'; pct: number } // 长生不灭经: 跨轮反噬惩罚减轻 30%
  | { kind: 'extraCorruptionBudget'; count: number } // 吞魔噬天诀 / 以魔证道诀: 主动增加侵蚀次数

export type CorruptionStatusCategory = 'negative' | 'doubleEdged'
export type CorruptionStatusGroup = 'weaken' | 'inHand' | 'cost' | 'doubleEdged'

export type CorruptionStatusEffects = {
  selfPowerPct?: number
  selfMultPct?: number
  selfNumericPct?: number
  selfNumericPctPerStack?: number
  disableSpecial?: boolean
  disableResonance?: boolean
  inHandMultAdd?: number
  inHandLoseQi?: number
  inHandDamagePct?: number
  inHandDamagePctPerStack?: number
  inHandResAdd?: number
  nextDamageFactor?: number
  playSlotCost?: number
  spendQi?: number
  nextHandSizeMod?: number
  nextMaxPlayMod?: number
  currentRFactor?: number
  gambleNumeric?: { chance: number; winPct: number; losePct: number }
  soloNumeric?: { soloPct: number; groupPct: number }
}

export type CorruptionStatusDef = {
  id: string
  code: string
  name: string
  category: CorruptionStatusCategory
  group: CorruptionStatusGroup
  icon: string
  description: string
  shortText: string
  maxStacks: number
  stackOnEndTurn?: boolean
  effects: CorruptionStatusEffects
}

export type CardBattleStatus = {
  id: string
  sourceEnemyId?: string
  stacks: number
  appliedAtAttack: number
}

export type EnemyCorruptionLowHpSkill = {
  thresholdPct: number
  statusId: string
  name: string
}

export type EnemyCorruptionConfig = {
  minCorruptions: number
  maxCorruptions: number
  allowedStatuses: string[]
  skillName: string
  skillText: string
  targetStrategy: 'random' | 'non-fire' | 'resonant' | 'highest-power'
  allowBreakHalfLimit?: boolean
  lowHpSkill?: EnemyCorruptionLowHpSkill
}

export type BoonDurationKind = 'nextBattle' | 'nextReward' | 'nextClears'

export type BoonRequires = {
  allowSkill?: boolean
  allowDiscard?: boolean
  minAttacks?: number
  minHandSize?: number
}

export type BoonEffects = {
  negateCorruptions?: number
  startQi?: number
  handSizeBonus?: number
  handSizeMod?: number
  maxPlayBonus?: number
  discardBonus?: number
  disableDiscard?: boolean
  attackBonus?: number
  attackMod?: number
  elementNumericPct?: { element: ElementType; pct: number }
  resonanceGainPct?: number
  firstAttackFactor?: number
  afterFirstAttackFactor?: number
  damageFactor?: number
  basePowerPct?: number
  disableSkill?: boolean
  extraCorruptions?: number
  enemyHpPct?: number
  bonusRewardOnWin?: boolean
  immediateRareCard?: boolean
  playCorruptedDamagePct?: number
  playCorruptedCap?: number
  guaranteeRareReward?: boolean
  rewardChoiceCount?: number
  doubleCardXp?: boolean
}

export type TempBoonDef = {
  id: string
  name: string
  badge: string
  icon: string
  duration: BoonDurationKind
  charges: number
  summary: string
  requires?: BoonRequires
  effects: BoonEffects
}

export type RiskBoonDef = {
  id: string
  name: string
  badge: string
  icon: string
  duration: BoonDurationKind
  charges: number
  benefitText: string
  costText: string
  requires?: BoonRequires
  effects: BoonEffects
}

export type ActiveBoon = {
  id: string
  kind: 'temp' | 'risk'
  remaining: number
  boundManualId?: string
}

export type MasteryBonus = {
  stage: MasteryStage
  clears: number
  summary: string
  ruleModifiers?: RuleModifier[]
  mechanicDelta?: number // e.g. extra factor/value bonus scaled gently by mastery
}

export type ManualConfig = {
  id: string
  name: string
  school: ManualSchool
  summary: string
  restrictionHint?: string
  ultimateSkillId: DaoArtId
  ruleModifiers: RuleModifier[]
  mechanics: ManualMechanic[]
  mastery: MasteryBonus[]
}

export type TreasureMechanic =
  | { kind: 'discardNextPowerPct'; pct: number; scalable: true } // 1 镇山印
  | { kind: 'firstFireMult'; value: number; scalable: true } // 2 长明灯
  | { kind: 'strikeQiBonus'; value: number; scalable: true } // 3 聚灵珠
  | { kind: 'counterFirstFactor'; factor: number; scalable: true } // 6 阴阳镜
  | { kind: 'enemyWardReduce'; cut: number; scalable: true } // 7 玄黄塔
  | { kind: 'elementAuxScale'; element: ElementType; bonus: number; scalable: true } // 9 定海珠
  | { kind: 'weaponBasePowerPct'; weapon: string; pct: number; scalable: true } // 11 万剑匣
  | { kind: 'exactDistinctBonusR'; count: number; bonus: number; scalable: true } // 12 混元鼎

export type TreasureConfig = {
  id: string
  name: string
  summary: string
  ruleModifiers?: RuleModifier[]
  mechanics?: TreasureMechanic[]
}

export type ResonanceScope = 'gear' | 'aux'
export type Resonance = {
  id: string
  scope: ResonanceScope
  name: string
  factor: number
  upgrade: number
  cards?: string[]
  elements?: ElementType[]
  tags?: string[]
  weapon?: string
}

export type WardKind =
  | 'always'
  | 'missing'
  | 'noResonance'
  | 'gearNoResonance'
  | 'full'
  | 'solo'
  | 'noWeapon'

export type Ward = {
  cut: number
  kind: WardKind
  value?: string
}

export type Affix = {
  id: string
  name: string
  text: string
  minRealm: number
  factor: number
  ward?: Ward
  injectCurse?: {
    onAttacks: number[]
    count: number
  }
}

export type EnemyRank = 'rare' | 'elite' | 'special'

export type StanceKind = 'normal' | 'fortify' | 'expose' | 'suppress-full' | 'require-res'

export type EncounterPhase = {
  attack: number
  kind: StanceKind
  name: string
  text: string
}

export type Encounter = {
  stage: number
  rank?: EnemyRank
  template: string
  type: string
  name: string
  element?: FiveElement
  realm: string
  target: string
  art: string
  title: string
  ward: Ward | null
  boss: boolean
  affixes: Affix[]
  rhythm?: EncounterPhase[]
  corruption?: EnemyCorruptionConfig
}

export type DaoArtId = 'blade-surge' | 'harmony-burst' | 'cycle-shift'

export type DaoArtDefinition = {
  id: DaoArtId
  name: string
  tag: string
  summary: string
  cost: number
  instant?: boolean
  effects: Effect[]
}

export type PathDefinition = {
  id: string
  name: string
  tag: string
  gear: Partial<Record<string, string>>
  deck: Partial<Record<string, string>>
}

export type BreakthroughChoice = {
  id: string
  name: string
  effects: Effect[]
}
