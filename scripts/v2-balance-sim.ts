import { mkdirSync, writeFileSync } from 'node:fs'
import {
  applyDeckTrim, awardCard, beginBattle, createPlayer, equipCard,
  isDeckOverCapacity, recommendDeckUids, strikePlayer
} from '../src/campaign'
import type { Player } from '../src/campaign'
import {
  calculate, canRedraw, canStrike, catalog, currentEnemyPhase, daoArtById,
  redraw, rulesForRun, toggleDaoArt, TREASURE_SLOT_INDEX
} from '../src/engine'
import { manualConfigs, resolveBattleRules } from '../src/rules'
import type { ManualConfig } from '../src/types'
import { combinations } from '../src/selection'
import { realmPower } from '../src/world'

type DeckProfile = 'generic' | 'synergy' | 'mismatch'

type ManualSimRow = {
  id: string
  name: string
  school: string
  fights: number
  clearRate: number
  genericClearRate: number
  synergyClearRate: number
  mismatchClearRate: number
  avgHit: number
  medianHit: number
  p95Hit: number
  avgTotalDamage: number
  avgRemAttacksOnWin: number
  avgSkillCasts: number
  avgDiscards: number
  avgResonancesPerHit: number
  illegalActions: number
  rulesSummary: string
}

const GENERIC_DECK = [
  'flame', 'rain', 'blade', 'stone', 'bolt', 'wind',
  'wood', 'ember', 'ice', 'dust', 'spark', 'leaf',
  'edge', 'tide', 'gust', 'glint'
]

function synergyKitFor(manual: ManualConfig): { equip: string; move: string; treasure: string; deck: string[] } {
  switch (manual.school) {
    case '单牌爆发流':
      return {
        equip: manual.id === 'taibai-sword' ? 'dawn-sword' : 'river-sword',
        move: 'sword-draw',
        treasure: 'wanjian-box',
        deck: ['solo-sword-heart', 'edge', 'blade', 'leaf', 'spark', 'sword-step', 'solo-lantern', 'blade-spark', 'still-flame', 'echo-element-chain', 'qi-surge-charm', 'flame', 'rain', 'stone', 'wind', 'wood']
      }
    case '多牌组合流':
      return {
        equip: 'five-seal-fan',
        move: 'five-form',
        treasure: 'hunyuan-cauldron',
        deck: ['four-formations', 'five-elements-seal', 'rainbow-harmony-charm', 'flame', 'rain', 'blade', 'stone', 'wood', 'bolt', 'wind', 'star-heart', 'heart', 'echo-element-chain', 'qi-surge-charm', 'ember', 'ice']
      }
    case '速攻流':
      return {
        equip: 'thunder-spear',
        move: 'thunder-palm',
        treasure: 'yinyang-mirror',
        deck: ['bolt', 'spark', 'blade', 'flame', 'edge', 'solo-sword-heart', 'qi-surge-charm', 'echo-element-chain', 'rain', 'wind', 'wood', 'stone', 'four-formations', 'five-elements-seal', 'ember', 'ice']
      }
    case '持久战流':
      return {
        equip: 'earth-hammer',
        move: 'palm',
        treasure: 'huitian-jade',
        deck: ['stone', 'wood', 'rain', 'flame', 'blade', 'echo-element-chain', 'qi-surge-charm', 'heart', 'stone-heart', 'ember', 'leaf', 'dust', 'wind', 'bolt', 'ice', 'spark']
      }
    case '神通蓄力流':
      return {
        equip: 'cloud-staff',
        move: 'thunder-palm',
        treasure: 'spirit-pearl',
        deck: ['qi-surge-charm', 'wind', 'bolt', 'rain', 'blade', 'flame', 'echo-element-chain', 'spark', 'leaf', 'stone', 'wood', 'ember', 'ice', 'dust', 'heart', 'star-heart']
      }
    case '弃牌运转流':
      return {
        equip: 'ash-blade',
        move: 'ash-kick',
        treasure: 'zijin-gourd',
        deck: ['discard-cinder-talisman', 'ember-heart', 'nine-hearts', 'ash-water', 'ash-wood', 'ember', 'flame', 'spark', 'blade', 'wind', 'qi-surge-charm', 'echo-element-chain', 'rain', 'stone', 'wood', 'bolt']
      }
    case '五行生克流':
      return {
        equip: 'five-seal-fan',
        move: 'five-form',
        treasure: 'hunyuan-cauldron',
        deck: ['five-elements-seal', 'rainbow-harmony-charm', 'echo-element-chain', 'flame', 'rain', 'blade', 'stone', 'wood', 'bolt', 'wind', 'qi-surge-charm', 'spark', 'ember', 'ice', 'leaf', 'dust']
      }
    case '法宝御器流': {
      const treasure = manual.id === 'yubao-zhenjing' ? 'xuanhuang-tower'
        : manual.id === 'wanbao-tianshu' ? 'hunyuan-cauldron'
          : 'dinghai-pearl'
      return {
        equip: 'sword',
        move: 'palm',
        treasure,
        deck: ['treasure-resonance-seal', 'echo-element-chain', 'qi-surge-charm', 'flame', 'rain', 'blade', 'stone', 'wood', 'bolt', 'wind', 'heart', 'ember', 'spark', 'leaf', 'ice', 'dust']
      }
    }
    case '特殊规则流':
      return {
        equip: 'cloud-staff',
        move: 'five-form',
        treasure: 'tianji-plate',
        deck: ['echo-element-chain', 'rainbow-harmony-charm', 'qi-surge-charm', 'five-elements-seal', 'flame', 'rain', 'blade', 'stone', 'wood', 'bolt', 'wind', 'void', 'ember', 'ice', 'spark', 'leaf']
      }
    default: // 均衡流
      return {
        equip: 'river-sword',
        move: 'five-form',
        treasure: 'seal',
        deck: ['echo-element-chain', 'qi-surge-charm', 'flame', 'rain', 'blade', 'stone', 'wood', 'bolt', 'wind', 'heart', 'ember', 'spark', 'leaf', 'ice', 'dust', 'edge']
      }
  }
}

