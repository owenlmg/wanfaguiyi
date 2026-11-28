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
  resumeRun
} from './engine'
import type { DaoArtId, Run } from './engine'
import rewardConfig from './reward-pools.json'
import itemData from './items.json'
import { chapterFor, encounterFor, isBreakthroughStage, progression, realmFor, realmName, realmPower, seedHash, stepRng } from './world'
import type { Encounter } from './world'

export type OwnedCard = {
  uid: number
  id: string
  level: number
  xp: number
  stars: number
  quality: number
  branches?: Record<number, string>
}

export type RewardKind = 'gear' | 'aux' | 'relic' | 'material' | 'advance' | 'resonance' | 'blessing' | 'purge' | 'curse'
export type Opportunity = { kind: RewardKind; id: string; quality: number; amount: number }

export type LevelUpNotice = { name: string; from: number; to: number }
export type DefeatReward = { cultivation: number; cardXp: number; levelUps: LevelUpNotice[] }
export type Player = {
  version: 7
  daoArt: DaoArtId
  achievements: string[]
  bestHit: HitRecord | null
  pity: number
  defeats: number
  insights: Record<string, number>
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
  gear: number[]
  deck: number[]
  items: Record<string, number>
  power: string
  mult: string
  peak: string
  resonanceLevels: Record<string, number>
  legacyCultivation: string[]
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
  const card: OwnedCard = { uid: player.nextUid++, id, level, xp: 0, stars: 0, quality }
  player.collection.push(card)
  if (!catalog[id]?.curse && !player.discoveries.includes(id)) player.discoveries.push(id)
  return card
}

export function createPlayer(seed: string, path?: string): Player {
  const initial = newRun(seed, path)
  const player: Player = {
    version: 7,
    daoArt: defaultDaoArt(path),
    achievements: [],
    bestHit: null,
    pity: 0,
    defeats: 0,
    insights: {},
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
    gear: [],
    deck: [],
    items: { dust: 0, core: 0, essence: 0 },
    power: '0',
    mult: '0',
    peak: '0',
    resonanceLevels: {},
    legacyCultivation: [],
    pending: null,
    battle: null,
    breakthrough: null,
    training: {},
    history: []
  }
  player.gear = initial.gear.map(id => awardCard(player, id).uid)
  player.deck = initial.deck.map(copy => awardCard(player, copy.id).uid)
  recordEvent(player, { kind: 'start', stage: 0, title: '踏入仙途', detail: path ?? '通用' })
  return player
}

export const canConfigure = (player: Player) => player.battle?.run.phase !== 'battle'

export function setDaoArt(player: Player, art: DaoArtId) {
  if (!canConfigure(player) || !Object.hasOwn(daoArtById, art)) return false
  player.daoArt = art
  return true
}

export function canEquip(player: Player, position: number, card: OwnedCard | undefined) {
  if (!canConfigure(player) || !card || player.gear.includes(card.uid) || catalog[card.id].slot !== gearSlots[position]) return false
  // Echoes of the same equipment cannot occupy both relic slots.
  if (player.gear.some((current, index) => index !== position && cardByUid(player, current)?.id === card.id)) return false
  return true
}

export function equipCard(player: Player, position: number, uid: number) {
  if (!canEquip(player, position, cardByUid(player, uid))) return false
  player.gear[position] = uid
  recordEvent(player, { kind: 'equip', stage: player.frontier, title: catalog[cardByUid(player, uid)!.id].name, detail: gearSlots[position] })
  return true
}

export function editDeck(player: Player, uid: number) {
  const card = cardByUid(player, uid)
  if (!canConfigure(player) || !card || catalog[card.id].slot !== '辅助') return false
  if (player.deck.includes(uid)) {
    // Curse / tainted cards bound to the deck cannot be freely removed; purge them via 化繁为简 or banish in battle via 弃牌.
    if (catalog[card.id].curse) return false
    if (player.deck.length <= progression.deck.min) return false
    player.deck = player.deck.filter(value => value !== uid)
  } else {
    if (player.deck.length >= progression.deck.max) return false
    player.deck.push(uid)
  }
  return true
}

