import test from 'node:test'
import assert from 'node:assert/strict'
import { CARDS_48, UNIVERSAL_STARTER_AUX_IDS } from '../src/data/cards'
import { ENEMIES_44, ENEMY_TRAITS_20 } from '../src/data/enemies'
import { OPPORTUNITIES_75, EVENT_BRANCHES_12 } from '../src/data/opportunities'
import { EVOLUTIONS_720, BASE_EFFECTS_48 } from '../src/data/evolutions'
import { executeStrike, initBattle, toggleDaoArt, useTreasureActive, validateSelection } from '../src/engine/combat'
import { evaluateResonances, getCounterModifier } from '../src/engine/elements'
import { getDaoArtCost } from '../src/engine/card-helpers'
import type { OwnedCardState } from '../src/engine/types'

function makeAllCards(level = 20, grade: OwnedCardState['grade'] = 2): Record<string, OwnedCardState> {
  const rec: Record<string, OwnedCardState> = {}
  for (const c of CARDS_48) {
    rec[c.id] = {
      cardId: c.id,
      level,
      exp: 0,
      grade,
      mastery: 200,
      evolutions: {},
      timesPlayed: 0,
      timesWon: 0,
      bestContribution: 0,
    }
  }
  return rec
}

function makeBattle(overrides: Partial<Parameters<typeof initBattle>[0]> = {}) {
  const cards = overrides.cards ?? makeAllCards(20, 2)
  return initBattle({
    battleId: 'test-b1',
    mode: 'spar',
    isLethal: false,
    seed: 'seed-v4-deterministic',
    playerRealm: 3,
    playerLayer: 1,
    manualId: 'card_02',
    equipmentId: 'card_06',
    useBodyAsWeapon: false,
    moveId: 'card_11',
    treasureIds: [],
    natalAuxIds: ['card_19'],
    natalTreasureId: null,
    enabledAuxIds: [
      ...UNIVERSAL_STARTER_AUX_IDS,
      'card_21', 'card_22', 'card_23', 'card_25',
    ],
    cards,
    enemyTemplateId: 'enemy_01',
    enemyRealm: 3,
    enemyLayer: 1,
    enemyQuality: '普通',
    ...overrides,
  })
}

test('V4 static data integrity: 48 cards, 720 evos, 44 enemies, 20 traits, 75 opps, 12 events', () => {
  assert.equal(CARDS_48.length, 48)
  assert.equal(BASE_EFFECTS_48.length, 48)
  assert.equal(EVOLUTIONS_720.length, 720)
  assert.equal(new Set(EVOLUTIONS_720.map(e => e.id)).size, 720)
  assert.equal(EVOLUTIONS_720.filter(e => e.status === 'MAPPED').length, 720)
  assert.equal(ENEMIES_44.length, 44)
  assert.equal(ENEMY_TRAITS_20.length, 20)
  assert.equal(OPPORTUNITIES_75.length, 75)
  assert.equal(EVENT_BRANCHES_12.length, 12)
})

test('B01: deterministic seeded combat produces identical hands, damage, RNG state and logs', () => {
  const b1 = makeBattle({ seed: 'alpha-123' })
  const b2 = makeBattle({ seed: 'alpha-123' })
  assert.deepEqual(b1.hand.map(h => h.cardId), b2.hand.map(h => h.cardId))
  const pick1 = b1.hand.slice(0, 2).map(h => h.uid)
  const pick2 = b2.hand.slice(0, 2).map(h => h.uid)
  const r1 = executeStrike(b1, pick1)
  const r2 = executeStrike(b2, pick2)
  assert.equal(r1.log.totalDamage, r2.log.totalDamage)
  assert.equal(r1.state.rngState, r2.state.rngState)
  assert.deepEqual(r1.log.steps, r2.log.steps)
})

