<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatCompactNumber } from '../../engine/format'
import type { StrikeChoreoEvent } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

export type LiveSettlementPhase = 'calculating' | 'reveal' | 'impact' | 'post_impact'

export interface LiveSettlementViewState {
  phase: LiveSettlementPhase
  p: number
  m: number
  r: number
  fFactor: number
  redPct: number
  displayDamage: number
  finalDamage: number
  hpDamage: number
  overflowDamage: number
  enemyHpBefore: number
  enemyHpAfter: number
  currentEnemyHp: number
  cutPct: number
  activeEvent: StrikeChoreoEvent | null
  stepIndex: number
  totalSteps: number
  intensityTier: 1 | 2 | 3
  killed: boolean
  killBreakVisible: boolean
  isDefeat: boolean
  isReincarnationPending: boolean
  awaitingContinue: boolean
  continueReady: boolean
  isCrit: boolean
  isDaoArt: boolean
  isOneShotKill: boolean
  isNewRecord: boolean
  previousPeak: number
  litCol: 'none' | 'p' | 'mul' | 'r' | 'both' | 'res'
  popTick: number
}

const props = defineProps<{
  state: LiveSettlementViewState
  fxDisabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'skip'): void
  (e: 'continue'): void
  (e: 'close'): void
}>()

const pCellRef = ref<HTMLElement | null>(null)
const mCellRef = ref<HTMLElement | null>(null)
const rCellRef = ref<HTMLElement | null>(null)

defineExpose({ pCellRef, mCellRef, rCellRef })

const isCalculating = computed(() => props.state.phase === 'calculating')
const isRevealed = computed(() => props.state.phase !== 'calculating')
const isPostImpact = computed(() => props.state.phase === 'post_impact')

const isResonanceActive = computed(
  () => isCalculating.value && Boolean(props.state.activeEvent?.isResonance || props.state.activeEvent?.category === 'resonance'),
)
const isWardActive = computed(
  () => isCalculating.value && Boolean(props.state.activeEvent?.isNegative || props.state.activeEvent?.category === 'ward'),
)
const activeCategory = computed(() => props.state.activeEvent?.category ?? 'special')
const activeCategoryLabel = computed(() => props.state.activeEvent?.categoryLabel ?? '效果触发')
const activeDetailStat = computed(() => {
  const ev = props.state.activeEvent
  if (!ev) return 'p'
  if (ev.isNegative || ev.category === 'ward') return 'ward'
  if (ev.affected === 'r' || ev.isResonance) return 'r'
  if (ev.affected === 'mul') return 'm'
  return 'p'
})

const showFormulaModStrip = computed(
  () => Math.abs(props.state.fFactor - 1) >= 0.005 || props.state.redPct > 0,
)

const showSubtotalTransition = computed(() => {
  const ev = props.state.activeEvent
  if (!ev || ev.totalBefore === undefined || ev.totalAfter === undefined) return false
  return Boolean(ev.isMajor || ev.isNegative) && ev.totalBefore !== ev.totalAfter
})

const headBadgeText = computed(() => {
  if (isCalculating.value) return '万法演算'
  if (props.state.phase === 'reveal') return '总分揭晓'
  if (props.state.phase === 'impact') return '剑光命中'
  if (props.state.killBreakVisible) return '一击击破'
  if (props.state.isReincarnationPending) return '此战落败'
  if (props.state.isDefeat) return '出招耗尽'
  return '演算完成'
})

const centerCaption = computed(() => {
  if (isCalculating.value) return '当前小计'
  return '本招总分'
})

const continueLabel = computed(() => {
  if (props.state.killed) return '继续 · 前往机缘'
  if (props.state.isReincarnationPending) return '继续 · 踏入轮回'
  if (props.state.isDefeat) return '继续 · 查看战果'
  return '继续'
})
</script>

