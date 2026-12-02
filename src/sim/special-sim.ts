import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { CARD_BY_ID, CARDS_48 } from '../data/cards'
import { ENEMIES_44, getEndlessEnemyMaxHp, getTraitsForEnemy } from '../data/enemies'
import { EVOLUTIONS_720 } from '../data/evolutions'
import { executeStrike, initBattle } from '../engine/combat'
import {
  canBreakthroughCard,
  canStartRealmBreakthrough,
  claimOpportunityChoice,
  closeReincarnationSummary,
  createNewPlayerSave,
  cultivateCardWithStones,
  breakthroughCard,
  getActivePreset,
  normalizePreset,
  resolvePendingPicker,
  settleFinishedBattle,
  skipReincarnation,
  startBreakthroughBattle,
  startCandidateBattle,
  startInheritanceBattle,
} from '../engine/progression'
import { getUnlockedTreasureSlots } from '../engine/card-helpers'
import { SeededRNG } from '../engine/rng'
import { EVOLUTION_TIER_KEYS } from '../engine/types'
import type { EvolutionOption, EvolutionTierKey, OwnedCardState, RealmIndex } from '../engine/types'
import {
  ALL_MANUAL_IDS,
  STYLE_ENEMY_TEMPLATES,
  buildSimLoadout,
  defaultStrategyForTier,
  maybeUseTreasuresAndDaoArt,
  pickStrikeUids,
  runSimulatedBattle,
} from './strategies'
import type { SimStrategyId } from './strategies'

const ALL_STRATEGIES: readonly SimStrategyId[] = ['random', 'greedy', 'resonance', 'growth', 'resource', 'search']

function runStrategyComparison() {
  const results: Record<string, { wins: number; battles: number; winRatePct: number; avgDmg: number }> = {}
  for (const strat of ALL_STRATEGIES) {
    let wins = 0
    let battles = 0
    let dmgSum = 0
    for (const realm of [2, 5, 8] as const) {
      for (const m of ALL_MANUAL_IDS) {
        const lo = buildSimLoadout(realm, 5, m, 'standard')
        for (const q of ['普通', '精英', '天骄'] as const) {
          const tpl = STYLE_ENEMY_TEMPLATES['剑'][0]
          const per = strat === 'search' ? 2 : 5
          for (let i = 0; i < per; i++) {
            const res = runSimulatedBattle({
              realm,
              layer: 5,
              loadout: lo,
              enemyTemplateId: tpl,
              enemyQuality: q,
              strategy: strat,
              seed: `strat-${strat}-${realm}-${m}-${q}-${i}`,
            })
            battles++
            if (res.victory) wins++
            dmgSum += res.totalDamage
          }
        }
      }
    }
    results[strat] = {
      wins,
      battles,
      winRatePct: Number(((wins / Math.max(1, battles)) * 100).toFixed(2)),
      avgDmg: Math.round(dmgSum / Math.max(1, battles)),
    }
  }
  return results
}

