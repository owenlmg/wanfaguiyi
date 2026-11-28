import { recordEvent, updateAchievements } from './chronicle'
import type { HistoryEntry, HitRecord } from './chronicle'
import { bestSelection } from './selection'
import {
  attack,
  branchChoices,
  branchLevels,
  calculate,
  cards,
  catalog,
  curseCards,
  daoArtById,
  describe,
  gearSlots,
  newEncounter,
  newRun,
  resonances,
  resumeRun,
  starterGear,
  TREASURE_SLOT
} from './engine'
import type { ActiveBoon, BattleRules, DaoArtId, Run } from './engine'
import { manualConfigById, manualConfigs, masteryInfoFor, resolveBattleRules } from './rules'
import { opportunityConfig, riskBoonById, tempBoonById } from './corruptions'
import {
  cardTotalXp,
  forgetRefundDust,
  generateTianCiOpportunities,
  minForgetAuxFloor,
  opportunityBadge,
  opportunityBodyText,
  opportunityHeading,
  xpGrantForRealm
} from './opportunities'
import rewardConfig from './reward-pools.json'
import itemData from './items.json'
import { chapterFor, encounterFor, isBreakthroughStage, progression, realmFor, realmName, realmPower, seedHash, stepRng } from './world'
import type { Encounter } from './world'

export { cardTotalXp, forgetRefundDust, minForgetAuxFloor, opportunityBadge, opportunityBodyText, opportunityHeading }

export type OwnedCard = {
  uid: number
  id: string
  level: number
  xp: number
  stars: number
  quality: number
  investedXp?: number
  bound?: boolean
  branches?: Record<number, string>
}

export type RewardKind =
  | 'xp-random'
  | 'level-pick'
  | 'dupe-convert'
  | 'forget'
  | 'upgrade-tier'
  | 'manual-enlighten'
  | 'xp-transfer'
  | 'gear-forge'
  | 'cultivation-pill'
  | 'unlock-manual'
  | 'unlock-treasure'
  | 'unlock-card'
  | 'temp-boon'
  | 'risk-boon'
  | 'gear'
  | 'aux'
  | 'relic'
  | 'material'
  | 'advance'
  | 'resonance'
  | 'blessing'
  | 'purge'
  | 'curse'

export type Opportunity = {
  kind: RewardKind
  id: string
  quality: number
  amount: number
  targetUid?: number
}

export type LevelUpNotice = { name: string; from: number; to: number }
export type DefeatReward = { cultivation: number; cardXp: number; levelUps: LevelUpNotice[] }
export type MigrationLog = {
  fromVersion: number
  migratedAt: number
  compensatedDust: number
  notes: string[]
}

export type Player = {
  version: 9
  daoArt: DaoArtId
  achievements: string[]
  bestHit: HitRecord | null
  pity: number
  defeats: number
  insights: Record<string, number>
  manualMastery: Record<string, number>
  cultivation: string
  trialPassed: boolean
  seed: string
  rng: number
  frontier: number
  realm: number
  nextUid: number
  attempts: number
  collection: OwnedCard[]
  discoveries: string[]
  forgottenIds: string[]
  gear: number[] // 3 base slots: [主功法, 装备, 招式]
  treasure: number | null // optional 4th conditional slot (法宝)
  deck: number[]
  items: Record<string, number>
  power: string
  mult: string
  peak: string
  resonanceLevels: Record<string, number>
  legacyCultivation: string[]
  activeBoons: ActiveBoon[]
  bonusRewardsRemaining: number
  pending: { stage: number; choices: Opportunity[]; gift?: Opportunity } | null
  battle: {
    mode: 'frontier' | 'training' | 'trial'
    run: Run
    participants: number[]
    insights?: Record<string, string>
    recovery?: boolean
    defeatReward?: DefeatReward
  } | null
  breakthrough: number | null
  training: Record<number, number>
  history: HistoryEntry[]
  migrationLog?: MigrationLog
}

type ItemEffect =
  | { kind: 'xp' | 'cultivation'; amount: number }
  | { kind: 'exchange'; target: 'essence' | 'core'; amount: number }

type ItemDefinition = {
  id: string
  name: string
  description?: string
  effect?: ItemEffect
  drop?: { kind: 'material' | 'advance'; minRealm: number; minQuality: number; weight: number }
}

export const items = itemData as ItemDefinition[]
const itemById = new Map(items.map(item => [item.id, item]))
export const blessingIds = rewardConfig.blessings.map(blessing => blessing.id)

export function isRewardItem(id: string, kind: 'material' | 'advance') {
  const item = itemById.get(id)
  return item?.drop ? item.drop.kind === kind : id === 'dust' || id === 'core' || id === 'essence'
}

export function itemDescription(item: ItemDefinition) {
  const effect = item.effect
  if (!effect) return item.description ?? ''
  if (effect.kind === 'xp') return '指定卡牌经验 +' + effect.amount
  if (effect.kind === 'cultivation') return '修为 +' + effect.amount
  if (effect.kind === 'exchange') return '炼化为 ' + effect.amount + ' 枚' + itemById.get(effect.target)!.name
  return ''
}

const blessings = Object.fromEntries(rewardConfig.blessings.map(blessing => [blessing.id, blessing]))

export function qualityFor(index: number) {
  return progression.quality[index] ?? progression.quality[0]
}

export function cardByUid(player: Player, uid: number) {
  return player.collection.find(card => card.uid === uid)
}

export function defaultDaoArt(pathId?: string): DaoArtId {
  if (pathId === 'discard') return 'cycle-shift'
  if (pathId === 'thunder' || pathId === 'elements' || pathId === 'chorus') return 'harmony-burst'
  return 'blade-surge'
}

export function awardCard(player: Player, id: string, quality = 0, level = 0): OwnedCard {
  const existing = player.collection.find(card => card.id === id)
  if (existing) {
    // V3.0 Deduplication: never create a duplicate card instance; convert into cultivation XP & quality bump!
    if (quality > existing.quality) existing.quality = quality
    const bonusXp = xpGrantForRealm(chapterFor(player.frontier), quality)
    gainXp(existing, bonusXp, false)
    if (catalog[id]?.slot === '辅助' && !player.deck.includes(existing.uid)) {
      player.deck.push(existing.uid)
    }
    return existing
  }
  const card: OwnedCard = { uid: player.nextUid++, id, level, xp: 0, stars: 0, quality, investedXp: 0 }
  player.collection.push(card)
  if (catalog[id]?.slot === '辅助' && !player.deck.includes(card.uid)) {
    player.deck.push(card.uid)
  }
  if (player.forgottenIds?.includes(id)) {
    player.forgottenIds = player.forgottenIds.filter(f => f !== id)
  }
  if (!catalog[id]?.curse && !player.discoveries.includes(id)) player.discoveries.push(id)
  return card
}