<template>
  <section
    class="live-settlement-card v4-num"
    :class="[
      `tier-${state.intensityTier}`,
      `phase-${state.phase}`,
      {
        'is-holding': isPostImpact,
        'is-revealed': isRevealed,
        'is-overwhelming': isPostImpact && (state.intensityTier >= 3 || state.killBreakVisible),
        'is-new-record': isPostImpact && state.isNewRecord,
        'is-resonance': isResonanceActive,
        'is-curse': isWardActive,
      },
    ]"
    role="status"
    aria-live="polite"
    aria-label="万法演算实时计分"
    data-testid="strike-scoreboard"
    :data-phase="state.phase"
  >
    <!-- High-burst orbiting sword-qi streaks strictly outside the card border (never blocks digits!) -->
    <div v-if="state.intensityTier >= 3 && !fxDisabled" class="burst-orbit-ring" aria-hidden="true">
      <span class="orbit-streak s1" />
      <span class="orbit-streak s2" />
    </div>

    <!-- Compact Top Header: Badge + Progress + Skip (or Dismiss on non-terminal post-impact) -->
    <header class="live-card__head">
      <div class="live-head-left">
        <span class="live-card__badge" :class="{ 'is-kill': state.killBreakVisible }">
          {{ headBadgeText }}
        </span>
        <span v-if="isCalculating && state.totalSteps > 0" class="live-step-progress">
          {{ Math.min(state.stepIndex, state.totalSteps) }}/{{ state.totalSteps }}
        </span>
      </div>
      <div class="live-hud__actions">
        <button
          v-if="!isPostImpact"
          type="button"
          class="live-hud-btn"
          data-testid="settlement-skip-btn"
          @click.stop="emit('skip')"
        >
          跳过
        </button>
        <button
          v-else-if="!state.awaitingContinue"
          type="button"
          class="live-hud-btn live-hud-close"
          data-testid="settlement-close-btn"
          aria-label="立即收起演算"
          @click.stop="emit('close')"
        >
          ×
        </button>
      </div>
    </header>

    <!-- 3-Column Live Formula Row: 威力 P × 倍率 M × 共鸣 R (+ Active F / Reduction Modifier Chips!) -->
    <div class="live-card__formula">
      <div
        ref="pCellRef"
        class="live-hud__cell"
        data-stat="p"
        :class="{ 'is-lit': state.litCol === 'p' || state.litCol === 'both' }"
      >
        <small><SvgIcon name="power" :size="10" />威力 P</small>
        <strong :key="isPostImpact ? 'p-h' : `p-${Math.round(state.p)}`" :class="{ 'live-pop': isCalculating }">
          {{ formatCompactNumber(Math.round(state.p)) }}
        </strong>
      </div>
      <span class="live-hud__op">×</span>
      <div
        ref="mCellRef"
        class="live-hud__cell"
        data-stat="m"
        :class="{ 'is-lit': state.litCol === 'mul' || state.litCol === 'both' }"
      >
        <small><SvgIcon name="mul" :size="10" />倍率 M</small>
        <strong :key="isPostImpact ? 'm-h' : `m-${state.m.toFixed(2)}`" :class="{ 'live-pop': isCalculating }">
          {{ state.m.toFixed(2) }}
        </strong>
      </div>
      <span class="live-hud__op">×</span>
      <div
        ref="rCellRef"
        class="live-hud__cell"
        data-stat="r"
        :class="{ 'is-lit': state.litCol === 'r' || state.litCol === 'res' || state.litCol === 'both' }"
      >
        <small>共鸣 R</small>
        <strong :key="isPostImpact ? 'r-h' : `r-${state.r.toFixed(2)}`" :class="{ 'live-pop': isCalculating }">
          {{ state.r.toFixed(2) }}
        </strong>
      </div>
    </div>

    <!-- Visible Active Final Modifier Strip (so every ×0.84 / -20% factor is crystal clear!) -->
    <div v-if="showFormulaModStrip" class="live-mod-strip">
      <span
        v-if="Math.abs(state.fFactor - 1) >= 0.005"
        class="mod-chip"
        :class="state.fFactor < 1 ? 'mod-neg' : 'mod-pos'"
      >
        终伤修正 ×{{ state.fFactor.toFixed(2) }}
      </span>
      <span v-if="state.redPct > 0" class="mod-chip mod-neg">
        敌方减伤 -{{ state.redPct }}%
      </span>
    </div>

    <!-- Center Hero Readout: 当前小计 -> 本招总分 (remains visible throughout impact & post-impact!) -->
    <div
      class="live-card__center"
      :class="{
        'is-final': isRevealed,
        'is-record': isPostImpact && state.isNewRecord,
      }"
      :data-testid="state.phase === 'reveal' ? 'strike-total-reveal' : isPostImpact ? 'impact-callout' : undefined"
    >
      <div v-if="(state.phase === 'reveal' || isPostImpact) && !fxDisabled" class="live-center-ring" aria-hidden="true" />
      <div v-if="isPostImpact && state.isNewRecord && !fxDisabled" class="record-sparks" aria-hidden="true">
        <i v-for="n in 10" :key="n" :style="{ '--ray': `${n * 36}deg` }" />
      </div>

      <div v-if="isPostImpact && state.isNewRecord" class="new-record-banner" data-testid="new-record-banner">
        <span class="new-record-banner__tag">✦ 打破纪录 · 最新纪录 ✦</span>
        <small v-if="state.previousPeak > 0" class="new-record-banner__diff">
          原纪录 {{ formatCompactNumber(state.previousPeak) }} → <b>{{ formatCompactNumber(state.finalDamage) }}</b>
        </small>
      </div>

      <div class="live-center__caption-row">
        <small class="live-center__caption">{{ centerCaption }}</small>
        <span v-if="state.killBreakVisible" class="cap-tag cap-kill" data-testid="kill-break-tag">击破</span>
        <span v-if="state.killBreakVisible && state.isOneShotKill" class="cap-tag cap-gold">一招破敌</span>
        <span v-if="state.isCrit && (isRevealed || state.activeEvent?.kind === 'crit')" class="cap-tag cap-crit">暴击</span>
        <span v-if="state.isDaoArt && (isRevealed || state.activeEvent?.kind === 'dao_art')" class="cap-tag cap-gold">神通</span>
      </div>

      <div class="live-center__num-wrap" data-testid="strike-cumulative-total">
        <span v-if="state.intensityTier >= 3" class="live-center__echo" aria-hidden="true">
          {{ formatCompactNumber(Math.round(state.displayDamage)) }}
        </span>
        <strong
          :key="isRevealed ? `dmg-lock-${state.phase}` : `dmg-${state.popTick}`"
          class="live-center__number ss-total-main"
          :class="state.phase === 'reveal' ? 'live-final-burst' : isCalculating ? 'live-soar-pop' : ''"
        >
          {{ formatCompactNumber(Math.round(state.displayDamage)) }}
        </strong>
      </div>

      <!-- After impact starts: show live HP delta right under 本招总分 so score & HP loss read together! -->
      <div v-if="state.phase === 'impact' || isPostImpact" class="live-center__meta">
        <span>
          气血 {{ formatCompactNumber(state.enemyHpBefore) }} → {{ formatCompactNumber(Math.round(state.currentEnemyHp)) }}
        </span>
        <span v-if="isPostImpact && state.overflowDamage > 0" class="meta-overflow">
          实际扣血 {{ formatCompactNumber(state.hpDamage) }} · 溢出 {{ formatCompactNumber(state.overflowDamage) }}
        </span>
      </div>
    </div>

    <!-- Bottom Live Categorized Step Ticker / Explicit Continue CTA on Terminal Strike -->
    <div v-if="isPostImpact && state.awaitingContinue" class="live-continue-bar">
      <div class="lcb-summary">
        <span class="live-step-cat live-step-cat--done">结算完成</span>
        <span class="lcb-txt">共触发 {{ state.totalSteps }} 项效果</span>
        <span v-if="state.cutPct > 0" class="live-step-ward">敌方减伤 -{{ state.cutPct }}%</span>
      </div>
      <button
        type="button"
        class="v4-btn v4-btn-primary live-continue-btn"
        :disabled="!state.continueReady"
        data-testid="settlement-continue-btn"
        @click.stop="state.continueReady && emit('continue')"
      >
        {{ continueLabel }}
      </button>
    </div>

    <div v-else class="live-hud__ticker">
      <div class="live-hud__step">
        <template v-if="state.phase === 'reveal'">
          <span class="live-step-cat live-step-cat--done">总分锁定</span>
          <strong class="live-step-label">本招总分 {{ formatCompactNumber(state.finalDamage) }} · 剑势将发</strong>
        </template>
        <template v-else-if="state.phase === 'impact'">
          <span class="live-step-cat live-step-cat--dao">命中扣血</span>
          <strong class="live-step-label">命中造成 {{ formatCompactNumber(state.finalDamage) }} 点伤害</strong>
        </template>
        <template v-else-if="isPostImpact">
          <span class="live-step-cat live-step-cat--done">演算完成</span>
          <strong class="live-step-label">共触发 {{ state.totalSteps }} 项效果</strong>
          <span v-if="state.cutPct > 0" class="live-step-ward">敌方减伤 -{{ state.cutPct }}%</span>
        </template>
        <template v-else-if="state.activeEvent">
          <span class="live-step-cat" :class="`live-step-cat--${activeCategory}`">{{ activeCategoryLabel }}</span>
          <strong class="live-step-label">{{ state.activeEvent.sourceLabel }}</strong>
          <span class="live-step-delta" :data-stat="activeDetailStat">{{ state.activeEvent.deltaText }}</span>
          <span v-if="showSubtotalTransition" class="live-step-sub">
            ({{ formatCompactNumber(state.activeEvent.totalBefore!) }}→{{ formatCompactNumber(state.activeEvent.totalAfter!) }})
          </span>
        </template>
        <template v-else>
          <span class="live-step-cat live-step-cat--gear">起算基数</span>
          <strong class="live-step-label">境界基础威力 {{ formatCompactNumber(Math.round(state.p)) }}</strong>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.live-settlement-card {
  position: absolute;
  left: 50%;
  top: 204px;
  transform: translateX(-50%);
  z-index: 28;
  width: min(92vw, 358px);
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 12px 8px;
  border-radius: 12px;
  border: 1.4px solid rgba(232, 194, 124, 0.58);
  background:
    radial-gradient(ellipse at 50% 48%, rgba(255, 206, 118, 0.14), transparent 68%),
    linear-gradient(160deg, rgba(16, 22, 36, 0.94) 0%, rgba(9, 13, 24, 0.96) 100%);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  box-shadow:
    0 14px 36px rgba(0, 0, 0, 0.72),
    inset 0 0 0 1px rgba(255, 232, 184, 0.14);
  transition: border-color 0.18s ease, box-shadow 0.2s ease, background 0.2s ease;
  animation: live-card-in 0.16s cubic-bezier(0.18, 0.85, 0.26, 1) both;
}

