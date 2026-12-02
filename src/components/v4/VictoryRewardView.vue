<script setup lang="ts">
import { CARD_BY_ID } from '../../data/cards'
import { formatCompactNumber } from '../../engine/format'
import { REROLL_OPP_DAO_YUAN_COST } from '../../engine/progression'
import type { OpportunityQuality, PendingVictoryReward, PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

defineProps<{
  save: PlayerSaveState
  reward: PendingVictoryReward
}>()

const emit = defineEmits<{
  (e: 'claim', oppName: string): void
  (e: 'reroll'): void
}>()

const qualityColor: Record<OpportunityQuality, string> = {
  寻常: 'var(--grade-0)',
  灵妙: 'var(--grade-1)',
  珍稀: 'var(--grade-2)',
  旷世: 'var(--grade-3)',
  天命: 'var(--gold-bright)',
}
</script>

<template>
  <div class="v4-page-scroll no-nav victory-page">
    <div class="vic-banner">
      <div class="vic-sub">大道得证 · 功行圆满</div>
      <h1 class="v4-title vic-title">问道得胜</h1>
      <p class="vic-enemy">击败 {{ reward.enemyQuality }} · {{ reward.enemyName }}</p>
    </div>

    <!-- Auto-settled growth (separate from 3-choice opportunities per V4 spec!) -->
    <div class="v4-panel growth-box">
      <div class="growth-stats v4-num">
        <div v-if="reward.cultivationGained > 0" class="g-stat">
          <span class="g-lbl">人物修为</span>
          <strong class="g-val">+{{ formatCompactNumber(reward.cultivationGained) }}</strong>
        </div>
        <div v-if="reward.daoExpGained > 0" class="g-stat">
          <span class="g-lbl">大道经验</span>
          <strong class="g-val">+{{ formatCompactNumber(reward.daoExpGained) }}</strong>
        </div>
        <div class="g-stat">
          <span class="g-lbl">灵石</span>
          <strong class="g-val">+{{ reward.spiritStonesGained }}</strong>
        </div>
        <div v-if="reward.daoYuanGained > 0" class="g-stat">
          <span class="g-lbl">道源</span>
          <strong class="g-val">+{{ reward.daoYuanGained }}</strong>
        </div>
      </div>

      <div v-if="reward.realmLeveledUp" class="levelup-note">
        修为精进！人物小境界自动晋升！
      </div>
      <div v-if="reward.newCardUnlocked" class="levelup-note">
        传承圆满！获得新灵牌「{{ CARD_BY_ID[reward.newCardUnlocked]?.name }}」
      </div>
      <div v-if="reward.hiddenEventsTriggered.length > 0" class="levelup-note">
        触发隐藏奇缘：{{ reward.hiddenEventsTriggered.join('、') }}
      </div>

      <div v-if="reward.cardExpGains.length > 0" class="card-xp-list">
        <div class="cx-title">卡牌自动参悟与经验</div>
        <div class="cx-chips">
          <span v-for="g in reward.cardExpGains.slice(0, 8)" :key="g.cardId" class="v4-pill v4-num">
            {{ CARD_BY_ID[g.cardId]?.name }} +{{ g.exp }}经验
            <template v-if="g.mastery > 0"> +{{ g.mastery }}参悟</template>
            <strong v-if="g.levelAfter > g.levelBefore" style="color: var(--success)"> Lv.{{ g.levelAfter }}</strong>
          </span>
        </div>
      </div>
    </div>

    <!-- 3-Choice Heavenly Opportunities -->
    <div class="opp-section">
      <div class="opp-head">
        <div>
          <h2 class="v4-title" style="font-size: 18px">天道赐缘</h2>
          <div style="font-size: 12px; color: var(--text-sub)">大道三千，择其一而行</div>
        </div>
        <button
          type="button"
          class="v4-btn v4-btn-sm"
          :disabled="reward.rerolled || save.daoYuan < REROLL_OPP_DAO_YUAN_COST"
          @click="emit('reroll')"
        >
          <SvgIcon name="daoyuan" :size="14" />
          <span>{{ reward.rerolled ? '已重抽' : `重抽(${REROLL_OPP_DAO_YUAN_COST}道源)` }}</span>
        </button>
      </div>

      <div class="opp-choices">
        <button
          v-for="ch in reward.choices"
          :key="ch.id"
          type="button"
          class="v4-panel opp-choice-card"
          :class="[`oq-${ch.quality}`]"
          :style="{ borderColor: qualityColor[ch.quality] }"
          @click="emit('claim', ch.name)"
        >
          <div class="oc-top">
            <strong class="oc-name" :style="{ color: qualityColor[ch.quality] }">{{ ch.name }}</strong>
            <div class="oc-badges">
              <span class="v4-pill" :style="{ color: qualityColor[ch.quality], borderColor: qualityColor[ch.quality] }">
                {{ ch.quality }}
              </span>
              <span class="v4-pill">{{ ch.category }}</span>
              <span v-if="ch.duration && ch.duration > 0" class="v4-pill v4-num">{{ ch.duration }}场</span>
            </div>
          </div>
          <p class="oc-rule">{{ ch.ruleText }}</p>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.victory-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: calc(max(56px, var(--safe-top)));
}

.vic-banner {
  text-align: center;
}

.vic-sub {
  font-size: 12px;
  color: var(--gold);
  letter-spacing: 0.2em;
}

.vic-title {
  font-size: 28px;
  margin-top: 4px;
}

.vic-enemy {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-sub);
}

.growth-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.growth-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
  gap: 8px;
}

.g-stat {
  text-align: center;
  padding: 8px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.72);
  border: 1px solid var(--border-soft);
}

.g-lbl {
  display: block;
  font-size: 12px;
  color: var(--text-sub);
}

.g-val {
  font-size: 18px;
  color: var(--gold-bright);
}

.levelup-note {
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(121, 198, 154, 0.16);
  border: 1px solid var(--success);
  color: #B4ECCB;
  font-size: 13px;
  text-align: center;
}

.cx-title {
  font-size: 12px;
  color: var(--text-sub);
  margin-bottom: 6px;
}

.cx-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.opp-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.opp-choices {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.opp-choice-card {
  width: 100%;
  min-height: 76px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: transform 0.12s ease, filter 0.12s ease, box-shadow 0.15s ease;
}

.opp-choice-card.oq-珍稀 {
  box-shadow: inset 0 1px 0 rgba(88, 166, 255, 0.25), 0 4px 16px rgba(88, 166, 255, 0.18);
}

.opp-choice-card.oq-旷世 {
  box-shadow: inset 0 1px 0 rgba(181, 123, 255, 0.3), 0 4px 18px rgba(181, 123, 255, 0.25);
  background: linear-gradient(180deg, rgba(35, 24, 56, 0.94) 0%, rgba(16, 18, 32, 0.96) 100%);
}

.opp-choice-card.oq-天命 {
  box-shadow: inset 0 1px 0 rgba(255, 226, 161, 0.45), 0 0 20px rgba(232, 196, 123, 0.3);
  background: linear-gradient(180deg, rgba(56, 42, 18, 0.94) 0%, rgba(20, 18, 28, 0.96) 100%);
}

.opp-choice-card:hover {
  filter: brightness(1.1);
}

.oc-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.oc-name {
  font-family: var(--font-serif);
  font-size: 17px;
}

.oc-badges {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.oc-rule {
  margin: 0;
  font-size: 13px;
  color: var(--text);
}
</style>