export function syncUnifiedDeck(player: Player) {
  const ownedAuxUids = new Set(
    player.collection
      .filter(card => catalog[card.id]?.slot === '辅助' && !catalog[card.id]?.curse)
      .map(card => card.uid)
  )
  const kept = player.deck.filter(uid => ownedAuxUids.has(uid))
  const seen = new Set(kept)
  for (const card of player.collection) {
    if (ownedAuxUids.has(card.uid) && !seen.has(card.uid)) {
      kept.push(card.uid)
      seen.add(card.uid)
    }
  }
  player.deck = kept
}

export function activeRulesFor(player: Player, override?: { manualId?: string; treasureId?: string | null; ignoreBoons?: boolean }): BattleRules {
  const manualCard = cardByUid(player, player.gear[0])
  const manualId = override?.manualId ?? manualCard?.id ?? 'breath'
  const treasureCard = player.treasure !== null ? cardByUid(player, player.treasure) : undefined
  const treasureId = override && 'treasureId' in override ? override.treasureId : (treasureCard?.id ?? null)
  const realm = realmFor(player.realm)
  return resolveBattleRules({
    manualId,
    manualClears: player.manualMastery[manualId] ?? 0,
    treasureId,
    realmHandBonus: realm.handBonus,
    realmRedrawBonus: realm.redrawBonus,
    activeBoons: override?.ignoreBoons ? undefined : player.activeBoons
  })
}

function rollStarterDeckIds(seed: string, path?: string): string[] {
  const pool = cards.filter(card => card.slot === '辅助' && !card.curse && (card.minRealm ?? 0) <= 1)
  const rng = { rng: seedHash(seed + '|starter-random-12|' + (path ?? 'default')) }
  const remaining = [...pool]
  const picked: string[] = []
  const count = Math.min(12, remaining.length)
  for (let i = 0; i < count; i++) {
    const idx = stepRng(rng, remaining.length)
    const [card] = remaining.splice(idx, 1)
    picked.push(card.id)
  }
  return picked
}

export function createPlayer(seed: string, path?: string): Player {
  const initial = newRun(seed, path)
  const manualCfg = manualConfigById[initial.gear[0]]
  const player: Player = {
    version: 9,
    daoArt: manualCfg?.ultimateSkillId ?? defaultDaoArt(path),
    achievements: [],
    bestHit: null,
    pity: 0,
    defeats: 0,
    insights: {},
    manualMastery: {},
    cultivation: '0',
    trialPassed: false,
    seed,
    rng: seedHash(seed + '|opportunities'),
    frontier: 0,
    realm: 0,
    nextUid: 1,
    attempts: 0,
    collection: [],
    discoveries: [],
    forgottenIds: [],
    gear: [],
    treasure: null,
    deck: [],
    items: { dust: 0, core: 0, essence: 0 },
    power: '0',
    mult: '0',
    peak: '0',
    resonanceLevels: {},
    legacyCultivation: [],
    activeBoons: [],
    bonusRewardsRemaining: 0,
    pending: null,
    battle: null,
    breakthrough: null,
    training: {},
    history: []
  }
  player.gear = initial.gear.map(id => awardCard(player, id).uid)
  const starterAuxIds = rollStarterDeckIds(seed, path)
  for (const id of starterAuxIds) {
    awardCard(player, id)
  }
  recordEvent(player, { kind: 'start', stage: 0, title: '踏入仙途', detail: (path ?? '通用') + ' · 随机12张初始牌' })
  return player
}

export const canConfigure = (player: Player) => player.battle?.run.phase !== 'battle'

export function setDaoArt(player: Player, art: DaoArtId) {
  if (!canConfigure(player) || !Object.hasOwn(daoArtById, art)) return false
  player.daoArt = art
  return true
}

/**
 * Slot 0 = 主功法, Slot 1 = 装备, Slot 2 = 招式, Slot 3 = 法宝 (conditional)
 */
export function canEquip(player: Player, position: number, card: OwnedCard | undefined) {
  if (!canConfigure(player) || !card) return false
  if (position === 3) {
    const rules = activeRulesFor(player)
    if (rules.treasureSlots < 1) return false
    if (player.treasure === card.uid) return false
    return catalog[card.id]?.slot === TREASURE_SLOT
  }
  if (position < 0 || position >= gearSlots.length) return false
  if (player.gear.includes(card.uid)) return false
  return catalog[card.id]?.slot === gearSlots[position]
}

export function equipCard(player: Player, position: number, uid: number) {
  const card = cardByUid(player, uid)
  if (!canEquip(player, position, card) || !card) return false
  if (position === 3) {
    player.treasure = uid
    recordEvent(player, { kind: 'equip', stage: player.frontier, title: catalog[card.id].name, detail: TREASURE_SLOT })
    return true
  }
  player.gear[position] = uid
  if (position === 0) {
    // Switching manual: sync dedicated ultimate Dao Art and auto-return treasure to collection if treasure slot closes!
    const manualCfg = manualConfigById[card.id]
    if (manualCfg) player.daoArt = manualCfg.ultimateSkillId
    const nextRules = activeRulesFor(player)
    if (nextRules.treasureSlots < 1 && player.treasure !== null) {
      player.treasure = null
    }
  }
  recordEvent(player, { kind: 'equip', stage: player.frontier, title: catalog[card.id].name, detail: gearSlots[position] })
  return true
}

export function unequipTreasure(player: Player) {
  if (!canConfigure(player) || player.treasure === null) return false
  player.treasure = null
  return true
}

export function deckCapacityFor(player: Player) {
  return activeRulesFor(player).deckCapacity
}

export function isDeckOverCapacity(_player: Player) {
  // Unified 牌库: all acquired auxiliary cards enter the deck directly and never block entering battle.
  return false
}

export function recommendDeckUids(player: Player): number[] {
  const cap = deckCapacityFor(player)
  if (player.deck.length <= cap) return [...player.deck]
  // Keep bound curses first (cannot be freely removed) + strongest remaining cards up to cap
  const bound = player.deck.filter(uid => {
    const card = cardByUid(player, uid)
    return Boolean(card && card.bound)
  })
  const free = player.deck
    .filter(uid => !bound.includes(uid))
    .map(uid => cardByUid(player, uid)!)
    .sort((a, b) => strength(b) - strength(a) || b.quality - a.quality || b.level - a.level)
    .map(c => c.uid)
  const keepFree = free.slice(0, Math.max(0, cap - bound.length))
  return [...bound.slice(0, cap), ...keepFree]
}

