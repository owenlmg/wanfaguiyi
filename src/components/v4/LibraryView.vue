<script setup lang="ts">
import { computed, ref } from 'vue'
import { CARDS_48 } from '../../data/cards'
import { getSceneBgUrl } from '../../data/v3-assets'
import { canBreakthroughCard, getActivePreset, getCardLevelCapForGrade } from '../../engine/progression'
import { FIVE_ELEMENTS, GRADE_NAMES, RARE_ELEMENTS } from '../../engine/types'
import type { CardCategory, CardElement, PlayerSaveState } from '../../engine/types'
import CardTile from './CardTile.vue'
import SvgIcon from './SvgIcon.vue'
import V4FilterSheet from './V4FilterSheet.vue'
import type { FilterGroup } from './V4FilterSheet.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'open-card', cardId: string): void
}>()

const activeCat = ref<'all' | CardCategory>('all')
const filterGrade = ref<'all' | number>('all')
const filterEl = ref<'all' | CardElement>('all')
const filterStatus = ref<'all' | 'enabled' | 'natal' | 'cultivatable'>('all')
const showFilterSheet = ref(false)
const scrollRef = ref<HTMLElement | null>(null)
let savedScrollTop = 0

const activePreset = computed(() => getActivePreset(props.save))
const ownedCardDefs = computed(() => CARDS_48.filter(c => Boolean(props.save.ownedCards[c.id])))
const ownedCount = computed(() => ownedCardDefs.value.length)
const libBgStyle = {
  backgroundImage: `linear-gradient(180deg, rgba(10, 15, 25, 0.72), rgba(8, 12, 22, 0.92)), url('${getSceneBgUrl('inventory')}')`,
}

const categories = computed<{ id: 'all' | CardCategory; label: string; count: number }[]>(() => {
  const list = ownedCardDefs.value
  return [
    { id: 'all', label: '全部', count: list.length },
    { id: 'auxiliary', label: '辅助', count: list.filter(c => c.category === 'auxiliary').length },
    { id: 'manual', label: '功法', count: list.filter(c => c.category === 'manual').length },
    { id: 'equipment', label: '装备', count: list.filter(c => c.category === 'equipment').length },
    { id: 'move', label: '招式', count: list.filter(c => c.category === 'move').length },
    { id: 'treasure', label: '法宝', count: list.filter(c => c.category === 'treasure').length },
  ]
})

function isCardBreakable(cardId: string): boolean {
  return canBreakthroughCard(props.save, cardId).can
}

function isCardUpgradeable(cardId: string): boolean {
  const c = props.save.ownedCards[cardId]
  if (!c) return false
  return c.level < getCardLevelCapForGrade(c.grade) && props.save.spiritStones >= 100
}

function matchFilters(
  gradeVal: string | number,
  elVal: string | number,
  statusVal: string | number,
) {
  return ownedCardDefs.value.filter(c => {
    if (activeCat.value !== 'all' && c.category !== activeCat.value) return false
    const owned = props.save.ownedCards[c.id]
    if (!owned) return false
    if (gradeVal !== 'all' && owned.grade !== Number(gradeVal)) return false
    if (elVal !== 'all' && c.element !== elVal) return false
    if (statusVal === 'enabled' && !activePreset.value.enabledAuxIds.includes(c.id)) return false
    if (
      statusVal === 'natal' &&
      !(activePreset.value.natalAuxIds.includes(c.id) || activePreset.value.natalTreasureId === c.id)
    ) {
      return false
    }
    if (statusVal === 'cultivatable' && !(isCardBreakable(c.id) || isCardUpgradeable(c.id))) return false
    return true
  })
}

const filteredCards = computed(() =>
  matchFilters(filterGrade.value, filterEl.value, filterStatus.value),
)

const filterDefaults = { grade: 'all', el: 'all', status: 'all' } as const
const currentFilterModel = computed<Record<string, string | number>>(() => ({
  grade: filterGrade.value,
  el: filterEl.value,
  status: filterStatus.value,
}))

const gradeColors = ['#909AA8', '#4CC983', '#4CA8F0', '#B57BFF', '#F59A45', '#F5CC62', '#FFE89E']
const filterGroups = computed<FilterGroup[]>(() => [
  {
    key: 'grade',
    label: '品阶',
    options: [
      { value: 'all', label: '全部品阶' },
      ...GRADE_NAMES.map((g, i) => ({ value: i, label: g, accent: gradeColors[i] })),
    ],
  },
  {
    key: 'el',
    label: '属性',
    options: [
      { value: 'all', label: '全部属性' },
      ...[...FIVE_ELEMENTS, ...RARE_ELEMENTS].map(el => ({ value: el, label: `${el}属性` })),
    ],
  },
  {
    key: 'status',
    label: '状态',
    options: [
      { value: 'all', label: '全部状态' },
      { value: 'enabled', label: '牌池已启用' },
      { value: 'natal', label: '本命灵牌' },
      { value: 'cultivatable', label: '可升级/可突破' },
    ],
  },
])

const statusLabelMap: Record<string, string> = {
  enabled: '牌池已启用',
  natal: '本命灵牌',
  cultivatable: '可升级/可突破',
}

const activeFilterTags = computed(() => {
  const tags: string[] = []
  if (filterGrade.value !== 'all') tags.push(GRADE_NAMES[filterGrade.value] ?? '')
  if (filterEl.value !== 'all') tags.push(`${filterEl.value}属性`)
  if (filterStatus.value !== 'all') tags.push(statusLabelMap[filterStatus.value] ?? '')
  return tags.filter(Boolean)
})

