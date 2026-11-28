<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  canConfigure, canEquip, canSalvage, chooseBranch, compareOwnedEquipment,
  cultivateCard, dustForNextLevel, editDeck, equipCard, itemDescription, items,
  levelThreshold, pendingBranches, qualityFor, raiseStar, salvageCards,
  salvageYield, starPlan, strength, useItem
} from './campaign'
import type { OwnedCard, Player } from './campaign'
import { branchChoices, branchLevels, catalog, describe, describeEffects, gearSlots } from './engine'
import { progression, realmFor } from './world'
import GameCard from './GameCard.vue'
import ElementTotem from './components/ElementTotem.vue'
import { playSound } from './sound'
import { formatCardText } from './combat-ui'

const props = defineProps<{ player: Player; card: OwnedCard; slot?: number; dismissible?: boolean }>()
const emit = defineEmits<{ upgraded: []; dismiss: []; equipped: [uid: number]; salvaged: [summary: string] }>()

const definition = computed(() => catalog[props.card.id])
const branchAt = computed(() => pendingBranches(props.card)[0])
const learnedBranches = computed(() =>
  branchLevels.map(level => {
    const id = props.card.branches?.[level]
    const choice = id ? branchChoices.find(item => item.id === id) : undefined
    return { level, choice }
  })
)
const xpItems = items.filter(item => item.effect?.kind === 'xp')
const plan = computed(() => starPlan(props.player, props.card.uid))
const nextLevelDust = computed(() => dustForNextLevel(props.card))
const replacements = computed(() => {
  if (props.slot === undefined) return []
  return props.player.collection
    .filter(card => canEquip(props.player, props.slot!, card))
    .sort((a, b) => strength(b) - strength(a) || b.quality - a.quality)
})
const replacementMeta = computed(() => {
  const map = new Map<number, { text: string; delta: bigint }>()
  if (props.slot === undefined || !canConfigure(props.player)) return map
  for (const item of replacements.value) {
    const cmp = compareOwnedEquipment(props.player, props.slot, item.uid)
    if (!cmp) continue
    const delta = BigInt(cmp.delta)
    const parts = ['参考伤害 ' + (delta > 0n ? '+' : '') + cmp.delta]
    if (cmp.gained.length) parts.push('+' + cmp.gained.join('/'))
    if (cmp.lost.length) parts.push('-' + cmp.lost.join('/'))
    map.set(item.uid, { text: parts.join(' · '), delta })
  }
  return map
})

const hasCultivateAlert = computed(() => Boolean(branchAt.value || plan.value.enabled))
const canSwapTab = computed(() => props.slot !== undefined)

type SheetTab = 'swap' | 'cultivate' | 'detail'
function initialTab(): SheetTab {
  if (props.slot !== undefined && canConfigure(props.player) && replacements.value.length > 0) return 'swap'
  return 'cultivate'
}
const activeTab = ref<SheetTab>(initialTab())
watch(() => [props.card.uid, props.slot], () => {
  activeTab.value = initialTab()
  confirmingSalvage.value = false
})

const salvageable = computed(() => canSalvage(props.player, props.card.uid))
const yieldPreview = computed(() => salvageYield(props.card))
const confirmingSalvage = ref(false)

function selectBranch(id: string) {
  if (branchAt.value && chooseBranch(props.player, props.card.uid, branchAt.value, id)) playSound('reward')
}
function injectDust(amount: number) {
  if (cultivateCard(props.player, props.card.uid, amount)) playSound('reward')
}
function setGear(slot: number, uid: number) {
  if (equipCard(props.player, slot, uid)) {
    playSound('select')
    emit('equipped', uid)
  }
}
function upgrade() {
  if (raiseStar(props.player, props.card.uid)) {
    playSound('cataclysm')
    emit('upgraded')
  }
}
function doSalvage() {
  const result = salvageCards(props.player, [props.card.uid])
  if (!result) return
  confirmingSalvage.value = false
  playSound('reward')
  const parts = [
    result.dust ? '蕴灵砂 ×' + result.dust : '',
    result.essence ? '星粹 ×' + result.essence : '',
    result.core ? '破境玉 ×' + result.core : ''
  ].filter(Boolean)
  emit('salvaged', '炼化获得 ' + parts.join(' · '))
}
</script>

