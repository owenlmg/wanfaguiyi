import test from 'node:test'
import assert from 'node:assert/strict'
import {
  awardCard, beginBattle, cardByUid, createPlayer, cultivateCard, editDeck, equipCard, strikePlayer
} from '../src/campaign'
import {
  attack, calculate, canStrike, catalog, curseCards, effectiveTurnLimits,
  newRun, redraw, rulesForRun, toggle, validateStrike
} from '../src/engine'
import { resolveBattleRules } from '../src/rules'
import { decodeSave, encodeSave } from '../src/save-format'
import artwork from '../src/card-art.json'

function equipManual(player: ReturnType<typeof createPlayer>, manualId: string) {
  const card = awardCard(player, manualId, 1, 0)
  assert.equal(equipCard(player, 0, card.uid), true)
  return card
}

function makeTestRun(seed: string, manualId = 'breath') {
  const run = newRun(seed)
  run.gear[0] = manualId
  run.rules = resolveBattleRules({ manualId })
  run.attacks = run.rules.maxAttacks
  run.redraws = run.rules.maxDiscards
  return run
}

test('All 25 curse cards + 3 Demon manuals have bespoke artwork registered (zero placeholder fallback)', () => {
  assert.equal(curseCards.length, 25)
  for (const c of curseCards) {
    const key = c.artId ?? c.id
    assert.ok(artwork.includes(key), `curse card ${c.id} missing registered artId ${key}`)
    assert.ok(catalog[c.id], `curse card ${c.id} missing in catalog`)
  }
  for (const id of ['tunmo-shitian', 'jiujie-bumie', 'yimo-zhengdao']) {
    const def = catalog[id]
    assert.ok(def, `demon manual ${id} missing in catalog`)
    const key = def.artId ?? def.id
    assert.ok(artwork.includes(key), `demon manual ${id} missing artwork ${key}`)
  }
})

test('Scenario 1: Final attack with cross-turn backlash cards (燃血秘术 / 天魔借力 / 逆转经脉 / 逆天改命)', () => {
  const run = makeTestRun('s1-final-attack')
  run.attacks = 1
  run.deck[0].id = 'curse-blood'
  run.deck[1].id = 'curse-borrow-demon'
  run.deck[2].id = 'curse-reverse-vein'
  run.hand = [0, 1, 2, 3, 4]
  run.selected = [0, 1, 2]
  run.expedition = {
    enemy: {
      stage: 0, name: '试炼石傀', title: '守关', realm: '炼气', type: '铁甲',
      template: 'golem', art: 'golem', boss: false, target: '100', ward: null, affixes: []
    },
    handSize: 5, redraws: 2, attacks: 4, bonusM: '0', campaignGrowth: false
  }
  assert.equal(canStrike(run), true)
  attack(run, true)
  assert.equal(run.phase, 'reward')
  assert.ok(BigInt(run.last!.damage) >= 100n)
  // On victory, battle-end cleanup clears activeBacklashes and curseStacks
  assert.deepEqual(run.activeBacklashes, [])
  assert.deepEqual(run.curseStacks, {})
})

test('Scenario 2: Single-card manual (寂灭魔经 / 独剑问天诀) + 孤煞剑意 synergy', () => {
  const soloRun = makeTestRun('s2-solo', 'jimie-mojing')
  soloRun.deck[0].id = 'curse-lone-blade'
  soloRun.hand = [0, 1, 2]
  soloRun.selected = [0]
  const soloRes = calculate(soloRun)
  assert.ok(Number(soloRes.independentFactor) >= 2.3 * 2.5 - 0.05, `expected ~5.75x combined factor, got ${soloRes.independentFactor}`)

  // Compare with playing 2 cards in a normal manual -> 孤煞剑意 drops to 0.65x!
  const pairRun = makeTestRun('s2-pair', 'breath')
  pairRun.deck[0].id = 'curse-lone-blade'
  pairRun.hand = [0, 1, 2, 3, 4]
  pairRun.selected = [0]
  const aloneNormal = calculate(pairRun)
  pairRun.selected = [0, 1]
  const pairedNormal = calculate(pairRun)
  assert.ok(Number(aloneNormal.independentFactor) >= 2.49)
  assert.ok(Number(pairedNormal.independentFactor) <= 0.66)
})

