import branchConfig from './card-branches.json'
import progression from './progression.json'
import rawCards from './cards.json'
import rawCurses from './curses.json'
import rawEnemies from './enemies.json'
import rawResonances from './resonances.json'
import rawBreakthroughs from './breakthroughs.json'
import rawPaths from './paths.json'
import rawDaoArts from './dao-arts.json'
import { offer } from './legacy/roguelike'
import type {
  BreakthroughChoice,
  Card,
  CardSlot,
  Condition,
  DaoArtDefinition,
  DaoArtId,
  Effect,
  EffectOp,
  Encounter,
  EncounterPhase,
  FiveElement,
  PathDefinition,
  Resonance,
  Ward
} from './types'
import { elementCountering, elementGenerating, elementResistedBy } from './world'

export type {
  BreakthroughChoice,
  Card,
  CardSlot,
  Condition,
  DaoArtDefinition,
  DaoArtId,
  Effect,
  EffectOp,
  Encounter,
  EncounterPhase,
  PathDefinition,
  Resonance,
  Ward
}

export const paths: PathDefinition[] = rawPaths
export const resonances: Resonance[] = rawResonances as Resonance[]
export const breakthroughs: BreakthroughChoice[] = rawBreakthroughs as BreakthroughChoice[]
export const daoArts: DaoArtDefinition[] = rawDaoArts as DaoArtDefinition[]
export const daoArtById = Object.fromEntries(daoArts.map(art => [art.id, art])) as Record<DaoArtId, DaoArtDefinition>
const cultivation = Object.fromEntries(breakthroughs.map(choice => [choice.id, choice]))

export const cards: Card[] = rawCards as Card[]
export const curseCards: Card[] = rawCurses as Card[]
export const allCards: Card[] = [...cards, ...curseCards]
export const catalog: Record<string, Card> = Object.fromEntries(allCards.map(card => [card.id, card]))
export const enemies = rawEnemies.filter(enemy => !enemy.rank)
export const starterGear = ['breath', 'palm', 'sword', 'heart', 'seal', 'lamp']
export const gearSlots: CardSlot[] = starterGear.map(id => catalog[id].slot)
const starterDeck = cards.filter(card => card.slot === '辅助').slice(0, 12)
export const branchLevels: number[] = branchConfig.levels
export const branchChoices: { id: string; name: string; effects: Effect[] }[] = branchConfig.choices as { id: string; name: string; effects: Effect[] }[]

export type Copy = { uid: number; id: string; level: number }
export type Reward = { kind: 'add' | 'remove' | 'copy' | 'upgrade' | 'gear' | 'gearUpgrade' | 'resUpgrade'; id?: string }
export type ExpeditionConfig = {
  enemy: Encounter
  bonusM: string
  handSize: number
  redraws: number
  attacks: number
  campaignGrowth?: boolean
}
export type Run = {
  branchEffects?: Record<string, string[]>
  expedition?: ExpeditionConfig
  recordId?: string
  path?: string
  legacyStageTarget?: number
  peakDamage: string
  seed: string
  rng: number
  phase: 'battle' | 'reward' | 'lost' | 'won'
  stage: number
  damage: string
  attacks: number
  redraws: number
  deck: Copy[]
  gear: string[]
  owned: string[]
  nextUid: number
  draw: number[]
  discard: number[]
  banished?: number[]
  hand: number[]
  selected: number[]
  gearLevels: Record<string, number>
  resonanceLevels: Record<string, number>
  permanentP: string
  cultivation: string[]
  breakthroughOffers: string[]
  drawBonus: number
  usedRedraws: number
  redrawPending: boolean
  rewards: Reward[]
  claimed: boolean
  last: Result | null
  shuffles: number
  qi?: number
  daoArt?: DaoArtId
  daoArtArmed?: boolean
  continued?: boolean
}

export type ScoreStep = {
  field: 'p' | 'm' | 'r' | 'pierce' | 'damage' | 'grow' | 'draw'
  value: number | string
  label: string
  sources?: string[]
  cue?: 'resonance' | 'ward' | 'dao' | 'expose'
}

export type WardBreakdown = {
  name: string
  ward: Ward
  triggered: boolean
}

export type ElementRelation = {
  enemyElement: FiveElement
  status: 'counter' | 'synergy-counter' | 'resisted' | 'exotic' | 'neutral'
  label: string
  sources: string[]
  exoticLabels?: string[]
}

export type Result = {
  scoreSteps?: ScoreStep[]
  gearR?: string
  auxiliaryR?: string
  rawR?: string
  p: string
  m: string
  r: string
  damage: string
  resonances: string[]
  steps: string[]
  cut: number
  pierce?: number
  prevented?: number
  matches?: { id: string; name: string; scope: string; sources: string[] }[]
  growth?: string
  insight?: Record<string, string>
  drawBonus?: number
  activeEffects?: Record<string, number[]>
  counter?: { text: string; sources: string[] }
  enemyPhase?: EncounterPhase
  exposed?: boolean
  qiGain?: number
  wardBreakdown?: WardBreakdown[]
  elementRelation?: ElementRelation
}

