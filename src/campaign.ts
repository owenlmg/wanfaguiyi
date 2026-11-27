import { attack, calculate, cards, catalog, describe, enemies, gearSlots, newEncounter, newRun, resonances } from './engine'
import type { Run } from './engine'
import { migrateRun } from './migration'
import rewardConfig from './reward-pools.json'
import items from './items.json'
import { chapterFor, encounterFor, progression, realmFor, seedHash, stepRng } from './world'
import type { Encounter } from './world'

export type OwnedCard = { uid: number; id: string; level: number; xp: number; stars: number; quality: number }
export type RewardKind = 'gear' | 'aux' | 'relic' | 'material' | 'advance' | 'resonance' | 'blessing'
export type Opportunity = { kind: RewardKind; id: string; quality: number; amount: number }
export type Player = {
  version: 3; seed: string; rng: number; frontier: number; realm: number; nextUid: number; attempts: number;
  collection: OwnedCard[]; discoveries: string[]; gear: number[]; deck: number[]; items: Record<string, number>;
  power: string; mult: string; peak: string; resonanceLevels: Record<string, number>; legacyCultivation: string[];
  pending: { stage: number; choices: Opportunity[] } | null;
  battle: { mode: 'frontier' | 'training'; run: Run; participants: number[] } | null;
  breakthrough: number | null;
  training: Record<number, number>; history: { stage: number; template: string; damage: string; boss: boolean }[];
}

