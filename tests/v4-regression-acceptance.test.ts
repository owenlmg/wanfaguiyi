import assert from 'node:assert/strict'
import test from 'node:test'
import 'fake-indexeddb/auto'
import { getBreakthroughTrialConfig, getEndlessEnemyMaxHp, getPlayerBaseP } from '../src/data/enemies'
import { designateWanfaCard, executeStrike, initBattle } from '../src/engine/combat'
import { formatCompactNumber, formatExactNumber } from '../src/engine/format'
import {
  applyOpportunityReward,
  createNewPlayerSave,
  generateOpportunityChoices,
  getActivePreset,
  getRequiredCultivation,
  renamePreset,
  rerollVictoryOpportunities,
  resolveEventBranch,
  respecFullCardMap,
  settleFinishedBattle,
  startBreakthroughBattle,
  startCandidateBattle,
  switchPreset,
} from '../src/engine/progression'
import { SeededRNG } from '../src/engine/rng'
import { deleteSlotSave, exportSaveJson, loadFromSlot, previewImportJson, saveToSlot, validateV4Save } from '../src/engine/storage'
import type { RealmIndex } from '../src/engine/types'

function makeFreshSave(manualId = 'card_01', seed = 'wf-reg-2026') {
  return createNewPlayerSave({
    slotId: 1,
    name: '回归试炼者',
    starterManualId: manualId,
    seed,
  })
}

test('WF-001: validateV4Save & previewImportJson reject malformed nested saves', () => {
  const valid = makeFreshSave()
  const roundTrip = previewImportJson(exportSaveJson(valid))
  assert.equal(roundTrip.valid, true)
  assert.deepEqual(roundTrip.save, JSON.parse(JSON.stringify(valid)))

  const malformedCases: Record<string, unknown> = {
    'missing enemyCandidates': { ...valid, enemyCandidates: undefined },
    'invalid presets null array': { ...valid, presets: Array(5).fill(null) },
    'invalid presets short': { ...valid, presets: valid.presets.slice(0, 3) },
    'invalid activeBattle': { ...valid, activeBattle: { status: 'ongoing' } },
    'invalid stats null': { ...valid, stats: null },
    'invalid ownedCards empty': { ...valid, ownedCards: {} },
    'invalid realm out of range': { ...valid, realm: 12 },
    'invalid pendingReward': { ...valid, pendingReward: { choices: [] } },
    'invalid reincarnation': { ...valid, reincarnation: { stage: 9 } },
    'invalid settings': { ...valid, settings: null },
  }

  for (const [label, payload] of Object.entries(malformedCases)) {
    const res = validateV4Save(payload)
    assert.equal(res.valid, false, `Expected validateV4Save to reject: ${label}`)
    const preview = previewImportJson(JSON.stringify(payload))
    assert.equal(preview.valid, false, `Expected previewImportJson to reject: ${label}`)
  }
})

test('WF-002: rerollVictoryOpportunities does not increment or contaminate winsSinceKuangShi', () => {
  const save = makeFreshSave()
  save.daoYuan = 5
  save.winsSinceKuangShi = 23
  const choices = generateOpportunityChoices(save, '平庸', new SeededRNG('wf002-init'), false, false)
  save.pendingReward = {
    settlementId: 'b-wf002',
    enemyName: '散修甲',
    enemyQuality: '平庸',
    enemyRealm: 1,
    enemyLayer: 1,
    battleMode: 'spar',
    cultivationGained: 10,
    daoExpGained: 0,
    spiritStonesGained: 10,
    daoYuanGained: 0,
    cardExpGains: [],
    realmLeveledUp: false,
    hiddenEventsTriggered: [],
    choices,
    rerolled: false,
    claimed: false,
  }

  const r1 = rerollVictoryOpportunities(save)
  assert.equal(r1.ok, true)
  assert.equal(save.winsSinceKuangShi, 23, 'Reroll must not mutate winsSinceKuangShi')
  assert.equal(save.daoYuan, 3, 'Reroll must cost 2 daoYuan (REROLL_OPP_DAO_YUAN_COST)')

  // Verify 30th victory pity boundary only triggers on real victory generation (updatePity=true)
  save.winsSinceKuangShi = 30
  if (save.pendingReward) save.pendingReward.rerolled = false
  const r2 = rerollVictoryOpportunities(save)
  assert.equal(r2.ok, true)
  assert.equal(save.winsSinceKuangShi, 30, 'Reroll at 30 must stay 30 without resetting pity')

  const realVictoryChoices = generateOpportunityChoices(save, '平庸', new SeededRNG('wf002-real'), false, true)
  assert.equal(
    realVictoryChoices.some(c => c.quality === '旷世' || c.quality === '天命'),
    true,
    'Real victory at pity >= 30 must guarantee 旷世/天命',
  )
  assert.equal(save.winsSinceKuangShi, 0, 'Real victory pity trigger resets counter to 0')
})

