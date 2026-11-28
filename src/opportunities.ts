import { cards, catalog, describe, manualById, resonances, treasureById } from './engine'
import type { ActiveBoon, BattleRules, Card, Encounter } from './engine'
import { isBoonLegalForRules, opportunityConfig, riskBoonById, riskBoons, tempBoonById, tempBoons } from './corruptions'
import { chapterFor, isBreakthroughStage, progression, stepRng } from './world'
import rewardConfig from './reward-pools.json'
import type { Opportunity, OwnedCard, Player } from './campaign'

export type OpportunityBadge = '新牌' | '培养' | '顿悟' | '升星' | '遗忘' | '灵物' | '赐福' | '试炼' | '资源'

const blessings = Object.fromEntries(rewardConfig.blessings.map(b => [b.id, b]))

export function cardTotalXp(card: OwnedCard, levelThresholdFn: (lv: number) => number): number {
  let total = card.xp
  for (let lv = 0; lv < card.level; lv++) {
    total += levelThresholdFn(lv)
  }
  return total
}

export function forgetRefundDust(card: OwnedCard): number {
  const invested = card.investedXp ?? 0
  if (invested <= 0) return 0
  return Math.floor(invested * opportunityConfig.forget.refundRatio / opportunityConfig.forget.xpPerDust)
}

export function minForgetAuxFloor(rules: BattleRules): number {
  return Math.max(opportunityConfig.forget.minAuxCards, rules.handSize)
}

export function dynamicAuxNewCardWeight(auxCount: number): number {
  for (const bracket of opportunityConfig.auxDeckNewCardWeights) {
    if (auxCount <= bracket.maxAux) return bracket.weight
  }
  return 3
}

export function dynamicForgetWeight(auxCount: number, minFloor: number): number {
  if (auxCount <= minFloor) return 0
  let weight = opportunityConfig.baseWeights.forget
  for (const row of opportunityConfig.auxDeckForgetBoost) {
    if (auxCount >= row.minAux) weight = row.weight
  }
  return weight
}

export function xpGrantForRealm(chapter: number, quality: number): number {
  const table = opportunityConfig.xpScaleByRealm
  const base = table[Math.min(chapter, table.length - 1)] ?? 24
  return Math.round(base * (1 + quality * 0.25))
}

function pickWeightedIndex(player: Player, items: { weight: number }[]): number {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0)
  if (total <= 0) return 0
  let marker = stepRng(player, total)
  for (let i = 0; i < items.length; i++) {
    marker -= Math.max(0, items[i].weight)
    if (marker < 0) return i
  }
  return items.length - 1
}

function rollQuality(player: Player, chapter: number, majorBoss: boolean, minQuality: number): number {
  const boost = Math.min(chapter, 9) * rewardConfig.realmQualityStep
  const weights = (majorBoss ? rewardConfig.bossQuality : rewardConfig.normalQuality)
    .map((w, i) => ({ weight: Math.max(1, i === 0 ? w - boost : i === 2 ? w + boost : w) }))
  return Math.max(minQuality, pickWeightedIndex(player, weights))
}

