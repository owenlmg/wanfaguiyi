import progression from './progression.json'
import type { Encounter } from './world'
import rawCards from './cards.json'
import rawEnemies from './enemies.json'
import rawResonances from './resonances.json'
import rawBreakthroughs from './breakthroughs.json'
import rawPaths from './paths.json'
export const paths: { id: string; name: string; tag: string; gear: Partial<Record<string, string>>; deck: Partial<Record<string, string>> }[] = rawPaths
const resonances: { id: string; scope: string; name: string; factor: number; upgrade: number; cards?: string[]; elements?: string[]; tags?: string[]; weapon?: string }[] = rawResonances
export const breakthroughs: { id: string; name: string; effects: Effect[] }[] = rawBreakthroughs
const cultivation = Object.fromEntries(breakthroughs.map(choice => [choice.id, choice]))
export { resonances }

type Condition = { kind: string; value: string | number | Condition[] }
type Effect = { op: string; value: number; when?: Condition; upgrade?: number }
export type Card = { id: string; name: string; slot: string; element: string; icon: string; quality?: number; minRealm?: number; tags: string[]; weapon?: string; effects: Effect[] }
export const cards: Card[] = rawCards
export const catalog = Object.fromEntries(cards.map(card => [card.id, card]))
export const enemies = rawEnemies
export const starterGear = ['breath', 'palm', 'sword', 'heart', 'seal', 'lamp']
export const gearSlots = starterGear.map(id => catalog[id].slot)
const starterDeck = cards.filter(card => card.slot === '辅助').slice(0, 12)
export type Copy = { uid: number; id: string; level: number }
export type Reward = { kind: 'add' | 'remove' | 'copy' | 'upgrade' | 'gear' | 'gearUpgrade' | 'resUpgrade'; id?: string }
export type Run = {
  expedition?: { enemy: Encounter; bonusM: string; handSize: number; redraws: number; attacks: number; campaignGrowth?: boolean }; recordId?: string; path?: string; legacyStageTarget?: number; peakDamage: string; seed: string; rng: number; phase: 'battle' | 'reward' | 'lost' | 'won'; stage: number;
  damage: string; attacks: number; redraws: number; deck: Copy[]; gear: string[]; owned: string[];
  nextUid: number; draw: number[]; discard: number[]; hand: number[]; selected: number[];
  gearLevels: Record<string, number>; resonanceLevels: Record<string, number>; permanentP: string;
  cultivation: string[]; breakthroughOffers: string[]; drawBonus: number; usedRedraws: number; redrawPending: boolean;
  rewards: Reward[]; claimed: boolean; last: Result | null; shuffles: number
}
export type ScoreStep = { field: 'p' | 'm' | 'r' | 'pierce' | 'damage' | 'grow' | 'draw'; value: number | string; label: string; sources?: string[] }
export type Result = { scoreSteps?: ScoreStep[]; p: string; m: string; r: string; damage: string; resonances: string[]; steps: string[]; cut: number; matches?: { id: string; name: string; scope: string; sources: string[] }[]; growth?: string; drawBonus?: number; activeEffects?: Record<string, number[]>; counter?: { text: string; sources: string[] } }
const ratio = (value: number | bigint) => {
  const scaled = BigInt(value)
  const fraction = String(scaled % 100n).padStart(2, '0').replace(/0+$/, '')
  return String(scaled / 100n) + (fraction ? '.' + fraction : '')
}
const opLabel = (op: string, value: number | bigint) => {
  switch (op) {
    case 'p': return '威力 +' + value
    case 'm': return '倍率 +' + ratio(value)
    case 'x': return '倍率 ×' + ratio(value)
    case 'pScale': return '威力 ×' + ratio(value)
    case 'mPerRes': return '每项已触发共鸣使倍率 +' + ratio(value)
    case 'rForce': return '共鸣倍率 ×' + ratio(value)
    case 'grow': return '本场后续出招威力 +' + value
    case 'draw': return '下次发牌 +' + value + ' 张（最多 7 张）'
    case 'echo': return '追加 ' + value + '% 基础伤害'
    case 'repeat': return '重触发其他辅助的前 ' + value + ' 项威力、加算倍率或破甲'
    case 'hand': return '每手多抽 ' + value + ' 张'
    case 'redraw': return '每关弃牌机会 +' + value
    case 'resBoost': return '已触发的每项共鸣系数 +' + value + ' 个百分点'
    case 'pierce': return '抵消减伤 ' + value + ' 个百分点'
    default: throw new Error('未知效果 ' + op)
  }
}
const conditionLabel = ({ kind, value }: Condition): string => {
  switch (kind) {
    case 'all': return (value as Condition[]).map(conditionLabel).join('且')
    case 'boss': return '对阵突破首领'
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
    default: throw new Error('未知条件 ' + kind)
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
export function describe(card: Card, level = 0, campaignGrowth = false) {
  return card.effects.map(effect => effectDescription(effect, level, campaignGrowth)).join('；')
}
export function cardFace(card: Card, level: number, campaignGrowth = false) {
  const badges = []
  const special = []
  for (const effect of card.effects) {
    const { op, when } = effect
    const description = effectDescription(effect, level, campaignGrowth)
    if (when || !['p', 'm', 'x'].includes(op)) {
      special.push({ op, description, index: card.effects.indexOf(effect) })
      continue
    }
    const value = effectValue(effect, level, campaignGrowth)
    const symbol = op === 'x' ? '×' : '+'
    badges.push({ op, text: symbol + (op === 'p' ? value : ratio(value)), description })
  }
  return { badges, special }
}

function roll(state: Run, max: number) {
  let x = state.rng
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  state.rng = x >>> 0
  return Math.floor(state.rng * max / 4294967296)
}
function shuffle<T>(state: Run, source: T[]) {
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
function cultivationBonus(state: Run, op: string) {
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
function setStage(state: Run) {
  delete state.legacyStageTarget
  Object.assign(state, { phase: 'battle', damage: '0', attacks: 4, redraws: 2 + cultivationBonus(state, 'redraw'), usedRedraws: 0, redrawPending: false, drawBonus: 0, breakthroughOffers: [], shuffles: 0, discard: [], hand: [], selected: [], rewards: [], claimed: false, last: null })
  state.draw = shuffle(state, state.deck.map(copy => copy.uid))
  fill(state, Math.min(7, 5 + cultivationBonus(state, 'hand')))
}
export function newRun(seed: string, pathId?: string): Run {
  const path = paths.find(item => item.id === pathId)
  const gear = starterGear.map(id => path?.gear[id] ?? id)
  let hash = 2166136261
  for (const char of seed) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619)
  const state: Run = {
    peakDamage: '0', path: path?.id, seed, rng: (hash >>> 0) || 1, phase: 'battle', stage: 0, damage: '0', attacks: 4, redraws: 2,
    deck: starterDeck.map((card, uid) => ({ uid, id: path?.deck[card.id] ?? card.id, level: 0 })), gear,
    owned: [...gear], nextUid: starterDeck.length, draw: [], discard: [], hand: [], selected: [],
    gearLevels: {}, resonanceLevels: {}, permanentP: '0', cultivation: [], breakthroughOffers: [], drawBonus: 0, usedRedraws: 0, redrawPending: false,
    rewards: [], claimed: false, last: null, shuffles: 0
  }
  setStage(state)
  return state
}
export function newEncounter(seed: string, expedition: NonNullable<Run['expedition']>, loadout: Pick<Run, 'gear' | 'gearLevels' | 'resonanceLevels' | 'deck' | 'permanentP' | 'cultivation'>): Run {
  const state = newRun(seed)
  Object.assign(state, loadout, { expedition, stage: expedition.enemy.stage, attacks: expedition.attacks, redraws: expedition.redraws, hand: [], discard: [], nextUid: 0 })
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
  state.hand = state.hand.filter(uid => !state.selected.includes(uid))
  state.redraws--
  state.usedRedraws++
  state.redrawPending = true
  state.selected = []
  fill(state, size)
  state.discard.push(...retired)
  fill(state, size)
}
function formatFixed(value: bigint) {
  return (value / 10000n).toString() + '.' + (value % 10000n).toString().padStart(4, '0').replace(/0{1,2}$/, '')
}
export function calculate(state: Run, includeTrace = true): Result {
  const selected = state.hand.filter(id => state.selected.includes(id)).map(uid => state.deck.find(copy => copy.uid === uid)!)
  const elements = new Set(selected.map(copy => catalog[copy.id].element))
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
      : selected.filter(copy => res.elements!.includes(catalog[copy.id].element)).map(copy => 'a:' + copy.uid)
  }))
  const baseWard = state.expedition?.enemy.ward ?? (state.expedition ? null : enemies[state.stage].ward)
  const wards = [
    ...(baseWard ? [{ name: '护体', ward: baseWard }] : []),
    ...(state.expedition?.enemy.affixes ?? []).flatMap(affix => affix.ward ? [{ name: affix.name, ward: affix.ward }] : [])
  ]
  const activeEffects: Record<string, number[]> = {}
  function matches(condition?: Condition) {
    if (!condition) return true
    const { kind, value } = condition
    switch (kind) {
      case 'all': return (value as Condition[]).every(matches)
      case 'boss': return Boolean(state.expedition?.enemy.boss)
      case 'enemyWard': return wards.length > 0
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
      default: return false
    }
  }
  const sources = [...state.gear.map(id => ({ id, level: state.gearLevels[id] ?? 0, key: 'g:' + id })), ...selected.map(copy => ({ ...copy, key: 'a:' + copy.uid }))]
  const operations: { op: string; value: bigint; name: string; key: string; trigger?: string }[] = sources.flatMap(({ id, level, key }) => catalog[id].effects.flatMap((effect, index) => {
    if (!matches(effect.when)) return []
    if (includeTrace && effect.when) (activeEffects[key] ??= []).push(index)
    return [{ op: effect.op, value: effectValue(effect, level, state.expedition?.campaignGrowth), name: catalog[id].name, key }]
  }))
  for (const { effect, name } of cultivationEffects(state)) {
    if (matches(effect.when) && ['p', 'm', 'x', 'pierce', 'echo', 'repeat', 'draw'].includes(effect.op)) {
      operations.push({ op: effect.op, value: effectValue(effect, 0), name, key: '' })
    }
  }
  const repeatable = operations.filter(effect => effect.key.startsWith('a:') && ['p', 'm', 'pierce'].includes(effect.op))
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
  for (const op of ['p', 'pScale', 'm', 'mPerRes', 'x', 'pierce', 'rForce']) {
    for (const effect of operations.filter(effect => effect.op === op)) {
      const value = effect.value
      if (op === 'p') p += value
      if (op === 'pScale') p = p * value / 100n
      if (op === 'm') m += value * 100n
      if (op === 'mPerRes') m += value * 100n * BigInt(active.length)
      if (op === 'rForce') r = r * value / 100n
      if (op === 'x') m = m * value / 100n
      if (op === 'pierce') pierce += value
      if (!includeTrace) continue
      const field = op === 'p' || op === 'pScale' ? 'p' : op === 'rForce' ? 'r' : op === 'pierce' ? 'pierce' : 'm'
      const scoreValue = field === 'p' ? String(p) : field === 'pierce' ? String(pierce) : formatFixed(field === 'r' ? r : m)
      scoreSteps.push({ field, value: scoreValue, label: effect.name, sources: [effect.key, ...(effect.trigger ? [effect.trigger] : [])] })
      const subtotal = field === 'pierce' ? '破甲 ' + pierce + '%' : field.toUpperCase() + ' ' + scoreValue
      if (includeTrace) steps.push(effect.name + ' · ' + opLabel(op, value) + ' → ' + subtotal)
    }
  }
  for (const resonance of active) {
    const factor = BigInt(resonance.factor) + BigInt(state.resonanceLevels[resonance.id] ?? 0) * BigInt(resonance.upgrade) + BigInt(cultivationBonus(state, 'resBoost'))
    r = r * factor / 100n
    if (!includeTrace) continue
    scoreSteps.push({ field: 'r', value: formatFixed(r), label: resonance.name, sources: resonance.sources })
    steps.push(resonance.name + ' · 共鸣 ×' + ratio(factor) + ' → R ' + formatFixed(r))
  }
  const triggered = wards.filter(({ ward }) => {
    switch (ward.kind) {
      case 'always': return true
      case 'missing': return !elements.has(ward.value!)
      case 'noResonance': return !active.some(res => res.scope === 'aux')
      case 'gearNoResonance': return !active.some(res => res.scope === 'gear')
      case 'full': return selected.length === 3
      case 'solo': return selected.length === 1
      case 'noWeapon': return !gearCards.some(card => card.weapon === ward.value)
      default: return false
    }
  })
  const totalWard = triggered.reduce((sum, {ward}) => sum + ward.cut, 0)
  const prevented = Number(pierce < BigInt(totalWard) ? pierce : BigInt(totalWard))
  const cut = Math.min(90, totalWard - prevented)
  if (triggered.length) {
    const protection = 100 - cut
    r = r * BigInt(protection) / 100n
    if (includeTrace) {
      const wardLabel = triggered.map(item => item.name).join('、')
      scoreSteps.push({ field: 'r', value: formatFixed(r), label: wardLabel })
      steps.push(wardLabel + ' · 敌方减伤 ' + totalWard + '% · 破甲抵消 ' + prevented + ' 个百分点 · 共鸣 ×' + ratio(protection))
    }
  }
  const base = p * m * r / 100000000n
  if (includeTrace) steps.push('⌊' + p + ' × ' + formatFixed(m) + ' × ' + formatFixed(r) + '⌋ = ' + base)
  let total = base
  let growth = 0n
  let drawBonus = 0
  for (const effect of operations) {
    if (effect.op === 'echo') {
      const additional = base * effect.value / 100n
      total += additional
      if (includeTrace) scoreSteps.push({ field: 'damage', value: String(total), label: effect.name, sources: [effect.key] })
      if (includeTrace) steps.push(effect.name + ' · 追加伤害 +' + additional)
    } else if (effect.op === 'grow') {
      growth += effect.value
      if (includeTrace) scoreSteps.push({ field: 'grow', value: String(growth), label: effect.name, sources: [effect.key] })
      if (includeTrace) steps.push(effect.name + ' · 本场后续出招威力 +' + effect.value)
    } else if (effect.op === 'draw') {
      drawBonus = Math.min(2, drawBonus + Number(effect.value))
      if (includeTrace) scoreSteps.push({ field: 'draw', value: drawBonus, label: effect.name, sources: [effect.key] })
      if (includeTrace) steps.push(effect.name + ' · 下次抽牌累计 +' + drawBonus)
    }
  }
  const damage = String(total)
  const counter = wards.length && includeTrace ? {
    text: cut ? '敌方减伤 ' + cut + '%' : '护体已化解',
    sources: [
      ...operations.filter(effect => effect.op === 'pierce' && prevented > 0).map(effect => effect.key),
      ...selected.filter(copy => wards.some(({ward}) => ward.kind === 'missing' && catalog[copy.id].element === ward.value)).map(copy => 'a:' + copy.uid),
      ...active.filter(res => wards.some(({ward}) => res.scope === 'aux' ? ward.kind === 'noResonance' : ward.kind === 'gearNoResonance')).flatMap(res => res.sources),
      ...gearCards.filter(card => wards.some(({ward}) => ward.kind === 'noWeapon' && card.weapon === ward.value)).map(card => 'g:' + card.id)
    ]
  } : undefined
  if (includeTrace && total !== base) steps.push('含额外结算 = ' + total)
  return { p: String(p), m: formatFixed(m), r: formatFixed(r), damage, resonances: active.map(res => res.name), steps, scoreSteps, cut, growth: String(growth), drawBonus, matches: active, activeEffects, counter }
}
function offer(state: Run): Reward[] {
  const available = cards.filter(card => card.slot !== '辅助' && !state.owned.includes(card.id))
  const auxiliary = cards.filter(card => card.slot === '辅助')
  const pool: Reward[] = [
    { kind: 'add', id: auxiliary[roll(state, auxiliary.length)].id },
    { kind: 'upgrade' }, { kind: 'copy' }, { kind: 'gearUpgrade' },
    { kind: 'resUpgrade', id: resonances[roll(state, resonances.length)].id }
  ]
  if (state.deck.length > 8) pool.push({ kind: 'remove' })
  if (available.length) pool.push({ kind: 'gear', id: available[roll(state, available.length)].id })
  return shuffle(state, pool).slice(0, 3)
}
export function attack(state: Run, includeTrace = true) {
  if (state.phase !== 'battle') return
  state.last = calculate(state, includeTrace)
  state.redrawPending = false
  if (BigInt(state.last.damage) > BigInt(state.peakDamage)) state.peakDamage = state.last.damage
  state.damage = (BigInt(state.damage) + BigInt(state.last.damage)).toString()
  state.permanentP = String(BigInt(state.permanentP) + BigInt(state.last.growth ?? 0))
  state.drawBonus = state.last.drawBonus ?? 0
  state.attacks--
  state.discard.push(...state.hand)
  state.hand = []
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
function addCopy(state: Run, id: string, level: number) {
  const uid = state.nextUid++
  state.deck.push({ uid, id, level })
  state.discard.push(uid)
}
export function claim(state: Run, index: number, uid?: number | string) {
  const reward = state.rewards[index]
  if (state.phase !== 'reward' || state.claimed || !reward) return
  const copy = state.deck.find(item => item.uid === uid)
  if (reward.kind === 'gearUpgrade') {
    if (typeof uid !== 'string' || !state.owned.includes(uid)) return
    state.gearLevels[uid] = (state.gearLevels[uid] ?? 0) + 1
  } else if (reward.kind === 'resUpgrade') {
    const id = reward.id!
    state.resonanceLevels[id] = (state.resonanceLevels[id] ?? 0) + 1
  } else if (reward.kind === 'gear') state.owned.push(reward.id!)
  else if (reward.kind === 'add') addCopy(state, reward.id!, 0)
  else if (!copy) return
  else if (reward.kind === 'upgrade') copy.level++
  else if (reward.kind === 'copy') addCopy(state, copy.id, copy.level)
  else if (state.deck.length > 8) {
    state.deck = state.deck.filter(card => card.uid !== uid)
    state.draw = state.draw.filter(id => id !== uid)
    state.discard = state.discard.filter(id => id !== uid)
  }
  else return
  state.claimed = true
}
export function equip(state: Run, slot: number, id: string) {
  if (state.phase !== 'reward' || !state.owned.includes(id) || gearSlots[slot] !== catalog[id]?.slot || state.gear.includes(id)) return
  state.gear[slot] = id
}
export function describeBreakthrough(id: string) {
  return cultivation[id].effects.map(effect => effectDescription(effect, 0)).join('；')
}
export function claimBreakthrough(state: Run, id: string) {
  if (state.phase !== 'reward' || !state.breakthroughOffers.includes(id)) return
  state.cultivation.push(id)
  for (const effect of cultivation[id].effects) {
    if (effect.op === 'grow' && !effect.when) state.permanentP = String(BigInt(state.permanentP) + BigInt(effect.value))
  }
  state.breakthroughOffers = []
}
export function nextStage(state: Run) {
  if (state.phase !== 'reward' || !state.claimed || state.breakthroughOffers.length) return
  state.stage++
  setStage(state)
}
