<script setup lang="ts">
import { computed, ref } from 'vue'
import { CARD_BY_ID } from '../../data/cards'
import { TRAIT_BY_NAME } from '../../data/enemies'
import { getSceneBgUrl, getTraitArtUrl } from '../../data/v3-assets'
import { formatCompactNumber, formatRealmLabel } from '../../engine/format'
import { getNextMainStageEncounter, getRequiredCultivation } from '../../engine/progression'
import { REALM_NAMES } from '../../engine/types'
import type { PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'
import V4SelectSheet from './V4SelectSheet.vue'
import type { SelectSheetOption } from './V4SelectSheet.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'start-next-stage'): void
  (e: 'open-cultivation'): void
  (e: 'switch-preset', presetId: number): void
  (e: 'open-endless'): void
  (e: 'open-inheritance'): void
}>()

const showTraitModal = ref(false)
const activeTraitFocus = ref<string | null>(null)
const showPresetSheet = ref(false)

const activePreset = computed(
  () => props.save.presets.find(p => p.id === props.save.activePresetId) ?? props.save.presets[0],
)
const activePresetManualName = computed(() =>
  activePreset.value ? (CARD_BY_ID[activePreset.value.manualId]?.name ?? '未知功法') : '未知功法',
)
const presetSheetOptions = computed<SelectSheetOption[]>(() =>
  props.save.presets.map(p => {
    const manualName = CARD_BY_ID[p.manualId]?.name ?? '未知功法'
    const equipName = p.useBodyAsWeapon
      ? '以身为器'
      : (p.equipmentId ? CARD_BY_ID[p.equipmentId]?.name ?? '无装备' : '无装备')
    const moveName = CARD_BY_ID[p.moveId]?.name ?? '默认招式'
    return {
      value: p.id,
      label: p.name,
      badge: manualName,
      desc: `${equipName} · ${moveName} · 牌池 ${p.enabledAuxIds.length} 张`,
    }
  }),
)

function handleSelectPreset(val: string | number) {
  const id = Number(val)
  if (!Number.isNaN(id)) emit('switch-preset', id)
}

const encounter = computed(() => getNextMainStageEncounter(props.save))
const reqCult = computed(() => getRequiredCultivation(props.save.realm, props.save.layer))
const cultPct = computed(() =>
  props.save.ascended ? 100 : Math.min(100, Math.round((props.save.cultivation / Math.max(1, reqCult.value)) * 100)),
)

const stageKindLabel = computed(() => {
  const k = encounter.value.kind
  if (k === 'tribulation') return `九重天劫 · 第 ${encounter.value.tribulationStage ?? 1} 劫`
  if (k === 'breakthrough') return '境界突破 · 死战'
  if (k === 'periodic_lethal') return '生死劫关 · 死战'
  return '普通问道'
})

const cycleBadgeText = computed(() => {
  const e = encounter.value
  if (e.kind === 'breakthrough' || e.kind === 'tribulation') {
    return e.replacesPeriodicLethal ? '替代本轮周期死战' : '突破生死考验'
  }
  if (e.kind === 'periodic_lethal') {
    return `满 ${e.lethalInterval} 胜触发死战`
  }
  return `普通胜场 ${e.normalWinsSinceLethal}/${e.lethalInterval}`
})

const nextRealmLabel = computed(() =>
  props.save.realm < 9 ? `${REALM_NAMES[props.save.realm]}一层` : '渡劫飞升',
)

function openTraitDetails(traitName?: string) {
  activeTraitFocus.value = traitName ?? null
  showTraitModal.value = true
}

const sceneStyle = {
  backgroundImage: `linear-gradient(180deg, rgba(7, 11, 19, 0.72) 0%, rgba(8, 12, 22, 0.88) 48%, rgba(8, 12, 22, 0.96) 100%), url('${getSceneBgUrl('enemy-select')}')`,
}
</script>