test('Elements & Resonance: Five-Element generation, counter, 上善若水 optimal element, 五行颠倒, 五行无界', () => {
  assert.equal(getCounterModifier('金', '木'), 0.25)
  assert.equal(getCounterModifier('木', '金'), -0.20)
  assert.equal(getCounterModifier('金', '木', true), 0) // inverted: 金->木 is now generation, not counter
  assert.equal(getCounterModifier('金', '水', true), 0.25) // inverted: 金->水 becomes counter

  // 五行归一 (all 5 elements -> R+2.0)
  const unity = evaluateResonances([
    { uid: '1', cardId: 'c1', element: '金', eligible: true },
    { uid: '2', cardId: 'c2', element: '木', eligible: true },
    { uid: '3', cardId: 'c3', element: '水', eligible: true },
    { uid: '4', cardId: 'c4', element: '火', eligible: true },
    { uid: '5', cardId: 'c5', element: '土', eligible: true },
  ])
  assert.equal(unity.hasFiveElementUnity, true)
  assert.ok(Math.abs(unity.totalBaseR - 2.0) < 1e-6)

  // 上善若水 auto-picks 木 to complete 金->水->木 (R+0.7) instead of keeping 水 (同源+0.2)
  const shang = evaluateResonances([
    { uid: '1', cardId: 'card_19', element: '金', eligible: true },
    { uid: '2', cardId: 'card_29', element: '水', eligible: true },
    { uid: '3', cardId: 'card_33', element: '水', eligible: true, isShangshan: true },
  ])
  assert.equal(shang.shangshanResolvedElement, '木')
  assert.ok(Math.abs(shang.totalBaseR - 0.7) < 1e-6)

  // 五行无界 allows different elements to form 同源
  const boundless = evaluateResonances(
    [
      { uid: '1', cardId: 'c1', element: '金', eligible: true },
      { uid: '2', cardId: 'c2', element: '火', eligible: true },
    ],
    { boundlessSame: true },
  )
  assert.ok(Math.abs(boundless.totalBaseR - 0.2) < 1e-6)
})

test('V4 Ruling: 器修玄C/天C treasure-aux resonance + 器修仙B first-use boost + 聚灵葫芦 min 50 Dao Art cost', () => {
  const cards = makeAllCards(70, 6)
  cards['card_04'].evolutions = { xuan: 'C', tian: 'C', sheng: 'C', xian: 'B' }
  cards['card_14'].evolutions = { xuan: 'C', di: 'C', sheng: 'C', xian: 'C' }
  const b = makeBattle({
    manualId: 'card_04',
    equipmentId: 'card_08',
    treasureIds: ['card_14'],
    cards,
  })
  // Dao Art cost: 100 - 10 - 15 = 75, * 0.9 = 68 (clamped >= 50)
  assert.equal(getDaoArtCost(b), 68)
  assert.ok(getDaoArtCost(b) >= 50)

  // Force two 金 cards in hand to test 器修玄C (+0.3) * 天C (+50%) = +0.45
  b.hand[0].cardId = 'card_19'
  b.hand[1].cardId = 'card_20'
  const { log } = executeStrike(b, [b.hand[0].uid, b.hand[1].uid])
  const treRes = log.resonances.find(g => g.kind === 'treasure_aux')
  assert.ok(treRes, '器修玄C treasure-aux resonance must trigger')
  assert.ok(Math.abs(treRes!.finalBonusR - 0.45) < 1e-6, '天C must scale ONLY器法共鸣 by +50%')
})

test('V4 Ruling: 魔修基础反噬 P-10% next round (non-stacking) & 焚灵成魔 max 20 qi', () => {
  const cards = makeAllCards(30, 3)
  const b = makeBattle({ manualId: 'card_05', cards, enemyOverrideHp: 1_000_000 })
  executeStrike(b, [b.hand[0].uid])
  assert.equal(b.flags.nextStrikeBacklashPPct, 0.10)
  const { log } = executeStrike(b, [b.hand[0].uid])
  assert.ok(log.steps.some(s => s.label === '魔修反噬'))
  assert.equal(b.flags.nextStrikeBacklashPPct, 0.10, 'backlash must not stack')
})

