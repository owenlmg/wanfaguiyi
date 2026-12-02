<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { CARD_BY_ID, getCardDisplayName } from '../../data/cards'
import { ENEMY_BY_ID, TRAIT_BY_NAME } from '../../data/enemies'
import { OPPORTUNITY_BY_NAME } from '../../data/opportunities'
import {
  getCardArtUrl,
  getEnemyArtUrl,
  getOpportunityArtUrl,
  getRarityFrameUrl,
  getSceneBgUrl,
  getTraitArtUrl,
} from '../../data/v3-assets'
import { canActivateDaoArt, getDaoArtCost, hasAwakening, hasEvo } from '../../engine/card-helpers'
import { validateSelection } from '../../engine/combat'
import type { TreasureActiveAction } from '../../engine/combat'
import { formatCompactNumber, formatRealmLabel } from '../../engine/format'
import { getRequiredCultivation } from '../../engine/progression'
import { EVOLUTION_TIER_GRADES, EVOLUTION_TIER_KEYS, GRADE_NAMES } from '../../engine/types'
import type { BattleState, PlayerSaveState } from '../../engine/types'
import { audioManager } from '../../sound'
import CardTile from './CardTile.vue'
import SvgIcon from './SvgIcon.vue'
import V3FxPlayer from './V3FxPlayer.vue'

const props = defineProps<{
  save: PlayerSaveState
  battle: BattleState
  busy: boolean
}>()

const emit = defineEmits<{
  (e: 'strike', selectedUids: string[]): void
  (e: 'toggle-dao-art'): void
  (e: 'treasure-action', action: TreasureActiveAction): void
  (e: 'designate-wanfa', cardId: string): void
  (e: 'inspect-card', cardId: string): void
  (e: 'toggle-sanmei-burn'): void
  (e: 'toggle-demon-burn'): void
}>()

const selectedUids = ref<string[]>([])
const showTraitModal = ref<string | null>(null)
const showOppModal = ref(false)
const showWanfaModal = ref(false)
const activeTreasureModal = ref<string | null>(null)
const zoomedFixedSlot = ref<{ slotLabel: string; cardId: string; subtitle?: string } | null>(null)
const treasureFeedback = ref('')
const corruptFxKey = ref(0)
let lastCorruptRound = -1

const battleBgStyle = {
  backgroundImage: `url('${getSceneBgUrl('battle')}')`,
}

const fxDisabled = computed(
  () => !props.save.settings.particles || props.save.settings.animationSpeed === 'instant',
)

const isWanfaLawActive = computed(
  () => (props.battle.activeDaoLaw ?? props.battle.flags.currentReincarnationLaw ?? null) === '万法随心',
)

// Clear selection whenever hand refreshes, and fire non-blocking V3 corrupt FX/SFX if a hand card is eroded
watch(
  () => props.battle.round + '-' + props.battle.hand.map(h => h.uid).join(','),
  () => {
    selectedUids.value = []
    const hasEroded = props.battle.hand.some(h => h.erodedPct > 0)
    if (hasEroded && props.battle.round !== lastCorruptRound) {
      lastCorruptRound = props.battle.round
      corruptFxKey.value += 1
      audioManager.play('corrupt')
    }
  },
  { immediate: true },
)

const enemyTpl = computed(() => ENEMY_BY_ID[props.battle.enemy.templateId])
const enemyArtSrc = computed(() =>
  getEnemyArtUrl(props.battle.enemy.templateId, enemyTpl.value?.artPath ?? '/art/1.webp'),
)
const enemyHpPct = computed(() =>
  Math.max(0, Math.min(100, (props.battle.enemy.hp / Math.max(1, props.battle.enemy.maxHp)) * 100)),
)
const enemyShieldPct = computed(() =>
  Math.max(0, Math.min(100, (props.battle.enemy.shield / Math.max(1, props.battle.enemy.maxHp)) * 100)),
)
const validation = computed(() => validateSelection(props.battle, selectedUids.value))
const daoArtCost = computed(() => getDaoArtCost(props.battle))
const daoArtReady = computed(() => canActivateDaoArt(props.battle))
const daoArtName = computed(() => CARD_BY_ID[props.battle.manualId]?.manualConfig?.daoArtName ?? '神通')

const activeOpps = computed(() => {
  const list: { name: string; category: string; detail: string }[] = []
  for (const z of props.battle.activeZaoHua) {
    list.push({ name: z, category: '天地造化', detail: OPPORTUNITY_BY_NAME[z]?.ruleText ?? '' })
  }
  if (props.battle.activeDaoLaw) {
    list.push({ name: props.battle.activeDaoLaw, category: '大道法则', detail: OPPORTUNITY_BY_NAME[props.battle.activeDaoLaw]?.ruleText ?? '' })
  }
  if (props.battle.flags.currentReincarnationLaw) {
    list.push({ name: props.battle.flags.currentReincarnationLaw, category: '轮回法则', detail: OPPORTUNITY_BY_NAME[props.battle.flags.currentReincarnationLaw]?.ruleText ?? '' })
  }
  if (props.battle.activeDestiny) {
    list.push({ name: props.battle.activeDestiny, category: '天命奇缘', detail: OPPORTUNITY_BY_NAME[props.battle.activeDestiny]?.ruleText ?? '' })
  }
  if (props.battle.activeProtect) {
    list.push({ name: props.battle.activeProtect, category: '护命机缘', detail: OPPORTUNITY_BY_NAME[props.battle.activeProtect]?.ruleText ?? '' })
  }
  return list
})

// Hand layout: 5 -> 3+2 centered; 6 -> 3+3; 7..8 -> 4 cols; 9..10 -> compact scrollable grid
const handRow1 = computed(() => {
  const n = props.battle.hand.length
  if (n === 5) return props.battle.hand.slice(0, 3)
  return props.battle.hand
})
const handRow2 = computed(() => (props.battle.hand.length === 5 ? props.battle.hand.slice(3, 5) : []))
const handGridCols = computed(() => {
  const n = props.battle.hand.length
  if (n <= 6) return 3
  return 4
})

