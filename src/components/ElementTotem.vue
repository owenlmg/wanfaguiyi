<script setup lang="ts">
import type { ElementType } from '../types'

defineProps<{
  element: ElementType | string
  compact?: boolean
  pulsing?: boolean
}>()
</script>

<template>
  <span class="el-badge" :class="{ 'el-badge--compact': compact, 'el-badge--pulse': pulsing }" :data-element="element">
    <svg class="el-badge__totem" viewBox="0 0 16 16" aria-hidden="true">
      <!-- 金：剑菱锐芒 -->
      <path v-if="element === '金'" d="M8 1.4 10.6 6.2 14.4 8 10.6 9.8 8 14.6 5.4 9.8 1.6 8 5.4 6.2Z" fill="currentColor" />
      <!-- 木：灵叶双脉 -->
      <path v-else-if="element === '木'" d="M13.2 2.6C8.1 2.5 4.2 5.4 3.4 10.6c-.1.7.4 1.3 1.1 1.2 5.1-.8 8.3-4.3 8.7-9.2ZM4 12.6l5.6-5.4" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
      <!-- 水：沧溟水滴 -->
      <path v-else-if="element === '水'" d="M8 1.7C6.1 4.6 3.5 7.4 3.5 10.1a4.5 4.5 0 0 0 9 0C12.5 7.4 9.9 4.6 8 1.7Zm-1.8 8.4a1.9 1.9 0 0 0 1.9 1.9" fill="currentColor" />
      <!-- 火：真火莲焰 -->
      <path v-else-if="element === '火'" d="M8.6 1.5c.6 2.3-1.1 3.7-1.1 5.3 0 .8.6 1.3 1.2 1.3 1 0 1.7-1.1 1.7-2.6 1.7 1.3 2.7 3.2 2.7 5.2a5.1 5.1 0 0 1-10.2 0c0-2.9 2.2-5.4 5.7-9.2Z" fill="currentColor" />
      <!-- 土：山岳重印 -->
      <path v-else-if="element === '土'" d="M1.8 12.8 6.4 4.2l2.5 4.3 1.6-2.4 3.7 6.7H1.8Z" fill="currentColor" />
      <!-- 雷：九霄电弧 -->
      <path v-else-if="element === '雷'" d="M9.7 1.4 3.4 8.7h4.1l-1.4 5.9 6.5-7.4H8.5l1.2-5.8Z" fill="currentColor" />
      <!-- 风：青冥旋风 -->
      <path v-else-if="element === '风'" d="M2.2 6h7.4a2.1 2.1 0 1 0-2-2.6M2.2 9.4h9.6a1.9 1.9 0 1 1-1.8 2.4M3.2 12.6h4.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
      <!-- 玄：太虚星轨 -->
      <g v-else>
        <circle cx="8" cy="8" r="5.3" fill="none" stroke="currentColor" stroke-width="1.3" />
        <path d="M8 2.8A2.6 2.6 0 0 1 8 8a2.6 2.6 0 0 0 0 5.2A5.2 5.2 0 0 0 8 2.8Z" fill="currentColor" />
        <circle cx="8" cy="5.4" r=".85" fill="#17111a" />
        <circle cx="8" cy="10.6" r=".85" fill="currentColor" />
      </g>
    </svg>
    <span class="el-badge__text">{{ element }}</span>
  </span>
</template>