function mismatchKitFor(manual: ManualConfig): { equip: string; move: string; treasure: string; deck: string[] } {
  const hasLowPlay = manual.ruleModifiers.some(m => m.key === 'maxPlayCards' && Number(m.value) <= 2)
  const bansDiscard = manual.ruleModifiers.some(m => m.key === 'maxDiscards' && Number(m.value) === 0)
  return {
    equip: manual.id === 'taibai-sword' ? 'earth-hammer' : 'sword', // deliberately non-sword for Taibai
    move: 'palm',
    treasure: 'lamp',
    deck: hasLowPlay
      ? ['four-formations', 'five-elements-seal', 'rainbow-harmony-charm', 'heart', 'star-heart', 'stone', 'dust', 'ice', 'wood', 'rain', 'flame', 'leaf', 'blade', 'wind', 'bolt', 'spark']
      : bansDiscard
        ? ['discard-cinder-talisman', 'ember-heart', 'nine-hearts', 'ash-water', 'ash-wood', 'stone', 'dust', 'ice', 'wood', 'rain', 'flame', 'leaf', 'blade', 'wind', 'bolt', 'spark']
        : ['solo-sword-heart', 'stone-heart', 'dust', 'ice', 'stone', 'wood', 'leaf', 'rain', 'flame', 'blade', 'wind', 'bolt', 'spark', 'ember', 'edge', 'tide']
  }
}

function buildTestPlayer(seed: string, manual: ManualConfig, profile: DeckProfile, stage: number, clears: number): Player {
  const player = createPlayer(seed)
  const realm = Math.floor(stage / 20)
  player.realm = realm
  player.frontier = stage
  player.power = String(realmPower(realm) + Math.floor(stage * 3))
  player.manualMastery[manual.id] = clears

  const lv = Math.floor(stage / 5)
  const quality = Math.min(3, Math.floor(stage / 18))

  // Equip manual, equipment, move
  const kit = profile === 'synergy'
    ? synergyKitFor(manual)
    : profile === 'mismatch'
      ? mismatchKitFor(manual)
      : { equip: 'sword', move: 'palm', treasure: 'seal', deck: GENERIC_DECK }

  const mCard = manual.id === 'breath' ? player.collection.find(c => c.uid === player.gear[0])! : awardCard(player, manual.id, quality, lv)
  mCard.level = lv
  mCard.quality = quality
  if (manual.id !== 'breath') equipCard(player, 0, mCard.uid)

  const eCard = awardCard(player, kit.equip, quality, lv)
  equipCard(player, 1, eCard.uid)

  const mvCard = awardCard(player, kit.move, quality, lv)
  equipCard(player, 2, mvCard.uid)

  const previewRules = resolveBattleRules({
    manualId: manual.id,
    manualClears: clears,
    realmHandBonus: 0,
    realmRedrawBonus: 0
  })

  if (previewRules.treasureSlots >= 1) {
    const tCard = awardCard(player, kit.treasure, quality, lv)
    equipCard(player, TREASURE_SLOT_INDEX, tCard.uid)
  }

  // Replace deck cleanly with target profile deck up to deckCapacity
  const targetDeckIds = kit.deck.filter(id => Boolean(catalog[id])).slice(0, previewRules.deckCapacity)
  const newDeckUids: number[] = []
  for (const id of targetDeckIds) {
    const c = awardCard(player, id, Math.max(0, quality - 1), Math.max(0, lv - 1))
    newDeckUids.push(c.uid)
  }
  player.deck = newDeckUids
  if (isDeckOverCapacity(player)) applyDeckTrim(player, recommendDeckUids(player))
  return player
}

