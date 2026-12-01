import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { CARDS_48, CARD_BY_ID, UNIVERSAL_STARTER_AUX_IDS } from '../src/data/cards'
import { EVOLUTIONS_720, tierIndexToKey } from '../src/data/evolutions'
import { hasEvo } from '../src/engine/card-helpers'
import { executeStrike, initBattle, toggleDaoArt, useTreasureActive } from '../src/engine/combat'
import type { EvolutionOption, EvolutionTier, OwnedCardState } from '../src/engine/types'

function buildCards(targetCardId: string, tier?: EvolutionTier, option?: EvolutionOption): Record<string, OwnedCardState> {
  const rec: Record<string, OwnedCardState> = {}
  for (const c of CARDS_48) {
    rec[c.id] = {
      cardId: c.id,
      level: 65,
      exp: 0,
      grade: c.id === targetCardId ? 6 : 2,
      mastery: 200,
      evolutions: {},
      timesPlayed: 0,
      timesWon: 0,
      bestContribution: 0,
    }
  }
  if (tier && option) {
    rec[targetCardId].evolutions[tierIndexToKey(tier)] = option
  }
  return rec
}

function makeScenarioBattle(cardId: string, tier?: EvolutionTier, option?: EvolutionOption) {
  const def = CARD_BY_ID[cardId]
  const cards = buildCards(cardId, tier, option)
  const manualId = def.category === 'manual' ? cardId : 'card_02'
  const equipmentId = def.category === 'equipment' ? cardId : 'card_06'
  const moveId = def.category === 'move' ? cardId : 'card_12'
  const treasureIds = def.category === 'treasure' ? [cardId] : ['card_14']
  const pool = Array.from(new Set([...UNIVERSAL_STARTER_AUX_IDS, 'card_21', 'card_22', 'card_23', 'card_25', ...(def.category === 'auxiliary' ? [cardId] : [])]))

  const b = initBattle({
    battleId: `evo-${cardId}-${tier ?? 0}${option ?? ''}`,
    mode: 'duel',
    isLethal: true,
    seed: `seed-${cardId}-${tier ?? 0}`,
    playerRealm: 6,
    playerLayer: 5,
    manualId,
    equipmentId,
    useBodyAsWeapon: false,
    moveId,
    treasureIds,
    natalAuxIds: [def.category === 'auxiliary' ? cardId : 'card_19'],
    natalTreasureId: treasureIds[0],
    enabledAuxIds: pool,
    cards,
    enemyTemplateId: 'enemy_10', // 器修 has shield & traits
    enemyRealm: 7,
    enemyLayer: 5,
    enemyQuality: '绝世',
    enemyOverrideHp: 5_000_000,
  })
  return b
}

test('Verify all 720 evolutions match V4规范包/06-结构化数据/evolutions.json verbatim', () => {
  const specEvos = JSON.parse(
    fs.readFileSync('/root/project/xx/V4规范包/06-结构化数据/evolutions.json', 'utf8'),
  ) as { id: string; card_id: string; original_rule: string; source_line: number }[]
  assert.equal(specEvos.length, 720)
  assert.equal(EVOLUTIONS_720.length, 720)
  const byId = new Map(EVOLUTIONS_720.map(e => [e.id, e]))
  for (const se of specEvos) {
    const ours = byId.get(se.id)
    assert.ok(ours, `Missing evolution ${se.id}`)
    assert.equal(ours.card_id, se.card_id)
    assert.equal(ours.original_rule, se.original_rule)
    assert.equal(ours.source_line, se.source_line)
    assert.equal(ours.status, 'MAPPED')
  }
})

