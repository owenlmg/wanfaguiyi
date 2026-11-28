import { catalog } from './engine'
import { qualityFor, rewardText, rewardTitle } from './campaign'
import type { Opportunity } from './campaign'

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

export function opportunityFace(reward: Opportunity) {
  const card = catalog[reward.id]
  return {
    card,
    name: rewardTitle(reward),
    quality: reward.quality,
    label: card
      ? undefined
      : reward.kind === 'purge'
        ? '精简'
        : reward.kind === 'resonance'
          ? '共鸣'
          : reward.kind === 'blessing'
            ? '增益'
            : '道具',
    icon: reward.kind === 'purge' ? '✂' : reward.kind === 'resonance' ? '✧' : '◈',
    level: card ? 0 : undefined,
    stars: card ? 0 : undefined,
    combatLevel: card ? qualityFor(reward.quality).power : undefined,
    campaignGrowth: true,
    text: card ? undefined : rewardText(reward)
  }
}