test('WF-003: 万法随心 designateWanfaCard respects law, pool, dedupe, hand cap & round reset', () => {
  const save = makeFreshSave('card_01')
  const preset = getActivePreset(save)
  const targetAux = preset.enabledAuxIds[3]
  assert.ok(targetAux)

  // Without 万法随心 active, designation must be rejected
  const bNoLaw = initBattle({
    battleId: 'b-no-law',
    mode: 'spar',
    isLethal: false,
    seed: 'wf003-nolaw',
    playerRealm: 3,
    playerLayer: 1,
    manualId: preset.manualId,
    equipmentId: preset.equipmentId,
    useBodyAsWeapon: preset.useBodyAsWeapon,
    moveId: preset.moveId,
    treasureIds: preset.treasureIds,
    natalAuxIds: preset.natalAuxIds,
    natalTreasureId: preset.natalTreasureId,
    enabledAuxIds: preset.enabledAuxIds,
    cards: save.ownedCards,
    enemyTemplateId: 'enemy_01',
    enemyQuality: '普通',
    enemyRealm: 3,
    enemyLayer: 1,
  })
  const noLawRes = designateWanfaCard(bNoLaw, targetAux)
  assert.equal(noLawRes.ok, false)

  // With 万法随心 active
  const bLaw = initBattle({
    battleId: 'b-law',
    mode: 'spar',
    isLethal: false,
    seed: 'wf003-law',
    playerRealm: 3,
    playerLayer: 1,
    manualId: preset.manualId,
    equipmentId: preset.equipmentId,
    useBodyAsWeapon: preset.useBodyAsWeapon,
    moveId: preset.moveId,
    treasureIds: preset.treasureIds,
    natalAuxIds: preset.natalAuxIds,
    natalTreasureId: preset.natalTreasureId,
    enabledAuxIds: preset.enabledAuxIds,
    cards: save.ownedCards,
    enemyTemplateId: 'enemy_01',
    enemyQuality: '普通',
    enemyRealm: 3,
    enemyLayer: 1,
    activeDaoLaw: '万法随心',
  })

  // Disabled / non-pool card must be rejected
  const badRes = designateWanfaCard(bLaw, 'card_48')
  assert.equal(badRes.ok, false)

  // Valid enabled aux card succeeds once per round and appears in hand without exceeding hand size
  const initialHandLen = bLaw.hand.length
  const okRes = designateWanfaCard(bLaw, targetAux)
  assert.equal(okRes.ok, true)
  assert.equal(bLaw.hand.some(h => h.cardId === targetAux && !h.isMirror), true)
  assert.ok(bLaw.hand.length <= Math.max(initialHandLen, bLaw.flags.currentRoundHandSize))
  assert.equal(bLaw.flags.wanfaUsedThisRound, true)

  // Second attempt in same round is rejected
  const secondRes = designateWanfaCard(bLaw, preset.enabledAuxIds[4])
  assert.equal(secondRes.ok, false)

  // After executing a strike and advancing round, wanfaUsedThisRound resets
  const playable = bLaw.hand.find(h => !h.locked)
  assert.ok(playable)
  executeStrike(bLaw, [playable.uid])
  if (bLaw.status === 'ongoing') {
    assert.equal(bLaw.flags.wanfaUsedThisRound, false)
  }
})

