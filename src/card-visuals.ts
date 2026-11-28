import { catalog } from './engine'
import { opportunityBadge, qualityFor, rewardText, rewardTitle } from './campaign'
import type { Opportunity, Player } from './campaign'
import { riskBoonById, tempBoonById } from './corruptions'

export type QualityTier = 'common' | 'fine' | 'rare' | 'earth' | 'heaven' | 'immortal' | 'dao'

export const QUALITY_TIER_INFO: Record<QualityTier, { name: string; rank: number }> = {
  common: { name: '凡品', rank: 0 },
  fine: { name: '灵品', rank: 1 },
  rare: { name: '玄品', rank: 2 },
  earth: { name: '地品', rank: 3 },
  heaven: { name: '天品', rank: 4 },
  immortal: { name: '仙品', rank: 5 },
  dao: { name: '道品', rank: 6 }
}

// Preserves existing 0..3 numeric progression mapping (0=凡品, 1=灵品, 2=玄品, 3=仙品)
// while supporting all 7 semantic tiers (凡/灵/玄/地/天/仙/道).
const NUMERIC_TO_TIER: QualityTier[] = ['common', 'fine', 'rare', 'immortal', 'dao']

export function qualityTier(quality: number | QualityTier | undefined): QualityTier {
  if (typeof quality === 'string' && quality in QUALITY_TIER_INFO) return quality
  if (typeof quality === 'number') return NUMERIC_TO_TIER[quality] ?? 'common'
  return 'common'
}

export function qualityLabel(quality: number | QualityTier | undefined): string {
  return QUALITY_TIER_INFO[qualityTier(quality)].name
}

export function isOrnateQuality(tier: QualityTier): boolean {
  return QUALITY_TIER_INFO[tier].rank >= 2
}

export function hasQualitySheen(tier: QualityTier): boolean {
  return QUALITY_TIER_INFO[tier].rank >= 2
}

export function hasQualityParticles(tier: QualityTier): boolean {
  return QUALITY_TIER_INFO[tier].rank >= 4
}

export function opportunityFace(reward: Opportunity, player?: Player) {
  const card = catalog[reward.id]
  const badge = opportunityBadge(reward)
  const owned = player && reward.targetUid !== undefined
    ? player.collection.find(c => c.uid === reward.targetUid)
    : player && card
      ? player.collection.find(c => c.id === card.id)
      : undefined
  const isCardUnlock = reward.kind === 'unlock-card' || reward.kind === 'unlock-manual' || reward.kind === 'unlock-treasure' || reward.kind === 'aux' || reward.kind === 'gear' || reward.kind === 'relic'
  const icon =
    reward.kind === 'forget' || reward.kind === 'purge' ? '忘' :
    reward.kind === 'level-pick' ? '悟' :
    reward.kind === 'xp-transfer' ? '传' :
    reward.kind === 'cultivation-pill' ? '丹' :
    reward.kind === 'temp-boon' ? (tempBoonById[reward.id]?.icon ?? '符') :
    reward.kind === 'risk-boon' ? (riskBoonById[reward.id]?.icon ?? '劫') :
    reward.kind === 'resonance' ? '✧' : '◈'
  return {
    card,
    name: rewardTitle(reward, player),
    quality: reward.quality,
    label: badge,
    badgeText: badge,
    icon,
    level: card ? (owned ? owned.level : 0) : undefined,
    stars: card ? (owned ? owned.stars : 0) : undefined,
    combatLevel: card ? (owned ? owned.level + owned.stars * 2 + qualityFor(owned.quality).power : qualityFor(reward.quality).power) : undefined,
    campaignGrowth: true,
    text: isCardUnlock && card ? undefined : rewardText(reward, player)
  }
}
