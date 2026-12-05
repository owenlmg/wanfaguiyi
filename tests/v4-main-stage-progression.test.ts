import assert from 'node:assert/strict'
import test from 'node:test'
import { executeStrike } from '../src/engine/combat'
import {
  MAIN_STAGE_CONFIG,
  canStartRealmBreakthrough,
  claimOpportunityChoice,
  closeReincarnationSummary,
  createNewPlayerSave,
  ensureMainStage,
  finalizeReincarnation,
  generateNextMainStageEnemy,
  getNextMainStageEncounter,
  getRequiredCultivation,
  settleFinishedBattle,
  skipReincarnation,
  startNextMainStageBattle,
  startReincarnationStage,
  switchPreset,
} from '../src/engine/progression'
import { validateV4Save } from '../src/engine/storage'
import type { PlayerSaveState } from '../src/engine/types'

function finishActiveBattle(save: PlayerSaveState, outcome: 'victory' | 'defeat') {
  const b = save.activeBattle
  assert.ok(b, 'Expected activeBattle to exist')
  if (outcome === 'victory') {
    b.enemy.hp = 1
    b.enemy.shield = 0
    executeStrike(b, [b.hand[0].uid])
    assert.equal(b.status, 'victory', 'Expected strike against 1 HP enemy to win')
  } else {
    // Exhaust remaining attacks without killing enemy (raise HP so strike cannot kill)
    b.enemy.hp = Math.max(b.enemy.hp, 9999999)
    b.enemy.maxHp = Math.max(b.enemy.maxHp, 9999999)
    while (b.status === 'ongoing') {
      executeStrike(b, [b.hand[0].uid])
    }
    assert.equal(b.status, 'defeat', 'Expected exhausting attacks without killing enemy to lose')
  }
  return settleFinishedBattle(save)
}

test('Mainstage Case 1: Fixed next opponent stays locked across refresh/preset-switch and normal defeat retry does NOT advance count', () => {
  const save = createNewPlayerSave({ slotId: 1, name: '逐关测试', seed: 'mainstage-case1-seed' })
  const initial = getNextMainStageEncounter(save)

  assert.equal(initial.kind, 'normal')
  assert.equal(initial.isLethal, false)
  assert.equal(initial.stageNumber, 1)
  assert.equal(initial.normalWinsSinceLethal, 0)
  assert.equal(initial.lethalInterval, MAIN_STAGE_CONFIG.normalWinsPerLethal)
  assert.equal(save.enemyCandidates.length, 1)

  // Switching preset / re-reading / simulating reload (JSON clone + ensureMainStage) MUST NOT change opponent
  switchPreset(save, 2)
  const reloaded: PlayerSaveState = JSON.parse(JSON.stringify(save))
  ensureMainStage(reloaded)
  const afterReload = getNextMainStageEncounter(reloaded)
  assert.equal(afterReload.candidateId, initial.candidateId)
  assert.equal(afterReload.templateId, initial.templateId)
  assert.equal(afterReload.maxHp, initial.maxHp)

  // Lose a normal battle twice -> stays on the exact same locked opponent, count stays 0, NO reincarnation
  for (let attempt = 1; attempt <= 2; attempt++) {
    const battle = startNextMainStageBattle(reloaded)
    assert.equal(battle.enemy.templateId, initial.templateId)
    assert.equal(battle.isLethal, false)
    const res = finishActiveBattle(reloaded, 'defeat')
    assert.equal(res.kind, 'defeat')
    assert.equal(reloaded.reincarnation, null, 'Normal defeat must never enter reincarnation')

    const retry = getNextMainStageEncounter(reloaded)
    assert.equal(retry.candidateId, initial.candidateId, `Attempt ${attempt}: opponent must remain identical`)
    assert.equal(retry.templateId, initial.templateId)
    assert.equal(retry.stageNumber, 1, 'Normal defeat must stay on stage 1')
    assert.equal(retry.normalWinsSinceLethal, 0, 'Cannot farm normal defeats to advance lethal counter')
    assert.equal(retry.isLethal, false)
  }
})

