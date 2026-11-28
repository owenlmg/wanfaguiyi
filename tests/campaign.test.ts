import test from 'node:test'
import assert from 'node:assert/strict'
import {
  awardCard, beginBattle, beginTrial, breakRealm, canConfigure,
  cardByUid, cardPity, chooseBranch, compareEquipment, compareOwnedEquipment,
  continueBattle, continueCost, createPlayer, cultivateCard, dustForNextLevel, editDeck, equipCard, migratePlayer,
  pendingBranches, previewPlayer, raiseStar,
  setDaoArt, skipOpportunity, strikePlayer, takeOpportunity
} from '../src/campaign'
import { calculate, cards, catalog, redraw, toggleDaoArt } from '../src/engine'
import { encounterFor, realmPower } from '../src/world'

test('world is seed-stable, has a boss every five stages, dynamic rhythm for bosses/variants, and extends beyond ascension', () => {
  for (const stage of [0, 4, 9, 14, 19, 179, 180, 199, 200, 20000, 1000000000000]) {
    const enemy = encounterFor('world', stage)
    assert.deepEqual(enemy, encounterFor('world', stage))
    assert.equal(enemy.boss, (stage + 1) % 5 === 0)
    assert(BigInt(enemy.target) > 0n)
    if (enemy.boss) assert.equal(enemy.rhythm?.length, 4)
  }
  assert.match(encounterFor('world', 180).realm, /仙界/)
  for (let realm = 0; realm < 10; realm++) {
    const names = Array.from({ length: 20 }, (_, i) => encounterFor('world', realm * 20 + i).name)
    assert.equal(new Set(names).size, 20, `duplicate enemy name in realm ${realm}: ${names.join(', ')}`)
  }
})

test('frontier health rises across templates, affixes, bosses and immortal realm boundaries', () => {
  for (let seed = 0; seed < 24; seed++) {
    const key = 'health-curve-' + seed
    let previous = 0n
    for (let stage = 0; stage < 260; stage++) {
      const health = BigInt(encounterFor(key, stage).target)
      assert(health > previous, key + ' stage ' + stage)
      previous = health
    }
  }
})

test('rank bosses are stronger but only the realm boss opens the breakthrough', () => {
  const player = createPlayer('rank-boss')
  for (const stage of [4, 9, 14]) {
    player.frontier = stage
    const coreBefore = player.items.core
    const previous = encounterFor(player.seed, stage - 1)
    const boss = encounterFor(player.seed, stage)
    assert(boss.boss)
    assert(BigInt(boss.target) > BigInt(previous.target))
    assert(beginBattle(player))
    const run = player.battle!.run
    run.damage = run.expedition!.enemy.target
    assert(strikePlayer(player))
    assert.equal(player.frontier, stage + 1)
    assert.equal(player.breakthrough, null)
    assert.equal(player.items.core, coreBefore)
    assert(player.pending!.choices.some(choice => choice.quality >= 1))
    assert(takeOpportunity(player, 0, player.pending!.choices[0].kind === 'purge' ? player.deck[0] : undefined))
    assert(beginBattle(player))
    assert.equal(player.battle!.run.expedition!.enemy.boss, false)
    player.battle = null
  }
})

test('first clear generates one persistent weighted set of three, with guaranteed boss quality', () => {
  const player = createPlayer('loot')
  player.frontier = 19
  assert(beginBattle(player))
  const run = player.battle!.run
  run.damage = run.expedition!.enemy.target
  run.selected = [run.hand[0]]
  strikePlayer(player)
  assert.equal(player.frontier, 20)
  assert.equal(player.pending!.choices.length, 3)
  assert(player.pending!.choices.some(reward => reward.quality >= 2))
  const same = migratePlayer(JSON.parse(JSON.stringify(player)))!
  assert.deepEqual(same.pending, player.pending)
  assert(!beginBattle(same))
  assert(takeOpportunity(same, 0))
  assert(!takeOpportunity(same, 0))
})