<template>
  <div class="stage-shell" :style="sceneStyle">
    <!-- Scrollable content area (flex: 1, NEVER covered by the docked action bar below) -->
    <div class="stage-scroll">
      <header class="stage-head">
        <div class="stage-head-row">
          <h2 class="v4-title stage-title">问道</h2>
          <span class="stage-num-pill v4-num">第 {{ encounter.stageNumber }} 关</span>
        </div>
      </header>

      <!-- Compact Cultivator Status Strip -->
      <section class="v4-panel status-strip" aria-label="修士状态">
        <div class="status-left">
          <div class="status-realm-line">
            <span class="status-realm">{{ formatRealmLabel(save.realm, save.layer, save.ascended, save.daoLevel) }}</span>
            <span v-if="!save.ascended" class="status-cult v4-num">
              {{ formatCompactNumber(save.cultivation) }}/{{ formatCompactNumber(reqCult) }}
            </span>
          </div>
          <div
            v-if="!save.ascended"
            class="status-meter"
            role="progressbar"
            :aria-valuenow="cultPct"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label="修为进度"
          >
            <i :style="{ width: `${cultPct}%` }" />
          </div>
        </div>
        <div class="status-currency v4-num">
          <span><SvgIcon name="stone" :size="14" />{{ formatCompactNumber(save.spiritStones) }}</span>
          <span><SvgIcon name="daoyuan" :size="14" />{{ save.daoYuan }}</span>
        </div>
        <div
          v-if="save.zaoHuaSlots.length || save.daoLawSlot || save.protectSlot || save.destinySlot"
          class="status-opps"
        >
          <span v-for="z in save.zaoHuaSlots" :key="z.name" class="opp-tag">{{ z.name }}({{ z.remainingBattles }})</span>
          <span v-if="save.daoLawSlot" class="opp-tag opp-law">法则·{{ save.daoLawSlot.name }}</span>
          <span v-if="save.destinySlot" class="opp-tag opp-destiny">天命·{{ save.destinySlot.name }}</span>
          <span v-if="save.protectSlot" class="opp-tag opp-protect">护命·{{ save.protectSlot.name }}</span>
        </div>
      </section>

      <!-- Single Fixed Next-Battle Card (identical compact layout for Normal & Lethal; NO enemy avatar) -->
      <article
        class="v4-panel next-battle-card"
        :class="{ 'is-lethal': encounter.isLethal }"
        data-testid="next-battle-card"
        :data-encounter-kind="encounter.kind"
        :data-enemy-id="encounter.templateId"
        :data-lethal="encounter.isLethal ? 'true' : 'false'"
      >
        <div class="nbc-top-row">
          <span class="nbc-kind-badge" :class="{ lethal: encounter.isLethal }">
            <SvgIcon v-if="encounter.isLethal" name="danger" :size="13" />
            {{ stageKindLabel }}
          </span>
          <span class="nbc-cycle-badge v4-num" :class="{ lethal: encounter.isLethal }">
            {{ cycleBadgeText }}
          </span>
        </div>

        <div class="nbc-identity">
          <div class="nbc-name-row">
            <h3 class="v4-title nbc-name">{{ encounter.name }}</h3>
            <span class="nbc-quality">{{ encounter.quality }}</span>
            <span class="nbc-realm-tag">{{ formatRealmLabel(encounter.realm, encounter.layer) }} · {{ encounter.style }}修</span>
          </div>
        </div>

        <!-- Enemy HP Preview -->
        <div class="nbc-hp-row v4-num">
          <span class="nbc-hp-lbl">气血</span>
          <div class="nbc-hp-bar"><i /></div>
          <strong class="nbc-hp-val">{{ formatCompactNumber(encounter.maxHp) }}</strong>
        </div>

        <!-- Key Traits: compact tappable pills (tap to inspect full details!) -->
        <div class="nbc-traits-row">
          <span class="nbc-traits-lbl">特性</span>
          <div v-if="encounter.traits.length > 0" class="nbc-trait-pills">
            <button
              v-for="t in encounter.traits"
              :key="t"
              type="button"
              class="nbc-trait-pill"
              @click="openTraitDetails(t)"
            >
              <img
                v-if="getTraitArtUrl(t)"
                :src="getTraitArtUrl(t)"
                :alt="t"
                class="nbc-trait-mini"
              />
              <span>{{ t }}</span>
            </button>
          </div>
          <span v-else class="nbc-no-traits">无特殊特性</span>
        </div>

        <!-- Risk Banner: Normal = concise 1 line; Lethal = unmistakable failure consequence visible BEFORE clicking -->
        <div class="nbc-risk-box" :class="{ lethal: encounter.isLethal }">
          <template v-if="encounter.isLethal">
            <div class="nbc-risk-head">
              <SvgIcon name="danger" :size="15" />
              <strong>死战 · 战败将进入轮回</strong>
            </div>
            <p class="nbc-risk-desc">
              战败将触发护命或进入三世轮回（卡牌与灵石保留），可先点左下「调整配置」备战。
              <span v-if="save.protectSlot" class="nbc-protect-note">已携护命：{{ save.protectSlot.name }}</span>
            </p>
          </template>
          <template v-else>
            <div class="nbc-risk-single">
              <strong class="risk-safe-tag">普通切磋 · 无死亡风险</strong>
              <span>战败留在本关重试，不推进死战计数</span>
            </div>
          </template>
        </div>

        <!-- Compact 1-Line Rewards Preview -->
        <div class="nbc-rewards v4-num">
          <template v-if="encounter.kind === 'breakthrough'">
            <span>胜后晋升 <b>{{ nextRealmLabel }}</b></span>
            <span>道源 <b>+3</b></span>
            <span>胜后三选一</span>
          </template>
          <template v-else-if="encounter.kind === 'tribulation'">
            <span>{{ (encounter.tribulationStage ?? 1) < 3 ? '渡劫可战间调配' : '渡劫飞升 · 道源+10' }}</span>
            <span>胜后三选一</span>
          </template>
          <template v-else>
            <span>修为 <b>+{{ formatCompactNumber(encounter.baseCultivation) }}</b></span>
            <span>灵石 <b>+{{ encounter.baseSpiritStones }}</b></span>
            <span>胜后机缘三选一</span>
          </template>
        </div>
      </article>

      <!-- Compact Active Preset Switcher (Unified Dark-Gold Sheet, ZERO native select!) + Optional Side Entries -->
      <div class="stage-aux-row">
        <button
          type="button"
          class="preset-trigger-btn"
          data-testid="preset-switch-btn"
          aria-label="切换修行方案"
          @click="showPresetSheet = true"
        >
          <span class="ptb-tag">方案</span>
          <span class="ptb-val">{{ activePreset?.name }} · {{ activePresetManualName }}</span>
          <span class="ptb-act">切换</span>
        </button>
        <button v-if="save.ascended" type="button" class="v4-btn aux-shortcut-btn" @click="emit('open-endless')">
          无尽问道({{ save.endlessHighestFloor }}层)
        </button>
        <button
          v-if="save.realm >= 2 || save.ascended || save.earlyUnlockedInheritances.length > 0"
          type="button"
          class="v4-btn aux-shortcut-btn"
          @click="emit('open-inheritance')"
        >
          传承
        </button>
      </div>

      <V4SelectSheet
        :open="showPresetSheet"
        title="切换修行方案"
        subtitle="选择本场问道所用的主功法与配置方案"
        :options="presetSheetOptions"
        :model-value="save.activePresetId"
        @update:model-value="handleSelectPreset"
        @close="showPresetSheet = false"
      />
    </div>

    <!-- Persistent Bottom Action Bar directly above bottom nav (participates in flex layout, NEVER covers content!) -->
    <footer class="stage-action-bar" aria-label="问道操作栏">
      <button type="button" class="v4-btn dock-config-btn" @click="emit('open-cultivation')">
        调整配置
      </button>
      <button
        type="button"
        class="v4-btn dock-start-btn"
        :class="encounter.isLethal ? 'is-lethal-cta' : 'v4-btn-primary'"
        @click="emit('start-next-stage')"
      >
        开始问道
      </button>
    </footer>

    <!-- On-demand Trait Detail Modal -->
    <div v-if="showTraitModal" class="v4-modal-backdrop" @click.self="showTraitModal = false">
      <div class="v4-modal trait-modal" role="dialog" aria-label="对手特性详情">
        <div class="v4-modal-head">
          <h3 class="v4-title" style="font-size: 17px">{{ encounter.name }} · 关键特性</h3>
        </div>
        <div class="v4-modal-body trait-modal-list">
          <div
            v-for="t in encounter.traits"
            :key="t"
            class="tm-item"
            :class="{ focused: activeTraitFocus === t }"
          >
            <img v-if="getTraitArtUrl(t)" :src="getTraitArtUrl(t)" :alt="t" class="tm-icon" />
            <div class="tm-copy">
              <strong class="tm-name">{{ t }}</strong>
              <p class="tm-rule">{{ TRAIT_BY_NAME[t]?.rule }}</p>
              <p v-if="TRAIT_BY_NAME[t]?.supplement" class="tm-supp">{{ TRAIT_BY_NAME[t]?.supplement }}</p>
            </div>
          </div>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn v4-btn-primary" @click="showTraitModal = false">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stage-shell {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  padding-bottom: calc(var(--nav-height) + var(--safe-bottom));
  background-color: #080C15;
  background-size: cover;
  background-position: center top;
}