export function strength(card: OwnedCard) {
  return card.level + card.stars * progression.starStrength + qualityFor(card.quality).power
}

function makeBattle(
  player: Player,
  enemy: Encounter,
  seed: string,
  replacement?: { slot: number; card: OwnedCard }
) {
  const gear = player.gear.map((uid, index) => replacement?.slot === index ? replacement.card : cardByUid(player, uid)!)
  const branchEffects = Object.fromEntries([
    ...gear.map(card => ['g:' + card.id, Object.values(card.branches ?? {})]),
    ...player.deck.map(uid => ['a:' + uid, Object.values(cardByUid(player, uid)!.branches ?? {})])
  ])
  const realm = realmFor(player.realm)
  const deck = player.deck.map(uid => {
    const card = cardByUid(player, uid)!
    return { uid, id: card.id, level: strength(card) }
  })
  return newEncounter(seed, {
    enemy,
    bonusM: player.mult,
    campaignGrowth: true,
    handSize: Math.min(7, progression.combat.hand + realm.handBonus),
    redraws: progression.combat.redraws + realm.redrawBonus,
    attacks: progression.combat.attacks
  }, {
    gear: gear.map(card => card.id),
    gearLevels: Object.fromEntries(gear.map(card => [card.id, strength(card)])),
    resonanceLevels: { ...player.resonanceLevels },
    deck,
    permanentP: String(BigInt(player.power) + BigInt(realmPower(player.realm))),
    cultivation: [...player.legacyCultivation],
    branchEffects,
    daoArt: player.daoArt
  })
}

export function previewLoadout(player: Player, enemy: Encounter) {
  return calculate(makeBattle(player, enemy, player.seed + '|loadout|' + enemy.stage))
}

export function beginBattle(player: Player, stage = player.frontier) {
  if (!canConfigure(player) || player.pending || !Number.isSafeInteger(stage) || stage < 0 || stage > player.frontier ||
      (stage === player.frontier && player.breakthrough !== null)) return false
  const enemy = encounterFor(player.seed, stage)
  const run = makeBattle(player, enemy, player.seed + '|' + stage + '|' + player.attempts++)
  player.battle = { mode: stage < player.frontier ? 'training' : 'frontier', run, participants: [] }
  return true
}

export function breakthroughReady(player: Player) {
  return canConfigure(player) && !player.pending && player.breakthrough !== null &&
    BigInt(player.cultivation) >= BigInt(progression.cultivation.required) && player.items.core >= progression.breakthroughCore
}

export function beginTrial(player: Player) {
  if (!breakthroughReady(player) || player.trialPassed || !player.frontier) return false
  const encounter = encounterFor(player.seed, player.frontier - 1)
  const enemy = {
    ...encounter,
    name: '破境试炼',
    title: encounter.name + ' · 心魔化身',
    target: String(BigInt(encounter.target) * BigInt(progression.cultivation.trialPercent) / 100n)
  }
  const run = makeBattle(player, enemy, player.seed + '|trial|' + player.attempts++)
  player.battle = { mode: 'trial', run, participants: [] }
  return true
}

export function beginRecovery(player: Player) {
  if (!player.defeats || !canConfigure(player) || player.pending) return false
  const enemy = {
    ...encounterFor(player.seed, 0),
    name: '磨心剑傀',
    title: '静心历练 · 练习招式并积累修为',
    target: String(progression.recoveryTarget),
    rhythm: undefined
  }
  const run = makeBattle(player, enemy, player.seed + '|recovery|' + player.attempts++)
  player.battle = { mode: 'training', recovery: true, run, participants: [] }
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
  const old = cardByUid(player, player.gear[slot])!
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
  let roll = seedHash(player.seed + '|item|' + player.rng + '|' + kind) % total
  for (const item of eligible) {
    if (roll < item.weight) return { id: item.id, amount: Math.max(1, quality - item.minQuality + 1) }
    roll -= item.weight
  }
  return { id: kind === 'material' ? 'dust' : quality >= 2 ? 'core' : 'essence', amount: quality + 1 }
}