@keyframes live-card-in {
  from { opacity: 0; transform: translate(-50%, 10px) scale(0.95); }
  to { opacity: 1; transform: translate(-50%, 0) scale(1); }
}

.live-settlement-card.tier-2 {
  border-color: rgba(255, 217, 120, 0.84);
  box-shadow:
    0 14px 36px rgba(0, 0, 0, 0.76),
    0 0 22px rgba(255, 206, 102, 0.36),
    inset 0 0 14px rgba(255, 214, 118, 0.12);
}

.live-settlement-card.tier-3 {
  border-color: #FFE99E;
  box-shadow:
    0 16px 40px rgba(0, 0, 0, 0.82),
    0 0 32px rgba(255, 194, 78, 0.54),
    0 0 16px rgba(120, 224, 255, 0.28),
    inset 0 0 18px rgba(255, 220, 128, 0.18);
}

.live-settlement-card.is-resonance {
  border-color: rgba(196, 138, 255, 0.9);
  box-shadow:
    0 14px 36px rgba(0, 0, 0, 0.74),
    0 0 26px rgba(192, 132, 252, 0.44),
    inset 0 0 18px rgba(192, 132, 252, 0.18);
}

.live-settlement-card.is-curse {
  border-color: rgba(244, 98, 92, 0.88);
  box-shadow:
    0 14px 36px rgba(0, 0, 0, 0.74),
    0 0 22px rgba(239, 68, 68, 0.38);
}