const ratio = (value: number | bigint) => {
  const scaled = BigInt(value)
  const fraction = String(scaled % 100n).padStart(2, '0').replace(/0+$/, '')
  return String(scaled / 100n) + (fraction ? '.' + fraction : '')
}

const opLabel = (op: EffectOp, value: number | bigint): string => {
  const num = BigInt(value)
  switch (op) {
    case 'p': return num < 0n ? '威力 ' + num : '威力 +' + num
    case 'm': return num < 0n ? '倍率 -' + ratio(-num) : '倍率 +' + ratio(num)
    case 'x': return '倍率 ×' + ratio(num)
    case 'pScale': return '威力 ×' + ratio(num)
    case 'mPerRes': return '每项已触发共鸣使倍率 +' + ratio(num)
    case 'rForce': return '共鸣倍率 ×' + ratio(num)
    case 'insight': return '首通胜利永久威力 +' + num + '（每种装备最多 +' + progression.insightLimit + '）'
    case 'grow': return '本场后续出招威力 +' + num
    case 'draw': return '下次发牌 +' + num + ' 张（最多 7 张）'
    case 'echo': return num < 0n ? '最终伤害 ' + num + '%' : '追加 ' + num + '% 基础伤害'
    case 'repeat': return '重触发其他辅助的前 ' + num + ' 项威力、加算倍率或破甲'
    case 'hand': return '每手多抽 ' + num + ' 张'
    case 'redraw': return '每关弃牌机会 +' + num
    case 'resBoost': return '已触发的每项共鸣系数 +' + num + ' 个百分点'
    case 'pierce': return '抵消减伤 ' + num + ' 个百分点'
  }
}

const conditionLabel = ({ kind, value }: Condition): string => {
  switch (kind) {
    case 'all': return (value as Condition[]).map(conditionLabel).join('且')
    case 'boss': return '对阵首领'
    case 'enemyWard': return '敌人具有减伤能力'
    case 'gearResonance': return '触发至少 ' + value + ' 项装备共鸣'
    case 'weapon': return '装备' + value + '类武器'
    case 'gearTag': return '装备含' + value + '流派'
    case 'auxTag': return '辅助含' + value + '流派'
    case 'resonance': return '触发' + (resonances.find(item => item.id === value)?.name ?? value)
    case 'selected': return '恰选 ' + value + ' 张辅助'
    case 'minSelected': return '选至少 ' + value + ' 张辅助'
    case 'element': return '选有' + value + '系辅助'
    case 'afterRedraw': return '弃牌后的首次出招'
    case 'discarded': return '本关已弃牌至少 ' + value + ' 次'
    case 'attack': return '第 ' + value + ' 次出招'
    case 'diverse': return '辅助含 ' + value + ' 种属性'
  }
}

function effectValue(effect: Effect, level: number, campaignGrowth = false) {
  const gain = BigInt(level) * BigInt(effect.upgrade ?? 0)
  const limit = campaignGrowth ? (progression.scalingGrowthLimits as Record<string, number>)[effect.op] : undefined
  const bounded = limit === undefined ? gain : gain * BigInt(limit) / (gain + BigInt(limit))
  return BigInt(effect.value) + bounded
}

function effectDescription(effect: Effect, level: number, campaignGrowth = false) {
  return (effect.when ? conditionLabel(effect.when) + '时，' : '') + opLabel(effect.op, effectValue(effect, level, campaignGrowth))
}

export function describeEffects(effects: Effect[]) {
  return effects.map(effect => effectDescription(effect, 0)).join('；')
}

export function isDoubleEdgedCard(card: Card | undefined): boolean {
  return Boolean(card?.curse && card.effects.some(effect => !effect.inHand))
}

export function describe(card: Card, level = 0, campaignGrowth = false) {
  if (!card.curse) {
    return card.effects.map(effect => effectDescription(effect, level, campaignGrowth)).join('；')
  }
  const pos = card.effects.filter(e => !e.inHand).map(e => effectDescription(e, level, campaignGrowth)).join('；')
  const neg = card.effects.filter(e => e.inHand).map(e => effectDescription(e, 0, false)).join('；')
  if (pos && neg) return `出招：${pos} ｜ 滞手负效：${neg}（弃牌本场不再出现）`
  return `滞手负效：${neg || pos}（弃牌本场不再出现）`
}

export function cardFace(card: Card, level: number, campaignGrowth = false) {
  const badges: { op: EffectOp; text: string; description: string; negative?: boolean }[] = []
  const special: { op: EffectOp; description: string; index: number; negative?: boolean }[] = []
  for (let index = 0; index < card.effects.length; index++) {
    const effect = card.effects[index]
    const { op, when, inHand } = effect
    const baseDesc = effectDescription(effect, inHand ? 0 : level, inHand ? false : campaignGrowth)
    if (inHand) {
      const value = effectValue(effect, 0, false)
      const text =
        op === 'p' ? String(value) :
        op === 'm' ? (value < 0n ? '-' + ratio(-value) : '+' + ratio(value)) :
        op === 'x' || op === 'rForce' ? '×' + ratio(value) :
        op === 'echo' ? value + '%' : String(value)
      const description = '滞手负效：' + baseDesc + '（弃牌放逐）'
      badges.push({ op, text, description, negative: true })
      special.push({ op, description, index, negative: true })
      continue
    }
    const description = card.curse ? '出招：' + baseDesc : baseDesc
    if (when || (op !== 'p' && op !== 'm' && op !== 'x')) {
      special.push({ op, description, index })
      continue
    }
    const value = effectValue(effect, level, campaignGrowth)
    const symbol = op === 'x' ? '×' : value < 0n ? '' : '+'
    badges.push({ op, text: symbol + (op === 'p' ? value : ratio(value < 0n ? -value : value)), description })
  }
  return { badges, special }
}