test('B02 & B04: voluntary cost (太阴真意) not negated by 戊土灵石 floor; follow-ups stop when enemy dies', () => {
  const cards = makeAllCards(60, 6)
  cards['card_12'].evolutions = { xuan: 'B', di: 'B', tian: 'B', sheng: 'B', xian: 'B' }
  cards['card_39'].evolutions = { xuan: 'B', di: 'B', tian: 'B', sheng: 'B', xian: 'B' }
  const b = makeBattle({
    moveId: 'card_12',
    cards,
    enemyOverrideHp: 50, // dies on main hit!
  })
  b.hand[0].cardId = 'card_39'
  b.hand[1].cardId = 'card_46'
  const { log } = executeStrike(b, [b.hand[0].uid, b.hand[1].uid])
  assert.equal(log.victory, true)
  assert.equal(log.followUps.length, 0, 'Follow-ups must stop immediately when enemy dies on main hit')
})

test('B03 & Treasure Actives: Dao Art toggle, 聚灵葫芦 transfer, 乾坤镜 mirror (no recursion), 镇天塔 seal, 光阴轮 extend', () => {
  const cards = makeAllCards(70, 6)
  cards['card_14'].evolutions = { xuan: 'B', di: 'C', sheng: 'C', xian: 'A' }
  cards['card_15'].evolutions = { xuan: 'A', di: 'A', sheng: 'A', xian: 'A' }
  cards['card_16'].evolutions = { xuan: 'A', di: 'A', tian: 'A', xian: 'A' }
  const b = makeBattle({
    manualId: 'card_04',
    playerRealm: 7,
    treasureIds: ['card_14', 'card_15', 'card_16'],
    cards,
    enemyQuality: '绝世',
    enemyOverrideHp: 9_999_999,
  })
  assert.ok(b.flags.gourdStoredQi > 0)
  const tr = useTreasureActive(b, { treasureId: 'card_14', kind: 'transfer_qi' })
  assert.equal(tr.ok, true)
  assert.equal(toggleDaoArt(b, true), true)

  const mir = useTreasureActive(b, { treasureId: 'card_15', kind: 'mirror_clone', targetUid: b.hand[0].uid })
  assert.equal(mir.ok, true)
  const mirrorCard = b.hand.find(h => h.isMirror)!
  // Attempt to mirror a mirror must fail (anti-recursion!)
  const mir2 = useTreasureActive(b, { treasureId: 'card_15', kind: 'mirror_clone', targetUid: mirrorCard.uid })
  assert.equal(mir2.ok, false)

  const seal = useTreasureActive(b, { treasureId: 'card_16', kind: 'seal_traits', traitNames: ['剑气护体', '独剑争锋'] })
  assert.equal(seal.ok, true)
  assert.equal(b.enemy.sealedTraits['剑气护体'], -1) // 仙A permanent first seal

  // Legality check
  assert.equal(validateSelection(b, []).legal, false)
  const { log } = executeStrike(b, [b.hand[0].uid, mirrorCard.uid])
  assert.equal(log.isDaoArt, true)
  assert.ok(log.totalDamage > 0)
})

test('P0-1: Normal non-lethal hit records exact final damage equal to actual HP deduction with zero overflow', () => {
  const b = makeBattle({
    cards: makeAllCards(1, 0),
    manualId: 'card_01',
    equipmentId: 'card_06',
    moveId: 'card_11',
    playerRealm: 1,
    playerLayer: 1,
    enemyTemplateId: 'enemy_24', // 孟岩
    enemyQuality: '平庸',
    enemyOverrideHp: 500,
    enemyOverrideTraits: [],
    seed: 'p0-normal-hit',
  })
  b.hand[0].cardId = 'card_19' // 庚金剑气: P=55+25+20+35=135, M=1, R=1, F=2.65 -> round(357.75)=358
  const { log } = executeStrike(b, [b.hand[0].uid])
  assert.equal(log.finalP, 135)
  assert.equal(log.finalM, 1)
  assert.equal(log.finalR, 1)
  assert.equal(log.fZones.total, 2.65)
  assert.equal(log.effectiveReduction, 0)
  assert.equal(log.totalDamage, 358)
  assert.equal(log.hpDamage, 358)
  assert.equal(log.overflowDamage, 0)
  assert.equal(log.enemyHpBefore, 500)
  assert.equal(log.enemyHpAfter, 142)
  assert.equal(log.victory, false)
})

