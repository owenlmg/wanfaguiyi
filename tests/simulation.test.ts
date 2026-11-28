import test from 'node:test'
import assert from 'node:assert/strict'
import { combinations, simulate } from '../scripts/simulate'
import { simulateCampaign } from '../scripts/campaign-simulate'

test('simulator enumerates all physical combinations up to three cards', () => {
  const choices = combinations([0,1,2,3,4,5,6])
  assert.equal(choices.length,64)
  assert.equal(new Set(choices.map(combo => combo.join(','))).size,64)
  assert.equal(choices.filter(combo => combo.length === 3).length,35)
})
test('simulator reports repeatable results for all seven policies', () => {
  const report = simulate(7)
  assert.deepEqual(report,simulate(7))
  assert.equal(report.cards.length, 166)
  assert.equal(report.builds.length,7)
  assert.equal(report.stages.length,8)
  assert(report.maxDamage !== '0')
})

test('campaign simulator reuses encounter scoring and is reproducible', () => {
  const result = simulateCampaign(2,4)
  assert.deepEqual(result,simulateCampaign(2,4))
  assert.equal(result.reachedLimit,2)
  assert.equal(result.realms[0].wins,8)
})