function run720EvolutionContribution() {
  // For every evolution node (720 total), compare card damage with the node enabled vs without (baseline grade=1 or other option)
  // Using deterministic seeded 8-battle sample at the node's unlock realm.
  const tierToRealm: Record<EvolutionTierKey, RealmIndex> = {
    xuan: 3,
    di: 4,
    tian: 5,
    sheng: 7,
    xian: 9,
  }
  let tested = 0
  let positiveGainCount = 0
  let highImpactCount = 0 // >80% delta
  let lowImpactCount = 0  // <5% delta (includes utility/growth/anti-disrupt/post-battle evos)
  const highImpactNodes: { id: string; cardId: string; name: string; deltaPct: number }[] = []
  const sampleNeutralNodes: { id: string; cardId: string; name: string; deltaPct: number }[] = []

  // Cache baseline average damage per (cardId, tierKey)
  const baselineCache = new Map<string, number>()

  const gradeToTierKey: Record<string, EvolutionTierKey> = {
    玄品: 'xuan',
    地品: 'di',
    天品: 'tian',
    圣品: 'sheng',
    仙品: 'xian',
  }

  for (const evo of EVOLUTIONS_720) {
    const tk = gradeToTierKey[evo.grade] ?? 'xuan'
    const realm = tierToRealm[tk]
    const cardId = evo.card_id
    const opt = (evo.option ?? 'A') as EvolutionOption
    const def = CARD_BY_ID[cardId]
    const manualId =
      def?.category === 'manual'
        ? cardId
        : cardId === 'card_06' || cardId === 'card_11'
          ? 'card_01'
          : cardId === 'card_09' || cardId === 'card_13'
            ? 'card_02'
            : cardId === 'card_08'
              ? 'card_03'
              : cardId === 'card_07'
                ? 'card_05'
                : 'card_04'

    const baseKey = `${cardId}|${tk}`
    let baseAvg = baselineCache.get(baseKey)
    if (baseAvg === undefined) {
      const baseLo = buildSimLoadout(realm, 5, manualId, 'standard', {
        cardId,
        tierKey: tk,
        option: opt,
      })
      // Remove this specific tier evolution from the tested card for true zero-node baseline
      delete baseLo.cards[cardId].evolutions[tk]
      if (def?.category === 'equipment') {
        baseLo.equipmentId = cardId
        baseLo.useBodyAsWeapon = false
      } else if (def?.category === 'move') {
        baseLo.moveId = cardId
      } else if (def?.category === 'treasure' && !baseLo.treasureIds.includes(cardId)) {
        baseLo.treasureIds = [cardId, ...baseLo.treasureIds.slice(0, 2)]
      }

      let sum = 0
      for (let i = 0; i < 6; i++) {
        const res = runSimulatedBattle({
          realm,
          layer: 5,
          loadout: baseLo,
          enemyTemplateId: STYLE_ENEMY_TEMPLATES['法'][0],
          enemyQuality: '精英',
          strategy: 'greedy',
          seed: `evo-${baseKey}-${i}`,
          maxHpOverride: 1e11,
        })
        sum += res.totalDamage
      }
      baseAvg = sum / 6
      baselineCache.set(baseKey, baseAvg)
    }

    const withLo = buildSimLoadout(realm, 5, manualId, 'standard', {
      cardId,
      tierKey: tk,
      option: opt,
    })
    if (def?.category === 'equipment') {
      withLo.equipmentId = cardId
      withLo.useBodyAsWeapon = false
    } else if (def?.category === 'move') {
      withLo.moveId = cardId
    } else if (def?.category === 'treasure' && !withLo.treasureIds.includes(cardId)) {
      withLo.treasureIds = [cardId, ...withLo.treasureIds.slice(0, 2)]
    }

    let withSum = 0
    for (let i = 0; i < 6; i++) {
      const res = runSimulatedBattle({
        realm,
        layer: 5,
        loadout: withLo,
        enemyTemplateId: STYLE_ENEMY_TEMPLATES['法'][0],
        enemyQuality: '精英',
        strategy: 'greedy',
        seed: `evo-${baseKey}-${i}`,
        maxHpOverride: 1e11,
      })
      withSum += res.totalDamage
    }
    const withAvg = withSum / 6
    const deltaPct = baseAvg > 0 ? Number((((withAvg - baseAvg) / baseAvg) * 100).toFixed(1)) : 0
    tested++
    if (deltaPct > 0.5) positiveGainCount++
    if (deltaPct > 80) {
      highImpactCount++
      highImpactNodes.push({ id: evo.id, cardId, name: evo.effective_rule.slice(0, 24), deltaPct })
    } else if (Math.abs(deltaPct) < 5) {
      lowImpactCount++
      if (sampleNeutralNodes.length < 20) {
        sampleNeutralNodes.push({ id: evo.id, cardId, name: evo.effective_rule.slice(0, 24), deltaPct })
      }
    }
  }

  return {
    tested,
    positiveGainCount,
    highImpactCount,
    lowImpactCount,
    highImpactNodes: highImpactNodes.sort((a, b) => b.deltaPct - a.deltaPct).slice(0, 15),
    sampleNeutralNodes,
  }
}