.live-settlement-card.is-revealed {
  border-color: rgba(255, 230, 156, 0.94);
  background:
    radial-gradient(ellipse at 50% 52%, rgba(255, 210, 116, 0.22), transparent 72%),
    linear-gradient(160deg, rgba(24, 19, 18, 0.95) 0%, rgba(12, 14, 24, 0.97) 100%);
  box-shadow:
    0 16px 42px rgba(0, 0, 0, 0.78),
    0 0 28px rgba(255, 206, 110, 0.38),
    inset 0 0 24px rgba(255, 216, 130, 0.16);
}

.live-settlement-card.is-overwhelming,
.live-settlement-card.is-new-record {
  border-color: #FFE48A;
  box-shadow:
    0 18px 46px rgba(0, 0, 0, 0.82),
    0 0 38px rgba(255, 200, 86, 0.56),
    inset 0 0 26px rgba(255, 216, 120, 0.24);
}

.burst-orbit-ring {
  position: absolute;
  inset: -4px;
  border-radius: 15px;
  pointer-events: none;
  overflow: hidden;
}

.orbit-streak {
  position: absolute;
  inset: 0;
  border-radius: 15px;
  border: 1.6px solid transparent;
}

.orbit-streak.s1 {
  border-top-color: rgba(255, 228, 146, 0.92);
  border-bottom-color: rgba(255, 212, 108, 0.45);
  box-shadow: 0 0 14px rgba(255, 214, 118, 0.55);
  animation: burst-rim-pulse 1.1s ease-in-out infinite alternate;
}

