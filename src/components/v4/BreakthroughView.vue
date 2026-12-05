<script setup lang="ts">
import { computed } from 'vue'
import { ENEMY_BY_ID, TRIBULATION_STAGES, getBreakthroughTrialConfig } from '../../data/enemies'
import { getEnemyArtUrl, getSceneBgUrl, getTraitArtUrl } from '../../data/v3-assets'
import { formatCompactNumber, formatRealmLabel } from '../../engine/format'
import { canStartRealmBreakthrough, getRequiredCultivation } from '../../engine/progression'
import { REALM_NAMES } from '../../engine/types'
import type { PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'start'): void
}>()

const btCheck = computed(() => canStartRealmBreakthrough(props.save))
const nextRealmName = computed(() =>
  props.save.realm < 9 ? `${REALM_NAMES[props.save.realm]}一层` : '渡劫飞升 · 无尽问道',
)
const reqCult = computed(() => getRequiredCultivation(props.save.realm, 9))
const trialSpec = computed(() => getBreakthroughTrialConfig(props.save.realm, props.save.tribulation?.stage ?? 1))
const trialTpl = computed(() => ENEMY_BY_ID[trialSpec.value.templateId])
const trialArtSrc = computed(() => getEnemyArtUrl(trialSpec.value.templateId, trialTpl.value?.artPath))
const btBgStyle = {
  backgroundImage: `linear-gradient(180deg, rgba(10, 15, 25, 0.56), rgba(8, 12, 22, 0.94)), url('${getSceneBgUrl('breakthrough')}')`,
}
</script>

<template>
  <div class="bt-page" :style="btBgStyle">
    <header class="v4-topbar">
      <h2 class="v4-title" style="font-size: 18px">{{ save.realm === 9 ? '九重天劫' : '境界突破' }}</h2>
    </header>

    <div class="v4-page-scroll no-nav bt-body">
      <div class="v4-panel bt-hero">
        <div class="bt-arrow-row">
          <div class="bt-realm-box">
            <span class="bt-lbl">当前境界</span>
            <strong>{{ formatRealmLabel(save.realm, save.layer) }}</strong>
          </div>
          <span class="bt-arrow">→</span>
          <div class="bt-realm-box next">
            <span class="bt-lbl">突破目标</span>
            <strong>{{ nextRealmName }}</strong>
          </div>
        </div>

        <div class="bt-cond-row v4-num">
          <span>突破修为要求：{{ formatCompactNumber(save.cultivation) }} / {{ formatCompactNumber(reqCult) }}</span>
          <span :style="{ color: btCheck.can ? 'var(--success)' : 'var(--danger)' }">
            {{ btCheck.can ? '已圆满' : btCheck.reason }}
          </span>
        </div>
      </div>

      <!-- 9-Heaven Tribulation 3-stage breakdown when realm === 9 -->
      <div v-if="save.realm === 9" class="v4-panel" style="display: flex; flex-direction: column; gap: 8px">
        <div class="trial-art-head">
          <img v-if="trialArtSrc" :src="trialArtSrc" alt="九重天劫" class="trial-portrait" />
          <div>
            <h3 class="v4-title" style="font-size: 16px">飞升三劫</h3>
            <div style="font-size: 12px; color: var(--text-sub); margin-top: 2px">关间重置资源，可自由换装</div>
          </div>
        </div>
        <div
          v-for="stg in TRIBULATION_STAGES"
          :key="stg.stage"
          class="tri-stage"
          :class="{
            done: (save.tribulation?.completedStages ?? 0) >= stg.stage,
            active: (save.tribulation?.stage ?? 1) === stg.stage,
          }"
        >
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px">
            <strong style="color: var(--gold-bright)">第{{ stg.stage }}场 · {{ stg.name }}</strong>
            <span class="v4-pill">
              {{ (save.tribulation?.completedStages ?? 0) >= stg.stage ? '已渡过' : (save.tribulation?.stage ?? 1) === stg.stage ? '当前劫难' : '待迎战' }}
            </span>
          </div>
          <div style="font-size: 12px; color: var(--text-sub)">{{ stg.subtitle }}</div>
          <div class="bt-trait-chips">
            <span v-for="t in stg.traits" :key="t" class="bt-trait-chip">
              <img v-if="getTraitArtUrl(t)" :src="getTraitArtUrl(t)" alt="" class="bt-trait-thumb" loading="lazy" />
              <span>{{ t }}</span>
            </span>
          </div>
        </div>
      </div>

      <!-- Standard Realm 1-8 Trial (Single source of truth from getBreakthroughTrialConfig) -->
      <div v-else class="v4-panel" style="display: flex; flex-direction: column; gap: 8px">
        <div class="trial-art-head">
          <img v-if="trialArtSrc" :src="trialArtSrc" :alt="trialSpec.name" class="trial-portrait" />
          <div style="flex: 1; min-width: 0">
            <h3 class="v4-title" style="font-size: 16px">突破试炼 · {{ trialSpec.name }}</h3>
            <p style="margin: 3px 0 0; font-size: 13px; color: var(--text-sub)">{{ trialTpl?.title }}</p>
          </div>
        </div>
        <div style="font-size: 13px" class="v4-num">
          试炼强度：{{ formatRealmLabel(trialSpec.realm, trialSpec.layer) }} · {{ trialSpec.quality }}资质 · 生命 {{ formatCompactNumber(trialSpec.hp) }}（溢出修为突破后完整保留）
        </div>
        <div class="bt-trait-chips">
          <span v-for="t in trialSpec.traits" :key="t" class="bt-trait-chip">
            <img v-if="getTraitArtUrl(t)" :src="getTraitArtUrl(t)" alt="" class="bt-trait-thumb" loading="lazy" />
            <span>{{ t }}</span>
          </span>
        </div>
      </div>

      <div class="v4-panel risk-warn">
        <div style="display: flex; align-items: center; gap: 6px; color: var(--danger); font-weight: 700; margin-bottom: 4px">
          <SvgIcon name="danger" :size="16" />
          <span>渡劫风险提示</span>
        </div>
        <p style="margin: 0; font-size: 13px; color: var(--text-sub)">
          境界突破与九重天劫属于生死考验，战败将触发护命机缘或进入三世轮回；卡牌、灵石与道源永久保留。
        </p>
      </div>
    </div>

    <footer class="v4-bottom-bar">
      <button type="button" class="v4-back-btn" style="flex: 0 0 108px" @click="emit('back')">
        <SvgIcon name="back" :size="16" />返回
      </button>
      <button
        type="button"
        class="v4-btn v4-btn-primary"
        style="flex: 1 1 auto; min-height: 46px; font-size: 16px"
        :disabled="!btCheck.can"
        @click="emit('start')"
      >
        {{ save.realm === 9 ? `迎战第 ${save.tribulation?.stage ?? 1} 劫` : '开始突破试炼' }}
      </button>
    </footer>
  </div>
