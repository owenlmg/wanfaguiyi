<script setup lang="ts">
import { computed } from 'vue'
import type { SettlementState } from '../composables/useBattleController'
import { shortNumber } from '../composables/useBattleController'
import { formatMultiplier } from '../combat-ui'

const props = defineProps<{
  state: SettlementState
}>()

const emit = defineEmits<{
  skip: []
  close: []
}>()

const isHolding = computed(() => props.state.phase === 'holding')
const currentEntry = computed(() =>
  props.state.activeIndex >= 0 ? props.state.entries[props.state.activeIndex] : null
)
const hasPreviousPeak = computed(() => BigInt(props.state.previousPeak || '0') > 0n)
</script>

<template>
  <div class="live-settlement-layer" role="status" aria-live="polite" aria-label="实时伤害结算">
    <section class="live-settlement-card" :class="{
      'is-holding': isHolding,
      'is-overwhelming': isHolding && state.hitIntensity === 'overwhelming',
      'is-new-record': isHolding && state.isNewRecord,
      'is-resonance': !isHolding && currentEntry?.cue === 'resonance',
      'is-curse': !isHolding && currentEntry?.cue === 'ward'
    }">
      <!-- Compact top controls -->
      <header class="live-card__head">
        <span class="live-card__badge">
          {{ isHolding ? (state.killed ? '一击斩杀' : '结算完成') : '万法演算' }}
        </span>
        <div class="live-hud__actions">
          <button v-if="!isHolding" type="button" class="live-hud-btn" @click="emit('skip')">跳过</button>
          <button type="button" class="live-hud-btn live-hud-close" aria-label="立即结束结算" @click="emit('close')">×</button>
        </div>
      </header>

      <!-- P × M × R live formula row -->
      <div class="live-card__formula">
        <div class="live-hud__cell" data-stat="p">
          <small>威力 P</small>
          <strong :key="isHolding ? 'p-h' : 'p-' + state.p" :class="{ 'live-pop': !isHolding }">{{ shortNumber(state.p) }}</strong>
        </div>
        <span class="live-hud__op">×</span>
        <div class="live-hud__cell" data-stat="m">
          <small>倍率 M</small>
          <strong :key="isHolding ? 'm-h' : 'm-' + state.m" :class="{ 'live-pop': !isHolding }">{{ formatMultiplier(state.m) }}</strong>
        </div>
        <span class="live-hud__op">×</span>
        <div class="live-hud__cell" data-stat="r">
          <small>共鸣 R</small>
          <strong :key="isHolding ? 'r-h' : 'r-' + state.r" :class="{ 'live-pop': !isHolding }">{{ formatMultiplier(state.r) }}</strong>
        </div>
      </div>

      <!-- Center hero damage readout with shockwave & New Record celebratory animation -->
      <div class="live-card__center" data-stat="damage" :class="{ 'is-final': isHolding, 'is-record': isHolding && state.isNewRecord }">
        <div v-if="isHolding" class="live-center-ring" aria-hidden="true"></div>
        <div v-if="isHolding && state.isNewRecord" class="record-sparks" aria-hidden="true">
          <i v-for="n in 10" :key="n" :style="{ '--ray': n * 36 + 'deg' }"></i>
        </div>

        <div v-if="isHolding && state.isNewRecord" class="new-record-banner" role="status">
          <span class="new-record-banner__tag">✦ 打破纪录 · 最新纪录 ✦</span>
          <small v-if="hasPreviousPeak" class="new-record-banner__diff">
            原纪录 {{ shortNumber(state.previousPeak) }} → <b>{{ shortNumber(state.finalDamage) }}</b>
          </small>
        </div>

        <small class="live-center__caption">
          {{ isHolding ? (state.killed ? '最终伤害 · 斩杀' : '最终伤害') : '实时伤害' }}
        </small>
        <strong class="live-center__number"
          :key="isHolding ? 'dmg-final' : 'dmg-' + state.displayDamage"
          :class="isHolding ? 'live-final-burst' : 'live-soar-pop'">
          {{ shortNumber(state.displayDamage) }}
        </strong>
      </div>

      <!-- Bottom live step ticker -->
      <div class="live-hud__ticker">
        <div class="live-hud__step">
          <template v-if="isHolding">
            <span class="live-step-cat live-step-cat--done">结算完成</span>
            <strong class="live-step-label">共触发 {{ state.entries.length }} 项效果</strong>
            <span v-if="state.cut > 0" class="live-step-ward">敌方减伤 -{{ state.cut }}%</span>
          </template>
          <template v-else-if="currentEntry">
            <span class="live-step-cat" :class="'live-step-cat--' + currentEntry.category">{{ currentEntry.categoryLabel }}</span>
            <strong class="live-step-label">{{ currentEntry.label }}</strong>
            <span class="live-step-delta" :data-stat="currentEntry.stat">{{ currentEntry.detail }}</span>
          </template>
          <template v-else>
            <span class="live-step-label">万法汇聚中…</span>
          </template>
        </div>
      </div>
    </section>
  </div>
</template>
