<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CARD_BY_ID } from '../../data/cards'
import { getOpportunityArtUrl, getSceneBgUrl } from '../../data/v3-assets'
import { formatCompactNumber } from '../../engine/format'
import { REROLL_OPP_DAO_YUAN_COST } from '../../engine/progression'
import type { OpportunityQuality, PendingVictoryReward, PlayerSaveState } from '../../engine/types'
import { audioManager } from '../../sound'
import SvgIcon from './SvgIcon.vue'
import V3FxPlayer from './V3FxPlayer.vue'

const props = defineProps<{
  save: PlayerSaveState
  reward: PendingVictoryReward
}>()

const emit = defineEmits<{
  (e: 'claim', oppName: string): void
  (e: 'reroll'): void
}>()

const fxKeyCounter = ref(1)
const selectedOppName = ref<string | null>(null)
const growthExpanded = ref(false)
const claiming = ref(false)

const fxDisabled = computed(
  () => !props.save.settings.particles || props.save.settings.animationSpeed === 'instant',
)

// Clear selection if opportunities reroll
watch(
  () => props.reward.choices.map(c => c.id).join('|'),
  () => {
    if (selectedOppName.value && !props.reward.choices.some(c => c.name === selectedOppName.value)) {
      selectedOppName.value = null
    }
  },
)

function handlePickChoice(oppName: string) {
  if (claiming.value || props.reward.claimed) return
  selectedOppName.value = oppName
  audioManager.play('select')
}

function handleConfirmClaim() {
  if (!selectedOppName.value || claiming.value || props.reward.claimed) return
  claiming.value = true
  emit('claim', selectedOppName.value)
}

const bgStyle = {
  backgroundImage: `url('${getSceneBgUrl('reward')}')`,
}

const qualityColor: Record<OpportunityQuality, string> = {
  寻常: 'var(--grade-0)',
  灵妙: 'var(--grade-1)',
  珍稀: 'var(--grade-2)',
  旷世: 'var(--grade-3)',
  天命: 'var(--gold-bright)',
}
</script>