test('failure preserves collection and retries; loadout changes require peace and legal cards', () => {
  const player = createPlayer('retry')
  assert.equal(player.deck.length, 12)
  const newSword = awardCard(player, 'river-sword')
  const newAux = awardCard(player, 'edge')
  // Unified 牌库: newly acquired auxiliary cards automatically enter player.deck!
  assert.equal(player.deck.includes(newAux.uid), true)
  assert.equal(player.deck.length, 13)
  assert(equipCard(player, 1, newSword.uid))
  const cardsSnapshot = structuredClone(player.collection)
  beginBattle(player)
  assert(!canConfigure(player))
  assert(!editDeck(player, newAux.uid))
  const run = player.battle!.run
  run.expedition!.enemy.target = '1000000000'
  for (let i = 0; i < 4; i++) {
    run.selected = [run.hand[0]]
    strikePlayer(player)
  }
  assert.equal(run.phase, 'lost')
  assert.deepEqual(player.collection.map(c => c.uid), cardsSnapshot.map(c => c.uid))
  assert(player.battle!.defeatReward!.cardXp > 0)
  assert(beginBattle(player))
  assert.equal(player.battle!.run.stage, 0)
})

test('progression preserves experience, limits training yield and allows four-star growth from unused copies', () => {
  const player = createPlayer('growth-v8')
  const weapon = player.gear[1]
  const card = cardByUid(player, weapon)!
  player.items.dust = 2
  assert.equal(dustForNextLevel(card), 2)
  assert(cultivateCard(player, weapon, 2))
  assert(card.level > 0)
  const old = card.level
  player.realm = 1
  player.items.essence = 1
  awardCard(player, card.id)
  assert(raiseStar(player, weapon))
  assert.equal(card.stars, 1)
  assert.equal(card.level, old)
  player.frontier = 1
  for (let i = 0; i < 4; i++) {
    assert(beginBattle(player, 0))
    const run = player.battle!.run
    run.damage = run.expedition!.enemy.target
    strikePlayer(player)
    assert.equal(player.pending, null)
  }
  assert.equal(player.training[0], 3)
  assert.equal(player.items.dust, 3)
})

test('boss unlocks explicit breakthroughs and crossing into the immortal realm preserves assets', () => {
  const player = createPlayer('ascend')
  player.frontier = 179
  player.realm = 8
  beginBattle(player)
  const run = player.battle!.run
  run.damage = run.expedition!.enemy.target
  strikePlayer(player)
  assert.equal(player.realm, 8)
  assert.equal(player.breakthrough, 9)
  assert(!breakRealm(player))
  takeOpportunity(player, 0)
  const previouslyOwned = player.collection.map(card => card.uid)
  assert(!breakRealm(player))
  assert(!beginTrial(player))
  player.cultivation = '110'
  assert(beginTrial(player))
  const trial = player.battle!.run
  trial.damage = trial.expedition!.enemy.target
  strikePlayer(player)
  assert.equal(player.frontier, 180)
  assert.equal(player.pending, null)
  assert(breakRealm(player))
  assert.equal(player.realm, 9)
  assert.deepEqual(player.collection.slice(0, previouslyOwned.length).map(card => card.uid), previouslyOwned)
  const obtained = player.collection.slice(previouslyOwned.length)
  assert.equal(obtained.length, 2)
  assert.deepEqual(obtained.map(card => catalog[card.id].slot), ['装备', '辅助'])
  assert(obtained.every(card => (catalog[card.id].minRealm ?? 0) <= player.realm && card.quality === 3))
  assert(!breakRealm(player))
  assert(beginBattle(player))
  assert.equal(player.battle!.run.hand.length, 7)
  assert.equal(BigInt(player.battle!.run.permanentP), BigInt(player.power) + BigInt(realmPower(9)))
})

test('enemy affixes and special equipment rules affect scoring without consuming RNG', () => {
  const player = createPlayer('affix')
  player.frontier = 119
  player.realm = 5
  const manual = awardCard(player, 'cloud-script')
  const axe = awardCard(player, 'star-axe')
  assert(equipCard(player, 0, manual.uid))
  assert(equipCard(player, 1, axe.uid))
  beginBattle(player)
  const run = player.battle!.run
  assert(run.expedition!.enemy.affixes.length)
  assert.deepEqual(run.expedition!.enemy, encounterFor(player.seed, 119))
  const rng = run.rng
  const result = previewPlayer(player)!
  assert(result.matches!.some(match => match.id === 'gear-sky-cloud'))
  assert(result.steps.some(step => step.includes('巡星钺') && step.includes('追加伤害')))
  assert.equal(run.rng, rng)
})

