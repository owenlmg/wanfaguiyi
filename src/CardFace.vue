<script setup lang="ts">
import { computed } from 'vue'
import { cardFace } from './engine'
import type { Card } from './engine'
import EffectBadges from './EffectBadges.vue'

const props = defineProps<{ card: Card; level: number; campaignGrowth?: boolean; selected: boolean; activeEffects?: number[] }>()
const face = computed(() => cardFace(props.card, props.level, props.campaignGrowth))
</script>

<template>
  <span class="card-meta">
    <span class="element"><i></i>{{ card.element }}<span class="element-suffix">系</span></span>
    <EffectBadges :badges="face.badges" />
  </span>
  <span class="card-art" aria-hidden="true"><span>{{ card.icon }}</span></span>
  <span v-if="selected" class="picked" aria-hidden="true">✓</span>
  <strong>{{ card.name }}<sup v-if="level">+{{ level }}</sup></strong>
  <small v-for="(effect, index) in face.special" :key="index" class="special-effect" :class="{ triggered: activeEffects?.includes(effect.index) }" :data-effect="effect.op">{{ effect.description }}</small>
</template>
