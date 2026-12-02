<script setup lang="ts">
import { REINCARNATION_STAGES } from '../../data/enemies'
import { getSceneBgUrl } from '../../data/v3-assets'
import type { PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'start-stage'): void
  (e: 'open-cultivation'): void
  (e: 'skip'): void
  (e: 'finish'): void
}>()

const reincBgStyle = {
  backgroundImage: `url('${getSceneBgUrl('reincarnation')}')`,
}
</script>

<template>
  <div v-if="save.reincarnation" class="reinc-screen">
    <div class="reinc-bg" :style="reincBgStyle" />
    <div class="reinc-veil" />

    <div class="v4-page-scroll no-nav reinc-content">
      <div class="reinc-header">
        <div class="reinc-sub">此身虽陨 · 道心未灭</div>
        <h1 class="v4-title reinc-title">三世轮回</h1>
        <p class="reinc-note">无论胜败皆可继续三关 · 无普通奖励 · 卡牌与货币永久保留</p>
      </div>

      <!-- 3 Vertical Stages (前尘/今生/来世, NO stage rewards per V4 spec!) -->
      <div class="reinc-stages">
        <div
          v-for="(stg, idx) in REINCARNATION_STAGES"
          :key="stg.stage"
          class="v4-panel reinc-stage-card"
          :class="{
            active: save.reincarnation.stage === stg.stage,
            win: save.reincarnation.stageResults[idx] === 'win',
            loss: save.reincarnation.stageResults[idx] === 'loss',
          }"
        >
          <div class="rs-top">
            <strong class="rs-title">{{ stg.title }}</strong>
            <span class="v4-pill" :class="save.reincarnation.stageResults[idx] === 'win' ? 'v4-pill-safe' : save.reincarnation.stageResults[idx] === 'loss' ? 'v4-pill-danger' : 'v4-pill-gold'">
              {{
                save.reincarnation.stageResults[idx] === 'win'
                  ? '已胜出'
                  : save.reincarnation.stageResults[idx] === 'loss'
                    ? '已落败'
                    : save.reincarnation.stage === stg.stage
                      ? '当前试炼'
                      : '待开启'
              }}
            </span>
          </div>
          <div class="rs-enemy">对手：{{ stg.enemyName }}</div>
          <div class="rs-rule">{{ stg.ruleSummary }}</div>
        </div>
      </div>

      <!-- Result Preview Table (exact V4 ruling) -->
      <div class="v4-panel reinc-preview">
        <div style="font-size: 14px; font-weight: 700; color: #DFC3FF; margin-bottom: 6px">
          轮回结果预览（当前胜场：{{ save.reincarnation.wins }} / 3）
        </div>
        <div class="rp-row"><span>3胜 · 圆满归来</span><span>无损复生</span></div>
        <div class="rp-row"><span>2胜 · 道心不灭</span><span>当前层进度扣25个百分点（不降层）</span></div>
        <div class="rp-row"><span>1胜 · 残魂归来</span><span>当前层进度扣50个百分点（不降层）</span></div>
        <div class="rp-row"><span>0胜 / 放弃轮回</span><span>降一小层（大境第一层受保护归零）</span></div>
      </div>

      <div v-if="save.reincarnation.summaryApplied" class="v4-panel" style="border-color: #C792FF; text-align: center">
        <strong style="color: #F0DAFF; display: block; margin-bottom: 8px">{{ save.reincarnation.resultText }}</strong>
        <button type="button" class="v4-btn v4-btn-primary" style="width: 100%" @click="emit('finish')">
          重返仙途
        </button>
      </div>

      <div v-else class="reinc-actions">
        <button type="button" class="v4-btn" @click="emit('open-cultivation')">
          <SvgIcon name="nav-cultivate" :size="16" />调整配置
        </button>
        <button type="button" class="v4-btn v4-btn-primary" @click="emit('start-stage')">
          继续试炼（第{{ save.reincarnation.stage }}关）
        </button>
        <button type="button" class="v4-btn v4-btn-danger" @click="emit('skip')">
          放弃轮回
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.reinc-screen {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background: #10091E;
}

.reinc-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  opacity: 0.62;
  pointer-events: none;
}

.reinc-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(16, 9, 30, 0.55) 0%, rgba(16, 9, 30, 0.92) 75%);
  pointer-events: none;
}

.reinc-content {
  position: relative;
  z-index: 2;
  padding-top: calc(max(56px, var(--safe-top)));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.reinc-header {
  text-align: center;
}

.reinc-sub {
  font-size: 12px;
  color: #CFA8FF;
  letter-spacing: 0.2em;
}

.reinc-title {
  font-size: 28px;
  color: #F2E2FF;
}

.reinc-note {
  margin: 4px 0 0;
  font-size: 12px;
  color: #BBA8D4;
}

.reinc-stages {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reinc-stage-card {
  background: rgba(24, 15, 44, 0.88);
  border-color: rgba(168, 130, 224, 0.45);
}

.reinc-stage-card.active {
  border-color: #E8C47B;
  box-shadow: 0 0 14px rgba(177, 140, 255, 0.35);
}

.rs-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.rs-title {
  font-family: var(--font-serif);
  font-size: 16px;
  color: var(--gold-bright);
}

.rs-enemy {
  font-size: 13px;
  color: #E5D4FA;
  margin-bottom: 2px;
}

.rs-rule {
  font-size: 12px;
  color: #B4A2CC;
}

.reinc-preview {
  background: rgba(20, 12, 36, 0.9);
  border-color: rgba(168, 130, 224, 0.4);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rp-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--text-sub);
}

.reinc-actions {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 8px;
}

.reinc-actions > :last-child {
  grid-column: 1 / -1;
}
</style>
