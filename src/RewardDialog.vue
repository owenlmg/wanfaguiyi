<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { catalog, describe, gearSlots } from './engine'
import { cardByUid, compareEquipment, qualityFor, rewardText, rewardTitle, skipOpportunity, strength, takeOpportunity } from './campaign'
import type { Player } from './campaign'
import { progression } from './world'
import GameCard from './GameCard.vue'
import { opportunityFace } from './card-visuals'
import { formatCardText, formatMultiplier } from './combat-ui'
import { audioManager, playSound } from './sound'

const props = defineProps<{ player: Player }>()
const emit = defineEmits<{ claimed: [quality: number] }>()
const options = computed(() => props.player.pending?.choices ?? [])
const gift = computed(() => props.player.pending?.gift ?? null)
const giftIsCurse = computed(() => Boolean(gift.value && (gift.value.kind === 'curse' || catalog[gift.value.id]?.curse)))
const order = computed(() => options.value.map((reward, index) => ({ index, quality: reward.quality }))
  .sort((a, b) => a.quality - b.quality || a.index - b.index))
const revealed = ref<number[]>([])
const selected = ref<number | null>(null)
const slot = ref<number | null>(null)
const purgeUid = ref<number | null>(null)
const compareOpen = ref(false)
const dialog = ref<HTMLElement>()
const chosen = computed(() => selected.value === null ? undefined : options.value[selected.value])
const isPurge = computed(() => chosen.value?.kind === 'purge')
const canPurge = computed(() => props.player.deck.length > progression.deck.min)
const purgeCandidates = computed(() => props.player.deck
  .map(uid => cardByUid(props.player, uid))
  .filter((card): card is NonNullable<typeof card> => Boolean(card))
  .sort((a, b) =>
    Number(Boolean(catalog[b.id]?.curse)) - Number(Boolean(catalog[a.id]?.curse)) ||
    strength(a) - strength(b) || a.quality - b.quality || a.level - b.level
  ))

const comparisons = computed(() => chosen.value ? gearSlots.flatMap((_, index) => {
  const value = compareEquipment(props.player, chosen.value!, index)
  return value ? [{ slot: index, ...value }] : []
}) : [])
const comparison = computed(() => comparisons.value.find(item => item.slot === slot.value) ?? comparisons.value[0])

let timer: ReturnType<typeof setTimeout>
function skipReveal() {
  clearTimeout(timer)
  revealed.value = options.value.map((_, index) => index)
}
function turn(cursor: number) {
  const step = order.value[cursor]
  if (!step) return
  revealed.value = [...revealed.value, step.index]
  audioManager.reveal(step.quality)
  const next = order.value[cursor + 1]
  if (next) timer = setTimeout(() => turn(cursor + 1), next.quality >= 2 ? 570 : 360)
}
function reset() {
  clearTimeout(timer)
  revealed.value = []
  selected.value = null
  slot.value = null
  purgeUid.value = null
  compareOpen.value = false
  if (audioManager.settings.fast || window.matchMedia('(prefers-reduced-motion: reduce)').matches) skipReveal()
  else timer = setTimeout(() => turn(0), 470)
}
function choose(index: number) {
  selected.value = index
  slot.value = null
  purgeUid.value = null
  compareOpen.value = false
  playSound('select')
}
function backToChoices() {
  selected.value = null
  purgeUid.value = null
  compareOpen.value = false
  playSound('release')
}
function claim(target?: number) {
  const reward = chosen.value
  if (!reward || selected.value === null) return
  const arg = reward.kind === 'purge' ? (purgeUid.value ?? undefined) : target
  if (!takeOpportunity(props.player, selected.value, arg)) return
  playSound('reward')
  if (reward.quality >= 2) playSound(reward.quality === 3 ? 'legend' : 'rare')
  emit('claimed', reward.quality)
}
function pass() {
  if (!skipOpportunity(props.player)) return
  playSound('release')
}

const confirmDisabled = computed(() => {
  if (!chosen.value) return true
  if (isPurge.value) return !canPurge.value || purgeUid.value === null
  return false
})

const confirmLabel = computed(() => {
  if (!chosen.value) return '请选择一张机缘'
  if (isPurge.value) {
    if (!canPurge.value) return '牌库已达最低张数'
    if (purgeUid.value === null) return '请点选要舍弃的辅助牌'
    const card = cardByUid(props.player, purgeUid.value)
    return '确认舍弃 · ' + (card ? catalog[card.id].name : '')
  }
  return '确认领取 · ' + rewardTitle(chosen.value)
})