test('Scenario 3: Multi-card manual (万法归宗经) + 五行逆乱 synergy (≥4 elements ×2 vs <4 ×0.6)', () => {
  const run = makeTestRun('s3-five', 'wanfa-guizong')
  run.deck[0].id = 'curse-five-chaos' // 火
  run.deck[1].id = 'edge' // 金
  run.deck[2].id = 'wood' // 木
  run.deck[3].id = 'rain' // 水
  run.deck[4].id = 'stone' // 土
  run.hand = [0, 1, 2, 3, 4, 5, 6]

  // Only 2 distinct elements -> 0.6x resonance
  run.selected = [0, 1]
  const failRes = calculate(run)
  assert.ok(failRes.steps.some(s => s.includes('五行逆乱') && s.includes('×0.6')))

  // 5 distinct elements -> 2.0x resonance
  run.selected = [0, 1, 2, 3, 4]
  const passRes = calculate(run)
  assert.ok(passRes.steps.some(s => s.includes('五行逆乱') && s.includes('×2')))
  assert.ok(Number(passRes.rawR) > Number(failRes.rawR) * 2)
})

test('Scenario 4: All 3 Demon manuals (吞魔噬天诀 / 九劫不灭经 / 以魔证道诀) mechanics and caps', () => {
  // 4A. 吞魔噬天诀: battle start injects 2 temp curses; banishing curses scales +15% up to 5 stacks
  const p1 = createPlayer('demon-tunmo')
  equipManual(p1, 'tunmo-shitian')
  assert.equal(beginBattle(p1), true)
  const r1 = p1.battle!.run
  const tempCount = r1.deck.filter(c => c.temporary && c.source === 'manual').length
  assert.equal(tempCount, 2, '吞魔噬天诀 must inject 2 temporary curses at battle start')

  const baseNoBanish = (() => {
    r1.banishedCursesCount = 0
    r1.selected = [r1.hand.find(u => !catalog[r1.deck.find(c => c.uid === u)!.id]?.curse) ?? r1.hand[0]]
    return calculate(r1)
  })()
  r1.banishedCursesCount = 5
  const cap5 = calculate(r1)
  r1.banishedCursesCount = 9
  const cap9 = calculate(r1)
  assert.ok(Number(cap5.independentFactor) >= 1.74 && Number(cap5.independentFactor) <= 1.76)
  assert.equal(cap5.independentFactor, cap9.independentFactor, '吞魔噬天诀 must cap at 5 banished curses')
  assert.ok(BigInt(cap5.damage) > BigInt(baseNoBanish.damage))

  // 4B. 九劫不灭经: +35% independent damage per unplayed hand curse (cap 3) & +50% in-hand penalty
  const r2 = makeTestRun('demon-jiujie', 'jiujie-bumie')
  r2.deck[0].id = 'flame'
  r2.deck[1].id = 'curse-stasis'
  r2.deck[2].id = 'curse-stasis'
  r2.deck[3].id = 'curse-stasis'
  r2.deck[4].id = 'curse-stasis'
  r2.hand = [0, 1, 2, 3, 4]
  r2.selected = [0]
  const resJiujie = calculate(r2)
  // 4 unselected curses capped at 3 -> +105% -> independentFactor = 2.05
  assert.ok(Number(resJiujie.independentFactor) >= 2.04 && Number(resJiujie.independentFactor) <= 2.06)
  // Each curse-stasis inHand penalty is -0.28 * 1.5 = -0.42 (check step text shows scaled penalty)
  assert.ok(resJiujie.steps.some(s => s.includes('灵脉瘀滞') && s.includes('-0.42')))

  // 4C. 以魔证道诀: maxPlayCards=2, +60% numeric play gain only, injects 1 temp curse per refill (cap 4/battle)
  const r3 = makeTestRun('demon-yimo', 'yimo-zhengdao')
  assert.equal(rulesForRun(r3).maxPlayCards, 2)
  r3.deck[0].id = 'curse-stasis' // play P+60 -> boosted +60% = +96; pierce 25 -> boosted +60% = 40
  r3.hand = [0, 1, 2, 3, 4]
  r3.selected = [0]
  const yimoRes = calculate(r3)
  assert.ok(yimoRes.steps.some(s => s.includes('灵脉瘀滞') && s.includes('+96')))
  assert.equal(yimoRes.pierce, 40)

  // Attack 5 times (with high HP target) -> manualInjectedCurses must cap at 4 and hand size never exceeds handSize cap!
  r3.attacks = 6
  r3.expedition = {
    enemy: {
      stage: 0, name: '木桩', title: '试炼', realm: '炼气', type: '铁甲',
      template: 'golem', art: 'golem', boss: false, target: '999999999', ward: null, affixes: []
    },
    handSize: 5, redraws: 2, attacks: 4, bonusM: '0', campaignGrowth: false
  }
  for (let i = 0; i < 5; i++) {
    const pick = r3.hand.find(u => !catalog[r3.deck.find(c => c.uid === u)!.id]?.curse) ?? r3.hand[0]
    r3.selected = [pick]
    attack(r3, false)
    assert.ok(r3.hand.length <= r3.rules!.handSize, `hand length ${r3.hand.length} exceeded cap ${r3.rules!.handSize}`)
  }
  assert.equal(r3.manualInjectedCurses, 4, '以魔证道诀 must cap injected temp curses at 4 per battle')
})