<template>
  <div class="owned-sheet">
    <!-- Pinned compact card header so swap / upgrade controls are immediately visible without scrolling -->
    <header class="owned-sheet__header">
      <div class="owned-sheet__title-row">
        <ElementTotem :element="definition.element" compact />
        <h2>{{ definition.name }}</h2>
        <span class="reward-quality-label" :data-quality="card.quality">{{ qualityFor(card.quality).name }}</span>
        <span class="owned-sheet__lv">Lv.{{ card.level + 1 }}<template v-if="card.stars"> ★{{ card.stars }}</template></span>
      </div>
      <p class="owned-sheet__desc">{{ formatCardText(describe(definition, strength(card), true)) }}</p>
    </header>

    <!-- Pinned top segmented tabs: instant 1-tap access to Gear Swap / Cultivate / Full Portrait -->
    <div class="owned-sheet__tabs" role="tablist" aria-label="卡牌操作视图">
      <button v-if="canSwapTab" type="button" role="tab" class="secondary"
        :aria-selected="activeTab === 'swap'" @click="activeTab = 'swap'; playSound('select')">
        更换{{ gearSlots[slot!] }}
        <span class="tab-count" :class="{ 'has-items': replacements.length > 0 }">{{ replacements.length }}</span>
      </button>
      <button type="button" role="tab" class="secondary"
        :aria-selected="activeTab === 'cultivate'" @click="activeTab = 'cultivate'; playSound('select')">
        培养升级<span v-if="hasCultivateAlert" class="pending-dot" aria-label="可培养"></span>
      </button>
      <button type="button" role="tab" class="secondary"
        :aria-selected="activeTab === 'detail'" @click="activeTab = 'detail'; playSound('select')">
        卡面详情
      </button>
    </div>

    <!-- Single full-height scroll body (zero nested cramped scroll containers!) -->
    <div class="owned-sheet__body">
      <!-- Tab 1: Spacious Full-Height Equipment Swap -->
      <div v-if="activeTab === 'swap' && slot !== undefined" class="owned-sheet__pane">
        <p v-if="!canConfigure(player)" class="sheet-notice">战斗进行中，请在战斗结束后更换装备。</p>
        <p v-else-if="!replacements.length" class="sheet-notice">当前暂无可更换的同槽位（{{ gearSlots[slot] }}）装备。可通过首通机缘或卡库收集获取更多同槽位装备。</p>
        <div v-else class="gear-candidate-list gear-candidate-list--spacious">
          <div v-for="replacement in replacements" :key="replacement.uid" class="swap-candidate-row">
            <GameCard :card="catalog[replacement.id]" size="compact" horizontal
              :quality="replacement.quality" :level="replacement.level" :stars="replacement.stars"
              :combat-level="strength(replacement)" campaign-growth
              :status="replacementMeta.get(replacement.uid)?.text"
              :aria-label="'装备 ' + catalog[replacement.id].name" @select="setGear(slot, replacement.uid)" />
          </div>
        </div>
      </div>

      <!-- Tab 2: Cultivate / Level / Star / Branches / Deck / Salvage -->
      <div v-else-if="activeTab === 'cultivate'" class="owned-sheet__pane">
        <div class="cultivation-section">
          <h3>等级与升星</h3>
          <p class="cultivate-meta-line">
            经验 <strong>{{ card.xp }} / {{ levelThreshold(card.level) }}</strong> · 星级 <strong>★{{ card.stars }}</strong> · 可用副本 <strong>{{ plan.candidates.length }}</strong> 张 · 蕴灵砂 <strong>{{ player.items.dust }}</strong>
          </p>
          <progress :value="card.xp" :max="levelThreshold(card.level)" aria-label="卡牌经验"></progress>
          <div class="collection-actions">
            <button class="secondary" :disabled="!canConfigure(player) || player.items.dust < 1" @click="injectDust(1)">注入 ×1</button>
            <button class="secondary" :disabled="!canConfigure(player) || player.items.dust < 5" @click="injectDust(5)">注入 ×5</button>
            <button class="primary" :disabled="!canConfigure(player) || player.items.dust < nextLevelDust" @click="injectDust(nextLevelDust)">升 1 级（{{ nextLevelDust }}砂）</button>
            <button v-for="item in xpItems" :key="item.id" class="secondary"
              :disabled="!canConfigure(player) || !(player.items[item.id] > 0)" :title="itemDescription(item)"
              @click="useItem(player, item.id, card.uid) && playSound('reward')">服用{{ item.name }}（{{ player.items[item.id] ?? 0 }}）</button>
            <button class="primary" :disabled="!plan.enabled" @click="upgrade">升星</button>
          </div>
          <p v-if="!canConfigure(player)" class="sheet-tip">请在战斗结束后培养或更换装备。</p>
          <p v-else-if="!realmFor(player.realm).canStar" class="sheet-tip">筑基后解锁升星。</p>
          <p v-else-if="plan.needed" class="sheet-tip">升星需要 {{ plan.needed }} 张未编入的同名牌及 {{ plan.cost }} 枚星粹（缺星粹可用 2 枚破境玉替代）。</p>
          <p v-else class="sheet-tip">已达最高星级。</p>
        </div>

        <div class="cultivation-section">
          <h3>培养分支</h3>
          <ul class="branch-active-list">
            <li v-for="entry in learnedBranches" :key="entry.level">
              <strong>Lv.{{ entry.level }} {{ entry.choice ? entry.choice.name : '待参悟' }}</strong>
              <template v-if="entry.choice"> · {{ formatCardText(describeEffects(entry.choice.effects)) }}</template>
            </li>
          </ul>
          <template v-if="branchAt">
            <p class="sheet-tip">Lv.{{ branchAt }} 三选一，选择后永久生效。</p>
            <div class="reward-grid branch-grid">
              <button v-for="choice in branchChoices" :key="choice.id" class="reward-card" :disabled="!canConfigure(player)" @click="selectBranch(choice.id)">
                <strong>{{ choice.name }}</strong><small>{{ formatCardText(describeEffects(choice.effects)) }}</small>
              </button>
            </div>
          </template>
        </div>

        <div v-if="slot === undefined" class="cultivation-section">
          <h3>编队与处置</h3>
          <p v-if="definition.curse && player.deck.includes(card.uid)" class="sheet-tip sheet-tip--curse">
            心魔羁绊：此牌无法直接移出牌库。战斗中勾选「弃牌」可本场放逐不再出现，或通过「化繁为简」机缘永久净化。
          </p>
          <div class="collection-actions">
            <button v-if="definition.slot === '辅助'" class="secondary"
              :disabled="!canConfigure(player) || (player.deck.includes(card.uid) ? (Boolean(definition.curse) || player.deck.length <= progression.deck.min) : player.deck.length >= progression.deck.max)"
              @click="editDeck(player, card.uid) && playSound('select')">
              {{ player.deck.includes(card.uid) ? (definition.curse ? '羁绊不可移出' : '移出牌库') : '加入牌库' }}
            </button>
            <template v-else>
              <button v-for="(name, index) in gearSlots" v-show="name === definition.slot" :key="index" class="secondary"
                :disabled="!canEquip(player, index, card)" @click="setGear(index, card.uid)">
                装备至{{ name }}{{ index >= 4 ? ' ' + (index - 3) : '' }}
              </button>
            </template>
            <button v-if="salvageable" class="secondary danger-button" @click="confirmingSalvage = !confirmingSalvage">炼化此牌</button>
          </div>
          <div v-if="confirmingSalvage && salvageable" class="salvage-confirm-box">
            <p>
              炼化将销毁此实例并返还：
              <strong v-if="yieldPreview.dust">蕴灵砂 ×{{ yieldPreview.dust }} </strong>
              <strong v-if="yieldPreview.essence">星粹 ×{{ yieldPreview.essence }} </strong>
              <strong v-if="yieldPreview.core">破境玉 ×{{ yieldPreview.core }}</strong>
            </p>
            <div class="collection-actions">
              <button class="secondary" @click="confirmingSalvage = false">取消</button>
              <button class="primary" @click="doSalvage">确认炼化</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Tab 3: Full Collector Portrait & Tags -->
      <div v-else class="owned-sheet__pane owned-sheet__pane--detail">
        <GameCard :card="definition" size="large" class="detail-portrait" :interactive="Boolean(dismissible)"
          :aria-label="dismissible ? '关闭' + definition.name + '详情' : undefined" @select="emit('dismiss')"
          :quality="card.quality" :level="card.level" :stars="card.stars" :combat-level="strength(card)" campaign-growth />
        <p class="reward-quality-label" :data-quality="card.quality">
          {{ qualityFor(card.quality).name }} · {{ definition.element }} · {{ definition.slot }} · Lv.{{ card.level + 1 }} · ★{{ card.stars }} · {{ definition.tags.join(' / ') }}
        </p>
        <p class="detail-full-desc">{{ formatCardText(describe(definition, strength(card), true)) }}</p>
      </div>
    </div>
  </div>
</template>