.stage-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: calc(max(8px, var(--safe-top))) 12px 10px;
}

.stage-head {
  padding: 2px 56px 0;
  text-align: center;
}

.stage-head-row {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.stage-title {
  margin: 0;
  font-size: 22px;
  letter-spacing: 3px;
  color: var(--gold-bright);
  text-shadow: 0 2px 10px rgba(231, 144, 38, 0.45), 0 2px 3px rgba(0, 0, 0, 0.9);
}

.stage-num-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(16, 24, 38, 0.88);
  border: 1px solid rgba(212, 168, 96, 0.58);
  color: #FFE4A3;
}

.status-strip {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 10px;
  padding: 7px 10px;
  background: rgba(11, 17, 27, 0.88);
  border-color: rgba(164, 126, 68, 0.52);
}

.status-left {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.status-realm-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.status-realm {
  font-family: var(--font-serif);
  font-size: 14px;
  font-weight: 700;
  color: var(--gold-bright);
}

.status-cult {
  font-size: 11px;
  color: var(--text-sub);
}

.status-meter {
  height: 5px;
  border-radius: 999px;
  background: #0A0E17;
  border: 1px solid rgba(184, 147, 90, 0.5);
  overflow: hidden;
}

.status-meter i {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #9C69D4, #E3B6FF);
}

.status-currency {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: #F6DFA2;
}

.status-currency span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}