test('WF-004: respecFullCardMap supports mixed per-tier A/B/C and preserves level/exp/locked tiers', () => {
  const save = makeFreshSave('card_01')
  save.daoYuan = 20
  const card = save.ownedCards.card_01
  card.grade = 4 // 天品 => xuan, di, tian unlocked; sheng, xian locked!
  card.level = 42
  card.exp = 135
  card.evolutions = { xuan: 'A', di: 'A', tian: 'A' }

  const res = respecFullCardMap(
    save,
    'card_01',
    { xuan: 'B', di: 'C', tian: 'A', sheng: 'B', xian: 'C' },
    false,
  )
  assert.equal(res.ok, true)
  assert.equal(save.daoYuan, 10, 'Paid full respec costs 10 daoYuan')
  assert.equal(card.level, 42, 'Level must be preserved')
  assert.equal(card.exp, 135, 'Exp must be preserved')
  assert.equal(card.grade, 4, 'Grade must be preserved')
  assert.equal(card.evolutions.xuan, 'B')
  assert.equal(card.evolutions.di, 'C')
  assert.equal(card.evolutions.tian, 'A')
  assert.equal(card.evolutions.sheng, undefined, 'Locked tier sheng must remain unset')
  assert.equal(card.evolutions.xian, undefined, 'Locked tier xian must remain unset')
})

test('WF-005: 天骄盛会 supports inter-stage preset adjustment and grants single exclusive reward on stage 3', () => {
  const save = makeFreshSave('card_01')
  // Boost player power so all 3 tournament stages are cleanly winnable
  for (const c of Object.values(save.ownedCards)) {
    c.level = 30
    c.grade = 2
    c.evolutions = { xuan: 'A' }
  }
  applyOpportunityReward(save, '天骄盛会')
  assert.equal(save.pendingEvent?.name, '天骄盛会')

  const cultBefore = save.cultivation
  const stonesBefore = save.spiritStones
  const yuanBefore = save.daoYuan
  let finalMsg = ''

  for (let stage = 1; stage <= 3; stage++) {
    // Verify player can switch presets / adjust loadout between stages!
    const targetPreset = ((stage - 1) % 5) + 1
    assert.equal(switchPreset(save, targetPreset), true)
    assert.equal(save.activePresetId, targetPreset)

    const branchRes = resolveEventBranch(save, 0, false)
    assert.ok(Boolean(branchRes.startedBattle), `Stage ${stage} should start battle`)
    assert.ok(save.activeBattle)
    // Force quick clean victory via real settle path
    save.activeBattle.enemy.hp = 0
    save.activeBattle.status = 'victory'
    const settle = settleFinishedBattle(save)
    assert.equal(save.pendingReward, null, `Stage ${stage} must not emit normal 3-choice reward`)
    if (stage < 3) {
      assert.equal(save.pendingEvent?.name, '天骄盛会')
      assert.equal(save.pendingEvent?.stage, stage + 1)
      // No premature exclusive reward before stage 3 completes
      assert.equal(save.daoYuan, yuanBefore)
    } else {
      assert.equal(save.pendingEvent, null, 'Tournament ends after stage 3')
      assert.equal(settle.kind, 'event_done')
      finalMsg = settle.message
    }
  }

  // Exclusive tournament reward granted once after clearing all 3 stages
  assert.ok(finalMsg.includes('奇遇得胜'), `Expected exclusive event victory message, got: ${finalMsg}`)
  const gotAnyExclusiveReward =
    save.daoYuan > yuanBefore ||
    save.spiritStones > stonesBefore ||
    save.cultivation > cultBefore ||
    save.pendingPicker !== null ||
    save.zaoHuaSlots.length > 0 ||
    save.daoLawSlot !== null
  assert.equal(gotAnyExclusiveReward, true, 'Stage 3 must apply exclusive tournament reward')
})