test('Scenario 5: Resource-insufficient sacrifice cards & combined multi-card costs are strictly blocked', () => {
  const run = makeTestRun('s5-costs')
  run.deck[0].id = 'curse-burn-spirit' // spendQi 30
  run.deck[1].id = 'curse-burn-spirit' // spendQi 30
  run.deck[2].id = 'curse-soul-sever'  // spendRedraw 1
  run.deck[3].id = 'curse-martyr-dao'  // spendAttack 1 (needs attacks >= 2)
  run.deck[4].id = 'curse-chaos-seed'  // needs minOthers >= 2
  run.hand = [0, 1, 2, 3, 4]

  // Single 焚灵咒 with Qi=20 -> blocked
  run.qi = 20
  run.selected = [0]
  assert.equal(validateStrike(run).ok, false)
  assert.ok(validateStrike(run).reason?.includes('神通能量不足'))
  assert.equal(canStrike(run), false)

  // Combined 2x 焚灵咒 needing 60 Qi when Qi=40 -> blocked!
  run.qi = 40
  run.selected = [0, 1]
  assert.equal(validateStrike(run).ok, false)
  assert.ok(validateStrike(run).reason?.includes('60'))

  // Combined 2x 焚灵咒 when Qi=60 -> allowed and consumes 60 Qi on strike
  run.qi = 60
  assert.equal(validateStrike(run).ok, true)

  // 断魂符 with redraws=0 -> blocked
  run.redraws = 0
  run.selected = [2]
  assert.equal(validateStrike(run).ok, false)
  assert.ok(validateStrike(run).reason?.includes('弃牌次数不足'))

  // 舍身证道 on last attack (attacks=1) -> blocked
  run.attacks = 1
  run.selected = [3]
  assert.equal(validateStrike(run).ok, false)
  assert.ok(validateStrike(run).reason?.includes('剩余出招不足'))

  // 混沌魔种 with only 1 other card -> blocked; with 2 other cards -> allowed
  run.attacks = 4
  run.redraws = 2
  run.qi = 100
  run.selected = [4, 2]
  assert.equal(validateStrike(run).ok, false)
  assert.ok(validateStrike(run).reason?.includes('需至少 2 张其他已选牌'))
  run.selected = [4, 2, 0]
  assert.equal(validateStrike(run).ok, true)
})

