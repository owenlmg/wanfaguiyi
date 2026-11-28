import assert from 'node:assert/strict'
import test from 'node:test'
import { beginBattle, createPlayer, strikePlayer, takeOpportunity } from '../src/campaign'
import { decodeSave, encodeSave } from '../src/save-format'
import { progression } from '../src/world'

test('victory reports awarded cultivation and experience while existing rewards remain single-claim', () => {
  const player = createPlayer('victory-ceremony')
  assert(beginBattle(player))
  const run = player.battle!.run
  run.selected = [run.hand[0]]
  run.damage = run.expedition!.enemy.target
  const receipt = strikePlayer(player)
  assert.deepEqual(receipt, {
    cultivation: progression.cultivation.clear, cardXp: progression.normalXp * 7,
    participants: 7, peak: run.peakDamage, mode: 'frontier'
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
  assert.equal(receipt?.cardXp, progression.trainingXp * 6)
  assert.equal(receipt?.cultivation, progression.cultivation.training)
  assert.equal(player.pending, null)
})
