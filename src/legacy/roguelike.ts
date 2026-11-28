import { breakthroughs, cards, catalog, describeEffects, gearSlots, resonances, roll, setStage, shuffle } from '../engine'
import type { Reward, Run } from '../engine'

function breakthroughFor(id: string) {
  return breakthroughs.find(choice => choice.id === id)!
}

export function offer(state: Run): Reward[] {
  const available = cards.filter(card => card.slot !== '辅助' && !state.owned.includes(card.id))
  const auxiliary = cards.filter(card => card.slot === '辅助')
  const pool: Reward[] = [
    { kind: 'add', id: auxiliary[roll(state, auxiliary.length)].id },
    { kind: 'upgrade' },
    { kind: 'copy' },
    { kind: 'gearUpgrade' },
    { kind: 'resUpgrade', id: resonances[roll(state, resonances.length)].id }
  ]
  if (state.deck.length > 8) pool.push({ kind: 'remove' })
  if (available.length) pool.push({ kind: 'gear', id: available[roll(state, available.length)].id })
  return shuffle(state, pool).slice(0, 3)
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
  } else return
  state.claimed = true
}

export function equip(state: Run, slot: number, id: string) {
  if (state.phase !== 'reward' || !state.owned.includes(id) || gearSlots[slot] !== catalog[id]?.slot || state.gear.includes(id)) return
  state.gear[slot] = id
}

export function describeBreakthrough(id: string) {
  return describeEffects(breakthroughFor(id).effects)
}

export function claimBreakthrough(state: Run, id: string) {
  if (state.phase !== 'reward' || !state.breakthroughOffers.includes(id)) return
  state.cultivation.push(id)
  for (const effect of breakthroughFor(id).effects) {
    if (effect.op === 'grow' && !effect.when) state.permanentP = String(BigInt(state.permanentP) + BigInt(effect.value))
  }
  state.breakthroughOffers = []
}

export function nextStage(state: Run) {
  if (state.phase !== 'reward' || !state.claimed || state.breakthroughOffers.length) return
  state.stage++
  setStage(state)
}
