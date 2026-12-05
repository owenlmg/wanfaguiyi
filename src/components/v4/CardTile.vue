<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue'
import { CARD_BY_ID, getCardDisplayName } from '../../data/cards'
import {
  getCardArtUrl,
  getCardBackUrl,
  getInterfaceAssetUrl,
  getRareElementIconUrl,
} from '../../data/v3-assets'
import { EVOLUTION_TIER_KEYS } from '../../engine/types'
import type { CardElement, OwnedCardState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  cardId: string
  uid?: string
  owned?: OwnedCardState | null
  overrideElement?: CardElement
  selectedOrder?: number // 1-based when selected in battle
  strikeNumber?: number // 1-based current strike index in battle (for 沧海潮生 odd/even real display)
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
  animState?: 'idle' | 'queued' | 'active' | 'dim'
  animChip?: string | null
}>()

const emit = defineEmits<{
  (e: 'click'): void
  (e: 'inspect'): void
}>()

interface CardFaceLine {
  text: string
  state?: 'normal' | 'active' | 'dim'
}

interface CardFaceInfo {
  value: string // Pure math value ONLY (e.g. '+35', '+0.34', '+10%', '×1.35') — NO text prefixes!
  tone: 'power' | 'mul' | 'util'
  lines: CardFaceLine[] // Complete meaning-broken condition lines (empty for simple cards!)
}

function fmtPct(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, '')
}

function mkLines(list: string[]): CardFaceLine[] {
  return list.filter(Boolean).map(text => ({ text, state: 'normal' }))
}

/**
 * Computes exact real top-right primary gain (pure value + icon grammar, zero prefixes)
 * and complete meaning-broken condition lines strictly from current card level, grade,
 * active battle state (e.g. 沧海潮生 odd/even strike), and production engine rules.
 */
