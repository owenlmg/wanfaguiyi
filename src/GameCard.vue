<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { cardFace, describe, isDoubleEdgedCard } from './engine'
import type { Card } from './engine'
import type { ElementMatchup } from './world'
import artwork from './card-art.json'
import EffectBadges from './EffectBadges.vue'
import ElementTotem from './components/ElementTotem.vue'
import { formatCardText } from './combat-ui'
import {
  hasQualityParticles, hasQualitySheen, isOrnateQuality,
  qualityLabel, qualityTier
} from './card-visuals'
import type { QualityTier } from './card-visuals'

const props = withDefaults(defineProps<{
  card?: Card
  name?: string
  icon?: string
  label?: string
  text?: string
  badgeText?: string
  matchup?: ElementMatchup
  quality?: number | QualityTier
  level?: number
  stars?: number
  combatLevel?: number
  campaignGrowth?: boolean
  size?: 'compact' | 'standard' | 'large'
  interactive?: boolean
  selected?: boolean
  selectOrder?: number
  focused?: boolean
  resonant?: boolean
  disabled?: boolean
  thumbnail?: boolean
  minimal?: boolean
  horizontal?: boolean
  status?: string
  scoreTick?: number
  holdDetails?: boolean
  activeEffects?: number[]
  score?: string
  scoreStat?: string
}>(), { size: 'standard', interactive: true })

const emit = defineEmits<{ select: [event: MouseEvent]; detail: [origin: HTMLElement] }>()
const rawQuality = computed(() => props.quality ?? props.card?.quality ?? 0)
const tier = computed(() => qualityTier(rawQuality.value))
const grade = computed(() => qualityLabel(rawQuality.value))
const ornate = computed(() => isOrnateQuality(tier.value))
const sheen = computed(() => hasQualitySheen(tier.value))
const particles = computed(() => hasQualityParticles(tier.value))
const face = computed(() => props.card ? cardFace(props.card, props.combatLevel ?? props.level ?? 0, props.campaignGrowth) : null)

const orderedSpecial = computed(() => {
  if (!face.value) return []
  const special = face.value.special
  const active = new Set(props.activeEffects ?? [])
  return [
    ...special.filter(effect => active.has(effect.index)),
    ...special.filter(effect => !active.has(effect.index))
  ]
})

const hasLitSpecial = computed(() =>
  orderedSpecial.value.some(effect => props.activeEffects?.includes(effect.index))
)

const doubleEdged = computed(() => isDoubleEdgedCard(props.card))
const miniStats = computed(() => {
  if ((!props.thumbnail && !props.horizontal && !props.minimal) || !face.value) return []
  if (props.card?.curse) {
    const negs = face.value.badges.filter(b => b.negative)
    const pos = face.value.badges.filter(b => !b.negative)
    const specialPos = orderedSpecial.value
      .filter(effect => !effect.negative)
      .flatMap(effect => {
        const value = effect.description.split('：').at(-1)?.split('时，').at(-1) ?? ''
        const amount = value.match(/\d+/)?.[0]
        const label = value.match(/[+×]\d+(?:\.\d+)?/)?.[0] ?? (amount
          ? effect.op === 'pierce' ? '破' + amount : effect.op === 'echo' ? '追' + amount + '%' :
            effect.op === 'draw' ? '抽+' + amount : undefined
          : undefined)
        return label ? [{ op: effect.op, text: label, description: effect.description }] : []
      })
    const combined = [...pos, ...specialPos, ...negs]
    return combined.slice(0, props.horizontal ? 3 : 2)
  }
  const summary = orderedSpecial.value.flatMap(effect => {
    const value = effect.description.split('时，').at(-1) ?? ''
    const amount = value.match(/\d+/)?.[0]
    const label = value.match(/[+\-×]\d+(?:\.\d+)?/)?.[0] ?? (amount
      ? effect.op === 'pierce' ? '破' + amount : effect.op === 'echo' ? '追' + amount + '%' :
        effect.op === 'repeat' ? '重' + amount : undefined
      : undefined)
    return label ? [{ op: effect.op, text: label, description: effect.description }] : []
  })
  if (props.horizontal) return [...face.value.badges, ...summary]
  const hasTriggered = hasLitSpecial.value
  const list = hasTriggered ? [...summary.slice(0, 1), ...face.value.badges] : [...face.value.badges, ...summary]
  return list.slice(0, props.minimal ? 1 : 2)
})