export function applyDeckTrim(player: Player, keepUids: number[]) {
  if (!canConfigure(player)) return false
  const cap = deckCapacityFor(player)
  const unique = [...new Set(keepUids)].filter(uid => player.deck.includes(uid))
  if (unique.length < progression.deck.min || unique.length > cap) return false
  // Ensure bound curse cards remain unless capacity is smaller than bound count
  const boundCurses = player.deck.filter(uid => {
    const card = cardByUid(player, uid)
    return Boolean(card && card.bound)
  })
  if (boundCurses.length <= cap && !boundCurses.every(uid => unique.includes(uid))) return false
  player.deck = unique
  return true
}

export function editDeck(player: Player, uid: number) {
  const card = cardByUid(player, uid)
  if (!canConfigure(player) || !card || catalog[card.id].slot !== '辅助') return false
  const cap = deckCapacityFor(player)
  if (player.deck.includes(uid)) {
    if (card.bound) return false
    if (player.deck.length <= progression.deck.min) return false
    player.deck = player.deck.filter(value => value !== uid)
  } else {
    if (player.deck.length >= cap) return false
    player.deck.push(uid)
  }
  return true
}

export function strength(card: OwnedCard) {
  return card.level + card.stars * progression.starStrength + qualityFor(card.quality).power
}

function takeBattleBoons(player: Player): ActiveBoon[] {
  const taken: ActiveBoon[] = []
  const kept: ActiveBoon[] = []
  for (const boon of player.activeBoons ?? []) {
    if (boon.remaining <= 0) continue
    const def = boon.kind === 'risk' ? riskBoonById[boon.id] : tempBoonById[boon.id]
    if (def && def.duration === 'nextBattle') {
      taken.push({ ...boon, remaining: 1 })
      if (boon.remaining > 1) kept.push({ ...boon, remaining: boon.remaining - 1 })
    } else {
      kept.push(boon)
    }
  }
  player.activeBoons = kept
  return taken
}

function makeBattle(
  player: Player,
  enemy: Encounter,
  seed: string,
  replacement?: { slot: number; card: OwnedCard },
  battleBoons?: ActiveBoon[]
) {
  const gearCards = player.gear.map((uid, index) => replacement?.slot === index ? replacement.card : cardByUid(player, uid)!)
  const manualId = gearCards[0]?.id ?? 'breath'
  const rawTreasureCard = replacement?.slot === 3
    ? replacement.card
    : (player.treasure !== null ? cardByUid(player, player.treasure) : undefined)
  const rules = resolveBattleRules({
    manualId,
    manualClears: player.manualMastery[manualId] ?? 0,
    treasureId: rawTreasureCard?.id ?? null,
    realmHandBonus: realmFor(player.realm).handBonus,
    realmRedrawBonus: realmFor(player.realm).redrawBonus,
    activeBoons: battleBoons
  })
  const activeTreasure = rules.treasureSlots >= 1 ? rawTreasureCard : undefined
  const fixedList = activeTreasure ? [...gearCards, activeTreasure] : gearCards

  const branchEffects = Object.fromEntries([
    ...fixedList.map(card => ['g:' + card.id, Object.values(card.branches ?? {})]),
    ...player.deck.map(uid => ['a:' + uid, Object.values(cardByUid(player, uid)!.branches ?? {})])
  ])
  const deck = player.deck.map(uid => {
    const card = cardByUid(player, uid)!
    return { uid, id: card.id, level: strength(card) }
  })
  return newEncounter(seed, {
    enemy,
    bonusM: player.mult,
    campaignGrowth: true,
    handSize: rules.handSize,
    redraws: rules.maxDiscards,
    attacks: rules.maxAttacks
  }, {
    gear: gearCards.map(card => card.id),
    treasure: activeTreasure?.id ?? null,
    rules,
    manualClears: player.manualMastery[manualId] ?? 0,
    gearLevels: Object.fromEntries(fixedList.map(card => [card.id, strength(card)])),
    resonanceLevels: { ...player.resonanceLevels },
    deck,
    permanentP: String(BigInt(player.power) + BigInt(realmPower(player.realm))),
    cultivation: [...player.legacyCultivation],
    branchEffects,
    daoArt: player.daoArt,
    carriedQi: player.battle?.run.qi,
    activeBoons: battleBoons
  })
}

export function previewLoadout(player: Player, enemy: Encounter) {
  return calculate(makeBattle(player, enemy, player.seed + '|loadout|' + enemy.stage, undefined, player.activeBoons))
}

export function beginBattle(player: Player, stage = player.frontier) {
  if (!canConfigure(player) || player.pending || isDeckOverCapacity(player) ||
      !Number.isSafeInteger(stage) || stage < 0 || stage > player.frontier ||
      (stage === player.frontier && player.breakthrough !== null)) return false
  const enemy = encounterFor(player.seed, stage)
  const boons = takeBattleBoons(player)
  const run = makeBattle(player, enemy, player.seed + '|' + stage + '|' + player.attempts++, undefined, boons)
  player.battle = { mode: stage < player.frontier ? 'training' : 'frontier', run, participants: [] }
  return true
}

export function breakthroughReady(player: Player) {
  return canConfigure(player) && !player.pending && player.breakthrough !== null &&
    BigInt(player.cultivation) >= BigInt(progression.cultivation.required) && player.items.core >= progression.breakthroughCore
}

export function beginTrial(player: Player) {
  if (!breakthroughReady(player) || player.trialPassed || !player.frontier || isDeckOverCapacity(player)) return false
  const encounter = encounterFor(player.seed, player.frontier - 1)
  const enemy = {
    ...encounter,
    name: '破境试炼',
    title: encounter.name + ' · 心魔化身',
    target: String(BigInt(encounter.target) * BigInt(progression.cultivation.trialPercent) / 100n)
  }
  const boons = takeBattleBoons(player)
  const run = makeBattle(player, enemy, player.seed + '|trial|' + player.attempts++, undefined, boons)
  player.battle = { mode: 'trial', run, participants: [] }
  return true
}

export function pendingBranches(card: OwnedCard) {
  return branchLevels.filter(level => level <= card.level + 1 && !card.branches?.[level])
}