test('Mainstage Case 2 & 3: After 5 normal victories the 6th stage is a periodic lethal battle (configurable), and losing it enters Reincarnation', () => {
  const save = createNewPlayerSave({ slotId: 1, name: '五胜死战', seed: 'mainstage-case2-seed' })
  assert.equal(save.mainStage?.lethalInterval, 5)

  for (let w = 1; w <= 5; w++) {
    const enc = getNextMainStageEncounter(save)
    assert.equal(enc.kind, 'normal', `Fight ${w} must be normal`)
    assert.equal(enc.isLethal, false)
    assert.equal(enc.stageNumber, w)

    startNextMainStageBattle(save)
    const res = finishActiveBattle(save, 'victory')
    assert.equal(res.kind, 'victory')
    // Victory 3-choice opportunities remain preserved
    assert.equal(save.pendingReward?.choices.length, 3, 'Must preserve 3-choice victory opportunities')
    const safeOpp = save.pendingReward!.choices.find(c => c.category !== '修行奇遇') ?? save.pendingReward!.choices[0]
    claimOpportunityChoice(save, safeOpp.name)
    save.pendingEvent = null
    save.pendingPicker = null
  }

  // Right after 5th normal victory -> Stage 6 MUST be a periodic lethal forecast!
  const lethalEnc = getNextMainStageEncounter(save)
  assert.equal(lethalEnc.kind, 'periodic_lethal')
  assert.equal(lethalEnc.isLethal, true)
  assert.equal(lethalEnc.stageNumber, 6)
  assert.equal(lethalEnc.normalWinsSinceLethal, 5)

  // Configurable interval check (e.g. interval = 3)
  const custom = createNewPlayerSave({ slotId: 2, name: '三胜配置', seed: 'mainstage-custom3', lethalInterval: 3 })
  for (let w = 1; w <= 3; w++) {
    assert.equal(getNextMainStageEncounter(custom).isLethal, false)
    startNextMainStageBattle(custom)
    finishActiveBattle(custom, 'victory')
    custom.pendingReward = null
  }
  assert.equal(getNextMainStageEncounter(custom).kind, 'periodic_lethal')
  assert.equal(getNextMainStageEncounter(custom).isLethal, true)

  // Case 3a: Losing periodic lethal WITHOUT death protection enters Three-Life Reincarnation
  save.protectSlot = null
  const lethalBattle = startNextMainStageBattle(save)
  assert.equal(lethalBattle.isLethal, true)
  assert.equal(lethalBattle.enemy.templateId, lethalEnc.templateId)
  const lossRes = finishActiveBattle(save, 'defeat')
  assert.equal(lossRes.kind, 'defeat')
  assert.ok(save.reincarnation?.active, 'Periodic lethal defeat must enter Three-Life Reincarnation')
  assert.equal(save.reincarnation?.stage, 1)

  // Case 3b: Losing periodic lethal WITH 金蝉脱壳 triggers existing protection cleanly without reincarnation
  const protectedSave = JSON.parse(JSON.stringify(custom)) as PlayerSaveState
  protectedSave.protectSlot = {
    id: 'opp_61',
    name: '金蝉脱壳',
    category: '逆命机缘',
    quality: '珍稀',
    remainingBattles: -1,
  }
  startNextMainStageBattle(protectedSave)
  const protLoss = finishActiveBattle(protectedSave, 'defeat')
  assert.equal(protLoss.kind, 'defeat')
  assert.equal(protectedSave.reincarnation, null, '金蝉脱壳 must prevent reincarnation')
  assert.equal(protectedSave.protectSlot, null, '金蝉脱壳 must be consumed')
})

test('Mainstage Case 4: Breakthrough trial colliding with periodic lethal on the same stage triggers ONLY ONE lethal fight', () => {
  const save = createNewPlayerSave({ slotId: 1, name: '撞关突破', seed: 'mainstage-case4-seed' })
  // Put player at 炼气九层 just 1 point shy of breakthrough, with 4 normal wins already accumulated
  const req9 = getRequiredCultivation(1, 9)
  save.realm = 1
  save.layer = 9
  save.cultivation = Math.max(0, req9 - 10)
  save.mainStage!.stageNumber = 5
  save.mainStage!.normalWinsSinceLethal = 4

  assert.equal(canStartRealmBreakthrough(save).can, false)
  assert.equal(getNextMainStageEncounter(save).kind, 'normal')

  // Win the 5th normal battle -> BOTH normalWinsSinceLethal === 5 AND canStartRealmBreakthrough === true!
  startNextMainStageBattle(save)
  finishActiveBattle(save, 'victory')
  save.pendingReward = null

  assert.equal(save.mainStage?.normalWinsSinceLethal, 5, 'Periodic lethal counter reached 5')
  assert.equal(canStartRealmBreakthrough(save).can, true, 'Breakthrough trial also became ready on the same stage')

  // Next encounter MUST be the Breakthrough Trial REPLACING the periodic lethal fight
  const collidingEnc = getNextMainStageEncounter(save)
  assert.equal(collidingEnc.kind, 'breakthrough')
  assert.equal(collidingEnc.isLethal, true)
  assert.equal(collidingEnc.replacesPeriodicLethal, true)

  // Start & WIN the Breakthrough Trial -> advances to 筑基一层 AND resets normalWinsSinceLethal to 0 (NO second lethal fight!)
  const btBattle = startNextMainStageBattle(save)
  assert.equal(btBattle.mode, 'breakthrough')
  assert.equal(btBattle.isLethal, true)
  finishActiveBattle(save, 'victory')
  save.pendingReward = null

  assert.equal(save.realm, 2, 'Breakthrough victory must promote player to 筑基期')
  assert.equal(save.layer, 1)
  const afterBt = getNextMainStageEncounter(save)
  assert.equal(afterBt.kind, 'normal', 'Must NOT trigger a second periodic lethal fight right after breakthrough!')
  assert.equal(afterBt.isLethal, false)
  assert.equal(afterBt.normalWinsSinceLethal, 0)
})