test('WF-007: high-index Endless HP & Dao Level P remain finite, strictly monotonic, and cleanly formatted', () => {
  const hp1000 = getEndlessEnemyMaxHp(1000)
  const hp19999 = getEndlessEnemyMaxHp(19999)
  const hp20000 = getEndlessEnemyMaxHp(20000)
  assert.ok(Number.isFinite(hp1000) && hp1000 > 0)
  assert.ok(Number.isFinite(hp19999) && Number.isFinite(hp20000))
  assert.ok(hp20000 > hp19999, 'Endless HP must be strictly increasing at floor 20,000')

  const p99999 = getPlayerBaseP(9, 9, true, 99999)
  const p100000 = getPlayerBaseP(9, 9, true, 100000)
  assert.ok(Number.isFinite(p99999) && Number.isFinite(p100000))
  assert.ok(p100000 > p99999, 'Ascended player P must be strictly increasing at DaoLv 100,000')

  const fmtHp = formatCompactNumber(hp20000)
  const fmtP = formatExactNumber(p100000)
  assert.notEqual(fmtHp, '0')
  assert.ok(!fmtHp.includes('Infinity') && !fmtHp.includes('NaN'))
  assert.ok(!fmtP.includes('Infinity') && !fmtP.includes('NaN'))
  assert.equal(formatCompactNumber(Number.POSITIVE_INFINITY), '极境∞')
})

test('WF-009: Destiny cosmetics unlock, equip, deduplicate, and give zero combat bonus', () => {
  const save = makeFreshSave('card_01', 'wf009-cosmetic')
  const preset = getActivePreset(save)

  // Baseline strike damage before cosmetics
  const b1 = initBattle({
    battleId: 'b-cos-1',
    mode: 'spar',
    isLethal: false,
    seed: 'wf009-same-seed',
    playerRealm: 2,
    playerLayer: 3,
    manualId: preset.manualId,
    equipmentId: preset.equipmentId,
    useBodyAsWeapon: preset.useBodyAsWeapon,
    moveId: preset.moveId,
    treasureIds: preset.treasureIds,
    natalAuxIds: preset.natalAuxIds,
    natalTreasureId: preset.natalTreasureId,
    enabledAuxIds: preset.enabledAuxIds,
    cards: save.ownedCards,
    enemyTemplateId: 'enemy_01',
    enemyQuality: '普通',
    enemyRealm: 2,
    enemyLayer: 3,
  })
  const dmgBefore = executeStrike(b1, [b1.hand[0].uid]).log.totalDamage

  // Unlock both cosmetics twice to verify deduplication & auto-equip
  applyOpportunityReward(save, '紫霄仙光')
  applyOpportunityReward(save, '紫霄仙光')
  applyOpportunityReward(save, '仙缘照影')
  applyOpportunityReward(save, '仙缘照影')

  assert.deepEqual(save.unlockedEffects, ['紫霄仙光'])
  assert.deepEqual(save.unlockedCardBacks, ['仙缘照影'])
  assert.equal(save.equippedEffect, '紫霄仙光')
  assert.equal(save.equippedCardBack, '仙缘照影')

  // Exact same battle after cosmetics must deal byte-identical damage
  const b2 = initBattle({
    battleId: 'b-cos-2',
    mode: 'spar',
    isLethal: false,
    seed: 'wf009-same-seed',
    playerRealm: 2,
    playerLayer: 3,
    manualId: preset.manualId,
    equipmentId: preset.equipmentId,
    useBodyAsWeapon: preset.useBodyAsWeapon,
    moveId: preset.moveId,
    treasureIds: preset.treasureIds,
    natalAuxIds: preset.natalAuxIds,
    natalTreasureId: preset.natalTreasureId,
    enabledAuxIds: preset.enabledAuxIds,
    cards: save.ownedCards,
    enemyTemplateId: 'enemy_01',
    enemyQuality: '普通',
    enemyRealm: 2,
    enemyLayer: 3,
  })
  const dmgAfter = executeStrike(b2, [b2.hand[0].uid]).log.totalDamage
  assert.equal(dmgAfter, dmgBefore, 'Destiny cosmetics must grant zero combat stats')
})

