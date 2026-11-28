import fs from 'node:fs'
import path from 'node:path'
import {
  attack, calculate, canStrike, catalog, curseCards, newRun, redraw, rulesForRun, validateStrike
} from '../src/engine'
import { resolveBattleRules } from '../src/rules'

type CardSimRow = {
  id: string
  name: string
  category: string
  baseDmg: number
  normalPlayDmg: number
  holdDmg: number
  specialPlayDmg: number
  specialContext: string
  bestRatio: number
  verdict: string
}

function makeBenchRun(seed: string, manualId = 'breath', wardCut = 0) {
  const run = newRun(seed)
  run.gear[0] = manualId
  run.rules = resolveBattleRules({ manualId })
  run.attacks = run.rules.maxAttacks
  run.redraws = run.rules.maxDiscards
  run.qi = 80
  run.expedition = {
    enemy: {
      stage: 6,
      name: wardCut > 0 ? '玄甲妖王' : '试炼战傀',
      title: '测算木桩',
      realm: '筑基',
      type: '铁甲',
      template: 'golem',
      art: 'golem',
      boss: wardCut > 0,
      target: '999999999',
      ward: wardCut > 0 ? { cut: wardCut, kind: 'always' } : null,
      affixes: []
    },
    handSize: run.rules.handSize,
    redraws: run.rules.maxDiscards,
    attacks: run.rules.maxAttacks,
    bonusM: '0',
    campaignGrowth: false
  }
  return run
}

function evalCardAvgDamage(
  curseId: string,
  setup: (run: ReturnType<typeof makeBenchRun>) => void,
  samples = 80
): number {
  let total = 0
  let valid = 0
  for (let i = 0; i < samples; i++) {
    const run = makeBenchRun(`sim-${curseId}-${i}`)
    setup(run)
    if (!validateStrike(run).ok) continue
    const res = calculate(run, false, true)
    total += Number(res.damage)
    valid++
  }
  return valid > 0 ? Math.round(total / valid) : 0
}