.status-opps {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-top: 3px;
  border-top: 1px solid rgba(140, 108, 60, 0.25);
}

.opp-tag {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(25, 36, 54, 0.9);
  border: 1px solid rgba(184, 147, 90, 0.42);
  color: #E9D7B2;
}

.opp-protect {
  border-color: rgba(120, 212, 166, 0.65);
  color: #B4F0CF;
}

.opp-law {
  border-color: rgba(178, 136, 240, 0.65);
  color: #DFC6FF;
}

/* Single Fixed Next-Battle Forecast Card */
.next-battle-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px 12px 10px;
  background: linear-gradient(180deg, rgba(16, 23, 36, 0.94) 0%, rgba(10, 14, 24, 0.96) 100%);
  border: 1.5px solid rgba(212, 168, 96, 0.72);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(255, 228, 160, 0.14);
}

.next-battle-card.is-lethal {
  background: linear-gradient(180deg, rgba(48, 17, 23, 0.95) 0%, rgba(16, 11, 18, 0.97) 58%, rgba(28, 12, 17, 0.96) 100%);
  border-color: rgba(232, 108, 86, 0.88);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.68), 0 0 16px rgba(214, 62, 48, 0.2);
}

.nbc-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}

.nbc-kind-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(18, 56, 40, 0.86);
  border: 1px solid rgba(114, 198, 146, 0.62);
  color: #C7F5D8;
}