const hasSanmeiInSelected = computed(() =>
  selectedUids.value.some(uid => {
    const h = props.battle.hand.find(x => x.uid === uid)
    return h && h.cardId === 'card_36' && !h.isMirror && (hasEvo(props.battle, 'card_36', 1, 'B', h) || hasEvo(props.battle, 'card_36', 3, 'B', h))
  }),
)
const canDemonBurnAll = computed(
  () =>
    props.battle.manualId === 'card_05' &&
    hasEvo(props.battle, 'card_05', 5, 'C') &&
    !props.battle.flags.demonBurnAllQiUsed &&
    props.battle.qi > 0,
)

const cultivationReq = computed(() => getRequiredCultivation(props.save.realm, props.save.layer))
const cultivationPct = computed(() =>
  props.save.ascended ? 100 : Math.min(100, Math.round((props.save.cultivation / Math.max(1, cultivationReq.value)) * 100)),
)

function toggleCard(uid: string) {
  if (props.busy) return
  const idx = selectedUids.value.indexOf(uid)
  if (idx >= 0) {
    selectedUids.value.splice(idx, 1)
    audioManager.play('release')
  } else {
    const next = [...selectedUids.value, uid]
    const check = validateSelection(props.battle, next)
    if (check.legal || next.length <= props.battle.flags.currentRoundMaxPlay + 2) {
      selectedUids.value = next
      audioManager.play('select')
    }
  }
}

function handleStrike() {
  if (props.busy || !validation.value.legal) return
  emit('strike', selectedUids.value.slice())
}

function openFixedZoom(slotLabel: string, cardId: string | null, subtitle?: string) {
  const resolvedId = cardId ?? props.battle.manualId
  if (!resolvedId) return
  audioManager.play('inspect')
  zoomedFixedSlot.value = { slotLabel, cardId: resolvedId, subtitle }
}

const zoomedCardDef = computed(() => (zoomedFixedSlot.value ? CARD_BY_ID[zoomedFixedSlot.value.cardId] : null))
const zoomedCardOwned = computed(() => (zoomedFixedSlot.value ? props.battle.cards[zoomedFixedSlot.value.cardId] ?? null : null))
const zoomedCardGrade = computed(() => zoomedCardOwned.value?.grade ?? 0)
const zoomedCardName = computed(() =>
  zoomedFixedSlot.value
    ? getCardDisplayName(zoomedFixedSlot.value.cardId, zoomedCardGrade.value, zoomedCardOwned.value?.customName)
    : '',
)

function runTreasureAction(action: TreasureActiveAction) {
  emit('treasure-action', action)
  treasureFeedback.value = '已触发法宝能力'
  setTimeout(() => {
    treasureFeedback.value = ''
  }, 1500)
}

// Sealable enemy traits for 镇天塔
const sealableEnemyTraits = computed(() =>
  props.battle.enemy.traits.filter(t => TRAIT_BY_NAME[t]?.sealable),
)
const chosenSealTraits = ref<string[]>([])
function toggleSealTrait(t: string) {
  const max = hasEvo(props.battle, 'card_16', 3, 'A') ? 2 : 1
  const idx = chosenSealTraits.value.indexOf(t)
  if (idx >= 0) chosenSealTraits.value.splice(idx, 1)
  else if (chosenSealTraits.value.length < max) chosenSealTraits.value.push(t)
}