function evaluateAllCurses(): CardSimRow[] {
  const baseRun = makeBenchRun('baseline-normal')
  baseRun.deck[0].id = 'flame'
  baseRun.deck[1].id = 'edge'
  baseRun.deck[2].id = 'wood'
  baseRun.deck[3].id = 'rain'
  baseRun.deck[4].id = 'stone'
  baseRun.hand = [0, 1, 2, 3, 4]
  baseRun.selected = [0, 1, 2]
  const baseDmg = Number(calculate(baseRun, false, false).damage)

  const baseWardRun = makeBenchRun('baseline-ward', 'breath', 50)
  baseWardRun.deck[0].id = 'flame'
  baseWardRun.deck[1].id = 'edge'
  baseWardRun.deck[2].id = 'wood'
  baseWardRun.deck[3].id = 'rain'
  baseWardRun.deck[4].id = 'stone'
  baseWardRun.hand = [0, 1, 2, 3, 4]
  baseWardRun.selected = [0, 1, 2]
  const baseWardDmg = Number(calculate(baseWardRun, false, false).damage)

  const rows: CardSimRow[] = []

  for (const card of curseCards) {
    const category = card.curseMeta?.category ?? (card.tags.includes('双刃') ? '双刃' : '心魔')
    const isGamble = category === '赌博'
    const samples = isGamble ? 120 : 5

    // 1. Standard 3-card play (replacing flame with curse)
    const normalPlayDmg = evalCardAvgDamage(card.id, run => {
      run.deck[0].id = card.id
      run.deck[1].id = 'edge'
      run.deck[2].id = 'wood'
      run.deck[3].id = 'rain'
      run.deck[4].id = 'stone'
      run.hand = [0, 1, 2, 3, 4]
      run.selected = [0, 1, 2]
    }, samples)

    // 2. Holding curse unselected while playing 3 normal cards
    const holdDmg = evalCardAvgDamage(card.id, run => {
      run.deck[0].id = card.id
      run.deck[1].id = 'flame'
      run.deck[2].id = 'edge'
      run.deck[3].id = 'wood'
      run.deck[4].id = 'stone'
      run.hand = [0, 1, 2, 3, 4]
      run.selected = [1, 2, 3]
    }, 3)

    // 3. Specialized optimal tactical context
    let specialContext = '高减伤首领'
    let specialBaseline = baseDmg
    let specialPlayDmg = normalPlayDmg

    if (card.id === 'curse-lone-blade') {
      specialContext = '单牌出招(寂灭魔经)'
      specialPlayDmg = evalCardAvgDamage(card.id, run => {
        run.gear[0] = 'jimie-mojing'
        run.rules = resolveBattleRules({ manualId: 'jimie-mojing' })
        run.deck[0].id = card.id
        run.hand = [0, 1, 2]
        run.selected = [0]
      }, 3)
      const soloBase = makeBenchRun('solo-base', 'jimie-mojing')
      soloBase.deck[0].id = 'flame'
      soloBase.hand = [0, 1, 2]
      soloBase.selected = [0]
      specialBaseline = Number(calculate(soloBase, false, false).damage)
    } else if (card.id === 'curse-five-chaos') {
      specialContext = '5属性齐发(万法归宗)'
      specialPlayDmg = evalCardAvgDamage(card.id, run => {
        run.gear[0] = 'wanfa-guizong'
        run.rules = resolveBattleRules({ manualId: 'wanfa-guizong' })
        run.deck[0].id = card.id
        run.deck[1].id = 'edge'
        run.deck[2].id = 'wood'
        run.deck[3].id = 'rain'
        run.deck[4].id = 'stone'
        run.hand = [0, 1, 2, 3, 4, 5, 6]
        run.selected = [0, 1, 2, 3, 4]
      }, 3)
      const fiveBase = makeBenchRun('five-base', 'wanfa-guizong')
      fiveBase.deck[0].id = 'flame'
      fiveBase.deck[1].id = 'edge'
      fiveBase.deck[2].id = 'wood'
      fiveBase.deck[3].id = 'rain'
      fiveBase.deck[4].id = 'stone'
      fiveBase.hand = [0, 1, 2, 3, 4, 5, 6]
      fiveBase.selected = [0, 1, 2, 3, 4]
      specialBaseline = Number(calculate(fiveBase, false, false).damage)
    } else if (card.id === 'curse-despair-seal') {
      specialContext = '最后1招绝境斩杀'
      specialPlayDmg = evalCardAvgDamage(card.id, run => {
        run.attacks = 1
        run.deck[0].id = card.id
        run.deck[1].id = 'edge'
        run.deck[2].id = 'wood'
        run.hand = [0, 1, 2, 3, 4]
        run.selected = [0, 1, 2]
      }, 3)
    } else if (card.id === 'curse-ward-eye' || card.id === 'curse-tribulation-bolt' || card.id === 'curse-soul-sever' || card.id === 'curse-nether-poison') {
      specialContext = '50%减伤首领'
      specialBaseline = baseWardDmg
      specialPlayDmg = evalCardAvgDamage(card.id, run => {
        run.expedition!.enemy.ward = { cut: 50, kind: 'always' }
        run.deck[0].id = card.id
        run.deck[1].id = 'edge'
        run.deck[2].id = 'wood'
        run.hand = [0, 1, 2, 3, 4]
        run.selected = [0, 1, 2]
      }, samples)
    } else if (card.id === 'curse-devour-seed' || card.id === 'curse-obsession') {
      specialContext = '滞留3层爆发'
      specialPlayDmg = evalCardAvgDamage(card.id, run => {
        run.deck[0].id = card.id
        run.deck[1].id = 'edge'
        run.deck[2].id = 'wood'
        run.curseStacks = { 0: 3 }
        run.hand = [0, 1, 2, 3, 4]
        run.selected = [0, 1, 2]
      }, 3)
    } else if (card.id === 'curse-chaos-remnant') {
      specialContext = '复制高威力辅助牌'
      specialPlayDmg = evalCardAvgDamage(card.id, run => {
        run.deck[0].id = card.id
        run.deck[1].id = 'ember'
        run.deck[2].id = 'wood'
        run.hand = [0, 1, 2, 3, 4]
        run.selected = [0, 1, 2]
      }, 3)
    } else if (card.id === 'curse-demon' || card.id === 'curse-greed') {
      specialContext = '九劫不灭经留手增伤'
      specialPlayDmg = evalCardAvgDamage(card.id, run => {
        run.gear[0] = 'jiujie-bumie'
        run.rules = resolveBattleRules({ manualId: 'jiujie-bumie' })
        run.deck[0].id = card.id
        run.deck[1].id = 'flame'
        run.deck[2].id = 'edge'
        run.deck[3].id = 'wood'
        run.hand = [0, 1, 2, 3, 4]
        run.selected = [1, 2, 3]
      }, 3)
    } else {
      specialContext = '以魔证道诀双牌爆发'
      specialPlayDmg = evalCardAvgDamage(card.id, run => {
        run.gear[0] = 'yimo-zhengdao'
        run.rules = resolveBattleRules({ manualId: 'yimo-zhengdao' })
        run.deck[0].id = card.id
        run.deck[1].id = 'edge'
        run.deck[2].id = 'wood'
        run.hand = [0, 1, 2, 3, 4]
        run.selected = [0, 1]
      }, samples)
    }

    const bestRatio = Math.max(normalPlayDmg / Math.max(1, baseDmg), specialPlayDmg / Math.max(1, specialBaseline))
    const verdict =
      bestRatio >= 1.35 ? '核心爆发收益'
      : bestRatio >= 1.05 ? '明确策略收益'
      : (card.id === 'curse-demon' || card.id === 'curse-greed') ? '经典纯负干扰/魔修燃料'
      : '偏弱待观察'

    rows.push({
      id: card.id,
      name: card.name,
      category,
      baseDmg,
      normalPlayDmg,
      holdDmg,
      specialPlayDmg,
      specialContext,
      bestRatio: Number(bestRatio.toFixed(2)),
      verdict
    })
  }
  return rows
}