function runMainlineCampaignSim(policy?: SimStrategyId) {
  // Simulates full campaign from Realm 1 Layer 1 -> Realm 9 Layer 9 -> 9-Heaven Tribulation Ascension
  // for all 5 manuals using the actual progression + combat engines!
  const summary: Record<
    string,
    {
      name: string
      ascended: boolean
      totalBattles: number
      totalWins: number
      finalRealm: number
      finalLayer: number
      reincarnations: number
    }
  > = {}

  for (const manualId of ALL_MANUAL_IDS) {
    const save = createNewPlayerSave({
      slotId: 1,
      name: `试炼者-${manualId}`,
      starterManualId: manualId,
      seed: `camp-${manualId}-v4`,
    })
    const rng = new SeededRNG(`camp-ai-${manualId}`)
    const strat = policy ?? defaultStrategyForTier('standard', manualId)
    let btCooldown = 0
    let lastBattleLost = false

    let guard = 0
    while (!save.ascended && guard < 3500) {
      guard++

      // Resolve any pending pickers (e.g. first treasure at 筑基, new aux cards)
      if (save.pendingPicker) {
        const opt = save.pendingPicker.options[0] ?? null
        resolvePendingPicker(save, opt)
      }
      if (save.pendingEvent) save.pendingEvent = null
      if (save.reincarnation) {
        if (!save.reincarnation.summaryApplied) skipReincarnation(save)
        closeReincarnationSummary(save)
      }

      // Auto-equip newly unlocked treasures & natal slots cleanly
      const preset = getActivePreset(save)
      if (manualId === 'card_03' && save.realm >= 2) {
        preset.useBodyAsWeapon = true
      }
      const maxTreasures = getUnlockedTreasureSlots(save.realm, preset.manualId)
      if (preset.treasureIds.length < maxTreasures) {
        const ownedTreasures = Object.keys(save.ownedCards).filter(
          id => CARD_BY_ID[id]?.category === 'treasure' && !preset.treasureIds.includes(id),
        )
        for (const tid of ownedTreasures) {
          if (preset.treasureIds.length < maxTreasures) preset.treasureIds.push(tid)
        }
      }
      if (save.realm >= 3 && preset.natalAuxIds.length === 0 && preset.enabledAuxIds.length > 0) {
        preset.natalAuxIds = [preset.enabledAuxIds[0]]
      }
      if (save.realm >= 6 && preset.natalAuxIds.length < 2 && preset.enabledAuxIds.length > 1) {
        preset.natalAuxIds = preset.enabledAuxIds.slice(0, 2)
      }
      if (save.realm >= 5 && !preset.natalTreasureId && preset.treasureIds.length > 0) {
        preset.natalTreasureId = preset.treasureIds[0]
      }
      normalizePreset(save, preset)

      // Spend spirit stones prioritizing core fixed cards first, then active aux cards (100/exp, 300/mastery)
      const coreIds = [
        preset.manualId,
        ...(preset.equipmentId && !preset.useBodyAsWeapon ? [preset.equipmentId] : []),
        preset.moveId,
        ...preset.treasureIds,
      ]
      const activeIds = [...coreIds, ...preset.enabledAuxIds]
      // First pass: breakthrough any eligible cards, and check if a core card needs 300-stone mastery
      let savingForMastery = false
      for (const cid of activeIds) {
        const card = save.ownedCards[cid]
        if (!card || card.grade >= 6) continue
        const chk = canBreakthroughCard(save, cid)
        if (chk.can) {
          const evoOpt: EvolutionOption =
            cid === 'card_11'
              ? 'A'
              : manualId === 'card_02'
                ? 'C'
                : manualId === 'card_05'
                  ? 'B'
                  : 'A'
          breakthroughCard(save, cid, evoOpt)
        } else if (chk.reason?.includes('参悟')) {
          if (save.spiritStones >= 300) {
            cultivateCardWithStones(save, cid, 'mastery', Math.min(3, Math.floor(save.spiritStones / 300)))
          } else if (coreIds.includes(cid)) {
            savingForMastery = true
          }
        }
      }
      // Second pass: invest stones into lowest-level core cards first, then aux (avoid starving 300-stone mastery!)
      if (!savingForMastery) {
        const levelCapForRealm = Math.min(70, save.realm * 10)
        for (const cid of activeIds) {
          const card = save.ownedCards[cid]
          if (!card || card.level >= levelCapForRealm) continue
          if (save.spiritStones >= 500) {
            cultivateCardWithStones(save, cid, 'exp', 5)
          } else if (save.spiritStones >= 100) {
            cultivateCardWithStones(save, cid, 'exp', 1)
          }
        }
      }

      // Check breakthrough / tribulation readiness or unlock extra treasure via inheritance
      const bt = canStartRealmBreakthrough(save)
      const missingTreasure =
        preset.treasureIds.length < maxTreasures
          ? ['card_14', 'card_15', 'card_16', 'card_17', 'card_18'].find(
              tid => !save.ownedCards[tid] && (CARD_BY_ID[tid]?.unlockRealm ?? 99) <= save.realm,
            )
          : undefined
      if (bt.can && btCooldown <= 0) {
        startBreakthroughBattle(save)
      } else if (missingTreasure && btCooldown <= 0 && guard % 15 === 0) {
        try {
          startInheritanceBattle(save, missingTreasure)
        } catch {
          const safe = save.enemyCandidates.filter(c => !c.isLethal).sort((a, b) => b.baseCultivation - a.baseCultivation)
          const chosen = safe[0] ?? save.enemyCandidates[0]
          if (!chosen) break
          startCandidateBattle(save, chosen.candidateId)
        }
      } else {
        if (btCooldown > 0) btCooldown--
        const cands = save.enemyCandidates
        // Realistic player: if previous fight was a loss, switch to the easiest safe target instead of banging head on the same Elite
        const safe = cands.filter(c => !c.isLethal)
        const pool = safe.length > 0 ? safe : cands
        const chosen = lastBattleLost
          ? pool.slice().sort((a, b) => a.maxHp - b.maxHp)[0]
          : (pool
              .filter(c => c.quality === '普通' || c.quality === '平庸' || c.quality === '精英')
              .sort((a, b) => b.baseCultivation - a.baseCultivation)[0] ?? pool[0])
        if (!chosen) break
        startCandidateBattle(save, chosen.candidateId)
      }

      // Execute battle using real engine (including Dao Art & Treasures!)
      const battle = save.activeBattle!
      let strikeGuard = 0
      while (battle.status === 'ongoing' && strikeGuard < 25) {
        strikeGuard++
        maybeUseTreasuresAndDaoArt(battle, strat)
        const uids = pickStrikeUids(battle, strat, rng)
        if (uids.length === 0) break
        executeStrike(battle, uids)
      }

      const wasBt = battle.mode === 'breakthrough' || battle.mode === 'tribulation'
      const won = battle.status === 'victory'
      lastBattleLost = !won
      settleFinishedBattle(save)
      if (wasBt && !won) {
        btCooldown = 6 // Farm 6 safe battles to level up before retrying breakthrough
      }

      // Auto-claim best immediate growth/card opportunity if pending
      if (save.pendingReward && !save.pendingReward.claimed) {
        const choices = save.pendingReward.choices
        const prefer = choices.find(c => c.category === '天地造化' || c.category === '上古传承') ?? choices[0]
        if (prefer) claimOpportunityChoice(save, prefer.name)
      }
    }

    summary[manualId] = {
      name: CARD_BY_ID[manualId]?.name ?? manualId,
      ascended: save.ascended,
      totalBattles: save.stats.totalBattles,
      totalWins: save.stats.totalWins,
      finalRealm: save.realm,
      finalLayer: save.layer,
      reincarnations: save.stats.reincarnationCount,
    }
  }

  return summary
}