onMounted(() => dialog.value?.focus())
watch(() => props.player.pending, reset, { immediate: true })
watch(() => audioManager.settings.fast, value => { if (value) skipReveal() })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <Teleport to="body">
    <div class="ritual-overlay reward-overlay">
      <section ref="dialog" class="reward-dialog" :class="{ 'is-purge-mode': isPurge }" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="reward-heading" @keydown.esc="isPurge ? backToChoices() : skipReveal()">
        <!-- Dedicated Full-Screen Spacious Card Picker when selecting Purge (化繁为简) -->
        <template v-if="isPurge && chosen">
          <header class="purge-fullscreen-head">
            <button type="button" class="secondary purge-back-btn" @click="backToChoices">← 返回三选一</button>
            <div class="purge-fullscreen-title">
              <h2 id="reward-heading">化繁为简 · 选择要舍弃的辅助牌</h2>
              <p>{{ rewardText(chosen) }} · 牌库 {{ player.deck.length }} 张（最低 {{ progression.deck.min }} 张）</p>
            </div>
          </header>

          <div class="purge-fullscreen-grid" role="listbox" aria-label="牌库辅助牌列表">
            <GameCard v-for="card in purgeCandidates" :key="card.uid" class="purge-grid-card"
              :card="catalog[card.id]" size="compact"
              :quality="card.quality" :level="card.level" :stars="card.stars"
              :combat-level="strength(card)" campaign-growth
              :selected="purgeUid === card.uid"
              :select-order="purgeUid === card.uid ? 1 : undefined"
              :status="purgeUid === card.uid ? '待舍弃' : undefined"
              :aria-label="'舍弃 ' + catalog[card.id].name"
              @select="purgeUid = card.uid; playSound('select')" />
          </div>

          <footer class="reward-confirm">
            <div class="reward-actions-row">
              <button class="secondary reward-skip" type="button" @click="backToChoices">重选机缘</button>
              <button class="primary reward-claim" :disabled="confirmDisabled" @click="claim()">{{ confirmLabel }}</button>
            </div>
          </footer>
        </template>

        <!-- Standard 3-Choice Opportunity Reveal & Claim -->
        <template v-else>
          <div class="ritual-header">
            <div><p>第 {{ (player.pending?.stage ?? 0) + 1 }} 关 · 首通</p><h2 id="reward-heading">天赐机缘</h2></div>
            <button v-if="revealed.length < options.length" class="secondary" @click="skipReveal">跳过揭晓</button>
          </div>

          <!-- Mandatory Random Bonus Gift (non-selectable; may contain a negative/double-edged card!) -->
          <section v-if="gift" class="reward-gift-box" :class="{ 'is-curse-gift': giftIsCurse }" aria-label="随机赠予奖励">
            <div class="reward-gift-head">
              <span class="reward-gift-tag">{{ giftIsCurse ? '天命劫数 · 随机赠予（不可选）' : '额外天赐 · 随机赠予（不可选）' }}</span>
              <small>{{ giftIsCurse ? '将自动编入牌库 · 战斗中弃牌可本场放逐' : '随本次机缘自动纳入库存' }}</small>
            </div>
            <GameCard v-bind="opportunityFace(gift)" size="compact" horizontal :interactive="false" class="reward-gift-card"
              :status="giftIsCurse ? '必入牌库' : '自动获得'" />
          </section>

          <div class="reward-rail-label">
            <span>以下三选一</span>
            <small>选择一项机缘领取，或仅收下随机赠予</small>
          </div>
          <div class="reward-card-rail">
            <div v-for="(reward, index) in options" :key="index" class="reward-card-slot"
              :class="{ 'is-revealed': revealed.includes(index), 'reward-muted': selected !== null && selected !== index }"
              :data-quality="revealed.includes(index) ? reward.quality : undefined">
              <div v-if="!revealed.includes(index)" class="ritual-card-back" aria-label="待揭晓的机缘"><i>萬</i></div>
              <GameCard v-else v-bind="opportunityFace(reward)" size="large" horizontal class="ritual-reward-card"
                :selected="selected === index" :select-order="selected === index ? 1 : undefined"
                :aria-label="rewardTitle(reward) + ' · ' + qualityFor(reward.quality).name" @select="choose(index)" />
              <span v-if="revealed.includes(index) && reward.quality >= 2" class="rarity-particles" aria-hidden="true">
                <i v-for="ray in 8" :key="ray" :style="{ '--ray': 45 * ray + 'deg' }"></i>
              </span>
            </div>
          </div>

          <footer class="reward-confirm">
            <button v-if="comparison" class="text-button reward-compare-toggle" type="button" :aria-expanded="compareOpen" aria-controls="reward-comparison" @click="compareOpen = !compareOpen">
              {{ compareOpen ? '收起装备对比' : '查看装备对比 / 直接装备' }}<template v-if="!compareOpen && comparison.gained.length"> · 新增 {{ comparison.gained.join('、') }}</template>
            </button>
            <div v-if="comparison && compareOpen" id="reward-comparison" class="reward-compare">
              <div v-if="comparisons.length > 1" class="collection-actions">
                <button v-for="item in comparisons" :key="item.slot" class="secondary" :aria-pressed="item.slot === comparison.slot" @click="slot = item.slot">{{ gearSlots[item.slot] }} {{ item.slot - 3 }}</button>
              </div>
              <p>当前{{ gearSlots[comparison.slot] }} · {{ catalog[comparison.old.id].name }} · Lv.{{ comparison.old.level + 1 }} · ★{{ comparison.old.stars }}</p>
              <p>{{ formatCardText(describe(catalog[comparison.old.id], strength(comparison.old), true)) }}</p>
              <p>参考伤害 {{ comparison.before.damage }} → {{ comparison.after.damage }}</p>
              <p>装备共鸣 ×{{ formatMultiplier(comparison.before.gearR) }} → ×{{ formatMultiplier(comparison.after.gearR) }}</p>
              <p>新增共鸣 {{ comparison.gained.join('、') || '无' }} · 失去共鸣 {{ comparison.lost.join('、') || '无' }}</p>
              <button class="primary reward-equip" @click="claim(comparison.slot)">领取并直接装备至{{ gearSlots[comparison.slot] }}</button>
            </div>
            <div class="reward-actions-row">
              <button class="secondary reward-skip" type="button" @click="pass">{{ gift ? '仅领赠予' : '放弃机缘' }}</button>
              <button class="primary reward-claim" :disabled="confirmDisabled" @click="claim()">{{ confirmLabel }}</button>
            </div>
          </footer>
        </template>
      </section>
    </div>
  </Teleport>
</template>