export function chooseBranch(player: Player, uid: number, level: number, choice: string) {
  const card = cardByUid(player, uid)
  if (!card || !canConfigure(player) || pendingBranches(card)[0] !== level || !branchChoices.some(branch => branch.id === choice)) return false
  const learned = card.branches ??= {}
  learned[level] = choice
  recordEvent(player, { kind: 'branch', stage: player.frontier, title: catalog[card.id].name, detail: 'Lv.' + level + ' · ' + branchChoices.find(branch => branch.id === choice)!.name })
  return true
}

function compareCardInSlot(player: Player, card: OwnedCard, slot: number) {
  if (!catalog[card.id] || catalog[card.id].slot === '辅助' || !canEquip(player, slot, card)) return null
  const old = slot === 3
    ? (player.treasure !== null ? cardByUid(player, player.treasure) : undefined)
    : cardByUid(player, player.gear[slot])
  const enemy = encounterFor(player.seed, player.frontier)
  const seed = player.seed + '|comparison|' + player.frontier
  const before = bestSelection(makeBattle(player, enemy, seed)).result
  const after = bestSelection(makeBattle(player, enemy, seed, { slot, card })).result
  return {
    old,
    card,
    before,
    after,
    delta: String(BigInt(after.damage) - BigInt(before.damage)),
    gained: after.resonances.filter(value => !before.resonances.includes(value)),
    lost: before.resonances.filter(value => !after.resonances.includes(value))
  }
}

export function compareEquipment(player: Player, reward: Opportunity, slot: number) {
  const card: OwnedCard = { uid: player.nextUid, id: reward.id, level: 0, xp: 0, stars: 0, quality: reward.quality }
  return compareCardInSlot(player, card, slot)
}

export function compareOwnedEquipment(player: Player, slot: number, uid: number) {
  const card = cardByUid(player, uid)
  if (!card) return null
  return compareCardInSlot(player, card, slot)
}

function weighted(player: Player, weights: number[]) {
  let marker = stepRng(player, weights.reduce((sum, weight) => sum + weight, 0))
  return weights.findIndex(weight => (marker -= weight) < 0)
}

function rewardMaterial(player: Player, kind: 'material' | 'advance', chapter: number, quality: number) {
  const eligible = items.flatMap(item => item.drop?.kind === kind && chapter >= item.drop.minRealm && quality >= item.drop.minQuality
    ? [{ id: item.id, weight: item.drop.weight, minQuality: item.drop.minQuality }] : [])
  const total = 60 + eligible.reduce((sum, item) => sum + item.weight, 0)
  let rollVal = seedHash(player.seed + '|item|' + player.rng + '|' + kind) % total
  for (const item of eligible) {
    if (rollVal < item.weight) return { id: item.id, amount: Math.max(1, quality - item.minQuality + 1) }
    rollVal -= item.weight
  }
  return { id: kind === 'material' ? 'dust' : quality >= 2 ? 'core' : 'essence', amount: quality + 1 }
}

function cardKind(id: string): RewardKind {
  const slot = catalog[id].slot
  return slot === '辅助' ? 'aux' : slot === '法宝' ? 'relic' : 'gear'
}

export const cardPity = rewardConfig.pity
const uniqueCardIds = new Set(Object.values(rewardConfig.uniqueDrops).flat().map(card => card.id))

export function purgeBonus(quality: number) {
  if (quality >= 3) return { power: 20, dust: 0, essence: 1 }
  if (quality === 2) return { power: 12, dust: 3, essence: 0 }
  if (quality === 1) return { power: 6, dust: 2, essence: 0 }
  return { power: 0, dust: 2, essence: 0 }
}

function opportunities(player: Player, enemy: Encounter): Opportunity[] {
  const chapter = chapterFor(enemy.stage)
  const rules = activeRulesFor(player)
  const hasTreasureUnlock = rules.treasureSlots >= 1 || player.collection.some(c => {
    const cfg = manualConfigById[c.id]
    return Boolean(cfg?.ruleModifiers.some(m => m.key === 'treasureSlots' && Number(m.value) >= 1))
  })
  const entries = rewardConfig.entries.filter(entry =>
    entry.realm <= chapter &&
    (entry.kind !== 'purge' || player.deck.length > progression.deck.min) &&
    // Avoid spamming treasure rewards in early stages when player cannot use treasures yet
    (entry.kind !== 'relic' || hasTreasureUnlock || enemy.stage >= 4)
  )
  const majorBoss = enemy.boss && isBreakthroughStage(enemy.stage)
  const minimumQuality = majorBoss ? rewardConfig.bossMinimumQuality : enemy.boss ? rewardConfig.rankBossMinimumQuality : 0
  const boost = Math.min(chapter, 9) * rewardConfig.realmQualityStep
  const qualityWeights = (majorBoss ? rewardConfig.bossQuality : rewardConfig.normalQuality)
    .map((weight, index) => index === 0 ? weight - boost : index === 2 ? weight + boost : weight)
  const pool = [...entries]
  const choices: Opportunity[] = []
  const unique = (rewardConfig.uniqueDrops as Record<string, { id: string; quality: number }[]>)[enemy.template] ?? []
  const uniqueEligible = unique.filter(card => (catalog[card.id].minRealm ?? 0) <= chapter)
  if (uniqueEligible.length) {
    const entry = uniqueEligible[stepRng(player, uniqueEligible.length)]
    choices.push({ ...entry, kind: cardKind(entry.id), amount: 1 })
  } else if (player.pity >= cardPity.after) {
    const possible = cards.filter(card => !uniqueCardIds.has(card.id) && (card.minRealm ?? 0) <= chapter && (card.quality ?? 0) <= cardPity.quality &&
      (card.slot !== '法宝' || hasTreasureUnlock || enemy.stage >= 4))
    const card = possible[stepRng(player, possible.length)]
    choices.push({ id: card.id, kind: cardKind(card.id), quality: cardPity.quality, amount: 1 })
  }
  if (choices[0]) {
    const removeIndex = pool.findIndex(entry => entry.kind === choices[0].kind)
    if (removeIndex >= 0) pool.splice(removeIndex, 1)
  }
  for (let index = choices.length; index < 3; index++) {
    const pick = weighted(player, pool.map(entry => {
      let w = entry.weight + Math.min(chapter, 9) * entry.realmGrowth +
        (majorBoss ? entry.bossBonus : 0) + ((entry.enemyBonus as Record<string, number | undefined>)[enemy.type] ?? 0)
      if (entry.kind === 'relic' && !hasTreasureUnlock) w = Math.max(2, Math.floor(w / 3))
      return w
    }))
    const [entry] = pool.splice(pick, 1)
    const kind = entry.kind as RewardKind
    const quality = Math.max(weighted(player, qualityWeights), index === 0 ? minimumQuality : 0)
    if (kind === 'purge') {
      choices.push({ kind: 'purge', id: 'purge-deck', quality, amount: 1 })
      continue
    }
    if (kind === 'material' || kind === 'advance') {
      choices.push({ kind, quality, ...rewardMaterial(player, kind, chapter, quality) })
      continue
    }
    const candidates = cards.filter(card => !uniqueCardIds.has(card.id) && (card.minRealm ?? 0) <= chapter && (card.quality ?? 0) <= quality &&
      (kind === 'aux' ? card.slot === '辅助' : kind === 'relic' ? card.slot === '法宝' : card.slot !== '辅助' && card.slot !== '法宝'))
    // Demon-manual builds can voluntarily discover permanent curse cards in pick-3 aux slots
    const activeManualSchool = manualConfigById[cardByUid(player, player.gear[0])?.id ?? '']?.school
    const demonCurseRoll = kind === 'aux' && (activeManualSchool === '魔修流' ? stepRng(player, 100) < 42 : enemy.stage >= 3 && stepRng(player, 100) < 10)
    if (demonCurseRoll && curseCards.length > 0) {
      const pickedCurse = curseCards[stepRng(player, curseCards.length)]
      choices.push({ kind: 'curse', id: pickedCurse.id, quality, amount: 1 })
      continue
    }
    // Favor early exposure to diverse V2.0 manuals in 'gear' drops
    const boosted = kind === 'gear'
      ? candidates.flatMap(c => c.slot === '主功法' && manualConfigById[c.id] ? [c, c] : [c])
      : candidates
    const named = kind === 'blessing' ? rewardConfig.blessings : kind === 'resonance' ? resonances : (boosted.length ? boosted : candidates)
    const id = named[stepRng(player, named.length)].id
    choices.push({ kind, id, quality, amount: quality + 1 })
  }
  return choices
}

