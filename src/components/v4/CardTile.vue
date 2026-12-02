<script setup lang="ts">
import { computed } from 'vue'
import { CARD_BY_ID, getCardDisplayName } from '../../data/cards'
import {
  getCardArtUrl,
  getCardBackUrl,
  getInterfaceAssetUrl,
  getRareElementIconUrl,
  getRarityFrameUrl,
} from '../../data/v3-assets'
import { EVOLUTION_TIER_KEYS, GRADE_NAMES } from '../../engine/types'
import type { CardElement, OwnedCardState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  cardId: string
  owned?: OwnedCardState | null
  overrideElement?: CardElement
  selectedOrder?: number // 1-based when selected in battle
  isNatal?: boolean
  isEnabled?: boolean
  canUpgrade?: boolean
  canBreakthrough?: boolean
  isEroded?: boolean
  isLocked?: boolean
  isMirror?: boolean
  isFreePlay?: boolean
  isRefined?: boolean
  compact?: boolean
  cardBack?: string | null
}>()

const emit = defineEmits<{
  (e: 'click'): void
  (e: 'inspect'): void
}>()

const def = computed(() => CARD_BY_ID[props.cardId])
const grade = computed(() => props.owned?.grade ?? 0)
const level = computed(() => props.owned?.level ?? 1)
const displayName = computed(() => getCardDisplayName(props.cardId, grade.value, props.owned?.customName))
const el = computed<CardElement>(() => props.overrideElement ?? def.value?.element ?? '无')

const cardArtSrc = computed(() => getCardArtUrl(props.cardId, def.value?.artPath))
const frameSrc = computed(() => getRarityFrameUrl(grade.value))
const selectedFrameSrc = getInterfaceAssetUrl('selected')
const corruptionIconSrc = getInterfaceAssetUrl('corruption')
const lockIconSrc = getInterfaceAssetUrl('lock')
const mirrorBackSrc = computed(() => (props.cardBack === '仙缘照影' ? getCardBackUrl('仙缘照影') : ''))
const rareElIconSrc = computed(() => getRareElementIconUrl(el.value))

const elColorMap: Record<CardElement, string> = {
  金: 'var(--el-metal)',
  木: 'var(--el-wood)',
  水: 'var(--el-water)',
  火: 'var(--el-fire)',
  土: 'var(--el-earth)',
  雷: 'var(--el-thunder)',
  风: 'var(--el-wind)',
  阴: 'var(--el-yin)',
  阳: 'var(--el-yang)',
  时: 'var(--el-time)',
  无: 'var(--el-none)',
}

const elIconName = computed(() => `el-${el.value}` as `el-${CardElement}`)
</script>

