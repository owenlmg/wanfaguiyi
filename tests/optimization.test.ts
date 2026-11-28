import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, newRun } from '../src/engine'
import { bestSelection, combinations } from '../src/selection'
import { formatMultiplier, formatScoreGain } from '../src/combat-ui'
import { awardCard, beginBattle, createPlayer, equipCard, previewLoadout, strikePlayer, takeOpportunity, useItem } from '../src/campaign'
import { encounterFor } from '../src/world'
import { decodeSave, encodeSave } from '../src/save-format'

test('best selection is an exact, stable read-only query across every legal hand', () => {
  const run = newRun('optimization')
  const before = structuredClone(run)
  const best = bestSelection(run)
  assert(combinations(run.hand).every(selected =>
    BigInt(calculate({ ...run, selected }, false).damage) <= BigInt(best.result.damage)))
  assert.deepEqual(run, before)
  assert.deepEqual(best, bestSelection(run))
})

test('gear and auxiliary resonance are independent from enemy reduction while exact damage is preserved', () => {
  const run = newRun('exact')
  run.stage = 1
  run.selected = []
  const result = calculate(run)
  assert.equal(result.rawR, '1.08')
  assert.equal(result.gearR, '1.08')
  assert.equal(result.auxiliaryR, '1.00')
  assert.equal(result.cut, 20)
  assert.equal(result.r, '0.864')
  assert.equal(formatMultiplier(result.rawR), '1.08')
  assert.equal(formatMultiplier('9007199254740993123.995'), '9007199254740993124.00')
})

test('V8 save format strictly validates imports, treasure slot gating, rng=0, and rejects obsolete versions', () => {
  const current = createPlayer('v8-validation')
  assert.equal(current.version, 8)
  assert.deepEqual(decodeSave(JSON.parse(encodeSave(current))), current)
  assert.throws(() => decodeSave({ ...current, deck: [111] }))
  assert.throws(() => decodeSave({ ...current, power: '1e3' }))
  assert.throws(() => decodeSave({ ...current, version: 6 }))
  assert.throws(() => decodeSave({ ...current, daoArt: 'unknown-art' }))

  // Reject equipping a treasure when current manual does not unlock treasure slot
  const illegalTreasure = structuredClone(current)
  const seal = awardCard(illegalTreasure, 'seal')
  illegalTreasure.treasure = seal.uid
  assert.throws(() => decodeSave(illegalTreasure))

  // Reject battle snapshot with rng === 0
  const inBattle = createPlayer('rng-zero')
  assert(beginBattle(inBattle))
  inBattle.battle!.run.rng = 0
  assert.throws(() => decodeSave(inBattle))
})

test('equipment flashes report the actual gain using decimal text', () => {
  assert.equal(formatScoreGain('p', '900719925474099300', '900719925474099328'), '+28')
  assert.equal(formatScoreGain('m', '2.10', '2.3500'), '+0.25')
  assert.equal(formatScoreGain('m', '2.35', '2.35'), undefined)
})

test('preparation preview is read-only and follows the persisted loadout into battle', () => {
  const player = createPlayer('preparation')
  const enemy = encounterFor(player.seed, player.frontier)
  const snapshot = structuredClone(player)
  const original = previewLoadout(player, enemy)
  assert.deepEqual(player, snapshot)
  const uid = player.nextUid++
  player.collection.push({ uid, id: 'river-sword', level: 4, xp: 0, stars: 0, quality: 3 })
  assert.equal(equipCard(player, 3, player.gear[0]), false)
  assert.equal(equipCard(player, 1, uid), true)
  const updated = previewLoadout(player, enemy)
  assert.notEqual(updated.damage, original.damage)
  const restored = decodeSave(JSON.parse(encodeSave(player)))
  assert.equal(restored.gear[1], uid)
  assert.equal(beginBattle(restored), true)
  assert.equal(calculate(restored.battle!.run).damage, updated.damage)
  assert.equal(equipCard(restored, 1, snapshot.gear[1]), false)
})

test('new materials drop in the appropriate realms, scale with quality, persist and require explicit use', () => {
  const seen = new Set<string>()
  let scaledHighQuality = false
  for (const stage of [0, 39]) {
    for (let index = 0; index < 240; index++) {
      const player = createPlayer('materials-' + index)
      player.frontier = stage
      player.realm = stage === 0 ? 0 : 1
      assert(beginBattle(player))
      player.battle!.run.expedition!.enemy.target = '1'
      assert(strikePlayer(player))
      for (const choice of player.pending!.choices) {
        seen.add(choice.id)
        if (['spirit-pill', 'dao-tea', 'star-sand', 'jade-marrow'].includes(choice.id) && choice.amount > 1) {
          scaledHighQuality = true
        }
        if (stage === 0) assert(!['star-sand', 'jade-marrow'].includes(choice.id))
      }
    }
  }
  for (const id of ['spirit-pill', 'dao-tea', 'star-sand', 'jade-marrow']) assert(seen.has(id), id)
  assert(scaledHighQuality)
  const player = createPlayer('material-persistence')
  player.pending = { stage: 0, choices: [{ kind: 'material', id: 'spirit-pill', amount: 1, quality: 1 }] }
  const restored = decodeSave(JSON.parse(encodeSave(player)))
  assert(takeOpportunity(restored, 0))
  const card = restored.collection[0]
  assert.equal(useItem(restored, 'spirit-pill'), false)
  assert.equal(restored.items['spirit-pill'], 1)
  assert(useItem(restored, 'spirit-pill', card.uid))
  assert(card.level > 0)
  assert.equal(useItem(restored, 'spirit-pill', card.uid), false)
  restored.items['dao-tea'] = restored.items['star-sand'] = restored.items['jade-marrow'] = 1
  assert(useItem(restored, 'dao-tea'))
  assert.equal(restored.cultivation, '12')
  assert(useItem(restored, 'star-sand'))
  assert(useItem(restored, 'jade-marrow'))
  assert.equal(restored.items.essence, 2)
  assert.equal(restored.items.core, 2)
  restored.items['dao-tea'] = 1
  assert(beginBattle(restored))
  assert.equal(useItem(restored, 'dao-tea'), false)
  assert.equal(restored.items['dao-tea'], 1)
})