test('equipment comparison (reward & owned) is read-only and direct equip grants once', () => {
  const player = createPlayer('comparison')
  player.pending = { stage: 0, choices: [{ kind: 'gear', id: 'river-sword', quality: 2, amount: 3 }] }
  const previous = structuredClone(player)
  const comparison = compareEquipment(player, player.pending.choices[0], 1)!
  assert(comparison.lost.includes('铁剑破云'))
  assert.deepEqual(player, previous)
  assert(takeOpportunity(player, 0, 1))
  assert.equal(cardByUid(player, player.gear[1])!.id, 'river-sword')
  assert.equal(player.collection.length, previous.collection.length + 1)
  assert(!takeOpportunity(player, 0, 1))

  const oldSwordUid = previous.gear[1]
  const ownedComparison = compareOwnedEquipment(player, 1, oldSwordUid)!
  assert(ownedComparison.gained.includes('铁剑破云'))
  assert.equal(BigInt(ownedComparison.delta), BigInt(ownedComparison.after.damage) - BigInt(ownedComparison.before.damage))
})

test('level branches choose once at each milestone and flow into exact combat', () => {
  const player = createPlayer('branches')
  const card = cardByUid(player, player.gear[1])!
  card.level = 24
  assert.deepEqual(pendingBranches(card), [10, 25])
  assert(!chooseBranch(player, card.uid, 25, 'spark'))
  assert(chooseBranch(player, card.uid, 10, 'iron'))
  assert(!chooseBranch(player, card.uid, 10, 'harmony'))
  assert(chooseBranch(player, card.uid, 25, 'harmony'))
  beginBattle(player)
  const run = player.battle!.run
  const augmented = calculate(run)
  const baseline = calculate({ ...run, branchEffects: {} })
  assert(BigInt(augmented.damage) > BigInt(baseline.damage))
  assert(augmented.scoreSteps?.some(step => step.label.includes('凝锋') && step.sources?.includes('g:sword')))
})

test('rare encounter drops are dedicated and pity is retained until a high-grade card is claimed', () => {
  let stage = 5
  while (stage < 200 && encounterFor('variant', stage).template !== 'snow-beast') stage++
  assert(stage < 200)
  const player = createPlayer('variant')
  player.frontier = stage
  beginBattle(player)
  const run = player.battle!.run
  run.damage = run.expedition!.enemy.target
  strikePlayer(player)
  assert(['snow-marten', 'path-of-stone'].includes(player.pending!.choices[0].id))
  takeOpportunity(player, 0)
  assert.equal(player.pity, 0)
  player.pity = cardPity.after - 1
  player.frontier = 0
  beginBattle(player)
  player.battle!.run.damage = player.battle!.run.expedition!.enemy.target
  strikePlayer(player)
  assert(player.pending!.choices[0].quality >= cardPity.quality)
  assert(['gear', 'aux', 'relic'].includes(player.pending!.choices[0].kind))
  takeOpportunity(player, 0)
  assert.equal(player.pity, 0)
})

test('gear insight is capped and repeat visits do not grant it', () => {
  const player = createPlayer('training-insight')
  const owned = awardCard(player, 'path-of-stone')
  assert(equipCard(player, 0, owned.uid))
  assert(beginBattle(player))
  const run = player.battle!.run
  run.redrawPending = true
  run.damage = run.expedition!.enemy.target
  player.insights[owned.id] = 23
  strikePlayer(player)
  assert.equal(player.insights[owned.id], 24)
  assert.equal(player.power, '1')
  takeOpportunity(player, 0)
  assert(beginBattle(player, 0))
  const training = player.battle!.run
  const xp = owned.xp
  const dust = player.items.dust
  training.redrawPending = true
  training.damage = training.expedition!.enemy.target
  strikePlayer(player)
  assert.equal(player.frontier, 1)
  assert.equal(player.pending, null)
  assert.equal(player.items.dust, dust + 1)
  assert(owned.xp > xp)
  assert.equal(player.power, '1')
})