function openFilterSheet() {
  savedScrollTop = scrollRef.value?.scrollTop ?? 0
  showFilterSheet.value = true
}

function handleCancelFilter() {
  showFilterSheet.value = false
  requestAnimationFrame(() => {
    if (scrollRef.value) scrollRef.value.scrollTop = savedScrollTop
  })
}

function handleApplyFilter(next: Record<string, string | number>) {
  filterGrade.value = next.grade === 'all' ? 'all' : Number(next.grade)
  filterEl.value = (next.el as 'all' | CardElement) ?? 'all'
  filterStatus.value = (next.status as 'all' | 'enabled' | 'natal' | 'cultivatable') ?? 'all'
  showFilterSheet.value = false
}

function previewFilterCount(draft: Record<string, string | number>): number {
  return matchFilters(draft.grade ?? 'all', draft.el ?? 'all', draft.status ?? 'all').length
}

function clearFilters() {
  filterGrade.value = 'all'
  filterEl.value = 'all'
  filterStatus.value = 'all'
}
</script>

<template>
  <div ref="scrollRef" class="v4-page-scroll lib-page" :style="libBgStyle">
    <div class="v4-panel lib-head">
      <div class="lh-top">
        <div>
          <h2 class="v4-title" style="font-size: 20px">纳戒</h2>
          <div style="font-size: 12px; color: var(--text-sub)">纳万法于一戒，随身修行</div>
        </div>
        <div class="lh-progress v4-num">已拥有 {{ ownedCount }} 张</div>
      </div>

      <!-- Category tabs -->
      <div class="cat-tabs">
        <button
          v-for="cat in categories"
          :key="cat.id"
          type="button"
          class="cat-tab"
          :class="{ active: activeCat === cat.id }"
          @click="activeCat = cat.id"
        >
          {{ cat.label }}({{ cat.count }})
        </button>
      </div>

      <!-- Unified Combination Filter Entry (replaces 3 native <select> dropdowns!) -->
      <div class="filter-bar">
        <button
          type="button"
          class="filter-entry-btn"
          :class="{ active: activeFilterTags.length > 0 }"
          data-testid="library-filter-btn"
          aria-label="打开组合筛选"
          @click="openFilterSheet"
        >
          <SvgIcon name="filter" :size="14" />
          <span>筛选</span>
          <span v-if="activeFilterTags.length > 0" class="fe-count v4-num">{{ activeFilterTags.length }}</span>
        </button>

        <div class="filter-summary">
          <template v-if="activeFilterTags.length > 0">
            <span v-for="t in activeFilterTags" :key="t" class="fs-chip">{{ t }}</span>
            <button type="button" class="fs-clear" @click="clearFilters">重置</button>
          </template>
          <span v-else class="fs-hint v4-num">共 {{ filteredCards.length }} 张 · 品阶 / 属性 / 状态</span>
        </div>
      </div>
    </div>

    <!-- 3-Column Card Grid -->
    <div v-if="filteredCards.length === 0" class="v4-panel empty-hint">
      当前筛选条件下暂无符合的灵牌。
    </div>
    <div v-else class="lib-grid">
      <CardTile
        v-for="card in filteredCards"
        :key="card.id"
        :card-id="card.id"
        :owned="save.ownedCards[card.id]"
        :is-natal="activePreset.natalAuxIds.includes(card.id) || activePreset.natalTreasureId === card.id"
        :is-enabled="activePreset.enabledAuxIds.includes(card.id)"
        :can-breakthrough="isCardBreakable(card.id)"
        :can-upgrade="isCardUpgradeable(card.id)"
        :card-back="save.equippedCardBack"
        compact
        @click="emit('open-card', card.id)"
      />
    </div>

    <V4FilterSheet
      :open="showFilterSheet"
      title="纳戒筛选"
      :groups="filterGroups"
      :model-value="currentFilterModel"
      :defaults="filterDefaults"
      :preview-count-fn="previewFilterCount"
      item-unit="张"
      @apply="handleApplyFilter"
      @close="handleCancelFilter"
    />
  </div>
</template>

<style scoped>
.lib-page {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background-size: cover;
  background-position: center top;
}

.lib-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lh-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.lh-progress {
  font-size: 13px;
  color: var(--gold-bright);
  font-weight: 700;
}

.cat-tabs {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.cat-tab {
  min-height: 44px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--border-soft);
  background: rgba(11, 16, 25, 0.72);
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}

.cat-tab.active {
  border-color: var(--gold);
  background: rgba(121, 97, 58, 0.35);
  color: var(--gold-bright);
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.filter-entry-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid rgba(212, 175, 106, 0.52);
  background: linear-gradient(180deg, rgba(44, 36, 24, 0.85), rgba(18, 24, 36, 0.92));
  color: var(--gold-bright);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
}

.filter-entry-btn.active {
  border-color: var(--gold-bright);
  box-shadow: 0 0 10px rgba(232, 196, 123, 0.25);
}

.fe-count {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--gold-bright);
  color: #161005;
  font-size: 11px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.filter-summary {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.fs-chip {
  font-size: 11.5px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid rgba(212, 175, 106, 0.45);
  background: rgba(121, 97, 58, 0.28);
  color: var(--gold-bright);
}

.fs-clear {
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-size: 12px;
  text-decoration: underline;
  cursor: pointer;
  padding: 2px 4px;
}

.fs-hint {
  font-size: 12px;
  color: var(--text-sub);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lib-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.empty-hint {
  text-align: center;
  color: var(--text-sub);
  padding: 28px 14px;
}
</style>