type ManualSimRow = {
  id: string
  name: string
  fights: number
  avgTotalDamage: number
  winRatePct: number
  avgCursesPlayed: number
  avgCursesBanished: number
  ratioVsBaseline: number
}

function simulateManual(manualId: string, name: string, curseIds: string[], fights = 250, targetHp = 3200): ManualSimRow {
  let totalDmg = 0
  let wins = 0
  let cursesPlayed = 0
  let cursesBanished = 0

  for (let f = 0; f < fights; f++) {
    const run = makeBenchRun(`manual-${manualId}-${f}`, manualId, 20)
    run.expedition!.enemy.target = String(targetHp)
    // Replace first N deck cards with curseIds (demon deckbuilding)
    for (let i = 0; i < curseIds.length && i < run.deck.length; i++) {
      run.deck[i].id = curseIds[i]
    }
    if (manualId === 'tunmo-shitian') {
      // Simulate battle-start 2 injected curses
      run.deck.push(
        { uid: 9001, id: 'curse-stasis', level: 0, temporary: true, source: 'manual' },
        { uid: 9002, id: 'curse-blood', level: 0, temporary: true, source: 'manual' }
      )
      run.draw.push(9001, 9002)
    }

    let guard = 0
    while (run.phase === 'battle' && guard++ < 12) {
      const rules = rulesForRun(run)
      const handCurses = run.hand.filter(u => catalog[run.deck.find(c => c.uid === u)?.id ?? '']?.curse)
      const handNormals = run.hand.filter(u => !catalog[run.deck.find(c => c.uid === u)?.id ?? '']?.curse)

      // Policy: 吞魔噬天诀 prioritizes banishing curses via redraw first!
      if (manualId === 'tunmo-shitian' && handCurses.length > 0 && run.redraws > 0) {
        run.selected = handCurses.slice(0, Math.min(rules.maxPlayCards, handCurses.length))
        redraw(run)
        continue
      }

      // Build best legal play up to effective maxPlayCards
      const maxPlay = Math.max(1, Math.min(rules.maxPlayCards, run.hand.length))
      let bestCombo: number[] = []
      let bestScore = -1n

      // Candidate combos: greedy + curse-focused subsets
      const candidates: number[][] = []
      if (manualId === 'jiujie-bumie') {
        // Prefer keeping curses unselected in hand & playing normals!
        if (handNormals.length > 0) candidates.push(handNormals.slice(0, maxPlay))
        if (handNormals.length >= 1 && handCurses.length >= 1 && maxPlay >= 2) candidates.push([handNormals[0], handCurses[0]])
      } else if (manualId === 'yimo-zhengdao') {
        // Prioritize playing curses for +60% amplification
        const ordered = [...handCurses, ...handNormals]
        candidates.push(ordered.slice(0, maxPlay))
        if (handCurses.length > 0) candidates.push([handCurses[0]])
        if (handNormals.length > 0) candidates.push(handNormals.slice(0, maxPlay))
      } else {
        candidates.push(run.hand.slice(0, maxPlay))
        if (handNormals.length > 0) candidates.push(handNormals.slice(0, maxPlay))
        if (handCurses.length > 0 && handNormals.length > 0) candidates.push([handCurses[0], ...handNormals.slice(0, maxPlay - 1)])
        if (handCurses.length > 0) candidates.push([handCurses[0]])
      }

      for (const combo of candidates) {
        if (!combo.length) continue
        run.selected = combo
        if (!canStrike(run)) continue
        const res = calculate(run, false, false)
        const dmg = BigInt(res.damage)
        if (dmg > bestScore) {
          bestScore = dmg
          bestCombo = combo
        }
      }
      if (!bestCombo.length) {
        // Fallback single legal card
        const legalSingle = run.hand.find(u => { run.selected = [u]; return canStrike(run) })
        if (legalSingle === undefined) break
        bestCombo = [legalSingle]
      }
      run.selected = bestCombo
      cursesPlayed += bestCombo.filter(u => catalog[run.deck.find(c => c.uid === u)?.id ?? '']?.curse).length
      attack(run, false)
    }

    totalDmg += Number(run.damage)
    if (run.phase === 'reward') wins++
    cursesBanished += run.banishedCursesCount ?? 0
  }

  return {
    id: manualId,
    name,
    fights,
    avgTotalDamage: Math.round(totalDmg / fights),
    winRatePct: Number((wins * 100 / fights).toFixed(1)),
    avgCursesPlayed: Number((cursesPlayed / fights).toFixed(2)),
    avgCursesBanished: Number((cursesBanished / fights).toFixed(2)),
    ratioVsBaseline: 1
  }
}