// Desktop keyboard shortcuts: 1-9/0 toggle cards, Space strike, Esc close modal
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    showTraitModal.value = null
    showOppModal.value = false
    showWanfaModal.value = false
    activeTreasureModal.value = null
    zoomedFixedSlot.value = null
    return
  }
  if (props.busy || showTraitModal.value || showOppModal.value || showWanfaModal.value || activeTreasureModal.value || zoomedFixedSlot.value) return
  if (e.key >= '1' && e.key <= '9') {
    const idx = Number(e.key) - 1
    if (props.battle.hand[idx]) toggleCard(props.battle.hand[idx].uid)
  } else if (e.key === '0' && props.battle.hand[9]) {
    toggleCard(props.battle.hand[9].uid)
  } else if (e.code === 'Space') {
    e.preventDefault()
    handleStrike()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

const equipDisplayName = computed(() => {
  if (props.battle.useBodyAsWeapon) return '以身为器'
  if (!props.battle.equipmentId) return '无装备'
  const c = props.battle.cards[props.battle.equipmentId]
  return getCardDisplayName(props.battle.equipmentId, c?.grade ?? 0, c?.customName)
})
const moveDisplayName = computed(() => {
  const c = props.battle.cards[props.battle.moveId]
  return getCardDisplayName(props.battle.moveId, c?.grade ?? 0, c?.customName)
})
const manualDisplayName = computed(() => CARD_BY_ID[props.battle.manualId]?.name ?? '')
</script>

<template>
  <div class="battle-screen">
    <div class="battle-scene-bg" :style="battleBgStyle" />
    <div class="battle-scene-veil" />

    <!-- 1. Top Compact Info Bar (top-right 56x56 safe zone kept strictly empty!) -->
    <header class="v4-topbar battle-topbar">
      <div class="tb-left">
        <span class="tb-realm">{{ formatRealmLabel(save.realm, save.layer, save.ascended, save.daoLevel) }}</span>
        <span v-if="battle.isLethal" class="v4-pill v4-pill-danger">生死斗法</span>
        <span v-else-if="battle.mode === 'reincarnation'" class="v4-pill v4-pill-gold">三世轮回</span>
        <span v-else-if="battle.mode === 'endless'" class="v4-pill v4-pill-gold">无尽第{{ battle.contextMeta?.endlessFloor }}层</span>
        <span v-else class="v4-pill v4-pill-safe">安全切磋</span>
      </div>
      <div class="tb-right">
        <span class="cur-chip v4-num"><SvgIcon name="stone" :size="14" />{{ formatCompactNumber(save.spiritStones) }}</span>
        <button
          v-if="activeOpps.length > 0"
          type="button"
          class="opp-chip-btn"
          @click="showOppModal = true"
        >
          机缘({{ activeOpps.length }})
        </button>
      </div>
    </header>

    <!-- 2. Enemy Hero Zone (same V3 enemy portrait as EnemySelectView) -->
    <section class="enemy-zone">
      <img
        :src="enemyArtSrc"
        :alt="battle.enemy.name"
        class="enemy-hero-backdrop"
      />
      <div class="enemy-hero-veil" />
      <div class="enemy-hp-backdrop">
        <div class="enemy-hp-fill" :style="{ width: `${enemyHpPct}%` }" />
        <div v-if="battle.enemy.shield > 0" class="enemy-shield-fill" :style="{ width: `${enemyShieldPct}%` }" />
      </div>

      <div class="enemy-inner">
        <div class="enemy-portrait-frame">
          <img :src="enemyArtSrc" :alt="battle.enemy.name" class="enemy-portrait-img" />
        </div>
        <div class="enemy-meta">
          <div class="enemy-name-line">
            <span class="enemy-name">{{ battle.enemy.name }}</span>
            <span class="v4-pill v4-pill-gold">{{ battle.enemy.quality }}</span>
            <span class="enemy-realm">{{ formatRealmLabel(battle.enemy.realm, battle.enemy.layer) }}</span>
          </div>
          <div class="enemy-hp-text v4-num">
            <span>生命 {{ formatCompactNumber(battle.enemy.hp) }} / {{ formatCompactNumber(battle.enemy.maxHp) }}</span>
            <span v-if="battle.enemy.shield > 0" class="shield-txt">
              <SvgIcon name="shield" :size="12" />护盾 {{ formatCompactNumber(battle.enemy.shield) }}
            </span>
            <span v-if="battle.enemy.currentResistElement" class="resist-txt">
              抗{{ battle.enemy.currentResistElement }}
            </span>
          </div>
        </div>
        <div v-if="battle.enemy.traits.length > 0 || battle.enemy.entangleStacks > 0 || battle.enemy.flawStacks > 0" class="enemy-traits-row">
          <button
            v-for="t in battle.enemy.traits"
            :key="t"
            type="button"
            class="trait-tag"
            :class="{ sealed: Boolean(battle.enemy.sealedTraits[t]) }"
            @click="showTraitModal = t"
          >
            <span class="trait-pill">{{ t }}<span v-if="battle.enemy.sealedTraits[t]">(封)</span></span>
          </button>
          <span v-if="battle.enemy.entangleStacks > 0" class="debuff-tag">缠绕{{ battle.enemy.entangleStacks }}</span>
          <span v-if="battle.enemy.flawStacks > 0" class="debuff-tag">破绽{{ battle.enemy.flawStacks }}</span>
        </div>
      </div>
    </section>

    <!-- 3. Compact Fixed Equipment & Treasures Strip (tap any item to enlarge/inspect!) -->
    <section class="fixed-strip" aria-label="固定装备栏">
      <button
        type="button"
        class="fixed-chip"
        :class="`grade-border-${battle.cards[battle.manualId]?.grade ?? 0}`"
        @click="openFixedZoom('主功法', battle.manualId)"
      >
        <img :src="getCardArtUrl(battle.manualId, CARD_BY_ID[battle.manualId]?.artPath)" alt="功法" class="fc-thumb" />
        <div class="fc-txt">
          <span class="fc-label">功法</span>
          <span class="fc-name">{{ manualDisplayName }}</span>
        </div>
      </button>
      <button
        type="button"
        class="fixed-chip"
        :class="`grade-border-${battle.equipmentId ? (battle.cards[battle.equipmentId]?.grade ?? 0) : (battle.cards[battle.manualId]?.grade ?? 0)}`"
        @click="battle.useBodyAsWeapon
          ? openFixedZoom('以身为器', battle.manualId, '九转玄功专属：不假外物，肉身即兵')
          : openFixedZoom('装备', battle.equipmentId)"
      >
        <img
          :src="battle.equipmentId && !battle.useBodyAsWeapon
            ? getCardArtUrl(battle.equipmentId, CARD_BY_ID[battle.equipmentId]?.artPath)
            : getCardArtUrl(battle.manualId, CARD_BY_ID[battle.manualId]?.artPath)"
          alt="装备"
          class="fc-thumb"
        />
        <div class="fc-txt">
          <span class="fc-label">装备</span>
          <span class="fc-name">{{ equipDisplayName }}</span>
        </div>
      </button>
      <button
        type="button"
        class="fixed-chip"
        :class="`grade-border-${battle.cards[battle.moveId]?.grade ?? 0}`"
        @click="openFixedZoom('招式', battle.moveId)"
      >
        <img :src="getCardArtUrl(battle.moveId, CARD_BY_ID[battle.moveId]?.artPath)" alt="招式" class="fc-thumb" />
        <div class="fc-txt">
          <span class="fc-label">招式</span>
          <span class="fc-name">{{ moveDisplayName }}</span>
        </div>
      </button>
      <button
        v-for="tid in battle.treasureIds"
        :key="tid"
        type="button"
        class="fixed-chip treasure-chip"
        @click="activeTreasureModal = tid"
      >
        <img :src="getCardArtUrl(tid, CARD_BY_ID[tid]?.artPath)" alt="法宝" class="fc-thumb" />
        <div class="fc-txt">
          <span class="fc-label"><SvgIcon name="treasure" :size="11" />法宝</span>
          <span class="fc-name">
            {{ getCardDisplayName(tid, battle.cards[tid]?.grade ?? 0) }}
            <small v-if="tid === 'card_14'" class="v4-num">({{ battle.flags.gourdStoredQi }})</small>
            <small v-else-if="tid === 'card_18'" class="v4-num">({{ Math.floor(battle.flags.wheelTime) }})</small>
          </span>
        </div>
      </button>
    </section>

    <!-- 4. Hand Cards Area -->
    <section class="hand-zone" :class="{ scrollable: battle.hand.length > 6 }">
      <!-- Non-blocking V3 Erosion FX when enemy corrupts hand -->
      <div v-if="corruptFxKey > 0" class="hand-fx-anchor" aria-hidden="true">
        <V3FxPlayer fx-key="corrupt" :play-key="corruptFxKey" :size="172" :disabled="fxDisabled" />
      </div>

      <div class="hand-header">
        <span class="hand-count v4-num">
          手牌 {{ battle.hand.length }} 张 · 已选 {{ selectedUids.length }} / {{ battle.flags.currentRoundMaxPlay }}
        </span>
        <div style="display: flex; gap: 6px; align-items: center">
          <button
            v-if="isWanfaLawActive"
            type="button"
            class="v4-btn v4-btn-sm wanfa-btn"
            :class="{ 'v4-btn-primary': !battle.flags.wanfaUsedThisRound }"
            :disabled="busy || Boolean(battle.flags.wanfaUsedThisRound)"
            @click="showWanfaModal = true"
          >
            {{ battle.flags.wanfaUsedThisRound ? '万法随心(本轮已用)' : '万法随心 · 指定手牌' }}
          </button>
          <button
            v-if="selectedUids.length > 0"
            type="button"
            class="clear-sel-btn"
            @click="selectedUids = []"
          >
            取消选择
          </button>
        </div>
      </div>

      <div v-if="battle.hand.length === 5" class="hand-3plus2">
        <div class="hand-row-3">
          <CardTile
            v-for="h in handRow1"
            :key="h.uid"
            :card-id="h.cardId"
            :owned="battle.cards[h.cardId]"
            :override-element="h.overrideElement"
            :selected-order="selectedUids.indexOf(h.uid) + 1"
            :is-natal="battle.natalAuxIds.includes(h.cardId) && !h.isMirror"
            :is-eroded="h.erodedPct > 0"
            :is-locked="h.locked"
            :is-mirror="h.isMirror"
            :is-free-play="h.cardId === 'card_45' && !h.isMirror"
            :is-refined="h.refinedPct > 0"
            :card-back="save.equippedCardBack"
            @click="toggleCard(h.uid)"
            @inspect="emit('inspect-card', h.cardId)"
          />
        </div>
        <div class="hand-row-2">
          <div v-for="h in handRow2" :key="h.uid" class="hand-row-2-item">
            <CardTile
              :card-id="h.cardId"
              :owned="battle.cards[h.cardId]"
              :override-element="h.overrideElement"
              :selected-order="selectedUids.indexOf(h.uid) + 1"
              :is-natal="battle.natalAuxIds.includes(h.cardId) && !h.isMirror"
              :is-eroded="h.erodedPct > 0"
              :is-locked="h.locked"
              :is-mirror="h.isMirror"
              :is-free-play="h.cardId === 'card_45' && !h.isMirror"
              :is-refined="h.refinedPct > 0"
              :card-back="save.equippedCardBack"
              @click="toggleCard(h.uid)"
              @inspect="emit('inspect-card', h.cardId)"
            />
          </div>
        </div>
      </div>

      <div v-else class="hand-grid-auto" :style="{ '--cols': handGridCols }">
        <CardTile
          v-for="h in battle.hand"
          :key="h.uid"
          :card-id="h.cardId"
          :owned="battle.cards[h.cardId]"
          :override-element="h.overrideElement"
          :selected-order="selectedUids.indexOf(h.uid) + 1"
          :is-natal="battle.natalAuxIds.includes(h.cardId) && !h.isMirror"
          :is-eroded="h.erodedPct > 0"
          :is-locked="h.locked"
          :is-mirror="h.isMirror"
          :is-free-play="h.cardId === 'card_45' && !h.isMirror"
          :is-refined="h.refinedPct > 0"
          :card-back="save.equippedCardBack"
          @click="toggleCard(h.uid)"
          @inspect="emit('inspect-card', h.cardId)"
        />
      </div>
    </section>

    <!-- 5. Action Bar & Player Cultivation Progress (NO Player HP! NO Predicted Damage! NO Discard!) -->
    <section class="action-zone">
      <div v-if="hasSanmeiInSelected || canDemonBurnAll" class="opt-switches">
        <button
          v-if="hasSanmeiInSelected"
          type="button"
          class="v4-pill"
          :class="{ 'v4-pill-gold': battle.flags.sanmeiBurnQi }"
          @click="emit('toggle-sanmei-burn')"
        >
          三昧额外燃灵：{{ battle.flags.sanmeiBurnQi ? '开' : '关' }}
        </button>
        <button
          v-if="canDemonBurnAll"
          type="button"
          class="v4-pill"
          :class="{ 'v4-pill-danger': battle.flags.demonBurnAllQi }"
          @click="emit('toggle-demon-burn')"
        >
          焚灵成魔：{{ battle.flags.demonBurnAllQi ? '已激活' : '关闭' }}
        </button>
      </div>

      <div class="action-main-row">
        <div class="qi-col">
          <div class="qi-top v4-num">
            <span>灵力 {{ battle.qi }} / 100</span>
            <span>剩余出招 {{ battle.attacksLeft }} / {{ battle.maxAttacks }}</span>
          </div>
          <div class="qi-bar-track">
            <div class="qi-bar-fill" :style="{ width: `${battle.qi}%` }" />
          </div>
          <div class="dao-row">
            <button
              type="button"
              class="v4-btn v4-btn-sm dao-art-btn"
              :class="{ 'dao-armed': battle.flags.daoArtArmed, 'dao-ready': daoArtReady && !battle.flags.daoArtArmed }"
              :disabled="!daoArtReady || busy"
              @click="emit('toggle-dao-art')"
            >
              <SvgIcon name="daoart" :size="15" />
              <span>{{ battle.daoArtUnlocked ? `${daoArtName}(${daoArtCost})` : '神通(金丹解锁)' }}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          class="v4-btn v4-btn-primary strike-btn"
          :disabled="busy || !validation.legal"
          @click="handleStrike"
        >
          出招
        </button>
      </div>

      <div v-if="!validation.legal && selectedUids.length > 0" class="illegal-hint">
        {{ validation.reason }}
      </div>

      <div class="player-progress-bar">
        <span class="pp-label">修为</span>
        <div class="pp-track">
          <div class="pp-fill" :style="{ width: `${cultivationPct}%` }" />
        </div>
        <span class="pp-val v4-num">{{ save.ascended ? `大道Lv.${save.daoLevel}` : `${cultivationPct}%` }}</span>
      </div>
    </section>

    <!-- Fixed Equipment Enlarged Card Preview Modal -->
    <div v-if="zoomedFixedSlot && zoomedCardDef" class="v4-modal-backdrop" @click.self="zoomedFixedSlot = null">
      <div class="v4-modal fixed-zoom-modal" role="dialog" :aria-label="`${zoomedFixedSlot.slotLabel}放大查看`">
        <div class="v4-modal-head">
          <span class="v4-pill v4-pill-gold">{{ zoomedFixedSlot.slotLabel }}</span>
          <h3 class="v4-title" style="font-size: 17px">{{ zoomedCardName }}</h3>
        </div>
        <div class="v4-modal-body fixed-zoom-body">
          <div class="zoom-card-stage">
            <div class="zoom-framed-card">
              <img
                :src="getCardArtUrl(zoomedFixedSlot.cardId, zoomedCardDef.artPath)"
                :alt="zoomedCardName"
                class="zoom-card-art"
              />
              <img :src="getRarityFrameUrl(zoomedCardGrade)" alt="" class="zoom-card-frame" aria-hidden="true" />
            </div>
            <div class="zoom-card-meta">
              <div class="zoom-badges">
                <span class="v4-pill" :style="{ color: `var(--grade-${zoomedCardGrade})`, borderColor: `var(--grade-${zoomedCardGrade})` }">
                  {{ GRADE_NAMES[zoomedCardGrade] }}
                </span>
                <span v-if="zoomedCardOwned" class="v4-pill v4-pill-gold v4-num">Lv.{{ zoomedCardOwned.level }}</span>
                <span class="v4-pill">{{ zoomedCardDef.roleTag }}</span>
              </div>
              <p v-if="zoomedFixedSlot.subtitle" class="zoom-sub-note">{{ zoomedFixedSlot.subtitle }}</p>
              <p class="zoom-desc">{{ zoomedCardDef.baseSummary }}</p>
              <p class="zoom-awake">
                <strong>{{ zoomedCardDef.awakeningName }}：</strong>{{ zoomedCardDef.awakeningSummary }}
              </p>
              <div v-if="zoomedCardOwned && zoomedCardGrade >= 2" class="zoom-evos">
                <span
                  v-for="(tk, idx) in EVOLUTION_TIER_KEYS"
                  :key="tk"
                  v-show="zoomedCardOwned.grade >= idx + 2 && zoomedCardOwned.evolutions[tk]"
                  class="v4-pill v4-pill-gold"
                >
                  {{ EVOLUTION_TIER_GRADES[idx] }}·{{ zoomedCardOwned.evolutions[tk] }}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div class="v4-modal-foot">
          <button
            type="button"
            class="v4-btn"
            @click="emit('inspect-card', zoomedFixedSlot!.cardId); zoomedFixedSlot = null"
          >
            查看完整详情
          </button>
          <button type="button" class="v4-btn v4-btn-primary" @click="zoomedFixedSlot = null">关闭</button>
        </div>
      </div>
    </div>

    <!-- Trait Detail Modal (Read-only with V3 trait illustration) -->
    <div v-if="showTraitModal" class="v4-modal-backdrop" @click.self="showTraitModal = null">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <img
            v-if="getTraitArtUrl(showTraitModal)"
            :src="getTraitArtUrl(showTraitModal)"
            :alt="showTraitModal"
            class="modal-head-thumb"
          />
          <h3 class="v4-title" style="font-size: 17px">敌方特性 · {{ showTraitModal }}</h3>
        </div>
        <div class="v4-modal-body">
          <p style="margin: 0 0 8px">{{ TRAIT_BY_NAME[showTraitModal]?.rule }}</p>
          <p v-if="TRAIT_BY_NAME[showTraitModal]?.supplement" style="margin: 0; color: var(--text-sub); font-size: 13px">
            {{ TRAIT_BY_NAME[showTraitModal]?.supplement }}
          </p>
          <p style="margin: 10px 0 0; font-size: 12px; color: var(--gold)">
            可封印性：{{ TRAIT_BY_NAME[showTraitModal]?.sealable ? '可被镇天塔封印' : '弱点/固有机制（不可封印）' }}
          </p>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="showTraitModal = null">关闭</button>
        </div>
      </div>
    </div>

    <!-- Active Opportunities Modal (with V3 opportunity illustrations) -->
    <div v-if="showOppModal" class="v4-modal-backdrop" @click.self="showOppModal = false">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <h3 class="v4-title" style="font-size: 17px">当前生效机缘</h3>
        </div>
        <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 8px">
          <div v-for="o in activeOpps" :key="o.name" class="v4-panel opp-modal-item">
            <img
              v-if="getOpportunityArtUrl(o.name)"
              :src="getOpportunityArtUrl(o.name)"
              :alt="o.name"
              class="opp-modal-thumb"
            />
            <div style="flex: 1; min-width: 0">
              <div style="display: flex; justify-content: space-between; margin-bottom: 4px; gap: 6px">
                <strong style="color: var(--gold-bright)">{{ o.name }}</strong>
                <span class="v4-pill">{{ o.category }}</span>
              </div>
              <div style="font-size: 13px; color: var(--text-sub)">{{ o.detail }}</div>
            </div>
          </div>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="showOppModal = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- 万法随心 Designated Card Modal (WF-003) -->
    <div v-if="showWanfaModal" class="v4-modal-backdrop" @click.self="showWanfaModal = false">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <h3 class="v4-title" style="font-size: 17px">天道法则 · 万法随心</h3>
        </div>
        <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 8px">
          <div style="font-size: 13px; color: var(--text-sub)">
            每回合可指定 1 张已启用辅助牌立即置入手牌（不重复本命灵牌，不突破手牌上限）。
          </div>
          <div class="wanfa-pick-grid">
            <button
              v-for="cid in battle.enabledAuxIds"
              :key="cid"
              type="button"
              class="v4-btn v4-btn-sm"
              :class="{ 'v4-btn-primary': battle.flags.wanfaDesignatedCardId === cid }"
              @click="emit('designate-wanfa', cid); showWanfaModal = false"
            >
              {{ getCardDisplayName(cid, battle.cards[cid]?.grade ?? 0) }}
            </button>
          </div>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="showWanfaModal = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- Treasure Active Operation Modal (with V3 framed card preview) -->
    <div v-if="activeTreasureModal" class="v4-modal-backdrop" @click.self="activeTreasureModal = null">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <img
            :src="getCardArtUrl(activeTreasureModal, CARD_BY_ID[activeTreasureModal]?.artPath)"
            :alt="getCardDisplayName(activeTreasureModal, battle.cards[activeTreasureModal]?.grade ?? 0)"
            class="modal-head-thumb"
          />
          <h3 class="v4-title" style="font-size: 17px">
            法宝 · {{ getCardDisplayName(activeTreasureModal, battle.cards[activeTreasureModal]?.grade ?? 0) }}
          </h3>
        </div>
        <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 10px">
          <div style="font-size: 13px; color: var(--text-sub)">
            {{ CARD_BY_ID[activeTreasureModal]?.baseSummary }}
          </div>
          <div v-if="treasureFeedback" class="v4-pill v4-pill-gold">{{ treasureFeedback }}</div>

          <template v-if="activeTreasureModal === 'card_14'">
            <div class="v4-num">当前储灵：{{ battle.flags.gourdStoredQi }} / {{ battle.flags.gourdMaxStorage }}</div>
            <button
              type="button"
              class="v4-btn v4-btn-primary"
              :disabled="battle.flags.gourdUsedThisRound || battle.flags.gourdStoredQi <= 0 || battle.qi >= 100"
              @click="runTreasureAction({ treasureId: 'card_14', kind: 'transfer_qi' })"
            >
              引灵（转移储灵至神通能量）
            </button>
          </template>

          <template v-else-if="activeTreasureModal === 'card_15'">
            <div class="v4-num">剩余映照：{{ battle.flags.mirrorCloneUsesLeft }} ｜ 留影：{{ battle.flags.mirrorRetainUsesLeft }}</div>
            <div v-for="h in battle.hand.filter(x => !x.isMirror)" :key="h.uid" class="tre-row">
              <span>{{ CARD_BY_ID[h.cardId]?.name }}</span>
              <div style="display: flex; gap: 6px">
                <button
                  type="button"
                  class="v4-btn v4-btn-sm"
                  :disabled="battle.flags.mirrorCloneUsesLeft <= 0"
                  @click="runTreasureAction({ treasureId: 'card_15', kind: 'mirror_clone', targetUid: h.uid })"
                >
                  映照
                </button>
                <button
                  type="button"
                  class="v4-btn v4-btn-sm"
                  :disabled="battle.flags.mirrorRetainUsesLeft <= 0"
                  @click="runTreasureAction({ treasureId: 'card_15', kind: 'retain_card', targetUid: h.uid })"
                >
                  留影
                </button>
              </div>
            </div>
          </template>

          <template v-else-if="activeTreasureModal === 'card_16'">
            <div class="v4-num">剩余镇封次数：{{ battle.flags.towerSealUsesLeft }}</div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px">
              <button
                v-for="t in sealableEnemyTraits"
                :key="t"
                type="button"
                class="v4-btn v4-btn-sm"
                :class="{ 'v4-btn-primary': chosenSealTraits.includes(t) }"
                @click="toggleSealTrait(t)"
              >
                {{ t }}
              </button>
            </div>
            <button
              type="button"
              class="v4-btn v4-btn-primary"
              :disabled="battle.flags.towerSealUsesLeft <= 0 || chosenSealTraits.length === 0"
              @click="runTreasureAction({ treasureId: 'card_16', kind: 'seal_traits', traitNames: chosenSealTraits.slice() }); chosenSealTraits = []"
            >
              镇封所选能力
            </button>
          </template>

          <template v-else-if="activeTreasureModal === 'card_17'">
            <div class="v4-num">剩余炼法次数：{{ battle.flags.cauldronRefineUsesLeft }}</div>
            <div v-for="h in battle.hand.filter(x => !x.isMirror)" :key="h.uid" class="tre-row">
              <span>{{ CARD_BY_ID[h.cardId]?.name }}</span>
              <button
                type="button"
                class="v4-btn v4-btn-sm"
                :disabled="battle.flags.cauldronRefineUsesLeft <= 0"
                @click="runTreasureAction({ treasureId: 'card_17', kind: 'refine_card', targetUid: h.uid })"
              >
                炼法强化
              </button>
            </div>
          </template>

          <template v-else-if="activeTreasureModal === 'card_18'">
            <div class="v4-num">当前时光：{{ Math.floor(battle.flags.wheelTime) }} / 100</div>
            <button
              v-if="hasAwakening(battle, 'card_18')"
              type="button"
              class="v4-btn"
              @click="runTreasureAction({ treasureId: 'card_18', kind: 'extend_buff' })"
            >
              回溯：延长临时增益
            </button>
            <button
              v-if="hasEvo(battle, 'card_18', 1, 'B')"
              type="button"
              class="v4-btn"
              @click="runTreasureAction({ treasureId: 'card_18', kind: 'recover_buff' })"
            >
              逆流：恢复上轮增益（30时光）
            </button>
            <button
              v-if="hasEvo(battle, 'card_18', 3, 'B')"
              type="button"
              class="v4-btn"
              @click="runTreasureAction({ treasureId: 'card_18', kind: 'undo_enemy_defense' })"
            >
              逆流：撤销敌方最近防御增益（50时光）
            </button>
            <button
              v-if="hasEvo(battle, 'card_18', 2, 'C')"
              type="button"
              class="v4-btn v4-btn-primary"
              @click="runTreasureAction({ treasureId: 'card_18', kind: 'add_attack' })"
            >
              续命：出招次数+1（{{ hasEvo(battle, 'card_18', 4, 'C') ? 60 : 80 }}时光）
            </button>
          </template>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="emit('inspect-card', activeTreasureModal!); activeTreasureModal = null">
            卡牌详情
          </button>
          <button type="button" class="v4-btn v4-btn-primary" @click="activeTreasureModal = null">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.battle-screen {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  padding-bottom: calc(var(--nav-height) + var(--safe-bottom));
  overflow: hidden;
  background: #0B1019;
}

.battle-scene-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center top;
  opacity: 0.45;
  pointer-events: none;
  z-index: 0;
}