test('WF-011: Realm 1-8 breakthrough trials match frozen 天骄 quality and getBreakthroughTrialConfig', () => {
  for (let r = 1; r <= 8; r++) {
    const realm = r as RealmIndex
    const save = makeFreshSave('card_01', `wf011-r${r}`)
    save.realm = realm
    save.layer = 9
    save.cultivation = getRequiredCultivation(realm, 9)

    const previewCfg = getBreakthroughTrialConfig(realm, 1)
    const battle = startBreakthroughBattle(save)
    assert.equal(previewCfg.quality, '天骄', `Realm ${r} preview must be 天骄`)
    assert.equal(battle.enemy.quality, '天骄', `Realm ${r} trial battle must be 天骄`)
    assert.equal(battle.enemy.realm, realm)
    assert.equal(battle.enemy.layer, 9)
    assert.equal(battle.enemy.templateId, previewCfg.templateId)
    assert.equal(battle.enemy.maxHp, previewCfg.hp)
    assert.deepEqual(battle.enemy.traits, previewCfg.traits)
  }

  // Also ensure saveRevision initializes cleanly for WF-010 optimistic locking
  const s = makeFreshSave()
  assert.equal(s.saveRevision, 1)
  const cand = s.enemyCandidates[0]
  startCandidateBattle(s, cand.candidateId)
  assert.ok(s.activeBattle)
})

test('WF-010: saveToSlot optimistic revision lock prevents stale Tab B from clobbering Tab A', async () => {
  await deleteSlotSave(2)
  const initial = createNewPlayerSave({
    slotId: 2,
    name: '双页测试',
    starterManualId: 'card_01',
    seed: 'wf010-sync',
  })
  const initRes = await saveToSlot(initial, undefined, { forceOverwrite: true })
  assert.equal(initRes.ok, true)

  // Both Tab A and Tab B load the exact same snapshot (revision = 2)
  const tabA = await loadFromSlot(2)
  const tabB = await loadFromSlot(2)
  assert.ok(tabA && tabB)
  assert.equal(tabA.saveRevision, tabB.saveRevision)

  // Tab A renames Preset 1 to "标签A配置" and commits
  assert.equal(renamePreset(tabA, 1, '标签A配置'), true)
  const resA = await saveToSlot(tabA)
  assert.equal(resA.ok, true)

  // Tab B (holding stale revision) tries to commit a conflicting rename "标签B覆盖"
  assert.equal(renamePreset(tabB, 1, '标签B覆盖'), true)
  const resB = await saveToSlot(tabB)
  assert.equal(resB.ok, false, 'Stale Tab B write must be rejected with conflict')
  if (!resB.ok) {
    assert.equal(resB.conflict, true)
    assert.equal(resB.latest.presets[0].name, '标签A配置')
  }

  // Persisted slot 2 MUST still hold Tab A's committed rename!
  const reloaded = await loadFromSlot(2)
  assert.equal(reloaded?.presets[0].name, '标签A配置')

  // Independent slot 3 writes must NOT conflict
  await deleteSlotSave(3)
  const slot3 = createNewPlayerSave({
    slotId: 3,
    name: '独立槽位3',
    starterManualId: 'card_02',
    seed: 'wf010-slot3',
  })
  const res3 = await saveToSlot(slot3, undefined, { forceOverwrite: true })
  assert.equal(res3.ok, true)
  await deleteSlotSave(2)
  await deleteSlotSave(3)
})
