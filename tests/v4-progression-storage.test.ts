import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { CARDS_48 } from '../src/data/cards'
import { EVENT_BRANCHES_12, OPPORTUNITIES_75 } from '../src/data/opportunities'
import { executeStrike } from '../src/engine/combat'
import {
  addCardExp,
  applyOpportunityReward,
  breakthroughCard,
  canBreakthroughCard,
  claimOpportunityChoice,
  closeReincarnationSummary,
  createNewPlayerSave,
  cultivateCardWithStones,
  finalizeReincarnation,
  generateOpportunityChoices,
  getCatchUpMultiplier,
  getRequiredCultivation,
  rerollVictoryOpportunities,
  resolveEventBranch,
  resolvePendingPicker,
  respecCardEvolution,
  settleFinishedBattle,
  skipReincarnation,
  startBreakthroughBattle,
  startCandidateBattle,
  startEndlessBattle,
  startInheritanceBattle,
  startReincarnationStage,
  switchPreset,
} from '../src/engine/progression'
import { SeededRNG } from '../src/engine/rng'
import {
  deleteSlotSave,
  exportSaveJson,
  importJsonToSlot,
  listSlotSummaries,
  loadFromSlot,
  loadSlotBackups,
  previewImportJson,
  resetStorageCacheForTest,
  restoreBackupToSlot,
  saveToSlot,
} from '../src/engine/storage'

test('G01: Starter 15 cards, Lv1-70 XP overflow, catch-up XP, breakthrough, independent evolutions & Dao Yuan respec', () => {
  const save = createNewPlayerSave({ slotId: 1, name: '青云', starterManualId: 'card_01', seed: 'g01-seed' })
  assert.equal(Object.keys(save.ownedCards).length, 15)
  assert.equal(save.presets.length, 5)
  assert.equal(save.enemyCandidates.length, 1)
  assert.equal(save.mainStage?.stageNumber, 1)
  assert.equal(save.mainStage?.lethalInterval, 5)

  const swordCard = save.ownedCards['card_19']
  // Overflow XP preserved past grade 0 cap (Lv 10)
  addCardExp(swordCard, 1000)
  assert.equal(swordCard.level, 10)
  assert.ok(swordCard.exp > 0, 'Overflow XP must be preserved')

  // Breakthrough to 灵品 blocked at 炼气 (needs 筑基 + 10 mastery)
  assert.equal(canBreakthroughCard(save, 'card_19').can, false)
  save.realm = 2
  save.spiritStones = 600
  const cult = cultivateCardWithStones(save, 'card_19', 'mastery', 1)
  assert.equal(cult.ok, true)
  assert.equal(swordCard.mastery, 10)
  assert.equal(save.spiritStones, 300)

  const bt1 = breakthroughCard(save, 'card_19')
  assert.equal(bt1.ok, true)
  assert.equal(swordCard.grade, 1)
  assert.ok(swordCard.level > 10, 'Overflow XP must immediately apply after grade breakthrough')

  // Catch-up XP (大道反哺) for Lv1 aux card when card_19 is Lv20+
  swordCard.level = 42
  assert.equal(getCatchUpMultiplier(save, 'card_20'), 4.0, 'Gap >= 40 gives +300% (4x)')

  // Independent evolution choices (玄=A, 地=C) + Dao Yuan respec
  save.realm = 4
  swordCard.grade = 1
  swordCard.mastery = 100
  swordCard.level = 30
  assert.equal(breakthroughCard(save, 'card_19', 'A').ok, true) // 玄品 A
  assert.equal(breakthroughCard(save, 'card_19', 'C').ok, true) // 地品 C (independent!)
  assert.equal(swordCard.evolutions.xuan, 'A')
  assert.equal(swordCard.evolutions.di, 'C')

  save.daoYuan = 5
  assert.equal(respecCardEvolution(save, 'card_19', 'single', 'di', 'B').ok, true)
  assert.equal(swordCard.evolutions.di, 'B')
  assert.equal(save.daoYuan, 3)
})