.battle-scene-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 12, 22, 0.58) 0%, rgba(8, 12, 22, 0.82) 55%, rgba(8, 12, 22, 0.94) 100%);
  pointer-events: none;
  z-index: 0;
}

.battle-topbar,
.enemy-zone,
.fixed-strip,
.hand-zone,
.action-zone {
  position: relative;
  z-index: 2;
}

.battle-topbar {
  min-height: 48px;
  padding-top: calc(max(6px, var(--safe-top)));
  padding-bottom: 6px;
}

.tb-left, .tb-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.tb-realm {
  font-family: var(--font-serif);
  font-size: 14px;
  font-weight: 700;
  color: var(--gold-bright);
  white-space: nowrap;
}

.cur-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--text);
}

.opp-chip-btn {
  min-width: 44px;
  min-height: 44px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--gold);
  background: rgba(121, 97, 58, 0.35);
  color: var(--gold-bright);
  font-size: 12px;
  cursor: pointer;
}

/* 2. Enemy Zone */
.enemy-zone {
  position: relative;
  margin: 6px 10px;
  border-radius: 4px;
  border: 1px solid #a58046;
  background: #101725;
  box-shadow: 0 4px 12px #06070d, inset 0 0 0 2px #0b0f17;
  overflow: hidden;
  flex-shrink: 0;
}

