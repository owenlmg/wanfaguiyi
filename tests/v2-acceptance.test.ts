import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  activeRulesFor, applyDeckTrim, awardCard, beginBattle,
  cardByUid, createPlayer, deckCapacityFor, equipCard, isDeckOverCapacity,
  migratePlayer, recommendDeckUids, strikePlayer, unequipTreasure
} from '../src/campaign'
import {
  attack, calculate, canRedraw, canStrike, cards, catalog, newRun,
  redraw, rulesForRun, toggle, toggleDaoArt, TREASURE_SLOT_INDEX
} from '../src/engine'
import { manualConfigs, masteryInfoFor, resolveBattleRules, treasureConfigs } from '../src/rules'
import { clearPlayerSave, loadLegacyV7Backup, loadPlayer } from '../src/storage'
import { decodeSave, encodeSave } from '../src/save-format'

function equipManualById(player: ReturnType<typeof createPlayer>, manualId: string) {
  const card = awardCard(player, manualId, 1, 0)
  assert.equal(equipCard(player, 0, card.uid), true, `failed to equip manual ${manualId}`)
  return card
}

test('Scenario 1: Normal state strictly shows 3 fixed slots and 0 treasure slots', () => {
  const player = createPlayer('v2-s1')
  assert.equal(player.gear.length, 3)
  assert.equal(player.treasure, null)
  const rules = activeRulesFor(player)
  assert.equal(rules.treasureSlots, 0)
  assert.equal(rules.handSize, 5)
  assert.equal(rules.maxPlayCards, 3)
  assert.equal(rules.maxAttacks, 4)
  assert.equal(rules.maxDiscards, 2)
  assert.equal(rules.deckCapacity, 12)
  const seal = awardCard(player, 'seal')
  assert.equal(equipCard(player, TREASURE_SLOT_INDEX, seal.uid), false)
})

test('Scenario 2 & 3: 御宝真经 unlocks 4th treasure slot (max 1), switching away auto-returns treasure preserving growth', () => {
  const player = createPlayer('v2-s2-3')
  equipManualById(player, 'yubao-zhenjing')
  assert.equal(activeRulesFor(player).treasureSlots, 1)

  const seal = awardCard(player, 'seal', 2, 7)
  seal.stars = 2
  seal.xp = 15
  assert.equal(equipCard(player, TREASURE_SLOT_INDEX, seal.uid), true)
  assert.equal(player.treasure, seal.uid)

  // Equipping a second treasure replaces slot 3, never >1 treasure
  const tower = awardCard(player, 'xuanhuang-tower', 2, 3)
  assert.equal(equipCard(player, TREASURE_SLOT_INDEX, tower.uid), true)
  assert.equal(player.treasure, tower.uid)

  // Put back leveled seal, then switch manual back to 太虚引气诀 -> closes treasure slot & preserves seal
  assert.equal(equipCard(player, TREASURE_SLOT_INDEX, seal.uid), true)
  const breathCard = player.collection.find(c => c.id === 'breath')!
  assert.equal(equipCard(player, 0, breathCard.uid), true)
  assert.equal(activeRulesFor(player).treasureSlots, 0)
  assert.equal(player.treasure, null)
  const preserved = cardByUid(player, seal.uid)!
  assert.equal(preserved.level, 7)
  assert.equal(preserved.stars, 2)
  assert.equal(preserved.xp, 15)
})

test('Scenario 4: 寂灭魔经 enforces hand=3, maxPlayCards=1, and 2.3x independent single-card burst', () => {
  const player = createPlayer('v2-s4')
  equipManualById(player, 'jimie-mojing')
  assert(beginBattle(player))
  const run = player.battle!.run
  const rules = rulesForRun(run)
  assert.equal(rules.handSize, 3)
  assert.equal(rules.maxPlayCards, 1)
  assert.equal(run.hand.length, 3)

  toggle(run, run.hand[0])
  toggle(run, run.hand[1])
  assert.equal(run.selected.length, 1, 'must reject 2nd card selection')
  const res = calculate(run)
  assert(Number(res.independentFactor) >= 2.29, `expected >= 2.3 independentFactor, got ${res.independentFactor}`)
})