function runEndlessProgressionSim() {
  const results: Record<string, { name: string; maxFloorCleared: number; avgDmgFloor1: number }> = {}
  for (const manualId of ALL_MANUAL_IDS) {
    const lo = buildSimLoadout(9, 9, manualId, 'advanced')
    const strat = defaultStrategyForTier('advanced', manualId)
    let maxFloor = 0
    let dmgF1 = 0

    const styleReps = (['剑', '法', '体', '器', '魔'] as const).map(
      st => ENEMIES_44.find(e => e.type === '核心修士' && e.style === st) ?? ENEMIES_44[0],
    )
    for (let floor = 1; floor <= 60; floor++) {
      // Fair paired-seed 5-style round-robin per floor (avoids single-style RNG coin-flip on floor 5)
      let wins = 0
      let dmgSum = 0
      for (let i = 0; i < 5; i++) {
        const tpl = styleReps[(floor + i) % styleReps.length]
        const hp = getEndlessEnemyMaxHp(floor, tpl.hpFactor)
        const res = runSimulatedBattle({
          realm: 9,
          layer: 9,
          loadout: lo,
          enemyTemplateId: tpl.id,
          enemyQuality: floor % 10 === 0 ? '绝世' : floor % 5 === 0 ? '天骄' : '精英',
          strategy: strat,
          seed: `endless-f${floor}-${i}`,
          maxHpOverride: hp,
          mode: 'endless',
          endlessFloor: floor,
          playerAscended: true,
          playerDaoLevel: floor * 2,
        })
        if (res.victory) wins++
        dmgSum += res.totalDamage
      }
      if (floor === 1) dmgF1 = Math.round(dmgSum / 5)
      if (wins >= 2) {
        maxFloor = floor
      } else {
        break
      }
    }

    results[manualId] = {
      name: CARD_BY_ID[manualId]?.name ?? manualId,
      maxFloorCleared: maxFloor,
      avgDmgFloor1: dmgF1,
    }
  }
  return results
}

