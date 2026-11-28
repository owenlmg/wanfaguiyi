import test from 'node:test'
import assert from 'node:assert/strict'
import {
  awardCard, beginBattle, cardByUid, createPlayer, editDeck,
  rollRandomGift, skipOpportunity, strikePlayer, takeOpportunity
} from '../src/campaign'
import { attack, calculate, catalog, curseCards, isDoubleEdgedCard, redraw } from '../src/engine'
import { decodeSave, encodeSave } from '../src/save-format'
import { encounterFor } from '../src/world'

test('curse cards include double-edged upside+drawback cards, banish on discard for the rest of battle, and persist in V7 saves', () => {
  assert.equal(curseCards.length, 6)
  const doubleEdged = curseCards.filter(c => isDoubleEdgedCard(c))
  const pureCurses = curseCards.filter(c => !isDoubleEdgedCard(c))
  assert.ok(doubleEdged.length >= 3, 'should have multiple double-edged cards with positive upside + drawback')
  assert.ok(pureCurses.length >= 2, 'should have pure negative curse cards')

  const player = createPlayer('CURSE-BANISH', 'sword')
  const demon = awardCard(player, 'curse-demon', 0)
  const blood = awardCard(player, 'curse-blood', 0)
  player.deck.push(demon.uid, blood.uid)

  // Curse cards bound to deck cannot be freely removed via editDeck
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

test('dual reward includes mandatory random gift (which may add capped curses) alongside pick-3 choices', () => {
  const player = createPlayer('DUAL-REWARD', 'sword')
  assert.equal(beginBattle(player), true)
  const run = player.battle!.run
  run.damage = run.expedition!.enemy.target
  strikePlayer(player)

  assert.ok(player.pending)
  assert.equal(player.pending.choices.length, 3)
  assert.ok(player.pending.gift, 'first clear should include a mandatory random gift alongside pick-3')

  // Save roundtrip preserves pending.gift
  const restored = decodeSave(JSON.parse(encodeSave(player)))
  assert.deepEqual(restored.pending?.gift, player.pending.gift)

  // Even when skipping pick-3, a curse random gift is still mandatory and auto-bound into player.deck!
  restored.pending = {
    stage: 1,
    gift: { kind: 'curse', id: 'curse-blood', quality: 0, amount: 1 },
    choices: [{ kind: 'material', id: 'dust', quality: 0, amount: 2 }]
  }
  assert.equal(skipOpportunity(restored), true)
  assert.equal(restored.pending, null)
  assert.ok(restored.deck.some(uid => cardByUid(restored, uid)?.id === 'curse-blood'))

  // Cap check: once deck already has 2 curse cards, rollRandomGift never floods more curses
  const second = awardCard(restored, 'curse-demon', 0)
  restored.deck.push(second.uid)
  const enemy = encounterFor(restored.seed, 5)
  for (let i = 0; i < 30; i++) {
    restored.rng = i + 100
    const gift = rollRandomGift(restored, enemy)
    assert.notEqual(gift.kind, 'curse', 'should cap negative cards at 2 in deck')
  }

  // Purge opportunity can still permanently remove a curse card from deck!
  const curseUid = restored.deck.find(uid => cardByUid(restored, uid)?.id === 'curse-demon')!
  restored.pending = {
    stage: 2,
    choices: [{ kind: 'purge', id: 'purge-deck', quality: 1, amount: 1 }]
  }
  assert.equal(takeOpportunity(restored, 0, curseUid), true)
  assert.equal(restored.deck.includes(curseUid), false)
})
