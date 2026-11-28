<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { catalog, describe, gearSlots, manualById, TREASURE_SLOT_INDEX } from './engine'
import {
  activeRulesFor, cardByUid, cardTotalXp, compareEquipment, forgetRefundDust,
  levelThreshold, minForgetAuxFloor, qualityFor, rewardText, rewardTitle,
  skipOpportunity, strength, takeOpportunity
} from './campaign'
import type { Player } from './campaign'
import { opportunityConfig, riskBoonById } from './corruptions'
import { compareManualRules, resolveBattleRules } from './rules'
import { realmFor } from './world'
import GameCard from './GameCard.vue'
import { opportunityFace } from './card-visuals'
import { formatCardText, formatMultiplier } from './combat-ui'
import { audioManager, playSound } from './sound'

const props = defineProps<{ player: Player }>()
const emit = defineEmits<{ claimed: [quality: number] }>()

const options = computed(() => props.player.pending?.choices ?? [])
const order = computed(() => options.value.map((reward, index) => ({ index, quality: reward.quality }))
  .sort((a, b) => a.quality - b.quality || a.index - b.index))
const revealed = ref<number[]>([])
const selected = ref<number | null>(null)
const slot = ref<number | null>(null)
const primaryUid = ref<number | null>(null)
const secondaryUid = ref<number | null>(null)
const compareOpen = ref(false)
const dialog = ref<HTMLElement>()

const chosen = computed(() => selected.value === null ? undefined : options.value[selected.value])
const isForget = computed(() => chosen.value?.kind === 'forget' || chosen.value?.kind === 'purge')
const isLevelPick = computed(() => chosen.value?.kind === 'level-pick')
const isXpTransfer = computed(() => chosen.value?.kind === 'xp-transfer')
const isSecondaryPicker = computed(() => isForget.value || isLevelPick.value || isXpTransfer.value)

const forgetFloor = computed(() => minForgetAuxFloor(activeRulesFor(props.player, { ignoreBoons: true })))
const canForget = computed(() => props.player.deck.length > forgetFloor.value)
const forgetCandidates = computed(() => props.player.deck
  .map(uid => cardByUid(props.player, uid))
  .filter((card): card is NonNullable<typeof card> => Boolean(card))
  .sort((a, b) => strength(a) - strength(b) || a.quality - b.quality || a.level - b.level))

const levelPickCandidates = computed(() => props.player.collection
  .filter(card => card.level < opportunityConfig.maxCardLevel)
  .sort((a, b) => strength(b) - strength(a) || b.level - a.level))

const transferSourceCandidates = computed(() => props.player.collection
  .filter(card => cardTotalXp(card, levelThreshold) >= opportunityConfig.transfer.minSourceXp)
  .sort((a, b) => cardTotalXp(b, levelThreshold) - cardTotalXp(a, levelThreshold)))

const transferTargetCandidates = computed(() => props.player.collection
  .filter(card => card.uid !== primaryUid.value && card.level < opportunityConfig.maxCardLevel)
  .sort((a, b) => strength(b) - strength(a) || b.quality - a.quality))

const chosenRiskBoon = computed(() =>
  chosen.value?.kind === 'risk-boon' ? riskBoonById[chosen.value.id] ?? null : null
)

