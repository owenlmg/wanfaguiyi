import { writeFileSync } from 'node:fs'
import {
  applyDeckTrim, beginBattle, beginTrial, breakRealm, breakthroughReady,
  chooseBranch, createPlayer, cultivateCard, deckCapacityFor, editDeck, equipCard,
  isDeckOverCapacity, pendingBranches, raiseStar, recommendDeckUids,
  starPlan, strikePlayer, takeOpportunity, trainingRemaining
} from '../src/campaign'
import type { Player } from '../src/campaign'
import { calculate, canRedraw, catalog, currentEnemyPhase, daoArtById, gearSlots, paths, redraw, rulesForRun, toggleDaoArt } from '../src/engine'
import { chapterFor, encounterFor, realmName } from '../src/world'
import { combinations } from '../src/selection'

function best(player: Player, aggressive: boolean) {
  const run = player.battle!.run
  const rules = rulesForRun(run)
  let value = -1n
  let damage = 0n
  let selected: number[] = []
  for (const combo of combinations(run.hand, rules.maxPlayCards, rules.allowZeroCards)) {
    run.selected = combo
    const result = calculate(run, false)
    const hit = BigInt(result.damage)
    const score = aggressive ? hit : hit + BigInt(result.drawBonus ?? 0) * 6n + BigInt(result.growth ?? 0) * BigInt(run.attacks)
    if (score > value) {
      value = score
      selected = combo
      damage = hit
    }
  }
  run.selected = selected
  return damage
}

function fight(player: Player, stage: number, aggressive: boolean, mode: 'battle' | 'trial' = 'battle') {
  if (isDeckOverCapacity(player)) applyDeckTrim(player, recommendDeckUids(player))
  if (!(mode === 'trial' ? beginTrial(player) : beginBattle(player, stage))) {
    throw new Error('Invalid simulation battle')
  }
  const run = player.battle!.run
  const rules = rulesForRun(run)
  while (run.phase === 'battle') {
    const phase = currentEnemyPhase(run)
    const art = run.daoArt ? daoArtById[run.daoArt] : undefined
    if (rules.allowSkill && art && (run.qi ?? 0) >= rules.skillEnergyMax && !run.daoArtArmed) {
      if (art.instant || phase?.kind === 'expose' || run.attacks <= 2) {
        toggleDaoArt(run)
      }
    }
    const curseUids = run.hand.filter(uid => {
      const copy = run.deck.find(c => c.uid === uid)
      return Boolean(copy && catalog[copy.id]?.curse)
    })
    if (curseUids.length) {
      run.selected = curseUids.slice(0, rules.maxPlayCards)
      if (canRedraw(run)) redraw(run)
    }
    const bestDamage = best(player, aggressive)
    const remaining = BigInt(run.expedition!.enemy.target) - BigInt(run.damage)
    if (bestDamage * BigInt(run.attacks) < remaining * 11n / 10n) {
      const keep = run.selected
      const rejects = run.hand.filter(uid => !keep.includes(uid)).slice(0, rules.maxPlayCards)
      run.selected = rejects.length ? rejects : run.hand.slice(0, 1)
      if (canRedraw(run)) {
        redraw(run)
        if (rules.allowSkill && art && !art.instant && (run.qi ?? 0) >= rules.skillEnergyMax && !run.daoArtArmed && (phase?.kind === 'expose' || run.attacks <= 2)) {
          toggleDaoArt(run)
        }
        best(player, aggressive)
      }
    }
    strikePlayer(player, false)
  }
  return run
}