function chooseBestCombo(player: Player): { selected: number[]; damage: bigint } {
  const run = player.battle!.run
  const rules = rulesForRun(run)
  const combos = combinations(run.hand, rules.maxPlayCards, rules.allowZeroCards)
  let bestVal = -1n
  let bestDamage = 0n
  let bestSel: number[] = combos[0] ?? []

  for (const combo of combos) {
    run.selected = combo
    const res = calculate(run, false)
    const dmg = BigInt(res.damage)
    // Slight preference for qi gain & growth on non-final attacks
    const extra = run.attacks > 1 ? BigInt((res.qiGain ?? 0) * 3 + Number(res.growth ?? '0') * run.attacks * 2) : 0n
    const val = dmg + extra
    if (val > bestVal) {
      bestVal = val
      bestDamage = dmg
      bestSel = combo
    }
  }
  run.selected = bestSel
  return { selected: bestSel, damage: bestDamage }
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p))
  return sorted[idx]
}

export function runV2BalanceSimulation(fightsPerManual = 1000) {
  const rows: ManualSimRow[] = []
  // Stage distribution: early Qi Condensation (0..19) + Foundation (20..39) + Golden Core (40..59)
  const sampleStages = [0, 2, 4, 7, 9, 12, 14, 17, 19, 24, 29, 34, 39, 44, 49, 59]

  for (const manual of manualConfigs) {
    const hits: number[] = []
    let wins = 0
    let genericWins = 0, genericTotal = 0
    let synergyWins = 0, synergyTotal = 0
    let mismatchWins = 0, mismatchTotal = 0
    let totalDamageSum = 0
    let remAttacksOnWin = 0
    let totalSkillCasts = 0
    let totalDiscards = 0
    let totalResonances = 0
    let totalAttacks = 0
    let illegalActions = 0

    for (let i = 0; i < fightsPerManual; i++) {
      const profile: DeckProfile = i < fightsPerManual * 0.4 ? 'generic' : i < fightsPerManual * 0.8 ? 'synergy' : 'mismatch'
      const stage = sampleStages[i % sampleStages.length]
      const clears = profile === 'synergy' ? (i % 4 === 0 ? 30 : i % 3 === 0 ? 10 : 0) : 0
      const seed = `v2sim-${manual.id}-${i}`
      const player = buildTestPlayer(seed, manual, profile, stage, clears)

      if (!beginBattle(player, stage)) {
        illegalActions++
        continue
      }
      const run = player.battle!.run
      const rules = rulesForRun(run)

      // Verify initial rule invariants
      if (run.hand.length > Math.min(7, rules.handSize + 2) || run.attacks !== rules.maxAttacks) illegalActions++
      if (player.deck.length > rules.deckCapacity) illegalActions++

      let skillCasts = 0
      let discards = 0
      let guard = 0

      while (run.phase === 'battle' && guard++ < 12) {
        const phase = currentEnemyPhase(run)
        const art = run.daoArt ? daoArtById[run.daoArt] : undefined

        // Try skill cast when allowed & charged
        if (art && (run.qi ?? 0) >= rules.skillEnergyMax && !run.daoArtArmed) {
          const cast = toggleDaoArt(run)
          if (!rules.allowSkill && cast) illegalActions++
          if (cast) skillCasts++
        }

        // Evaluate best combo; consider discarding if allowed & beneficial (or discard-school!)
        let pick = chooseBestCombo(player)
        const remaining = BigInt(run.expedition!.enemy.target) - BigInt(run.damage)
        const wantsDiscard = (manual.school === '弃牌运转流' && run.usedRedraws < 2) ||
          (pick.damage * BigInt(run.attacks) < remaining * 115n / 100n)

        if (wantsDiscard && (run.redraws > 0 || (run.treasure === 'zijin-gourd' && !run.freeDiscardUsed))) {
          const keep = pick.selected
          const discardTargets = run.hand.filter(uid => !keep.includes(uid)).slice(0, rules.maxPlayCards)
          run.selected = discardTargets.length ? discardTargets : run.hand.slice(0, 1)
          if (canRedraw(run)) {
            if (rules.maxDiscards === 0) illegalActions++
            redraw(run)
            discards++
            // Check skill again after discard qi gain
            if (rules.allowSkill && art && (run.qi ?? 0) >= rules.skillEnergyMax && !run.daoArtArmed && (art.instant || phase?.kind === 'expose' || run.attacks <= 2)) {
              if (toggleDaoArt(run)) skillCasts++
            }
            pick = chooseBestCombo(player)
          }
        }

        if (run.selected.length > rules.maxPlayCards) illegalActions++
        if (!canStrike(run)) {
          // Fallback to selecting first card if zero-card wasn't allowed
          run.selected = run.hand.slice(0, Math.min(1, run.hand.length))
        }
        if (!canStrike(run)) {
          illegalActions++
          break
        }

        const prevRes = calculate(run, false)
        totalResonances += prevRes.matches?.length ?? 0
        strikePlayer(player, false)
        totalAttacks++

        const hitVal = Number(run.last?.damage ?? '0')
        if (!Number.isFinite(hitVal) || hitVal < 0) illegalActions++
        hits.push(hitVal)
      }

      const won = run.phase === 'reward' || player.frontier > stage
      if (won) {
        wins++
        remAttacksOnWin += run.attacks
      }
      if (profile === 'generic') { genericTotal++; if (won) genericWins++ }
      else if (profile === 'synergy') { synergyTotal++; if (won) synergyWins++ }
      else { mismatchTotal++; if (won) mismatchWins++ }

      totalDamageSum += Number(run.damage)
      totalSkillCasts += skillCasts
      totalDiscards += discards
    }

    hits.sort((a, b) => a - b)
    const r = resolveBattleRules({ manualId: manual.id })
    const avgHit = hits.length ? Math.round(hits.reduce((a, b) => a + b, 0) / hits.length) : 0
    rows.push({
      id: manual.id,
      name: manual.name,
      school: manual.school,
      fights: fightsPerManual,
      clearRate: Math.round(wins * 1000 / fightsPerManual) / 10,
      genericClearRate: genericTotal ? Math.round(genericWins * 1000 / genericTotal) / 10 : 0,
      synergyClearRate: synergyTotal ? Math.round(synergyWins * 1000 / synergyTotal) / 10 : 0,
      mismatchClearRate: mismatchTotal ? Math.round(mismatchWins * 1000 / mismatchTotal) / 10 : 0,
      avgHit,
      medianHit: Math.round(percentile(hits, 0.5)),
      p95Hit: Math.round(percentile(hits, 0.95)),
      avgTotalDamage: Math.round(totalDamageSum / fightsPerManual),
      avgRemAttacksOnWin: wins ? Math.round((remAttacksOnWin / wins) * 100) / 100 : 0,
      avgSkillCasts: Math.round((totalSkillCasts / fightsPerManual) * 100) / 100,
      avgDiscards: Math.round((totalDiscards / fightsPerManual) * 100) / 100,
      avgResonancesPerHit: totalAttacks ? Math.round((totalResonances / totalAttacks) * 100) / 100 : 0,
      illegalActions,
      rulesSummary: `手${r.handSize}/出${r.maxPlayCards}/招${r.maxAttacks}/弃${r.maxDiscards}/容${r.deckCapacity}${r.treasureSlots ? '/法宝1' : ''}${!r.allowSkill ? '/禁神通' : ''}`
    })
  }

  return rows
}