function cardKind(id: string): RewardKind {
  return catalog[id].slot === '辅助' ? 'aux' : catalog[id].slot === '法宝' ? 'relic' : 'gear'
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
  const entries = rewardConfig.entries.filter(entry =>
    entry.realm <= chapter && (entry.kind !== 'purge' || player.deck.length > progression.deck.min)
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
    const possible = cards.filter(card => !uniqueCardIds.has(card.id) && (card.minRealm ?? 0) <= chapter && (card.quality ?? 0) <= cardPity.quality)
    const card = possible[stepRng(player, possible.length)]
    choices.push({ id: card.id, kind: cardKind(card.id), quality: cardPity.quality, amount: 1 })
  }
  if (choices[0]) {
    const removeIndex = pool.findIndex(entry => entry.kind === choices[0].kind)
    if (removeIndex >= 0) pool.splice(removeIndex, 1)
  }
  for (let index = choices.length; index < 3; index++) {
    const pick = weighted(player, pool.map(entry => entry.weight + Math.min(chapter, 9) * entry.realmGrowth +
      (majorBoss ? entry.bossBonus : 0) + ((entry.enemyBonus as Record<string, number | undefined>)[enemy.type] ?? 0)))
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
    const named = kind === 'blessing' ? rewardConfig.blessings : kind === 'resonance' ? resonances : candidates
    const id = named[stepRng(player, named.length)].id
    choices.push({ kind, id, quality, amount: quality + 1 })
  }
  return choices
}

export function rewardTitle(reward: Opportunity) {
  if (reward.kind === 'purge') return '化繁为简'
  return catalog[reward.id]?.name ?? blessings[reward.id]?.name ?? itemById.get(reward.id)?.name ??
    resonances.find(resonance => resonance.id === reward.id)?.name ?? reward.id
}

export function rewardText(reward: Opportunity) {
  if (reward.kind === 'purge') {
    const bonus = purgeBonus(reward.quality)
    const extras = [
      bonus.power ? '永久威力 +' + bonus.power : '',
      bonus.dust ? '蕴灵砂 ×' + bonus.dust : '',
      bonus.essence ? '星粹 ×' + bonus.essence : ''
    ].filter(Boolean)
    return '从牌库舍弃 1 张辅助牌' + (extras.length ? ' · 额外获得' + extras.join('、') : '')
  }
  if (catalog[reward.id]) return describe(catalog[reward.id], qualityFor(reward.quality).power, true)
  if (reward.kind === 'blessing') {
    const blessing = blessings[reward.id]
    return (blessing.stat === 'power' ? '永久威力 +' : '永久倍率百分点 +') + (blessing.value * reward.amount)
  }
  if (reward.kind === 'resonance') return '永久共鸣强化 +' + reward.amount
  const item = itemById.get(reward.id)
  return '获得 ' + reward.amount + ' 件' + (item?.effect ? ' · ' + itemDescription(item) : '')
}

export function rollRandomGift(player: Player, enemy: Encounter): Opportunity {
  const chapter = chapterFor(enemy.stage)
  const deckCurseIds = player.deck
    .map(uid => cardByUid(player, uid)?.id)
    .filter((id): id is string => Boolean(id && catalog[id]?.curse))
  const deckCurseCount = deckCurseIds.length
  const rng = { rng: seedHash(player.seed + '|gift|' + enemy.stage + '|' + player.rng) }

  // Cap negative/double-edged cards at max 2 in active deck so negative cards stay spicy but never flood hand.
  const curseChance = deckCurseCount === 0 ? (enemy.stage >= 1 ? 70 : 55) : deckCurseCount === 1 ? 22 : 0
  const eligibleCurses = curseCards.filter(card => !deckCurseIds.includes(card.id))
  if (curseChance > 0 && eligibleCurses.length > 0 && stepRng(rng, 100) < curseChance) {
    // Weight double-edged cards (special positive upside + drawback) higher than pure curses
    const weightedPool = eligibleCurses.flatMap(card =>
      card.effects.some(e => !e.inHand) ? [card, card] : [card]
    )
    const picked = weightedPool[stepRng(rng, weightedPool.length)]
    return { kind: 'curse', id: picked.id, quality: 0, amount: 1 }
  }

  // Otherwise grant a random positive bonus card (55%) or cultivation material (45%)
  if (stepRng(rng, 100) < 55) {
    const auxPool = cards.filter(card => !uniqueCardIds.has(card.id) && (card.minRealm ?? 0) <= chapter && card.slot === '辅助')
    const picked = auxPool[stepRng(rng, auxPool.length)]
    const quality = stepRng(rng, 100) < 28 ? 1 : 0
    return { kind: 'aux', id: picked.id, quality, amount: 1 }
  }
  if (stepRng(rng, 100) < 40) {
    return { kind: 'material', id: 'spirit-pill', quality: 1, amount: 1 }
  }
  return { kind: 'material', id: 'dust', quality: 0, amount: 2 }
}