.nbc-kind-badge.lethal {
  background: linear-gradient(180deg, rgba(146, 28, 30, 0.94), rgba(92, 18, 22, 0.96));
  border-color: rgba(255, 152, 122, 0.8);
  color: #FFE4DA;
}

.nbc-cycle-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(14, 20, 32, 0.86);
  border: 1px solid rgba(186, 148, 88, 0.45);
  color: #E8CFA0;
}

.nbc-cycle-badge.lethal {
  border-color: rgba(242, 142, 108, 0.72);
  color: #FFD0BA;
  background: rgba(74, 20, 22, 0.85);
}

.nbc-identity {
  display: flex;
  flex-direction: column;
}

.nbc-name-row {
  display: flex;
  align-items: baseline;
  gap: 7px;
  flex-wrap: wrap;
}

.nbc-name {
  margin: 0;
  font-size: 22px;
  line-height: 1.15;
  color: var(--gold-bright);
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.85);
}

.nbc-quality {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  color: var(--gold-bright);
  border: 1px solid rgba(212, 168, 96, 0.68);
  background: rgba(58, 42, 18, 0.6);
}

.nbc-realm-tag {
  font-size: 12px;
  color: #DDD0B8;
}

.nbc-hp-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #F5E2C4;
}

.nbc-hp-lbl {
  color: var(--text-sub);
  white-space: nowrap;
}

.nbc-hp-bar {
  flex: 1;
  height: 7px;
  border-radius: 999px;
  background: #1B0A0E;
  border: 1px solid rgba(212, 168, 96, 0.52);
  overflow: hidden;
}

.nbc-hp-bar i {
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, #982026 0%, #DF4A3A 70%, #F48358 100%);
}

.nbc-hp-val {
  color: #FFE7C2;
  white-space: nowrap;
}