.enemy-hero-backdrop {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 70% 25%;
  opacity: 0.32;
  filter: blur(2px) saturate(1.1);
  pointer-events: none;
}

.enemy-hero-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(7, 12, 22, 0.92) 0%, rgba(7, 12, 22, 0.72) 55%, rgba(7, 12, 22, 0.55) 100%);
  pointer-events: none;
}

.enemy-hp-backdrop {
  position: absolute;
  inset: auto 2px 2px;
  height: 5px;
  background: #190b11;
  box-shadow: 0 -1px #b8874677;
  pointer-events: none;
}

.enemy-hp-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: linear-gradient(90deg, #82242c, #db684d);
  box-shadow: 0 0 8px #e4614f99;
  transition: width 0.35s ease;
}

.enemy-shield-fill {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 5px;
  background: linear-gradient(90deg, #65AEE3, #A3DCFF);
  transition: width 0.35s ease;
}

.enemy-inner {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px 11px;
  min-height: clamp(72px, 13dvh, 118px);
}

.enemy-portrait-frame {
  width: 58px;
  height: 58px;
  border-radius: 6px;
  overflow: hidden;
  border: 1.5px solid #d5ab66;
  background: #0B1019;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.65);
  flex-shrink: 0;
}

.enemy-portrait-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 20%;
  display: block;
}