export function roll(state: Run, max: number) {
  let x = state.rng
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  state.rng = x >>> 0
  return Math.floor(state.rng * max / 4294967296)
}

export function shuffle<T>(state: Run, source: T[]) {
  const items = [...source]
  for (let i = items.length - 1; i > 0; i--) {
    const j = roll(state, i + 1)
    const item = items[i]
    items[i] = items[j]
    items[j] = item
  }
  return items
}

function cultivationEffects(state: Run) {
  return state.cultivation.flatMap(id => cultivation[id].effects.map(effect => ({ effect, name: cultivation[id].name })))
}

function cultivationBonus(state: Run, op: EffectOp) {
  return cultivationEffects(state).reduce((sum, { effect }) => sum + (effect.op === op && !effect.when ? effect.value : 0), 0)
}

function fill(state: Run, size: number) {
  while (state.hand.length < size) {
    if (!state.draw.length) {
      if (!state.discard.length) break
      state.draw = shuffle(state, state.discard)
      state.discard = []
      state.shuffles++
    }
    state.hand.push(state.draw.pop()!)
  }
}

export function targetFor(state: Run) {
  return state.expedition?.enemy.target ?? state.legacyStageTarget ?? enemies[state.stage].target
}

export function currentAttackNumber(state: Run) {
  const maxAttacks = state.expedition?.attacks ?? 4
  return Math.max(1, Math.min(maxAttacks, maxAttacks + 1 - state.attacks))
}

export function currentEnemyPhase(state: Run): EncounterPhase | undefined {
  const rhythm = state.expedition?.enemy.rhythm
  if (!rhythm?.length) return undefined
  const index = currentAttackNumber(state) - 1
  return rhythm[Math.min(index, rhythm.length - 1)]
}

export function setStage(state: Run) {
  delete state.legacyStageTarget
  Object.assign(state, {
    phase: 'battle',
    damage: '0',
    attacks: 4,
    redraws: 2 + cultivationBonus(state, 'redraw'),
    usedRedraws: 0,
    redrawPending: false,
    drawBonus: 0,
    breakthroughOffers: [],
    shuffles: 0,
    discard: [],
    banished: [],
    hand: [],
    selected: [],
    rewards: [],
    claimed: false,
    last: null
  })
  state.draw = shuffle(state, state.deck.map(copy => copy.uid))
  fill(state, Math.min(7, 5 + cultivationBonus(state, 'hand')))
}

export function newRun(seed: string, pathId?: string): Run {
  const path = paths.find(item => item.id === pathId)
  const gear = starterGear.map(id => path?.gear[id] ?? id)
  let hash = 2166136261
  for (const char of seed) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619)
  const state: Run = {
    peakDamage: '0',
    path: path?.id,
    seed,
    rng: (hash >>> 0) || 1,
    phase: 'battle',
    stage: 0,
    damage: '0',
    attacks: 4,
    redraws: 2,
    deck: starterDeck.map((card, uid) => ({ uid, id: path?.deck[card.id] ?? card.id, level: 0 })),
    gear,
    owned: [...gear],
    nextUid: starterDeck.length,
    draw: [],
    discard: [],
    hand: [],
    selected: [],
    gearLevels: {},
    resonanceLevels: {},
    permanentP: '0',
    cultivation: [],
    breakthroughOffers: [],
    drawBonus: 0,
    usedRedraws: 0,
    redrawPending: false,
    rewards: [],
    claimed: false,
    last: null,
    shuffles: 0
  }
  setStage(state)
  return state
}

export function newEncounter(
  seed: string,
  expedition: ExpeditionConfig,
  loadout: Pick<Run, 'gear' | 'gearLevels' | 'resonanceLevels' | 'deck' | 'permanentP' | 'cultivation' | 'branchEffects'> & { daoArt?: DaoArtId }
): Run {
  const state = newRun(seed)
  Object.assign(state, loadout, {
    expedition,
    stage: expedition.enemy.stage,
    attacks: expedition.attacks,
    redraws: expedition.redraws,
    hand: [],
    discard: [],
    banished: [],
    nextUid: 0,
    qi: 0,
    daoArt: loadout.daoArt ?? 'blade-surge',
    daoArtArmed: false
  })
  state.draw = shuffle(state, state.deck.map(copy => copy.uid))
  fill(state, expedition.handSize)
  return state
}

export function toggle(state: Run, uid: number) {
  if (state.phase !== 'battle' || !state.hand.includes(uid)) return
  if (state.selected.includes(uid)) state.selected = state.selected.filter(id => id !== uid)
  else if (state.selected.length < 3) state.selected.push(uid)
}

