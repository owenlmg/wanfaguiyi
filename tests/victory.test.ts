import assert from 'node:assert/strict'
import test from 'node:test'
import { beginBattle, breakRealm, createPlayer, skipOpportunity, strikePlayer, takeOpportunity } from '../src/campaign'
import { calculate, cards, catalog, describe, toggleDaoArt } from '../src/engine'
import { decodeSave, encodeSave } from '../src/save-format'
import { progression, realmPower } from '../src/world'

test('campaign card upgrades retain fractional growth in descriptions and combat', () => {
  const card = catalog['wandering-sheen']
  assert.match(describe(card, 0, true), /威力 \+13；.*×1\.12$/)
  assert.match(describe(card, 1, true), /威力 \+15；.*×1\.1295$/)
  assert.notEqual(describe(card, 29, true), describe(card, 30, true))
  for (const definition of cards.filter(item => item.effects.some(effect => (effect.upgrade ?? 0) > 0))) {
    assert.notEqual(describe(definition, 0, true), describe(definition, 1, true), definition.name)
  }

  const player = createPlayer('card-growth')
  assert(beginBattle(player))
  const run = player.battle!.run
  const uid = run.hand[0]
  const auxiliary = run.deck.find(copy => copy.uid === uid)!
  auxiliary.id = card.id
  auxiliary.level = 1
  run.permanentP = '1000'
  run.selected = [uid]
  run.cardStatuses = {}
  const result = calculate(run)
  const powerSteps = result.scoreSteps!.filter(step => step.field === 'p' && step.sources?.includes('a:' + uid))
  assert.equal(powerSteps.length, 2)
  assert.equal(BigInt(powerSteps[1].value), BigInt(powerSteps[0].value) * 11295n / 10000n)
  assert.equal(calculate(run, false).damage, result.damage)
})

test('victory reports awarded cultivation and experience while existing rewards remain single-claim', () => {
  const player = createPlayer('victory-ceremony')
  assert(beginBattle(player))
  const run = player.battle!.run
  run.selected = [run.hand[0]]
  run.damage = run.expedition!.enemy.target
  const receipt = strikePlayer(player)
  assert.deepEqual(receipt, {
    cultivation: progression.cultivation.clear, cardXp: progression.normalXp * 4,
    participants: 4, peak: run.peakDamage, mode: 'frontier'
  })
  assert.equal(strikePlayer(player), undefined)
  const resumed = decodeSave(JSON.parse(encodeSave(player)))
  assert.deepEqual(resumed.pending, player.pending)
  assert(!beginBattle(resumed))
  assert(takeOpportunity(resumed, 0))
  assert(!takeOpportunity(resumed, 0))
})

test('training victories report existing XP and cultivation without granting new opportunities', () => {
  const player = createPlayer('training-ceremony')
  player.frontier = 1
  assert(beginBattle(player, 0))
  const run = player.battle!.run
  run.damage = run.expedition!.enemy.target
  const receipt = strikePlayer(player)
  assert.equal(receipt?.mode, 'training')
  assert.equal(receipt?.cardXp, progression.trainingXp * 3)
  assert.equal(receipt?.cultivation, progression.cultivation.training)
  assert.equal(player.pending, null)
})

test('major breakthroughs grant one eligible equipment and auxiliary card and increase battle power once', () => {
  const player = createPlayer('breakthrough-rewards')
  player.frontier = progression.stagesPerRealm
  player.breakthrough = 1
  player.trialPassed = true
  player.cultivation = String(progression.cultivation.required)
  player.items.core = progression.breakthroughCore
  const startingCount = player.collection.length
  const copy = structuredClone(player)

  assert(breakRealm(player))
  assert(breakRealm(copy))
  const gained = player.collection.slice(startingCount)
  assert.deepEqual(gained, copy.collection.slice(startingCount))
  assert.deepEqual(gained.map(card => catalog[card.id].slot), ['装备', '辅助'])
  assert(gained.every(card => (catalog[card.id].minRealm ?? 0) <= 1 && card.quality >= 1))
  assert(player.deck.includes(gained[1].uid))
  const receipt = player.history.find(entry => entry.kind === 'breakthrough')?.detail
  assert(receipt)
  assert(receipt.includes('境界威力 +' + realmPower(1)))
  assert(gained.every(card => receipt.includes(catalog[card.id].name)))
  assert.equal(breakRealm(player), false)
  assert.equal(player.collection.length, startingCount + 2)

  const resumed = decodeSave(JSON.parse(encodeSave(player)))
  assert(beginBattle(resumed))
  assert.equal(BigInt(resumed.battle!.run.permanentP), BigInt(resumed.power) + BigInt(realmPower(1)))
})

test('unused Dao Art energy survives victory, save reload and the next battle', () => {
  const player = createPlayer('carry-qi-victory')
  assert(beginBattle(player))
  const first = player.battle!.run
  assert.equal(first.qi, 0)
  first.qi = 30
  first.selected = [first.hand[0]]
  first.damage = first.expedition!.enemy.target
  assert(strikePlayer(player))
  const carriedQi = first.qi!
  assert(carriedQi > 30 && carriedQi < first.rules!.skillEnergyMax)

  const resumed = decodeSave(JSON.parse(encodeSave(player)))
  assert(skipOpportunity(resumed))
  assert(beginBattle(resumed))
  assert.equal(resumed.battle!.run.qi, carriedQi)
  assert.equal(resumed.battle!.run.daoArtArmed, false)
})

test('spent energy stays spent when retrying after defeat', () => {
  const player = createPlayer('carry-qi-defeat')
  assert(beginBattle(player))
  const first = player.battle!.run
  first.qi = first.rules!.skillEnergyMax
  assert(toggleDaoArt(first))
  first.attacks = 1
  first.expedition!.enemy.target = '999999'
  first.selected = [first.hand[0]]
  strikePlayer(player)
  assert.equal(first.phase, 'lost')
  assert.equal(first.qi, 0)
  assert(beginBattle(player))
  assert.equal(player.battle!.run.qi, 0)
})

test('carried energy combines with the opening boon up to the new battle limit', () => {
  const player = createPlayer('carry-qi-boon')
  assert(beginBattle(player))
  const first = player.battle!.run
  first.qi = 80
  first.selected = [first.hand[0]]
  first.damage = first.expedition!.enemy.target
  assert(strikePlayer(player))
  assert(skipOpportunity(player))
  player.activeBoons.push({ id: 'spirit-elixir', kind: 'temp', remaining: 1 })
  assert(beginBattle(player))
  const second = player.battle!.run
  assert.equal(second.qi, second.rules!.skillEnergyMax)
  assert.equal(second.daoArtArmed, false)
  assert(toggleDaoArt(second))
})