test('G02 & S01: Victory settlement idempotency, 30-win 旷世 pity, 2+ categories, Dao Yuan single reroll, all 12 event branches', () => {
  const save = createNewPlayerSave({ slotId: 1, name: '清风', starterManualId: 'card_02', seed: 'g02-seed' })
  const cand = save.enemyCandidates[0]
  const battle = startCandidateBattle(save, cand.candidateId)
  // Force quick win
  battle.enemy.hp = 1
  executeStrike(battle, [battle.hand[0].uid])
  assert.equal(battle.status, 'victory')

  const s1 = settleFinishedBattle(save)
  assert.equal(s1.kind, 'victory')
  const stonesAfterFirst = save.spiritStones
  const pending = save.pendingReward!
  assert.equal(pending.choices.length, 3)
  assert.ok(new Set(pending.choices.map(c => c.category)).size >= 2, 'Must have >= 2 distinct categories')

  // S01: double settlement must be idempotent
  const s2 = settleFinishedBattle(save)
  assert.equal(s2.kind, 'already_settled')
  assert.equal(save.spiritStones, stonesAfterFirst)

  // Dao Yuan reroll max once
  save.daoYuan = 5
  assert.equal(rerollVictoryOpportunities(save).ok, true)
  assert.equal(save.daoYuan, 3)
  assert.equal(rerollVictoryOpportunities(save).ok, false)

  // Claim once
  const firstName = save.pendingReward!.choices[0].name
  assert.equal(claimOpportunityChoice(save, firstName).ok, true)
  assert.equal(save.pendingReward, null)
  assert.equal(claimOpportunityChoice(save, firstName).ok, false)

  // 30-win 旷世 pity
  save.winsSinceKuangShi = 30
  const rng = SeededRNG.fromState(save.rngState)
  const pityChoices = generateOpportunityChoices(save, '平庸', rng)
  assert.ok(
    pityChoices.some(c => c.quality === '旷世' || c.quality === '天命'),
    '30-win pity must guarantee at least one 旷世+ choice',
  )
  assert.equal(save.winsSinceKuangShi, 0)

  // All 10 天命奇缘 + cosmetic filter
  applyOpportunityReward(save, '大道留名')
  assert.ok(save.unlockedTitles.includes('大道留名'))
  // All 12 event branches exist and lethal branch requires risk confirm
  assert.equal(EVENT_BRANCHES_12.length, 12)
  assert.equal(OPPORTUNITIES_75.length, 75)
  applyOpportunityReward(save, '宿敌寻仇')
  assert.equal(save.pendingEvent?.name, '宿敌寻仇')
  const unconfirmed = resolveEventBranch(save, 0, false)
  assert.equal(unconfirmed.ok, false)
  assert.equal(unconfirmed.needsRiskConfirm, true)
  const confirmed = resolveEventBranch(save, 0, true)
  assert.equal(confirmed.ok, true)
  assert.ok(confirmed.startedBattle?.isLethal)
  // Event win yields no normal pendingReward!
  confirmed.startedBattle!.enemy.hp = 1
  executeStrike(confirmed.startedBattle!, [confirmed.startedBattle!.hand[0].uid])
  const evSettle = settleFinishedBattle(save)
  assert.equal(evSettle.kind, 'event_done')
  assert.equal(save.pendingReward, null, 'Event battle must NOT generate normal 3-choice reward')
  assert.ok(save.zaoHuaSlots.some(s => s.name === '紫气东来'))
})