const comparisons = computed(() => {
  if (!chosen.value) return []
  const isUnlock = chosen.value.kind === 'unlock-card' || chosen.value.kind === 'unlock-manual' || chosen.value.kind === 'unlock-treasure' ||
    chosen.value.kind === 'gear' || chosen.value.kind === 'relic'
  if (!isUnlock) return []
  const indices = [...gearSlots.keys(), TREASURE_SLOT_INDEX]
  return indices.flatMap(index => {
    const value = compareEquipment(props.player, chosen.value!, index)
    return value ? [{ slot: index, ...value }] : []
  })
})
const comparison = computed(() => comparisons.value.find(item => item.slot === slot.value) ?? comparisons.value[0])
const manualRuleDiff = computed(() => {
  if (!chosen.value || (chosen.value.kind !== 'unlock-manual' && chosen.value.kind !== 'gear')) return null
  const def = catalog[chosen.value.id]
  if (!def || def.slot !== '主功法') return null
  const current = activeRulesFor(props.player, { ignoreBoons: true })
  const realm = realmFor(props.player.realm)
  const next = resolveBattleRules({
    manualId: chosen.value.id,
    manualClears: props.player.manualMastery?.[chosen.value.id] ?? 0,
    treasureId: props.player.treasure !== null ? cardByUid(props.player, props.player.treasure)?.id ?? null : null,
    realmHandBonus: realm.handBonus,
    realmRedrawBonus: realm.redrawBonus
  })
  return {
    school: manualById[chosen.value.id]?.school,
    summary: manualById[chosen.value.id]?.summary,
    rows: compareManualRules(current, next).filter(r => r.changed)
  }
})

function slotTitle(s: number) {
  return s === TREASURE_SLOT_INDEX ? '法宝' : (gearSlots[s] ?? '装备')
}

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
  if (next) timer = setTimeout(() => turn(cursor + 1), next.quality >= 2 ? 480 : 300)
}
function reset() {
  clearTimeout(timer)
  revealed.value = []
  selected.value = null
  slot.value = null
  primaryUid.value = null
  secondaryUid.value = null
  compareOpen.value = false
  if (audioManager.settings.fast || window.matchMedia('(prefers-reduced-motion: reduce)').matches) skipReveal()
  else timer = setTimeout(() => turn(0), 360)
}
function choose(index: number) {
  selected.value = index
  slot.value = null
  primaryUid.value = null
  secondaryUid.value = null
  compareOpen.value = false
  playSound('select')
}
function backToChoices() {
  selected.value = null
  primaryUid.value = null
  secondaryUid.value = null
  compareOpen.value = false
  playSound('release')
}
function claim(equipSlot?: number) {
  const reward = chosen.value
  if (!reward || selected.value === null) return
  const arg1 = isSecondaryPicker.value ? (primaryUid.value ?? undefined) : equipSlot
  const arg2 = isXpTransfer.value ? (secondaryUid.value ?? undefined) : undefined
  if (!takeOpportunity(props.player, selected.value, arg1, arg2)) return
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
  if (isForget.value) return !canForget.value || primaryUid.value === null
  if (isLevelPick.value) return primaryUid.value === null
  if (isXpTransfer.value) return primaryUid.value === null || secondaryUid.value === null
  return false
})

const confirmLabel = computed(() => {
  if (!chosen.value) return '请选择一项机缘'
  if (isForget.value) {
    if (!canForget.value) return `辅助牌已达最低 ${forgetFloor.value} 张`
    if (primaryUid.value === null) return '请点选要遗忘的辅助牌'
    const card = cardByUid(props.player, primaryUid.value)
    const refund = card ? forgetRefundDust(card) : 0
    return `确认遗忘 · ${card ? catalog[card.id].name : ''}${refund > 0 ? `（返${refund}砂）` : ''}`
  }
  if (isLevelPick.value) {
    if (primaryUid.value === null) return '请点选要升级的卡牌'
    const card = cardByUid(props.player, primaryUid.value)
    return `确认升级 · ${card ? catalog[card.id].name : ''}（Lv.${(card?.level ?? 0) + 1}→Lv.${(card?.level ?? 0) + 2}）`
  }
  if (isXpTransfer.value) {
    if (primaryUid.value === null) return '第一步：点选转出经验的源牌'
    if (secondaryUid.value === null) return '第二步：点选接收经验的目标牌'
    const src = cardByUid(props.player, primaryUid.value)
    const dst = cardByUid(props.player, secondaryUid.value)
    return `确认传承 · ${src ? catalog[src.id].name : ''} → ${dst ? catalog[dst.id].name : ''}`
  }
  return '确认领取 · ' + rewardTitle(chosen.value, props.player)
})