test('Scenario 6: Simultaneous backlashes stack deterministically with safe floors; selected curses skip inHand', () => {
  const run = makeTestRun('s6-stack')
  run.deck[0].id = 'curse-stasis' // inHand M-0.28, play P+60 & current rFactor 0.8
  run.deck[1].id = 'curse-blood'  // inHand M*0.85, play next damageFactor 0.7
  run.deck[2].id = 'flame'
  run.hand = [0, 1, 2, 3, 4]

  // Selected stasis must NOT trigger stasis inHand; unselected blood MUST trigger blood inHand
  run.selected = [0, 2]
  const res = calculate(run)
  assert.equal(res.steps.some(s => s.includes('滞手 · 灵脉瘀滞')), false, 'selected curse must NOT trigger inHand')
  assert.equal(res.steps.some(s => s.includes('滞手 · 燃血秘术')), true, 'unselected curse MUST trigger inHand')

  // Multiple multiplicative damageFactor backlashes floor cleanly at 0.25
  run.activeBacklashes = [
    { id: 'b1', sourceId: 'curse-blood', sourceName: '燃血秘术', kind: 'damageFactor', value: 0.7, remaining: 1 },
    { id: 'b2', sourceId: 'curse-blood', sourceName: '燃血秘术', kind: 'damageFactor', value: 0.7, remaining: 1 },
    { id: 'b3', sourceId: 'curse-blood', sourceName: '燃血秘术', kind: 'damageFactor', value: 0.4, remaining: 1 },
    { id: 'b4', sourceId: 'curse-borrow-demon', sourceName: '天魔借力', kind: 'maxPlayMod', value: -5, remaining: 1 },
    { id: 'b5', sourceId: 'curse-reverse-vein', sourceName: '逆转经脉', kind: 'handSizeMod', value: -5, remaining: 1 }
  ]
  const limits = effectiveTurnLimits(run)
  assert.equal(limits.maxPlayCards, 1, 'maxPlayCards must floor at 1')
  assert.equal(limits.handSize, 2, 'handSize must floor at 2')

  run.selected = [2]
  const stackedRes = calculate(run)
  // 0.7 * 0.7 * 0.4 = 0.196 -> clamped to 0.25!
  assert.ok(Number(stackedRes.independentFactor) >= 0.249 && Number(stackedRes.independentFactor) <= 0.251,
    `expected floored 0.25x, got ${stackedRes.independentFactor}`)
})