const matchupMeta: Record<ElementMatchup, { text: string; title: string }> = {
  counter: { text: '克', title: '五行克制敌人（伤害 +18%，道韵 +10）' },
  assist: { text: '生', title: '可与克制牌五行相生助克（伤害 +30%，道韵 +15）' },
  resisted: { text: '逆', title: '被敌人五行反克（纯受克 -12%）' },
  thunder: { text: '破', title: '异灵根·天雷破障：自带破障 +8%，不受五行反克' },
  wind: { text: '助', title: '异灵根·乘风助势：配克制牌触发助克 +30%，否则额外 +8 道韵' },
  xuan: { text: '归', title: '异灵根·太虚归元：免受五行反克，配克制牌 +30%，否则增伤 +10%' }
}

const failed = ref(false)
const pressing = ref(false)
const path = computed(() => props.card && artwork.includes(props.card.id) && !failed.value
  ? import.meta.env.BASE_URL + 'cards/' + props.card.id + '.webp' : undefined)
watch(() => props.card?.id, () => { failed.value = false })

let timer: ReturnType<typeof setTimeout> | undefined
let pressTimer: ReturnType<typeof setTimeout> | undefined
let start: { x: number; y: number; id: number } | undefined
let held = false
let dragged = false

function cancel() {
  clearTimeout(timer)
  clearTimeout(pressTimer)
  pressing.value = false
  start = undefined
}
function pointerDown(event: PointerEvent) {
  if (props.disabled || !event.isPrimary || event.button !== 0) return
  cancel()
  held = false
  dragged = false
  start = { x: event.clientX, y: event.clientY, id: event.pointerId }
  if (!props.holdDetails) return
  const origin = event.currentTarget as HTMLElement
  pressTimer = setTimeout(() => { pressing.value = true }, 110)
  timer = setTimeout(() => {
    held = true
    cancel()
    emit('detail', origin)
  }, 360)
}
function pointerMove(event: PointerEvent) {
  if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) {
    dragged = true
    cancel()
  }
}
function click(event: MouseEvent) {
  if (event.detail > 0 && (held || dragged)) {
    held = false
    dragged = false
    return
  }
  if (props.interactive && !props.disabled) emit('select', event)
}
function contextMenu(event: MouseEvent) {
  if (!props.holdDetails || props.disabled) return
  event.preventDefault()
  if (!held && !start) emit('detail', event.currentTarget as HTMLElement)
}
onBeforeUnmount(cancel)
</script>