</template>

<style scoped>
.bt-page {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background-size: cover;
  background-position: center top;
}

.bt-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.trial-art-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.trial-portrait {
  width: 64px;
  height: 64px;
  border-radius: 6px;
  object-fit: cover;
  border: 1.5px solid var(--gold);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.65);
  flex-shrink: 0;
}

.bt-trait-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.bt-trait-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px 2px 3px;
  border-radius: 5px;
  border: 1px solid var(--border-soft);
  background: rgba(11, 16, 25, 0.78);
  font-size: 12px;
  color: var(--gold);
}

.bt-trait-thumb {
  width: 18px;
  height: 18px;
  border-radius: 3px;
  object-fit: cover;
}

.bt-arrow-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.bt-realm-box {
  flex: 1 1 0;
  text-align: center;
  padding: 10px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.75);
  border: 1px solid var(--border-soft);
}

.bt-realm-box.next {
  border-color: var(--gold);
}

.bt-lbl {
  display: block;
  font-size: 12px;
  color: var(--text-sub);
  margin-bottom: 4px;
}

.bt-arrow {
  font-size: 20px;
  color: var(--gold-bright);
}

.bt-cond-row {
  margin-top: 10px;
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  flex-wrap: wrap;
  gap: 6px;
}

.tri-stage {
  padding: 10px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.72);
  border: 1px solid var(--border-soft);
}

.tri-stage.active {
  border-color: var(--gold-bright);
}

.tri-stage.done {
  border-color: var(--success);
  opacity: 0.78;
}

.risk-warn {
  border-color: rgba(230, 107, 101, 0.65);
}
</style>