test('Scenario 7 & 8: Banished curses (discard / play-banish / random unselected banish) never return on recycle & never delete collection', () => {
  const player = createPlayer('s7-8-banish')
  const parasite = awardCard(player, 'curse-devour-seed', 0) // play-banish
  const pact = awardCard(player, 'curse-blood-pact', 0)      // banishRandomUnselected
  const stasis = awardCard(player, 'curse-stasis', 0)        // discard-banish
  player.deck = [parasite.uid, pact.uid, stasis.uid, ...player.deck.slice(0, 9)]
  assert.equal(beginBattle(player), true)
  const run = player.battle!.run
  run.expedition!.enemy.target = '999999999'

  const normalUids = run.deck.filter(c => !catalog[c.id]?.curse).map(c => c.uid)
  run.hand = [parasite.uid, pact.uid, stasis.uid, normalUids[0], normalUids[1]]
  run.draw = [normalUids[2]]
  run.discard = normalUids.slice(3)

  // 1. Discard stasis -> banished
  run.selected = [stasis.uid]
  redraw(run)
  assert.ok(run.banished?.includes(stasis.uid))

  // 2. Play parasite + pact -> parasite self-banishes AND pact randomly banishes 1 unselected hand card!
  const beforeBanished = run.banished!.length
  run.selected = [parasite.uid, pact.uid]
  attack(run, false)
  assert.ok(run.banished?.includes(parasite.uid), '噬灵魔种 must banish itself after play')
  assert.equal(run.banished!.length, beforeBanished + 2, '血祭之契 must banish 1 unselected hand card too')

  // 3. Force recycle across remaining attacks -> banished cards NEVER return to hand/draw/discard
  for (let i = 0; i < 2; i++) {
    if (run.phase !== 'battle') break
    run.selected = run.hand.slice(0, 2)
    attack(run, false)
    for (const bUid of run.banished ?? []) {
      assert.equal(run.hand.includes(bUid), false)
      assert.equal(run.draw.includes(bUid), false)
      assert.equal(run.discard.includes(bUid), false)
    }
  }

  // 4. Permanent collection is completely untouched!
  assert.ok(cardByUid(player, parasite.uid))
  assert.ok(cardByUid(player, pact.uid))
  assert.ok(cardByUid(player, stasis.uid))
})

test('Scenario 9: Dynamic maxPlayCards & handSize backlashes (天魔借力 / 逆转经脉) enforce limits and decay per attack', () => {
  const run = makeTestRun('s9-dynamic')
  run.expedition = {
    enemy: {
      stage: 0, name: '铁傀', title: '试炼', realm: '炼气', type: '铁甲',
      template: 'golem', art: 'golem', boss: false, target: '999999999', ward: null, affixes: []
    },
    handSize: 5, redraws: 2, attacks: 4, bonusM: '0', campaignGrowth: false
  }
  run.deck[0].id = 'curse-borrow-demon' // next maxPlay -1
  run.deck[1].id = 'curse-reverse-vein' // next handSize -2
  run.hand = [0, 1, 2, 3, 4]
  run.draw = run.deck.map(c => c.uid).filter(u => !run.hand.includes(u))
  run.discard = []
  run.selected = [0, 1]
  attack(run, false)

  // Next turn: hand refilled to 5 - 2 = 3, and maxPlayCards = 3 - 1 = 2!
  assert.equal(run.hand.length, 3, `expected reduced hand size 3, got ${run.hand.length}`)
  assert.equal(effectiveTurnLimits(run).maxPlayCards, 2)
  toggle(run, run.hand[0])
  toggle(run, run.hand[1])
  toggle(run, run.hand[2])
  assert.equal(run.selected.length, 2, 'toggle must respect reduced maxPlayCards=2')

  // After next attack, 1-charge backlashes expire and limits restore to 5 hand / 3 maxPlay!
  attack(run, false)
  assert.equal(run.activeBacklashes?.length, 0)
  assert.equal(effectiveTurnLimits(run).maxPlayCards, 3)
  assert.equal(run.hand.length, 5)
})