export { items }
const blessings = Object.fromEntries(rewardConfig.blessings.map(blessing => [blessing.id, blessing]))
export function qualityFor(index: number) { return progression.quality[index] ?? progression.quality[0] }
export function cardByUid(player: Player, uid: number) {
  return player.collection.find(card => card.uid === uid)
}
export function awardCard(player: Player, id: string, quality = 0, level = 0): OwnedCard {
  const card = { uid: player.nextUid++, id, level, xp: 0, stars: 0, quality }
  player.collection.push(card)
  if (!player.discoveries.includes(id)) player.discoveries.push(id)
  return card
}
export function createPlayer(seed: string, path?: string): Player {
  const initial = newRun(seed, path)
  const player: Player = {
    version: 3, seed, rng: seedHash(seed + '|opportunities'), frontier: 0, realm: 0, nextUid: 1, attempts: 0,
    collection: [], discoveries: [], gear: [], deck: [], items: { dust: 0, core: 0, essence: 0 },
    power: '0', mult: '0', peak: '0', resonanceLevels: {}, legacyCultivation: [], pending: null,
    battle: null, breakthrough: null, training: {}, history: []
  }
  player.gear = initial.gear.map(id => awardCard(player, id).uid)
  player.deck = initial.deck.map(copy => awardCard(player, copy.id).uid)
  return player
}
export const canConfigure = (player: Player) => player.battle?.run.phase !== 'battle'
export function equipCard(player: Player, position: number, uid: number) {
  const card = cardByUid(player, uid)
  if (!canConfigure(player) || !card || player.gear.includes(uid) || catalog[card.id].slot !== gearSlots[position]) return false
  // Echoes of the same equipment cannot occupy both relic slots.
  if (player.gear.some((current, index) => index !== position && cardByUid(player, current)?.id === card.id)) return false
  player.gear[position] = uid
  return true
}
export function editDeck(player: Player, uid: number) {
  const card = cardByUid(player, uid)
  if (!canConfigure(player) || !card || catalog[card.id].slot !== '辅助') return false
  if (player.deck.includes(uid)) {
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
export function beginBattle(player: Player, stage = player.frontier) {
  if (!canConfigure(player) || player.pending || player.breakthrough !== null || !Number.isSafeInteger(stage) || stage < 0 || stage > player.frontier) return false
  const enemy = encounterFor(player.seed, stage)
  const gear = player.gear.map(uid => cardByUid(player, uid)!)
  const realm = realmFor(player.realm)
  const endless = Math.max(0, player.realm - 9)
  const run = newEncounter(player.seed + '|' + stage + '|' + player.attempts++, {
    enemy, bonusM: player.mult, campaignGrowth: true, handSize: Math.min(7, progression.combat.hand + realm.handBonus), redraws: progression.combat.redraws + realm.redrawBonus, attacks: progression.combat.attacks
  }, {
    gear: gear.map(card => card.id), gearLevels: Object.fromEntries(gear.map(card => [card.id, strength(card)])),
    resonanceLevels: { ...player.resonanceLevels },
    deck: player.deck.map(uid => {
      const card = cardByUid(player, uid)!
      return { uid, id: card.id, level: strength(card) }
    }),
    permanentP: String(BigInt(player.power) + BigInt(realmFor(player.realm).power) + BigInt(endless) * BigInt(progression.endlessPowerPerCycle)),
    cultivation: [...player.legacyCultivation]
  })
  player.battle = { mode: stage < player.frontier ? 'training' : 'frontier', run, participants: [] }
  return true
}
function weighted(player: Player, weights: number[]) {
  let marker = stepRng(player, weights.reduce((sum, weight) => sum + weight, 0))
  return weights.findIndex(weight => (marker -= weight) < 0)
}
function opportunities(player: Player, enemy: Encounter): Opportunity[] {
  const chapter = chapterFor(enemy.stage)
  const entries = rewardConfig.entries.filter(entry => entry.realm <= chapter)
  const boost = Math.min(chapter, 9) * rewardConfig.realmQualityStep
  const qualityWeights = (enemy.boss ? rewardConfig.bossQuality : rewardConfig.normalQuality)
    .map((weight, index) => index === 0 ? weight - boost : index === 2 ? weight + boost : weight)
  const pool = [...entries]
  const choices: Opportunity[] = []
  for (let index = 0; index < 3; index++) {
    const pick = weighted(player, pool.map(entry => entry.weight + Math.min(chapter, 9) * entry.realmGrowth +
      (enemy.boss ? entry.bossBonus : 0) + ((entry.enemyBonus as Record<string, number | undefined>)[enemy.type] ?? 0)))
    const [entry] = pool.splice(pick, 1)
    const kind = entry.kind as RewardKind
    const quality = Math.max(weighted(player, qualityWeights), enemy.boss && index === 0 ? rewardConfig.bossMinimumQuality : 0)
    const candidates = cards.filter(card => (card.minRealm ?? 0) <= chapter && (card.quality ?? 0) <= quality &&
      (kind === 'aux' ? card.slot === '辅助' : kind === 'relic' ? card.slot === '法宝' : card.slot !== '辅助' && card.slot !== '法宝'))
    const named = kind === 'blessing' ? rewardConfig.blessings : kind === 'resonance' ? resonances : candidates
    const id = kind === 'material' ? 'dust' : kind === 'advance' ? (quality >= 2 ? 'core' : 'essence') : named[stepRng(player, named.length)].id
    choices.push({ kind, id, quality, amount: quality + 1 })
  }
  return choices
}
export function rewardTitle(reward: Opportunity) {
  return catalog[reward.id]?.name ?? blessings[reward.id]?.name ?? items.find(item => item.id === reward.id)?.name ??
    resonances.find(resonance => resonance.id === reward.id)?.name ?? reward.id
}
export function rewardText(reward: Opportunity) {
  if (catalog[reward.id]) return describe(catalog[reward.id], qualityFor(reward.quality).power, true)
  if (reward.kind === 'blessing') {
    const blessing = blessings[reward.id]
    return (blessing.stat === 'power' ? '永久威力 +' : '永久倍率百分点 +') + (blessing.value * reward.amount)
  }
  if (reward.kind === 'resonance') return '永久共鸣强化 +' + reward.amount
  return '获得 ' + reward.amount + ' 件'
}
export function takeOpportunity(player: Player, index: number) {
  const reward = player.pending?.choices[index]
  if (!reward) return false
  if (catalog[reward.id]) awardCard(player, reward.id, reward.quality)
  else if (reward.kind === 'resonance') player.resonanceLevels[reward.id] = (player.resonanceLevels[reward.id] ?? 0) + reward.amount
  else if (reward.kind === 'blessing') {
    const blessing = blessings[reward.id]
    const key = blessing.stat as 'power' | 'mult'
    player[key] = String(BigInt(player[key]) + BigInt(blessing.value * reward.amount))
  } else player.items[reward.id] = (player.items[reward.id] ?? 0) + reward.amount
  player.pending = null
  return true
}
export function levelThreshold(level: number) {
  return progression.levelXp + Math.floor(level / 8) * 4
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
  return true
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
  return true
}
export function breakRealm(player: Player) {
  if (!canConfigure(player) || player.pending || player.breakthrough === null || player.items.core < progression.breakthroughCore) return false
  player.items.core -= progression.breakthroughCore
  player.realm = player.breakthrough
  player.breakthrough = null
  return true
}
export function trainingRemaining(player: Player, stage: number) {
  return stage >= 0 && stage < player.frontier ? Math.max(0, progression.trainingPerStage - (player.training[stage] ?? 0)) : 0
}
function victory(player: Player, run: Run, enemy: Encounter) {
  const battle = player.battle!
  if (battle.mode === 'training') {
    if (!trainingRemaining(player, run.stage)) return
    player.training[run.stage] = (player.training[run.stage] ?? 0) + 1
    player.items.dust += progression.trainingDust
  } else {
    player.frontier++
    player.history.push({ stage: run.stage, template: enemy.template, damage: run.damage, boss: enemy.boss })
    player.pending = { stage: run.stage, choices: opportunities(player, enemy) }
    if (enemy.boss) {
      player.breakthrough = chapterFor(player.frontier)
      player.items.core += progression.bossCore
    }
  }
  const xp = battle.mode === 'training' ? progression.trainingXp : enemy.boss ? progression.bossXp : progression.normalXp
  for (const uid of new Set([...player.gear, ...battle.participants])) {
    const card = cardByUid(player, uid)
    if (card) gainXp(card, xp)
  }
}
export function strikePlayer(player: Player, trace = true) {
  const battle = player.battle
  if (!battle || battle.run.phase !== 'battle') return
  const { run } = battle
  battle.participants = [...new Set([...battle.participants, ...run.selected])]
  attack(run, trace)
  if (BigInt(run.peakDamage) > BigInt(player.peak)) player.peak = run.peakDamage
  if (run.phase === 'reward') victory(player, run, run.expedition!.enemy)
}
export function previewPlayer(player: Player) {
  return player.battle ? calculate(player.battle.run) : null
}
export function migratePlayer(value: unknown): Player | null {
  if (value && typeof value === 'object' && 'version' in value) {
    if (value.version !== 3) throw new Error('不支持此角色存档版本')
    return value as Player
  }
  const old = migrateRun(value)
  if (!old) return null
  const player = createPlayer(old.seed)
  player.collection = []
  player.discoveries = []
  player.gear = []
  player.deck = []
  const gear = new Map([...new Set([...old.owned, ...old.gear])].map(id => [id, awardCard(player, id, 0, old.gearLevels[id] ?? 0).uid]))
  player.gear = old.gear.map(id => gear.get(id)!)
  player.deck = old.deck.map(copy => awardCard(player, copy.id, 0, copy.level).uid)
  player.frontier = old.stage + Number(old.phase === 'won' || old.phase === 'reward')
  player.realm = chapterFor(player.frontier)
  player.power = old.permanentP
  player.resonanceLevels = { ...old.resonanceLevels }
  player.legacyCultivation = [...old.cultivation]
  player.peak = old.peakDamage
  if (old.phase === 'reward' && !old.claimed && old.rewards.length) {
    player.pending = { stage: old.stage, choices: old.rewards.map(reward => {
      if (reward.kind === 'gear' || reward.kind === 'add') return { kind: reward.kind === 'gear' ? 'gear' : 'aux', id: reward.id!, quality: 0, amount: 1 }
      if (reward.kind === 'resUpgrade') return { kind: 'resonance', id: reward.id!, quality: 0, amount: 1 }
      if (reward.kind === 'copy' && old.deck.length) return { kind: 'aux', id: old.deck[0].id, quality: 0, amount: 1 }
      return { kind: 'material', id: 'dust', quality: 0, amount: reward.kind === 'upgrade' || reward.kind === 'gearUpgrade' ? 3 : 2 }
    }) }
  }
  // Keep an active legacy encounter with its actual hand, RNG and cumulative damage.
  if (old.phase === 'battle') {
    const rekey = new Map(old.deck.map((copy, index) => [copy.uid, player.deck[index]]))
    for (const pile of ['draw', 'discard', 'hand', 'selected'] as const) old[pile] = old[pile].map(uid => rekey.get(uid)!)
    old.deck = old.deck.map(copy => ({ ...copy, uid: rekey.get(copy.uid)! }))
    const generated = encounterFor(player.seed, old.stage)
    const legacy = enemies[old.stage]
    const enemy: Encounter = legacy ? {
      ...generated, template: legacy.id, type: legacy.type, art: legacy.art, name: legacy.name,
      title: legacy.title, ward: legacy.ward, affixes: [],
      target: String(old.legacyStageTarget ?? legacy.target)
    } : generated
    old.expedition = { enemy, handSize: 5, redraws: 2, attacks: 4, bonusM: '0' }
    player.battle = { mode: 'frontier', run: old, participants: [...old.selected] }
  }
  return player
}