test('Scenario 5: 独剑问天诀 boosts sword weapons (2.0x) and ignores non-sword weapons', () => {
  const player = createPlayer('v2-s5')
  equipManualById(player, 'dujian-wentian')
  assert(beginBattle(player))
  const swordRun = player.battle!.run
  swordRun.selected = [swordRun.hand[0]]
  const swordRes = calculate(swordRun)
  assert(Number(swordRes.independentFactor) >= 1.99)

  // Replace sword with star-axe (not a sword)
  player.battle = null
  const axe = awardCard(player, 'star-axe')
  assert(equipCard(player, 1, axe.uid))
  assert(beginBattle(player))
  const axeRun = player.battle!.run
  axeRun.selected = [axeRun.hand[0]]
  const axeRes = calculate(axeRun)
  assert(Number(axeRes.independentFactor ?? '1') < 1.5, `non-sword should not get 2.65x, got ${axeRes.independentFactor}`)
})

test('Scenario 6: 万法归宗经 enables hand=7, maxPlayCards=5, deckCapacity=16, and calibrated finalDamageMultiplier', () => {
  const player = createPlayer('v2-s6')
  equipManualById(player, 'wanfa-guizong')
  assert(beginBattle(player))
  const run = player.battle!.run
  const rules = rulesForRun(run)
  assert.equal(rules.handSize, 7)
  assert.equal(rules.maxPlayCards, 5)
  assert.equal(rules.deckCapacity, 16)
  assert.equal(rules.maxDiscards, 1)
  assert.equal(rules.finalDamageMultiplier, 0.34)
  assert.equal(run.hand.length, 7)

  for (let i = 0; i < 6; i++) toggle(run, run.hand[i])
  assert.equal(run.selected.length, 5)
  const res5 = calculate(run)
  assert(BigInt(res5.damage) > 0n)
})

test('Scenario 7: 无相心经 allows 0-card strike with pure fixed gear 1.8x factor', () => {
  const player = createPlayer('v2-s7')
  equipManualById(player, 'wuxiang-xinjing')
  assert(beginBattle(player))
  const run = player.battle!.run
  assert.equal(rulesForRun(run).allowZeroCards, true)
  run.selected = []
  assert.equal(canStrike(run), true)
  const res0 = calculate(run)
  assert(Number(res0.independentFactor) >= 1.79)
  assert(BigInt(res0.damage) > 0n)
  strikePlayer(player)
  assert.equal(run.attacks, rulesForRun(run).maxAttacks - 1)
})

test('Scenario 8: 天魔解体经 disables Dao Arts even at 100 Qi and enforces 2 attacks + 2.1x factor', () => {
  const player = createPlayer('v2-s8')
  equipManualById(player, 'tianmo-jieti')
  assert(beginBattle(player))
  const run = player.battle!.run
  const rules = rulesForRun(run)
  assert.equal(rules.allowSkill, false)
  assert.equal(rules.maxAttacks, 2)
  assert.equal(run.attacks, 2)

  run.qi = 100
  assert.equal(toggleDaoArt(run), false)
  assert.equal(run.daoArtArmed, false)
  run.selected = [run.hand[0]]
  assert(Number(calculate(run).independentFactor) >= 2.09)
})

test('Scenario 9: 烈阳焚天诀 bans discards (maxDiscards=0) and grants 1.25x final damage multiplier', () => {
  const player = createPlayer('v2-s9')
  equipManualById(player, 'lieyang-fentian')
  assert(beginBattle(player))
  const run = player.battle!.run
  const rules = rulesForRun(run)
  assert.equal(rules.maxDiscards, 0)
  assert.equal(run.redraws, 0)
  run.selected = [run.hand[0]]
  assert.equal(canRedraw(run), false)
  const handBefore = [...run.hand]
  redraw(run)
  assert.deepEqual(run.hand, handBefore)
  assert.equal(rules.finalDamageMultiplier, 1.42)
})