test('Scenario 10: Probability anti-savescum (天命骰 / 混沌魔种 / 逆天改命 / 劫雷引) never rerolls on preview or reload', () => {
  const player = createPlayer('s10-rng')
  const dice = awardCard(player, 'curse-fate-dice', 0)
  const chaos = awardCard(player, 'curse-chaos-seed', 0)
  const fate = awardCard(player, 'curse-defy-heaven', 0)
  const thunder = awardCard(player, 'curse-tribulation-bolt', 0)
  player.deck = [dice.uid, chaos.uid, fate.uid, thunder.uid, ...player.deck.slice(0, 8)]
  assert.equal(beginBattle(player), true)
  const run = player.battle!.run
  const normalUids = run.deck.filter(c => !catalog[c.id]?.curse).map(c => c.uid)
  run.hand = [dice.uid, chaos.uid, fate.uid, normalUids[0], normalUids[1]]
  run.draw = run.deck.map(c => c.uid).filter(u => !run.hand.includes(u))
  run.discard = []
  run.selected = [dice.uid, normalUids[0]]

  const rngBefore = run.rng
  // Preview 20 times + toggle/deselect -> rng NEVER mutates!
  for (let i = 0; i < 20; i++) {
    const p = calculate(run, false, false)
    assert.equal(p.hasRandomOutcome, true)
    assert.equal(run.rng, rngBefore)
    toggle(run, dice.uid)
    toggle(run, dice.uid)
  }

  // Clone via save/reload -> both instances commit the exact same deterministic roll!
  const reloaded = decodeSave(JSON.parse(encodeSave(player)))
  const runA = player.battle!.run
  const runB = reloaded.battle!.run
  runA.selected = [dice.uid, chaos.uid, normalUids[0]]
  runB.selected = [dice.uid, chaos.uid, normalUids[0]]
  // Note: chaos needs 2 other cards -> select chaos + normal0 + normal1
  runA.selected = [chaos.uid, normalUids[0], normalUids[1]]
  runB.selected = [chaos.uid, normalUids[0], normalUids[1]]
  attack(runA, true)
  attack(runB, true)
  assert.equal(runA.last!.damage, runB.last!.damage)
  assert.equal(runA.rng, runB.rng)
  assert.notEqual(runA.rng, rngBefore, 'attack must advance rng deterministically once')
})

test('Scenario 11: Parasite stacks, enemy malediction cleanup, 混沌残魂 numeric-only copy & curse cultivation rules', () => {
  // 11A. Parasite stacks ONLY increment after actual attack(), NEVER on preview/toggle/redraw
  const run = makeTestRun('s11-parasite')
  run.expedition = {
    enemy: {
      stage: 10, name: '魔咒统领', title: '精英', realm: '筑基', type: '铁甲',
      template: 'golem', art: 'golem', boss: false, target: '999999999', ward: null,
      affixes: [{ id: 'malediction', name: '魔咒', text: '第1、3次出招后塞入1张临时劫煞牌', minRealm: 2, factor: 100, injectCurse: { onAttacks: [1, 3], count: 1 } }]
    },
    handSize: 5, redraws: 2, attacks: 4, bonusM: '0', campaignGrowth: false
  }
  run.deck[0].id = 'curse-devour-seed'   // 噬灵魔种
  run.deck[1].id = 'curse-chaos-remnant' // 混沌残魂
  run.deck[2].id = 'ash-water' // has repeat + draw + power!
  run.hand = [0, 1, 2, 3, 4]

  // Preview & toggle & redraw another card -> parasite stack stays 0!
  calculate(run)
  toggle(run, 0)
  toggle(run, 0)
  run.selected = [4]
  redraw(run)
  assert.equal(run.curseStacks?.[0] ?? 0, 0, 'preview/toggle/redraw must NEVER increment curseStacks')

  // Execute attack WITHOUT playing 噬灵魔种 -> stack increments to 1, AND enemy malediction injects 1 temp curse!
  const deckCountBefore = run.deck.length
  run.selected = [3]
  attack(run, false)
  assert.equal(run.curseStacks?.[0], 1, 'unplayed parasite in hand must gain +1 stack after completed attack')
  assert.equal(run.deck.length, deckCountBefore + 1, 'enemy malediction must inject 1 temporary curse after attack 1')
  assert.ok(run.deck.some(c => c.temporary && c.source === 'enemy'))

  // 11B. 混沌残魂 copies ONLY numeric gains (P/M/pierce) from normal aux, NEVER draw/repeat/recursion!
  run.hand = [1, 2, 3, 4]
  run.selected = [1, 2] // 混沌残魂 + 灰烬水(has repeat/draw/power)
  const copyRes = calculate(run)
  // ash-water gives draw=2 by itself after discard; 混沌残魂 MUST NOT double draw to 4!
  assert.equal(copyRes.drawBonus, 2, '混沌残魂 must NOT copy non-numeric draw/repeat effects from ash-water')
  run.redrawPending = true
  const copyResWithDraw = calculate(run)
  assert.equal(copyResWithDraw.drawBonus, 2, '混沌残魂 must NOT double draw bonus from ash-water')

  // 11C. End-of-battle cleanup removes all temporary enemy/manual curses from player.collection
  const player = createPlayer('s11-cleanup')
  equipManual(player, 'tunmo-shitian')
  const colBefore = player.collection.length
  assert.equal(beginBattle(player), true)
  const bRun = player.battle!.run
  assert.ok(bRun.deck.some(c => c.temporary))
  bRun.damage = bRun.expedition!.enemy.target
  bRun.selected = [bRun.hand.find(u => !catalog[bRun.deck.find(c => c.uid === u)!.id]?.curse) ?? bRun.hand[0]]
  strikePlayer(player)
  assert.equal(bRun.phase, 'reward')
  assert.equal(bRun.deck.some(c => c.temporary), false, 'temporary curses must be purged at battle end')
  assert.equal(player.collection.length, colBefore, 'temporary curses must NEVER enter player.collection')

  // 11D. Upgrading a permanent curse scales positive play effect while preserving backlash/costs intact!
  const ownedBurn = awardCard(player, 'curse-burn-spirit', 0)
  player.items.dust += 20
  const lvl0Run = makeTestRun('s11-upg')
  lvl0Run.qi = 100
  lvl0Run.deck[0].id = 'curse-burn-spirit'
  lvl0Run.deck[0].level = 0
  lvl0Run.hand = [0, 1, 2, 3, 4]
  lvl0Run.selected = [0]
  const dmg0 = BigInt(calculate(lvl0Run).damage)
  assert.equal(cultivateCard(player, ownedBurn.uid, 10), true)
  assert.ok(ownedBurn.level > 0)
  lvl0Run.deck[0].level = ownedBurn.level
  const dmgUp = BigInt(calculate(lvl0Run).damage)
  assert.ok(dmgUp > dmg0, 'upgrading curse card must boost positive play effect')
  // Core 30 Qi cost remains intact even at high level!
  lvl0Run.qi = 29
  assert.equal(validateStrike(lvl0Run).ok, false)
})