test('G03: V4 Reincarnation ruling exact 40% example (2 wins -> 15%, 1 win -> 0%, 0 wins -> drop layer 40%, layer 1 protection)', () => {
  const mkReincSave = (layer: number, pct: number, wins: number) => {
    const save = createNewPlayerSave({ slotId: 1, name: '忘川', starterManualId: 'card_03', seed: 'g03-seed' })
    save.realm = 4 // 元婴
    save.layer = layer
    const req = getRequiredCultivation(4, layer)
    save.cultivation = Math.round(req * pct)
    save.reincarnation = {
      active: true,
      stage: 4,
      wins,
      stageResults: ['win', 'loss', 'loss'],
      deathRealm: 4,
      deathLayer: layer,
      deathCultivation: save.cultivation,
      deathCultivationReq: req,
      deathDaoLevel: 0,
      ascended: false,
      fromTribulation: false,
      specialNoLoss: false,
      summaryApplied: false,
    }
    finalizeReincarnation(save)
    return { save, req }
  }

  // 40% with 2 wins -> 15%, same layer
  const r2 = mkReincSave(5, 0.40, 2)
  assert.equal(r2.save.layer, 5)
  assert.ok(Math.abs(r2.save.cultivation / r2.req - 0.15) < 0.01)

  // 40% with 1 win -> 0%, same layer
  const r1 = mkReincSave(5, 0.40, 1)
  assert.equal(r1.save.layer, 5)
  assert.equal(r1.save.cultivation, 0)

  // 40% with 0 wins at layer 5 -> layer 4 with 40% progress
  const r0 = mkReincSave(5, 0.40, 0)
  assert.equal(r0.save.layer, 4)
  const reqL4 = getRequiredCultivation(4, 4)
  assert.ok(Math.abs(r0.save.cultivation / reqL4 - 0.40) < 0.01)

  // Layer 1 boundary protection: stays 元婴1层, progress = 0 (never drops to 金丹9层!)
  const rL1 = mkReincSave(1, 0.40, 0)
  assert.equal(rL1.save.realm, 4)
  assert.equal(rL1.save.layer, 1)
  assert.equal(rL1.save.cultivation, 0)

  // Full 3-stage reincarnation flow (all losses still continue, zero rewards, skip works)
  const live = createNewPlayerSave({ slotId: 2, name: '试炼', starterManualId: 'card_01', seed: 'g03-live' })
  live.realm = 3
  live.layer = 3
  live.reincarnation = {
    active: true,
    stage: 1,
    wins: 0,
    stageResults: ['pending', 'pending', 'pending'],
    deathRealm: 3,
    deathLayer: 3,
    deathCultivation: 100,
    deathCultivationReq: getRequiredCultivation(3, 3),
    deathDaoLevel: 0,
    ascended: false,
    fromTribulation: false,
    specialNoLoss: false,
    summaryApplied: false,
  }
  for (let s = 1; s <= 3; s++) {
    const rb = startReincarnationStage(live)
    assert.equal(rb.mode, 'reincarnation')
    assert.equal(rb.isLethal, false)
    rb.status = 'defeat'
    settleFinishedBattle(live)
  }
  assert.equal(live.reincarnation.summaryApplied, true)
  assert.equal(live.layer, 2)
  assert.equal(live.pendingReward, null, 'Reincarnation yields zero rewards')
  closeReincarnationSummary(live)
  assert.equal(live.reincarnation, null)
})

