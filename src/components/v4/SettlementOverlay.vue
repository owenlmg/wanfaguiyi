<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { formatCompactNumber, formatExactNumber } from '../../engine/format'
import type { GameSettings, StrikeSettlementLog } from '../../engine/types'
import { audioManager } from '../../sound'
import V3FxPlayer from './V3FxPlayer.vue'

const props = defineProps<{
  log: StrikeSettlementLog
  settings: GameSettings
  equippedEffect?: string | null
  inspectOnly?: boolean
}>()

const emit = defineEmits<{
  (e: 'done'): void
}>()

// Stages: 0=cards light, 1=P, 2=M, 3=R, 4=F/Crit/DaoArt, 5=Final Impact, 6=Hold/Follow-ups
const stage = ref(props.inspectOnly || props.settings.animationSpeed === 'instant' ? 6 : 0)
const showDetails = ref(Boolean(props.inspectOnly))
const timers: ReturnType<typeof setTimeout>[] = []

const strikeFxPlayKey = ref(props.inspectOnly ? 0 : 1)
const resonanceFxPlayKey = ref(0)
const victoryFxPlayKey = ref(0)

const prefersReduced =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const effectiveMode = computed(() => (prefersReduced ? 'instant' : props.settings.animationSpeed))
const fxDisabled = computed(() => Boolean(props.inspectOnly) || !props.settings.particles || effectiveMode.value === 'instant')
const primaryFxKey = computed(() => (props.equippedEffect === '紫霄仙光' ? 'violet' : 'sword'))

const shakeActive = computed(
  () => !props.inspectOnly && stage.value === 5 && props.settings.screenShake && !prefersReduced && (props.log.isCrit || props.log.isDaoArt || props.log.victory),
)

const overflowAmount = computed(
  () => props.log.overflowDamage ?? Math.max(0, props.log.totalDamage - props.log.shieldAbsorbed - props.log.hpDamage),
)

watch(stage, nextStage => {
  if (props.inspectOnly) return
  if (nextStage === 3 && props.log.resonances.length > 0) {
    resonanceFxPlayKey.value += 1
    if (effectiveMode.value !== 'instant') {
      audioManager.play('resonance', true)
    }
  }
  if (nextStage === 5) {
    if (props.log.victory) {
      victoryFxPlayKey.value += 1
    }
    if (effectiveMode.value !== 'instant') {
      audioManager.play('impact', true)
    }
  }
})

// Pause auto-close when the player opens 结算明细 so it never closes while reading P/M/R/F
watch(showDetails, open => {
  if (open) {
    clearTimers()
    stage.value = 6
  }
})

function clearTimers() {
  for (const t of timers) clearTimeout(t)
  timers.length = 0
}

function skipOrClose() {
  clearTimers()
  audioManager.stopSettlementSounds()
  if (props.inspectOnly) {
    emit('done')
    return
  }
  if (stage.value < 5) {
    stage.value = 6
  } else {
    emit('done')
  }
}

onMounted(() => {
  if (props.inspectOnly) {
    stage.value = 6
    showDetails.value = true
    return
  }
  if (effectiveMode.value === 'instant') {
    stage.value = 6
    timers.push(setTimeout(() => { if (!showDetails.value) emit('done') }, 450))
    return
  }
  const scale = effectiveMode.value === 'fast' ? 0.30 : 1.0
  const schedule = [
    [1, 300],
    [2, 600],
    [3, 900],
    [4, 1200],
    [5, 1500],
    [6, 1850],
  ] as const
  for (const [st, ms] of schedule) {
    timers.push(setTimeout(() => { stage.value = st }, Math.round(ms * scale)))
  }
  timers.push(setTimeout(() => { if (!showDetails.value) emit('done') }, Math.round(2800 * scale)))
})

onUnmounted(() => {
  clearTimers()
  audioManager.stopSettlementSounds()
})
</script>

