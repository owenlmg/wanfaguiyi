import rules from './achievements.json'
import { cards, catalog } from './engine'
import { progression } from './world'
import type { Player } from './campaign'

export const historyKinds = [
  'start', 'clear', 'defeat', 'practice', 'trial', 'breakthrough',
  'loot', 'equip', 'cultivate', 'star', 'branch', 'salvage', 'achievement'
] as const

export type HistoryEntry = {
  kind: typeof historyKinds[number]
  stage: number
  title: string
  detail?: string
  damage?: string
  boss?: boolean
  template?: string
  rank?: 'rare' | 'elite' | 'special'
  recovery?: boolean
}

export type HitRecord = {
  damage: string
  stage: number
  enemy: string
  mode: 'frontier' | 'training' | 'trial'
  gear: { id: string; level: number; quality: number; stars: number }[]
  auxiliaries: string[]
}

export const achievementRules = rules

export function collectionStats(player: Player) {
  const seen = new Set(player.discoveries)
  const uniqueOwned = new Set(player.collection.map(card => card.id)).size
  const byQuality = progression.quality.map((quality, index) => ({
    name: quality.name,
    count: player.collection.filter(card => card.quality === index).length
  }))
  const bySlot = [...new Set(cards.map(card => card.slot))].map(slot => ({
    slot,
    total: cards.filter(card => card.slot === slot).length,
    seen: cards.filter(card => seen.has(card.id) && card.slot === slot).length
  }))
  return {
    discovered: seen.size,
    total: cards.length,
    owned: player.collection.length,
    duplicates: player.collection.length - uniqueOwned,
    byQuality,
    bySlot
  }
}

export function achievementProgress(player: Player) {
  const firstDefeat = player.history.findIndex(event => event.kind === 'defeat')
  const values: Record<string, bigint> = {
    clears: BigInt(player.frontier),
    realm: BigInt(player.realm),
    peak: BigInt(player.peak),
    discovery: BigInt(new Set(player.discoveries).size),
    rare: BigInt(player.collection.filter(card => card.quality >= 2).length),
    stars: BigInt(player.collection.reduce((best, card) => Math.max(best, card.stars), 0)),
    branches: BigInt(player.collection.reduce((count, card) => count + Object.keys(card.branches ?? {}).length, 0)),
    variant: BigInt(player.history.some(event => event.kind === 'clear' && event.rank)),
    comeback: BigInt(player.history.some((event, index) =>
      (firstDefeat >= 0 && index > firstDefeat && event.kind === 'clear') || (event.kind === 'practice' && event.recovery)))
  }
  return rules.map(rule => ({
    ...rule,
    value: String(values[rule.metric]),
    reached: values[rule.metric] >= BigInt(rule.target),
    unlocked: player.achievements.includes(rule.id)
  }))
}

export function updateAchievements(player: Player, log = true) {
  if (player.achievements.length === rules.length) return
  for (const item of achievementProgress(player)) {
    if (!item.reached || item.unlocked) continue
    player.achievements.push(item.id)
    if (log) player.history.push({ kind: 'achievement', stage: player.frontier, title: item.name, detail: item.text })
  }
}

export function recordEvent(player: Player, entry: HistoryEntry) {
  player.history.push(entry)
  updateAchievements(player)
}

export function hitGearNames(hit: HitRecord) {
  return hit.gear.map(card => catalog[card.id].name + ' Lv.' + (card.level + 1) + ' ★' + card.stars).join('、')
}