<template>
  <component :is="interactive ? 'button' : 'article'" class="game-card"
    :class="[
      'game-card--' + size,
      'card-quality--' + tier,
      {
        'game-card--selected': selected,
        'state-selected': selected,
        'state-focused': focused,
        'state-resonant': resonant,
        'game-card--horizontal': horizontal,
        'game-card--thumb': thumbnail,
        'game-card--minimal': minimal,
        'game-card--curse': Boolean(card?.curse),
        'game-card--double-edged': doubleEdged,
        'is-pressing': pressing
      }
    ]"
    :data-quality="rawQuality"
    :data-quality-tier="tier"
    :type="interactive ? 'button' : undefined"
    :disabled="interactive && disabled ? true : undefined"
    :aria-pressed="interactive ? selected : undefined"
    @click="click" @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="cancel" @pointerleave="cancel"
    @pointercancel="cancel" @contextmenu="contextMenu">

    <!-- 3x2 / Side fixed equipment card: retains true artwork + quality border + clean non-overlapping overlay -->
    <span v-if="thumbnail" class="game-card__surface gear-surface">
      <span v-if="ornate" class="card-ornament" aria-hidden="true"></span>
      <span v-if="sheen" class="card-sheen" aria-hidden="true"></span>
      <span class="portrait-frame" aria-hidden="true">
        <img v-if="path" :src="path" alt="" draggable="false" loading="lazy" @error="failed = true">
        <span v-else class="portrait-placeholder">{{ icon ?? card?.icon ?? '◈' }}</span>
      </span>
      <span class="gear-body">
        <span class="gear-row-top">
          <ElementTotem v-if="card" :element="card.element" compact :pulsing="resonant" />
          <EffectBadges :badges="miniStats" />
        </span>
        <span class="gear-row-bot">
          <span class="gear-title-wrap">
            <strong>{{ name ?? card?.name }}</strong>
            <span v-if="hasLitSpecial" class="gear-lit-dot" title="特殊条件已触发" aria-hidden="true">✦</span>
          </span>
          <span v-if="level !== undefined" class="gear-lv">Lv.{{ level + 1 }}<template v-if="stars">★{{ stars }}</template></span>
        </span>
      </span>
      <span v-if="score" :key="scoreTick ?? score" class="game-card__score" :data-stat="scoreStat" aria-hidden="true">{{ score }}</span>
    </span>

    <!-- Standard / Large / Horizontal / Minimal-Battle unified card layout -->
    <span v-else class="game-card__surface">
      <span v-if="ornate" class="card-ornament" aria-hidden="true"></span>
      <span v-if="sheen" class="card-sheen" aria-hidden="true"></span>
      <span v-if="particles" class="card-particles" aria-hidden="true">
        <i></i><i></i><i></i><i></i><i></i>
      </span>
      <span class="portrait-frame" aria-hidden="true">
        <img v-if="path" :src="path" alt="" draggable="false" :loading="size === 'compact' ? 'lazy' : undefined" @error="failed = true">
        <span v-else class="portrait-placeholder">{{ icon ?? card?.icon ?? '◈' }}</span>
      </span>
      <span class="game-card__ribbon">
        <ElementTotem v-if="card" :element="card.element" :compact="minimal" :pulsing="resonant" />
        <span v-else class="ribbon-neutral">
          <i v-if="icon" aria-hidden="true">{{ icon }}</i>{{ label ?? grade }}
        </span>
        <EffectBadges v-if="face && !horizontal" :badges="minimal ? miniStats : face.badges" />
      </span>
      <span v-if="card?.curse && !horizontal" class="card-curse-pill" :class="{ 'is-double-edged': doubleEdged }"
        :title="doubleEdged ? '双刃禁术：出招享强力正面效果，滞手触发负效，弃牌本场不再出现' : '滞手负效：留在手中即削弱本招，勾选弃牌本场不再出现'">
        {{ doubleEdged ? '双刃' : '劫煞' }}
      </span>
      <span v-else-if="matchup && !horizontal" class="matchup-badge" :class="'matchup-badge--' + matchup"
        :title="matchupMeta[matchup].title">
        {{ matchupMeta[matchup].text }}
      </span>
      <span v-if="badgeText" class="card-alert-badge">{{ badgeText }}</span>
      <span v-if="status && !horizontal" class="card-status-pill">{{ status }}</span>
      <span v-if="resonant && !horizontal" class="card-res-beacon" :class="{ 'has-left-matchup': Boolean(matchup) }" title="共鸣已激活" aria-hidden="true">鸣</span>
      <span v-if="selected && !horizontal" class="card-select-pill" aria-hidden="true">✓<template v-if="selectOrder"> {{ selectOrder }}</template></span>
      <span class="game-card__copy">
        <span class="game-card__heading">
          <span class="game-card__title-row">
            <strong>{{ name ?? card?.name }}</strong>
            <span v-if="level !== undefined && !horizontal && (!card?.curse || doubleEdged)" class="card-level-pill">
              Lv.{{ level + 1 }}<template v-if="stars">★{{ stars }}</template>
            </span>
          </span>
          <span v-if="!minimal" class="game-card__quality">{{ grade }}<template v-if="card && label && label !== card.element"> · {{ label }}</template><template v-if="level !== undefined"> · Lv.{{ level + 1 }} · ★{{ stars ?? 0 }}</template></span>
        </span>
        <span v-if="horizontal && (status || selected)" class="horizontal-card-status">{{ status || '已选' }}</span>
        <EffectBadges v-if="horizontal" :badges="miniStats" />
        <span v-if="horizontal && card" class="game-card__effect">{{ formatCardText(describe(card, combatLevel ?? level ?? 0, campaignGrowth)) }}</span>
        <span v-else-if="text" class="game-card__effect">{{ formatCardText(text) }}</span>
        <span v-else-if="orderedSpecial.length" class="game-card__effect">
          <template v-for="(effect, idx) in orderedSpecial" :key="effect.index">
            <template v-if="idx > 0">；</template>
            <span :data-stat="effect.negative ? 'ward' : effect.op" :class="{ 'card-effect-on': activeEffects?.includes(effect.index), 'card-effect-neg': effect.negative }">{{ formatCardText(effect.description) }}</span>
          </template>
        </span>
        <span v-else-if="face?.badges.length" class="game-card__effect">{{ face.badges.map(badge => formatCardText(badge.description)).join(' · ') }}</span>
      </span>
      <span v-if="score" :key="scoreTick ?? score" class="game-card__score" :data-stat="scoreStat" aria-hidden="true">{{ score }}</span>
    </span>
  </component>
</template>