<template>
  <div
    class="settle-backdrop"
    :class="{ 'v4-shaking': shakeActive, 'zixiao-fx': equippedEffect === '紫霄仙光' }"
    :data-destiny-effect="equippedEffect || 'default'"
    @click="skipOrClose"
  >
    <div class="settle-card" :class="{ 'zixiao-card': equippedEffect === '紫霄仙光' }" @click.stop>
      <!-- Non-blocking V3 FX layers bound to real strike/resonance/victory events -->
      <div class="settle-fx-layer" aria-hidden="true">
        <V3FxPlayer :fx-key="primaryFxKey" :play-key="strikeFxPlayKey" :size="192" :disabled="fxDisabled" />
        <V3FxPlayer
          v-if="resonanceFxPlayKey > 0"
          fx-key="resonance"
          :play-key="resonanceFxPlayKey"
          :size="192"
          :disabled="fxDisabled"
        />
        <V3FxPlayer
          v-if="victoryFxPlayKey > 0"
          fx-key="victory"
          :play-key="victoryFxPlayKey"
          :size="200"
          :disabled="fxDisabled"
        />
      </div>

      <div class="settle-head">
        <span class="settle-tag">万法演化 · 第{{ log.strikeIndex }}招</span>
        <span v-if="equippedEffect === '紫霄仙光'" class="v4-pill zixiao-pill">紫霄仙光</span>
        <span v-if="log.isDaoArt" class="v4-pill v4-pill-gold">神通爆发</span>
        <span v-if="log.isCrit" class="v4-pill v4-pill-danger">天劫暴击 ×{{ log.critMultiplier.toFixed(2) }}</span>
        <span v-if="log.isOneShotKill" class="v4-pill v4-pill-gold">一招破敌</span>
      </div>

      <!-- P / M / R / F Breakdown -->
      <div class="pmr-grid v4-num">
        <div class="pmr-box" :class="{ lit: stage >= 1 }">
          <span class="pmr-k">威力 P</span>
          <strong class="pmr-v">{{ stage >= 1 ? formatCompactNumber(log.finalP) : '—' }}</strong>
        </div>
        <div class="pmr-box" :class="{ lit: stage >= 2 }">
          <span class="pmr-k">倍率 M</span>
          <strong class="pmr-v">{{ stage >= 2 ? `×${log.finalM.toFixed(2)}` : '—' }}</strong>
        </div>
        <div class="pmr-box" :class="{ lit: stage >= 3 }">
          <span class="pmr-k">共鸣 R</span>
          <strong class="pmr-v">{{ stage >= 3 ? `×${log.finalR.toFixed(2)}` : '—' }}</strong>
        </div>
        <div class="pmr-box" :class="{ lit: stage >= 4 }">
          <span class="pmr-k">修正 F</span>
          <strong class="pmr-v">{{ stage >= 4 ? `×${log.fZones.total.toFixed(2)}` : '—' }}</strong>
        </div>
      </div>

      <!-- Resonance tags -->
      <div v-if="stage >= 3 && log.resonances.length > 0" class="res-line">
        <span v-for="g in log.resonances" :key="g.name + g.cardUids.join()" class="v4-pill v4-pill-gold">
          {{ g.name }} R+{{ g.finalBonusR.toFixed(2) }}
        </span>
      </div>

      <!-- Final Big Damage Number -->
      <div class="final-dmg-box" :class="{ impact: stage >= 5 }">
        <div class="final-label">本次出招最终伤害</div>
        <div class="final-number v4-num" :title="formatExactNumber(log.totalDamage)">
          {{ stage >= 5 ? formatCompactNumber(log.totalDamage) : '...' }}
        </div>
        <div v-if="stage >= 5" class="hp-change-line v4-num">
          <span>气血 {{ formatCompactNumber(log.enemyHpBefore) }} → {{ formatCompactNumber(log.enemyHpAfter) }}</span>
          <span v-if="overflowAmount > 0" class="actual-hp-tag">实际扣血 {{ formatCompactNumber(log.hpDamage) }}</span>
        </div>
        <div v-if="stage >= 5" class="dmg-sub v4-num">
          <span>有效减伤 {{ Math.round(log.effectiveReduction * 100) }}%</span>
          <span v-if="log.pierceTotal > 0">穿透 {{ Math.round(log.pierceTotal * 100) }}%</span>
          <span v-if="log.shieldAbsorbed > 0">破盾 {{ formatCompactNumber(log.shieldAbsorbed) }}</span>
        </div>
      </div>

      <!-- Follow-up hits -->
      <div v-if="stage >= 6 && log.followUps.length > 0" class="followup-row">
        <span v-for="(fu, idx) in log.followUps" :key="idx" class="v4-pill v4-pill-gold v4-num">
          {{ fu.label }} +{{ formatCompactNumber(fu.damage) }}
        </span>
      </div>

      <div v-if="log.destinySaved" class="destiny-banner">
        {{ log.destinySaved }}
      </div>

      <!-- Collapsible step detail -->
      <div v-if="showDetails" class="detail-steps">
        <div v-for="(s, idx) in log.steps" :key="idx" class="step-row">
          <span class="step-lbl">{{ s.label }}</span>
          <span class="step-det">{{ s.detail }}</span>
        </div>
      </div>

      <div class="settle-foot">
        <button type="button" class="v4-btn v4-btn-sm" @click="showDetails = !showDetails">
          {{ showDetails ? '收起明细' : '结算明细' }}
        </button>
        <button type="button" class="v4-btn v4-btn-primary" @click="skipOrClose">
          {{ inspectOnly ? '关闭' : stage < 5 ? '跳过' : '继续' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settle-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(6, 9, 15, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 120;
}

.settle-card {
  position: relative;
  width: min(92vw, 420px);
  max-height: 82dvh;
  overflow-y: auto;
  background: linear-gradient(180deg, #182235 0%, #0D1422 100%);
  border: 1.5px solid var(--gold);
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.9);
}

.settle-fx-layer {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 10;
  overflow: hidden;
}

.settle-fx-layer > * {
  position: absolute;
}

.settle-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.settle-tag {
  font-family: var(--font-serif);
  font-size: 16px;
  color: var(--gold-bright);
  font-weight: 700;
}

.pmr-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.pmr-box {
  background: rgba(11, 16, 25, 0.75);
  border: 1px solid var(--border-soft);
  border-radius: 6px;
  padding: 8px 4px;
  text-align: center;
  opacity: 0.45;
  transition: opacity 0.2s ease, border-color 0.2s ease;
}

.pmr-box.lit {
  opacity: 1;
  border-color: var(--gold);
}

.pmr-k {
  display: block;
  font-size: 11px;
  color: var(--text-sub);
}

.pmr-v {
  font-size: 15px;
  color: var(--gold-bright);
}

.res-line, .followup-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: center;
}

.final-dmg-box {
  text-align: center;
  padding: 12px 8px;
  border-radius: 8px;
  background: radial-gradient(ellipse at center, rgba(232, 196, 123, 0.14), rgba(11, 16, 25, 0.7));
  border: 1px solid var(--border-soft);
}

.final-dmg-box.impact {
  border-color: var(--gold-bright);
}

.final-label {
  font-size: 12px;
  color: var(--text-sub);
}

.final-number {
  font-family: var(--font-serif);
  font-size: 48px;
  line-height: 1.1;
  font-weight: 800;
  color: var(--gold-bright);
  text-shadow: 0 2px 16px rgba(232, 196, 123, 0.45);
  margin: 4px 0;
}

.hp-change-line {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 4px 0 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}

.actual-hp-tag {
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid rgba(232, 196, 123, 0.55);
  background: rgba(121, 97, 58, 0.3);
  color: var(--gold-bright);
  font-size: 12px;
}

.dmg-sub {
  display: flex;
  justify-content: center;
  gap: 10px;
  font-size: 12px;
  color: var(--text-sub);
}

.destiny-banner {
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--gold);
  background: rgba(121, 97, 58, 0.3);
  color: var(--gold-bright);
  font-size: 13px;
  text-align: center;
}

.detail-steps {
  max-height: 160px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.78);
  border: 1px solid var(--border-soft);
}

.step-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.step-lbl {
  color: var(--gold);
  white-space: nowrap;
}

.step-det {
  color: var(--text-sub);
  text-align: right;
}

.settle-foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.settle-card.zixiao-card {
  border-color: #C79CFF;
  box-shadow: 0 0 36px rgba(177, 140, 255, 0.45), inset 0 0 24px rgba(255, 226, 161, 0.16);
  background: radial-gradient(circle at 50% 0%, rgba(155, 124, 227, 0.25) 0%, #121826 60%);
}
.zixiao-pill {
  color: #E7D2FF;
  border-color: #B18CFF;
  background: rgba(155, 124, 227, 0.28);
}
</style>