<template>
  <div
    class="v4-card-tile"
    :class="[
      `grade-border-${grade}`,
      {
        selected: (selectedOrder ?? 0) > 0,
        unowned: !owned,
        eroded: isEroded,
        locked: isLocked,
        compact: compact,
        'destiny-cardback': cardBack === '仙缘照影',
      },
    ]"
    :data-card-back="cardBack || 'default'"
    role="button"
    tabindex="0"
    @click="emit('click')"
    @keydown.enter.prevent="emit('click')"
  >
    <!-- Top Card Art (V3 standalone illustration) -->
    <div class="tile-art-wrap">
      <img :src="cardArtSrc" :alt="displayName" class="tile-art" loading="lazy" />
      <div class="tile-art-fade" />

      <!-- Element badge top-left -->
      <span v-if="el !== '无'" class="tile-el-badge" :style="{ color: elColorMap[el], borderColor: elColorMap[el] }">
        <img v-if="rareElIconSrc" :src="rareElIconSrc" alt="" class="tile-inline-icon" />
        <SvgIcon v-else :name="elIconName" :size="12" />
        <span>{{ el }}</span>
      </span>

      <!-- Level badge top-right -->
      <span v-if="owned" class="tile-lv-badge v4-num">Lv.{{ level }}</span>
      <span v-else class="tile-lv-badge unowned-tag">
        <img :src="lockIconSrc" alt="" class="tile-inline-icon" />未获
      </span>

      <!-- Selected checkmark + order number -->
      <span v-if="(selectedOrder ?? 0) > 0" class="tile-sel-order v4-num" aria-label="已选中">
        <SvgIcon name="check" :size="11" />
        <span>{{ selectedOrder }}</span>
      </span>

      <!-- Status icons overlay bottom of art -->
      <div class="tile-status-row">
        <span v-if="isNatal" class="st-chip st-natal"><SvgIcon name="natal" :size="10" />本命</span>
        <span v-if="isMirror" class="st-chip st-mirror"><SvgIcon name="mirror" :size="10" />镜像</span>
        <span v-if="isFreePlay" class="st-chip st-free"><SvgIcon name="free" :size="10" />免费</span>
        <span v-if="isEroded" class="st-chip st-erode">
          <img :src="corruptionIconSrc" alt="" class="tile-inline-icon" />侵蚀
        </span>
        <span v-if="isLocked" class="st-chip st-lock">
          <img :src="lockIconSrc" alt="" class="tile-inline-icon" />封禁
        </span>
        <span v-if="isRefined" class="st-chip st-refine">炼法</span>
        <span v-if="canBreakthrough" class="st-chip st-bt"><SvgIcon name="breakthrough" :size="10" />可破</span>
        <span v-else-if="canUpgrade" class="st-chip st-up"><SvgIcon name="upgrade" :size="10" />可升</span>
        <span v-if="isEnabled && !selectedOrder" class="st-chip st-on"><SvgIcon name="check" :size="10" />启用</span>
      </div>
    </div>

    <!-- Bottom Card Info (dynamically rendered by game) -->
    <div
      class="tile-body"
      :style="mirrorBackSrc ? { '--mirror-tex': `url('${mirrorBackSrc}')` } : undefined"
    >
      <div class="tile-name-row">
        <span class="tile-name">{{ displayName }}</span>
      </div>
      <div class="tile-meta-row">
        <span class="tile-grade" :style="{ color: `var(--grade-${grade})` }">{{ GRADE_NAMES[grade] }}</span>
        <span class="tile-role">{{ def?.roleTag.split('·')[1]?.trim() || def?.roleTag }}</span>
      </div>
      <!-- 5 Evolution Runes -->
      <div class="tile-runes">
        <span
          v-for="(tk, idx) in EVOLUTION_TIER_KEYS"
          :key="tk"
          class="rune-dot"
          :class="{ lit: owned && owned.grade >= idx + 2 && Boolean(owned.evolutions[tk]) }"
        >
          {{ owned?.evolutions[tk] ?? '' }}
        </span>
      </div>
    </div>

    <!-- V3 7-Grade Transparent Card Frame Overlay -->
    <img :src="frameSrc" alt="" class="tile-frame-overlay" aria-hidden="true" />
    <!-- V3 Selected Outline Overlay -->
    <img
      v-if="(selectedOrder ?? 0) > 0"
      :src="selectedFrameSrc"
      alt=""
      class="tile-selected-overlay"
      aria-hidden="true"
    />

    <!-- Explicit inspect trigger in battle (44x44 touch target with sleek inner pill) -->
    <button
      v-if="!compact"
      type="button"
      class="tile-inspect-btn"
      title="查看详情"
      aria-label="查看详情"
      @click.stop="emit('inspect')"
    >
      <span class="inspect-pill">详</span>
    </button>
  </div>
</template>

<style scoped>
.v4-card-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  aspect-ratio: 3 / 4;
  width: 100%;
  background: linear-gradient(180deg, #172032 0%, #0E1522 100%);
  border: 1px solid var(--border-soft);
  border-radius: 6px;
  overflow: hidden;
  cursor: pointer;
  transition: box-shadow 0.15s ease, transform 0.12s ease;
}

.v4-card-tile.selected {
  box-shadow: 0 0 0 1.5px rgba(255, 226, 161, 0.9), 0 0 16px rgba(232, 196, 123, 0.65) !important;
  transform: translateY(-2px);
}

.v4-card-tile.unowned {
  filter: grayscale(0.85) brightness(0.72);
}

.v4-card-tile.eroded {
  box-shadow: inset 0 0 14px rgba(230, 107, 101, 0.65);
}

.v4-card-tile.locked {
  opacity: 0.55;
}

.tile-frame-overlay,
.tile-selected-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
  z-index: 4;
}

