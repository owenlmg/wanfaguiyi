<script setup lang="ts">
import { computed } from 'vue'
import { CARD_BY_ID } from '../../data/cards'
import { ENEMY_BY_ID, TRAIT_BY_NAME } from '../../data/enemies'
import { assetUrl, formatCompactNumber, formatRealmLabel } from '../../engine/format'
import { canStartRealmBreakthrough, getActivePreset, getRequiredCultivation } from '../../engine/progression'
import type { PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'start-candidate', candidateId: string): void
  (e: 'switch-preset', presetId: number): void
  (e: 'open-breakthrough'): void
  (e: 'open-endless'): void
  (e: 'open-inheritance'): void
}>()

const btCheck = computed(() => canStartRealmBreakthrough(props.save))
const reqCult = computed(() => getRequiredCultivation(props.save.realm, props.save.layer))
const cultPct = computed(() =>
  props.save.ascended ? 100 : Math.min(100, Math.round((props.save.cultivation / Math.max(1, reqCult.value)) * 100)),
)
const activePreset = computed(() => getActivePreset(props.save))

const modeLabel = (mode: string) => {
  if (mode === 'spar') return '日常切磋'
  if (mode === 'debate') return '修士论道'
  if (mode === 'cross_realm') return '越境挑战'
  return '生死斗法'
}
</script>

<template>
  <div class="v4-page-scroll">
    <div class="sel-header-card v4-panel">
      <div class="sh-top">
        <div>
          <h2 class="v4-title" style="font-size: 20px">择敌问道</h2>
          <div class="sh-realm">
            {{ formatRealmLabel(save.realm, save.layer, save.ascended, save.daoLevel) }}
            <span v-if="!save.ascended" class="v4-num"> · 修为 {{ formatCompactNumber(save.cultivation) }} / {{ formatCompactNumber(reqCult) }} ({{ cultPct }}%)</span>
          </div>
        </div>
        <div class="sh-currencies v4-num">
          <span class="cur-item"><SvgIcon name="stone" :size="15" />{{ formatCompactNumber(save.spiritStones) }}</span>
          <span class="cur-item"><SvgIcon name="daoyuan" :size="15" />{{ save.daoYuan }}</span>
        </div>
      </div>

      <!-- Current active opportunities strip -->
      <div v-if="save.zaoHuaSlots.length > 0 || save.daoLawSlot || save.protectSlot || save.destinySlot" class="active-opp-strip">
        <span v-for="z in save.zaoHuaSlots" :key="z.name" class="v4-pill v4-pill-gold">
          {{ z.name }}({{ z.remainingBattles }}场)
        </span>
        <span v-if="save.daoLawSlot" class="v4-pill v4-pill-gold">法则·{{ save.daoLawSlot.name }}</span>
        <span v-if="save.destinySlot" class="v4-pill v4-pill-gold">天命·{{ save.destinySlot.name }}({{ save.destinySlot.remainingBattles }})</span>
        <span v-if="save.protectSlot" class="v4-pill v4-pill-safe">护命·{{ save.protectSlot.name }}</span>
      </div>
    </div>

    <!-- Breakthrough / Tribulation / Endless Entry Banners -->
    <div class="special-entries">
      <button
        v-if="btCheck.can"
        type="button"
        class="v4-btn v4-btn-primary special-banner"
        @click="emit('open-breakthrough')"
      >
        <SvgIcon name="breakthrough" :size="18" />
        <span>{{ btCheck.isTribulation ? '修为已满 · 开启九重天劫渡劫飞升' : '修为已满 · 前往境界突破试炼' }}</span>
      </button>

      <button
        v-if="save.ascended"
        type="button"
        class="v4-btn v4-btn-primary special-banner"
        @click="emit('open-endless')"
      >
        <SvgIcon name="daoart" :size="18" />
        <span>无尽问道（最高第 {{ save.endlessHighestFloor }} 层 · 安全挑战）</span>
      </button>

      <button
        v-if="save.realm >= 2 || save.ascended || save.earlyUnlockedInheritances.length > 0"
        type="button"
        class="v4-btn special-banner"
        @click="emit('open-inheritance')"
      >
        <SvgIcon name="nav-record" :size="17" />
        <span>传承挑战（获取主功法 · 法宝 · 稀有灵牌）</span>
      </button>
    </div>

    <!-- 3 Vertical Enemy Challenge Cards (NO predicted win rate! NO fixed opportunity quality!) -->
    <div class="cand-list">
      <div
        v-for="cand in save.enemyCandidates"
        :key="cand.candidateId"
        class="v4-panel cand-card"
        :class="{ lethal: cand.isLethal }"
      >
        <div class="cand-top">
          <img
            :src="assetUrl(ENEMY_BY_ID[cand.templateId]?.artPath ?? '/art/1.webp')"
            :alt="cand.name"
            class="cand-avatar"
          />
          <div class="cand-info">
            <div class="cand-name-row">
              <strong class="cand-name">{{ cand.name }}</strong>
              <span class="v4-pill v4-pill-gold">{{ cand.quality }}</span>
              <span v-if="cand.specialEncounter" class="v4-pill v4-pill-gold">{{ cand.specialEncounter }}</span>
            </div>
            <div class="cand-sub v4-num">
              <span>{{ formatRealmLabel(cand.realm, cand.layer) }}</span>
              <span>· {{ cand.style }}修</span>
              <span>· 生命 {{ formatCompactNumber(cand.maxHp) }}</span>
            </div>
            <div class="cand-risk-row">
              <span v-if="cand.isLethal" class="v4-pill v4-pill-danger">
                <SvgIcon name="danger" :size="12" />{{ modeLabel(cand.mode) }} · 战败坠入轮回
              </span>
              <span v-else class="v4-pill v4-pill-safe">
                <SvgIcon name="safe" :size="12" />{{ modeLabel(cand.mode) }} · 无死亡风险
              </span>
            </div>
          </div>
        </div>

        <div class="cand-traits">
          <span v-if="cand.traits.length === 0" class="trait-desc">无特殊能力</span>
          <div v-for="t in cand.traits" :key="t" class="trait-item">
            <span class="t-name">{{ t }}</span>
            <span class="t-rule">{{ TRAIT_BY_NAME[t]?.rule }}</span>
          </div>
        </div>

        <div class="cand-foot">
          <div class="cand-rewards v4-num">
            <span>修为 +{{ formatCompactNumber(cand.baseCultivation) }}</span>
            <span>灵石 +{{ cand.baseSpiritStones }}</span>
            <span>胜后三选一天道机缘</span>
          </div>
          <button
            type="button"
            class="v4-btn"
            :class="cand.isLethal ? 'v4-btn-danger' : 'v4-btn-primary'"
            @click="emit('start-candidate', cand.candidateId)"
          >
            迎战
          </button>
        </div>
      </div>
    </div>

    <!-- Bottom Quick Preset Switcher (5 customizable presets, ZERO school bonus!) -->
    <div class="v4-panel preset-bar">
      <div class="preset-bar-head">
        <span class="pb-label">当前修行预设：{{ activePreset.name }}（{{ CARD_BY_ID[activePreset.manualId]?.name }}）</span>
      </div>
      <div class="preset-btns">
        <button
          v-for="p in save.presets"
          :key="p.id"
          type="button"
          class="v4-btn v4-btn-sm preset-chip"
          :class="{ 'v4-btn-primary': p.id === save.activePresetId }"
          @click="emit('switch-preset', p.id)"
        >
          {{ p.name }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sel-header-card {
  margin-bottom: 10px;
}

.sh-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.sh-realm {
  font-size: 13px;
  color: var(--text-sub);
  margin-top: 2px;
}

.sh-currencies {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  font-size: 13px;
  color: var(--gold-bright);
}

.cur-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.active-opp-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--border-soft);
}