test('dao arts charge deterministically, arm/disarm cleanly, and apply exact combat bonuses', () => {
  const player = createPlayer('dao-art', 'sword')
  assert.equal(player.daoArt, 'blade-surge')
  assert(beginBattle(player))
  const run = player.battle!.run
  assert.equal(run.qi, 0)
  assert(!toggleDaoArt(run))
  run.selected = [run.hand[0]]
  redraw(run)
  assert.equal(run.qi, 20)
  run.qi = 100
  const baseDamage = BigInt(calculate(run).damage)
  assert(toggleDaoArt(run))
  assert.equal(run.daoArtArmed, true)
  const boosted = calculate(run)
  assert(BigInt(boosted.damage) > baseDamage)
  assert.equal(boosted.qiGain, 0)
  assert(toggleDaoArt(run))
  assert.equal(run.daoArtArmed, false)

  // Instant cycle-shift dao art
  player.battle = null
  assert(setDaoArt(player, 'cycle-shift'))
  assert(beginBattle(player))
  const cycleRun = player.battle!.run
  cycleRun.qi = 100
  const beforeRedraws = cycleRun.redraws
  assert(toggleDaoArt(cycleRun))
  assert.equal(cycleRun.qi, 0)
  assert.equal(cycleRun.redraws, beforeRedraws + 1)
  assert.equal(cycleRun.redrawPending, true)
  assert.equal(cycleRun.hand.length, 7)
  assert.equal(cycleRun.permanentP, '20')
})

test('boss dynamic rhythm exposes enemy wards and adds +25% bonus damage on expose turns', () => {
  const player = createPlayer('rhythm-test')
  player.frontier = 4
  assert(beginBattle(player))
  const run = player.battle!.run
  const exposeTurn = run.expedition!.enemy.rhythm!.findIndex(p => p.kind === 'expose')
  assert(exposeTurn >= 0)
  run.attacks = run.expedition!.attacks - exposeTurn
  const res = calculate(run)
  assert.equal(res.exposed, true)
  assert.equal(res.cut, 0)
  assert(res.steps.some(step => step.includes('破绽')))
})

test('every card in the catalog scales with upgrades and new archetype gear resonances activate', () => {
  for (const card of cards) {
    assert(card.effects.some(effect => (effect.upgrade ?? 0) > 0), `zero-growth card: ${card.id}`)
  }
  const player = createPlayer('archetype-res', 'elements')
  const fiveForm = awardCard(player, 'five-form')
  assert(equipCard(player, 2, fiveForm.uid))
  assert(beginBattle(player))
  const result = previewPlayer(player)!
  assert(result.matches!.some(match => match.id === 'gear-five-elements'))
})

test('single-card attack retains unselected cards in hand while multi-card attack discards the full hand', () => {
  const player = createPlayer('solo-retain')
  assert(beginBattle(player))
  const run = player.battle!.run
  run.expedition!.enemy.target = '999999999'
  const initialHand = [...run.hand]
  const played = initialHand[0]
  const kept = initialHand.slice(1)
  run.selected = [played]
  strikePlayer(player)
  assert(!run.hand.includes(played))
  assert(run.discard.includes(played))
  for (const uid of kept) assert(run.hand.includes(uid))
  assert.equal(run.hand.length, Math.min(7, initialHand.length + run.drawBonus))

  // Multi-card attack still discards the whole hand (unless reshuffled back when draw pile empties)
  const secondHand = [...run.hand]
  const shufflesBefore = run.shuffles
  run.selected = secondHand.slice(0, 2)
  strikePlayer(player)
  if (run.shuffles === shufflesBefore) {
    for (const uid of secondHand) assert(run.discard.includes(uid))
  } else {
    assert(run.shuffles > shufflesBefore)
  }
})

test('opportunities can be skipped without resetting pity, and purge opportunities remove a chosen weak deck card', () => {
  const player = createPlayer('purge-and-skip')
  player.pity = 4
  player.pending = { stage: 0, choices: [{ kind: 'material', id: 'dust', quality: 0, amount: 1 }] }
  assert(skipOpportunity(player))
  assert.equal(player.pending, null)
  assert.equal(player.pity, 4)
  assert(!skipOpportunity(player))

  const weakUid = player.deck[0]
  const dustBefore = player.items.dust
  const powerBefore = player.power
  player.pending = { stage: 1, choices: [{ kind: 'purge', id: 'purge-deck', quality: 2, amount: 1 }] }
  assert(!takeOpportunity(player, 0))
  assert(!takeOpportunity(player, 0, weakUid))
  const extra = cards.find(card => card.slot === '辅助' && !player.collection.some(owned => owned.id === card.id))!
  awardCard(player, extra.id)
  const deckBefore = player.deck.length
  cardByUid(player, weakUid)!.investedXp = 16
  assert(takeOpportunity(player, 0, weakUid))
  assert.equal(player.deck.length, deckBefore - 1)
  assert(!player.deck.includes(weakUid))
  assert.equal(cardByUid(player, weakUid), undefined)
  assert.equal(player.power, powerBefore)
  assert.equal(player.items.dust, dustBefore + 2)
  assert.equal(player.pending, null)
})

