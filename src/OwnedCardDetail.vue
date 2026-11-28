<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  activeRulesFor, canConfigure, canEquip, cardByUid, chooseBranch,
  compareOwnedEquipment, cultivateCard, dustForNextLevel,
  equipCard, itemDescription, items, levelThreshold, pendingBranches,
  qualityFor, raiseStar, starPlan, strength,
  unequipTreasure, useItem
} from './campaign'
import type { OwnedCard, Player } from './campaign'
import {
  branchChoices, branchLevels, catalog, describe, describeEffects,
  gearSlots, manualById, TREASURE_SLOT_INDEX, treasureById
} from './engine'
import { cardRuleMismatchReason, compareManualRules, masteryInfoFor, resolveBattleRules } from './rules'
import { progression, realmFor } from './world'
import GameCard from './GameCard.vue'
import ElementTotem from './components/ElementTotem.vue'
import { playSound } from './sound'
import { formatCardText } from './combat-ui'
import { opportunityConfig } from './corruptions'

const props = defineProps<{ player: Player; card: OwnedCard; slot?: number; dismissible?: boolean }>()
const emit = defineEmits<{ upgraded: []; dismiss: []; equipped: [uid: number] }>()

const definition = computed(() => catalog[props.card.id])
const manualCfg = computed(() => manualById[props.card.id])
const treasureCfg = computed(() => treasureById[props.card.id])
const currentRules = computed(() => activeRulesFor(props.player))
const equippedManualId = computed(() => cardByUid(props.player, props.player.gear[0])?.id ?? 'breath')
const equippedWeaponKind = computed(() => {
  const equipCardObj = cardByUid(props.player, props.player.gear[1])
  return equipCardObj ? catalog[equipCardObj.id]?.weapon : undefined
})
const auxMismatchReason = computed(() =>
  definition.value.slot === '辅助' ? cardRuleMismatchReason(definition.value, currentRules.value, equippedWeaponKind.value) : null
)
const manualMastery = computed(() =>
  definition.value.slot === '主功法'
    ? masteryInfoFor(props.card.id, props.player.manualMastery?.[props.card.id] ?? 0)
    : null
)

function slotLabel(slotIndex: number) {
  return slotIndex === TREASURE_SLOT_INDEX ? '法宝' : (gearSlots[slotIndex] ?? '装备')
}

function rulesForCandidateManual(manualId: string) {
  const realm = realmFor(props.player.realm)
  const treasureId = props.player.treasure !== null ? cardByUid(props.player, props.player.treasure)?.id ?? null : null
  return resolveBattleRules({
    manualId,
    manualClears: props.player.manualMastery?.[manualId] ?? 0,
    treasureId,
    realmHandBonus: realm.handBonus,
    realmRedrawBonus: realm.redrawBonus
  })
}

const candidateRuleDiff = computed(() => {
  if (definition.value.slot !== '主功法' || props.card.id === equippedManualId.value) return null
  const nextRules = rulesForCandidateManual(props.card.id)
  return {
    rows: compareManualRules(currentRules.value, nextRules),
    nextRules,
    closesTreasure: currentRules.value.treasureSlots >= 1 && nextRules.treasureSlots === 0 && props.player.treasure !== null,
    exceedsDeckCap: props.player.deck.length > nextRules.deckCapacity
  }
})