test('G04: 9-Heaven Tribulation 3-stage Ascension -> Endless Mode independent manual records & safe defeat', () => {
  const save = createNewPlayerSave({ slotId: 1, name: '飞升者', starterManualId: 'card_01', seed: 'g04-seed' })
  save.realm = 9
  save.layer = 9
  save.cultivation = getRequiredCultivation(9, 9) + 500
  // Own a second manual to verify independent endless manual records
  save.ownedCards['card_02'] = { ...save.ownedCards['card_01'], cardId: 'card_02' }

  // 3 consecutive tribulation fights
  for (let stg = 1; stg <= 3; stg++) {
    const tb = startBreakthroughBattle(save)
    assert.equal(tb.mode, 'tribulation')
    assert.equal(tb.contextMeta?.tribulationStage, stg)
    tb.enemy.traits = []
    tb.enemy.shield = 0
    tb.enemy.hp = 1
    executeStrike(tb, [tb.hand[0].uid])
    assert.equal(tb.status, 'victory')
    settleFinishedBattle(save)
  }
  assert.equal(save.ascended, true)
  assert.ok(save.unlockedTitles.includes('飞升道君'))
  assert.ok(save.unlockedTitles.includes('不入轮回'))

  // Endless floor 1 win with card_01
  const eb1 = startEndlessBattle(save, 1)
  assert.equal(eb1.isLethal, false)
  eb1.enemy.hp = 1
  executeStrike(eb1, [eb1.hand[0].uid])
  settleFinishedBattle(save)
  assert.equal(save.endlessHighestFloor, 1)
  assert.equal(save.endlessManualRecords['card_01'], 1)
  assert.equal(save.endlessManualRecords['card_02'] ?? 0, 0, 'Manual endless records must be independent')

  // Endless defeat has ZERO death penalty or reincarnation
  const eb2 = startEndlessBattle(save, 2)
  eb2.status = 'defeat'
  settleFinishedBattle(save)
  assert.equal(save.reincarnation, null)
  assert.equal(save.ascended, true)

  // Inheritance challenge unlocks target card
  const inh = startInheritanceBattle(save, 'card_44')
  inh.enemy.hp = 1
  executeStrike(inh, [inh.hand[0].uid])
  settleFinishedBattle(save)
  assert.ok(save.ownedCards['card_44'], 'Inheritance victory must unlock 九霄劫雷')

  // Preset switch shares card ownership
  save.presets[1].manualId = 'card_02'
  assert.equal(switchPreset(save, 2), true)
  assert.equal(save.activePresetId, 2)
})

test('S02 & S03: IndexedDB 3 slots, 5 backups, JSON export/import equivalence, bad/legacy JSON rejection without losing save', async () => {
  resetStorageCacheForTest()
  await deleteSlotSave(1)
  await deleteSlotSave(2)

  const save = createNewPlayerSave({ slotId: 1, name: '存档测试', starterManualId: 'card_04', seed: 's03-seed' })
  save.spiritStones = 1234
  save.daoYuan = 17
  await saveToSlot(save, '初始保存')

  const loaded = await loadFromSlot(1)
  assert.ok(loaded)
  assert.equal(loaded!.name, '存档测试')
  assert.equal(loaded!.spiritStones, 1234)
  assert.equal(loaded!.daoYuan, 17)

  const slots = await listSlotSummaries()
  assert.equal(slots.length, 3)
  assert.equal(slots[0].empty, false)
  assert.equal(slots[1].empty, true)

  // S02: corrupted JSON and legacy V9 JSON rejected without touching slot 1
  const badRes = await importJsonToSlot(1, '{not valid json')
  assert.equal(badRes.ok, false)
  const legacyRes = previewImportJson(JSON.stringify({ format: 'wanfa-guiyi', player: { version: 9 } }))
  assert.equal(legacyRes.valid, false)
  const stillThere = await loadFromSlot(1)
  assert.equal(stillThere!.spiritStones, 1234, 'Original save must remain intact after failed import')

  // S03: export -> import to slot 2 equivalence + backup preservation
  const exported = exportSaveJson(save)
  const impRes = await importJsonToSlot(2, exported)
  assert.equal(impRes.ok, true)
  const slot2 = await loadFromSlot(2)
  assert.equal(slot2!.spiritStones, 1234)
  assert.equal(slot2!.daoYuan, 17)
  assert.equal(slot2!.seed, 's03-seed')

  // Backup restore works
  const backups = await loadSlotBackups(1)
  assert.ok(backups.length >= 1)
  const restored = await restoreBackupToSlot(1, 0)
  assert.ok(restored)
  assert.equal(restored!.name, '存档测试')
  assert.equal(CARDS_48.length, 48)
})

test('rapid writes from one live save keep all changes and reject a stale session', async () => {
  await deleteSlotSave(3)
  const save = createNewPlayerSave({ slotId: 3, name: '并发验收', starterManualId: 'card_01', seed: 'same-tab' })
  await saveToSlot(save)
  const stale = structuredClone(save)
  save.presets[0].name = '同页改名'
  const rename = saveToSlot(save)
  save.activePresetId = 2
  const switchConfig = saveToSlot(save)
  assert.equal((await rename).ok, true)
  assert.equal((await switchConfig).ok, true)
  assert.equal((await saveToSlot(stale)).ok, false)
  const stored = await loadFromSlot(3)
  assert.equal(stored?.presets[0].name, '同页改名')
  assert.equal(stored?.activePresetId, 2)
})