export function rewardTitle(reward: Opportunity, player?: Player) {
  return opportunityHeading(reward, player)
}

export function rewardText(reward: Opportunity, player?: Player) {
  return opportunityBodyText(reward, player, levelThreshold)
}

function advanceBonusRewardIfAny(player: Player, stage: number) {
  if ((player.bonusRewardsRemaining ?? 0) > 0) {
    player.bonusRewardsRemaining--
    const enemy = encounterFor(player.seed, stage)
    player.pending = {
      stage,
      choices: generateTianCiOpportunities(player, enemy, activeRulesFor(player, { ignoreBoons: true }), levelThreshold)
    }
  } else {
    player.pending = null
  }
}

export function skipOpportunity(player: Player) {
  if (!player.pending) return false
  const { stage } = player.pending
  advanceBonusRewardIfAny(player, stage)
  recordEvent(player, { kind: 'loot', stage, title: '弃缘而去', detail: '放弃本次天赐机缘' })
  return true
}

function setCardTotalXp(card: OwnedCard, totalXp: number) {
  let lv = 0
  let rem = Math.max(0, Math.floor(totalXp))
  while (rem >= levelThreshold(lv) && lv < opportunityConfig.maxCardLevel) {
    rem -= levelThreshold(lv)
    lv++
  }
  card.level = lv
  card.xp = rem
}