function buildMarkdownReport(rows: ManualSimRow[], fightsPerManual: number): string {
  const baseline = rows.find(r => r.id === 'breath') ?? rows[0]
  const totalIllegal = rows.reduce((s, r) => s + r.illegalActions, 0)
  const avgClear = Math.round(rows.reduce((s, r) => s + r.clearRate, 0) / rows.length * 10) / 10
  const avgSynergy = Math.round(rows.reduce((s, r) => s + r.synergyClearRate, 0) / rows.length * 10) / 10
  const sortedByDmg = [...rows].sort((a, b) => b.avgTotalDamage - a.avgTotalDamage)

  const lines: string[] = [
    `# 《万法归一》V2.0 30本核心主功法数值平衡模拟报告`,
    ``,
    `- 模拟规模：**${rows.length} 本主功法 × ${fightsPerManual} 场战斗 = ${(rows.length * fightsPerManual).toLocaleString()} 场实战模拟**`,
    `- 牌组分布：40% 通用牌组（generic） / 40% 流派契合牌组（synergy） / 20% 非契合牌组（mismatch）`,
    `- 关卡覆盖：炼气初期～金丹后期（16 个典型普通/精英/首领节点）`,
    `- 非法操作计数：**${totalIllegal}**（目标 = 0）`,
    `- 全功法平均通关率：**${avgClear}%**（流派契合平均：**${avgSynergy}%**，基准太虚引气诀：**${baseline.clearRate}%** / 均总伤 **${baseline.avgTotalDamage}**）`,
    ``,
    `## 30 本主功法完整模拟数据`,
    ``,
    `| # | 主功法 | 流派 | 核心规则 | 总通关率 | 通用 | 契合 | 逆配 | 均单招伤 | 中位伤 | P95伤 | 均总伤 | 相对基准 | 胜余招 | 均神通 | 均弃牌 | 共鸣/招 | 非法 |`,
    `|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|`
  ]

  rows.forEach((r, idx) => {
    const ratio = baseline.avgTotalDamage ? (r.avgTotalDamage / baseline.avgTotalDamage).toFixed(2) + 'x' : '—'
    lines.push(
      `| ${idx + 1} | ${r.name} | ${r.school} | ${r.rulesSummary} | ${r.clearRate}% | ${r.genericClearRate}% | ${r.synergyClearRate}% | ${r.mismatchClearRate}% | ${r.avgHit} | ${r.medianHit} | ${r.p95Hit} | ${r.avgTotalDamage} | ${ratio} | ${r.avgRemAttacksOnWin} | ${r.avgSkillCasts} | ${r.avgDiscards} | ${r.avgResonancesPerHit} | ${r.illegalActions} |`
    )
  })

  lines.push(
    ``,
    `## 强弱分布与异常监测`,
    ``,
    `- **最高均总伤 Top 5**：${sortedByDmg.slice(0, 5).map(r => `${r.name}（${r.avgTotalDamage}，${r.clearRate}%）`).join('、')}`,
    `- **最低均总伤 Bottom 5**：${sortedByDmg.slice(-5).reverse().map(r => `${r.name}（${r.avgTotalDamage}，${r.clearRate}%）`).join('、')}`,
    `- **强弱比（Top1 / Bottom1）**：${(sortedByDmg[0].avgTotalDamage / Math.max(1, sortedByDmg[sortedByDmg.length - 1].avgTotalDamage)).toFixed(2)}x`,
    `- **契合增益显著性**：${rows.filter(r => r.synergyClearRate >= r.genericClearRate).length}/${rows.length} 本功法在流派契合牌组下通关率 ≥ 通用牌组。`
  )
  return lines.join('\n') + '\n'
}