/* Compact tappable trait chips (tap to inspect full descriptions in modal) */
.nbc-traits-row {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.nbc-traits-lbl {
  font-size: 12px;
  color: var(--gold);
  font-weight: 700;
  white-space: nowrap;
}

.nbc-trait-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.nbc-trait-pill {
  min-height: 44px;
  padding: 4px 10px 4px 6px;
  border-radius: 6px;
  border: 1px solid rgba(186, 146, 82, 0.56);
  background: rgba(12, 18, 30, 0.88);
  color: #FFF0D4;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.nbc-trait-mini {
  width: 20px;
  height: 20px;
  border-radius: 3px;
  object-fit: cover;
  flex-shrink: 0;
}

.nbc-no-traits {
  font-size: 12px;
  color: var(--text-sub);
}

/* Risk Banner */
.nbc-risk-box {
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  background: rgba(16, 46, 34, 0.6);
  border: 1px solid rgba(102, 186, 134, 0.48);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.nbc-risk-box.lethal {
  background: linear-gradient(180deg, rgba(118, 22, 26, 0.8), rgba(68, 14, 18, 0.88));
  border: 1.5px solid rgba(246, 114, 92, 0.88);
}

.nbc-risk-single {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: #DCE5DC;
}

.risk-safe-tag {
  color: #B4F2C9;
  white-space: nowrap;
}

.nbc-risk-head {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  color: #FFB6A6;
}

.nbc-risk-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: #F6DDD6;
}

.nbc-protect-note {
  display: inline-block;
  margin-left: 4px;
  color: #B4F2C9;
  font-weight: 700;
}

.nbc-rewards {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding-top: 6px;
  border-top: 1px solid rgba(164, 126, 68, 0.3);
  font-size: 12px;
  color: #DFD2B8;
}

.nbc-rewards b {
  color: var(--gold-bright);
}

/* Compact Preset Row & Optional Shortcuts */
.stage-aux-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.preset-trigger-btn {
  flex: 1 1 180px;
  min-width: 0;
  min-height: 44px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(186, 146, 82, 0.58);
  background: linear-gradient(180deg, rgba(22, 30, 46, 0.92), rgba(12, 18, 30, 0.94));
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  font-family: var(--font-sans);
  text-align: left;
}

.ptb-tag {
  font-size: 11px;
  font-weight: 700;
  color: var(--gold);
  flex-shrink: 0;
}

.ptb-val {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--gold-bright);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ptb-act {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid rgba(212, 175, 106, 0.5);
  background: rgba(121, 97, 58, 0.28);
  color: var(--gold-bright);
  flex-shrink: 0;
}

.aux-shortcut-btn {
  min-height: 44px;
  padding: 4px 10px;
  font-size: 12px;
}

/* Persistent Docked Action Bar directly above bottom nav (participates in flex layout!) */
.stage-action-bar {
  flex-shrink: 0;
  display: grid;
  grid-template-columns: 0.85fr 1.55fr;
  gap: 10px;
  padding: 8px 12px 9px;
  background: linear-gradient(180deg, rgba(17, 23, 35, 0.96) 0%, #090D16 100%);
  border-top: 1px solid rgba(186, 146, 82, 0.72);
  box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.58);
}

.dock-config-btn {
  min-height: 46px;
  font-size: 14px;
  font-weight: 700;
}

.dock-start-btn {
  min-height: 46px;
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 2px;
}

.dock-start-btn.is-lethal-cta {
  background: linear-gradient(180deg, #B8312B 0%, #7C181C 60%, #9E2622 100%);
  border: 1.5px solid #FFB999;
  color: #FFF4E4;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
  box-shadow: 0 4px 16px rgba(196, 46, 36, 0.45), inset 0 1px 0 rgba(255, 212, 186, 0.4);
}

/* Trait Detail Modal */
.trait-modal-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tm-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px;
  border-radius: 6px;
  background: rgba(12, 18, 30, 0.78);
  border: 1px solid var(--border-soft);
}

.tm-item.focused {
  border-color: var(--gold-bright);
  background: rgba(54, 40, 18, 0.45);
}

.tm-icon {
  width: 34px;
  height: 34px;
  border-radius: 5px;
  object-fit: cover;
  border: 1px solid rgba(186, 146, 82, 0.7);
  flex-shrink: 0;
}

.tm-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tm-name {
  font-size: 14px;
  color: var(--gold-bright);
}

.tm-rule {
  margin: 0;
  font-size: 13px;
  color: var(--text);
  line-height: 1.45;
}

.tm-supp {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-sub);
  line-height: 1.4;
}

/* Small Screen (320x568 & expanded mobile address bar) compacting without hiding CTA or lethal warning */
@media (max-height: 640px) {
  .stage-scroll {
    gap: 5px;
    padding: 4px 10px 6px;
  }
  .stage-title {
    font-size: 18px;
  }
  .status-strip {
    padding: 5px 8px;
  }
  .next-battle-card {
    gap: 5px;
    padding: 8px 10px;
  }
  .nbc-name {
    font-size: 19px;
  }
  .nbc-trait-pill {
    min-height: 44px;
    padding: 2px 8px 2px 5px;
  }
  .nbc-risk-box {
    padding: 5px 8px;
  }
  .stage-action-bar {
    padding: 6px 10px 7px;
  }
  .dock-config-btn,
  .dock-start-btn {
    min-height: 44px;
  }
}
</style>