function camp(player: Player, affinity: string) {
  const available = player.pending?.choices
  if (available) {
    const weights: Record<string, number> = {
      blessing: 29, purge: 22, forget: 20, material: 19, gear: 16, relic: 15, aux: 13,
      resonance: 12, advance: 6, curse: 0, 'level-pick': 28, 'star-up': 26, 'quality-up': 25,
      'manual-enlighten': 24, 'gear-forge': 23, 'xp-random': 21, 'dupe-convert': 20,
      'cultivation-pill': 18, 'xp-transfer': 15, 'unlock-manual': 26, 'unlock-treasure': 24,
      'unlock-card': 14, 'temp-boon': 19, 'risk-boon': 14
    }
    const pick = available.map((item, index) => ({
      item,
      index,
      weight: (weights[item.kind] ?? 12) + item.quality * 3 + (catalog[item.id]?.tags.includes(affinity) ? 8 : 0)
    })).sort((a, b) => b.weight - a.weight)[0]
    const previous = player.nextUid
    const purgeTarget = (pick.item.kind === 'purge' || pick.item.kind === 'forget')
      ? player.collection.filter(item => player.deck.includes(item.uid)).sort((a, b) =>
        (a.level + a.quality * 2 + Number(catalog[a.id].tags.includes(affinity)) * 4) -
        (b.level + b.quality * 2 + Number(catalog[b.id].tags.includes(affinity)) * 4))[0]?.uid
      : undefined
    const levelTarget = pick.item.kind === 'level-pick'
      ? player.collection.filter(c => player.gear.includes(c.uid) || player.deck.includes(c.uid)).sort((a, b) => b.quality - a.quality || a.level - b.level)[0]?.uid
      : undefined
    takeOpportunity(player, pick.index, purgeTarget ?? levelTarget)
    if (player.nextUid > previous) {
      const card = player.collection[player.collection.length - 1]
      const options = player.gear.map((uid, index) => ({ card: player.collection.find(item => item.uid === uid)!, index }))
        .filter(item => gearSlots[item.index] === catalog[card.id].slot)
      if (options.length) {
        const weakest = options.sort((a, b) => a.card.level - b.card.level)[0]
        const newAffinity = catalog[card.id].tags.includes(affinity)
        const oldAffinity = catalog[weakest.card.id].tags.includes(affinity)
        if (card.level + card.quality + Number(newAffinity) * 3 >= weakest.card.level + Number(oldAffinity) * 3) {
          equipCard(player, weakest.index, card.uid)
        }
      } else if (catalog[card.id].slot === '辅助' && (catalog[card.id].tags.includes(affinity) || card.quality >= 2)) {
        const cap = deckCapacityFor(player)
        if (player.deck.length >= cap) {
          const weakest = player.collection.filter(item => player.deck.includes(item.uid) && !catalog[item.id].curse).sort((a, b) =>
            a.level + Number(catalog[a.id].tags.includes(affinity)) * 3 - b.level - Number(catalog[b.id].tags.includes(affinity)) * 3)[0]
          if (weakest && weakest.level <= card.quality + 2) editDeck(player, weakest.uid)
        }
        if (player.deck.length < cap) editDeck(player, card.uid)
      }
    }
    if (isDeckOverCapacity(player)) applyDeckTrim(player, recommendDeckUids(player))
  }
  if (player.items.dust >= 2) {
    const slot = player.items.dust % 2 === 0 ? 0 : 2
    cultivateCard(player, player.gear[slot], Math.min(4, player.items.dust))
  }
  for (const uid of [...player.gear, ...player.deck]) {
    if (starPlan(player, uid).enabled) raiseStar(player, uid)
    const card = player.collection.find(copy => copy.uid === uid)!
    const selectedBranch = affinity === '弃牌' ? 'spark' : affinity === '共鸣' || affinity === '五行' ? 'harmony' : 'iron'
    for (const level of pendingBranches(card)) chooseBranch(player, uid, level, selectedBranch)
  }
}