test('a damaged live battle cannot replace a recoverable slot', async () => {
  await deleteSlotSave(3)
  const save = createNewPlayerSave({ slotId: 3, name: '实战存档', starterManualId: 'card_01', seed: 'live-snapshot' })
  startCandidateBattle(save, save.enemyCandidates[0].candidateId)
  await saveToSlot(save)
  const damaged = JSON.parse(exportSaveJson(save))
  damaged.save.activeBattle.hand = [null]
  assert.equal((await importJsonToSlot(3, JSON.stringify(damaged))).ok, false)
  const restored = await loadFromSlot(3)
  assert.deepEqual(restored?.activeBattle?.hand, save.activeBattle?.hand)
})

test('Controlled reward test: 大道馈赠 grants exact +2 Dao Yuan with source feedback, idempotent across repeat/reload, and 无名古卷 grants card only when picked', async () => {
  await deleteSlotSave(2)
  const save = createNewPlayerSave({ slotId: 2, name: '机缘核验', starterManualId: 'card_01', seed: 'opp-audit-seed' })
  save.daoYuan = 4
  const beforeCards = Object.keys(save.ownedCards).sort()

  save.pendingReward = {
    settlementId: 'audit-settle-1',
    enemyName: '顾长风',
    enemyQuality: '普通',
    enemyRealm: 1,
    enemyLayer: 1,
    battleMode: 'spar',
    cultivationGained: 100,
    daoExpGained: 0,
    spiritStonesGained: 30,
    daoYuanGained: 0,
    cardExpGains: [],
    realmLeveledUp: false,
    choices: [
      { id: 'opp_37', name: '无名古卷', category: '上古传承', quality: '寻常', ruleText: '随机获得一张已开放但未拥有的普通辅助牌' },
      { id: 'opp_45', name: '大道馈赠', category: '上古传承', quality: '寻常', ruleText: '获得2点道源' },
      { id: 'opp_01', name: '灵气灌体', category: '天地造化', quality: '寻常', ruleText: '开局获得30点灵力', duration: 3 },
    ],
    rerolled: false,
    claimed: false,
    hiddenEventsTriggered: [],
  }

  // 1. Claim 大道馈赠 -> exact +2 Dao Yuan, no new cards, clear source feedback
  const claim1 = claimOpportunityChoice(save, '大道馈赠')
  assert.equal(claim1.ok, true)
  assert.equal(claim1.message, '大道馈赠 · 道源 +2')
  assert.equal(save.daoYuan, 6)
  assert.deepEqual(Object.keys(save.ownedCards).sort(), beforeCards)
  assert.equal(save.pendingReward, null)

  // 2. Repeated claim never double-grants
  const claim2 = claimOpportunityChoice(save, '大道馈赠')
  assert.equal(claim2.ok, false)
  assert.equal(save.daoYuan, 6)

  // 3. Persist & reload preserves exact Dao Yuan without re-offering reward
  await saveToSlot(save)
  const reloaded = await loadFromSlot(2)
  assert.ok(reloaded)
  assert.equal(reloaded!.daoYuan, 6)
  assert.equal(reloaded!.pendingReward, null)

  // 4. Separate source reporting when auto-settlement also had bonus Dao Yuan
  reloaded!.pendingReward = {
    settlementId: 'audit-settle-2',
    enemyName: '铸就道基',
    enemyQuality: '天骄',
    enemyRealm: 1,
    enemyLayer: 9,
    battleMode: 'breakthrough',
    cultivationGained: 0,
    daoExpGained: 0,
    spiritStonesGained: 80,
    daoYuanGained: 3,
    cardExpGains: [],
    realmLeveledUp: true,
    choices: [
      { id: 'opp_45', name: '大道馈赠', category: '上古传承', quality: '寻常', ruleText: '获得2点道源' },
      { id: 'opp_01', name: '灵气灌体', category: '天地造化', quality: '寻常', ruleText: '开局获得30点灵力', duration: 3 },
      { id: 'opp_04', name: '天心莲', category: '天地造化', quality: '寻常', ruleText: '免疫首次普通负面状态', duration: 5 },
    ],
    rerolled: false,
    claimed: false,
    hiddenEventsTriggered: [],
  }
  const claimMixed = claimOpportunityChoice(reloaded!, '大道馈赠')
  assert.equal(claimMixed.ok, true)
  assert.equal(claimMixed.message, '大道馈赠 · 道源 +2｜本场自动结算：战斗结算道源 +3')
  assert.equal(reloaded!.daoYuan, 8)

  // 5. Control group: picking 无名古卷 grants 1 random unowned aux card and leaves Dao Yuan unchanged
  const ctrl = createNewPlayerSave({ slotId: 2, name: '对照测试', starterManualId: 'card_01', seed: 'opp-ctrl-seed' })
  ctrl.daoYuan = 4
  const ctrlCardsBefore = Object.keys(ctrl.ownedCards).length
  ctrl.pendingReward = {
    settlementId: 'audit-settle-ctrl',
    enemyName: '顾长风',
    enemyQuality: '普通',
    enemyRealm: 1,
    enemyLayer: 1,
    battleMode: 'spar',
    cultivationGained: 100,
    daoExpGained: 0,
    spiritStonesGained: 30,
    daoYuanGained: 0,
    cardExpGains: [],
    realmLeveledUp: false,
    choices: [
      { id: 'opp_37', name: '无名古卷', category: '上古传承', quality: '寻常', ruleText: '随机获得一张已开放但未拥有的普通辅助牌' },
      { id: 'opp_45', name: '大道馈赠', category: '上古传承', quality: '寻常', ruleText: '获得2点道源' },
      { id: 'opp_01', name: '灵气灌体', category: '天地造化', quality: '寻常', ruleText: '开局获得30点灵力', duration: 3 },
    ],
    rerolled: false,
    claimed: false,
    hiddenEventsTriggered: [],
  }
  const claimScroll = claimOpportunityChoice(ctrl, '无名古卷')
  assert.equal(claimScroll.ok, true)
  assert.ok(claimScroll.message.startsWith('无名古卷 · 获得新辅助牌「'))
  assert.equal(ctrl.daoYuan, 4, 'Picking 无名古卷 must not alter Dao Yuan')
  assert.equal(Object.keys(ctrl.ownedCards).length, ctrlCardsBefore + 1)
})

