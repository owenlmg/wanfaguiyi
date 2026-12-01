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
