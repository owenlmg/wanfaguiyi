import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { attack, newRun } from '../src/engine'
import { loadPlayer, loadRecords, loadRun, savePlayer, saveRun } from '../src/storage'
import type { Run } from '../src/engine'
import { beginBattle, createPlayer, strikePlayer } from '../src/campaign'

test('IndexedDB roundtrip and legacy numeric migration preserve current progress', async () => {
  assert.equal(await loadRun(), null)
  const state = newRun('legacy')
  attack(state)
  const legacy = structuredClone(state) as unknown as { damage: number; last: { p: number; damage: number } }
  legacy.damage = Number(legacy.damage)
  legacy.last.damage = Number(legacy.last.damage)
  legacy.last.p = Number(legacy.last.p)
  const fields = legacy as unknown as Record<string, unknown>
  for (const key of ['gearLevels', 'resonanceLevels', 'permanentP', 'cultivation', 'breakthroughOffers', 'drawBonus', 'usedRedraws', 'redrawPending', 'peakDamage']) {
    delete fields[key]
  }
  await saveRun(legacy as unknown as Run)
  assert.deepEqual(await loadRun(), { ...state, legacyStageTarget: 580 })
  state.damage = '98765432109876543210987654321'
  await saveRun(state)
  assert.deepEqual(await loadRun(), state)
})

test('records persist exact peaks, clear counts and one build per completed run', async () => {
  const state = newRun('record')
  state.recordId = 'one-run'
  state.peakDamage = '98989898989898989898989999'
  state.stage = 7
  state.phase = 'won'
  const records = await saveRun(state)
  assert.equal(records.highest,state.peakDamage)
  assert.equal(records.clears,1)
  assert.equal(records.builds.length,1)
  await saveRun(state)
  assert.deepEqual(await loadRecords(), records)
})

test('campaign store preserves drawn opportunities, campaign RNG and all card instances across reload', async () => {
  const player=createPlayer('durable-opportunity')
  assert(beginBattle(player))
  const run=player.battle!.run
  run.damage=run.expedition!.enemy.target
  strikePlayer(player)
  await savePlayer(player)
  const restored=await loadPlayer()
  assert.deepEqual(restored,player)
  assert.equal(restored?.pending?.choices.length,3)
})
