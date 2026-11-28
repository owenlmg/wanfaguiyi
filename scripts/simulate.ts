import { writeFileSync } from 'node:fs'
import {
  attack, breakthroughs, calculate, canRedraw, cards, catalog, claim, claimBreakthrough, enemies, equip, gearSlots,
  newRun, nextStage, paths, redraw, resonances, rulesForRun
} from '../src/engine'
import type { Reward, Run } from '../src/engine'

import { combinations } from '../src/selection'
export { combinations }

const policies = [
  { id: 'general', name: '通用／即时最大伤害', tag: '' },
  ...paths
]
type Policy = typeof policies[number]
type StageStats = { reached: number; clears: number; strikes: number; sum: bigint; peak: bigint }
type PolicyStats = { runs: number; wins: number; stages: StageStats[]; handSizes: number[] }
const freshStage = (): StageStats => ({ reached: 0, clears: 0, strikes: 0, sum: 0n, peak: 0n })
const affinity = (id: string, policy: Policy) => Number(catalog[id].tags.includes(policy.tag))

function choose(state: Run, policy: Policy) {
  let best = -1n
  let bestDamage = -1n
  let selected: number[] = []
  const rules = rulesForRun(state)
  const ids = new Map(state.deck.map(copy => [copy.uid, copy.id]))
  for (const combo of combinations(state.hand, rules.maxPlayCards, rules.allowZeroCards)) {
    state.selected = combo
    const result = calculate(state, false)
    const damage = BigInt(result.damage)
    const tagged = combo.reduce((count, uid) => count + affinity(ids.get(uid)!, policy), 0)
    const bonus = policy.id === 'solo' ? (combo.length === 1 ? 25 : 0)
      : policy.id === 'discard' ? Number(result.growth) * state.attacks * 2
      : policy.id === 'chorus' ? result.matches!.filter(match => match.scope === 'aux').length * 7
      : 0
    const value = policy.id === 'general' ? damage : damage + BigInt(tagged * 7 + bonus + (result.drawBonus ?? 0) * 4)
    if (value > best || (value === best && damage > bestDamage)) {
      best = value
      bestDamage = damage
      selected = combo
    }
  }
  state.selected = selected
  return bestDamage
}
function equipmentCandidate(state: Run, id: string, policy: Policy) {
  const compatible = state.gear.map((equipped, index) => ({ equipped, index })).filter(slot => gearSlots[slot.index] === catalog[id].slot)
  return compatible.sort((a, b) => (affinity(a.equipped, policy) * 4 + (state.gearLevels[a.equipped] ?? 0)) -
    (affinity(b.equipped, policy) * 4 + (state.gearLevels[b.equipped] ?? 0)))[0]
}
function rewardChoice(state: Run, reward: Reward, policy: Policy) {
  const bestCopy = [...state.deck].sort((a, b) => affinity(b.id, policy) - affinity(a.id, policy) || b.level - a.level)[0]
  const weakest = [...state.deck].sort((a, b) => affinity(a.id, policy) - affinity(b.id, policy) || a.level - b.level)[0]
  const multGear = state.gear.find(id => catalog[id].slot === '主功法')!
  if (reward.kind === 'gear') return { score: 6 + 39 * affinity(reward.id!, policy) }
  if (reward.kind === 'add') return { score: 8 + 22 * affinity(reward.id!, policy) }
  if (reward.kind === 'gearUpgrade') return { score: 25, target: multGear }
  if (reward.kind === 'upgrade') return { score: 20 + 5 * affinity(bestCopy.id, policy), target: bestCopy.uid }
  if (reward.kind === 'copy') return { score: 12 + 12 * affinity(bestCopy.id, policy) + bestCopy.level, target: bestCopy.uid }
  if (reward.kind === 'remove') return { score: state.deck.length > 9 && !affinity(weakest.id, policy) ? 19 : 3, target: weakest.uid }
  const resonance = resonances.find(item => item.id === reward.id)!
  const useful = resonance.scope === 'gear'
    ? (resonance.cards?.every(id => state.gear.includes(id)) ?? resonance.tags?.some(tag => tag === policy.tag))
    : policy.id !== 'solo'
  return { score: useful ? 23 : 5 }
}
function breakthroughScore(id: string, policy: Policy) {
  const weights: Record<string, number> = { m: 22, grow: 18, resBoost: 16, hand: 17, redraw: 12, repeat: 14, echo: 12 }
  if (policy.id === 'solo') weights.echo = 28
  if (policy.id === 'discard') weights.redraw = 26
  if (policy.id === 'chorus' || policy.id === 'elements') weights.resBoost = 27
  return breakthroughs.find(item => item.id === id)!.effects.reduce((sum, effect) => sum + weights[effect.op], 0)
}
function average(sum: bigint, count: number) {
  return count ? Number(sum * 100n / BigInt(count)) / 100 : 0
}
function rate(count: number, total: number) {
  return total ? Math.round(count * 10000 / total) / 100 : 0
}