test('Mainstage Case 5: Old V4 save without mainStage validates cleanly and migrates in-place without forcing restart', () => {
  const modern = createNewPlayerSave({ slotId: 3, name: '老档道友', seed: 'legacy-v4-compat' })
  modern.realm = 2
  modern.layer = 4
  modern.spiritStones = 888
  modern.daoYuan = 7
  modern.stats.totalWins = 12

  // Strip mainStage to simulate an older V4 save exported before this change
  const oldV4Save = JSON.parse(JSON.stringify(modern)) as Record<string, unknown>
  delete oldV4Save.mainStage

  const preview = validateV4Save(oldV4Save)
  assert.equal(preview.valid, true, `Old V4 save must still validate cleanly: ${preview.error ?? ''}`)

  const migrated = preview.save!
  ensureMainStage(migrated)
  assert.equal(migrated.realm, 2)
  assert.equal(migrated.layer, 4)
  assert.equal(migrated.spiritStones, 888)
  assert.equal(migrated.daoYuan, 7)
  assert.ok(migrated.mainStage?.lockedEnemy, 'Migrated save must immediately have a locked next opponent')
  assert.equal(migrated.mainStage?.lethalInterval, MAIN_STAGE_CONFIG.normalWinsPerLethal)
  assert.equal(migrated.enemyCandidates.length, 1)

  const enc = getNextMainStageEncounter(migrated)
  assert.equal(enc.kind, 'normal')
  assert.equal(enc.isLethal, false)
})

function prepareLethalStageSave(seed: string, realm: 1 | 2, layer: number) {
  const save = createNewPlayerSave({ slotId: 1, name: '轮回降级测', seed })
  save.realm = realm
  save.layer = layer
  save.cultivation = Math.round(getRequiredCultivation(realm, layer) * 0.4)
  save.protectSlot = null
  const ms = ensureMainStage(save)
  ms.stageNumber = 6
  ms.normalWinsSinceLethal = ms.lethalInterval
  ms.lockedEnemy = generateNextMainStageEnemy(save, true)
  save.enemyCandidates = [ms.lockedEnemy]
  return save
}

test('Reincarnation Downgrade Case 1: Failing all 3 reincarnation stages downgrades layer 4->3, syncs mainStage & actual battle opponent, and re-triggers lethal normally after climbing back', () => {
  const save = prepareLethalStageSave('reinc-fail-layer4', 1, 4)
  const lethalBefore = getNextMainStageEncounter(save)
  assert.equal(lethalBefore.kind, 'periodic_lethal')
  assert.equal(lethalBefore.isLethal, true)

  // Lose the lethal fight at 炼气四层
  startNextMainStageBattle(save)
  finishActiveBattle(save, 'defeat')
  assert.ok(save.reincarnation?.active)
  assert.equal(save.reincarnation?.deathLayer, 4)

  // Lose all 3 reincarnation trials -> finalizeReincarnation runs automatically on stage 3
  for (let s = 1; s <= 3; s++) {
    startReincarnationStage(save)
    finishActiveBattle(save, 'defeat')
  }
  assert.equal(save.reincarnation?.summaryApplied, true)
  assert.equal(save.realm, 1)
  assert.equal(save.layer, 3, '0-win reincarnation must downgrade from 炼气四层 to 炼气三层')
  assert.equal(save.activeBattle, null, 'No stale unfinished battle may remain after settlement')

  // Idempotency guard: re-calling finalizeReincarnation / skipReincarnation MUST NOT double-downgrade
  finalizeReincarnation(save)
  skipReincarnation(save)
  assert.equal(save.layer, 3, 'Repeated settlement calls must not drop layer twice')

  closeReincarnationSummary(save)
  assert.equal(save.reincarnation, null)

  // Next encounter on 问道页 MUST be a 炼气三层 normal opponent (NOT the old 炼气四层 lethal enemy!)
  const afterEnc = getNextMainStageEncounter(save)
  assert.equal(afterEnc.kind, 'normal')
  assert.equal(afterEnc.isLethal, false)
  assert.equal(afterEnc.realm, 1)
  assert.equal(afterEnc.layer, 3)
  assert.equal(afterEnc.normalWinsSinceLethal, 0)
  assert.notEqual(afterEnc.candidateId, lethalBefore.candidateId)

  // Actually launch battle -> real battle opponent MUST match 问道页 encounter identically!
  const realBattle = startNextMainStageBattle(save)
  assert.equal(realBattle.enemy.templateId, afterEnc.templateId)
  assert.equal(realBattle.enemy.name, afterEnc.name)
  assert.equal(realBattle.enemy.realm, 1)
  assert.equal(realBattle.enemy.layer, 3)
  assert.equal(realBattle.isLethal, false)

  // Climb back to 炼气四层 and complete 5 normal wins -> periodic lethal triggers normally again
  finishActiveBattle(save, 'victory')
  save.pendingReward = null
  save.layer = 4
  for (let w = 2; w <= 5; w++) {
    startNextMainStageBattle(save)
    finishActiveBattle(save, 'victory')
    save.pendingReward = null
  }
  const retriggeredLethal = getNextMainStageEncounter(save)
  assert.equal(retriggeredLethal.kind, 'periodic_lethal')
  assert.equal(retriggeredLethal.isLethal, true)
})