export function takeOpportunity(player: Player, index: number, target?: number, secondaryTarget?: number) {
  const reward = player.pending?.choices[index]
  if (!reward) return false
  const stage = player.pending!.stage
  const rules = activeRulesFor(player, { ignoreBoons: true })

  // 04 去芜存菁 (Forget aux card with >=12 minimum protection & 70% invested resource refund)
  if (reward.kind === 'forget' || reward.kind === 'purge') {
    const floor = minForgetAuxFloor(rules)
    if (target === undefined || !player.deck.includes(target) || player.deck.length <= floor) return false
    const removedCard = cardByUid(player, target)
    if (!removedCard) return false
    const refund = forgetRefundDust(removedCard)
    player.deck = player.deck.filter(uid => uid !== target)
    player.collection = player.collection.filter(card => card.uid !== target)
    if (!player.forgottenIds.includes(removedCard.id)) player.forgottenIds.push(removedCard.id)
    player.items.dust += refund
    advanceBonusRewardIfAny(player, stage)
    recordEvent(player, {
      kind: 'loot',
      stage,
      title: '去芜存菁 · 遗忘' + catalog[removedCard.id].name,
      detail: refund > 0 ? `返还蕴灵砂 ×${refund}` : '已精简出永久牌库'
    })
    return true
  }

  // 02 醍醐灌顶 (Pick owned card +1 level)
  if (reward.kind === 'level-pick') {
    const card = target !== undefined ? cardByUid(player, target) : undefined
    if (!card || card.level >= opportunityConfig.maxCardLevel) return false
    const needed = Math.max(1, levelThreshold(card.level) - card.xp)
    gainXp(card, needed, false)
    advanceBonusRewardIfAny(player, stage)
    recordEvent(player, {
      kind: 'loot',
      stage,
      title: '醍醐灌顶 · ' + catalog[card.id].name,
      detail: `直升至 Lv.${card.level + 1}`
    })
    return true
  }

  // 07 破而后立 (Transfer 80% XP from source card to destination card, deducting from source!)
  if (reward.kind === 'xp-transfer') {
    const src = target !== undefined ? cardByUid(player, target) : undefined
    const dst = secondaryTarget !== undefined ? cardByUid(player, secondaryTarget) : undefined
    if (!src || !dst || src.uid === dst.uid || dst.level >= opportunityConfig.maxCardLevel) return false
    const srcTotal = cardTotalXp(src, levelThreshold)
    if (srcTotal < opportunityConfig.transfer.minSourceXp) return false
    const moved = Math.floor(srcTotal * opportunityConfig.transfer.ratio)
    const remaining = srcTotal - moved
    const movedInvested = Math.floor((src.investedXp ?? 0) * opportunityConfig.transfer.ratio)
    src.investedXp = Math.max(0, (src.investedXp ?? 0) - movedInvested)
    setCardTotalXp(src, remaining)
    gainXp(dst, moved, false)
    dst.investedXp = (dst.investedXp ?? 0) + movedInvested
    advanceBonusRewardIfAny(player, stage)
    recordEvent(player, {
      kind: 'loot',
      stage,
      title: `破而后立 · ${catalog[src.id].name} → ${catalog[dst.id].name}`,
      detail: `传承经验 ${moved}`
    })
    return true
  }

  // Validate optional direct equip target for card unlocks
  if (target !== undefined && (!catalog[reward.id] || !canEquip(player, target, { uid: player.nextUid, id: reward.id, level: 0, xp: 0, stars: 0, quality: reward.quality }))) {
    return false
  }

  // Apply reward effect
  if (reward.kind === 'xp-random' || reward.kind === 'gear-forge') {
    const card = (reward.targetUid !== undefined ? cardByUid(player, reward.targetUid) : undefined)
      ?? player.collection.find(c => c.id === reward.id)
    if (card) gainXp(card, reward.amount, false)
  } else if (reward.kind === 'dupe-convert') {
    const card = (reward.targetUid !== undefined ? cardByUid(player, reward.targetUid) : undefined)
      ?? player.collection.find(c => c.id === reward.id)
    if (card) {
      if (reward.quality > card.quality) card.quality = reward.quality
      gainXp(card, reward.amount, false)
    }
  } else if (reward.kind === 'manual-enlighten') {
    const card = (reward.targetUid !== undefined ? cardByUid(player, reward.targetUid) : undefined)
      ?? cardByUid(player, player.gear[0])
    if (card) {
      gainXp(card, reward.amount, false)
      player.manualMastery[card.id] = (player.manualMastery[card.id] ?? 0) + 2
    }
  } else if (reward.kind === 'upgrade-tier') {
    const card = (reward.targetUid !== undefined ? cardByUid(player, reward.targetUid) : undefined)
      ?? player.collection.find(c => c.id === reward.id)
    if (card) {
      if (reward.amount === 1 && card.quality < opportunityConfig.maxCardQuality) card.quality++
      else if (card.stars < progression.starCopies.length) card.stars++
    }
  } else if (reward.kind === 'cultivation-pill') {
    player.cultivation = String(BigInt(player.cultivation) + BigInt(reward.amount))
  } else if (reward.kind === 'temp-boon') {
    const def = tempBoonById[reward.id]
    if (def) {
      const existing = player.activeBoons.find(b => b.id === def.id && b.kind === 'temp')
      if (existing) existing.remaining = Math.max(existing.remaining, def.charges)
      else player.activeBoons.push({ id: def.id, kind: 'temp', remaining: def.charges })
    }
  } else if (reward.kind === 'risk-boon') {
    const def = riskBoonById[reward.id]
    if (def) {
      const manualId = cardByUid(player, player.gear[0])?.id
      const existing = player.activeBoons.find(b => b.id === def.id && b.kind === 'risk')
      if (!existing) {
        player.activeBoons.push({ id: def.id, kind: 'risk', remaining: def.charges, boundManualId: manualId })
      }
      // 逆天夺运: immediately grants 1 unowned rare card!
      if (def.effects.immediateRareCard) {
        const ownedIds = new Set(player.collection.map(c => c.id))
        const chapter = chapterFor(stage)
        const pool = cards.filter(c => !ownedIds.has(c.id) && !c.curse && (c.minRealm ?? 0) <= chapter)
        if (pool.length) {
          const picked = pool[stepRng(player, pool.length)]
          awardCard(player, picked.id, Math.max(2, picked.quality ?? 2))
        }
      }
    }
  } else if (reward.kind === 'unlock-manual' || reward.kind === 'unlock-treasure' || reward.kind === 'unlock-card' || catalog[reward.id]) {
    const card = awardCard(player, reward.id, reward.quality)
    if (reward.quality >= cardPity.quality) player.pity = 0
    if (target !== undefined) equipCard(player, target, card.uid)
  } else if (reward.kind === 'resonance') {
    player.resonanceLevels[reward.id] = (player.resonanceLevels[reward.id] ?? 0) + reward.amount
  } else if (reward.kind === 'blessing') {
    const blessing = blessings[reward.id]
    const key = blessing.stat as 'power' | 'mult'
    player[key] = String(BigInt(player[key]) + BigInt(blessing.value * reward.amount))
  } else {
    player.items[reward.id] = (player.items[reward.id] ?? 0) + reward.amount
  }

  const title = rewardTitle(reward, player)
  const detail = rewardText(reward, player)
  advanceBonusRewardIfAny(player, stage)
  recordEvent(player, { kind: 'loot', stage, title, detail })
  return true
}

export function levelThreshold(level: number) {
  return progression.levelXp + Math.floor(level / 8) * 4
}

export function dustForNextLevel(card: OwnedCard) {
  const remaining = Math.max(1, levelThreshold(card.level) - card.xp)
  return Math.ceil(remaining / progression.dustXp)
}

function gainXp(card: OwnedCard, amount: number, trackInvested = false) {
  if (card.level >= opportunityConfig.maxCardLevel) return
  card.xp += amount
  if (trackInvested) card.investedXp = (card.investedXp ?? 0) + amount
  while (card.xp >= levelThreshold(card.level) && card.level < opportunityConfig.maxCardLevel) {
    card.xp -= levelThreshold(card.level)
    card.level++
  }
}

export function cultivateCard(player: Player, uid: number, amount = 1) {
  const card = cardByUid(player, uid)
  if (!card || card.level >= opportunityConfig.maxCardLevel || !canConfigure(player) || !Number.isSafeInteger(amount) || amount < 1 || player.items.dust < amount) return false
  player.items.dust -= amount
  gainXp(card, amount * progression.dustXp, true)
  recordEvent(player, { kind: 'cultivate', stage: player.frontier, title: catalog[card.id].name, detail: '注入蕴灵砂 ×' + amount + ' · Lv.' + (card.level + 1) })
  return true
}

export function useItem(player: Player, id: string, uid?: number) {
  const item = itemById.get(id)
  const effect = item?.effect
  if (!item || !effect || !canConfigure(player) || !(player.items[id] > 0)) return false

  let title = item.name
  let detail = itemDescription(item)
  if (effect.kind === 'xp') {
    const card = uid === undefined ? undefined : cardByUid(player, uid)
    if (!card || card.level >= opportunityConfig.maxCardLevel || !Number.isSafeInteger(card.xp + effect.amount)) return false
    gainXp(card, effect.amount, true)
    title = catalog[card.id].name
    detail = '使用' + item.name + ' · Lv.' + (card.level + 1)
  } else if (effect.kind === 'cultivation') {
    player.cultivation = String(BigInt(player.cultivation) + BigInt(effect.amount))
  } else if (effect.kind === 'exchange') {
    const next = player.items[effect.target] + effect.amount
    if (!Number.isSafeInteger(next)) return false
    player.items[effect.target] = next
  }
  player.items[id]--
  recordEvent(player, { kind: 'cultivate', stage: player.frontier, title, detail })
  return true
}