export function simulate(count: number, seedBase = 0) {
  const stages = enemies.map(freshStage)
  const builds = Object.fromEntries(policies.map(policy => [policy.id, { runs: 0, wins: 0, stages: enemies.map(freshStage), handSizes: [0, 0, 0, 0] } as PolicyStats]))
  const usage = Object.fromEntries(cards.map(card => [card.id, { available: 0, used: 0 }]))
  for (let i = 0; i < count; i++) {
    const number = i + seedBase
    const policy = policies[number % policies.length]
    const build = builds[policy.id]
    const state = newRun('v02-' + Math.imul(number + 1, 0x9e3779b1).toString(36), policy.id)
    build.runs++
    while (state.phase === 'battle') {
      const stage = state.stage
      const stageStats = [stages[stage], build.stages[stage]]
      stageStats.forEach(stats => stats.reached++)
      while (state.phase === 'battle') {
        const damage = choose(state, policy)
        const remaining = BigInt(enemies[stage].target) - BigInt(state.damage)
        const rules = rulesForRun(state)
        const mustRedraw = policy.id === 'discard' && state.usedRedraws === 0
        if (state.redraws && rules.maxDiscards > 0 && (mustRedraw || damage < remaining && damage * BigInt(state.attacks) < remaining * 12n / 10n)) {
          const keep = state.selected
          state.selected = state.hand.filter(uid => !keep.includes(uid)).slice(0, rules.maxPlayCards)
          if (!state.selected.length) state.selected = [...keep].slice(0, 1)
          if (canRedraw(state)) redraw(state)
          choose(state, policy)
        }
        while (build.handSizes.length <= state.selected.length) build.handSizes.push(0)
        build.handSizes[state.selected.length]++
        for (const copy of state.deck) {
          if (state.hand.includes(copy.uid)) usage[copy.id].available++
          if (state.selected.includes(copy.uid)) usage[copy.id].used++
        }
        for (const id of state.gear) { usage[id].available++; usage[id].used++ }
        attack(state, false)
        const hit = BigInt(state.last!.damage)
        for (const stats of stageStats) {
          stats.strikes++
          stats.sum += hit
          if (hit > stats.peak) stats.peak = hit
        }
      }
      if ((state.phase as Run['phase']) === 'lost') break
      stageStats.forEach(stats => stats.clears++)
      if ((state.phase as Run['phase']) === 'won') { build.wins++; break }
      const choices = state.rewards.map((reward, index) => ({ reward, index, ...rewardChoice(state, reward, policy) }))
      const choice = choices.sort((a, b) => b.score - a.score)[0]
      claim(state, choice.index, choice.target)
      if (choice.reward.kind === 'gear') {
        const id = choice.reward.id!
        const slot = equipmentCandidate(state, id, policy)
        if (slot && affinity(id, policy) >= affinity(slot.equipped, policy)) equip(state, slot.index, id)
      }
      if (state.breakthroughOffers.length) {
        const pick = [...state.breakthroughOffers].sort((a, b) => breakthroughScore(b, policy) - breakthroughScore(a, policy))[0]
        claimBreakthrough(state, pick)
      }
      nextStage(state)
    }
  }
  const reportStage = (stats: StageStats) => ({
    reached: stats.reached, clears: stats.clears, conversion: rate(stats.clears, stats.reached),
    strikes: stats.strikes, meanDamage: average(stats.sum, stats.strikes), maxDamage: String(stats.peak)
  })
  const hits = stages.reduce((a, b) => a + b.strikes, 0)
  return {
    seeds: count, seedOffset: seedBase,
    meanDamage: average(stages.reduce((a, b) => a + b.sum, 0n), hits),
    maxDamage: String(stages.reduce((peak, stage) => stage.peak > peak ? stage.peak : peak, 0n)),
    stages: stages.map((stage, index) => ({ name: enemies[index].name, target: enemies[index].target, clearRate: rate(stage.clears, count), ...reportStage(stage) })),
    builds: policies.map(policy => ({ id: policy.id, name: policy.name, runs: builds[policy.id].runs, wins: builds[policy.id].wins, winRate: rate(builds[policy.id].wins, builds[policy.id].runs), handSizes: builds[policy.id].handSizes, stages: builds[policy.id].stages.map(reportStage) })),
    cards: cards.map(card => ({ id: card.id, name: card.name, ...usage[card.id], useRate: rate(usage[card.id].used, usage[card.id].available), perAttackRate: rate(usage[card.id].used, hits) }))
  }
}

if (process.argv[1]?.endsWith('/simulate.ts')) {
  const count = Number(process.argv[2] ?? 10000)
  if (!Number.isSafeInteger(count) || count < 1) throw new Error('请输入正整数种子数')
  const report = simulate(count)
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify({ seeds: report.seeds, meanDamage: report.meanDamage, maxDamage: report.maxDamage,
    stages: report.stages.map(({ target, clearRate }) => ({ target, clearRate })),
    builds: report.builds.map(({ name, winRate, wins, runs }) => ({ name, winRate, wins, runs })) }, null, 2))
}