function applyRandomGift(player: Player, gift: Opportunity | undefined, stage: number) {
  if (!gift) return
  if (gift.kind === 'curse' && catalog[gift.id]?.curse) {
    const card = awardCard(player, gift.id, 0)
    if (player.deck.length < progression.deck.max) {
      player.deck.push(card.uid)
    } else {
      // Swap out the weakest non-curse card back into collection so deck stays within max limit
      const weakestUid = player.deck
        .map(uid => cardByUid(player, uid))
        .filter((item): item is OwnedCard => Boolean(item && !catalog[item.id]?.curse))
        .sort((a, b) => strength(a) - strength(b) || a.quality - b.quality || a.level - b.level)[0]?.uid
      if (weakestUid !== undefined) {
        player.deck = player.deck.filter(uid => uid !== weakestUid)
        player.deck.push(card.uid)
      }
    }
    recordEvent(player, {
      kind: 'loot',
      stage,
      title: '随机赠予 · ' + catalog[gift.id].name,
      detail: '已自动编入牌库（战斗中弃牌可本场放逐）'
    })
    return
  }
  if (catalog[gift.id]) {
    awardCard(player, gift.id, gift.quality)
    recordEvent(player, {
      kind: 'loot',
      stage,
      title: '随机赠予 · ' + catalog[gift.id].name,
      detail: qualityFor(gift.quality).name + ' · 已收入卡库'
    })
    return
  }
  player.items[gift.id] = (player.items[gift.id] ?? 0) + gift.amount
  recordEvent(player, {
    kind: 'loot',
    stage,
    title: '随机赠予 · ' + rewardTitle(gift),
    detail: rewardText(gift)
  })
}

export function skipOpportunity(player: Player) {
  if (!player.pending) return false
  const { stage, gift } = player.pending
  applyRandomGift(player, gift, stage)
  player.pending = null
  recordEvent(player, { kind: 'loot', stage, title: '弃缘而去', detail: gift ? '已收下随机赠予，放弃三选一' : '放弃本次机缘' })
  return true
}