test('Reincarnation Downgrade Case 2 & 3: Abandoning reincarnation uses the exact same settlement, survives reload without re-downgrade, and matches battle opponent', () => {
  const save = prepareLethalStageSave('reinc-skip-reload', 1, 4)
  const lethalBefore = getNextMainStageEncounter(save)
  assert.equal(lethalBefore.isLethal, true)

  startNextMainStageBattle(save)
  finishActiveBattle(save, 'defeat')
  assert.ok(save.reincarnation?.active)

  // Actively abandon reincarnation -> unified finalizeReincarnation funnel
  skipReincarnation(save)
  assert.equal(save.reincarnation?.summaryApplied, true)
  assert.equal(save.layer, 3)

  // Repeat skip MUST be idempotent
  skipReincarnation(save)
  assert.equal(save.layer, 3)

  closeReincarnationSummary(save)
  const encBeforeReload = getNextMainStageEncounter(save)
  assert.equal(encBeforeReload.kind, 'normal')
  assert.equal(encBeforeReload.realm, 1)
  assert.equal(encBeforeReload.layer, 3)
  assert.notEqual(encBeforeReload.candidateId, lethalBefore.candidateId)

  // Simulate full browser reload / save serialization & validation
  const raw = JSON.parse(JSON.stringify(save))
  const validated = validateV4Save(raw)
  assert.equal(validated.valid, true, validated.error)
  const reloaded = validated.save!
  ensureMainStage(reloaded)

  assert.equal(reloaded.layer, 3, 'Reload must preserve downgraded layer without re-downgrading')
  const encAfterReload = getNextMainStageEncounter(reloaded)
  assert.equal(encAfterReload.candidateId, encBeforeReload.candidateId)
  assert.equal(encAfterReload.templateId, encBeforeReload.templateId)
  assert.equal(encAfterReload.realm, 1)
  assert.equal(encAfterReload.layer, 3)

  // Start real battle after reload -> matches preview identically
  const realBattle = startNextMainStageBattle(reloaded)
  assert.equal(realBattle.enemy.templateId, encAfterReload.templateId)
  assert.equal(realBattle.enemy.name, encAfterReload.name)
  assert.equal(realBattle.enemy.realm, 1)
  assert.equal(realBattle.enemy.layer, 3)
  assert.equal(realBattle.isLethal, false)
})

test('Reincarnation Downgrade Case 4 (Realm Protection): Layer 1 lethal loss stays at Layer 1 with 0 cultivation and matches Layer 1 normal opponent without extra realm drop', () => {
  const save = prepareLethalStageSave('reinc-realm-protect', 2, 1) // 筑基一层
  const lethalBefore = getNextMainStageEncounter(save)
  assert.equal(lethalBefore.isLethal, true)

  startNextMainStageBattle(save)
  finishActiveBattle(save, 'defeat')
  skipReincarnation(save)
  closeReincarnationSummary(save)

  // Realm protection keeps player at 筑基一层 with 0 cultivation (NEVER drops to 炼气九层!)
  assert.equal(save.realm, 2)
  assert.equal(save.layer, 1)
  assert.equal(save.cultivation, 0)

  const enc = getNextMainStageEncounter(save)
  assert.equal(enc.kind, 'normal')
  assert.equal(enc.isLethal, false)
  assert.equal(enc.realm, 2)
  assert.equal(enc.layer, 1)
  assert.notEqual(enc.candidateId, lethalBefore.candidateId)

  const realBattle = startNextMainStageBattle(save)
  assert.equal(realBattle.enemy.templateId, enc.templateId)
  assert.equal(realBattle.enemy.realm, 2)
  assert.equal(realBattle.enemy.layer, 1)
  assert.equal(realBattle.isLethal, false)
})