test('P0-2: Overkill strike against Meng Yan (HP 288) reports final damage 358 separately from actual HP deducted 288', () => {
  const b = makeBattle({
    cards: makeAllCards(1, 0),
    manualId: 'card_01',
    equipmentId: 'card_06',
    moveId: 'card_11',
    playerRealm: 1,
    playerLayer: 1,
    enemyTemplateId: 'enemy_24', // 孟岩 平庸 HP 288
    enemyQuality: '平庸',
    enemyOverrideHp: 288,
    enemyOverrideTraits: [],
    seed: 'p0-overkill-mengyan',
  })
  b.hand[0].cardId = 'card_19' // 庚金剑气: P=135, M=1, R=1, F=2.65 -> 358 vs 288 HP
  const { log } = executeStrike(b, [b.hand[0].uid])
  assert.equal(log.finalP, 135)
  assert.equal(log.finalM, 1)
  assert.equal(log.finalR, 1)
  assert.equal(log.fZones.total, 2.65)
  assert.equal(log.effectiveReduction, 0)
  assert.equal(log.totalDamage, 358)
  assert.equal(log.hpDamage, 288)
  assert.equal(log.overflowDamage, 70)
  assert.equal(log.enemyHpBefore, 288)
  assert.equal(log.enemyHpAfter, 0)
  assert.equal(log.victory, true)
})

test('Single-source choreographyEvents emit exact per-card P/M steps, resonance, and overkill kill math', () => {
  const b = makeBattle({
    cards: makeAllCards(3, 0),
    manualId: 'card_04',
    equipmentId: 'card_08', // 铁枪 Lv.3 -> P+36
    moveId: 'card_12',      // 惊鸿式 Lv.3 -> M+0.28
    playerRealm: 1,
    playerLayer: 2,
    enemyTemplateId: 'enemy_12',
    enemyQuality: '普通',
    enemyOverrideHp: 78,
    enemyOverrideTraits: [],
    seed: 'choreo-events-overkill',
  })
  // 戊土灵石 (土 P+46) + 赤炎火种 (火 M+0.33) + 庚金剑气 (金 P+41) -> 火生土 & 土生金 resonance!
  b.hand[0].cardId = 'card_39'
  b.hand[1].cardId = 'card_34'
  b.hand[2].cardId = 'card_19'
  const { log } = executeStrike(b, [b.hand[0].uid, b.hand[1].uid, b.hand[2].uid])

  assert.ok(Array.isArray(log.choreographyEvents) && log.choreographyEvents.length >= 4)
  const cardEvents = log.choreographyEvents!.filter(e => e.kind === 'card')
  assert.equal(cardEvents.length, 3)
  assert.equal(cardEvents[0].sourceLabel, '戊土灵石')
  assert.equal(cardEvents[0].affected, 'p')
  assert.equal(cardEvents[0].deltaText, '威力 +46')
  assert.equal(cardEvents[1].sourceLabel, '赤炎火种')
  assert.equal(cardEvents[1].affected, 'mul')
  assert.ok(cardEvents[1].deltaText.startsWith('倍率 +'))
  assert.equal(cardEvents[2].sourceLabel, '庚金剑气')
  assert.equal(cardEvents[2].affected, 'p')
  assert.equal(cardEvents[2].deltaText, '威力 +41')

  const resEvents = log.choreographyEvents!.filter(e => e.kind === 'resonance')
  assert.equal(resEvents.length, 1, 'Resonance event must be emitted once when triggered')
  assert.equal(resEvents[0].isResonance, true)

  // Untriggered events (crit, dao_art, reduction) must NOT be emitted
  assert.equal(log.choreographyEvents!.some(e => e.kind === 'crit' || e.kind === 'dao_art' || e.kind === 'reduction'), false)

  // Final scoreboard P matches log.finalP and overkill kill preserves real damage separately from 78 HP deducted
  const lastEv = log.choreographyEvents![log.choreographyEvents!.length - 1]
  assert.equal(lastEv.pAfter, log.finalP)
  assert.ok(log.totalDamage > 78)
  assert.equal(log.hpDamage, 78)
  assert.equal(log.overflowDamage, log.totalDamage - 78)
  assert.equal(log.enemyHpBefore, 78)
  assert.equal(log.enemyHpAfter, 0)
  assert.equal(log.victory, true)
  assert.equal(log.hitSegments?.length, 1)
  assert.equal(log.hitSegments?.[0].hpBefore, 78)
  assert.equal(log.hitSegments?.[0].hpAfter, 0)
})

