import test from 'node:test'
import assert from 'node:assert/strict'
import {
  awardCard, beginBattle, createPlayer, editDeck,
  skipOpportunity, strikePlayer, takeOpportunity
} from '../src/campaign'
import { attack, calculate, catalog, curseCards, isDoubleEdgedCard, redraw } from '../src/engine'
import { decodeSave, encodeSave } from '../src/save-format'

test('curse cards include double-edged upside+drawback cards, banish on discard for the rest of battle, and persist in V8 saves', () => {
  assert.equal(curseCards.length, 25)
  const doubleEdged = curseCards.filter(c => isDoubleEdgedCard(c))
  assert.equal(doubleEdged.length, 25, 'all 25 curse cards should provide strategic play/cost tradeoffs rather than dead garbage')

  const player = createPlayer('CURSE-BANISH', 'sword')
  const demon = awardCard(player, 'curse-demon', 0)
  demon.bound = true
  const blood = awardCard(player, 'curse-blood', 0)
  blood.bound = true
  // Unified 牌库: awarded curse cards are automatically in player.deck!
  assert.equal(player.deck.includes(demon.uid), true)
  assert.equal(player.deck.includes(blood.uid), true)

  // Bound curse cards cannot be freely removed via editDeck
  assert.equal(editDeck(player, demon.uid), false)
  assert.equal(editDeck(player, blood.uid), false)

  assert.equal(beginBattle(player), true)
  const run = player.battle!.run
  const posUids = run.deck.filter(c => !catalog[c.id]?.curse).slice(0, 3).map(c => c.uid)
  run.hand = [demon.uid, blood.uid, ...posUids]
  run.draw = run.deck.map(c => c.uid).filter(u => !run.hand.includes(u))
  run.discard = []
  run.banished = []

  // 1. Holding curse-blood unselected hurts via inHand drawback; selecting it activates huge +42 P & +20% pierce upside!
  run.selected = [posUids[0]]
  const bloodUnselected = calculate(run)
  run.selected = [posUids[0], blood.uid]
  const bloodPlayed = calculate(run)
  assert.ok(BigInt(bloodPlayed.p) > BigInt(bloodUnselected.p), 'playing double-edged curse-blood grants positive Power')
  assert.ok((bloodPlayed.pierce ?? 0) >= 20, 'playing double-edged curse-blood grants pierce')
  assert.ok(bloodPlayed.steps.some(s => s.includes('燃血秘术')))

  // 2. Discarding curse-demon via 弃牌 BANISHES it for the entire battle (never returns even after reshuffles!)
  run.selected = [demon.uid]
  redraw(run)
  assert.equal(run.hand.includes(demon.uid), false)
  assert.equal(run.discard.includes(demon.uid), false)
  assert.equal(run.banished?.includes(demon.uid), true)
  assert.equal(run.qi, 20)

  // Save/load roundtrip preserves banished pile cleanly
  const roundtripped = decodeSave(JSON.parse(encodeSave(player)))
  assert.deepEqual(roundtripped.battle?.run.banished, [demon.uid])

  // Attack multiple times forcing draw/discard reshuffles -> banished demon NEVER reappears in hand or draw!
  run.expedition!.enemy.target = '999999999'
  for (let i = 0; i < 3; i++) {
    run.selected = run.hand.slice(0, 2)
    attack(run, false)
    assert.equal(run.hand.includes(demon.uid), false)
    assert.equal(run.draw.includes(demon.uid), false)
    assert.equal(run.discard.includes(demon.uid), false)
    assert.equal(run.banished?.includes(demon.uid), true)
  }
})

test('V3.0 victory rewards use TianCi JiYuan 3-choice without mandatory random gift or standalone curse cards', () => {
  const player = createPlayer('V3-REWARD', 'sword')
  assert.equal(beginBattle(player), true)
  const run = player.battle!.run
  run.damage = run.expedition!.enemy.target
  run.selected = [run.hand[0]]
  strikePlayer(player)

  assert.ok(player.pending)
  assert.equal(player.pending.choices.length, 3)
  assert.equal(player.pending.gift, undefined, 'V3.0 removes mandatory random gift')
  assert.ok(player.pending.choices.every(c => c.kind !== 'curse'), 'standalone curse cards never appear in victory rewards')

  // Save roundtrip preserves V9 pending choices cleanly
  const restored = decodeSave(JSON.parse(encodeSave(player)))
  assert.deepEqual(restored.pending?.choices, player.pending.choices)
  assert.equal(skipOpportunity(restored), true)
  assert.equal(restored.pending, null)

  // Forget opportunity can remove an aux card when above the 12-card floor
  const extra = awardCard(restored, 'aux-qingfeng', 0)
  if (!restored.deck.includes(extra.uid)) restored.deck.push(extra.uid)
  while (restored.deck.length <= 12) {
    const candidate = Object.values(catalog).find(c => c.slot === '辅助' && !c.curse && !restored.collection.some(o => o.id === c.id))
    if (!candidate) break
    awardCard(restored, candidate.id, 0)
  }
  const forgetUid = restored.deck[restored.deck.length - 1]
  restored.pending = {
    stage: 2,
    choices: [{ kind: 'forget', id: 'forget-aux', quality: 1, amount: 70 }]
  }
  assert.equal(takeOpportunity(restored, 0, forgetUid), true)
  assert.equal(restored.deck.includes(forgetUid), false)
})