export function redraw(state: Run) {
  if (state.phase !== 'battle' || !state.redraws || !state.selected.length) return
  const size = state.hand.length
  const retired = state.hand.filter(uid => state.selected.includes(uid))
  const banishedCurses = retired.filter(uid => {
    const copy = state.deck.find(item => item.uid === uid)
    return Boolean(copy && catalog[copy.id]?.curse)
  })
  const normalDiscards = retired.filter(uid => !banishedCurses.includes(uid))
  state.hand = state.hand.filter(uid => !state.selected.includes(uid))
  state.redraws--
  state.usedRedraws++
  state.redrawPending = true
  state.selected = []
  if (state.expedition && state.qi !== undefined) {
    state.qi = Math.min(100, state.qi + 20)
  }
  if (banishedCurses.length) {
    state.banished = [...(state.banished ?? []), ...banishedCurses]
  }
  fill(state, size)
  state.discard.push(...normalDiscards)
  fill(state, size)
}

export function toggleDaoArt(state: Run): boolean {
  if (state.phase !== 'battle' || !state.expedition || !state.daoArt) return false
  const art = daoArtById[state.daoArt]
  if (!art) return false
  if (state.daoArtArmed) {
    state.daoArtArmed = false
    return true
  }
  if ((state.qi ?? 0) < art.cost) return false
  if (art.instant) {
    state.qi = Math.max(0, (state.qi ?? 0) - art.cost)
    state.redraws++
    state.redrawPending = true
    state.permanentP = String(BigInt(state.permanentP) + 20n)
    const maxHand = Math.min(7, Math.max(state.hand.length, state.expedition.handSize) + 2)
    fill(state, maxHand)
    return true
  }
  state.daoArtArmed = true
  return true
}

function formatFixed(value: bigint) {
  return (value / 10000n).toString() + '.' + (value % 10000n).toString().padStart(4, '0').replace(/0{1,2}$/, '')
}

function wardApplies(
  ward: Ward,
  elements: Set<string>,
  active: { scope: string }[],
  selectedCount: number,
  gearCards: Card[]
) {
  switch (ward.kind) {
    case 'always': return true
    case 'missing': return !elements.has(ward.value!)
    case 'noResonance': return !active.some(res => res.scope === 'aux')
    case 'gearNoResonance': return !active.some(res => res.scope === 'gear')
    case 'full': return selectedCount === 3
    case 'solo': return selectedCount === 1
    case 'noWeapon': return !gearCards.some(card => card.weapon === ward.value)
  }
}