const curseRows = evaluateAllCurses()
const manualRows: ManualSimRow[] = [
  simulateManual('breath', '太虚引气诀（基准）', []),
  simulateManual('tunmo-shitian', '吞魔噬天诀', ['curse-stasis', 'curse-blood', 'curse-blood-pact', 'curse-devour-seed']),
  simulateManual('jiujie-bumie', '九劫不灭经', ['curse-stasis', 'curse-blood', 'curse-demon', 'curse-obsession']),
  simulateManual('yimo-zhengdao', '以魔证道诀', ['curse-stasis', 'curse-blood', 'curse-borrow-demon', 'curse-reverse-vein'])
]

const baseAvg = manualRows[0].avgTotalDamage
for (const row of manualRows) {
  row.ratioVsBaseline = Number((row.avgTotalDamage / Math.max(1, baseAvg)).toFixed(2))
}

const lines: string[] = [
  '# 《万法归一》劫煞牌与魔修流派自动化平衡仿真报告',
  '',
  '## 1. 25 张劫煞牌风险收益评测表',
  '',
  '| 卡牌 ID | 名称 | 类型 | 常规3牌基准 | 常规出招均值 | 留手滞手均值 | 特化场景 | 特化出招均值 | 最高收益比 | 结论 |',
  '|---|---|---|---:|---:|---:|---|---:|---:|---|'
]
for (const r of curseRows) {
  lines.push(`| \`${r.id}\` | ${r.name} | ${r.category} | ${r.baseDmg} | ${r.normalPlayDmg} | ${r.holdDmg} | ${r.specialContext} | ${r.specialPlayDmg} | ${r.bestRatio}× | ${r.verdict} |`)
}

lines.push(
  '',
  '## 2. 魔修主功法对比基准仿真（250 场/流派，目标血量 3200，20% 减伤）',
  '',
  '| 主功法 | 场次 | 场均总伤害 | 胜率 | 场均打出劫煞 | 场均放逐劫煞 | 相对基准强度 |',
  '|---|---:|---:|---:|---:|---:|---:|'
)
for (const m of manualRows) {
  lines.push(`| ${m.name} (\`${m.id}\`) | ${m.fights} | ${m.avgTotalDamage} | ${m.winRatePct}% | ${m.avgCursesPlayed} | ${m.avgCursesBanished} | ${m.ratioVsBaseline}× |`)
}

const outPath = path.resolve(process.cwd(), 'reports/v2.1-curse-balance-report.md')
fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8')

console.log('=== CURSE CARD SUMMARY ===')
console.table(curseRows.map(r => ({
  name: r.name, cat: r.category, base: r.baseDmg, play: r.normalPlayDmg, hold: r.holdDmg,
  special: `${r.specialContext}:${r.specialPlayDmg}`, ratio: `${r.bestRatio}x`, verdict: r.verdict
})))
console.log('=== DEMON MANUAL BENCHMARK ===')
console.table(manualRows)
console.log('Report written to:', outPath)