<template>
  <div class="victory-shell">
    <div class="victory-bg" :style="bgStyle" />
    <div class="victory-veil" />

    <!-- Non-blocking V3 Victory FX burst -->
    <div class="victory-fx-anchor" aria-hidden="true">
      <V3FxPlayer fx-key="victory" :play-key="fxKeyCounter" :size="180" :disabled="fxDisabled" />
    </div>

    <!-- Scrollable content area (participates in flex layout; never covered by fixed confirm bar!) -->
    <div class="victory-scroll victory-page">
      <!-- 1. Compact Victory Banner -->
      <header class="vic-banner">
        <h1 class="v4-title vic-title">问道得胜</h1>
        <span class="vic-enemy">击败 {{ reward.enemyQuality }} · {{ reward.enemyName }}</span>
      </header>

      <!-- 2. Single-line Concise Auto-Rewards Summary -->
      <div class="v4-panel vic-summary-row v4-num" aria-label="本场自动收益">
        <span v-if="reward.cultivationGained > 0" class="sum-chip">
          修为 <strong>+{{ formatCompactNumber(reward.cultivationGained) }}</strong>
        </span>
        <span v-if="reward.daoExpGained > 0" class="sum-chip">
          大道经验 <strong>+{{ formatCompactNumber(reward.daoExpGained) }}</strong>
        </span>
        <span class="sum-chip">
          灵石 <strong>+{{ reward.spiritStonesGained }}</strong>
        </span>
        <span v-if="reward.daoYuanGained > 0" class="sum-chip">
          道源 <strong>+{{ reward.daoYuanGained }}</strong>
        </span>
        <span v-if="reward.realmLeveledUp" class="sum-tag">小境晋升</span>
        <span v-if="reward.newCardUnlocked" class="sum-tag">
          新牌·{{ CARD_BY_ID[reward.newCardUnlocked]?.name }}
        </span>
        <span v-if="reward.hiddenEventsTriggered.length > 0" class="sum-tag">
          奇缘·{{ reward.hiddenEventsTriggered[0] }}
        </span>
      </div>

      <!-- 3. Primary Operation: 3 Compact Horizontal Opportunity Cards (all 3 visible & tappable WITHOUT scrolling!) -->
      <section class="opp-section" aria-label="天道赐缘三选一">
        <div class="opp-choices">
          <button
            v-for="ch in reward.choices"
            :key="ch.id"
            type="button"
            class="v4-panel opp-choice-card"
            :class="[`oq-${ch.quality}`, { 'is-selected': selectedOppName === ch.name }]"
            :style="{ '--q-color': qualityColor[ch.quality] }"
            :data-opp-id="ch.id"
            :data-opp-name="ch.name"
            :aria-pressed="selectedOppName === ch.name"
            :aria-label="`${ch.name}：${ch.ruleText}`"
            :disabled="claiming || reward.claimed"
            @click="handlePickChoice(ch.name)"
          >
            <div v-if="getOpportunityArtUrl(ch.name)" class="oc-art-wrap">
              <img :src="getOpportunityArtUrl(ch.name)" :alt="ch.name" class="oc-art" />
            </div>
            <div class="oc-body">
              <div class="oc-top">
                <strong class="oc-name">{{ ch.name }}</strong>
                <div class="oc-badges">
                  <span class="oc-q-pill">{{ ch.quality }}</span>
                  <span class="oc-cat-pill">{{ ch.category }}</span>
                  <span v-if="ch.duration && ch.duration > 0" class="oc-cat-pill v4-num">{{ ch.duration }}场</span>
                </div>
              </div>
              <p class="oc-rule">{{ ch.ruleText }}</p>
            </div>
            <span v-if="selectedOppName === ch.name" class="oc-sel-check" aria-hidden="true">
              <SvgIcon name="check" :size="13" />
            </span>
          </button>
        </div>
      </section>

      <!-- 4. Collapsible Card Growth Details (DEFAULT COLLAPSED so 3-choice rewards own the screen!) -->
      <div v-if="reward.cardExpGains.length > 0" class="v4-panel growth-collapse">
        <button
          type="button"
          class="gc-toggle"
          :aria-expanded="growthExpanded"
          @click="growthExpanded = !growthExpanded"
        >
          <span>本场成长 · 查看明细（{{ reward.cardExpGains.length }} 张灵牌）</span>
          <span class="gc-arrow">{{ growthExpanded ? '收起 ▲' : '展开 ▼' }}</span>
        </button>
        <div v-if="growthExpanded" class="cx-chips">
          <span v-for="g in reward.cardExpGains" :key="g.cardId" class="v4-pill v4-num">
            {{ CARD_BY_ID[g.cardId]?.name }} +{{ g.exp }}经验
            <template v-if="g.mastery > 0"> +{{ g.mastery }}参悟</template>
            <strong v-if="g.levelAfter > g.levelBefore" style="color: var(--success)"> Lv.{{ g.levelAfter }}</strong>
          </span>
        </div>
      </div>
    </div>

    <!-- 5. Fixed Bottom Action Bar (always visible without scrolling!) -->
    <footer class="victory-action-bar" aria-label="奖励领取操作栏">
      <button
        type="button"
        class="v4-btn vic-reroll-btn"
        :disabled="claiming || reward.claimed || reward.rerolled || save.daoYuan < REROLL_OPP_DAO_YUAN_COST"
        @click="emit('reroll')"
      >
        <SvgIcon name="daoyuan" :size="14" />
        <span>{{ reward.rerolled ? '已重抽' : `重抽(${REROLL_OPP_DAO_YUAN_COST})` }}</span>
      </button>
      <button
        type="button"
        class="v4-btn v4-btn-primary vic-confirm-btn"
        data-testid="victory-confirm-btn"
        :disabled="!selectedOppName || claiming || reward.claimed"
        @click="handleConfirmClaim"
      >
        {{ selectedOppName ? `确认领取 · ${selectedOppName}` : '请先选择一项机缘' }}
      </button>
    </footer>
  </div>
</template>

<style scoped>
.victory-shell {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--bg);
}

.victory-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  opacity: 0.56;
  pointer-events: none;
}

.victory-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(10, 15, 24, 0.58) 0%, rgba(10, 15, 24, 0.86) 60%, rgba(9, 13, 22, 0.96) 100%);
  pointer-events: none;
}

.victory-fx-anchor {
  position: absolute;
  top: 22px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  pointer-events: none;
}

.victory-scroll {
  position: relative;
  z-index: 2;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: calc(max(14px, var(--safe-top))) 12px 10px;
}

/* 1. Compact Victory Banner (clears top-right host safe zone) */
.vic-banner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 2px 54px 0;
  text-align: center;
}

.vic-title {
  margin: 0;
  font-size: 25px;
  line-height: 1.15;
  letter-spacing: 3px;
}

.vic-enemy {
  font-size: 12px;
  color: #DFD1B5;
}

/* 2. Single-line Auto-Rewards Summary */
.vic-summary-row {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding: 7px 10px;
  background: rgba(12, 18, 30, 0.88);
  border-color: rgba(186, 146, 82, 0.52);
  font-size: 12.5px;
  color: var(--text-sub);
}

.sum-chip strong {
  color: var(--gold-bright);
  font-size: 14px;
}