export function starPlan(player: Player, uid: number) {
  const card = cardByUid(player, uid)
  const needed = card ? progression.starCopies[card.stars] : undefined
  const minLevelRequired = card ? (card.stars + 1) * 2 : 0
  const candidates: OwnedCard[] = []
  const cost = card ? card.stars + 1 : 0
  const essence = Math.min(player.items.essence, cost)
  const core = (cost - essence) * 2
  const availableCore = player.items.core - (player.breakthrough !== null ? progression.breakthroughCore : 0)
  const enabled = Boolean(card && needed && card.level >= minLevelRequired && canConfigure(player) &&
    realmFor(player.realm).canStar && availableCore >= core)
  return { needed, minLevelRequired, candidates, cost, essence, core, enabled }
}

export function raiseStar(player: Player, uid: number) {
  const card = cardByUid(player, uid)
  const plan = starPlan(player, uid)
  if (!card || !plan.enabled) return false
  player.items.essence -= plan.essence
  player.items.core -= plan.core
  card.stars++
  recordEvent(player, { kind: 'star', stage: player.frontier, title: catalog[card.id].name, detail: '★' + card.stars })
  return true
}

export function breakRealm(player: Player) {
  if (!breakthroughReady(player) || !player.trialPassed || player.breakthrough === null) return false
  const powerGain = realmPower(player.breakthrough) - realmPower(player.realm)
  player.items.core -= progression.breakthroughCore
  player.realm = player.breakthrough
  player.cultivation = String(BigInt(player.cultivation) - BigInt(progression.cultivation.required))
  player.trialPassed = false
  player.breakthrough = null

  const ownedIds = new Set(player.collection.map(card => card.id))
  const qualityFloor = Math.min(progression.quality.length - 1, 1 + Math.floor((player.realm - 1) / 3))
  const rewards = (['装备', '辅助'] as const).map(slot => {
    const eligible = cards.filter(card => card.slot === slot && !card.curse && (card.minRealm ?? 0) <= player.realm)
    const unowned = eligible.filter(card => !ownedIds.has(card.id))
    const pool = unowned.length ? unowned : eligible
    const card = pool[stepRng(player, pool.length)]
    const reward = awardCard(player, card.id, Math.max(qualityFloor, card.quality ?? 0))
    const name = qualityFor(reward.quality).name + '「' + card.name + '」'
    return ownedIds.has(card.id) ? name + '（重复转化）' : name
  })
  recordEvent(player, {
    kind: 'breakthrough',
    stage: player.frontier,
    title: player.realm === 9 ? '渡劫飞升' : '境界突破',
    detail: [realmName(player.realm), '境界威力 +' + powerGain, ...rewards].join(' · ')
  })
  return true
}

export function trainingRemaining(player: Player, stage: number) {
  return stage >= 0 && stage < player.frontier ? Math.max(0, progression.trainingPerStage - (player.training[stage] ?? 0)) : 0
}

export function recentTrainingStages(player: Player, limit = 6) {
  const stages: { stage: number; remaining: number; enemy: Encounter }[] = []
  for (let stage = player.frontier - 1; stage >= 0 && stages.length < limit; stage--) {
    const remaining = trainingRemaining(player, stage)
    if (remaining > 0) stages.push({ stage, remaining, enemy: encounterFor(player.seed, stage) })
  }
  return stages
}

export function continueCost(player: Player): { kind: 'dust' | 'cultivation'; amount: number } | null {
  if (!player.battle || player.battle.run.phase !== 'lost' || player.battle.run.continued) return null
  if (player.items.dust >= 1) return { kind: 'dust', amount: 1 }
  if (BigInt(player.cultivation) >= 5n) return { kind: 'cultivation', amount: 5 }
  return null
}

export function continueBattle(player: Player) {
  const cost = continueCost(player)
  const battle = player.battle
  if (!cost || !battle) return false
  if (cost.kind === 'dust') player.items.dust -= cost.amount
  else player.cultivation = String(BigInt(player.cultivation) - BigInt(cost.amount))
  if (!resumeRun(battle.run, 2, 1)) return false
  delete battle.defeatReward
  recordEvent(player, {
    kind: 'practice',
    stage: battle.run.stage,
    title: '燃元续战',
    detail: (cost.kind === 'dust' ? '消耗蕴灵砂 ×1' : '消耗修为 ×5') + ' · 保留残血续出 2 招'
  })
  return true
}

export type VictorySummary = {
  cultivation: number
  cardXp: number
  participants: number
  peak: string
  mode: 'frontier' | 'training' | 'trial'
  levelUps?: LevelUpNotice[]
  masteryNotice?: string
}