export function calculate(state: Run, includeTrace = true): Result {
  const handCopies = state.hand.map(uid => state.deck.find(copy => copy.uid === uid)!).filter(Boolean)
  const handCurses = handCopies.filter(copy => catalog[copy.id]?.curse)
  const rawSelected = handCopies.filter(copy => state.selected.includes(copy.uid))
  // Pure curses do not count for positive element/resonance matching; double-edged curses still resolve their positive play effects below.
  const selected = rawSelected.filter(copy => !catalog[copy.id]?.curse || isDoubleEdgedCard(catalog[copy.id]))
  const resonanceSelected = rawSelected.filter(copy => !catalog[copy.id]?.curse)
  const elements = new Set<string>(resonanceSelected.map(copy => catalog[copy.id].element))
  const gearCards = state.gear.map(id => catalog[id])
  const active = resonances.filter(res => res.scope === 'gear'
    ? (res.cards ?? []).every(id => state.gear.includes(id)) &&
      (!res.weapon || gearCards.some(card => card.weapon === res.weapon)) &&
      (res.tags ?? []).every((tag, index, tags) => gearCards.filter(card => card.tags.includes(tag)).length >= tags.slice(0, index + 1).filter(value => value === tag).length)
    : res.elements!.every(element => elements.has(element))
  ).map(res => ({
    ...res,
    sources: res.scope === 'gear'
      ? state.gear.filter(id => res.cards?.includes(id) || res.tags?.some(tag => catalog[id].tags.includes(tag)) || Boolean(res.weapon && catalog[id].weapon === res.weapon)).map(id => 'g:' + id)
      : resonanceSelected.filter(copy => res.elements!.includes(catalog[copy.id].element)).map(copy => 'a:' + copy.uid)
  }))

  const enemyPhase = currentEnemyPhase(state)
  const exposed = enemyPhase?.kind === 'expose'
  const baseWard = state.expedition?.enemy.ward ?? (state.expedition ? null : enemies[state.stage].ward as Ward | null)
  const rhythmWard: { name: string; ward: Ward }[] =
    enemyPhase?.kind === 'fortify' ? [{ name: enemyPhase.name, ward: { kind: 'always', cut: 15 } }] :
    enemyPhase?.kind === 'suppress-full' ? [{ name: enemyPhase.name, ward: { kind: 'full', cut: 12 } }] :
    enemyPhase?.kind === 'require-res' ? [{ name: enemyPhase.name, ward: { kind: 'noResonance', cut: 12 } }] :
    []
  const wards: { name: string; ward: Ward }[] = [
    ...(baseWard ? [{ name: '护体', ward: baseWard }] : []),
    ...(state.expedition?.enemy.affixes ?? []).flatMap(affix => affix.ward ? [{ name: affix.name, ward: affix.ward }] : []),
    ...rhythmWard
  ]

  const activeEffects: Record<string, number[]> = {}
  function matches(condition?: Condition): boolean {
    if (!condition) return true
    const { kind, value } = condition
    switch (kind) {
      case 'all': return (value as Condition[]).every(matches)
      case 'boss': return Boolean(state.expedition?.enemy.boss)
      case 'enemyWard': return wards.length > 0 && !exposed
      case 'gearResonance': return active.filter(res => res.scope === 'gear').length >= Number(value)
      case 'weapon': return gearCards.some(card => card.weapon === value)
      case 'gearTag': return gearCards.some(card => card.tags.includes(String(value)))
      case 'auxTag': return selected.some(copy => catalog[copy.id].tags.includes(String(value)))
      case 'resonance': return active.some(res => res.id === value)
      case 'selected': return selected.length === value
      case 'minSelected': return selected.length >= Number(value)
      case 'element': return elements.has(String(value))
      case 'afterRedraw': return state.redrawPending
      case 'discarded': return state.usedRedraws >= Number(value)
      case 'attack': return (state.expedition?.attacks ?? 4) + 1 - state.attacks === value
      case 'diverse': return elements.size >= Number(value)
    }
  }

  const sources = [...state.gear.map(id => ({ id, level: state.gearLevels[id] ?? 0, key: 'g:' + id })), ...selected.map(copy => ({ ...copy, key: 'a:' + copy.uid }))]
  const operations: { op: EffectOp; value: bigint; name: string; key: string; trigger?: string; cue?: ScoreStep['cue'] }[] = sources.flatMap(({ id, level, key }) =>
    catalog[id].effects.flatMap((effect, index) => {
      if (effect.inHand) return []
      if (!matches(effect.when)) return []
      if (includeTrace && effect.when) (activeEffects[key] ??= []).push(index)
      return [{ op: effect.op, value: effectValue(effect, level, state.expedition?.campaignGrowth), name: catalog[id].name, key }]
    })
  )

  // In-hand curse / double-edged drawback effects trigger whenever left in hand (until banished via 弃牌)
  for (const curseCopy of handCurses) {
    const key = 'a:' + curseCopy.uid
    const card = catalog[curseCopy.id]
    for (let index = 0; index < card.effects.length; index++) {
      const effect = card.effects[index]
      if (!effect.inHand) continue
      if (includeTrace) (activeEffects[key] ??= []).push(index)
      operations.push({
        op: effect.op,
        value: effectValue(effect, 0, false),
        name: '劫煞 · ' + card.name,
        key,
        cue: 'ward'
      })
    }
  }

  for (const { id, key } of sources) {
    for (const branchId of state.branchEffects?.[key] ?? []) {
      const branch = branchChoices.find(choice => choice.id === branchId)
      if (!branch) continue
      for (const effect of branch.effects) {
        if (matches(effect.when)) {
          operations.push({ op: effect.op, value: effectValue(effect, 0), name: catalog[id].name + ' · ' + branch.name, key })
        }
      }
    }
  }

  for (const { effect, name } of cultivationEffects(state)) {
    if (matches(effect.when) && ['p', 'm', 'x', 'pierce', 'echo', 'repeat', 'draw'].includes(effect.op)) {
      operations.push({ op: effect.op, value: effectValue(effect, 0), name, key: '' })
    }
  }

  let daoResBoost = 0n
  if (state.daoArtArmed && state.daoArt) {
    const art = daoArtById[state.daoArt]
    if (art) {
      for (const effect of art.effects) {
        if (effect.op === 'resBoost') daoResBoost += BigInt(effect.value)
        else operations.push({ op: effect.op, value: BigInt(effect.value), name: '道技 · ' + art.name, key: '', cue: 'dao' })
      }
    }
  }

  const repeatable = operations.filter(effect => effect.key.startsWith('a:') && effect.cue !== 'ward' && (effect.op === 'p' || effect.op === 'm' || effect.op === 'pierce'))
  for (const trigger of operations.filter(effect => effect.op === 'repeat')) {
    for (const effect of repeatable.filter(effect => effect.key !== trigger.key).slice(0, Number(trigger.value))) {
      operations.push({ ...effect, name: trigger.name + ' ↻ ' + effect.name, trigger: trigger.key })
    }
  }

  const scoreSteps: ScoreStep[] = []
  const steps = ['基础威力 0 · 基础倍率 1.00 · 基础共鸣 1.00']
  let p = BigInt(state.permanentP)
  if (includeTrace && p) {
    steps.push('永久威力 +' + p)
    scoreSteps.push({ field: 'p', value: String(p), label: '永久威力' })
  }
  let m = 10000n + BigInt(state.expedition?.bonusM ?? 0) * 100n
  if (includeTrace && m !== 10000n) steps.push('永久倍率 → M ' + formatFixed(m))
  let r = 10000n
  let pierce = 0n
  const enemyElement = state.expedition?.enemy.element
  const thunderCopies = enemyElement ? selected.filter(copy => catalog[copy.id].element === '雷') : []
  const windCopies = enemyElement ? selected.filter(copy => catalog[copy.id].element === '风') : []
  const xuanCopies = enemyElement ? selected.filter(copy => catalog[copy.id].element === '玄') : []
  const exoticLabels: string[] = []
  if (thunderCopies.length > 0) {
    pierce += 8n
    exoticLabels.push('天雷破障 +8%')
    if (includeTrace) {
      const thunderSources = thunderCopies.map(copy => 'a:' + copy.uid)
      scoreSteps.push({ field: 'pierce', value: String(pierce), label: '异灵根 · 天雷破障', sources: thunderSources })
      steps.push('异灵根 · 天雷破障 +8% → 破障 ' + pierce + '%')
    }
  }

  for (const op of ['p', 'pScale', 'm', 'mPerRes', 'x', 'pierce', 'rForce'] as const) {
    for (const effect of operations.filter(effect => effect.op === op)) {
      const value = effect.value
      if (op === 'p') { p += value; if (p < 0n) p = 0n }
      if (op === 'pScale') p = p * value / 100n
      if (op === 'm') { m += value * 100n; if (m < 1000n) m = 1000n }
      if (op === 'mPerRes') m += value * 100n * BigInt(active.length)
      if (op === 'rForce') { r = r * value / 100n; if (r < 1000n) r = 1000n }
      if (op === 'x') { m = m * value / 100n; if (m < 1000n) m = 1000n }
      if (op === 'pierce') pierce += value
      if (!includeTrace) continue
      const field = op === 'p' || op === 'pScale' ? 'p' : op === 'rForce' ? 'r' : op === 'pierce' ? 'pierce' : 'm'
      const scoreValue = field === 'p' ? String(p) : field === 'pierce' ? String(pierce) : formatFixed(field === 'r' ? r : m)
      scoreSteps.push({
        field,
        value: scoreValue,
        label: effect.name,
        sources: [effect.key, ...(effect.trigger ? [effect.trigger] : [])].filter(Boolean),
        cue: effect.cue
      })
      const subtotal = field === 'pierce' ? '破障 ' + pierce + '%' : field.toUpperCase() + ' ' + scoreValue
      steps.push(effect.name + ' · ' + opLabel(op, value) + ' → ' + subtotal)
    }
  }

  let gearR = 10000n
  let auxiliaryR = 10000n
  const resBoost = BigInt(cultivationBonus(state, 'resBoost')) + daoResBoost
  for (const resonance of active) {
    const factor = BigInt(resonance.factor) + BigInt(state.resonanceLevels[resonance.id] ?? 0) * BigInt(resonance.upgrade) + resBoost
    r = r * factor / 100n
    if (resonance.scope === 'gear') gearR = gearR * factor / 100n
    else auxiliaryR = auxiliaryR * factor / 100n
    if (!includeTrace) continue
    scoreSteps.push({ field: 'r', value: formatFixed(r), label: resonance.name, sources: resonance.sources, cue: 'resonance' })
    steps.push(resonance.name + ' · 共鸣 ×' + ratio(factor) + ' → R ' + formatFixed(r))
  }

  const wardBreakdown: WardBreakdown[] = wards.map(item => ({
    name: item.name,
    ward: item.ward,
    triggered: !exposed && wardApplies(item.ward, elements, active, selected.length, gearCards)
  }))
  const triggered = wardBreakdown.filter(item => item.triggered)
  const totalWard = triggered.reduce((sum, { ward }) => sum + ward.cut, 0)
  const prevented = Number(pierce < BigInt(totalWard) ? pierce : BigInt(totalWard))
  const cut = Math.min(90, totalWard - prevented)
  const rawR = r
  if (triggered.length) {
    const protection = 100 - cut
    r = r * BigInt(protection) / 100n
    if (includeTrace) {
      const wardLabel = triggered.map(item => item.name).join('、')
      scoreSteps.push({ field: 'r', value: formatFixed(r), label: wardLabel, cue: 'ward' })
      steps.push(wardLabel + ' · 敌方减伤 ' + totalWard + '% · 破障抵消 ' + prevented + ' 个百分点 · 伤害系数 ×' + ratio(protection))
    }
  } else if (exposed && includeTrace) {
    steps.push('敌方破绽 · 本招护体失效')
  }

  const base = p * m * r / 100000000n
  if (includeTrace) steps.push('⌊' + p + ' × ' + formatFixed(m) + ' × ' + formatFixed(r) + '⌋ = ' + base)
  let total = base
  let growth = 0n
  const insight: Record<string, string> = {}
  let drawBonus = 0

  let elementRelation: ElementRelation | undefined
  let elementQiBonus = 0
  if (enemyElement) {
    const counterEl = elementCountering(enemyElement)
    const assistEl = elementGenerating(counterEl)
    const resistedEl = elementResistedBy(enemyElement)
    const counterCopies = selected.filter(copy => catalog[copy.id].element === counterEl)
    const assistCopies = selected.filter(copy => catalog[copy.id].element === assistEl)
    const exoticAssistCopies = [...windCopies, ...xuanCopies]
    const allResisted = selected.length > 0 && xuanCopies.length === 0 && selected.every(copy => catalog[copy.id].element === resistedEl)

    if (counterCopies.length > 0 && (assistCopies.length > 0 || exoticAssistCopies.length > 0)) {
      const bonus = base * 30n / 100n
      total += bonus
      elementQiBonus = 15
      const sources = [...counterCopies, ...assistCopies, ...exoticAssistCopies].map(copy => 'a:' + copy.uid)
      const label = assistCopies.length > 0
        ? `${assistEl}生${counterEl}克${enemyElement} +30%`
        : windCopies.length > 0
          ? `乘风助${counterEl}克${enemyElement} +30%`
          : `太虚合${counterEl}克${enemyElement} +30%`
      elementRelation = { enemyElement, status: 'synergy-counter', label, sources, exoticLabels: exoticLabels.length ? exoticLabels : undefined }
      if (includeTrace) {
        scoreSteps.push({ field: 'damage', value: String(total), label: '五行相生助克 · ' + label, sources, cue: 'resonance' })
        steps.push(`五行助克（${label}）· 伤害 +${bonus}`)
      }
    } else if (counterCopies.length > 0) {
      const bonus = base * 18n / 100n
      total += bonus
      elementQiBonus = 10
      const sources = counterCopies.map(copy => 'a:' + copy.uid)
      const label = `${counterEl}克${enemyElement} +18%`
      elementRelation = { enemyElement, status: 'counter', label, sources, exoticLabels: exoticLabels.length ? exoticLabels : undefined }
      if (includeTrace) {
        scoreSteps.push({ field: 'damage', value: String(total), label: '五行相克 · ' + label, sources, cue: 'resonance' })
        steps.push(`五行相克（${counterEl}克${enemyElement}）· 伤害 +${bonus}`)
      }
    } else if (allResisted) {
      const penalty = base * 12n / 100n
      total = total > penalty ? total - penalty : 0n
      const sources = selected.map(copy => 'a:' + copy.uid)
      const label = `${enemyElement}克${resistedEl} -12%`
      elementRelation = { enemyElement, status: 'resisted', label, sources, exoticLabels: exoticLabels.length ? exoticLabels : undefined }
      if (includeTrace) {
        scoreSteps.push({ field: 'damage', value: String(total), label: '五行受克 · ' + label, sources, cue: 'ward' })
        steps.push(`五行受克（${enemyElement}克${resistedEl}）· 伤害 -${penalty}`)
      }
    } else {
      if (windCopies.length > 0) {
        elementQiBonus += 8
        exoticLabels.push('乘风聚气 +8韵')
      }
      if (xuanCopies.length > 0 && base > 0n) {
        const bonus = base * 10n / 100n
        total += bonus
        exoticLabels.push('太虚归元 +10%')
        if (includeTrace) {
          const xuanSources = xuanCopies.map(copy => 'a:' + copy.uid)
          scoreSteps.push({ field: 'damage', value: String(total), label: '异灵根 · 太虚归元 +10%', sources: xuanSources, cue: 'resonance' })
          steps.push(`异灵根 · 太虚归元 · 伤害 +${bonus}`)
        }
      } else if (xuanCopies.length > 0) {
        exoticLabels.push('太虚归元 +10%')
      }
      elementRelation = {
        enemyElement,
        status: exoticLabels.length ? 'exotic' : 'neutral',
        label: exoticLabels.length ? exoticLabels[0] : `${counterEl}克${enemyElement}`,
        sources: [...thunderCopies, ...windCopies, ...xuanCopies].map(copy => 'a:' + copy.uid),
        exoticLabels: exoticLabels.length ? exoticLabels : undefined
      }
    }
  }

  if (exposed && base > 0n) {
    const bonus = base * 25n / 100n
    total += bonus
    if (includeTrace) {
      scoreSteps.push({ field: 'damage', value: String(total), label: '破绽易伤 +25%', cue: 'expose' })
      steps.push('敌方破绽 · 易伤追加 +' + bonus)
    }
  }

  for (const effect of operations) {
    if (effect.op === 'echo') {
      const additional = base * effect.value / 100n
      total = total + additional > 0n ? total + additional : 0n
      if (includeTrace) {
        scoreSteps.push({ field: 'damage', value: String(total), label: effect.name, sources: effect.key ? [effect.key] : [], cue: effect.cue })
        steps.push(effect.name + (additional < 0n ? ' · 折损伤害 ' + additional : ' · 追加伤害 +' + additional))
      }
    } else if (effect.op === 'insight' && effect.key.startsWith('g:')) {
      const id = effect.key.slice(2)
      insight[id] = String(BigInt(insight[id] ?? 0) + effect.value)
      if (includeTrace) {
        scoreSteps.push({ field: 'grow', value: insight[id], label: effect.name + ' · 参悟', sources: [effect.key] })
        steps.push(effect.name + ' · 首通参悟 +' + effect.value)
      }
    } else if (effect.op === 'grow') {
      growth += effect.value
      if (includeTrace) {
        scoreSteps.push({ field: 'grow', value: String(growth), label: effect.name, sources: [effect.key] })
        steps.push(effect.name + ' · 本场后续出招威力 +' + effect.value)
      }
    } else if (effect.op === 'draw') {
      drawBonus = Math.min(2, drawBonus + Number(effect.value))
      if (includeTrace) {
        scoreSteps.push({ field: 'draw', value: drawBonus, label: effect.name, sources: [effect.key] })
        steps.push(effect.name + ' · 下次抽牌累计 +' + drawBonus)
      }
    }
  }

  const auxResCount = active.filter(res => res.scope === 'aux').length
  const gearResCount = active.filter(res => res.scope === 'gear').length
  const qiGain = !state.expedition || state.daoArtArmed
    ? 0
    : Math.min(
      60,
      auxResCount * 25 +
      Math.min(20, gearResCount * 10) +
      (selected.length === 1 && auxResCount === 0 ? 20 : 0) +
      (exposed || (wards.length > 0 && cut === 0) ? 20 : 0) +
      elementQiBonus
    )

  const damage = String(total)
  const counter = (wards.length || exposed) && includeTrace ? {
    text: exposed ? '敌方破绽 · 伤害 +25%' : cut ? '敌方减伤 ' + cut + '%' : '护体已化解',
    sources: [
      ...operations.filter(effect => effect.op === 'pierce' && prevented > 0 && effect.key).map(effect => effect.key),
      ...selected.filter(copy => wards.some(({ ward }) => ward.kind === 'missing' && catalog[copy.id].element === ward.value)).map(copy => 'a:' + copy.uid),
      ...active.filter(res => wards.some(({ ward }) => res.scope === 'aux' ? ward.kind === 'noResonance' : ward.kind === 'gearNoResonance')).flatMap(res => res.sources),
      ...gearCards.filter(card => wards.some(({ ward }) => ward.kind === 'noWeapon' && card.weapon === ward.value)).map(card => 'g:' + card.id)
    ]
  } : undefined

  if (includeTrace && total !== base) steps.push('含额外结算 = ' + total)
  return {
    p: String(p),
    m: formatFixed(m),
    r: formatFixed(r),
    rawR: formatFixed(rawR),
    gearR: formatFixed(gearR),
    auxiliaryR: formatFixed(auxiliaryR),
    damage,
    resonances: active.map(res => res.name),
    steps,
    scoreSteps,
    cut,
    pierce: Number(pierce),
    prevented,
    growth: String(growth),
    insight,
    drawBonus,
    matches: active,
    activeEffects,
    counter,
    enemyPhase,
    exposed,
    qiGain,
    wardBreakdown: includeTrace ? wardBreakdown : undefined,
    elementRelation
  }
}