test('Default new slot starts with only the single standard 5-hand 3-play manual (card_04) and other manuals unlock via rewards', () => {
  const save = createNewPlayerSave({ slotId: 1, name: '初修', seed: 'single-starter-manual' })
  const ownedManuals = Object.keys(save.ownedCards).filter(id =>
    CARDS_48.some(c => c.id === id && c.category === 'manual'),
  )
  assert.deepEqual(ownedManuals, ['card_04'])
  assert.equal(save.presets[0].manualId, 'card_04')
  const starterDef = CARDS_48.find(c => c.id === 'card_04')!
  assert.equal(starterDef.manualConfig?.handSize, 5)
  assert.equal(starterDef.manualConfig?.maxPlay, 3)
  assert.equal(starterDef.manualConfig?.maxAttacks, 4)
  for (const lockedId of ['card_01', 'card_02', 'card_03', 'card_05']) {
    assert.equal(save.ownedCards[lockedId], undefined)
  }

  // Unlocking card_01 via early inheritance reward (e.g. 仙人指路) and winning the challenge grants the manual
  save.earlyUnlockedInheritances.push('card_01')
  const inhBattle = startInheritanceBattle(save, 'card_01')
  inhBattle.enemy.hp = 0
  inhBattle.status = 'victory'
  const settled = settleFinishedBattle(save)
  assert.equal(settled.kind, 'victory')
  assert.equal(save.pendingReward?.newCardUnlocked, 'card_01')
  assert.ok(save.ownedCards['card_01'], 'Other manual must be unlocked through inheritance victory reward')
})