test('defeat awards consolation XP and cultivation, preserves progress, and allows one-time continue keeping remaining HP', () => {
  const player = createPlayer('continue-fight')
  player.frontier = 3
  player.items.dust = 1
  assert(beginBattle(player))
  const run = player.battle!.run
  run.expedition!.enemy.target = '1000000'
  for (let i = 0; i < 4; i++) {
    run.selected = [run.hand[0]]
    strikePlayer(player)
  }
  assert.equal(run.phase, 'lost')
  assert.equal(player.frontier, 3)
  assert(player.battle!.defeatReward!.cardXp > 0)
  assert(BigInt(player.cultivation) > 0n)
  const damageSoFar = run.damage
  assert.deepEqual(continueCost(player), { kind: 'dust', amount: 1 })
  assert(continueBattle(player))
  assert.equal(player.items.dust, 0)
  assert.equal(run.phase, 'battle')
  assert.equal(run.continued, true)
  assert.equal(run.attacks, 2)
  assert.equal(run.damage, damageSoFar)
  // Cannot continue twice in the same battle
  for (let i = 0; i < 2; i++) strikePlayer(player)
  assert.equal(run.phase, 'lost')
  assert.equal(continueCost(player), null)
  assert(!continueBattle(player))
})

test('enemies carry five-element affinities with counter (+18%), synergy-counter (+30%), and resisted (-12%) interactions', () => {
  const player = createPlayer('five-elements')
  assert(beginBattle(player))
  const run = player.battle!.run
  // Set enemy to 火 (水 counters 火, 金 generates 水, 金 is resisted by 火)
  run.expedition!.enemy.element = '火'
  run.expedition!.enemy.ward = null
  run.expedition!.enemy.affixes = []
  run.expedition!.enemy.rhythm = undefined
  run.deck = [
    { uid: 1, id: 'rain', level: 0 },   // 水
    { uid: 2, id: 'blade', level: 0 },  // 金
    { uid: 3, id: 'stone', level: 0 },  // 土
    { uid: 4, id: 'flame', level: 0 },  // 火
    { uid: 5, id: 'wood', level: 0 }    // 木
  ]
  run.hand = [1, 2, 3, 4, 5]

  // Neutral: 土 alone against 火
  run.selected = [3]
  assert.equal(calculate(run).elementRelation?.status, 'neutral')

  // Counter: 水 against 火 (+18%)
  run.selected = [1]
  const counterRes = calculate(run)
  assert.equal(counterRes.elementRelation?.status, 'counter')
  assert(counterRes.steps.some(s => s.includes('五行相克')))

  // Synergy-counter: 金 + 水 against 火 (+30% + 金水相生 resonance aux-10)
  run.selected = [1, 2]
  const synergyRes = calculate(run)
  assert.equal(synergyRes.elementRelation?.status, 'synergy-counter')
  assert(synergyRes.matches?.some(m => m.id === 'aux-10'))
  assert(synergyRes.steps.some(s => s.includes('五行助克')))

  // Resisted: 金 alone against 火 (-12%)
  run.selected = [2]
  const resistedRes = calculate(run)
  assert.equal(resistedRes.elementRelation?.status, 'resisted')
  assert(resistedRes.steps.some(s => s.includes('五行受克')))

  // Exotic affinities: 雷 (+8% pierce), 风 (synergy-counter / +8 qi), 玄 (immune + +10% or synergy-counter)
  run.deck.push(
    { uid: 6, id: 'bolt', level: 0 },   // 雷
    { uid: 7, id: 'wind', level: 0 },   // 风
    { uid: 8, id: 'void', level: 0 }    // 玄
  )
  run.hand = [1, 2, 6, 7, 8]
  run.selected = [6]
  const thunderRes = calculate(run)
  assert((thunderRes.pierce ?? 0) >= 8)
  assert(thunderRes.elementRelation?.exoticLabels?.some(l => l.includes('天雷破障')))

  run.selected = [1, 7]
  const windSynergy = calculate(run)
  assert.equal(windSynergy.elementRelation?.status, 'synergy-counter')

  run.selected = [8]
  const xuanRes = calculate(run)
  assert.equal(xuanRes.elementRelation?.status, 'exotic')
  assert(xuanRes.steps.some(s => s.includes('太虚归元')))
})