export function generateTianCiOpportunities(
  player: Player,
  enemy: Encounter,
  rules: BattleRules,
  levelThresholdFn: (lv: number) => number
): Opportunity[] {
  const chapter = chapterFor(enemy.stage)
  const majorBoss = enemy.boss && isBreakthroughStage(enemy.stage)
  const minQuality = majorBoss ? rewardConfig.bossMinimumQuality : enemy.boss ? rewardConfig.rankBossMinimumQuality : 0

  // Check reward-modifier temporary boons (鸿运当头 -> 5 choices, 仙人指路 -> >=1 rare option)
  let choiceCount = 3
  let guaranteeRare = false
  for (const boon of player.activeBoons) {
    if (boon.remaining <= 0) continue
    const def = tempBoonById[boon.id]
    if (!def || def.duration !== 'nextReward') continue
    if (def.effects.rewardChoiceCount && def.effects.rewardChoiceCount > choiceCount) {
      choiceCount = def.effects.rewardChoiceCount
      boon.remaining--
    }
    if (def.effects.guaranteeRareReward) {
      guaranteeRare = true
      boon.remaining--
    }
  }
  player.activeBoons = player.activeBoons.filter(b => b.remaining > 0)

  const ownedIds = new Set(player.collection.map(c => c.id))
  const auxOwned = player.collection.filter(c => catalog[c.id]?.slot === '辅助')
  const auxCount = auxOwned.length
  const minFloor = minForgetAuxFloor(rules)
  const maxLv = opportunityConfig.maxCardLevel
  const maxQ = opportunityConfig.maxCardQuality

  const upgradableCards = player.collection.filter(c => c.level < maxLv)
  const tierUpgradable = player.collection.filter(c => c.quality < maxQ || c.stars < progression.starCopies.length)
  const transferSources = player.collection.filter(c => cardTotalXp(c, levelThresholdFn) >= opportunityConfig.transfer.minSourceXp)
  const equippedManual = player.collection.find(c => c.uid === player.gear[0])
  const equippedGearOrMove = player.collection.filter(c => c.uid === player.gear[1] || c.uid === player.gear[2])

  const unownedAux = cards.filter(c => c.slot === '辅助' && !ownedIds.has(c.id) && (c.minRealm ?? 0) <= chapter)
  const unownedManuals = cards.filter(c => c.slot === '主功法' && !ownedIds.has(c.id) && (c.minRealm ?? 0) <= chapter)
  const unownedEquipMove = cards.filter(c => (c.slot === '装备' || c.slot === '招式') && !ownedIds.has(c.id) && (c.minRealm ?? 0) <= chapter)
  const unownedTreasures = cards.filter(c => c.slot === '法宝' && !ownedIds.has(c.id) && (c.minRealm ?? 0) <= chapter)
  const ownedTreasures = player.collection.filter(c => catalog[c.id]?.slot === '法宝')

  const activeBoonIds = new Set(player.activeBoons.filter(b => b.remaining > 0).map(b => b.id))
  const legalTempBoons = tempBoons.filter(b => !activeBoonIds.has(b.id) && isBoonLegalForRules(b.requires, rules))
  const legalRiskBoons = riskBoons.filter(b => {
    if (activeBoonIds.has(b.id)) return false
    if (!isBoonLegalForRules(b.requires, rules)) return false
    if (b.effects.immediateRareCard && unownedAux.length === 0 && unownedEquipMove.length === 0 && unownedManuals.length === 0) return false
    return true
  })

  type BucketId =
    | 'existingXp'
    | 'duplicateConvert'
    | 'resources'
    | 'forget'
    | 'unlockNew'
    | 'tempBoon'
    | 'upgradeQualityStar'
    | 'rareRisk'

  const base = opportunityConfig.baseWeights
  const auxNewWeight = dynamicAuxNewCardWeight(auxCount)
  const hasAnyUnlock = unownedAux.length > 0 || unownedManuals.length > 0 || unownedEquipMove.length > 0 || unownedTreasures.length > 0
  const forgetWeight = dynamicForgetWeight(auxCount, minFloor)

  // When aux deck grows large, redistribute reduced new-aux weight toward existing-card growth & forget!
  const deckScaleBoost = Math.max(0, 15 - auxNewWeight)
  const bucketDefs: { id: BucketId; weight: number; rare?: boolean }[] = [
    { id: 'existingXp', weight: upgradableCards.length ? base.existingXp + Math.round(deckScaleBoost * 0.6) : 0 },
    { id: 'duplicateConvert', weight: upgradableCards.length ? base.duplicateConvert + Math.round(deckScaleBoost * 0.4) : 0 },
    { id: 'resources', weight: base.resources },
    { id: 'forget', weight: forgetWeight },
    { id: 'unlockNew', weight: hasAnyUnlock ? Math.max(auxNewWeight, unownedManuals.length > 0 ? 8 : 0) : 0 },
    { id: 'tempBoon', weight: legalTempBoons.length ? base.tempBoon : 0 },
    { id: 'upgradeQualityStar', weight: tierUpgradable.length ? base.upgradeQualityStar : 0, rare: true },
    { id: 'rareRisk', weight: legalRiskBoons.length ? base.rareRisk : 0, rare: true }
  ]

  const usedBuckets = new Set<BucketId>()
  const usedSignatures = new Set<string>()
  const choices: Opportunity[] = []

  const buildFromBucket = (bucket: BucketId, index: number): Opportunity | null => {
    const q = rollQuality(player, chapter, majorBoss, index === 0 ? minQuality : 0)
    const xpVal = xpGrantForRealm(chapter, q)

    if (bucket === 'existingXp') {
      // Sub-roll across: 01 灵光一现, 02 醍醐灌顶, 06 大道顿悟, 07 破而后立, 08 天工造化
      const subPoolRaw: { kind: Opportunity['kind']; weight: number }[] = [
        { kind: 'xp-random', weight: 40 },
        { kind: 'level-pick', weight: 22 },
        { kind: 'manual-enlighten', weight: equippedManual && equippedManual.level < maxLv ? 16 : 0 },
        { kind: 'gear-forge', weight: equippedGearOrMove.some(c => c.level < maxLv) ? 14 : 0 },
        { kind: 'xp-transfer', weight: transferSources.length >= 1 && upgradableCards.length >= 2 ? 8 : 0 }
      ]
      const subPool = subPoolRaw.filter(x => x.weight > 0)
      const sub = subPool[pickWeightedIndex(player, subPool)].kind
      if (sub === 'level-pick') {
        return { kind: 'level-pick', id: 'level-pick', quality: Math.max(1, q), amount: 1 }
      }
      if (sub === 'xp-transfer') {
        return { kind: 'xp-transfer', id: 'xp-transfer', quality: Math.max(1, q), amount: Math.round(opportunityConfig.transfer.ratio * 100) }
      }
      if (sub === 'manual-enlighten' && equippedManual) {
        return { kind: 'manual-enlighten', id: equippedManual.id, targetUid: equippedManual.uid, quality: q, amount: xpVal }
      }
      if (sub === 'gear-forge') {
        const pool = equippedGearOrMove.filter(c => c.level < maxLv)
        const target = pool[stepRng(player, pool.length)]
        return { kind: 'gear-forge', id: target.id, targetUid: target.uid, quality: q, amount: Math.round(xpVal * 1.15) }
      }
      const target = upgradableCards[stepRng(player, upgradableCards.length)]
      return { kind: 'xp-random', id: target.id, targetUid: target.uid, quality: q, amount: xpVal }
    }

    if (bucket === 'duplicateConvert') {
      const target = upgradableCards[stepRng(player, upgradableCards.length)]
      return {
        kind: 'dupe-convert',
        id: target.id,
        targetUid: target.uid,
        quality: q,
        amount: Math.round(xpVal * 1.1)
      }
    }

    if (bucket === 'resources') {
      const rollType = stepRng(player, 100)
      if (rollType < 32) {
        // 10 破境灵丹
        return { kind: 'cultivation-pill', id: 'cultivation-pill', quality: q, amount: 18 + chapter * 6 + q * 8 }
      }
      if (rollType < 52 && resonances.length) {
        const res = resonances[stepRng(player, resonances.length)]
        return { kind: 'resonance', id: res.id, quality: q, amount: 1 + (q >= 2 ? 1 : 0) }
      }
      if (rollType < 68) {
        const b = rewardConfig.blessings[stepRng(player, rewardConfig.blessings.length)]
        return { kind: 'blessing', id: b.id, quality: q, amount: q + 1 }
      }
      // 09 天地馈赠
      const matId = q >= 3 ? 'core' : q === 2 ? 'essence' : 'dust'
      const amt = matId === 'dust' ? 4 + q * 3 + chapter : matId === 'essence' ? 1 + (q >= 3 ? 1 : 0) : 1
      return { kind: 'material', id: matId, quality: q, amount: amt }
    }

    if (bucket === 'forget') {
      return { kind: 'forget', id: 'forget-aux', quality: q, amount: Math.round(opportunityConfig.forget.refundRatio * 100) }
    }

    if (bucket === 'unlockNew') {
      // Independently weight manuals / equip+move / treasures vs aux cards so aux growth never starves manuals!
      const subUnlocksRaw: { kind: 'aux' | 'manual' | 'gear' | 'treasure'; weight: number }[] = [
        { kind: 'aux', weight: unownedAux.length ? auxNewWeight : 0 },
        { kind: 'manual', weight: unownedManuals.length ? 12 : 0 },
        { kind: 'gear', weight: unownedEquipMove.length ? 10 : 0 },
        { kind: 'treasure', weight: unownedTreasures.length ? (rules.treasureSlots >= 1 || enemy.stage >= 4 ? 7 : 2) : (ownedTreasures.length && rules.treasureSlots >= 1 ? 3 : 0) }
      ]
      const subUnlocks = subUnlocksRaw.filter(x => x.weight > 0)
      if (!subUnlocks.length) return null
      const pick = subUnlocks[pickWeightedIndex(player, subUnlocks)].kind
      if (pick === 'manual') {
        const card = unownedManuals[stepRng(player, unownedManuals.length)]
        return { kind: 'unlock-manual', id: card.id, quality: Math.max(card.quality ?? 0, q), amount: 1 }
      }
      if (pick === 'treasure') {
        if (unownedTreasures.length) {
          const card = unownedTreasures[stepRng(player, unownedTreasures.length)]
          return { kind: 'unlock-treasure', id: card.id, quality: Math.max(card.quality ?? 1, q), amount: 1 }
        }
        const ownedT = ownedTreasures[stepRng(player, ownedTreasures.length)]
        return { kind: 'unlock-treasure', id: ownedT.id, targetUid: ownedT.uid, quality: Math.max(1, q), amount: xpVal }
      }
      const pool = pick === 'gear' ? unownedEquipMove : unownedAux
      const card = pool[stepRng(player, pool.length)]
      return { kind: 'unlock-card', id: card.id, quality: Math.max(card.quality ?? 0, q), amount: 1 }
    }

    if (bucket === 'tempBoon') {
      const available = legalTempBoons.filter(b => !usedSignatures.has('temp:' + b.id))
      if (!available.length) return null
      const picked = available[stepRng(player, available.length)]
      return { kind: 'temp-boon', id: picked.id, quality: Math.max(1, q), amount: picked.charges }
    }

    if (bucket === 'upgradeQualityStar') {
      const target = tierUpgradable[stepRng(player, tierUpgradable.length)]
      const canQ = target.quality < maxQ
      const upgradeMode = canQ ? 'quality' : 'star'
      return {
        kind: 'upgrade-tier',
        id: target.id,
        targetUid: target.uid,
        quality: Math.max(2, target.quality + (canQ ? 1 : 0)),
        amount: upgradeMode === 'quality' ? 1 : 2 // 1 = quality+1, 2 = star+1
      }
    }

    if (bucket === 'rareRisk') {
      const available = legalRiskBoons.filter(b => !usedSignatures.has('risk:' + b.id))
      if (!available.length) return null
      const picked = available[stepRng(player, available.length)]
      return { kind: 'risk-boon', id: picked.id, quality: Math.max(2, q), amount: picked.charges }
    }
    return null
  }

  for (let idx = 0; idx < choiceCount; idx++) {
    let chosenBucket: BucketId | null = null
    if (guaranteeRare && idx === 0) {
      const rarePool = bucketDefs.filter(b => b.rare && b.weight > 0 && !usedBuckets.has(b.id))
      if (rarePool.length) {
        chosenBucket = rarePool[pickWeightedIndex(player, rarePool)].id
      }
    }
    if (!chosenBucket) {
      const freshPool = bucketDefs.filter(b => b.weight > 0 && !usedBuckets.has(b.id))
      const fallbackPool = bucketDefs.filter(b => b.weight > 0)
      const activePool = freshPool.length ? freshPool : fallbackPool
      if (!activePool.length) break
      chosenBucket = activePool[pickWeightedIndex(player, activePool)].id
    }

    let built = buildFromBucket(chosenBucket, idx)
    if (!built) {
      built = buildFromBucket('resources', idx) ?? { kind: 'material', id: 'dust', quality: 0, amount: 5 }
    }
    const sig = `${built.kind}:${built.id}:${built.targetUid ?? ''}`
    if (usedSignatures.has(sig)) {
      const alt = buildFromBucket('resources', idx) ?? { kind: 'cultivation-pill', id: 'cultivation-pill', quality: 1, amount: 24 + chapter * 6 }
      built = alt
    }
    usedBuckets.add(chosenBucket)
    usedSignatures.add(`${built.kind}:${built.id}:${built.targetUid ?? ''}`)
    choices.push(built)
  }

  return choices
}