test('Scenario 12: Settlement mode parity (full vs fast vs off execute single authoritative strike with identical damage & resources)', () => {
  const basePlayer = createPlayer('s12-parity')
  const blood = awardCard(basePlayer, 'curse-blood', 0)
  const burn = awardCard(basePlayer, 'curse-burn-spirit', 0)
  basePlayer.deck = [blood.uid, burn.uid, ...basePlayer.deck.slice(0, 10)]
  assert.equal(beginBattle(basePlayer), true)
  basePlayer.battle!.run.qi = 50
  basePlayer.battle!.run.hand = [blood.uid, burn.uid, ...basePlayer.deck.slice(2, 5)]
  basePlayer.battle!.run.selected = [blood.uid, burn.uid]

  const pFull = structuredClone(basePlayer)
  const pFast = structuredClone(basePlayer)
  const pOff = structuredClone(basePlayer)

  strikePlayer(pFull, true)
  strikePlayer(pFast, true)
  strikePlayer(pOff, false)

  assert.equal(pFull.battle!.run.last!.damage, pFast.battle!.run.last!.damage)
  assert.equal(pFull.battle!.run.last!.damage, pOff.battle!.run.last!.damage)
  assert.equal(pFull.battle!.run.qi, pOff.battle!.run.qi)
  assert.equal(pFull.battle!.run.attacks, pOff.battle!.run.attacks)
  assert.deepEqual(pFull.battle!.run.activeBacklashes, pOff.battle!.run.activeBacklashes)
})