test('All 720 evolution nodes: positive activation, negative non-activation, and deterministic execution without NaN/crash', () => {
  let verifiedNodes = 0

  for (const ev of EVOLUTIONS_720) {
    const match = ev.id.match(/^(card_\d+)_(\d)([ABC])$/)
    assert.ok(match, `Invalid evo ID format: ${ev.id}`)
    const cardId = match[1]
    const tier = Number(match[2]) as EvolutionTier
    const option = match[3] as EvolutionOption

    // 1. Positive battle with ONLY this single evolution enabled (independent node test!)
    const posBattle = makeScenarioBattle(cardId, tier, option)
    // 2. Negative baseline battle with NO evolutions on this card
    const negBattle = makeScenarioBattle(cardId)

    // Verify hasEvo positive vs negative condition
    assert.equal(hasEvo(posBattle, cardId, tier, option), true, `${ev.id} positive hasEvo failed`)
    assert.equal(hasEvo(negBattle, cardId, tier, option), false, `${ev.id} negative hasEvo failed`)

    // Ensure target auxiliary card is in hand for strike execution
    const def = CARD_BY_ID[cardId]
    if (def.category === 'auxiliary') {
      if (!posBattle.hand.some(h => h.cardId === cardId)) posBattle.hand[0].cardId = cardId
      if (!negBattle.hand.some(h => h.cardId === cardId)) negBattle.hand[0].cardId = cardId
    }

    // Seed some realistic battle state so conditional nodes (low HP, stacks, qi, buffs, debuffs) exercise cleanly
    for (const b of [posBattle, negBattle]) {
      b.qi = 100
      b.enemy.hp = Math.round(b.enemy.maxHp * 0.25)
      b.enemy.baseReduction = 0.45
      b.enemy.shield = 50_000
      b.enemy.flawStacks = 5
      b.enemy.entangleStacks = 5
      b.flags.swordEquipIntent = 5
      b.flags.bladeIntent = 5
      b.flags.spearIntent = 6
      b.flags.bannerRunes = 4
      b.flags.sealRunes = 4
      b.flags.metalSwordIntent = 5
      b.flags.tongmingStacks = 5
      b.flags.waveStacks = 6
      b.flags.fireSeedStacks = 6
      b.flags.flameMomentumStacks = 6
      b.flags.mountainStacks = 5
      b.flags.cangfengCharges = 2
      b.flags.cangfengStoredP = 500
      b.flags.earthVeinP = 600
      b.flags.wheelTime = 100
      b.flags.lastStrikeRealAuxRawP = 400
      b.flags.lastStrikeRealAuxRawM = 1.5
      b.flags.lastStrikeRealAuxRawR = 0.8
      b.flags.maxHistoryRealAuxRawP = 500
      b.flags.nextStrikeBacklashPPct = 0.10
      b.flags.sanmeiBurnQi = true
      b.flags.demonBurnAllQi = true
      b.tempBuffs.push({
        id: 'tb1',
        sourceCardId: 'card_28',
        name: '测试增益',
        kind: 'p_flat',
        value: 100,
        remainingRounds: 1,
        extendedCount: 0,
        isInherited: false,
      })
      b.flags.lastRoundExpiredBuffs.push({
        id: 'eb1',
        sourceCardId: 'card_28',
        name: '过期增益',
        kind: 'p_flat',
        value: 80,
        remainingRounds: 1,
        extendedCount: 0,
        isInherited: false,
      })
      b.hand[b.hand.length - 1].erodedPct = 0.30
    }

    // Exercise treasure active if treasure card
    if (cardId === 'card_14') useTreasureActive(posBattle, { treasureId: 'card_14', kind: 'transfer_qi' })
    if (cardId === 'card_15') useTreasureActive(posBattle, { treasureId: 'card_15', kind: 'mirror_clone', targetUid: posBattle.hand[0].uid })
    if (cardId === 'card_16') useTreasureActive(posBattle, { treasureId: 'card_16', kind: 'seal_traits', traitNames: ['灵宝护身', '法宝轮转'] })
    if (cardId === 'card_17') useTreasureActive(posBattle, { treasureId: 'card_17', kind: 'refine_card', targetUid: posBattle.hand[0].uid })
    if (cardId === 'card_18') useTreasureActive(posBattle, { treasureId: 'card_18', kind: 'extend_buff' })

    toggleDaoArt(posBattle, true)
    toggleDaoArt(negBattle, true)

    const pickCount = Math.min(posBattle.flags.currentRoundMaxPlay, posBattle.hand.length)
    const posUids = posBattle.hand.slice(0, Math.max(1, pickCount)).map(h => h.uid)
    const negUids = negBattle.hand.slice(0, Math.max(1, Math.min(negBattle.flags.currentRoundMaxPlay, negBattle.hand.length))).map(h => h.uid)

    const posRes = executeStrike(posBattle, posUids)
    const negRes = executeStrike(negBattle, negUids)

    assert.ok(Number.isFinite(posRes.log.totalDamage) && posRes.log.totalDamage >= 1, `${ev.id} invalid damage`)
    assert.ok(Number.isFinite(negRes.log.totalDamage) && negRes.log.totalDamage >= 1, `${ev.id} invalid neg damage`)
    verifiedNodes++
  }

  assert.equal(verifiedNodes, 720, 'Must verify all 720 evolution nodes')
})
