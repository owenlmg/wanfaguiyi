import manifestRaw from './effect-manifest.json'
import type { EffectManifestEntry, EvolutionOption, EvolutionTier, EvolutionTierKey } from '../engine/types'
import { EVOLUTION_TIER_KEYS } from '../engine/types'

export const EFFECT_MANIFEST = manifestRaw as unknown as {
  version: string
  generatedAt: string
  counts: { baseCards: number; evolutions: number; total: number }
  baseCards: EffectManifestEntry[]
  evolutions: EffectManifestEntry[]
}

export const EVOLUTIONS_720: readonly EffectManifestEntry[] = EFFECT_MANIFEST.evolutions
export const BASE_EFFECTS_48: readonly EffectManifestEntry[] = EFFECT_MANIFEST.baseCards

export const EVOLUTION_BY_ID: Record<string, EffectManifestEntry> = Object.fromEntries(
  EVOLUTIONS_720.map(e => [e.id, e]),
)

export const EVOLUTIONS_BY_CARD: Record<string, EffectManifestEntry[]> = {}
for (const e of EVOLUTIONS_720) {
  if (!EVOLUTIONS_BY_CARD[e.card_id]) EVOLUTIONS_BY_CARD[e.card_id] = []
  EVOLUTIONS_BY_CARD[e.card_id].push(e)
}

export const NUMERIC_BOOSTABLE_EVO_IDS: ReadonlySet<string> = new Set(
  EVOLUTIONS_720.filter(e => e.isNumericBoostable).map(e => e.id),
)

export function evoId(cardId: string, tier: EvolutionTier, opt: EvolutionOption): string {
  return `${cardId}_${tier}${opt}`
}

export function tierIndexToKey(tier: EvolutionTier): EvolutionTierKey {
  return EVOLUTION_TIER_KEYS[tier - 1]
}

export function tierKeyToIndex(key: EvolutionTierKey): EvolutionTier {
  return (EVOLUTION_TIER_KEYS.indexOf(key) + 1) as EvolutionTier
}
