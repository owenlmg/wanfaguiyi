<script setup lang="ts">
import { computed, ref } from 'vue'
import { CARDS_48 } from '../../data/cards'
import { ENEMIES_44, getEndlessEnemyMaxHp } from '../../data/enemies'
import { getCardArtUrl, getEnemyArtUrl, getSceneBgUrl } from '../../data/v3-assets'
import { formatCompactNumber } from '../../engine/format'
import { getRequiredDaoExp } from '../../engine/progression'
import type { PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'start-floor', floor: number): void
}>()

const manuals = computed(() => CARDS_48.filter(c => c.category === 'manual' && Boolean(props.save.ownedCards[c.id])))
const maxSelectable = computed(() => props.save.endlessHighestFloor + 1)
const floor = ref(Math.max(1, Math.min(maxSelectable.value, props.save.endlessSelectedFloor || 1)))

const endlessBgStyle = {
  backgroundImage: `url('${getSceneBgUrl('endless')}')`,
}

const daoReq = computed(() => getRequiredDaoExp(props.save.daoLevel))
const daoPct = computed(() => Math.min(100, Math.round((props.save.daoExp / Math.max(1, daoReq.value)) * 100)))
const previewEnemy = computed(() => {
  const pool = ENEMIES_44.filter(e => e.type === '核心修士')
  const tpl = pool[(floor.value - 1) % pool.length]
  return {
    templateId: tpl.id,
    artSrc: getEnemyArtUrl(tpl.id, tpl.artPath),
    name: tpl.name,
    style: tpl.style,
    hp: getEndlessEnemyMaxHp(floor.value, tpl.hpFactor),
    isSpecial: floor.value % 10 === 0,
  }
})
</script>

<template>
  <div class="endless-screen">
    <div class="endless-bg" :style="endlessBgStyle" />
    <div class="endless-veil" />

    <header class="v4-topbar" style="position: relative; z-index: 3">
      <h2 class="v4-title" style="font-size: 18px">无尽问道</h2>
    </header>

    <div class="v4-page-scroll no-nav endless-body">
      <div class="v4-panel endless-card">
        <div class="ec-top">
          <div>
            <div style="font-size: 12px; color: var(--text-sub)">历史最高层数</div>
            <div class="v4-title v4-num" style="font-size: 28px">第 {{ save.endlessHighestFloor }} 层</div>
          </div>
          <span class="v4-pill v4-pill-safe"><SvgIcon name="safe" :size="12" />安全无死亡惩罚</span>
        </div>

        <div class="dao-level-bar">
          <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 4px">
            <span style="color: var(--gold-bright)">大道等级 Lv.{{ save.daoLevel }}</span>
            <span class="v4-num" style="color: var(--text-sub)">{{ formatCompactNumber(save.daoExp) }} / {{ formatCompactNumber(daoReq) }}</span>
          </div>
          <div class="dl-track">
            <div class="dl-fill" :style="{ width: `${daoPct}%` }" />
          </div>
          <div style="font-size: 12px; color: var(--text-sub); margin-top: 4px">
            每级+1%飞升基础P；每25级基础P额外×1.25；每10层触发特殊法则试炼（3倍大道经验）
          </div>
        </div>
      </div>

      <!-- Floor Selector & Enemy Preview (same V3 enemy portrait as battle!) -->
      <div class="v4-panel endless-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px">
          <strong style="color: var(--gold-bright)">选择挑战层数（1 ~ {{ maxSelectable }}）</strong>
          <span v-if="previewEnemy.isSpecial" class="v4-pill v4-pill-gold">十层试炼</span>
        </div>
        <div class="floor-picker">
          <button type="button" class="v4-btn v4-btn-sm" :disabled="floor <= 1" @click="floor = Math.max(1, floor - 1)">-1</button>
          <span class="floor-val v4-num">第 {{ floor }} 层</span>
          <button type="button" class="v4-btn v4-btn-sm" :disabled="floor >= maxSelectable" @click="floor = Math.min(maxSelectable, floor + 1)">+1</button>
          <button type="button" class="v4-btn v4-btn-sm" @click="floor = maxSelectable">最新层</button>
        </div>
        <div class="enemy-prev-card">
          <img :src="previewEnemy.artSrc" :alt="previewEnemy.name" class="ep-avatar" />
          <div class="enemy-prev v4-num">
            <strong>镇守者：{{ previewEnemy.name }}（{{ previewEnemy.style }}修）</strong>
            <span>生命值：{{ formatCompactNumber(previewEnemy.hp) }}</span>
          </div>
        </div>
        <button
          type="button"
          class="v4-btn v4-btn-primary"
          style="width: 100%; margin-top: 10px"
          @click="emit('start-floor', floor)"
        >
          挑战无尽第 {{ floor }} 层
        </button>
      </div>

      <!-- 5 Manuals Independent Records -->
      <div class="v4-panel endless-card">
        <h3 class="v4-title" style="font-size: 16px; margin-bottom: 8px">主功法独立问道纪录</h3>
        <div class="manual-rec-list">
          <div v-for="m in manuals" :key="m.id" class="mr-row">
            <span class="mr-left">
              <img :src="getCardArtUrl(m.id, m.artPath)" :alt="m.name" class="mr-thumb" loading="lazy" />
              <span>{{ m.name }}</span>
            </span>
            <strong class="v4-num" style="color: var(--gold-bright)">第 {{ save.endlessManualRecords[m.id] ?? 0 }} 层</strong>
          </div>
        </div>
      </div>
    </div>

    <footer class="v4-bottom-bar" style="z-index: 3">
      <button type="button" class="v4-back-btn" @click="emit('back')">
        <SvgIcon name="back" :size="16" />返回
      </button>
    </footer>
  </div>
</template>

<style scoped>
.endless-screen {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background: var(--bg);
}

.endless-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  opacity: 0.6;
  pointer-events: none;
}

.endless-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(11, 16, 25, 0.5) 0%, rgba(11, 16, 25, 0.92) 78%);
  pointer-events: none;
}

.endless-body {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.endless-card {
  background: rgba(16, 23, 38, 0.88);
}

.ec-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.dl-track {
  height: 8px;
  border-radius: 999px;
  background: #1B2536;
  overflow: hidden;
}

.dl-fill {
  height: 100%;
  background: linear-gradient(90deg, #9C7E49, #FFE2A1);
}

.floor-picker {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.floor-val {
  font-family: var(--font-serif);
  font-size: 18px;
  color: var(--gold-bright);
  font-weight: 700;
}

.enemy-prev-card {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.72);
  border: 1px solid var(--border-soft);
}

.ep-avatar {
  width: 48px;
  height: 48px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid var(--gold);
  flex-shrink: 0;
}

.enemy-prev {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 13px;
  color: var(--text-sub);
}

.enemy-prev strong {
  color: var(--gold-bright);
}

.manual-rec-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mr-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.7);
  font-size: 13px;
}

.mr-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.mr-thumb {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  object-fit: cover;
  border: 1px solid var(--border);
}
</style>