.tile-selected-overlay {
  z-index: 5;
  filter: drop-shadow(0 0 6px rgba(255, 226, 161, 0.75));
}

.tile-art-wrap {
  position: relative;
  flex: 0 0 54%;
  width: 100%;
  overflow: hidden;
  background: #090E17;
}

.tile-art {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.tile-art-fade {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(11, 16, 25, 0.22) 0%, transparent 45%, rgba(14, 21, 34, 0.94) 100%);
}

.tile-inline-icon {
  width: 12px;
  height: 12px;
  object-fit: contain;
  display: inline-block;
  flex-shrink: 0;
}

.tile-el-badge {
  position: absolute;
  top: 5px;
  left: 5px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(11, 16, 25, 0.86);
  border: 1px solid currentColor;
  line-height: 1.2;
}

.tile-lv-badge {
  position: absolute;
  top: 5px;
  right: 5px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(11, 16, 25, 0.86);
  color: var(--gold-bright);
  border: 1px solid var(--border-soft);
}

.tile-lv-badge.unowned-tag {
  color: var(--text-sub);
}

.tile-sel-order {
  position: absolute;
  top: 25px;
  right: 5px;
  z-index: 6;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--gold-bright);
  color: #161006;
  font-size: 11px;
  font-weight: 800;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.65);
}

.tile-status-row {
  position: absolute;
  left: 5px;
  right: 5px;
  bottom: 3px;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}

.st-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.15;
}
.st-natal { background: rgba(232, 196, 123, 0.92); color: #1A1205; }
.st-mirror { background: rgba(101, 174, 227, 0.9); color: #071420; }
.st-free { background: rgba(111, 214, 200, 0.9); color: #061C19; }
.st-erode { background: rgba(180, 40, 40, 0.94); color: #FFE1DF; }
.st-lock { background: rgba(60, 65, 78, 0.95); color: #E2E6EE; }
.st-refine { background: rgba(244, 162, 97, 0.9); color: #1F0F04; }
.st-bt { background: rgba(255, 226, 161, 0.94); color: #1F1504; }
.st-up { background: rgba(121, 198, 154, 0.92); color: #091E12; }
.st-on { background: rgba(45, 78, 60, 0.92); color: #B4ECCB; }

.tile-body {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 4px 7px 6px;
  gap: 2px;
  z-index: 2;
}

.tile-name {
  font-family: var(--font-serif);
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
}

.tile-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  font-size: 11px;
}

.tile-grade {
  font-weight: 700;
}

.tile-role {
  color: var(--text-sub);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tile-runes {
  display: flex;
  gap: 2px;
  justify-content: flex-start;
  padding-right: 24px;
  margin-top: 1px;
}

.rune-dot {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid rgba(121, 97, 58, 0.45);
  background: rgba(11, 16, 25, 0.65);
  color: var(--gold-bright);
  font-size: 9px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.rune-dot.lit {
  border-color: var(--gold);
  background: rgba(121, 97, 58, 0.45);
}

.tile-inspect-btn {
  position: absolute;
  right: 0;
  bottom: 0;
  z-index: 6;
  width: 44px;
  height: 44px;
  border: none;
  background: transparent;
  cursor: pointer;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 0 5px 5px 0;
}

.inspect-pill {
  width: 22px;
  height: 19px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: rgba(11, 16, 25, 0.9);
  color: var(--gold-bright);
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* WF-009: 仙缘照影 destiny card back/frame shimmer (purely cosmetic) */
.v4-card-tile.destiny-cardback {
  box-shadow: inset 0 0 0 1px rgba(176, 232, 232, 0.55), 0 0 12px rgba(232, 196, 123, 0.28);
}

.v4-card-tile.destiny-cardback .tile-body::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: var(--mirror-tex);
  background-size: cover;
  background-position: center;
  opacity: 0.16;
  pointer-events: none;
  z-index: -1;
}

@media (max-height: 640px) {
  .v4-card-tile {
    aspect-ratio: 3 / 3.05;
  }
  .tile-art-wrap {
    flex: 0 0 46%;
  }
  .tile-body {
    padding: 3px 6px 4px;
    gap: 1px;
  }
  .tile-name {
    font-size: 12px;
  }
  .tile-meta-row {
    padding-right: 24px;
  }
  .tile-runes {
    display: none;
  }
}
</style>
