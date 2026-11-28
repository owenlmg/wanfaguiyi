import test from 'node:test'
import assert from 'node:assert/strict'
import { awardCard, beginBattle, createPlayer, salvageCards, strikePlayer, takeOpportunity } from '../src/campaign'
import { achievementProgress, collectionStats, recordEvent } from '../src/chronicle'
import { decodeSave, encodeSave } from '../src/save-format'

test('collection totals separate discovered types from physical copies', () => {
  const player = createPlayer('collection')
  const before = collectionStats(player)
  awardCard(player, player.collection[0].id, 2)
  const after = collectionStats(player)
  assert.equal(after.total, 116)
  assert.equal(after.discovered, before.discovered)
  assert.equal(after.owned, before.owned + 1)
  assert.equal(after.duplicates, before.duplicates + 1)
  assert.equal(after.byQuality[2].count, 1)
})

test('achievements, chronicle, salvage history and exact record context survive save and additional battles', () => {
  const player = createPlayer('chronicle')
  assert(beginBattle(player))
  const run = player.battle!.run
  run.permanentP = '900719925474099312345678'
  run.damage = run.expedition!.enemy.target
  run.selected = [run.hand[0]]
  strikePlayer(player)
  assert(player.achievements.includes('road'))
  assert(player.achievements.includes('immortal-hit'))
  assert.equal(player.bestHit?.damage, player.peak)
  assert(BigInt(player.peak) > BigInt(Number.MAX_SAFE_INTEGER))
  assert.equal(player.bestHit?.gear.length, 6)
  assert.equal(player.bestHit?.auxiliaries.length, 1)
  assert(takeOpportunity(player, 0, player.pending!.choices[0].kind === 'purge' ? player.deck[0] : undefined))
  const spare = awardCard(player, 'flame', 0)
  assert(salvageCards(player, [spare.uid]))
  assert(player.history.some(event => event.kind === 'salvage'))
  recordEvent(player, { kind: 'practice', stage: 0, title: '磨心剑傀', recovery: true })
  assert(player.achievements.includes('recovery'))
  assert.equal(player.history.filter(event => event.kind === 'achievement' && event.title === '初踏仙途').length, 1)
  assert.deepEqual(decodeSave(JSON.parse(encodeSave(player))), JSON.parse(JSON.stringify(player)))
  assert.equal(achievementProgress(player).filter(item => item.unlocked).length, player.achievements.length)
})
