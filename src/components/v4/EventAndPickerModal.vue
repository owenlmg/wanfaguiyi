<script setup lang="ts">
import { computed } from 'vue'
import { CARD_BY_ID } from '../../data/cards'
import { EVENT_BRANCH_BY_NAME } from '../../data/opportunities'
import { getCardArtUrl, getOpportunityArtUrl } from '../../data/v3-assets'
import type { PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'event-choice', choiceIndex: 0 | 1, confirmedRisk: boolean): void
  (e: 'open-cultivation'): void
  (e: 'picker-select', option: string | null): void
  (e: 'open-free-respec', cardId: string): void
}>()

const evDef = computed(() =>
  props.save.pendingEvent ? EVENT_BRANCH_BY_NAME[props.save.pendingEvent.name] : null,
)
const evArtSrc = computed(() => (evDef.value ? getOpportunityArtUrl(evDef.value.name) : ''))
</script>

<template>
  <!-- 1. Pending 12-Event Branch Modal (with V3 event illustration) -->
  <div v-if="save.pendingEvent && evDef" class="v4-modal-backdrop">
    <div class="v4-modal">
      <div class="v4-modal-head">
        <span class="v4-pill v4-pill-gold">修行奇遇</span>
        <h2 class="v4-title" style="font-size: 18px">{{ evDef.name }}</h2>
      </div>
      <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 12px">
        <div class="ev-intro-row">
          <img v-if="evArtSrc" :src="evArtSrc" :alt="evDef.name" class="ev-art-thumb" />
          <p style="margin: 0; color: var(--text); flex: 1">{{ evDef.intro }}</p>
        </div>

        <div v-if="save.pendingEvent.stage > 0 && !save.pendingEvent.awaitingRiskConfirm" class="v4-panel">
          <div style="color: var(--gold-bright); font-weight: 700; margin-bottom: 8px">
            第 {{ save.pendingEvent.stage }} 阵准备就绪（关间可先调整配置）
          </div>
          <div style="display: flex; gap: 8px">
            <button
              type="button"
              class="v4-btn"
              style="flex: 1"
              @click="emit('open-cultivation')"
            >
              调整配置
            </button>
            <button
              type="button"
              class="v4-btn v4-btn-primary"
              style="flex: 1.4"
              @click="emit('event-choice', (save.pendingEvent.chosenIndex ?? 0) as 0 | 1, true)"
            >
              继续迎战
            </button>
          </div>
        </div>

        <div v-else-if="save.pendingEvent.awaitingRiskConfirm" class="v4-panel" style="border-color: var(--danger)">
          <div style="display: flex; align-items: center; gap: 6px; color: var(--danger); font-weight: 700; margin-bottom: 6px">
            <SvgIcon name="danger" :size="18" />
            <span>生死风险二次确认</span>
          </div>
          <p style="margin: 0 0 10px; font-size: 13px; color: var(--text)">
            此奇遇分支为致死战斗，战败将进入三世轮回。确认接受挑战吗？
          </p>
          <div style="display: flex; gap: 8px">
            <button type="button" class="v4-btn" style="flex: 1" @click="emit('event-choice', 1, false)">放弃离开</button>
            <button
              type="button"
              class="v4-btn v4-btn-danger"
              style="flex: 1"
              @click="emit('event-choice', (save.pendingEvent.chosenIndex ?? 0) as 0 | 1, true)"
            >
              确认生死一战
            </button>
          </div>
        </div>

        <div v-else style="display: flex; flex-direction: column; gap: 8px">
          <button
            v-for="(ch, idx) in evDef.choices"
            :key="ch.label"
            type="button"
            class="v4-panel"
            style="text-align: left; cursor: pointer; width: 100%"
            :style="ch.isLethal ? { borderColor: 'var(--danger)' } : {}"
            @click="emit('event-choice', idx as 0 | 1, false)"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px">
              <strong style="color: var(--gold-bright)">{{ ch.label }}</strong>
              <span v-if="ch.isLethal" class="v4-pill v4-pill-danger">有死亡风险</span>
            </div>
            <div style="font-size: 13px; color: var(--text-sub)">{{ ch.resultText }}</div>
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- 2. Pending Picker Modal (Slot Replace / First Treasure / Pick New Aux / Free Respec) -->
  <div v-else-if="save.pendingPicker" class="v4-modal-backdrop">
    <div class="v4-modal">
      <div class="v4-modal-head">
        <h2 class="v4-title" style="font-size: 17px">{{ save.pendingPicker.title }}</h2>
      </div>
      <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 8px">
        <template v-if="save.pendingPicker.kind === 'replace_slot'">
          <div class="ev-intro-row">
            <img
              v-if="getOpportunityArtUrl(save.pendingPicker.incomingOpp?.name)"
              :src="getOpportunityArtUrl(save.pendingPicker.incomingOpp?.name)"
              :alt="save.pendingPicker.incomingOpp?.name"
              class="picker-thumb"
            />
            <p style="margin: 0; font-size: 13px; color: var(--text-sub)">
              新机缘：{{ save.pendingPicker.incomingOpp?.name }}（{{ save.pendingPicker.incomingOpp?.quality }}）
            </p>
          </div>
          <button
            v-for="opt in save.pendingPicker.options"
            :key="opt"
            type="button"
            class="v4-btn v4-btn-primary"
            style="width: 100%"
            @click="emit('picker-select', opt)"
          >
            替换「{{ opt }}」
          </button>
          <button type="button" class="v4-btn" style="width: 100%" @click="emit('picker-select', null)">
            保留原槽位（放弃新机缘）
          </button>
        </template>

        <template v-else-if="save.pendingPicker.kind === 'pick_free_respec'">
          <button
            v-for="cid in save.pendingPicker.options"
            :key="cid"
            type="button"
            class="v4-btn"
            style="width: 100%; justify-content: space-between"
            @click="emit('open-free-respec', cid)"
          >
            <span class="picker-card-inline">
              <img :src="getCardArtUrl(cid, CARD_BY_ID[cid]?.artPath)" alt="" class="picker-mini-thumb" />
              <span>{{ CARD_BY_ID[cid]?.name }}</span>
            </span>
            <span style="color: var(--gold)">前往免费重修</span>
          </button>
          <button type="button" class="v4-btn" style="width: 100%" @click="emit('picker-select', null)">暂不重修</button>
        </template>

        <template v-else>
          <button
            v-for="cid in save.pendingPicker.options"
            :key="cid"
            type="button"
            class="v4-panel picker-card-btn"
            @click="emit('picker-select', cid)"
          >
            <img :src="getCardArtUrl(cid, CARD_BY_ID[cid]?.artPath)" :alt="CARD_BY_ID[cid]?.name" class="picker-thumb" />
            <div style="flex: 1; min-width: 0">
              <div style="display: flex; justify-content: space-between; margin-bottom: 4px; gap: 6px">
                <strong style="color: var(--gold-bright)">{{ CARD_BY_ID[cid]?.name }}</strong>
                <span class="v4-pill">{{ CARD_BY_ID[cid]?.roleTag }}</span>
              </div>
              <div style="font-size: 12px; color: var(--text-sub)">{{ CARD_BY_ID[cid]?.baseSummary }}</div>
            </div>
          </button>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ev-intro-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ev-art-thumb {
  width: 68px;
  height: 68px;
  border-radius: 6px;
  object-fit: cover;
  border: 1.5px solid var(--gold);
  flex-shrink: 0;
}

.picker-card-btn {
  width: 100%;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
}

.picker-thumb {
  width: 48px;
  height: 48px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid var(--gold);
  flex-shrink: 0;
}

.picker-card-inline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.picker-mini-thumb {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  object-fit: cover;
  border: 1px solid var(--border);
}
</style>