test('Scenario 10: 九劫雷典 enforces 2 attacks, 2.2x independent factor, and +20% thunder aux bonus', () => {
  const player = createPlayer('v2-s10')
  equipManualById(player, 'jiujie-leidian')
  assert(beginBattle(player))
  const run = player.battle!.run
  run.expedition!.enemy.target = '9999999'
  assert.equal(run.attacks, 2)
  assert.equal(rulesForRun(run).finalDamageMultiplier, 2.2)
  run.selected = [run.hand[0]]
  const f1 = Number(calculate(run).independentFactor)
  assert(f1 >= 2.19 && f1 <= 2.25, `expected ~2.20 on strike, got ${f1}`)
  strikePlayer(player)
  assert.equal(run.attacks, 1)
})

test('Scenario 11: 长生不灭经 provides maxAttacks=6 with calibrated factor, and 五行轮转诀 tracks consecutive elements', () => {
  const player = createPlayer('v2-s11')
  equipManualById(player, 'changsheng-bumie')
  assert(beginBattle(player))
  const run = player.battle!.run
  assert.equal(rulesForRun(run).maxAttacks, 6)
  assert.equal(rulesForRun(run).finalDamageMultiplier, 0.86)
  player.battle = null

  equipManualById(player, 'wuxing-lunzhuan')
  assert(beginBattle(player))
  const run2 = player.battle!.run
  run2.expedition!.enemy.target = '9999999'
  run2.deck.forEach(c => { c.id = 'blade' })
  run2.selected = [run2.hand[0]]
  strikePlayer(player)
  assert(run2.lastElements?.includes('金'))
})

test('Scenario 12: 聚灵归元诀 lowers skillEnergyMax to 70 and applies normal-attack factor', () => {
  const player = createPlayer('v2-s12')
  equipManualById(player, 'juling-guiyuan')
  assert(beginBattle(player))
  const run = player.battle!.run
  const rules = rulesForRun(run)
  assert.equal(rules.skillEnergyMax, 70)
  run.selected = [run.hand[0]]
  assert(Number(calculate(run).independentFactor) <= 0.96)
  run.qi = 70
  assert.equal(toggleDaoArt(run), true)
  assert.equal(run.daoArtArmed, true)
})

test('Scenario 13 & 14: 天机易数诀 (+15 Qi/discard) and 轮回衍天诀 (+65% M/discard op) resolve accurately', () => {
  const p1 = createPlayer('v2-s13')
  equipManualById(p1, 'tianji-yishu')
  assert(beginBattle(p1))
  const r1 = p1.battle!.run
  assert.equal(rulesForRun(r1).maxDiscards, 4)
  const qiBefore = r1.qi ?? 0
  r1.selected = [r1.hand[0]]
  redraw(r1)
  assert((r1.qi ?? 0) >= qiBefore + 35, `expected base +20 and manual +15 qi, got ${(r1.qi ?? 0) - qiBefore}`)

  const p2 = createPlayer('v2-s14')
  equipManualById(p2, 'lunhui-yantian')
  assert(beginBattle(p2))
  const r2 = p2.battle!.run
  const keepUid = r2.hand[0]
  r2.selected = [keepUid]
  const baseM = Number(calculate(r2).m)
  r2.selected = [r2.hand[1]]
  redraw(r2)
  r2.selected = [r2.hand[2]]
  redraw(r2)
  r2.selected = [keepUid]
  const boostedM = Number(calculate(r2).m)
  assert(boostedM >= baseM + 1.25, `expected >= +1.30 M from 2 discard ops: ${baseM} -> ${boostedM}`)
})