.enemy-meta {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.enemy-name-line {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.enemy-name {
  font-family: var(--font-serif);
  font-size: 16px;
  font-weight: 700;
  color: var(--gold-bright);
}

.enemy-realm {
  font-size: 12px;
  color: var(--text-sub);
}

.enemy-hp-text {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text);
}

.shield-txt {
  color: #8FD4FF;
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.resist-txt {
  color: var(--gold);
  font-size: 12px;
}

.enemy-traits-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 3px;
  max-width: 40%;
}

.trait-tag {
  min-width: 44px;
  min-height: 44px;
  padding: 0 2px;
  border: none;
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.trait-pill {
  padding: 3px 6px;
  border-radius: 4px;
  border: 1px solid rgba(232, 196, 123, 0.52);
  background: rgba(11, 16, 25, 0.86);
  color: var(--text);
  font-size: 11px;
  white-space: nowrap;
}

.trait-tag.sealed .trait-pill {
  opacity: 0.5;
  text-decoration: line-through;
}

.debuff-tag {
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(112, 185, 134, 0.25);
  border: 1px solid var(--success);
  color: #B4ECCB;
  font-size: 11px;
  align-self: center;
}

/* 3. Compact Fixed Slots Strip */
.fixed-strip {
  display: flex;
  gap: 6px;
  padding: 0 10px 6px;
  overflow-x: auto;
  flex-shrink: 0;
  scrollbar-width: none;
}

.fixed-strip::-webkit-scrollbar {
  display: none;
}

.fixed-chip {
  flex: 1 0 auto;
  min-width: 78px;
  min-height: 44px;
  padding: 4px 7px;
  border-radius: 6px;
  border: 1px solid var(--border-soft);
  background: rgba(18, 26, 40, 0.9);
  color: var(--text);
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.fc-thumb {
  width: 28px;
  height: 28px;
  border-radius: 4px;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.fc-txt {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}

.wanfa-btn {
  min-height: 44px;
  padding: 4px 10px;
  font-size: 12px;
}

.wanfa-pick-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

.treasure-chip {
  border-color: var(--gold);
  background: rgba(121, 97, 58, 0.24);
}

.fc-label {
  font-size: 10px;
  color: var(--text-sub);
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.fc-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--gold-bright);
  white-space: nowrap;
}

/* 4. Hand Cards Area */
.hand-zone {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 4px 10px;
  overflow-y: auto;
  overflow-x: hidden;
}

.hand-fx-anchor {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 12;
}

.hand-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  flex-shrink: 0;
}

.hand-count {
  font-size: 12px;
  color: var(--text-sub);
}

.clear-sel-btn {
  min-width: 44px;
  min-height: 44px;
  border: 1px solid var(--border-soft);
  background: transparent;
  color: var(--gold);
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}

.hand-3plus2 {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: auto 0;
}

.hand-row-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.hand-row-2 {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.hand-row-2-item {
  width: calc((100% - 16px) / 3);
}

.hand-grid-auto {
  display: grid;
  grid-template-columns: repeat(var(--cols, 3), 1fr);
  gap: 6px;
}

/* 5. Action Zone */
.action-zone {
  flex-shrink: 0;
  padding: 6px 10px 6px;
  background: linear-gradient(180deg, rgba(14, 21, 34, 0.94) 0%, #090D15 100%);
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

/* Zoomed Fixed Equipment Card Preview */
.fixed-zoom-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.zoom-card-stage {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.zoom-framed-card {
  position: relative;
  width: 108px;
  aspect-ratio: 3 / 4;
  border-radius: 6px;
  overflow: hidden;
  background: #090E17;
  flex-shrink: 0;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.75);
}

.zoom-card-art {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.zoom-card-frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
}

.zoom-card-meta {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.zoom-badges,
.zoom-evos {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.zoom-sub-note {
  margin: 0;
  font-size: 12px;
  color: var(--gold);
}

.zoom-desc,
.zoom-awake {
  margin: 0;
  font-size: 12.5px;
  color: var(--text);
  line-height: 1.45;
}

.zoom-awake strong {
  color: var(--gold-bright);
}

.modal-head-thumb {
  width: 30px;
  height: 30px;
  border-radius: 5px;
  object-fit: cover;
  border: 1px solid var(--gold);
  flex-shrink: 0;
}

.opp-modal-item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.opp-modal-thumb {
  width: 44px;
  height: 44px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

@media (max-height: 640px) {
  .battle-topbar {
    min-height: 52px;
    padding-top: 4px;
    padding-bottom: 4px;
  }
  .enemy-zone {
    margin: 3px 8px;
  }
  .enemy-inner {
    min-height: 54px;
    padding: 4px 8px 8px;
    gap: 7px;
  }
  .enemy-portrait-frame {
    width: 44px;
    height: 44px;
  }
  .fixed-strip {
    padding: 0 8px 3px;
  }
  .hand-zone {
    padding: 2px 8px;
  }
  .hand-header {
    margin-bottom: 2px;
  }
  .hand-3plus2 {
    gap: 4px;
  }
  .hand-row-3,
  .hand-row-2 {
    gap: 5px;
  }
  .action-zone {
    padding: 4px 8px;
    gap: 3px;
  }
  .strike-btn {
    min-height: 44px;
  }
}

.opt-switches {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.action-main-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
}

.qi-col {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.qi-top {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text);
}

.qi-bar-track {
  height: 7px;
  border-radius: 999px;
  background: #1B2435;
  overflow: hidden;
  border: 1px solid var(--border-soft);
}

.qi-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, #4B9AE0, #8CE0FF);
  transition: width 0.25s ease;
}

.dao-row {
  display: flex;
  gap: 6px;
}

.dao-art-btn {
  width: 100%;
  min-height: 44px;
  padding: 4px 10px;
  font-size: 12px;
}

.dao-ready {
  border-color: var(--gold);
  color: var(--gold-bright);
}

.dao-armed {
  border-color: #FFE2A1;
  background: linear-gradient(180deg, #8B6424 0%, #573C11 100%);
  color: #FFF5D4;
  box-shadow: 0 0 12px rgba(255, 226, 161, 0.55);
}

.strike-btn {
  flex: 0 0 96px;
  min-height: 56px;
  font-family: var(--font-serif);
  font-size: 20px;
  letter-spacing: 0.12em;
  border-radius: 10px;
}

.illegal-hint {
  font-size: 12px;
  color: var(--danger);
  text-align: center;
}

.player-progress-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--text-sub);
}

.pp-track {
  flex: 1 1 auto;
  height: 5px;
  border-radius: 999px;
  background: #1A2233;
  overflow: hidden;
}

.pp-fill {
  height: 100%;
  background: linear-gradient(90deg, #9C7E49, #FFE2A1);
}

.tre-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.7);
  border: 1px solid var(--border-soft);
}

@media (max-width: 340px) {
  .enemy-portrait-frame { width: 42px; height: 42px; }
  .strike-btn { flex-basis: 78px; font-size: 18px; }
  .zoom-framed-card { width: 88px; }
}
</style>