.orbit-streak.s2 {
  inset: 1px;
  border-left-color: rgba(124, 235, 255, 0.75);
  border-right-color: rgba(124, 235, 255, 0.75);
  box-shadow: inset 0 0 12px rgba(124, 235, 255, 0.35);
  animation: burst-rim-pulse 1.35s ease-in-out infinite alternate-reverse;
}

@keyframes burst-rim-pulse {
  0% { opacity: 0.42; }
  100% { opacity: 0.96; }
}

.live-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.live-head-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.live-card__badge {
  padding: 2px 9px;
  border-radius: 10px;
  border: 1px solid rgba(232, 188, 122, 0.48);
  background: rgba(54, 38, 22, 0.78);
  color: #F6DCA8;
  font-family: var(--font-serif);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.live-card__badge.is-kill {
  border-color: #FFE48A;
  background: linear-gradient(180deg, rgba(164, 86, 22, 0.9), rgba(92, 34, 14, 0.92));
  color: #FFF4CC;
}

.live-step-progress {
  font-size: 10.5px;
  font-weight: 700;
  color: rgba(226, 212, 186, 0.72);
}

.live-hud__actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

.live-hud-btn {
  min-height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid rgba(212, 175, 106, 0.46);
  background: rgba(14, 20, 34, 0.88);
  color: #EAE0CE;
  font-family: var(--font-sans);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.live-hud-close {
  padding: 0 8px;
  font-size: 14px;
  line-height: 1;
}

/* 3-Column Live Formula Row: P × M × R */
.live-card__formula {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 4px;
  padding: 4px 7px;
  border-radius: 8px;
  border: 1px solid rgba(226, 186, 134, 0.24);
  background: rgba(7, 11, 20, 0.72);
}

.live-hud__cell {
  min-width: 0;
  padding: 2px 4px;
  border-radius: 6px;
  border: 1px solid transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.08;
  transition: border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
}

.live-hud__cell[data-stat="p"] { --stat-color: #FFE28A; }
.live-hud__cell[data-stat="m"] { --stat-color: #7AEBFF; }
.live-hud__cell[data-stat="r"] { --stat-color: #DFB2FF; }

.live-hud__cell.is-lit {
  border-color: color-mix(in srgb, var(--stat-color) 78%, transparent);
  background: color-mix(in srgb, var(--stat-color) 15%, rgba(8, 12, 22, 0.85));
  box-shadow: 0 0 12px color-mix(in srgb, var(--stat-color) 36%, transparent);
}

.live-hud__cell small {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 10px;
  font-weight: 700;
  color: var(--stat-color);
  opacity: 0.92;
  white-space: nowrap;
}

.live-hud__cell strong {
  display: inline-block;
  margin-top: 2px;
  font-family: var(--font-serif);
  font-size: 18px;
  font-weight: 900;
  color: var(--stat-color);
  text-shadow: 0 0 10px color-mix(in srgb, var(--stat-color), transparent 48%);
  white-space: nowrap;
}

.live-hud__op {
  color: #B49276;
  font-family: var(--font-serif);
  font-size: 14px;
  font-weight: 800;
  padding-top: 10px;
}

.live-mod-strip {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
}

.mod-chip {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  border: 1px solid transparent;
}

.mod-pos {
  background: rgba(58, 92, 54, 0.42);
  border-color: rgba(146, 232, 168, 0.56);
  color: #C8FAD4;
}

.mod-neg {
  background: rgba(126, 30, 30, 0.52);
  border-color: rgba(244, 118, 112, 0.62);
  color: #FFC6C0;
}

/* Center Hero Damage Showcase */
.live-card__center {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 6px 8px 6px;
  border-radius: 9px;
  border: 1px solid rgba(255, 232, 174, 0.24);
  background: radial-gradient(ellipse at 50% 55%, rgba(84, 52, 22, 0.42), rgba(10, 14, 24, 0.62) 76%);
  text-align: center;
}

.live-card__center.is-final {
  border-color: rgba(255, 232, 162, 0.78);
  background: radial-gradient(ellipse at 50% 52%, rgba(122, 74, 24, 0.56), rgba(14, 14, 22, 0.68) 78%);
}

.live-card__center.is-record {
  border-color: #FFE48D;
  box-shadow: inset 0 0 22px rgba(255, 206, 98, 0.3);
}

.live-center-ring {
  position: absolute;
  left: 50%;
  top: 54%;
  width: 88px;
  height: 88px;
  margin: -44px 0 0 -44px;
  border-radius: 50%;
  border: 2px solid rgba(255, 230, 146, 0.85);
  box-shadow: 0 0 18px rgba(255, 202, 92, 0.65);
  pointer-events: none;
  animation: center-ring-pulse 0.68s cubic-bezier(0.16, 0.84, 0.26, 1) both;
}

@keyframes center-ring-pulse {
  0% { opacity: 0.95; transform: scale(0.38); }
  100% { opacity: 0; transform: scale(2.35); }
}

.live-center__caption-row {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.live-center__caption {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #F3DBB0;
}

.cap-tag {
  padding: 0 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 800;
}
.cap-gold { background: rgba(232, 180, 74, 0.28); border: 1px solid #FFE08A; color: #FFE8A6; }
.cap-crit { background: rgba(214, 68, 56, 0.34); border: 1px solid #FF9A8A; color: #FFD0C6; }
.cap-kill { background: linear-gradient(180deg, #FFE48A, #D67622); color: #1A0B02; }

.live-center__num-wrap {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.live-center__number {
  position: relative;
  z-index: 2;
  display: inline-block;
  font-family: var(--font-serif);
  font-size: 38px;
  font-weight: 900;
  line-height: 1.04;
  color: #FFF7D8;
  text-shadow:
    0 0 18px rgba(255, 214, 118, 0.86),
    0 0 36px rgba(235, 134, 48, 0.44),
    0 3px 8px rgba(0, 0, 0, 0.88);
  white-space: nowrap;
}

.live-settlement-card.tier-3 .live-center__number,
.live-settlement-card.is-revealed .live-center__number {
  font-size: 42px;
}

.live-center__echo {
  position: absolute;
  inset: 0;
  z-index: 1;
  font-family: var(--font-serif);
  font-size: 42px;
  font-weight: 900;
  line-height: 1.04;
  color: rgba(255, 196, 78, 0.44);
  filter: blur(3px);
  transform: scale(1.14);
  pointer-events: none;
}

.live-center__meta {
  position: relative;
  z-index: 2;
  margin-top: 2px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px 10px;
  font-size: 11px;
  color: #E5D9C4;
}

.meta-overflow {
  color: #FFB888;
  font-weight: 700;
}

/* Celebratory New Record Ribbon + Gold Sparks */
.new-record-banner {
  position: relative;
  z-index: 3;
  overflow: hidden;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  margin-bottom: 3px;
  padding: 3px 12px;
  border-radius: 12px;
  border: 1px solid #FFE58F;
  background: linear-gradient(90deg, #7C3F14, #C57E22 50%, #7C3F14);
  box-shadow: 0 0 16px rgba(255, 204, 86, 0.72), inset 0 0 8px rgba(255, 248, 210, 0.45);
  animation: record-banner-pop 0.4s cubic-bezier(0.16, 0.92, 0.28, 1.15) both;
}

.new-record-banner::after {
  content: '';
  position: absolute;
  inset: -40% -60%;
  background: linear-gradient(108deg, transparent 36%, rgba(255, 252, 224, 0.76) 50%, transparent 64%);
  animation: record-ribbon-shine 1.35s ease-in-out infinite;
  pointer-events: none;
}

.new-record-banner__tag {
  position: relative;
  z-index: 1;
  font-family: var(--font-serif);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #FFFBE6;
  text-shadow: 0 1px 4px rgba(72, 26, 6, 0.9);
}

.new-record-banner__diff {
  position: relative;
  z-index: 1;
  font-size: 10px;
  font-weight: 600;
  color: #FFEFC2;
}

.new-record-banner__diff b {
  color: #FFFFFF;
  font-weight: 800;
}

@keyframes record-banner-pop {
  0% { opacity: 0; transform: translateY(-8px) scale(0.65); }
  55% { opacity: 1; transform: translateY(2px) scale(1.08); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes record-ribbon-shine {
  0% { transform: translateX(-65%); }
  65%, 100% { transform: translateX(65%); }
}

.record-sparks {
  position: absolute;
  left: 50%;
  top: 52%;
  z-index: 1;
  pointer-events: none;
}

.record-sparks i {
  position: absolute;
  rotate: var(--ray);
}

.record-sparks i::before {
  content: '';
  position: absolute;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #FFF2B2;
  box-shadow: 0 0 10px #FFC95C, 0 0 16px #FF9B3D;
  animation: record-spark-fly 0.78s cubic-bezier(0.16, 0.84, 0.26, 1) both;
}

@keyframes record-spark-fly {
  0% { opacity: 1; transform: translateX(12px) scale(1.1); }
  100% { opacity: 0; transform: translateX(110px) scale(0.18); }
}

.live-pop {
  animation: live-num-pop 0.22s cubic-bezier(0.18, 0.85, 0.28, 1) both;
}

@keyframes live-num-pop {
  0% { transform: translateY(3px) scale(0.86); filter: brightness(1.45); }
  45% { transform: translateY(-2px) scale(1.15); filter: brightness(1.28); }
  100% { transform: translateY(0) scale(1); filter: brightness(1); }
}

.live-soar-pop {
  animation: live-soar 0.22s cubic-bezier(0.16, 0.88, 0.26, 1) both;
}

@keyframes live-soar {
  0% { transform: translateY(4px) scale(0.86); filter: brightness(1.55); }
  48% { transform: translateY(-2px) scale(1.12); filter: brightness(1.26); }
  100% { transform: translateY(0) scale(1); filter: brightness(1); }
}

.live-final-burst {
  animation: live-burst 0.38s cubic-bezier(0.16, 0.92, 0.25, 1.12) both;
}

@keyframes live-burst {
  0% { transform: scale(0.72); opacity: 0.65; filter: brightness(1.75); }
  52% { transform: scale(1.18); opacity: 1; filter: brightness(1.3); }
  100% { transform: scale(1.02); opacity: 1; filter: brightness(1.04); }
}

/* Bottom Live Step Ticker */
.live-hud__ticker {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding-top: 4px;
  border-top: 1px solid rgba(214, 174, 134, 0.22);
}

.live-hud__step {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px 5px;
  min-width: 0;
  flex: 1;
  font-size: 11.5px;
}

.live-step-cat {
  flex: none;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 800;
  background: rgba(121, 97, 58, 0.34);
  border: 1px solid rgba(212, 175, 106, 0.45);
  color: #FFE4A0;
}

.live-step-cat--gear { background: rgba(114, 88, 42, 0.36); color: #FFE4A0; }
.live-step-cat--aux { background: rgba(34, 86, 114, 0.44); border-color: rgba(114, 214, 255, 0.48); color: #9AEBFF; }
.live-step-cat--resonance { background: rgba(102, 46, 148, 0.52); border-color: rgba(204, 146, 255, 0.66); color: #EAD0FF; }
.live-step-cat--ward { background: rgba(138, 32, 32, 0.56); border-color: rgba(246, 116, 110, 0.65); color: #FFC6C0; }
.live-step-cat--dao { background: rgba(144, 78, 22, 0.54); border-color: rgba(255, 206, 102, 0.72); color: #FFF0B8; }
.live-step-cat--done { background: rgba(30, 82, 54, 0.52); border-color: rgba(122, 214, 158, 0.58); color: #C2F6D6; }

.live-step-label {
  color: #F6EFE2;
  font-weight: 700;
  white-space: nowrap;
}

.live-step-delta {
  flex: none;
  font-weight: 800;
  color: #FFE49E;
  white-space: nowrap;
}

.live-step-delta[data-stat="m"] { color: #8AEFFF; }
.live-step-delta[data-stat="r"] { color: #E2B6FF; }
.live-step-delta[data-stat="ward"] { color: #FFB6AE; }

.live-step-sub {
  flex: none;
  font-size: 10.5px;
  font-weight: 700;
  color: rgba(235, 224, 204, 0.82);
  white-space: nowrap;
}

.live-step-ward {
  flex: none;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(138, 32, 32, 0.48);
  color: #FFC0B8;
  font-size: 10.5px;
  font-weight: 700;
}

/* Terminal Strike Continue Footer (NEVER auto-closes before player clicks 继续!) */
.live-continue-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 5px;
  border-top: 1px solid rgba(232, 196, 123, 0.32);
}

.lcb-summary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 11px;
  color: #E4D8C2;
}

.live-continue-btn {
  width: 100%;
  min-height: 44px;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

@media (max-height: 640px) {
  .live-settlement-card {
    top: 162px;
    padding: 6px 10px;
    gap: 4px;
  }
  .live-hud__cell strong {
    font-size: 16px;
  }
  .live-center__number,
  .live-settlement-card.tier-3 .live-center__number,
  .live-settlement-card.is-revealed .live-center__number {
    font-size: 30px;
  }
}
</style>