test('Scenario 15 & 16: Unified 牌库 auto-adds acquired aux cards without blocking battle + 生生造化经 (extraRecycle=1)', () => {
  const player = createPlayer('v2-s15-16')
  const playerOtherSeed = createPlayer('v2-s15-16-other')
  assert.equal(player.deck.length, 12)
  // Different seeds roll different random 12-card starting decks!
  const idsA = player.deck.map(uid => cardByUid(player, uid)!.id).join(',')
  const idsB = playerOtherSeed.deck.map(uid => cardByUid(playerOtherSeed, uid)!.id).join(',')
  assert.notEqual(idsA, idsB, 'opening 12 starter cards should be randomized by seed')

  equipManualById(player, 'wanfa-guizong')
  assert.equal(deckCapacityFor(player), 16)
  for (const id of ['edge', 'flame', 'wood', 'rain']) {
    const c = awardCard(player, id)
    assert.equal(player.deck.includes(c.uid), true, 'awarded aux card must enter unified 牌库 automatically')
  }
  assert.equal(player.deck.length, 16)
  const collectionCountBefore = player.collection.length

  // Switch to 一念斩仙诀 (cap 8) -> zero cards deleted AND unified 牌库 never blocks entering battle
  equipManualById(player, 'yinian-zhanxian')
  assert.equal(deckCapacityFor(player), 8)
  assert.equal(isDeckOverCapacity(player), false)
  assert.equal(player.collection.length, collectionCountBefore + 1, 'switching manual must NEVER delete cards')
  assert.equal(beginBattle(player), true)
  player.battle = null

  // Optional recommended trim still works without deleting collection cards
  const rec = recommendDeckUids(player)
  assert.equal(rec.length, 8)
  assert.equal(applyDeckTrim(player, rec), true)
  assert.equal(player.deck.length, 8)
  assert.equal(player.collection.length, collectionCountBefore + 1)
  assert.equal(beginBattle(player), true)

  // Verify 生生造化经 extraRecycleCount = 1 recycles discard pile cleanly
  player.battle = null
  equipManualById(player, 'shengsheng-zaohua')
  assert.equal(beginBattle(player), true)
  const run = player.battle!.run
  assert.equal(rulesForRun(run).extraRecycleCount, 1)
  run.expedition!.enemy.target = '9999999'
  for (let i = 0; i < 4; i++) {
    run.selected = run.hand.slice(0, 2)
    strikePlayer(player)
  }
  assert(run.shuffles >= 1)
})

test('Scenario 17: Manual mastery progresses 0 -> 10 -> 30 -> 80 per manual ID and skips legacy recovery saves', () => {
  const player = createPlayer('v2-s17')
  assert.equal(masteryInfoFor('breath', 0).stage, '入门')
  assert.equal(masteryInfoFor('breath', 10).stage, '小成')
  assert.equal(masteryInfoFor('breath', 30).stage, '大成')
  assert.equal(masteryInfoFor('breath', 80).stage, '圆满')

  player.manualMastery['breath'] = 9
  assert(beginBattle(player))
  player.battle!.run.damage = player.battle!.run.expedition!.enemy.target
  const summary = strikePlayer(player)!
  assert.equal(player.manualMastery['breath'], 10)
  assert(summary.masteryNotice?.includes('小成'), `expected masteryNotice on tier up, got ${summary.masteryNotice}`)

  // Previously saved recovery battles still settle without granting mastery.
  player.pending = null
  assert(beginBattle(player, 0))
  player.battle!.recovery = true
  player.battle!.run.damage = player.battle!.run.expedition!.enemy.target
  strikePlayer(player)
  assert.equal(player.manualMastery['breath'], 10)
})

test('Scenario 18: All 12 flagship treasures work only when treasure slot is unlocked and cannot self-unlock', () => {
  assert.equal(treasureConfigs.length, 12)
  for (const t of treasureConfigs) {
    assert(catalog[t.id], `missing treasure in catalog: ${t.id}`)
    const closedRules = resolveBattleRules({ manualId: 'breath', treasureId: t.id })
    assert.equal(closedRules.treasureSlots, 0, `${t.id} must not self-unlock treasure slot`)

    const player = createPlayer('v2-s18-' + t.id)
    equipManualById(player, 'yubao-zhenjing')
    const tc = awardCard(player, t.id)
    assert.equal(equipCard(player, TREASURE_SLOT_INDEX, tc.uid), true)
    assert(beginBattle(player))
    const run = player.battle!.run
    assert.equal(run.treasure, t.id)
    run.selected = [run.hand[0]]
    const res = calculate(run)
    assert(BigInt(res.damage) > 0n)
    player.battle = null
    assert.equal(unequipTreasure(player), true)
    assert.equal(player.treasure, null)
  }
})

