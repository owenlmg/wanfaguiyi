import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { attack, newRun } from '../src/engine'
import { clearPlayerSave, loadBackups, loadPlayer, loadRecords, loadRun, savePlayer, saveRun } from '../src/storage'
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
  assert.equal(records.highest, state.peakDamage)
  assert.equal(records.clears, 1)
  assert.equal(records.builds.length, 1)
  await saveRun(state)
  assert.deepEqual(await loadRecords(), records)
})

test('campaign store preserves V7 state, drawn opportunities, and serializes concurrent writes', async () => {
  const player = createPlayer('durable-opportunity')
  assert(beginBattle(player))
  const run = player.battle!.run
  run.damage = run.expedition!.enemy.target
  strikePlayer(player)
  await Promise.all([
    savePlayer(structuredClone({ ...player, attempts: 1 })),
    savePlayer(structuredClone({ ...player, attempts: 2 })),
    savePlayer(structuredClone({ ...player, attempts: 3 }))
  ])
  const restored = await loadPlayer()
  assert.equal(restored?.attempts, 3)
  assert.equal(restored?.pending?.choices.length, 3)
})

test('checkpoints retain bounded backups, import preserves current character, and clear resets store', async () => {
  const original = createPlayer('backup-original')
  for (let i = 0; i < 5; i++) {
    original.attempts++
    await savePlayer(structuredClone(original))
  }
  assert.equal((await loadBackups()).length, 3)
  const replacement = createPlayer('backup-replacement')
  await savePlayer(replacement, true)
  assert.equal((await loadPlayer())?.seed, 'backup-replacement')
  assert.equal((await loadBackups())[0].player.seed, 'backup-original')
  await clearPlayerSave()
  assert.equal(await loadPlayer(), null)
})
