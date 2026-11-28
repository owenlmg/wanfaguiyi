import test from 'node:test'
import assert from 'node:assert/strict'
import { attack, calculate, cards, catalog, claim, claimBreakthrough, effectiveTurnLimits, newRun, nextStage, paths, redraw, resumeRun, setStage, toggle } from '../src/engine'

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
    for (let i = 0; i < 3; i++) { state.selected = state.hand.slice(0, 2); attack(state); piles(state) }
    assert(state.shuffles >= 1)
    return state
  }
  assert.deepEqual(play(), play())
})

test('a twelve-card deck refills seven-card hands throughout a fight and after continuing', () => {
  const state = newRun('twelve-card-refill')
  state.gear[0] = 'wanfa-guizong'
  setStage(state)
  state.legacyStageTarget = 9999999
  assert.equal(state.deck.length, 12)
  assert.equal(state.hand.length, 7)

  state.selected = state.hand.slice(0, 3)
  redraw(state)
  for (let turn = 0; turn < 3; turn++) {
    state.selected = state.hand.slice(0, 2)
    attack(state)
    assert.equal(state.phase, 'battle')
    assert.equal(state.hand.length, 7)
    piles(state)
  }
  assert(state.shuffles > 1)
  state.selected = state.hand.slice(0, 2)
  attack(state)
  assert.equal(state.phase, 'lost')
  assert(resumeRun(state))
  assert.equal(state.hand.length, 7)
  piles(state)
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
  // V2.0 starter gear: breath(P34/M100) + sword(P26) + palm(M30, P+16 on 1 card) = P76, M2.30, gear-sword R=1.08; flame(P12+12 + lv*7)
  assert.equal(result.p, String(76n+12n+12n+BigInt(Number.MAX_SAFE_INTEGER)*7n))
  assert.equal(result.damage, String(BigInt(result.p) * 23000n * 10800n / 100000000n))
  assert(BigInt(result.damage) > BigInt(Number.MAX_SAFE_INTEGER))
  state.damage = '999999999999999999999'
  attack(state)
  assert.equal(state.damage, String(999999999999999999999n + BigInt(result.damage)))
})
test('each existing card reward transforms the correct physical copy', () => {
  for (const kind of ['add','upgrade','copy','remove','gear'] as const) {
    const state = newRun(kind)
    state.phase = 'reward'
    state.rewards = [{kind,id: kind === 'add' ? 'edge' : kind === 'gear' ? 'river-sword' : undefined}]
    claim(state,0,0)
    assert(state.claimed)
    assert.equal(state.deck.length, 12 + (kind === 'add' || kind === 'copy' ? 1 : kind === 'remove' ? -1 : 0))
    if (kind === 'upgrade') assert.equal(state.deck[0].level,1)
    if (kind === 'gear') assert(state.owned.includes('river-sword'))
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

test('thunder-staff with a played thunder auxiliary draws one extra card without changing play slots', () => {
  for (const hasThunder of [false, true]) {
    const state = newRun('thunder-staff-draw')
    state.stage = 7
    state.gear[1] = 'thunder-staff'
    state.hand = [0, 1, 2, 3, 4]
    state.draw = [5, 6, 7, 8, 9, 10, 11]
    state.selected = [hasThunder ? 4 : 0]

    assert.equal(calculate(state).drawBonus, hasThunder ? 1 : 0)
    attack(state)
    assert.equal(state.hand.length, hasThunder ? 6 : 5)
    assert.equal(effectiveTurnLimits(state).maxPlayCards, 3)
  }
})

test('matching elements and the five-element set increase power in preview and in combat', () => {
  const scenarios = [
    { ids: ['flame', 'ember', 'ember-heart'], name: '火系合击', percent: 50 },
    { ids: ['blade', 'wood', 'rain', 'flame', 'stone'], name: '五行齐聚', percent: 150 }
  ]
  for (const { ids, name, percent } of scenarios) {
    const state = newRun('element-power')
    state.stage = 7
    state.gear[0] = 'wanfa-guizong'
    state.rules = undefined
    state.hand = [0, 1, 2, 3, 4, 5, 6]
    state.draw = [7, 8, 9, 10, 11]
    ids.forEach((id, index) => {
      state.deck[index].id = id
      toggle(state, index)
    })
    assert.equal(state.selected.length, ids.length)
    const preview = calculate(state)
    assert.deepEqual(preview.elementPowerCombos, [{ name, percent }])
    const powerSteps = preview.scoreSteps!.filter(step => step.field === 'p')
    const comboIndex = powerSteps.findIndex(step => step.label === name)
    const basePower = BigInt(powerSteps[comboIndex - 1].value)
    assert.equal(BigInt(preview.p), basePower + basePower * BigInt(percent) / 100n)
    assert.deepEqual(powerSteps[comboIndex].sources, ids.map((_, index) => 'a:' + index))
    assert.equal(calculate(state, false).damage, preview.damage)

    const severed = structuredClone(state)
    severed.cardStatuses = { 0: { id: 'sever-vein', stacks: 1, appliedAtAttack: 0 } }
    assert.equal(calculate(severed).elementPowerCombos, undefined)
    attack(state)
    assert.equal(state.last?.damage, preview.damage)
    assert.equal(state.last?.p, preview.p)
  }
})

test('same-element power requires at least three cards and no off-element cards', () => {
  const state = newRun('pure-element-power')
  state.gear[0] = 'wanfa-guizong'
  state.rules = undefined
  state.hand = [0, 1, 2, 3]
  const ids = ['flame', 'ember', 'ember-heart', 'rain']
  ids.forEach((id, index) => { state.deck[index].id = id })

  state.selected = [0, 1]
  assert.equal(calculate(state).elementPowerCombos, undefined)
  toggle(state, 2)
  assert.deepEqual(calculate(state).elementPowerCombos, [{ name: '火系合击', percent: 50 }])
  toggle(state, 3)
  assert.equal(state.selected.length, 4)
  assert.equal(calculate(state).elementPowerCombos, undefined)
  state.cardStatuses = { 3: { id: 'sever-vein', stacks: 1, appliedAtAttack: 0 } }
  assert.equal(calculate(state).elementPowerCombos, undefined)
})

test('same-element power adds fifteen percentage points per matching fixed slot', () => {
  const state = newRun('fixed-element-power')
  state.hand = [0, 1, 2]
  state.selected = [0, 1, 2]
  const ids = ['blade', 'wandering-sheen', 'metal-branch']
  ids.forEach((id, index) => { state.deck[index].id = id })
  assert.deepEqual(calculate(state).elementPowerCombos, [{ name: '金系合击', percent: 65, fixedMatches: 1 }])

  state.gear = ['sword-manual', 'sword', 'needle-form']
  state.treasure = 'bronze-bell'
  state.rules = { ...state.rules!, treasureSlots: 1 }
  const result = calculate(state)
  assert.deepEqual(result.elementPowerCombos, [{ name: '金系合击', percent: 95, fixedMatches: 3 }])
  const powerSteps = result.scoreSteps!.filter(step => step.field === 'p')
  const index = powerSteps.findIndex(step => step.label === '金系合击')
  const base = BigInt(powerSteps[index - 1].value)
  assert.equal(BigInt(powerSteps[index].value), base + base * 95n / 100n)
  assert.deepEqual(powerSteps[index].sources, ['a:0', 'a:1', 'a:2', 'g:sword-manual', 'g:sword', 'g:needle-form'])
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
test('166 unique V2.1 cards, six archetypes and variable seeded rewards', () => {
  assert.equal(new Set(cards.map(card => card.id)).size, 166)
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
    assert.equal(state.gear.length,3)
    state.selected = state.hand.slice(0,3)
    assert.equal(calculate(state,false).damage,calculate(state).damage)
    piles(state)
  }
})
