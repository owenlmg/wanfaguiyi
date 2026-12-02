<script setup lang="ts">
import { computed, ref } from 'vue'
import { CARDS_48 } from '../../data/cards'
import { getSceneBgUrl } from '../../data/v3-assets'
import { canBreakthroughCard, getActivePreset, getCardLevelCapForGrade } from '../../engine/progression'
import { FIVE_ELEMENTS, GRADE_NAMES, RARE_ELEMENTS } from '../../engine/types'
import type { CardCategory, CardElement, PlayerSaveState } from '../../engine/types'
import CardTile from './CardTile.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'open-card', cardId: string): void
}>()

const activeCat = ref<'all' | CardCategory>('all')
const filterGrade = ref<'all' | number>('all')
const filterEl = ref<'all' | CardElement>('all')
const filterStatus = ref<'all' | 'owned' | 'unowned' | 'enabled' | 'natal' | 'cultivatable'>('all')

const activePreset = computed(() => getActivePreset(props.save))
const ownedCount = computed(() => Object.keys(props.save.ownedCards).length)
const libBgStyle = {
  backgroundImage: `linear-gradient(180deg, rgba(10, 15, 25, 0.72), rgba(8, 12, 22, 0.92)), url('${getSceneBgUrl('inventory')}')`,
}

const categories: { id: 'all' | CardCategory; label: string; count: number }[] = [
  { id: 'all', label: '全部', count: 48 },
  { id: 'auxiliary', label: '辅助', count: 30 },
  { id: 'manual', label: '功法', count: 5 },
  { id: 'equipment', label: '装备', count: 5 },
  { id: 'move', label: '招式', count: 3 },
  { id: 'treasure', label: '法宝', count: 5 },
]

function isCardBreakable(cardId: string): boolean {
  return canBreakthroughCard(props.save, cardId).can
}

function isCardUpgradeable(cardId: string): boolean {
  const c = props.save.ownedCards[cardId]
  if (!c) return false
  return c.level < getCardLevelCapForGrade(c.grade) && props.save.spiritStones >= 100
}

const filteredCards = computed(() =>
  CARDS_48.filter(c => {
    if (activeCat.value !== 'all' && c.category !== activeCat.value) return false
    const owned = props.save.ownedCards[c.id]
    if (filterGrade.value !== 'all' && (!owned || owned.grade !== filterGrade.value)) return false
    if (filterEl.value !== 'all' && c.element !== filterEl.value) return false
    if (filterStatus.value === 'owned' && !owned) return false
    if (filterStatus.value === 'unowned' && owned) return false
    if (filterStatus.value === 'enabled' && !activePreset.value.enabledAuxIds.includes(c.id)) return false
    if (
      filterStatus.value === 'natal' &&
      !(activePreset.value.natalAuxIds.includes(c.id) || activePreset.value.natalTreasureId === c.id)
    ) {
      return false
    }
    if (filterStatus.value === 'cultivatable' && !(isCardBreakable(c.id) || isCardUpgradeable(c.id))) return false
    return true
  }),
)
</script>

<template>
  <div class="v4-page-scroll lib-page" :style="libBgStyle">
    <div class="v4-panel lib-head">
      <div class="lh-top">
        <div>
          <h2 class="v4-title" style="font-size: 20px">纳戒</h2>
          <div style="font-size: 12px; color: var(--text-sub)">纳万法于一戒，随身修行</div>
        </div>
        <div class="lh-progress v4-num">已收录 {{ ownedCount }} / 48</div>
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

      <!-- Filter controls -->
      <div class="filter-row">
        <select v-model="filterGrade" class="v4-select" aria-label="按品阶筛选">
          <option value="all">全部品阶</option>
          <option v-for="(g, i) in GRADE_NAMES" :key="g" :value="i">{{ g }}</option>
        </select>

        <select v-model="filterEl" class="v4-select" aria-label="按属性筛选">
          <option value="all">全部属性</option>
          <option v-for="el in [...FIVE_ELEMENTS, ...RARE_ELEMENTS]" :key="el" :value="el">{{ el }}属性</option>
        </select>

        <select v-model="filterStatus" class="v4-select" aria-label="按状态筛选">
          <option value="all">全部状态</option>
          <option value="owned">已拥有</option>
          <option value="unowned">未获得</option>
          <option value="enabled">牌池已启用</option>
          <option value="natal">本命灵牌</option>
          <option value="cultivatable">可升级/可突破</option>
        </select>
      </div>
    </div>

    <!-- 3-Column Card Grid (strictly 3 columns per V4 UI spec!) -->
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
  flex-wrap: wrap;
  gap: 6px;
}

.cat-tab {
  min-height: 44px;
  min-width: 44px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-soft);
  background: rgba(11, 16, 25, 0.72);
  color: var(--text-sub);
  font-size: 12px;
  cursor: pointer;
}

.cat-tab.active {
  border-color: var(--gold-bright);
  background: rgba(121, 97, 58, 0.35);
  color: var(--gold-bright);
  font-weight: 700;
}

.filter-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.v4-select {
  min-height: 38px;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid var(--border-soft);
  background: var(--bg);
  color: var(--text);
  font-size: 12px;
}

.lib-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.empty-hint {
  text-align: center;
  color: var(--text-sub);
  padding: 24px 12px;
}
</style>