export function opportunityBadge(reward: Opportunity): OpportunityBadge {
  switch (reward.kind) {
    case 'unlock-manual': return '顿悟'
    case 'unlock-treasure':
    case 'unlock-card':
    case 'aux':
    case 'gear':
    case 'relic': return '新牌'
    case 'xp-random':
    case 'level-pick':
    case 'dupe-convert':
    case 'xp-transfer':
    case 'gear-forge': return '培养'
    case 'manual-enlighten': return '顿悟'
    case 'upgrade-tier': return '升星'
    case 'forget':
    case 'purge': return '遗忘'
    case 'temp-boon': return (tempBoonById[reward.id]?.badge as OpportunityBadge) ?? '灵物'
    case 'risk-boon': return '试炼'
    case 'cultivation-pill': return '灵物'
    case 'resonance':
    case 'blessing': return '赐福'
    default: return '资源'
  }
}

export function opportunityHeading(reward: Opportunity, player?: Player): string {
  const card = catalog[reward.id]
  switch (reward.kind) {
    case 'xp-random': return `灵光一现 · ${card?.name ?? reward.id}`
    case 'level-pick': return '醍醐灌顶'
    case 'dupe-convert': return `故法重逢 · ${card?.name ?? reward.id}`
    case 'forget':
    case 'purge': return '去芜存菁'
    case 'upgrade-tier': return `洗髓伐骨 · ${card?.name ?? reward.id}`
    case 'manual-enlighten': return `大道顿悟 · ${card?.name ?? reward.id}`
    case 'xp-transfer': return '破而后立'
    case 'gear-forge': return `天工造化 · ${card?.name ?? reward.id}`
    case 'cultivation-pill': return '破境灵丹'
    case 'unlock-manual': return `悟道古卷 · ${card?.name ?? reward.id}`
    case 'unlock-treasure': return `天赐灵宝 · ${card?.name ?? reward.id}`
    case 'unlock-card': return `得遇奇珍 · ${card?.name ?? reward.id}`
    case 'temp-boon': return tempBoonById[reward.id]?.name ?? reward.id
    case 'risk-boon': return riskBoonById[reward.id]?.name ?? reward.id
    case 'material':
    case 'advance': {
      const map: Record<string, string> = { dust: '蕴灵砂', essence: '星粹', core: '破境玉' }
      return `天地馈赠 · ${map[reward.id] ?? reward.id}`
    }
    case 'resonance': return resonances.find(r => r.id === reward.id)?.name ?? reward.id
    case 'blessing': return blessings[reward.id]?.name ?? reward.id
    default: return card?.name ?? reward.id
  }
  void player
}

