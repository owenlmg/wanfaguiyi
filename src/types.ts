export type CardSlot = '主功法' | '外功' | '武器' | '心法' | '法宝' | '辅助'
export type FiveElement = '金' | '木' | '水' | '火' | '土'
export type ElementType = FiveElement | '风' | '雷' | '玄'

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

export type Card = {
  id: string
  name: string
  slot: CardSlot
  element: ElementType
  icon: string
  quality?: number
  minRealm?: number
  curse?: boolean
  tags: string[]
  weapon?: string
  effects: Effect[]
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