function victory(player: Player, run: Run, enemy: Encounter): VictorySummary {
  const battle = player.battle!
  // Increment manual mastery ONCE per victorious battle!
  const manualId = run.gear[0]
  let masteryNotice: string | undefined
  if (manualId && !battle.recovery) {
    const prevClears = player.manualMastery[manualId] ?? 0
    const prevStage = masteryInfoFor(manualId, prevClears).stage
    player.manualMastery[manualId] = prevClears + 1
    const nextStage = masteryInfoFor(manualId, prevClears + 1).stage
    if (nextStage !== prevStage) {
      masteryNotice = `${catalog[manualId]?.name ?? manualId} 领悟突破至「${nextStage}」`
    }
  }

  if (battle.mode === 'trial') {
    player.trialPassed = true
    recordEvent(player, { kind: 'trial', stage: run.stage, title: enemy.name, damage: run.damage })
    return { cultivation: 0, cardXp: 0, participants: 0, peak: run.peakDamage, mode: battle.mode, ...(masteryNotice ? { masteryNotice } : {}) }
  }
  const cultivationGain = battle.mode === 'training' ? progression.cultivation.training : progression.cultivation.clear
  player.cultivation = String(BigInt(player.cultivation) + BigInt(cultivationGain))
  const fullTraining = battle.mode === 'training' && !battle.recovery && trainingRemaining(player, run.stage) > 0
  if (battle.mode === 'training') {
    if (fullTraining) {
      player.training[run.stage] = (player.training[run.stage] ?? 0) + 1
      player.items.dust += progression.trainingDust
    }
  } else {
    for (const [id, gain] of Object.entries(battle.insights ?? {})) {
      const before = player.insights[id] ?? 0
      const after = Math.min(progression.insightLimit, before + Number(gain))
      player.insights[id] = after
      player.power = String(BigInt(player.power) + BigInt(after - before))
    }
    player.frontier++
    player.pity = Math.min(player.pity + 1, cardPity.after)
    // 天道试炼: winning a battle with heaven-trial active grants +1 extra independent 3-choice reward!
    if (run.activeBoons?.some(b => b.id === 'heaven-trial' && b.kind === 'risk' && b.remaining > 0)) {
      player.bonusRewardsRemaining = (player.bonusRewardsRemaining ?? 0) + 1
    }
    player.pending = {
      stage: run.stage,
      choices: generateTianCiOpportunities(player, enemy, activeRulesFor(player, { ignoreBoons: true }), levelThreshold)
    }
    if (isBreakthroughStage(run.stage)) {
      player.breakthrough = chapterFor(player.frontier)
      player.items.core += progression.bossCore
    }
  }
  const clearXp = isBreakthroughStage(run.stage) ? progression.bossXp : enemy.boss ? progression.rankBossXp : progression.normalXp
  let xp = battle.mode === 'training' ? (fullTraining ? progression.trainingXp : progression.cultivation.practiceXp) : clearXp
  // 悟道灵茶: double card XP for next 3 effective clears!
  if (!battle.recovery) {
    const tea = player.activeBoons.find(b => b.id === 'enlightenment-tea' && b.kind === 'temp' && b.remaining > 0)
    if (tea) {
      xp *= 2
      tea.remaining--
      player.activeBoons = player.activeBoons.filter(b => b.remaining > 0)
    }
  }
  let participants = 0
  const levelUps: LevelUpNotice[] = []
  const fixedUids = player.treasure !== null ? [...player.gear, player.treasure] : [...player.gear]
  for (const uid of new Set([...fixedUids, ...battle.participants])) {
    const card = cardByUid(player, uid)
    if (card) {
      const beforeLevel = card.level
      gainXp(card, xp, false)
      if (card.level > beforeLevel) {
        levelUps.push({ name: catalog[card.id].name, from: beforeLevel + 1, to: card.level + 1 })
      }
      participants++
    }
  }
  recordEvent(player, {
    kind: battle.mode === 'training' ? 'practice' : 'clear',
    stage: run.stage,
    title: enemy.name,
    template: enemy.template,
    damage: run.damage,
    boss: enemy.boss,
    rank: enemy.rank,
    recovery: battle.recovery
  })
  return {
    cultivation: cultivationGain,
    cardXp: xp * participants,
    participants,
    peak: run.peakDamage,
    mode: battle.mode,
    ...(levelUps.length ? { levelUps } : {}),
    ...(masteryNotice ? { masteryNotice } : {})
  }
}

export function strikePlayer(player: Player, trace = true) {
  const battle = player.battle
  if (!battle || battle.run.phase !== 'battle') return
  const { run } = battle
  const permanentSelected = run.selected.filter(uid => !run.deck.find(copy => copy.uid === uid)?.temporary)
  battle.participants = [...new Set([...battle.participants, ...permanentSelected])]
  const auxiliaries = run.selected.map(uid => run.deck.find(copy => copy.uid === uid)?.id).filter((id): id is string => Boolean(id))
  attack(run, trace)
  if (BigInt(run.peakDamage) > BigInt(player.peak)) {
    player.peak = run.peakDamage
    const fixedUids = player.treasure !== null ? [...player.gear, player.treasure] : [...player.gear]
    player.bestHit = {
      damage: player.peak,
      stage: run.stage,
      enemy: run.expedition!.enemy.name,
      mode: battle.mode,
      gear: fixedUids.map(uid => {
        const { id, level, quality, stars } = cardByUid(player, uid)!
        return { id, level, quality, stars }
      }),
      auxiliaries
    }
    updateAchievements(player)
  }
  if (run.last?.insight && battle.mode === 'frontier') {
    const insights = battle.insights ??= {}
    for (const [id, gain] of Object.entries(run.last.insight)) {
      if (BigInt(gain) > BigInt(insights[id] ?? 0)) insights[id] = gain
    }
  }
  if (run.phase === 'lost') {
    player.defeats++
    const target = BigInt(run.expedition!.enemy.target)
    const ratioPct = target > 0n ? Number(BigInt(run.damage) * 100n / target) : 0
    const xpEach = battle.mode === 'trial' ? 0 : Math.max(2, Math.min(6, Math.round(ratioPct / 15)))
    const cultGain = battle.mode === 'trial' ? 0 : ratioPct >= 50 ? 3 : ratioPct >= 20 ? 2 : 1
    const levelUps: LevelUpNotice[] = []
    let participants = 0
    const fixedUids = player.treasure !== null ? [...player.gear, player.treasure] : [...player.gear]
    if (xpEach > 0) {
      for (const uid of new Set([...fixedUids, ...battle.participants])) {
        const card = cardByUid(player, uid)
        if (card) {
          const beforeLevel = card.level
          gainXp(card, xpEach)
          if (card.level > beforeLevel) {
            levelUps.push({ name: catalog[card.id].name, from: beforeLevel + 1, to: card.level + 1 })
          }
          participants++
        }
      }
    }
    if (cultGain > 0) player.cultivation = String(BigInt(player.cultivation) + BigInt(cultGain))
    battle.defeatReward = { cultivation: cultGain, cardXp: xpEach * participants, levelUps }
    recordEvent(player, { kind: 'defeat', stage: run.stage, title: run.expedition!.enemy.name, damage: run.damage })
  }
  if (run.phase === 'reward') return victory(player, run, run.expedition!.enemy)
}

export function previewPlayer(player: Player) {
  return player.battle ? calculate(player.battle.run) : null
}

/**
 * V3.0 Save Loader: strictly accepts V9 saves; legacy V7/V8 saves are discarded cleanly on load so players start fresh.
 */
export function migratePlayer(value: unknown): Player | null {
  if (!value || typeof value !== 'object' || !('version' in value)) return null
  const raw = structuredClone(value) as Record<string, unknown>
  if (raw.version !== 9) {
    throw new Error('仅支持 V9 角色存档版本（旧版存档已重置）')
  }
  if (!raw.manualMastery || typeof raw.manualMastery !== 'object') raw.manualMastery = {}
  if (raw.treasure === undefined) raw.treasure = null
  if (!Array.isArray(raw.activeBoons)) raw.activeBoons = []
  if (!Array.isArray(raw.forgottenIds)) raw.forgottenIds = []
  if (typeof raw.bonusRewardsRemaining !== 'number') raw.bonusRewardsRemaining = 0
  return raw as unknown as Player
}

export { manualConfigs }