function runHighRiskComboStressTests() {
  // 10 high-risk extreme combos from V4 specification
  const combos: { name: string; manualId: string; equipId: string | null; moveId: string; treasures: string[]; aux: string[]; evo: EvolutionOption }[] = [
    { name: '太阴+破军', manualId: 'card_05', equipId: 'card_07', moveId: 'card_11', treasures: ['card_14', 'card_16'], aux: ['card_46', 'card_19', 'card_34', 'card_36', 'card_44', 'card_20', 'card_21', 'card_22', 'card_23', 'card_24', 'card_37', 'card_41'], evo: 'A' },
    { name: '水镜+乾坤镜+岁月', manualId: 'card_02', equipId: 'card_09', moveId: 'card_13', treasures: ['card_15', 'card_18', 'card_14'], aux: ['card_30', 'card_48', 'card_33', 'card_27', 'card_31', 'card_19', 'card_25', 'card_29', 'card_34', 'card_37', 'card_42', 'card_45'], evo: 'A' },
    { name: '长生+光阴轮', manualId: 'card_03', equipId: 'card_08', moveId: 'card_11', treasures: ['card_18', 'card_17', 'card_16'], aux: ['card_27', 'card_25', 'card_26', 'card_29', 'card_34', 'card_35', 'card_38', 'card_39', 'card_40', 'card_48', 'card_19', 'card_37'], evo: 'A' },
    { name: '岁月+光阴轮', manualId: 'card_04', equipId: 'card_10', moveId: 'card_12', treasures: ['card_18', 'card_15', 'card_17'], aux: ['card_48', 'card_27', 'card_30', 'card_31', 'card_32', 'card_33', 'card_34', 'card_37', 'card_40', 'card_43', 'card_45', 'card_47'], evo: 'B' },
    { name: '御风+独剑', manualId: 'card_01', equipId: 'card_06', moveId: 'card_11', treasures: ['card_14', 'card_15'], aux: ['card_45', 'card_19', 'card_20', 'card_21', 'card_22', 'card_23', 'card_24', 'card_34', 'card_41', 'card_44', 'card_46', 'card_47'], evo: 'A' },
    { name: '厚德+天工', manualId: 'card_04', equipId: 'card_10', moveId: 'card_11', treasures: ['card_17', 'card_16', 'card_14'], aux: ['card_40', 'card_37', 'card_38', 'card_39', 'card_19', 'card_20', 'card_26', 'card_27', 'card_31', 'card_34', 'card_43', 'card_47'], evo: 'C' },
    { name: '戊土+太阴', manualId: 'card_05', equipId: 'card_10', moveId: 'card_11', treasures: ['card_16', 'card_17'], aux: ['card_39', 'card_46', 'card_37', 'card_38', 'card_40', 'card_19', 'card_34', 'card_36', 'card_44', 'card_45', 'card_47', 'card_48'], evo: 'B' },
    { name: '纯阳+不动', manualId: 'card_03', equipId: 'card_10', moveId: 'card_13', treasures: ['card_16', 'card_17', 'card_14'], aux: ['card_47', 'card_42', 'card_39', 'card_37', 'card_38', 'card_40', 'card_25', 'card_26', 'card_27', 'card_31', 'card_34', 'card_19'], evo: 'A' },
    { name: '劫雷+惊鸿', manualId: 'card_01', equipId: 'card_07', moveId: 'card_12', treasures: ['card_14', 'card_15'], aux: ['card_41', 'card_44', 'card_19', 'card_20', 'card_23', 'card_24', 'card_34', 'card_35', 'card_45', 'card_46', 'card_47', 'card_48'], evo: 'B' },
    { name: '镇岳+金针', manualId: 'card_04', equipId: 'card_06', moveId: 'card_13', treasures: ['card_16', 'card_17', 'card_14'], aux: ['card_43', 'card_20', 'card_19', 'card_21', 'card_22', 'card_37', 'card_38', 'card_39', 'card_40', 'card_26', 'card_27', 'card_31'], evo: 'A' },
  ]

  const reports = []
  for (const c of combos) {
    const cards: Record<string, OwnedCardState> = {}
    const evos: Partial<Record<EvolutionTierKey, EvolutionOption>> = {
      xuan: c.evo, di: c.evo, tian: c.evo, sheng: c.evo, xian: c.evo,
    }
    const allIds = new Set([c.manualId, c.moveId, ...c.treasures, ...c.aux])
    if (c.equipId) allIds.add(c.equipId)
    for (const id of allIds) {
      cards[id] = { cardId: id, level: 70, exp: 0, mastery: 500, grade: 6, evolutions: { ...evos }, timesPlayed: 0, timesWon: 0, bestContribution: 0 }
    }
    let overflow = 0
    let infinite = 0
    let maxDmg = 0
    for (let i = 0; i < 30; i++) {
      const res = runSimulatedBattle({
        realm: 9,
        layer: 9,
        loadout: {
          manualId: c.manualId,
          equipmentId: c.equipId,
          useBodyAsWeapon: false,
          moveId: c.moveId,
          treasureIds: c.treasures,
          natalAuxIds: c.aux.slice(0, 2),
          natalTreasureId: c.treasures[0] ?? null,
          enabledAuxIds: c.aux,
          cards,
        },
        enemyTemplateId: ENEMIES_44[i % ENEMIES_44.length].id,
        enemyQuality: '绝世',
        strategy: 'resource',
        seed: `stress-${c.name}-${i}`,
      })
      if (res.hadOverflow) overflow++
      if (res.hadInfiniteGuard) infinite++
      if (res.totalDamage > maxDmg) maxDmg = res.totalDamage
    }
    reports.push({
      combo: c.name,
      battles: 30,
      overflowCount: overflow,
      infiniteGuardCount: infinite,
      maxTotalDamage: Math.round(maxDmg),
      pass: overflow === 0 && infinite === 0,
    })
  }
  return reports
}