.special-entries {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}

.special-banner {
  width: 100%;
  justify-content: center;
}

.cand-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
}

.cand-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cand-card.lethal {
  border-color: rgba(230, 107, 101, 0.72);
  background: linear-gradient(180deg, rgba(46, 20, 24, 0.92) 0%, rgba(16, 18, 28, 0.96) 100%);
}

.cand-top {
  display: flex;
  gap: 10px;
  align-items: center;
}

.cand-avatar {
  width: 58px;
  height: 58px;
  border-radius: 8px;
  object-fit: cover;
  border: 1.5px solid var(--border);
  flex-shrink: 0;
}

.cand-info {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cand-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.cand-name {
  font-family: var(--font-serif);
  font-size: 17px;
  color: var(--gold-bright);
}

.cand-sub {
  font-size: 12px;
  color: var(--text-sub);
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cand-traits {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.65);
  border: 1px solid var(--border-soft);
}

.trait-item {
  font-size: 12px;
  display: flex;
  gap: 6px;
}

.t-name {
  color: var(--gold);
  font-weight: 700;
  white-space: nowrap;
}

.t-rule, .trait-desc {
  color: var(--text-sub);
  font-size: 12px;
}

.cand-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cand-rewards {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--text);
}

.preset-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pb-label {
  font-size: 13px;
  color: var(--gold);
}

.preset-btns {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}

.preset-chip {
  padding: 6px 4px;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