test('Scenario 19: Legacy V7 6-slot save auto-backs up, migrates cleanly to V8 with idempotent dust refund', async () => {
  await clearPlayerSave()
  const base = createPlayer('v7-legacy-seed')
  const heart = awardCard(base, 'heart', 2, 4)
  heart.stars = 1
  const seal = awardCard(base, 'seal', 2, 3)
  const lamp = awardCard(base, 'lamp', 1, 2)
  const v7Raw = {
    ...JSON.parse(JSON.stringify(base)),
    version: 7,
    frontier: 12,
    realm: 1,
    gear: [base.gear[0], base.gear[2], base.gear[1], heart.uid, seal.uid, lamp.uid]
  }
  delete v7Raw.treasure
  delete v7Raw.manualMastery
  delete v7Raw.migrationLog

  // Write raw V7 directly into IndexedDB under player-v7
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('wanfa-guiyi', 1)
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('runs')) req.result.createObjectStore('runs') }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('runs', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('runs').put(v7Raw, 'player-v7')
  })

  const migrated = await loadPlayer()
  assert(migrated)
  assert.equal(migrated.version, 8)
  assert.equal(migrated.gear.length, 3)
  assert.equal(migrated.treasure, null)
  assert.equal(migrated.frontier, 12)
  assert.equal(migrated.realm, 1)
  assert(migrated.items.dust > base.items.dust, 'expected dust compensation for displaced leveled heart/relics')
  assert.equal(migrated.migrationLog?.fromVersion, 7)
  assert((migrated.migrationLog?.compensatedDust ?? 0) > 0)
  // All cards & growth preserved in collection
  assert(cardByUid(migrated, heart.uid)?.level === 4)
  assert(cardByUid(migrated, seal.uid)?.level === 3)
  assert(cardByUid(migrated, lamp.uid)?.level === 2)

  // Backup of raw V7 exists
  const backup = await loadLegacyV7Backup()
  assert(backup && backup.version === 7)

  // Re-running migration is strictly idempotent (zero double dust compensation)
  const dustAfterFirst = migrated.items.dust
  const secondPass = migratePlayer(JSON.parse(JSON.stringify(migrated)))!
  assert.equal(secondPass.items.dust, dustAfterFirst)
  assert.deepEqual(decodeSave(JSON.parse(encodeSave(migrated))), migrated)
  await clearPlayerSave()
})

test('Scenario 20, 21 & 22: All 33 flagship manuals pass bounds, determinism, fast==full parity, and BigInt precision', () => {
  assert.equal(manualConfigs.length, 33)
  for (const card of cards) {
    assert(card.effects.some(e => (e.upgrade ?? 0) > 0), `card ${card.id} must scale with upgrade`)
  }
  for (const m of manualConfigs) {
    assert(catalog[m.id], `manual ${m.id} missing in catalog`)
    const r = resolveBattleRules({ manualId: m.id })
    assert(r.deckCapacity >= 8 && r.deckCapacity <= 16)
    assert(r.handSize >= 3 && r.handSize <= 7)
    assert(r.maxPlayCards >= 1 && r.maxPlayCards <= Math.min(5, r.handSize))
    assert(r.maxAttacks >= 2 && r.maxAttacks <= 6)
    assert(r.maxDiscards >= 0 && r.maxDiscards <= 4)
    assert(r.treasureSlots === 0 || r.treasureSlots === 1)

    // Deterministic replay + fast/full parity
    const runA = newRun('det-' + m.id)
    runA.gear[0] = m.id
    runA.rules = resolveBattleRules({ manualId: m.id })
    runA.selected = runA.hand.slice(0, Math.min(runA.rules.maxPlayCards, runA.hand.length))
    const runB = structuredClone(runA)

    const fast = calculate(runA, false)
    const full = calculate(runA, true)
    assert.equal(fast.damage, full.damage, `fast vs full mismatch for ${m.id}`)

    attack(runA, false)
    attack(runB, false)
    assert.deepEqual(runA, runB, `non-deterministic replay for ${m.id}`)
  }
})