.sum-tag {
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(121, 198, 154, 0.18);
  border: 1px solid rgba(121, 198, 154, 0.65);
  color: #B4ECCB;
  font-size: 11px;
  font-weight: 700;
}

/* 3. Three Compact Horizontal Opportunity Cards */
.opp-section {
  display: flex;
  flex-direction: column;
}

.opp-choices {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.opp-choice-card {
  position: relative;
  width: 100%;
  min-height: 84px;
  padding: 9px 11px;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1.5px solid var(--q-color, var(--border-soft));
  background: linear-gradient(180deg, rgba(20, 28, 44, 0.92), rgba(11, 16, 26, 0.95));
  transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease, background 0.14s ease;
}

.opp-choice-card.is-selected {
  border-color: #FFE49E !important;
  background: linear-gradient(180deg, rgba(64, 48, 22, 0.96), rgba(32, 24, 12, 0.96));
  box-shadow: 0 0 0 2px rgba(255, 226, 161, 0.9), 0 6px 20px rgba(232, 180, 76, 0.36);
}

.oc-art-wrap {
  width: 58px;
  height: 58px;
  border-radius: 7px;
  overflow: hidden;
  border: 1.5px solid var(--q-color, var(--gold));
  background: #0A101B;
  flex-shrink: 0;
}

.oc-art {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.oc-body {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.oc-sel-check {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: var(--gold-bright);
  color: #1A1205;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);
}

.oc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}

.oc-name {
  font-family: var(--font-serif);
  font-size: 16px;
  line-height: 1.15;
  color: var(--q-color, var(--gold-bright));
}

.opp-choice-card.is-selected .oc-name {
  color: #FFF2C2;
}

.oc-badges {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.oc-q-pill {
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  border: 1px solid var(--q-color, var(--gold));
  color: var(--q-color, var(--gold-bright));
  background: rgba(10, 15, 25, 0.72);
}

.oc-cat-pill {
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 10.5px;
  background: rgba(18, 26, 40, 0.84);
  border: 1px solid rgba(146, 124, 86, 0.4);
  color: #D8CCB6;
}

.oc-rule {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.38;
  color: #EFE5D2;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 4. Collapsible Card Growth Row (default collapsed!) */
.growth-collapse {
  padding: 0;
  overflow: hidden;
  background: rgba(12, 18, 30, 0.84);
  border-color: rgba(146, 120, 74, 0.42);
}

.gc-toggle {
  width: 100%;
  min-height: 44px;
  padding: 6px 12px;
  border: none;
  background: transparent;
  color: #DFD2B8;
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
}

.gc-arrow {
  font-size: 11px;
  color: var(--gold);
  white-space: nowrap;
}

.cx-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 0 10px 10px;
}

/* 5. Fixed Bottom Action Bar (always visible without scrolling!) */
.victory-action-bar {
  position: relative;
  z-index: 5;
  flex-shrink: 0;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  padding: 9px 12px calc(max(10px, var(--safe-bottom)));
  background: linear-gradient(180deg, rgba(16, 22, 34, 0.96) 0%, #080C15 100%);
  border-top: 1px solid rgba(186, 146, 82, 0.72);
  box-shadow: 0 -4px 18px rgba(0, 0, 0, 0.65);
}

.vic-reroll-btn {
  min-height: 46px;
  padding: 0 12px;
  font-size: 13px;
  white-space: nowrap;
}

.vic-confirm-btn {
  min-height: 46px;
  font-size: 16px;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Small Screen (320x568): compress banner/summary while keeping 3 cards readable & tappable with ZERO scroll! */
@media (max-height: 640px) {
  .victory-scroll {
    gap: 6px;
    padding: 6px 10px 6px;
  }
  .vic-banner {
    flex-direction: row;
    justify-content: center;
    gap: 8px;
    padding: 0 48px;
  }
  .vic-title {
    font-size: 19px;
    letter-spacing: 1px;
  }
  .vic-summary-row {
    padding: 4px 8px;
    font-size: 12px;
    gap: 4px 8px;
  }
  .sum-chip strong {
    font-size: 12.5px;
  }
  .opp-choices {
    gap: 6px;
  }
  .opp-choice-card {
    min-height: 74px;
    padding: 6px 8px;
    gap: 8px;
  }
  .oc-art-wrap {
    width: 48px;
    height: 48px;
  }
  .oc-name {
    font-size: 14.5px;
  }
  .oc-rule {
    font-size: 12px;
    line-height: 1.3;
  }
  .victory-action-bar {
    padding: 6px 10px calc(max(6px, var(--safe-bottom)));
    gap: 8px;
  }
  .vic-reroll-btn,
  .vic-confirm-btn {
    min-height: 44px;
    font-size: 14px;
  }
}
</style>