export function attack(state: Run, includeTrace = true) {
  if (state.phase !== 'battle') return
  const spentDaoArt = Boolean(state.daoArtArmed && state.daoArt)
  state.last = calculate(state, includeTrace)
  state.redrawPending = false
  if (spentDaoArt && state.daoArt) {
    state.qi = Math.max(0, (state.qi ?? 0) - daoArtById[state.daoArt].cost)
    state.daoArtArmed = false
  } else if (state.expedition && state.qi !== undefined) {
    state.qi = Math.min(100, state.qi + (state.last.qiGain ?? 0))
  }
  if (BigInt(state.last.damage) > BigInt(state.peakDamage)) state.peakDamage = state.last.damage
  state.damage = (BigInt(state.damage) + BigInt(state.last.damage)).toString()
  state.permanentP = String(BigInt(state.permanentP) + BigInt(state.last.growth ?? 0))
  state.drawBonus = state.last.drawBonus ?? 0
  state.attacks--
  if (state.selected.length === 1) {
    const used = state.selected[0]
    state.discard.push(used)
    state.hand = state.hand.filter(uid => uid !== used)
  } else {
    state.discard.push(...state.hand)
    state.hand = []
  }
  state.selected = []
  if (BigInt(state.damage) >= BigInt(targetFor(state))) {
    state.phase = !state.expedition && state.stage === enemies.length - 1 ? 'won' : 'reward'
    if (state.phase === 'reward' && !state.expedition) {
      state.rewards = offer(state)
      if (state.stage === 2 || state.stage === 5) {
        state.breakthroughOffers = shuffle(state, breakthroughs.filter(choice => !state.cultivation.includes(choice.id)).map(choice => choice.id)).slice(0, 3)
      }
    }
  } else if (!state.attacks) state.phase = 'lost'
  else fill(state, Math.min(7, (state.expedition?.handSize ?? 5) + cultivationBonus(state, 'hand') + state.drawBonus))
}

export function resumeRun(state: Run, extraAttacks = 2, extraRedraws = 1) {
  if (state.phase !== 'lost' || state.continued) return false
  state.phase = 'battle'
  state.continued = true
  state.attacks = extraAttacks
  state.redraws += extraRedraws
  state.redrawPending = false
  state.selected = []
  state.discard.push(...state.hand)
  state.hand = []
  fill(state, Math.min(7, (state.expedition?.handSize ?? 5) + cultivationBonus(state, 'hand')))
  return true
}

export { claim, claimBreakthrough, describeBreakthrough, equip, nextStage } from './legacy/roguelike'