function getCardFaceInfo(cardId: string, lv: number, grade: number, strikeNumber?: number): CardFaceInfo {
  const n = Math.max(0, lv - 1)
  switch (cardId) {
    // ---- Manuals ----
    case 'card_01': return { value: '×2.65', tone: 'mul', lines: mkLines(['单牌出招', '基础威力 ×2.75']) }
    case 'card_02': return { value: '7张', tone: 'util', lines: mkLines(['每次最多出 4 牌', '最终伤害 ×0.85']) }
    case 'card_03': return { value: '6次', tone: 'util', lines: mkLines(['以身为器', '最终伤害 ×0.60']) }
    case 'card_04': return { value: '×1.25', tone: 'mul', lines: mkLines(['5 牌出 3 牌', '装备法宝增益提升']) }
    case 'card_05': return { value: '×2.05', tone: 'mul', lines: mkLines(['基础威力 ×1.78', '触发魔修反噬']) }
    // ---- Equipment ----
    case 'card_06': return { value: `+${25 + 3 * n}`, tone: 'power', lines: [] }
    case 'card_07': return { value: `+${15 + 2 * n}`, tone: 'power', lines: mkLines([`同时倍率 +${(0.2 + 0.01 * n).toFixed(2)}`]) }
    case 'card_08': return { value: `+${30 + 3 * n}`, tone: 'power', lines: [] }
    case 'card_09': return { value: `+${10 + n}`, tone: 'power', lines: mkLines([`同时共鸣 +${(0.15 + 0.01 * n).toFixed(2)}`]) }
    case 'card_10': return { value: `+${45 + 4 * n}`, tone: 'power', lines: [] }
    // ---- Moves ----
    case 'card_11': return { value: `+${20 + 2 * n}`, tone: 'power', lines: [] }
    case 'card_12': return { value: `+${(0.25 + 0.015 * n).toFixed(2)}`, tone: 'mul', lines: [] }
    case 'card_13': return { value: `+${(0.15 + 0.01 * n).toFixed(2)}`, tone: 'util', lines: [] }
    // ---- Treasures ----
    case 'card_14': return { value: `+${20 + n}`, tone: 'util', lines: mkLines(['主动将储灵转为神通灵力']) }
    case 'card_15': return { value: `${fmtPct(20 + 0.5 * n)}%`, tone: 'util', lines: mkLines(['主动映照手牌生成镜像']) }
    case 'card_16': return { value: `-${fmtPct(10 + 0.3 * n)}%`, tone: 'util', lines: mkLines(['降低敌方普通增益效果']) }
    case 'card_17': return { value: `+${fmtPct(10 + 0.5 * n)}%`, tone: 'util', lines: mkLines(['提升已用辅助牌经验']) }
    case 'card_18': return { value: `+${fmtPct(10 + 0.2 * n)}`, tone: 'util', lines: mkLines(['每次正常出招积累时光']) }

    // ---- Auxiliary: Metal (card_19 .. card_23) ----
    case 'card_19': {
      const lines: string[] = []
      if (grade >= 1) lines.push('免受普通数值削弱')
      if (grade >= 2) lines.push('叠剑意：每层威力 +15')
      return { value: `+${35 + 3 * n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_20': {
      const piercePct = fmtPct(5 + 0.5 * n)
      const lines = grade >= 1
        ? [`穿透敌方减伤 ${piercePct}%`, '敌有盾/减伤时基础威力翻倍']
        : [`穿透敌方减伤 ${piercePct}%`]
      return { value: `+${10 + n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_21': {
      const storeP = 50 + 3 * n
      return {
        value: '+5',
        tone: 'power',
        lines: mkLines(['储存锋芒', `下次未用藏锋释放 +${storeP}`]),
      }
    }
    case 'card_22': {
      const perP = 15 + n
      const lines = grade >= 1
        ? [`每配 1 张他牌：威力 +${perP}`, '配 2 张及以上：倍率 +0.20']
        : [`每配 1 张他牌：威力 +${perP}`]
      return { value: `+${perP}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_23': {
      const pct = fmtPct(10 + 0.5 * n)
      const lines = grade >= 1
        ? ['提高当前招式原始数值', '装剑类武器再 +30%']
        : ['提高当前招式原始基础数值']
      return { value: `+${pct}%`, tone: 'util', lines: mkLines(lines) }
    }

    // ---- Auxiliary: Wood (card_24 .. card_28) ----
    case 'card_24': {
      const lines = grade >= 1
        ? ['种下 1 颗灵种（上限 3）', '后续出招：每颗威力 +10 且每招 +5']
        : ['种下 1 颗灵种（上限 3）', '后续出招：每颗威力 +10']
      return { value: `+${15 + n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_25': {
      const baseM = (0.15 + 0.01 * n).toFixed(2)
      const lines = grade >= 1
        ? ['此前每招：额外倍率 +0.10', '最后一招总倍率 +50%']
        : ['此前每完成 1 次出招', '额外倍率 +0.10']
      return { value: `+${baseM}`, tone: 'mul', lines: mkLines(lines) }
    }
    case 'card_26': {
      const lines = grade >= 1
        ? ['施 1 层缠绕（上限 5，首用 +1）', '后续每层穿透减伤 +2%']
        : ['施加 1 层缠绕（上限 5）', '后续每层穿透减伤 +2%']
      return { value: `+${10 + n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_27': {
      const perElP = 12 + n
      const lines = grade >= 1
        ? [`每种普通五行：威力 +${perElP}`, '达 3 种额外倍率 +0.30']
        : [`本次每种不同普通五行`, `触发威力 +${perElP}`]
      return { value: `+${perElP}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_28': {
      const lines = grade >= 1
        ? ['延长 1 个普通临时增益 1 轮', '普通临时增益效果 +10%']
        : ['延长 1 个普通临时增益 1 轮']
      return { value: `+${10 + n}`, tone: 'power', lines: mkLines(lines) }
    }

    // ---- Auxiliary: Water (card_29 .. card_33) ----
    case 'card_29': {
      const qiGain = 15 + Math.floor(n / 5)
      const lines = grade >= 1
        ? [`出招后灵力 +${qiGain}`, '起手灵力不足 50 再 +30%']
        : [`出招后灵力 +${qiGain}`]
      return { value: `+${10 + n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_30': {
      const pct = fmtPct(30 + 0.5 * n)
      const lines = grade >= 1
        ? [`复制他牌最高威力 ${pct}%`, '并复制最高倍率 10%']
        : [`复制他牌最高原始威力 ${pct}%`]
      return { value: `${pct}%`, tone: 'util', lines: mkLines(lines) }
    }
    case 'card_31': {
      const riseP = 30 + 2 * n
      const ebbM = (0.4 + 0.05 * Math.floor(n / 5)).toFixed(2)
      const isEven = typeof strikeNumber === 'number' && strikeNumber > 0 && strikeNumber % 2 === 0
      const hasStrikeCtx = typeof strikeNumber === 'number' && strikeNumber > 0
      const riseState: CardFaceLine['state'] = hasStrikeCtx ? (isEven ? 'dim' : 'active') : 'active'
      const ebbState: CardFaceLine['state'] = hasStrikeCtx ? (isEven ? 'active' : 'dim') : 'normal'
      return {
        value: isEven ? `+${ebbM}` : `+${riseP}`,
        tone: isEven ? 'mul' : 'power',
        lines: [
          { text: `涨潮（奇）：威力 +${riseP}`, state: riseState },
          { text: `退潮（偶）：倍率 +${ebbM}`, state: ebbState },
        ],
      }
    }
    case 'card_32': {
      const pct = fmtPct(10 + 0.3 * n)
      const lines = grade >= 1
        ? [`同出他牌原始数值 +${pct}%`, '最低级他牌额外 +15%']
        : [`同出其他牌原始数值 +${pct}%`]
      return { value: `+${pct}%`, tone: 'util', lines: mkLines(lines) }
    }
    case 'card_33': {
      const lines = grade >= 1
        ? ['共鸣时视为最优普通五行', '相生共鸣额外 +0.20']
        : ['共鸣时自动视为最优普通五行']
      return { value: `+${10 + n}`, tone: 'power', lines: mkLines(lines) }
    }

    // ---- Auxiliary: Fire (card_34 .. card_38) ----
    case 'card_34': {
      const mVal = (0.3 + 0.015 * n).toFixed(2)
      const lines: string[] = []
      if (grade >= 1) lines.push('每场首用基础倍率 +30%')
      if (grade >= 2) lines.push('叠火种：每层倍率 +0.05')
      return { value: `+${mVal}`, tone: 'mul', lines: mkLines(lines) }
    }
    case 'card_35': {
      const perFire = (0.2 + 0.01 * n).toFixed(2)
      const lines = grade >= 1
        ? [`每配 1 张他火牌：倍率 +${perFire}`, '其他木牌提供 50%']
        : [`每配 1 张其他火牌：倍率 +${perFire}`]
      return { value: `+${perFire}`, tone: 'mul', lines: mkLines(lines) }
    }
    case 'card_36': {
      const fullM = (0.8 + 0.02 * n).toFixed(2)
      const costQi = grade >= 1 ? 15 : 20
      return {
        value: `+${fullM}`,
        tone: 'mul',
        lines: mkLines([`耗 ${costQi} 灵力：倍率 +${fullM}`, '灵力不足时仅倍率 +0.15']),
      }
    }
    case 'card_37': {
      const perStep = (0.12 + 0.01 * Math.floor(n / 5)).toFixed(2)
      const lines = grade >= 1
        ? [`敌每损 10% 气血：倍率 +${perStep}`, '低于 30% 再 +0.40']
        : [`敌每损 10% 气血：倍率 +${perStep}`]
      return { value: `+${perStep}`, tone: 'mul', lines: mkLines(lines) }
    }
    case 'card_38': {
      const fVal = (1.35 + 0.005 * n).toFixed(2)
      const lines = grade >= 1
        ? ['下招终伤 -20%', '最后一招额外倍率 +0.30']
        : ['代价：下招最终伤害 -20%']
      return { value: `×${fVal}`, tone: 'mul', lines: mkLines(lines) }
    }

    // ---- Auxiliary: Earth (card_39 .. card_43) ----
    case 'card_39': {
      const lines = grade >= 1 ? ['免疫敌方普通数值削弱'] : []
      return { value: `+${40 + 3 * n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_40': {
      const lines = grade >= 1
        ? ['敌下轮新增护盾与减伤 -20%', '敌每 10% 减伤本牌威力 +10%']
        : ['敌下轮新增普通护盾', '与减伤收益 -20%']
      return { value: `+${20 + 2 * n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_41': {
      const perRound = 15 + n
      const lines = grade >= 1
        ? [`开局带 30，每招蓄 +${perRound}`, '打出时全额释放']
        : [`牌池每招蓄威力 +${perRound}`, '打出时全额释放']
      return { value: `+${perRound}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_42': {
      const resPct = 25 + 2 * Math.floor(n / 5)
      const lines = grade >= 1
        ? [`普通数值削弱降低 ${resPct}%`, '每场首用净化 1 项负面']
        : [`普通数值削弱降低 ${resPct}%`]
      return { value: `+${15 + n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_43': {
      const pct = fmtPct(15 + 0.5 * n)
      const lines = grade >= 1
        ? ['提高本次装备原始数值', '法宝战斗数值 +10%']
        : ['提高本次装备原始数值']
      return { value: `+${pct}%`, tone: 'util', lines: mkLines(lines) }
    }

    // ---- Auxiliary: Rare Elements (card_44 .. card_48) ----
    case 'card_44': {
      const critPct = 20 + Math.floor(n / 5)
      const lines = grade >= 1
        ? [`开启 ${critPct}% 暴击（×1.8）`, '未暴击叠雷意 +10% 暴击']
        : [`开启 ${critPct}% 暴击率`, '暴击伤害 ×1.8']
      return { value: `+${20 + 2 * n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_45': {
      const lines = grade >= 1
        ? ['不占普通出牌额度', '用后下轮额外抽 1 张牌']
        : ['使用不占普通出牌额度']
      return { value: `+${15 + 2 * n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_46': {
      const mPct = fmtPct(30 + 0.5 * n)
      const pLoss = grade >= 1 ? 15 : 20
      return { value: `+${mPct}%`, tone: 'mul', lines: mkLines([`主动代价：本次总威力 -${pLoss}%`]) }
    }
    case 'card_47': {
      const lines = grade >= 1
        ? ['净化 1 张已选牌负面', '全牌无负面倍率 +0.30']
        : ['净化 1 张已选牌 1 项负面']
      return { value: `+${20 + 2 * n}`, tone: 'power', lines: mkLines(lines) }
    }
    case 'card_48': {
      const pct = fmtPct(20 + 0.4 * n)
      const lines = grade >= 1
        ? [`承上招他牌原始威力 ${pct}%`, '首招承本次他牌']
        : [`继承上招他牌威力 ${pct}%`]
      return { value: `${pct}%`, tone: 'util', lines: mkLines(lines) }
    }
    default:
      return { value: '', tone: 'util', lines: CARD_BY_ID[cardId]?.baseSummary ? mkLines([CARD_BY_ID[cardId].baseSummary]) : [] }
  }
}

const def = computed(() => CARD_BY_ID[props.cardId])
const grade = computed(() => props.owned?.grade ?? 0)
const level = computed(() => props.owned?.level ?? 1)
const displayName = computed(() => getCardDisplayName(props.cardId, grade.value, props.owned?.customName))
const faceInfo = computed(() => getCardFaceInfo(props.cardId, level.value, grade.value, props.strikeNumber))
const hasLines = computed(() => !props.compact && faceInfo.value.lines.length > 0)
const el = computed<CardElement>(() => props.overrideElement ?? def.value?.element ?? '无')

// Long-press (~420ms) opens full card detail
let longPressTimer: ReturnType<typeof setTimeout> | null = null
let longPressFired = false
let pressStartX = 0
let pressStartY = 0

function clearLongPress() {
  if (longPressTimer !== null) {
    clearTimeout(longPressTimer)
    longPressTimer = null
  }
}

function onPointerDown(e: PointerEvent) {
  if (props.compact) return
  clearLongPress()
  longPressFired = false
  pressStartX = e.clientX
  pressStartY = e.clientY
  longPressTimer = setTimeout(() => {
    longPressTimer = null
    longPressFired = true
    emit('inspect')
  }, 420)
}

function onPointerMove(e: PointerEvent) {
  if (longPressTimer === null) return
  if (Math.hypot(e.clientX - pressStartX, e.clientY - pressStartY) > 10) {
    clearLongPress()
  }
}

function onCardClick() {
  if (longPressFired) {
    longPressFired = false
    return
  }
  emit('click')
}

onBeforeUnmount(clearLongPress)

const cardArtSrc = computed(() => getCardArtUrl(props.cardId, def.value?.artPath))
const corruptionIconSrc = getInterfaceAssetUrl('corruption')
const lockIconSrc = getInterfaceAssetUrl('lock')
const mirrorBackSrc = computed(() => (props.cardBack === '仙缘照影' ? getCardBackUrl('仙缘照影') : ''))
const rareElIconSrc = computed(() => getRareElementIconUrl(el.value))

const elColorMap: Record<CardElement, string> = {
  金: '#F8DA86',
  木: '#7BE89A',
  水: '#78DCFF',
  火: '#FF8D60',
  土: '#E7BD77',
  雷: '#C2A8FF',
  风: '#7FF0DC',
  阴: '#A898FF',
  阳: '#FFD870',
  时: '#92E6FF',
  无: '#C4CAD4',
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
        'has-cond-lines': hasLines,
        'is-simple-card': !hasLines && !compact,
        'destiny-cardback': cardBack === '仙缘照影',
        'anim-queued': animState === 'queued',
        'anim-active': animState === 'active',
        'anim-dim': animState === 'dim',
      },
    ]"
    :style="animState === 'active' ? { '--anim-el-color': elColorMap[el] } : undefined"
    :data-card-id="cardId"
    :data-uid="uid || undefined"
    :data-card-name="displayName"
    :data-card-grade="grade"
    :data-card-back="cardBack || 'default'"
    role="button"
    tabindex="0"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="clearLongPress"
    @pointercancel="clearLongPress"
    @pointerleave="clearLongPress"
    @contextmenu="e => { if (!compact) e.preventDefault() }"
    @click="onCardClick"
    @keydown.enter.prevent="emit('click')"
  >
    <!-- Full-Bleed Card Artwork (100% × 100%, ZERO split black bottom box!) -->
    <img :src="cardArtSrc" :alt="displayName" :data-card-art="cardId" class="tile-art" loading="lazy" />

    <!-- Subtle Local Corner Vignettes ONLY behind Top-Left Element & Top-Right Number (NO pills/boxes!) -->
    <div class="tile-top-vignette" aria-hidden="true" />

    <!-- Top-Left: Compact Five-Element / Rare Element Sigil ONLY -->
    <span v-if="el !== '无'" class="tile-el-sigil" :style="{ color: elColorMap[el] }">
      <img v-if="rareElIconSrc" :src="rareElIconSrc" alt="" class="tile-inline-icon" />
      <SvgIcon v-else :name="elIconName" :size="11" />
      <span>{{ el }}</span>
    </span>

    <!-- Top-Right: Pure Primary Value + Shared Small Icon DIRECTLY on Art (NO prefix, NO black capsule, NO gold box!) -->
    <div v-if="faceInfo.value" class="tile-main-num v4-num" :class="`tone-${faceInfo.tone}`">
      <SvgIcon :name="faceInfo.tone" :size="12" class="tmn-icon" />
      <strong class="tmn-val">{{ faceInfo.value }}</strong>
    </div>

    <!-- Selected Order Badge placed below Top-Left Element (NEVER touches Top-Right number or bottom text!) -->
    <span v-if="(selectedOrder ?? 0) > 0 && !animChip" class="tile-sel-order v4-num" aria-label="已选中">
      <SvgIcon name="check" :size="10" />
      <span>{{ selectedOrder }}</span>
    </span>

    <!-- Popping real contribution badge during strike choreography -->
    <span v-if="animChip" class="tile-anim-chip v4-num">{{ animChip }}</span>

    <!-- Compact status chips (only rendered when statuses actually exist) -->
    <div
      v-if="isNatal || isMirror || isFreePlay || isEroded || isLocked || isRefined || canBreakthrough || canUpgrade || (isEnabled && !selectedOrder)"
      class="tile-status-row"
    >
      <span v-if="isNatal" class="st-chip st-natal"><SvgIcon name="natal" :size="9" />本命</span>
      <span v-if="isMirror" class="st-chip st-mirror"><SvgIcon name="mirror" :size="9" />镜像</span>
      <span v-if="isFreePlay" class="st-chip st-free"><SvgIcon name="free" :size="9" />免费</span>
      <span v-if="isEroded" class="st-chip st-erode">
        <img :src="corruptionIconSrc" alt="" class="tile-inline-icon" />侵蚀
      </span>
      <span v-if="isLocked" class="st-chip st-lock">
        <img :src="lockIconSrc" alt="" class="tile-inline-icon" />封禁
      </span>
      <span v-if="isRefined" class="st-chip st-refine">炼法</span>
      <span v-if="canBreakthrough" class="st-chip st-bt"><SvgIcon name="breakthrough" :size="9" />可破</span>
      <span v-else-if="canUpgrade" class="st-chip st-up"><SvgIcon name="upgrade" :size="9" />可升</span>
      <span v-if="isEnabled && !selectedOrder" class="st-chip st-on"><SvgIcon name="check" :size="9" />启用</span>
    </div>

    <!-- Adaptive Bottom Gradient Overlay: Minimal on simple cards (art reaches name!), deeper ONLY as needed for condition lines -->
    <div
      class="tile-bottom-overlay"
      :class="{ 'has-lines': hasLines, 'is-simple': !hasLines }"
      :style="mirrorBackSrc ? { '--mirror-tex': `url('${mirrorBackSrc}')` } : undefined"
    >
      <div class="tile-name-row">
        <span class="tile-name">{{ displayName }}</span>
        <span v-if="owned" class="tile-lv v4-num">Lv.{{ level }}</span>
        <span v-else class="tile-lv unowned-tag">未获</span>
      </div>

      <!-- Meaning-broken complete conditions (NO ellipsis, NO clipping; active line lit for 沧海潮生!) -->
      <div v-if="hasLines" class="tile-cond-lines">
        <div
          v-for="(ln, idx) in faceInfo.lines"
          :key="idx"
          class="tile-cond-line"
          :class="{ 'is-active': ln.state === 'active', 'is-dim': ln.state === 'dim' }"
        >
          {{ ln.text }}
        </div>
      </div>

      <!-- Compact evolution rune dots (Library view only) -->
      <div v-if="compact && owned" class="tile-runes">
        <span
          v-for="(tk, idx) in EVOLUTION_TIER_KEYS"
          :key="tk"
          class="rune-dot"
          :class="{ lit: grade >= idx + 2 }"
        >
          {{ owned.evolutions[tk] ?? '' }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.v4-card-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  width: 100%;
  height: 158px;
  min-height: 158px;
  background: #0B111C;
  border: 1.2px solid rgba(146, 158, 176, 0.56);
  border-radius: 9px;
  overflow: hidden;
  cursor: pointer;
  transition: box-shadow 0.16s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease, filter 0.16s ease, border-color 0.16s ease;
  user-select: none;
  -webkit-touch-callout: none;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.48);
}

/* 仙品 虹金细边 */
.v4-card-tile.grade-border-6 {
  border: 1.5px solid transparent;
  background-image:
    linear-gradient(#0B111C, #0B111C),
    linear-gradient(135deg, #FFF2B8 0%, #F5B84B 28%, #8DE4FF 55%, #C89BFF 78%, #FFE58F 100%);
  background-origin: border-box;
  background-clip: padding-box, border-box;
}

.v4-card-tile.compact {
  height: 122px;
  min-height: 122px;
}

.v4-card-tile:active {
  transform: scale(0.97);
}

.v4-card-tile.selected {
  border-color: #FFE08E;
  box-shadow: 0 0 0 1.5px #FFE08E, 0 0 14px rgba(248, 210, 120, 0.45), 0 6px 14px rgba(0, 0, 0, 0.6);
  transform: translateY(-4px);
  z-index: 3;
}

/* Strike Choreography States */
.v4-card-tile.anim-queued {
  transform: translateY(-2px);
  border-color: rgba(255, 224, 150, 0.58);
}

.v4-card-tile.anim-active {
  transform: translateY(-8px) scale(1.035);
  border-color: var(--anim-el-color, #FFE2A1);
  box-shadow:
    0 0 0 1.5px var(--anim-el-color, #FFE2A1),
    0 0 22px color-mix(in srgb, var(--anim-el-color, #FFE2A1) 70%, transparent),
    0 10px 20px rgba(0, 0, 0, 0.72);
  z-index: 8;
}

.v4-card-tile.anim-active .tile-main-num {
  transform: scale(1.18);
  filter: brightness(1.26) drop-shadow(0 0 10px currentColor);
}

.v4-card-tile.anim-dim {
  opacity: 0.4;
  filter: saturate(0.55) brightness(0.75);
  transform: scale(0.985);
}

.tile-anim-chip {
  position: absolute;
  left: 50%;
  top: 40%;
  transform: translate(-50%, -50%);
  z-index: 9;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(10, 14, 24, 0.94);
  border: 1px solid rgba(255, 226, 161, 0.88);
  color: #FFF4D4;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
  box-shadow: 0 0 12px rgba(232, 196, 123, 0.52), 0 4px 10px rgba(0, 0, 0, 0.8);
  animation: tile-chip-pop 0.22s cubic-bezier(0.2, 1.35, 0.4, 1) forwards;
}

@keyframes tile-chip-pop {
  0% { opacity: 0; transform: translate(-50%, -20%) scale(0.78); }
  100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}

.v4-card-tile.unowned {
  opacity: 0.52;
  filter: grayscale(0.85) brightness(0.72);
}

.v4-card-tile.eroded {
  border-color: var(--danger);
  box-shadow: inset 0 0 10px rgba(230, 107, 101, 0.35);
}

.v4-card-tile.locked {
  border-color: #6B7482;
  opacity: 0.72;
}

/* Full-Bleed Illustration Layer (fills 100% of card!) */
.tile-art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 22%;
  display: block;
  z-index: 0;
  filter: brightness(1.04) contrast(1.05) saturate(1.06);
}

/* Local dark corner vignettes ONLY in top-left & top-right so art stays bright & crisp in the center! */
.tile-top-vignette {
  position: absolute;
  inset: 0 0 auto 0;
  height: 44%;
  z-index: 1;
  pointer-events: none;
  background:
    radial-gradient(ellipse 68% 72% at 100% 0%, rgba(5, 9, 17, 0.80) 0%, rgba(5, 9, 17, 0.38) 52%, transparent 82%),
    radial-gradient(ellipse 42% 54% at 0% 0%, rgba(5, 9, 17, 0.68) 0%, rgba(5, 9, 17, 0.22) 56%, transparent 84%);
}

.tile-inline-icon {
  width: 11px;
  height: 11px;
  object-fit: contain;
  display: inline-block;
  flex-shrink: 0;
}

/* Top-Left: Compact Five-Element / Rare Element Sigil ONLY (never collides with top-right!) */
.tile-el-sigil {
  position: absolute;
  top: 4px;
  left: 5px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  text-shadow:
    0 1px 2px rgba(0, 0, 0, 0.96),
    0 0 6px rgba(0, 0, 0, 0.92),
    0 0 10px rgba(0, 0, 0, 0.72);
  pointer-events: none;
}

/* Top-Right: Pure Primary Value + Shared Small Icon DIRECTLY on Art (ZERO prefixes, ZERO pill/box!) */
.tile-main-num {
  position: absolute;
  top: 3px;
  right: 5px;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  line-height: 1;
  pointer-events: none;
  transform-origin: right top;
  transition: transform 0.16s cubic-bezier(0.2, 1.3, 0.4, 1), filter 0.16s ease;
}

.tmn-icon {
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.96)) drop-shadow(0 0 5px rgba(0, 0, 0, 0.85));
}

.tmn-val {
  font-size: 16.5px;
  font-weight: 900;
  letter-spacing: -0.03em;
  text-shadow:
    0 1px 2px rgba(0, 0, 0, 0.98),
    0 2px 6px rgba(0, 0, 0, 0.92),
    0 0 12px rgba(0, 0, 0, 0.78);
}

.tile-main-num.tone-power {
  color: #FFE28A;
}

.tile-main-num.tone-mul {
  color: #7AEBFF;
}

.tile-main-num.tone-util {
  color: #92F7C8;
}

/* Selected Order Badge sits cleanly below Top-Left Element (ZERO overlap with Top-Right or Bottom text!) */
.tile-sel-order {
  position: absolute;
  top: 22px;
  left: 4px;
  z-index: 6;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--gold-bright);
  color: #161006;
  font-size: 10.5px;
  font-weight: 800;
  line-height: 1.2;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.82);
}

.tile-status-row {
  position: absolute;
  left: 4px;
  right: 4px;
  top: 22px;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  pointer-events: none;
}

.v4-card-tile.selected .tile-status-row {
  left: 42px;
}

.st-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 9px;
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

/* Adaptive Bottom Gradient Overlay over Full Artwork */
.tile-bottom-overlay {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  padding: 18px 6px 5px;
  gap: 2px;
}

/* Simple cards (e.g. 庚金剑气, 赤炎火种): light shallow bottom gradient right behind card name — FULL ART SHINES! */
.tile-bottom-overlay.is-simple {
  padding: 20px 6px 6px;
  background: linear-gradient(
    180deg,
    rgba(6, 10, 18, 0) 0%,
    rgba(6, 10, 18, 0.56) 48%,
    rgba(6, 10, 18, 0.90) 100%
  );
}

/* Condition cards (e.g. 青木灵种, 沧海潮生, 润物无声): smoothly deepens strictly for actual text lines! */
.tile-bottom-overlay.has-lines {
  padding: 18px 5.5px 5px;
  background: linear-gradient(
    180deg,
    rgba(6, 10, 18, 0) 0%,
    rgba(6, 10, 18, 0.72) 22%,
    rgba(6, 10, 18, 0.90) 48%,
    rgba(5, 9, 17, 0.96) 100%
  );
}

.tile-name-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 3px;
}

.tile-name {
  font-family: var(--font-serif);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.15;
  color: #FFF9EC;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95), 0 0 6px rgba(0, 0, 0, 0.75);
  white-space: nowrap;
}

.tile-lv {
  font-size: 9.5px;
  font-weight: 600;
  color: rgba(196, 204, 218, 0.80);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
  flex-shrink: 0;
}

.tile-lv.unowned-tag {
  color: var(--text-muted);
}

/* Complete Meaning-Broken Condition Lines (STRICTLY NO ELLIPSIS OR CLIPPING!) */
.tile-cond-lines {
  display: flex;
  flex-direction: column;
  gap: 1.5px;
}

.tile-cond-line {
  font-size: 10px;
  font-weight: 500;
  line-height: 1.26;
  color: #E7DFD0;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.92);
  white-space: normal;
  word-break: break-word;
}

.tile-cond-line.is-active {
  color: #FFEAA4;
  font-weight: 700;
  text-shadow: 0 0 8px rgba(255, 224, 132, 0.45), 0 1px 2px rgba(0, 0, 0, 0.95);
}

.tile-cond-line.is-dim {
  color: rgba(196, 200, 210, 0.56);
}

.tile-runes {
  margin-top: 2px;
  display: flex;
  gap: 2px;
  justify-content: flex-start;
}

.rune-dot {
  width: 11px;
  height: 11px;
  border-radius: 3px;
  border: 1px solid rgba(121, 97, 58, 0.45);
  background: rgba(11, 16, 25, 0.75);
  color: var(--gold-bright);
  font-size: 9px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.rune-dot.lit {
  border-color: var(--gold);
  background: rgba(121, 97, 58, 0.52);
}

.v4-card-tile.destiny-cardback {
  box-shadow: inset 0 0 0 1px rgba(176, 232, 232, 0.55), 0 0 12px rgba(232, 196, 123, 0.28);
}

.v4-card-tile.destiny-cardback .tile-bottom-overlay::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: var(--mirror-tex);
  background-size: cover;
  background-position: center;
  opacity: 0.14;
  pointer-events: none;
  z-index: -1;
}

/* Compact 320x568 viewport: uniform height, crisp top corners with generous gap, hide muted Lv.x (stays in Details!) */
@media (max-height: 640px) {
  .v4-card-tile {
    height: 112px;
    min-height: 112px;
  }
  .v4-card-tile.compact {
    height: 102px;
    min-height: 102px;
  }
  .tile-el-sigil {
    top: 3px;
    left: 4px;
    font-size: 10px;
  }
  .tile-main-num {
    top: 2px;
    right: 4px;
    gap: 1.5px;
  }
  .tmn-val {
    font-size: 14px;
  }
  .tile-sel-order {
    top: 19px;
    left: 3px;
    padding: 0 5px;
    font-size: 9.5px;
  }
  .tile-bottom-overlay.is-simple {
    padding: 14px 4px 4px;
  }
  .tile-bottom-overlay.has-lines {
    padding: 12px 4px 4px;
    gap: 1px;
  }
  .tile-name {
    font-size: 11.5px;
  }
  .tile-lv {
    display: none;
  }
  .tile-cond-line {
    font-size: 9.2px;
    line-height: 1.2;
  }
}
</style>