export function opportunityBodyText(
  reward: Opportunity,
  player?: Player,
  levelThresholdFn?: (lv: number) => number
): string {
  const owned = player && reward.targetUid !== undefined
    ? player.collection.find(c => c.uid === reward.targetUid)
    : player
      ? player.collection.find(c => c.id === reward.id)
      : undefined

  const previewLevelUp = (card: OwnedCard | undefined, addXp: number): string => {
    if (!card || !levelThresholdFn) return `培养经验 +${addXp}`
    let lv = card.level
    let xp = card.xp + addXp
    while (xp >= levelThresholdFn(lv) && lv < opportunityConfig.maxCardLevel) {
      xp -= levelThresholdFn(lv)
      lv++
    }
    if (lv > card.level) return `培养经验 +${addXp}（Lv.${card.level + 1} → Lv.${lv + 1}）`
    return `培养经验 +${addXp}（Lv.${card.level + 1}）`
  }

  switch (reward.kind) {
    case 'xp-random':
      return previewLevelUp(owned, reward.amount)
    case 'level-pick':
      return '自选 1 张已有卡牌，直接提升 1 级'
    case 'dupe-convert':
      return `已有同法自动融合：${previewLevelUp(owned, reward.amount)}${owned && reward.quality > owned.quality ? '，并跃升品质！' : ''}`
    case 'forget':
    case 'purge':
      return `遗忘 1 张永久辅助牌（最低保留 ${opportunityConfig.forget.minAuxCards} 张），返还 70% 已投入蕴灵砂`
    case 'upgrade-tier':
      return reward.amount === 1
        ? `${catalog[reward.id]?.name ?? ''} 品质跃升一阶`
        : `${catalog[reward.id]?.name ?? ''} 星级 +1（★${(owned?.stars ?? 0) + 1}）`
    case 'manual-enlighten':
      return `当前主功法 ${previewLevelUp(owned, reward.amount)} · 熟练度 +2 胜`
    case 'xp-transfer':
      return '将 1 张已有卡牌 80% 培养经验转移至另一张卡牌（扣除原牌转出经验）'
    case 'gear-forge':
      return `当前装备/招式 ${previewLevelUp(owned, reward.amount)}`
    case 'cultivation-pill':
      return `修为 +${reward.amount}`
    case 'unlock-manual': {
      const m = manualById[reward.id]
      return m ? `解锁新主功法（${m.school}）· ${m.summary}` : describe(catalog[reward.id])
    }
    case 'unlock-treasure': {
      if (owned) return `已有法宝蕴养：${previewLevelUp(owned, reward.amount)}`
      const t = treasureById[reward.id]
      return t ? `解锁新法宝 · ${t.summary}` : describe(catalog[reward.id])
    }
    case 'unlock-card': {
      const def: Card | undefined = catalog[reward.id]
      return def ? `解锁新${def.slot} · ${describe(def)}` : ''
    }
    case 'temp-boon': {
      const def = tempBoonById[reward.id]
      if (!def) return ''
      const dur = def.duration === 'nextBattle' ? '仅下一场战斗生效' : def.duration === 'nextReward' ? '下一次胜利奖励生效' : `接下来 ${def.charges} 次有效通关生效`
      return `${def.summary}（${dur}）`
    }
    case 'risk-boon': {
      const def = riskBoonById[reward.id]
      if (!def) return ''
      return `收益：${def.benefitText} ｜ 代价：${def.costText}`
    }
    case 'material':
    case 'advance': {
      const map: Record<string, string> = { dust: '蕴灵砂', essence: '星粹', core: '破境玉' }
      return `获得 ${map[reward.id] ?? reward.id} ×${reward.amount}`
    }
    case 'resonance':
      return `永久共鸣强化 +${reward.amount}`
    case 'blessing': {
      const b = blessings[reward.id]
      return b ? (b.stat === 'power' ? '永久威力 +' : '永久倍率百分点 +') + (b.value * reward.amount) : ''
    }
    default:
      return catalog[reward.id] ? describe(catalog[reward.id]) : ''
  }
}