const subtitle = computed(() =>
  options.value.length === 5 ? '鸿运当头 · 五种机缘，择其一。' : '三种机缘，择其一。'
)

onMounted(() => dialog.value?.focus())
watch(() => props.player.pending, reset, { immediate: true })
watch(() => audioManager.settings.fast, value => { if (value) skipReveal() })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <Teleport to="body">
    <div class="ritual-overlay reward-overlay">
      <section ref="dialog" class="reward-dialog" :class="{ 'is-purge-mode': isSecondaryPicker }" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="reward-heading" @keydown.esc="isSecondaryPicker ? backToChoices() : skipReveal()">
        <!-- Secondary Picker 1: 去芜存菁 (Forget permanent auxiliary card) -->
        <template v-if="isForget && chosen">
          <header class="purge-fullscreen-head">
            <button type="button" class="secondary purge-back-btn" @click="backToChoices">← 返回天赐机缘</button>
            <div class="purge-fullscreen-title">
              <h2 id="reward-heading">去芜存菁 · 选择要遗忘的辅助牌</h2>
              <p>
                当前辅助牌 {{ player.deck.length }} 张 → 遗忘后 <strong>{{ Math.max(forgetFloor, player.deck.length - 1) }}</strong> 张（最低保留 {{ forgetFloor }} 张 · 返还 70% 已投入蕴灵砂）
              </p>
            </div>
          </header>

          <div class="purge-fullscreen-grid" role="listbox" aria-label="可遗忘辅助牌列表">
            <GameCard v-for="card in forgetCandidates" :key="card.uid" class="purge-grid-card"
              :card="catalog[card.id]" size="compact"
              :quality="card.quality" :level="card.level" :stars="card.stars"
              :combat-level="strength(card)" campaign-growth
              :selected="primaryUid === card.uid"
              :select-order="primaryUid === card.uid ? 1 : undefined"
              :status="primaryUid === card.uid ? '待遗忘' : (forgetRefundDust(card) > 0 ? `返 ${forgetRefundDust(card)} 砂` : '可遗忘')"
              :aria-label="'遗忘 ' + catalog[card.id].name"
              @select="primaryUid = card.uid; playSound('select')" />
          </div>

          <footer class="reward-confirm">
            <div class="reward-actions-row">
              <button class="secondary reward-skip" type="button" @click="backToChoices">重选机缘</button>
              <button class="primary reward-claim" :disabled="confirmDisabled" @click="claim()">{{ confirmLabel }}</button>
            </div>
          </footer>
        </template>

        <!-- Secondary Picker 2: 醍醐灌顶 (Pick owned card +1 level) -->
        <template v-else-if="isLevelPick && chosen">
          <header class="purge-fullscreen-head">
            <button type="button" class="secondary purge-back-btn" @click="backToChoices">← 返回天赐机缘</button>
            <div class="purge-fullscreen-title">
              <h2 id="reward-heading">醍醐灌顶 · 选择直升 1 级的卡牌</h2>
              <p>任选 1 张已有卡牌立即提升 1 级，直接增强后续实战数值。</p>
            </div>
          </header>

          <div class="purge-fullscreen-grid" role="listbox" aria-label="可升级卡牌列表">
            <GameCard v-for="card in levelPickCandidates" :key="card.uid" class="purge-grid-card"
              :card="catalog[card.id]" size="compact"
              :quality="card.quality" :level="card.level" :stars="card.stars"
              :combat-level="strength(card)" campaign-growth
              :selected="primaryUid === card.uid"
              :select-order="primaryUid === card.uid ? 1 : undefined"
              :status="`Lv.${card.level + 1} → Lv.${card.level + 2}`"
              :aria-label="'升级 ' + catalog[card.id].name"
              @select="primaryUid = card.uid; playSound('select')" />
          </div>

          <footer class="reward-confirm">
            <div class="reward-actions-row">
              <button class="secondary reward-skip" type="button" @click="backToChoices">重选机缘</button>
              <button class="primary reward-claim" :disabled="confirmDisabled" @click="claim()">{{ confirmLabel }}</button>
            </div>
          </footer>
        </template>

        <!-- Secondary Picker 3: 破而后立 (Transfer 80% XP from source -> target) -->
        <template v-else-if="isXpTransfer && chosen">
          <header class="purge-fullscreen-head">
            <button type="button" class="secondary purge-back-btn" @click="primaryUid !== null ? (primaryUid = null, secondaryUid = null) : backToChoices()">
              {{ primaryUid !== null ? '← 重选源牌' : '← 返回天赐机缘' }}
            </button>
            <div class="purge-fullscreen-title">
              <h2 id="reward-heading">破而后立 · {{ primaryUid === null ? '第一步：选转出经验的源牌' : '第二步：选接收经验的目标牌' }}</h2>
              <p v-if="primaryUid === null">转出该牌 80% 累计经验（原牌扣除对应经验，不会凭空复制）。</p>
              <p v-else>
                源牌：<strong>{{ catalog[cardByUid(player, primaryUid)!.id].name }}</strong>（可传承 {{ Math.floor(cardTotalXp(cardByUid(player, primaryUid)!, levelThreshold) * 0.8) }} 经验）
              </p>
            </div>
          </header>

          <div class="purge-fullscreen-grid" role="listbox" aria-label="经验传承卡牌列表">
            <template v-if="primaryUid === null">
              <GameCard v-for="card in transferSourceCandidates" :key="card.uid" class="purge-grid-card"
                :card="catalog[card.id]" size="compact"
                :quality="card.quality" :level="card.level" :stars="card.stars"
                :combat-level="strength(card)" campaign-growth
                :status="`可转 ${Math.floor(cardTotalXp(card, levelThreshold) * 0.8)} 经验`"
                @select="primaryUid = card.uid; secondaryUid = null; playSound('select')" />
            </template>
            <template v-else>
              <GameCard v-for="card in transferTargetCandidates" :key="card.uid" class="purge-grid-card"
                :card="catalog[card.id]" size="compact"
                :quality="card.quality" :level="card.level" :stars="card.stars"
                :combat-level="strength(card)" campaign-growth
                :selected="secondaryUid === card.uid"
                :select-order="secondaryUid === card.uid ? 2 : undefined"
                :status="secondaryUid === card.uid ? '接收传承' : `Lv.${card.level + 1}`"
                @select="secondaryUid = card.uid; playSound('select')" />
            </template>
          </div>

          <footer class="reward-confirm">
            <div class="reward-actions-row">
              <button class="secondary reward-skip" type="button" @click="backToChoices">重选机缘</button>
              <button class="primary reward-claim" :disabled="confirmDisabled" @click="claim()">{{ confirmLabel }}</button>
            </div>
          </footer>
        </template>

        <!-- Standard TianCi JiYuan 3-Choice (or 5-Choice under 鸿运当头) Reveal & Claim -->
        <template v-else>
          <div class="ritual-header">
            <div>
              <p>第 {{ (player.pending?.stage ?? 0) + 1 }} 关 · 胜出机缘</p>
              <h2 id="reward-heading">天赐机缘</h2>
            </div>
            <button v-if="revealed.length < options.length" class="secondary" @click="skipReveal">跳过揭晓</button>
          </div>

          <div class="reward-rail-label">
            <span>{{ subtitle }}</span>
            <small v-if="player.bonusRewardsRemaining > 0">天道试炼奖励 · 领完后还可再领 {{ player.bonusRewardsRemaining }} 次</small>
            <small v-else>选择一项领取，或放弃本次机缘</small>
          </div>

          <div class="reward-card-rail" :class="{ 'reward-card-rail--five': options.length > 3 }">
            <div v-for="(reward, index) in options" :key="index" class="reward-card-slot"
              :class="{ 'is-revealed': revealed.includes(index), 'reward-muted': selected !== null && selected !== index }"
              :data-quality="revealed.includes(index) ? reward.quality : undefined">
              <div v-if="!revealed.includes(index)" class="ritual-card-back" aria-label="待揭晓的机缘"><i>萬</i></div>
              <GameCard v-else v-bind="opportunityFace(reward, player)" size="compact" class="ritual-reward-card"
                :selected="selected === index" :select-order="selected === index ? 1 : undefined"
                :aria-label="rewardTitle(reward, player) + ' · ' + qualityFor(reward.quality).name" @select="choose(index)" />
              <span v-if="revealed.includes(index) && reward.quality >= 2" class="rarity-particles" aria-hidden="true">
                <i v-for="ray in 8" :key="ray" :style="{ '--ray': 45 * ray + 'deg' }"></i>
              </span>
            </div>
          </div>

          <footer class="reward-confirm">
            <div v-if="chosenRiskBoon" class="risk-boon-summary" role="note">
              <span class="risk-boon-summary__gain">✦ 收益：{{ chosenRiskBoon.benefitText }}</span>
              <span class="risk-boon-summary__cost">⚠ 代价：{{ chosenRiskBoon.costText }}</span>
            </div>
            <button v-if="comparison" class="text-button reward-compare-toggle" type="button" :aria-expanded="compareOpen" aria-controls="reward-comparison" @click="compareOpen = !compareOpen">
              {{ compareOpen ? '收起装备对比' : '查看装备对比 / 直接装备' }}<template v-if="!compareOpen && comparison.gained.length"> · 新增 {{ comparison.gained.join('、') }}</template>
            </button>
            <div v-if="comparison && compareOpen" id="reward-comparison" class="reward-compare">
              <div v-if="manualRuleDiff" class="swap-rule-diff">
                <p v-if="manualRuleDiff.summary"><strong>{{ manualRuleDiff.school }}</strong> · {{ manualRuleDiff.summary }}</p>
                <div v-if="manualRuleDiff.rows.length" class="swap-rule-diff__chips">
                  <span v-for="row in manualRuleDiff.rows" :key="row.label" class="diff-chip">
                    {{ row.label }} {{ row.before }} → <b>{{ row.after }}</b>
                  </span>
                </div>
              </div>
              <p v-if="comparison.old">当前{{ slotTitle(comparison.slot) }} · {{ catalog[comparison.old.id].name }} · Lv.{{ comparison.old.level + 1 }} · ★{{ comparison.old.stars }}</p>
              <p v-else>当前{{ slotTitle(comparison.slot) }}槽为空（已开放）</p>
              <p v-if="comparison.old">{{ formatCardText(describe(catalog[comparison.old.id], strength(comparison.old), true)) }}</p>
              <p>参考伤害 {{ comparison.before.damage }} → {{ comparison.after.damage }}</p>
              <p>装备共鸣 ×{{ formatMultiplier(comparison.before.gearR) }} → ×{{ formatMultiplier(comparison.after.gearR) }}</p>
              <p>新增共鸣 {{ comparison.gained.join('、') || '无' }} · 失去共鸣 {{ comparison.lost.join('、') || '无' }}</p>
              <button class="primary reward-equip" @click="claim(comparison.slot)">领取并直接装备至{{ slotTitle(comparison.slot) }}</button>
            </div>
            <div class="reward-actions-row">
              <button class="secondary reward-skip" type="button" @click="pass">放弃机缘</button>
              <button class="primary reward-claim" :disabled="confirmDisabled" @click="claim()">{{ confirmLabel }}</button>
            </div>
          </footer>
        </template>
      </section>
    </div>
  </Teleport>
</template>