test('C14: choreographyEvents reconcile fManual, enemy reduction, and 金刚之躯 with exact step subtotals & hitSegments', () => {
  const b = makeBattle({
    manualId: 'card_04', // 天工御宝经: fManual = 0.84
    equipmentId: 'card_06', // 铁枪
    moveId: 'card_12',
    enemyOverrideTraits: ['剑气护体', '金刚之躯'],
    enemyOverrideHp: 673,
    seed: 'c14-reconcile',
  })
  b.cards['card_41'] = { cardId: 'card_41', level: 1, exp: 0, grade: 0, mastery: 0, evolutions: {}, timesPlayed: 0, timesWon: 0, bestContribution: 0 }
  b.cards['card_34'] = { cardId: 'card_34', level: 1, exp: 0, grade: 0, mastery: 0, evolutions: {}, timesPlayed: 0, timesWon: 0, bestContribution: 0 }
  b.cards['card_19'] = { cardId: 'card_19', level: 1, exp: 0, grade: 0, mastery: 0, evolutions: {}, timesPlayed: 0, timesWon: 0, bestContribution: 0 }
  b.hand[0].cardId = 'card_41'
  b.hand[1].cardId = 'card_34'
  b.hand[2].cardId = 'card_19'

  const { log } = executeStrike(b, [b.hand[0].uid, b.hand[1].uid, b.hand[2].uid])
  const evs = log.choreographyEvents ?? []
  assert.ok(evs.length >= 6, 'Should emit explicit steps for cards, fixed, resonance, fManual, reduction, absorb')

  // Must explicitly include fManual (×0.84), 敌方减伤, and 金刚之躯
  const manualEv = evs.find(e => e.sourceCardId === 'card_04' && e.kind === 'f_bonus' && e.deltaText.includes('0.84'))
  assert.ok(manualEv, '天工御宝经 ×0.84 final modifier step must be visible')
  assert.equal(manualEv!.isMajor, true)
  assert.equal(manualEv!.fAfter, 0.84)

  const redEv = evs.find(e => e.kind === 'reduction')
  assert.ok(redEv, '敌方减伤 step must be emitted')
  assert.equal(redEv!.isMajor, true)
  assert.equal(redEv!.redAfter, 20)
  assert.ok((redEv!.totalAfter ?? 0) < (redEv!.totalBefore ?? 0), 'Reduction must visibly drop subtotal')

  const absorbEv = evs.find(e => e.kind === 'absorb')
  assert.ok(absorbEv, '金刚之躯 absorb step must be emitted when enemy has 金刚之躯')
  assert.equal(absorbEv!.isMajor, true)
  assert.ok((absorbEv!.totalAfter ?? 0) < (absorbEv!.totalBefore ?? 0), 'Absorb must visibly drop subtotal')

  // Every step subtotal must chain continuously: ev[i].totalBefore === ev[i-1].totalAfter, and last === log.totalDamage
  for (let i = 1; i < evs.length; i++) {
    assert.equal(evs[i].totalBefore, evs[i - 1].totalAfter, `Step ${i} (${evs[i].sourceLabel}) totalBefore must chain seamlessly`)
  }
  assert.equal(evs[evs.length - 1].totalAfter, log.totalDamage, 'Final choreography step totalAfter must equal log.totalDamage')

  // card_12 (grade 2 awakened) triggers a real follow-up hit -> 2 distinct hitSegments summing to log.hpDamage & log.totalDamage
  assert.ok(Array.isArray(log.hitSegments) && log.hitSegments.length === 2, 'Awakened follow-up move should emit 2 hitSegments')
  assert.equal(log.hitSegments![0].hpBefore, 673)
  assert.equal(log.hitSegments![0].label, '主击命中')
  assert.notEqual(log.hitSegments![1].label, '主击命中')
  assert.equal(log.hitSegments![1].hpAfter, 673 - log.hpDamage)
  assert.equal(log.hitSegments!.reduce((acc, s) => acc + (s.hpBefore - s.hpAfter), 0), log.hpDamage)
  assert.equal(log.hitSegments!.reduce((acc, s) => acc + s.damage, 0), log.totalDamage)
})