if (process.argv[1]?.endsWith('v2-balance-sim.ts')) {
  const fights = Number(process.argv[2] ?? 1000)
  const rows = runV2BalanceSimulation(fights)
  mkdirSync('reports', { recursive: true })
  writeFileSync('reports/v2.0-balance-sim.json', JSON.stringify(rows, null, 2) + '\n')
  writeFileSync('reports/v2.0-balance-report.md', buildMarkdownReport(rows, fights))
  const totalIllegal = rows.reduce((s, r) => s + r.illegalActions, 0)
  const baseline = rows.find(r => r.id === 'breath')!
  console.log(`V2.0 Balance Simulation complete: ${rows.length} manuals × ${fights} fights | illegalActions=${totalIllegal}`)
  console.table(rows.map(r => ({
    name: r.name,
    school: r.school,
    clear: `${r.clearRate}%`,
    syn: `${r.synergyClearRate}%`,
    gen: `${r.genericClearRate}%`,
    mis: `${r.mismatchClearRate}%`,
    avgTotal: r.avgTotalDamage,
    vsBase: `${(r.avgTotalDamage / baseline.avgTotalDamage).toFixed(2)}x`,
    skill: r.avgSkillCasts,
    disc: r.avgDiscards,
    illegal: r.illegalActions
  })))
}