export function takeOpportunity(player: Player, index: number, target?: number) {
  const reward = player.pending?.choices[index]
  if (!reward) return false
  const pendingGift = player.pending!.gift
  const stage = player.pending!.stage
  if (reward.kind === 'purge') {
    if (target === undefined || !player.deck.includes(target) || player.deck.length <= progression.deck.min) return false
    const removedCard = cardByUid(player, target)
    if (!removedCard) return false
    player.deck = player.deck.filter(uid => uid !== target)
    player.collection = player.collection.filter(card => card.uid !== target)
    const bonus = purgeBonus(reward.quality)
    if (bonus.power) player.power = String(BigInt(player.power) + BigInt(bonus.power))
    player.items.dust += bonus.dust
    player.items.essence += bonus.essence
    applyRandomGift(player, pendingGift, stage)
    player.pending = null
    recordEvent(player, {
      kind: 'loot',
      stage,
      title: '化繁为简 · 舍弃' + catalog[removedCard.id].name,
      detail: qualityFor(reward.quality).name + ' · ' + rewardText(reward)
    })
    return true
  }
  if (target !== undefined && (!catalog[reward.id] || !canEquip(player, target, { uid: player.nextUid, id: reward.id, level: 0, xp: 0, stars: 0, quality: reward.quality }))) return false
  applyRandomGift(player, pendingGift, stage)
  if (catalog[reward.id]) {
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
  player.pending = null
  recordEvent(player, { kind: 'loot', stage, title: rewardTitle(reward), detail: qualityFor(reward.quality).name + ' · ' + rewardText(reward) })
  return true
}

export function levelThreshold(level: number) {
  return progression.levelXp + Math.floor(level / 8) * 4
}

export function dustForNextLevel(card: OwnedCard) {
  const remaining = Math.max(1, levelThreshold(card.level) - card.xp)
  return Math.ceil(remaining / progression.dustXp)
}

function gainXp(card: OwnedCard, amount: number) {
  card.xp += amount
  while (card.xp >= levelThreshold(card.level)) {
    card.xp -= levelThreshold(card.level)
    card.level++
  }
}

export function cultivateCard(player: Player, uid: number, amount = 1) {
  const card = cardByUid(player, uid)
  if (!card || !canConfigure(player) || !Number.isSafeInteger(amount) || amount < 1 || player.items.dust < amount) return false
  player.items.dust -= amount
  gainXp(card, amount * progression.dustXp)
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
    if (!card || !Number.isSafeInteger(card.xp + effect.amount)) return false
    gainXp(card, effect.amount)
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

export function salvageYield(card: OwnedCard) {
  const base =
    card.quality >= 3 ? { dust: 0, essence: 2, core: 1 } :
    card.quality === 2 ? { dust: 4, essence: 1, core: 0 } :
    card.quality === 1 ? { dust: 4, essence: 0, core: 0 } :
    { dust: 2, essence: 0, core: 0 }
  return {
    dust: base.dust + Math.floor(card.level * 1.5) + card.stars * 2,
    essence: base.essence,
    core: base.core
  }
}

export function canSalvage(player: Player, uid: number) {
  if (!canConfigure(player)) return false
  const card = cardByUid(player, uid)
  if (!card) return false
  return !player.gear.includes(uid) && !player.deck.includes(uid)
}

export function redundantCommonUids(player: Player) {
  const groups = new Map<string, OwnedCard[]>()
  for (const card of player.collection) {
    const list = groups.get(card.id)
    if (list) list.push(card)
    else groups.set(card.id, [card])
  }
  const result: number[] = []
  for (const copies of groups.values()) {
    if (copies.length <= 1) continue
    const sorted = [...copies].sort((a, b) =>
      Number(player.gear.includes(b.uid) || player.deck.includes(b.uid)) - Number(player.gear.includes(a.uid) || player.deck.includes(a.uid)) ||
      b.quality - a.quality || b.stars - a.stars || b.level - a.level || b.xp - a.xp || a.uid - b.uid
    )
    const keep = sorted[0].uid
    for (const copy of sorted.slice(1)) {
      if (copy.uid !== keep && copy.quality === 0 && copy.stars === 0 && copy.level === 0 && canSalvage(player, copy.uid)) {
        result.push(copy.uid)
      }
    }
  }
  return result
}

export function salvageCards(player: Player, uids: number[]) {
  if (!canConfigure(player)) return null
  const unique = [...new Set(uids)].filter(uid => canSalvage(player, uid))
  if (!unique.length) return null
  const removed = new Set(unique)
  const total = { count: unique.length, dust: 0, essence: 0, core: 0 }
  for (const uid of unique) {
    const card = cardByUid(player, uid)!
    const gain = salvageYield(card)
    total.dust += gain.dust
    total.essence += gain.essence
    total.core += gain.core
  }
  player.collection = player.collection.filter(card => !removed.has(card.uid))
  player.items.dust += total.dust
  player.items.essence += total.essence
  player.items.core += total.core
  const parts = [
    total.dust ? '蕴灵砂 ×' + total.dust : '',
    total.essence ? '星粹 ×' + total.essence : '',
    total.core ? '破境玉 ×' + total.core : ''
  ].filter(Boolean)
  recordEvent(player, {
    kind: 'salvage',
    stage: player.frontier,
    title: '炼化 ' + total.count + ' 张卡牌',
    detail: parts.join(' · ')
  })
  return total
}

export function starPlan(player: Player, uid: number) {
  const card = cardByUid(player, uid)
  const needed = card ? progression.starCopies[card.stars] : undefined
  const candidates = card ? player.collection.filter(copy => copy.id === card.id && copy.uid !== uid &&
    !player.gear.includes(copy.uid) && !player.deck.includes(copy.uid))
    .sort((a, b) => a.quality - b.quality || a.stars - b.stars || a.level - b.level || a.xp - b.xp) : []
  const cost = card ? card.stars + 1 : 0
  const essence = Math.min(player.items.essence, cost)
  const core = (cost - essence) * 2
  const availableCore = player.items.core - (player.breakthrough !== null ? progression.breakthroughCore : 0)
  const enabled = Boolean(card && needed && candidates.length >= needed && canConfigure(player) &&
    realmFor(player.realm).canStar && availableCore >= core)
  return { needed, candidates, cost, essence, core, enabled }
}

export function raiseStar(player: Player, uid: number) {
  const card = cardByUid(player, uid)
  const plan = starPlan(player, uid)
  if (!card || !plan.enabled) return false
  const consumed = plan.candidates.slice(0, plan.needed)
  player.collection = player.collection.filter(copy => !consumed.some(material => material.uid === copy.uid))
  player.items.essence -= plan.essence
  player.items.core -= plan.core
  card.stars++
  recordEvent(player, { kind: 'star', stage: player.frontier, title: catalog[card.id].name, detail: '★' + card.stars })
  return true
}

export function breakRealm(player: Player) {
  if (!breakthroughReady(player) || !player.trialPassed || player.breakthrough === null) return false
  player.items.core -= progression.breakthroughCore
  player.realm = player.breakthrough
  player.cultivation = String(BigInt(player.cultivation) - BigInt(progression.cultivation.required))
  player.trialPassed = false
  player.breakthrough = null
  recordEvent(player, { kind: 'breakthrough', stage: player.frontier, title: player.realm === 9 ? '渡劫飞升' : '境界突破', detail: realmName(player.realm) })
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
}

function victory(player: Player, run: Run, enemy: Encounter): VictorySummary {
  const battle = player.battle!
  if (battle.mode === 'trial') {
    player.trialPassed = true
    recordEvent(player, { kind: 'trial', stage: run.stage, title: enemy.name, damage: run.damage })
    return { cultivation: 0, cardXp: 0, participants: 0, peak: run.peakDamage, mode: battle.mode }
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
    player.pending = { stage: run.stage, choices: opportunities(player, enemy), gift: rollRandomGift(player, enemy) }
    if (isBreakthroughStage(run.stage)) {
      player.breakthrough = chapterFor(player.frontier)
      player.items.core += progression.bossCore
    }
  }
  const clearXp = isBreakthroughStage(run.stage) ? progression.bossXp : enemy.boss ? progression.rankBossXp : progression.normalXp
  const xp = battle.mode === 'training' ? (fullTraining ? progression.trainingXp : progression.cultivation.practiceXp) : clearXp
  let participants = 0
  const levelUps: LevelUpNotice[] = []
  for (const uid of new Set([...player.gear, ...battle.participants])) {
    const card = cardByUid(player, uid)
    if (card) {
      const beforeLevel = card.level
      gainXp(card, xp)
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
    ...(levelUps.length ? { levelUps } : {})
  }
}

export function strikePlayer(player: Player, trace = true) {
  const battle = player.battle
  if (!battle || battle.run.phase !== 'battle') return
  const { run } = battle
  battle.participants = [...new Set([...battle.participants, ...run.selected])]
  const auxiliaries = run.selected.map(uid => run.deck.find(copy => copy.uid === uid)?.id).filter((id): id is string => Boolean(id))
  attack(run, trace)
  if (BigInt(run.peakDamage) > BigInt(player.peak)) {
    player.peak = run.peakDamage
    player.bestHit = {
      damage: player.peak,
      stage: run.stage,
      enemy: run.expedition!.enemy.name,
      mode: battle.mode,
      gear: player.gear.map(uid => {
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
    if (xpEach > 0) {
      for (const uid of new Set([...player.gear, ...battle.participants])) {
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

export function migratePlayer(value: unknown): Player | null {
  if (!value || typeof value !== 'object' || !('version' in value)) return null
  if (value.version !== 7) throw new Error('仅支持 V7 角色存档版本')
  return structuredClone(value) as Player
}