const swapManualDiffMap = computed(() => {
  const map = new Map<number, { summary: string; changed: { label: string; before: string; after: string }[]; closesTreasure: boolean; exceedsDeckCap: boolean }>()
  if (props.slot !== 0) return map
  for (const item of replacements.value) {
    const nextRules = rulesForCandidateManual(item.id)
    const rows = compareManualRules(currentRules.value, nextRules).filter(r => r.changed)
    map.set(item.uid, {
      summary: manualById[item.id]?.restrictionHint ?? '',
      changed: rows,
      closesTreasure: currentRules.value.treasureSlots >= 1 && nextRules.treasureSlots === 0 && props.player.treasure !== null,
      exceedsDeckCap: props.player.deck.length > nextRules.deckCapacity
    })
  }
  return map
})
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
const atLevelCap = computed(() => props.card.level >= opportunityConfig.maxCardLevel)
const nextLevelDescription = computed(() => atLevelCap.value ? ''
  : formatCardText(describe(definition.value, strength(props.card) + 1, true)))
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
})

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
function removeTreasure() {
  if (unequipTreasure(props.player)) {
    playSound('release')
    emit('dismiss')
  }
}
function upgrade() {
  if (raiseStar(props.player, props.card.uid)) {
    playSound('cataclysm')
    emit('upgraded')
  }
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
        更换{{ slotLabel(slot!) }}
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
        <div v-if="slot === TREASURE_SLOT_INDEX && canConfigure(player)" class="collection-actions" style="margin-bottom: 8px;">
          <button type="button" class="secondary" @click="removeTreasure">卸下当前法宝（返库保留培养）</button>
        </div>
        <p v-if="!canConfigure(player)" class="sheet-notice">战斗进行中，请在战斗结束后更换装备。</p>
        <p v-else-if="!replacements.length" class="sheet-notice">当前暂无可更换的同槽位（{{ slotLabel(slot) }}）装备。可通过首通机缘获取更多同槽位装备进入牌库。</p>
        <div v-else class="gear-candidate-list gear-candidate-list--spacious">
          <div v-for="replacement in replacements" :key="replacement.uid" class="swap-candidate-row">
            <GameCard :card="catalog[replacement.id]" size="compact" horizontal
              :quality="replacement.quality" :level="replacement.level" :stars="replacement.stars"
              :combat-level="strength(replacement)" campaign-growth
              :status="replacementMeta.get(replacement.uid)?.text"
              :aria-label="'装备 ' + catalog[replacement.id].name" @select="setGear(slot, replacement.uid)" />
            <div v-if="slot === 0 && swapManualDiffMap.get(replacement.uid)" class="swap-rule-diff">
              <div class="swap-rule-diff__chips">
                <span v-if="manualById[replacement.id]" class="diff-school">{{ manualById[replacement.id].school }}</span>
                <span v-for="row in swapManualDiffMap.get(replacement.uid)!.changed" :key="row.label" class="diff-chip">
                  {{ row.label }} {{ row.before }} → <b>{{ row.after }}</b>
                </span>
              </div>
              <p v-if="swapManualDiffMap.get(replacement.uid)!.closesTreasure" class="diff-warn">⚠ 切换后法宝槽关闭，已装备法宝将自动返库（不丢失培养）</p>
              <p v-if="swapManualDiffMap.get(replacement.uid)!.exceedsDeckCap" class="diff-warn">⚠ 切换后需将牌组调整至 {{ rulesForCandidateManual(replacement.id).deckCapacity }} 张（不删除卡牌）</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Tab 2: Cultivate / Level / Star / Branches / Deck / Salvage -->
      <div v-else-if="activeTab === 'cultivate'" class="owned-sheet__pane">
        <!-- Candidate Manual Side-by-Side Rule Comparison (when inspecting another manual from collection) -->
        <div v-if="candidateRuleDiff" class="cultivation-section rule-diff-panel">
          <h3>主功法规则对比 · {{ catalog[equippedManualId]?.name }} → {{ definition.name }}</h3>
          <p v-if="manualCfg" class="sheet-tip">{{ manualCfg.school }} · {{ manualCfg.summary }}</p>
          <table class="rule-diff-table">
            <thead>
              <tr><th>规则项</th><th>当前功法</th><th>目标功法</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in candidateRuleDiff.rows" :key="row.label" :class="{ 'is-changed': row.changed }">
                <td>{{ row.label }}</td>
                <td>{{ row.before }}</td>
                <td><strong>{{ row.after }}</strong></td>
              </tr>
            </tbody>
          </table>
          <p v-if="candidateRuleDiff.closesTreasure" class="diff-warn">⚠ 切换后法宝槽将关闭，当前法宝将自动返库（保留等级/星级）。</p>
          <p v-if="candidateRuleDiff.exceedsDeckCap" class="diff-warn">⚠ 当前牌组 {{ player.deck.length }} 张超出目标容量 {{ candidateRuleDiff.nextRules.deckCapacity }} 张，切换后可一键推荐精简（绝不删除卡牌）。</p>
        </div>

        <div v-if="manualMastery" class="cultivation-section">
          <h3>功法熟练度 · {{ manualMastery.stage }}（{{ manualMastery.clears }} 胜）</h3>
          <p class="sheet-tip">{{ manualMastery.bonus.summary }}<template v-if="manualMastery.nextStage"> · 下一阶段「{{ manualMastery.nextStage }}」需 {{ manualMastery.nextClears }} 胜</template></p>
          <progress :value="manualMastery.nextClears ? manualMastery.clears : 80" :max="manualMastery.nextClears ?? 80" aria-label="功法熟练度"></progress>
        </div>

        <div class="cultivation-section">
          <h3>等级与升星</h3>
          <p class="cultivate-meta-line">
            经验 <strong>{{ card.xp }} / {{ levelThreshold(card.level) }}</strong> · 星级 <strong>★{{ card.stars }}</strong> · 蕴灵砂 <strong>{{ player.items.dust }}</strong> · 星粹 <strong>{{ player.items.essence }}</strong>
          </p>
          <progress :value="card.xp" :max="levelThreshold(card.level)" aria-label="卡牌经验"></progress>
          <div class="collection-actions">
            <button class="secondary" :disabled="atLevelCap || !canConfigure(player) || player.items.dust < 1" @click="injectDust(1)">注入 ×1</button>
            <button class="secondary" :disabled="atLevelCap || !canConfigure(player) || player.items.dust < 5" @click="injectDust(5)">注入 ×5</button>
            <button class="primary" :disabled="atLevelCap || !canConfigure(player) || player.items.dust < nextLevelDust" @click="injectDust(nextLevelDust)">升 1 级（{{ nextLevelDust }}砂）</button>
            <button v-for="item in xpItems" :key="item.id" class="secondary"
              :disabled="atLevelCap || !canConfigure(player) || !(player.items[item.id] > 0)" :title="itemDescription(item)"
              @click="useItem(player, item.id, card.uid) && playSound('reward')">服用{{ item.name }}（{{ player.items[item.id] ?? 0 }}）</button>
            <button class="primary" :disabled="!plan.enabled" @click="upgrade">升星</button>
          </div>
          <p v-if="atLevelCap" class="sheet-tip">已达等级上限。</p>
          <p v-else class="sheet-tip">Lv.{{ card.level + 2 }} 效果预览 · {{ nextLevelDescription }}</p>
          <p v-if="!canConfigure(player)" class="sheet-tip">请在战斗结束后培养或更换装备。</p>
          <p v-else-if="!realmFor(player.realm).canStar" class="sheet-tip">筑基后解锁升星。</p>
          <p v-else-if="plan.needed" class="sheet-tip">升星需卡牌达到 Lv.{{ plan.minLevelRequired + 1 }} 并消耗 {{ plan.cost }} 枚星粹（缺星粹可用 2 枚破境玉替代）。</p>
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
          <h3>牌库与装备</h3>
          <p v-if="definition.curse && card.bound" class="sheet-tip sheet-tip--curse">
            天命羁绊：战斗中弃掉这张劫煞牌可本场放逐，也可通过「去芜存菁」机缘永久遗忘。
          </p>
          <p v-else-if="definition.curse" class="sheet-tip">
            永久劫煞牌：已自动在牌库中参与战斗；升级仅强化正面出招效果，不消除核心反噬与资源代价。
          </p>
          <p v-else-if="definition.slot === '辅助'" class="sheet-tip">
            已自动加入牌库参与战斗，可通过胜利后的「去芜存菁」机缘遗忘。
          </p>
          <p v-if="auxMismatchReason" class="sheet-tip diff-warn">
            ⚠ 不适配当前功法：{{ auxMismatchReason }}。
          </p>
          <div v-if="definition.slot !== '辅助'" class="collection-actions">
            <template v-if="definition.slot === '法宝'">
              <button v-if="player.treasure === card.uid" class="secondary" :disabled="!canConfigure(player)" @click="removeTreasure">卸下法宝</button>
              <button v-else class="secondary" :disabled="!canEquip(player, TREASURE_SLOT_INDEX, card)" @click="setGear(TREASURE_SLOT_INDEX, card.uid)">
                {{ currentRules.treasureSlots >= 1 ? '装备至法宝槽' : '当前功法未开放法宝槽' }}
              </button>
            </template>
            <template v-else>
              <button v-for="(name, index) in gearSlots" v-show="name === definition.slot" :key="index" class="secondary"
                :disabled="!canEquip(player, index, card)" @click="setGear(index, card.uid)">
                装备至{{ name }}
              </button>
            </template>
          </div>
        </div>
      </div>

      <!-- Tab 3: Full Collector Portrait & Tags -->
      <div v-else class="owned-sheet__pane owned-sheet__pane--detail">
        <GameCard :card="definition" size="large" class="detail-portrait" :interactive="Boolean(dismissible)"
          :aria-label="dismissible ? '关闭' + definition.name + '详情' : undefined" @select="emit('dismiss')"
          :quality="card.quality" :level="card.level" :stars="card.stars" :combat-level="strength(card)" campaign-growth />
        <p class="reward-quality-label" :data-quality="card.quality">
          {{ qualityFor(card.quality).name }} · {{ definition.element }} · {{ definition.slot }}<template v-if="manualCfg"> · {{ manualCfg.school }}</template> · Lv.{{ card.level + 1 }} · ★{{ card.stars }} · {{ definition.tags.join(' / ') }}
        </p>
        <p v-if="manualCfg" class="detail-full-desc">{{ manualCfg.summary }}</p>
        <p v-else-if="treasureCfg" class="detail-full-desc">{{ treasureCfg.summary }}</p>
        <p class="detail-full-desc">{{ formatCardText(describe(definition, strength(card), true)) }}</p>
      </div>
    </div>
  </div>
</template>
