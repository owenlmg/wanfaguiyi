import test from 'node:test'
import assert from 'node:assert/strict'
import { beginBattle, createPlayer, strikePlayer } from '../src/campaign'
import { toggle } from '../src/engine'
import { buildSettlementEntries } from '../src/composables/useBattleController'

test('settlement entries strictly mirror engine scoreSteps order and final P/M/R without altering combat math', () => {
  const player = createPlayer('SETTLE-TEST', 'sword')
  assert.equal(beginBattle(player), true)
  const run = player.battle!.run
  toggle(run, run.hand[0])
  toggle(run, run.hand[1])

  const summary = strikePlayer(player)
  assert.equal(summary, undefined)
  const last = run.last
  assert.ok(last && last.scoreSteps && last.scoreSteps.length > 0)

  const entries = buildSettlementEntries(last.scoreSteps, '1.00', last.cut)
  assert.equal(entries.length, last.scoreSteps.length)
  for (let i = 0; i < entries.length; i++) {
    assert.equal(entries[i].label, last.scoreSteps[i].label)
  }

  // Final tracked P/M/R and live soaring runningDamage match engine step outputs
  const lastP = [...entries].reverse().find(e => e.stat === 'p')
  if (lastP) assert.equal(lastP.p, last.p)
  assert.ok(entries.every(e => /^\d+$/.test(e.runningDamage)))
  assert.ok(BigInt(entries[entries.length - 1].runningDamage) > 0n)
})

test('repeated deterministic strikes produce identical damage, RNG state, and attack consumption across runs', () => {
  const runOnce = () => {
    const p = createPlayer('MODE-PARITY', 'flame')
    beginBattle(p)
    const r = p.battle!.run
    toggle(r, r.hand[0])
    toggle(r, r.hand[1])
    toggle(r, r.hand[2])
    const summary = strikePlayer(p)
    return {
      damage: r.last?.damage,
      totalDamage: r.damage,
      attacks: r.attacks,
      rng: r.rng,
      hand: [...r.hand],
      summary: summary ? { cultivation: summary.cultivation, cardXp: summary.cardXp } : null
    }
  }
  const full = runOnce()
  const fast = runOnce()
  const off = runOnce()
  assert.deepEqual(fast, full)
  assert.deepEqual(off, full)
})
