<script setup lang="ts">
import type { cardFace } from './engine'
import { formatCardText, formatEffectBadge } from './combat-ui'

defineProps<{ badges: ReturnType<typeof cardFace>['badges'] }>()
</script>

<template>
  <span v-if="badges.length" class="effect-badges">
    <span v-for="(badge, index) in badges" :key="index" class="effect-badge" :data-effect="badge.op" :data-negative="badge.negative ? 'true' : undefined" :title="formatCardText(badge.description)">
      <span class="sr-only">{{ formatCardText(badge.description) }}</span><span aria-hidden="true">{{ formatEffectBadge(badge.op, badge.text) }}</span>
    </span>
  </span>
</template>