function main() {
  const outArg = process.argv.slice(2).find(a => a.startsWith('--out='))
  const outPath = outArg ? outArg.split('=')[1] : 'reports/v4-special-sim.json'

  if (process.argv.includes('--campaign-search-only')) {
    const campaign = runMainlineCampaignSim('search')
    mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true })
    writeFileSync(outPath, JSON.stringify({ campaign, policy: 'search', maxAttempts: 3500 }, null, 2), 'utf8')
    console.log(campaign)
    return
  }

  console.log('[V4 Special Sim] 1/5 Running 6-strategy comparison...')
  const strategies = runStrategyComparison()
  console.log('  Strategies:', Object.fromEntries(Object.entries(strategies).map(([k, v]) => [k, `${v.winRatePct}%`])))

  console.log('[V4 Special Sim] 2/5 Running 720-evolution individual marginal contribution scan...')
  const evolutions720 = run720EvolutionContribution()
  console.log(`  720 Evos tested=${evolutions720.tested}, positive=${evolutions720.positiveGainCount}, >80%=${evolutions720.highImpactCount}, <5%(utility/cond)=${evolutions720.lowImpactCount}`)

  console.log('[V4 Special Sim] 3/5 Running full mainline Realm 1->9 Ascension campaign for all 5 manuals...')
  const campaign = runMainlineCampaignSim()
  console.log('  Campaign:', Object.fromEntries(Object.entries(campaign).map(([k, v]) => [k, `${v.ascended ? 'ASCENDED' : `R${v.finalRealm}L${v.finalLayer}`} (${v.totalBattles} battles)`])))

  console.log('[V4 Special Sim] 4/5 Running Endless Mode progression across all 5 manuals...')
  const endless = runEndlessProgressionSim()
  console.log('  Endless:', Object.fromEntries(Object.entries(endless).map(([k, v]) => [k, `Floor ${v.maxFloorCleared} (F1 dmg=${v.avgDmgFloor1})`])))

  console.log('[V4 Special Sim] 5/5 Running 10 high-risk extreme combo stress tests...')
  const stressCombos = runHighRiskComboStressTests()
  console.log('  Stress:', stressCombos.every(c => c.pass) ? 'ALL 10/10 PASS (0 overflow, 0 infinite loop)' : 'ISSUES FOUND')

  const report = {
    generatedAt: new Date().toISOString(),
    strategies,
    evolutions720,
    campaign,
    endless,
    stressCombos,
  }
  mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true })
  writeFileSync(path.resolve(outPath), JSON.stringify(report, null, 2), 'utf8')
  console.log(`[V4 Special Sim] Saved to ${outPath}`)
}

main()
