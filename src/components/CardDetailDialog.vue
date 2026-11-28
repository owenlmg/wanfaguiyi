<script setup lang="ts">
import { computed } from 'vue'
import { branchChoices, cardFace, catalog, describe, describeEffects, manualById, resonances, treasureById } from '../engine'
import type { CardBattleStatus } from '../engine'
import { corruptionById, describeCorruptionStatus } from '../corruptions'
import type { OwnedCard } from '../campaign'
import type { ElementMatchup, FiveElement } from '../world'
import { elementMatchup } from '../world'
import { formatCardText } from '../combat-ui'
import { qualityLabel, qualityTier } from '../card-visuals'
import GameCard from '../GameCard.vue'
import ElementTotem from './ElementTotem.vue'

const props = defineProps<{
  cardId: string
  combatLevel: number
  owned?: OwnedCard
  temporary?: boolean
  curseStacks?: number
  corruption?: CardBattleStatus
  campaignGrowth?: boolean
  enemyElement?: FiveElement
  activeEffects?: number[]
  activeResonanceIds?: string[]
}>()

const corruptionDef = computed(() => props.corruption ? corruptionById[props.corruption.id] : undefined)

const roleLabels: Record<string, string> = {
  play: '出招',
  backlash: '反噬',
  inHand: '滞手',
  banish: '放逐'
}

const definition = computed(() => catalog[props.cardId])
const manualCfg = computed(() => manualById[props.cardId])
const treasureCfg = computed(() => treasureById[props.cardId])
const quality = computed(() => props.owned?.quality ?? definition.value.quality ?? 0)
const face = computed(() => cardFace(definition.value, props.combatLevel, props.campaignGrowth, props.corruption))
const matchup = computed<ElementMatchup | undefined>(() =>
  props.enemyElement ? elementMatchup(definition.value.element, props.enemyElement) : undefined
)
const matchupDesc: Record<ElementMatchup, string> = {
  counter: '五行相克（伤害 +18%，道韵 +10）',
  assist: '五行相生助克（配合克制牌伤害 +30%，道韵 +15）',
  resisted: '被敌方五行反克（纯受克 -12%）',
  thunder: '异灵根·天雷破障（无视反克，自带破障 +8%）',
  wind: '异灵根·乘风助势（配克制牌 +30%，否则额外 +8 道韵）',
  xuan: '异灵根·太虚归元（免受反克，配克制牌 +30%，否则增伤 +10%）'
}

const relatedResonances = computed(() => {
  const card = definition.value
  return resonances.filter(res =>
    res.cards?.includes(card.id) ||
    res.elements?.includes(card.element) ||
    res.tags?.some(tag => card.tags.includes(tag)) ||
    (res.weapon && res.weapon === card.weapon)
  )
})

const learnedBranches = computed(() => {
  const map = props.owned?.branches
  if (!map) return []
  return Object.entries(map)
    .map(([level, id]) => {
      const choice = branchChoices.find(item => item.id === id)
      return choice ? { level: Number(level), name: choice.name, text: describeEffects(choice.effects) } : null
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .sort((a, b) => a.level - b.level)
})
</script>

<template>
  <GameCard :card="definition" size="large" class="detail-portrait" :interactive="false"
    :level="temporary ? undefined : owned?.level" :stars="temporary ? undefined : owned?.stars" :quality="quality"
    :combat-level="combatLevel" :campaign-growth="campaignGrowth"
    :curse-stacks="curseStacks" :temporary="temporary" :corruption="corruption"
    :active-effects="activeEffects" />
  <div v-if="corruption && corruptionDef" class="cultivation-section" style="border-color: rgba(239, 68, 68, 0.55);">
    <h3>临时侵蚀状态 · {{ corruptionDef.name }}（{{ corruptionDef.category === 'doubleEdged' ? '双刃侵蚀' : '负面侵蚀' }}）</h3>
    <p class="detail-full-desc">{{ describeCorruptionStatus(corruption) }}</p>
    <p class="detail-tags">仅影响本场战斗此卡牌实例，原卡牌等级、品质与插画不变；主动弃牌可放逐此受侵蚀实例，战后自动清除。</p>
  </div>
  <div class="detail-meta-row">
    <ElementTotem :element="definition.element" />
    <span class="reward-quality-label" :data-quality="quality" :data-quality-tier="qualityTier(quality)">
      {{ qualityLabel(quality) }}
    </span>
    <span>{{ definition.curse ? '劫煞辅助' : definition.slot }}</span>
    <span v-if="temporary" class="detail-temp-tag">本场临时生成（战后清除 · 不可培养）</span>
    <span v-else-if="owned">Lv.{{ owned.level + 1 }}<template v-if="owned.stars"> ★{{ owned.stars }}</template></span>
    <span v-if="curseStacks && curseStacks > 0" class="detail-stack-tag">当前滞留 {{ curseStacks }} 层</span>
    <span v-if="definition.tags.length" class="detail-tags">{{ definition.tags.join(' / ') }}</span>
  </div>

  <div class="cultivation-section">
    <h3>{{ definition.curse ? '劫煞机制（出招 / 反噬 / 滞手 / 放逐）' : '技能与触发条件' }}</h3>
    <p v-if="manualCfg" class="detail-full-desc"><strong>{{ manualCfg.school }}</strong> · {{ manualCfg.summary }}</p>
    <p v-else-if="treasureCfg" class="detail-full-desc">{{ treasureCfg.summary }}</p>
    <p class="detail-full-desc">{{ formatCardText(describe(definition, combatLevel, campaignGrowth)) }}</p>
    <ul v-if="face.special.length" class="detail-condition-list">
      <li v-for="eff in face.special" :key="eff.index"
        :class="activeEffects?.includes(eff.index) ? 'is-lit' : 'is-dim'">
        <span class="detail-cond-dot">{{ eff.role ? roleLabels[eff.role] : (activeEffects?.includes(eff.index) ? '✦ 已满足' : '○ 条件') }}</span>
        <span :data-stat="eff.negative ? 'ward' : eff.op" :class="eff.role ? 'card-effect-role--' + eff.role : undefined">{{ formatCardText(eff.description) }}</span>
      </li>
    </ul>
  </div>

  <div v-if="matchup" class="cultivation-section">
    <h3>五行克制关系</h3>
    <p class="detail-matchup-line">
      <span class="matchup-inline" :class="'matchup-badge--' + matchup">{{ matchupDesc[matchup] }}</span>
    </p>
  </div>

  <div v-if="relatedResonances.length" class="cultivation-section">
    <h3>关联共鸣</h3>
    <ul class="branch-active-list">
      <li v-for="res in relatedResonances" :key="res.id" :class="{ 'is-lit': activeResonanceIds?.includes(res.id) }">
        <strong>{{ res.name }}</strong>
        <span v-if="activeResonanceIds?.includes(res.id)" class="detail-res-on">（已激活）</span>
        · {{ res.scope === 'gear' ? '装备' : '辅助' }} · 基础 ×{{ (res.factor / 100).toFixed(2) }}
      </li>
    </ul>
  </div>

  <div v-if="learnedBranches.length" class="cultivation-section">
    <h3>已激活培养分支</h3>
    <ul class="branch-active-list">
      <li v-for="branch in learnedBranches" :key="branch.level">
        <strong>Lv.{{ branch.level }} {{ branch.name }}</strong> · {{ formatCardText(branch.text) }}
      </li>
    </ul>
  </div>
</template>