export function simulateCampaign(samples: number, limit: number) {
  const realms = Array.from({ length: Math.ceil(limit / 20) }, (_, index) => ({
    realm: realmName(index), entered: 0, clears: 0, attempts: 0, wins: 0, oneHit: 0, winningAttacks: 0, damage: 0n, target: 0n
  }))
  const runs: { seed: string; path: string; frontier: number; playerRealm: number; retries: number; training: number; peak: string; collection: number; stars: number; gearLevel: number }[] = []
  const groups = Object.fromEntries(['通用', ...paths.map(path => path.name)].map(name =>
    [name, Array.from({ length: realms.length }, () => ({ wins: 0, attempts: 0, completed: 0, levels: 0, power: 0n }))]))
  const meanGearLevel = (player: Player) => player.gear.reduce((sum, uid) => sum + player.collection.find(card => card.uid === uid)!.level, 0) / player.gear.length

  for (let i = 0; i < samples; i++) {
    const seed = 'immortal-' + Math.imul(i + 1, 0x9e3779b1).toString(36)
    const path = i % 7 === 0 ? undefined : paths[i % 7 - 1]
    const player = createPlayer(seed, path?.id)
    const pathName = path?.name ?? '通用'
    let retries = 0
    let training = 0
    let consecutive = 0
    while (player.frontier < limit && consecutive < 7) {
      const stage = player.frontier
      const index = chapterFor(stage)
      const stats = realms[index]
      if (stage % 20 === 0 && consecutive === 0) stats.entered++
      const run = fight(player, stage, i % 2 === 0)
      stats.attempts++
      const group = groups[pathName][index]
      group.attempts++
      stats.damage += BigInt(run.damage)
      stats.target += BigInt(run.expedition!.enemy.target)
      if (player.frontier > stage) {
        stats.wins++
        const attacksUsed = run.expedition!.attacks - run.attacks
        if (attacksUsed === 1) stats.oneHit++
        stats.winningAttacks += attacksUsed
        group.wins++
        if ((stage + 1) % 20 === 0) stats.clears++
        consecutive = 0
        camp(player, path?.tag ?? '')
        if (player.breakthrough !== null) {
          for (let attempt = 0; attempt < 7 && !player.trialPassed; attempt++) {
            if (breakthroughReady(player)) {
              const trial = fight(player, stage, true, 'trial')
              if (trial.phase !== 'reward') {
                retries++
                fight(player, Math.max(0, stage - 1), true)
                training++
                camp(player, path?.tag ?? '')
              }
            } else {
              fight(player, Math.max(0, stage - 1), true)
              training++
              camp(player, path?.tag ?? '')
            }
          }
          if (!breakRealm(player)) break
        }
        if ((stage + 1) % 20 === 0 || stage + 1 === limit) {
          group.completed++
          group.levels += meanGearLevel(player)
          group.power += BigInt(player.power)
        }
      } else {
        retries++
        consecutive++
        const available = Array.from({ length: Math.min(stage, 10) }, (_, idx) => stage - idx - 1).find(s => trainingRemaining(player, s) > 0)
        if (available !== undefined) {
          fight(player, available, true)
          training++
          camp(player, path?.tag ?? '')
        }
      }
    }
    runs.push({
      seed,
      path: pathName,
      frontier: player.frontier,
      playerRealm: player.realm,
      retries,
      training,
      peak: player.peak,
      collection: player.collection.length,
      stars: player.collection.reduce((sum, card) => sum + card.stars, 0),
      gearLevel: Math.round(meanGearLevel(player) * 10) / 10
    })
  }

  return {
    samples,
    limit,
    reachedLimit: runs.filter(run => run.frontier === limit).length,
    ascended: runs.filter(run => run.playerRealm >= 9).length,
    retries: runs.reduce((sum, run) => sum + run.retries, 0),
    training: runs.reduce((sum, run) => sum + run.training, 0),
    peak: runs.reduce((bestPeak, run) => BigInt(run.peak) > BigInt(bestPeak) ? run.peak : bestPeak, '0'),
    realms: realms.map(({ damage, target, ...realm }, index) => ({
      ...realm,
      oneHitPercent: realm.wins ? Math.round(1000 * realm.oneHit / realm.wins) / 10 : 0,
      meanWinningAttacks: realm.wins ? Math.round(100 * realm.winningAttacks / realm.wins) / 100 : 0,
      sampleBossTarget: encounterFor('reference', (index + 1) * 20 - 1).target,
      meanDamage: realm.attempts ? String(damage / BigInt(realm.attempts)) : '0',
      meanTarget: realm.attempts ? String(target / BigInt(realm.attempts)) : '0'
    })),
    builds: Object.entries(groups).map(([name, data]) => ({
      name,
      runs: runs.filter(run => run.path === name).length,
      cleared: runs.filter(run => run.path === name && run.frontier === limit).length,
      checkpoints: data.map(({ levels, power, ...stats }, index) => ({
        realm: realmName(index),
        ...stats,
        winRate: stats.attempts ? Math.round(stats.wins * 10000 / stats.attempts) / 100 : null,
        averageGearLevel: stats.completed ? Math.round(levels * 10 / stats.completed) / 10 : null,
        averagePermanentPower: stats.completed ? String(power / BigInt(stats.completed)) : null
      }))
    })),
    runs
  }
}

if (process.argv[1]?.endsWith('campaign-simulate.ts')) {
  const samples = Number(process.argv[2] ?? 56)
  const limit = Number(process.argv[3] ?? 220)
  if (![samples, limit].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('样本和关卡上限需为正整数')
  const result = simulateCampaign(samples, limit)
  if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify(result, null, 2) + '\n')
  const { runs, builds, ...summary } = result
  console.log(JSON.stringify(summary, null, 2))
}
