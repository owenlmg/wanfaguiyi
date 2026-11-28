import test from 'node:test'
import assert from 'node:assert/strict'
import { attack, calculate, cards, catalog, claim, claimBreakthrough, newRun, nextStage, paths, redraw, toggle } from '../src/engine'

function piles(state: ReturnType<typeof newRun>) {
  assert.deepEqual([...state.hand, ...state.draw, ...state.discard].sort((a,b) => a-b), state.deck.map(copy => copy.uid).sort((a,b) => a-b))
}
test('five-card deal, selected redraw, discard recycling and deterministic replay', () => {
  function play() {
    const state = newRun('piles')
    assert.equal(state.hand.length, 5)
    const retired = state.hand[0]
    toggle(state, retired)
    redraw(state)
    assert(!state.hand.includes(retired))
    assert.equal(state.hand.length, 5)
    piles(state)
    for (let i = 0; i < 3; i++) { attack(state); piles(state) }
    assert(state.shuffles >= 1)
    return state
  }
  assert.deepEqual(play(), play())
})
test('pure preview separates gear and auxiliary resonance and reports contributors', () => {
  const state = newRun('resonance')
  state.hand = [0,1,2,3,4]
  state.selected = [0,1,2]
  const original = structuredClone(state)
  const result = calculate(state)
  assert.deepEqual(state, original)
  assert(result.matches?.some(match => match.id === 'gear-sword' && match.sources.includes('g:sword')))
  assert(result.matches?.some(match => match.id === 'aux-1' && match.sources.includes('a:0')))
  assert(result.activeEffects?.['a:2']?.length)
  state.stage = 1
  assert.equal(calculate(state).cut, 0)
  assert(calculate(state).counter?.sources.includes('a:1'))
  state.selected = [0,2]
  assert.equal(calculate(state).cut, 20)
})
test('large upgraded card and accumulated damage keep exact decimal integers', () => {
  const state = newRun('exact')
  state.hand = [0,1,2,3,4]
  state.selected = [0]
  state.deck[0].level = Number.MAX_SAFE_INTEGER
  const result = calculate(state)
  assert.equal(result.p, String(65n+12n+24n+BigInt(Number.MAX_SAFE_INTEGER)*7n))
  assert.equal(result.damage, String(BigInt(result.p) * 22500n * 11448n / 100000000n))
  assert(BigInt(result.damage) > BigInt(Number.MAX_SAFE_INTEGER))
  state.damage = '999999999999999999999'
  attack(state)
  assert.equal(state.damage, String(999999999999999999999n + BigInt(result.damage)))
})
test('each existing card reward transforms the correct physical copy', () => {
  for (const kind of ['add','upgrade','copy','remove','gear'] as const) {
    const state = newRun(kind)
    state.phase = 'reward'
    state.rewards = [{kind,id: kind === 'add' ? 'edge' : kind === 'gear' ? 'mirror' : undefined}]
    claim(state,0,0)
    assert(state.claimed)
    assert.equal(state.deck.length, 12 + (kind === 'add' || kind === 'copy' ? 1 : kind === 'remove' ? -1 : 0))
    if (kind === 'upgrade') assert.equal(state.deck[0].level,1)
    if (kind === 'gear') assert(state.owned.includes('mirror'))
    piles(state)
    nextStage(state)
    assert.equal(state.stage,1)
    assert.equal(state.hand.length,5)
  }
})

test('growth, extra settlement, retriggers and draw bonuses resolve from card data', () => {
  const state = newRun('growth')
  state.stage = 7
  state.draw = [5,6,7,8,9,10,11]
  state.gear[0] = 'ash-manual'
  state.hand = [0,1,2,3,4]
  state.usedRedraws = 1
  state.redrawPending = true
  state.deck[0].id = 'sword-step'
  state.deck[1].id = 'blade-spark'
  state.deck[2].id = 'ash-water'
  state.selected = [0,1,2]
  const preview = calculate(state)
  assert.equal(preview.growth,String(catalog['ash-manual'].effects.find(effect => effect.op === 'grow')!.value))
  assert.equal(preview.drawBonus,2)
  assert(preview.steps.some(line => line.includes('↻')))
  assert(preview.steps.some(line => line.includes('追加伤害')))
  attack(state)
  assert.equal(state.last?.damage,preview.damage)
  assert.equal(state.permanentP,preview.growth)
  assert.equal(state.redrawPending,false)
  assert.equal(state.hand.length,7)
  toggle(state,state.hand[0])
  redraw(state)
  assert.equal(state.hand.length,7)
  piles(state)
})

test('milestone offers, equipment upgrades and resonance upgrades persist and gate advancement', () => {
  const state = newRun('cultivation')
  state.stage = 2
  state.damage = '99999'
  attack(state)
  assert.equal(new Set(state.breakthroughOffers).size,3)
  state.rewards = [{kind:'gearUpgrade'}]
  claim(state,0,'sword')
  assert.equal(state.gearLevels.sword,1)
  nextStage(state)
  assert.equal(state.stage,2)
  claimBreakthrough(state,state.breakthroughOffers[0])
  nextStage(state)
  assert.equal(state.stage,3)
  assert.equal(state.cultivation.length,1)
  state.phase = 'reward'
  state.rewards = [{kind:'resUpgrade',id:'gear-sword'}]
  const before = calculate(state)
  claim(state,0)
  assert(BigInt(calculate(state).damage) > BigInt(before.damage))
})
test('116 unique cards, six archetypes and variable seeded rewards', () => {
  assert.equal(new Set(cards.map(card => card.id)).size,116)
  for (const tag of ['剑修','雷修','五行','单牌','共鸣','弃牌']) assert(cards.filter(card => card.tags.includes(tag)).length >= 6)
  const layouts = new Set<string>()
  for (let i = 0; i < 20; i++) {
    const state = newRun('offer-' + i)
    state.damage = '9999'
    attack(state)
    assert.equal(new Set(state.rewards.map(reward => reward.kind)).size,3)
    layouts.add(state.rewards.map(reward => reward.kind).join(','))
  }
  assert(layouts.size > 10)
})

test('each starter path preserves physical deck rules and the fast calculation matches full scoring', () => {
  for (const path of paths) {
    const state = newRun('variant',path.id)
    assert.equal(state.deck.length,12)
    assert.equal(state.gear.length,6)
    state.selected = state.hand.slice(0,3)
    assert.equal(calculate(state,false).damage,calculate(state).damage)
    piles(state)
  }
})
