<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  activeRulesFor, applyDeckTrim, breakRealm, breakthroughReady, cardByUid, cardPity,
  canConfigure, cultivateCard, deckCapacityFor, dustForNextLevel, isDeckOverCapacity,
  itemDescription, items, levelThreshold, pendingBranches, recentTrainingStages,
  recommendDeckUids, setDaoArt,
  starPlan, strength, trainingRemaining, useItem
} from './campaign'
import type { OwnedCard, Player } from './campaign'
import { cards, catalog, curseCards, daoArtById, daoArts, describe, manualById, resonances, treasureById } from './engine'
import type { Card, DaoArtId } from './engine'
import type { ManualSchool } from './types'
import { cardRuleMismatchReason, masteryInfoFor } from './rules'
import { encounterFor, progression, realmFor, realmName, realmPower } from './world'
import { playSound } from './sound'
import OwnedCardDetail from './OwnedCardDetail.vue'
import ChroniclePanel from './ChroniclePanel.vue'
import GameCard from './GameCard.vue'
import GameSelect from './components/GameSelect.vue'
import { collectionStats } from './chronicle'

const props = defineProps<{ tab: string; player: Player | null }>()
const emit = defineEmits<{ train: [stage: number]; trial: []; challenge: []; breakthrough: [] }>()

const trainingStage = ref<number | ''>('')
const filter = ref('')
const slotFilter = ref('all')
const schoolFilter = ref<string>('all')
const qualityFilter = ref(-1)
const statusFilter = ref<'all' | 'actionable' | 'equipped' | 'unused'>('all')
const sortMode = ref<'strength' | 'quality' | 'level' | 'recent'>('strength')
const cultivateView = ref<'growth' | 'chronicle'>('growth')
const selected = ref<number | null>(null)
const guideDetail = ref<Card | null>(null)
const guideDialog = ref<HTMLElement>()
const detailDialog = ref<HTMLElement>()
const upgradePickerItemId = ref<string | null>(null)
const upgradePickerFilter = ref<'all' | 'equipped' | 'gear' | 'aux'>('equipped')
const upgradePickerDialog = ref<HTMLElement>()

watch(() => props.tab, () => {
  filter.value = ''
  slotFilter.value = 'all'
  schoolFilter.value = 'all'
  qualityFilter.value = -1
  statusFilter.value = 'all'
  cultivateView.value = 'growth'
  selected.value = null
  guideDetail.value = null
  upgradePickerItemId.value = null
})

watch(upgradePickerItemId, async value => {
  if (value) {
    await nextTick()
    upgradePickerDialog.value?.focus({ preventScroll: true })
  }
})

watch(guideDetail, async value => {
  if (value) {
    await nextTick()
    guideDialog.value?.focus({ preventScroll: true })
  }
})
watch(selected, async value => {
  if (value !== null) {
    await nextTick()
    detailDialog.value?.focus({ preventScroll: true })
  }
})

const stats = computed(() => props.player ? collectionStats(props.player) : null)
const activeRules = computed(() => props.player ? activeRulesFor(props.player) : null)
const deckCap = computed(() => props.player ? deckCapacityFor(props.player) : 12)
const deckOverCap = computed(() => Boolean(props.player && isDeckOverCapacity(props.player)))
const equippedManualCard = computed(() => props.player ? cardByUid(props.player, props.player.gear[0]) : undefined)
const equippedEquipCard = computed(() => props.player ? cardByUid(props.player, props.player.gear[1]) : undefined)
const equippedMoveCard = computed(() => props.player ? cardByUid(props.player, props.player.gear[2]) : undefined)
const equippedTreasureCard = computed(() => props.player && props.player.treasure !== null ? cardByUid(props.player, props.player.treasure) : undefined)
const currentWeaponKind = computed(() => equippedEquipCard.value ? catalog[equippedEquipCard.value.id]?.weapon : undefined)
const activeManualCfg = computed(() => equippedManualCard.value ? manualById[equippedManualCard.value.id] : undefined)
const manualMastery = computed(() => {
  if (!props.player || !equippedManualCard.value) return null
  return masteryInfoFor(equippedManualCard.value.id, props.player.manualMastery?.[equippedManualCard.value.id] ?? 0)
})
const currentDaoArtInfo = computed(() => props.player ? daoArtById[props.player.daoArt] : undefined)
const quickTraining = computed(() => props.player ? recentTrainingStages(props.player, 6) : [])
const nextRealm = computed(() => {
  const player = props.player
  if (!player || player.breakthrough === null) return null
  const current = realmFor(player.realm)
  const next = realmFor(player.breakthrough)
  return {
    name: realmName(player.breakthrough),
    power: realmPower(player.breakthrough) - realmPower(player.realm),
    hand: next.handBonus - current.handBonus,
    redraws: next.redrawBonus - current.redrawBonus,
    missing: BigInt(progression.cultivation.required) - BigInt(player.cultivation),
    unlock: next.unlock
  }
})
const lastBreakthrough = computed(() => props.player?.history.filter(entry => entry.kind === 'breakthrough').at(-1))

const detail = computed(() => props.player && selected.value !== null ? cardByUid(props.player, selected.value) : null)
const flash = ref('')
let flashTimer: ReturnType<typeof setTimeout> | undefined

function animate(text: string) {
  flash.value = text
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => { flash.value = '' }, 950)
}

onBeforeUnmount(() => clearTimeout(flashTimer))

function breakthrough() {
  const reward = nextRealm.value
  if (props.player && reward && breakRealm(props.player)) {
    playSound(props.player.realm === 9 ? 'ascension' : 'breakthrough')
    animate(reward.name + ' · 永久威力 +' + reward.power)
    emit('breakthrough')
  }
}

function chooseDaoArt(art: DaoArtId) {
  if (props.player && setDaoArt(props.player, art)) {
    playSound('select')
    animate('切换道技 · ' + daoArts.find(item => item.id === art)!.name)
  }
}

function isCardEquipped(player: Player, uid: number) {
  return player.gear.includes(uid) || player.treasure === uid
}

function cardAlert(card: OwnedCard) {
  if (!props.player) return undefined
  if (pendingBranches(card).length) return '待参悟'
  if (starPlan(props.player, card.uid).enabled) return '可升星'
  if (activeRules.value && catalog[card.id]?.slot === '辅助') {
    const mismatch = cardRuleMismatchReason(catalog[card.id], activeRules.value, currentWeaponKind.value)
    if (mismatch) return '不适配'
  }
  return undefined
}

function cardStatusLabel(player: Player, card: OwnedCard) {
  if (isCardEquipped(player, card.uid)) return '已装备'
  if (card.bound) return '天命羁绊'
  if (activeRules.value && catalog[card.id]?.slot === '辅助') {
    const mismatch = cardRuleMismatchReason(catalog[card.id], activeRules.value, currentWeaponKind.value)
    if (mismatch) return '不适配当前功法'
  }
  return undefined
}

function trimDeckToCap() {
  if (!props.player) return
  if (applyDeckTrim(props.player, recommendDeckUids(props.player))) {
    playSound('select')
    animate(`牌组已按推荐精简至 ${props.player.deck.length} 张`)
  }
}

const upgradePickerItem = computed(() =>
  upgradePickerItemId.value ? items.find(i => i.id === upgradePickerItemId.value) ?? null : null
)
const upgradePickerCards = computed(() => {
  const player = props.player
  if (!player) return []
  return player.collection
    .filter(card => {
      const def = catalog[card.id]
      if (upgradePickerFilter.value === 'equipped') return isCardEquipped(player, card.uid) || player.deck.includes(card.uid)
      if (upgradePickerFilter.value === 'gear') return def.slot !== '辅助'
      if (upgradePickerFilter.value === 'aux') return def.slot === '辅助'
      return true
    })
    .sort((a, b) =>
      Number(isCardEquipped(player, b.uid)) - Number(isCardEquipped(player, a.uid)) ||
      Number(player.deck.includes(b.uid)) - Number(player.deck.includes(a.uid)) ||
      strength(b) - strength(a) || b.quality - a.quality
    )
})

function openUpgradePicker(itemId: string) {
  upgradePickerItemId.value = itemId
  upgradePickerFilter.value = 'equipped'
  playSound('inspect')
}

function applyUpgradeItem(card: OwnedCard) {
  const player = props.player
  const item = upgradePickerItem.value
  if (!player || !item || !canConfigure(player)) return
  const beforeLv = card.level
  let ok = false
  if (item.id === 'dust') {
    const need = Math.min(player.items.dust, dustForNextLevel(card))
    if (need > 0) ok = cultivateCard(player, card.uid, need)
  } else {
    ok = useItem(player, item.id, card.uid)
  }
  if (!ok) return
  playSound('reward')
  const name = catalog[card.id].name
  animate(card.level > beforeLv ? `${name} 升至 Lv.${card.level + 1}！` : `${name} 经验提升`)
  if (!(player.items[item.id] > 0)) upgradePickerItemId.value = null
}

const slotOptions = ['all', '主功法', '装备', '招式', '辅助', '法宝']
const slotSelectOptions = [
  { value: 'all', label: '全部槽位' },
  ...slotOptions.slice(1).map(slot => ({ value: slot, label: slot })),
  { value: 'curse', label: '劫煞牌' }
]
const manualSchools: ManualSchool[] = [
  '均衡流', '多牌组合流', '单牌爆发流', '法宝御器流', '弃牌运转流',
  '五行生克流', '速攻流', '持久战流', '神通蓄力流', '特殊规则流', '魔修流'
]
const schoolSelectOptions = [
  { value: 'all', label: '全部流派' },
  ...manualSchools.map(school => ({ value: school, label: school }))
]
const codexSlotOptions = [
  ...slotSelectOptions
]
const qualitySelectOptions = [
  { value: -1, label: '全部品质' },
  ...progression.quality.map((q, index) => ({ value: index, label: q.name, quality: index }))
]
const statusSelectOptions: { value: 'all' | 'actionable' | 'equipped' | 'unused'; label: string }[] = [
  { value: 'all', label: '全部状态' },
  { value: 'actionable', label: '可升星 / 待参悟' },
  { value: 'equipped', label: '已装备 / 战斗牌组' },
  { value: 'unused', label: '未装备装备牌' }
]
const sortSelectOptions: { value: 'strength' | 'quality' | 'level' | 'recent'; label: string }[] = [
  { value: 'strength', label: '按综合战力' },
  { value: 'quality', label: '按品质优先' },
  { value: 'level', label: '按等级优先' },
  { value: 'recent', label: '按最新入手' }
]

const collection = computed(() => {
  const player = props.player
  if (!player) return []
  return player.collection
    .filter(card => {
      const def = catalog[card.id]
      const mCfg = manualById[card.id]
      if (filter.value && ![def.name, def.slot, def.element, mCfg?.school ?? '', ...def.tags].some(text => text.includes(filter.value))) return false
      if (slotFilter.value === 'curse') {
        if (!def.curse) return false
      } else if (slotFilter.value !== 'all' && def.slot !== slotFilter.value) return false
      if (schoolFilter.value !== 'all' && mCfg?.school !== schoolFilter.value) return false
      if (qualityFilter.value >= 0 && card.quality !== qualityFilter.value) return false
      if (statusFilter.value === 'actionable' && !pendingBranches(card).length && !starPlan(player, card.uid).enabled) return false
      if (statusFilter.value === 'equipped' && !isCardEquipped(player, card.uid) && !player.deck.includes(card.uid)) return false
      if (statusFilter.value === 'unused' && (isCardEquipped(player, card.uid) || player.deck.includes(card.uid))) return false
      return true
    })
    .sort((a, b) => {
      if (sortMode.value === 'quality') return b.quality - a.quality || strength(b) - strength(a)
      if (sortMode.value === 'level') return b.level - a.level || b.stars - a.stars
      if (sortMode.value === 'recent') return b.uid - a.uid
      return strength(b) - strength(a) || b.quality - a.quality
    })
})

const guide = computed(() => {
  const pool = slotFilter.value === 'curse' ? curseCards : slotFilter.value === 'all' ? [...cards, ...curseCards] : cards
  return pool.filter(card => {
    const mCfg = manualById[card.id]
    if (filter.value && ![card.name, card.slot, card.element, mCfg?.school ?? '', ...card.tags].some(text => text.includes(filter.value))) return false
    if (slotFilter.value !== 'all' && slotFilter.value !== 'curse' && card.slot !== slotFilter.value) return false
    if (schoolFilter.value !== 'all' && mCfg?.school !== schoolFilter.value) return false
    return true
  })
})

const validStage = computed(() => props.player && typeof trainingStage.value === 'number' &&
  Number.isSafeInteger(trainingStage.value) && trainingStage.value >= 1 && trainingStage.value <= props.player.frontier)
</script>

<template>
  <main class="campaign-page shell">
    <section v-if="tab === 'cultivate'" class="panel campaign-view">
      <h1>修行</h1>
      <div v-if="player" class="collection-actions cultivate-tabs">
        <button class="secondary" :aria-pressed="cultivateView === 'growth'" @click="cultivateView = 'growth'">修行进度</button>
        <button class="secondary" :aria-pressed="cultivateView === 'chronicle'" @click="cultivateView = 'chronicle'">历程与成就</button>
      </div>
      <ChroniclePanel v-if="player && cultivateView === 'chronicle'" :player="player" />
      <template v-else-if="player">
        <div class="cultivation-summary">
          <strong>{{ realmName(player.realm) }}</strong>
          <span>已首通 {{ player.frontier }} 关</span>
          <span>修为 {{ player.cultivation }} / {{ progression.cultivation.required }}</span>
          <span>境界威力 +{{ realmPower(player.realm) }}</span>
          <span>玄品保底 {{ player.pity }} / {{ cardPity.after }}</span>
          <span>最高伤害 {{ player.peak }}</span>
        </div>
        <div v-if="lastBreakthrough?.detail && !nextRealm" class="cultivation-section breakthrough-receipt" role="status">
          <h2>{{ lastBreakthrough.title }}</h2>
          <p>{{ lastBreakthrough.detail }}</p>
        </div>

        <!-- V2.0 Main Manual, Mastery & Active BattleRules Dashboard -->
        <div v-if="equippedManualCard && activeRules" class="cultivation-section manual-dashboard">
          <div class="manual-dash__head">
            <div>
              <span class="manual-dash__school">{{ activeManualCfg?.school ?? '通用流派' }}</span>
              <h2>{{ catalog[equippedManualCard.id].name }} <small>Lv.{{ equippedManualCard.level + 1 }}<template v-if="equippedManualCard.stars"> ★{{ equippedManualCard.stars }}</template></small></h2>
            </div>
            <span v-if="manualMastery" class="mastery-stage-badge" :data-stage="manualMastery.stage">
              {{ manualMastery.stage }} · {{ manualMastery.clears }} 胜
            </span>
          </div>
          <p v-if="activeManualCfg" class="manual-dash__summary">{{ activeManualCfg.summary }}</p>
          <div v-if="manualMastery" class="mastery-progress-block">
            <div class="mastery-progress-row">
              <span>当前熟练度效果：<strong>{{ manualMastery.bonus.summary }}</strong></span>
              <span v-if="manualMastery.nextStage">距「{{ manualMastery.nextStage }}」还差 {{ manualMastery.nextClears! - manualMastery.clears }} 场胜局</span>
              <span v-else>已达功法圆满</span>
            </div>
            <progress :value="manualMastery.nextClears ? manualMastery.clears : 80" :max="manualMastery.nextClears ?? 80" aria-label="主功法熟练度"></progress>
          </div>
          <div class="rules-chip-grid" aria-label="当前生效战斗规则">
            <span>手牌 <b>{{ activeRules.handSize }}</b></span>
            <span>出牌 <b>{{ activeRules.allowZeroCards ? 0 : activeRules.minPlayCards }}~{{ activeRules.maxPlayCards }}</b></span>
            <span>出招 <b>{{ activeRules.maxAttacks }}</b></span>
            <span>弃牌 <b>{{ activeRules.maxDiscards }}</b></span>
            <span>牌组容量 <b>{{ player.deck.length }}/{{ activeRules.deckCapacity }}</b></span>
            <span>神通 <b>{{ activeRules.allowSkill ? `${currentDaoArtInfo?.name ?? '可用'} (${activeRules.skillEnergyMax})` : '禁用' }}</b></span>
            <span :class="{ 'chip-accent': activeRules.treasureSlots >= 1 }">法宝槽 <b>{{ activeRules.treasureSlots >= 1 ? (equippedTreasureCard ? catalog[equippedTreasureCard.id].name : '已开放(空)') : '未开放' }}</b></span>
            <span v-if="activeRules.finalDamageMultiplier !== 1">终伤修正 <b>×{{ activeRules.finalDamageMultiplier.toFixed(2) }}</b></span>
            <span v-if="activeRules.extraRecycleCount > 0">牌库回洗 <b>+{{ activeRules.extraRecycleCount }}次</b></span>
          </div>
          <p class="manual-dash__loadout">
            当前配置：装备 <strong>{{ equippedEquipCard ? catalog[equippedEquipCard.id].name : '—' }}</strong> ·
            招式 <strong>{{ equippedMoveCard ? catalog[equippedMoveCard.id].name : '—' }}</strong>
            <template v-if="activeRules.treasureSlots >= 1"> · 法宝 <strong>{{ equippedTreasureCard ? catalog[equippedTreasureCard.id].name : '待装备' }}</strong></template>
          </p>
        </div>

        <div class="cultivation-section">
          <h2>本命道技</h2>
          <p>战斗中通过共鸣、弃牌、单牌出招或化解护体积攒道韵，满 {{ activeRules?.skillEnergyMax ?? 100 }} 点即可在不消耗出招次数的情况下释放<template v-if="activeRules && !activeRules.allowSkill">（当前主功法禁用神通）</template>。</p>
          <div class="reward-grid dao-art-grid">
            <button v-for="art in daoArts" :key="art.id" class="reward-card"
              :class="{ selected: player.daoArt === art.id }"
              :disabled="!canConfigure(player)"
              @click="chooseDaoArt(art.id)">
              <span>{{ art.tag }}</span>
              <strong>{{ art.name }}</strong>
              <small>{{ art.summary }}</small>
            </button>
          </div>
        </div>

        <div v-if="player.realm >= 9" class="cultivation-section endless-panel">
          <h2>{{ realmName(player.realm) }} · 重天挑战</h2>
          <p>下一重天关口在第 {{ (player.realm + 1) * progression.stagesPerRealm }} 关。</p>
          <button class="primary" :disabled="!canConfigure(player) || Boolean(player.pending) || player.breakthrough !== null" @click="emit('challenge')">继续仙界挑战</button>
        </div>

        <div class="item-grid">
          <article v-for="item in items" :key="item.id">
            <strong>{{ item.name }} ×{{ player.items[item.id] ?? 0 }}</strong>
            <small>{{ itemDescription(item) }}</small>
            <button v-if="item.id === 'dust' || item.effect?.kind === 'xp'" class="secondary item-use" type="button"
              :disabled="!canConfigure(player) || !(player.items[item.id] > 0)"
              :aria-label="'选择卡牌使用' + item.name" @click="openUpgradePicker(item.id)">
              选牌培养
            </button>
            <button v-else-if="item.effect" class="secondary item-use" type="button"
              :disabled="!canConfigure(player) || !(player.items[item.id] > 0)"
              :aria-label="'使用' + item.name" @click="useItem(player, item.id) && playSound('reward')">
              {{ item.effect.kind === 'exchange' ? '炼化' : '使用' }}
            </button>
          </article>
        </div>

        <div v-if="nextRealm" class="cultivation-section">
          <h2>{{ player.breakthrough === 9 ? '渡劫飞升' : '境界突破' }}</h2>
          <p>突破至{{ nextRealm.name }} · {{ nextRealm.unlock }}</p>
          <div class="realm-gains">
            <span data-stat="p">永久威力 +{{ nextRealm.power }}</span>
            <span>随机装备 ×1</span>
            <span>随机辅助牌 ×1</span>
            <span v-if="nextRealm.hand">起手抽牌 +{{ nextRealm.hand }}</span>
            <span v-if="nextRealm.redraws">每关弃牌 +{{ nextRealm.redraws }}</span>
          </div>
          <p>修为 {{ player.cultivation }} / {{ progression.cultivation.required }} · 破境玉 {{ player.items.core }} / {{ progression.breakthroughCore }}</p>
          <p v-if="nextRealm.missing > 0n">还差 {{ nextRealm.missing }} 点修为。旧关历练每胜一场 +{{ progression.cultivation.training }}，也可使用悟道茶。</p>
          <p>修为达标后可挑战破境试炼。试炼胜利后手动消耗破境玉完成突破。</p>
          <button v-if="player.trialPassed" class="primary" :disabled="!breakthroughReady(player)" @click="breakthrough">消耗破境玉并突破</button>
          <button v-else class="primary" :disabled="!breakthroughReady(player)" @click="emit('trial')">{{ player.pending ? '先领取首通机缘' : '挑战破境试炼' }}</button>
        </div>


        <div v-if="player.frontier" class="cultivation-section">
          <h2>旧关历练</h2>
          <p>每关最多领取 {{ progression.trainingPerStage }} 次完整历练奖励（蕴灵砂 + 经验）。之后仍可重复历练积累修为。</p>
          <div v-if="quickTraining.length" class="quick-training-grid">
            <button v-for="entry in quickTraining" :key="entry.stage" class="secondary quick-stage-btn"
              :disabled="!canConfigure(player) || Boolean(player.pending)"
              @click="emit('train', entry.stage)">
              <strong>第 {{ entry.stage + 1 }} 关 · {{ entry.enemy.name }}</strong>
              <small>剩余收益 {{ entry.remaining }} 次</small>
            </button>
          </div>
          <div class="collection-actions">
            <input v-model.number="trainingStage" type="number" min="1" :max="player.frontier" placeholder="指定关卡编号" aria-label="历练关卡">
            <button class="secondary" :disabled="!canConfigure(player) || Boolean(player.pending) || !validStage" @click="emit('train', Number(trainingStage) - 1)">开始历练</button>
            <span v-if="typeof trainingStage === 'number' && trainingStage >= 1 && trainingStage <= player.frontier">
              剩余收益 {{ trainingRemaining(player, trainingStage - 1) }} 次
              <template v-if="Number.isSafeInteger(trainingStage)"> · {{ encounterFor(player.seed, trainingStage - 1).name }}</template>
            </span>
          </div>
        </div>

        <p>永久威力 +{{ player.power }} · 永久倍率 +{{ player.mult }} 个百分点</p>
        <details v-if="Object.keys(player.resonanceLevels).length">
          <summary>共鸣强化</summary>
          <p v-for="(level, id) in player.resonanceLevels" :key="id">{{ resonances.find(item => item.id === id)?.name }} +{{ level }}</p>
        </details>
      </template>
      <p v-else>在战斗页建立角色后开始修行。</p>
    </section>

    <section v-else-if="tab === 'collection'" class="panel campaign-view">
      <h1>牌库</h1>
      <template v-if="player">
        <details v-if="stats" class="cultivation-section collection-stats">
          <summary>牌库统计 · 已收录 {{ stats.owned }} 张（辅助牌 {{ player.deck.length }} 张 · 图鉴 {{ stats.discovered }} / {{ stats.total }}）</summary>
          <p>全卡库自动去重（开档随机 12 张辅助牌；重复获得自动转化为培养经验，可在「天赐机缘 · 去芜存菁」中遗忘多余辅助牌，最低保留 12 张）</p>
          <div class="quality-stats"><span v-for="(item, index) in stats.byQuality" :key="item.name" :data-quality="index">{{ item.name }} {{ item.count }}</span></div>
          <p>{{ stats.bySlot.map(entry => entry.slot + ' ' + entry.seen + '/' + entry.total).join(' · ') }}</p>
        </details>

        <div class="collection-toolbar">
          <input v-model.trim="filter" aria-label="筛选牌库" placeholder="搜索名称、属性或流派">
          <GameSelect v-model="slotFilter" :options="slotSelectOptions" aria-label="按槽位筛选" />
          <GameSelect v-if="slotFilter === '主功法' || slotFilter === 'all'" v-model="schoolFilter" :options="schoolSelectOptions" aria-label="按功法流派筛选" />
          <GameSelect v-model="qualityFilter" :options="qualitySelectOptions" aria-label="按品质筛选" />
          <GameSelect v-model="statusFilter" :options="statusSelectOptions" aria-label="按状态筛选" />
          <GameSelect v-model="sortMode" :options="sortSelectOptions" aria-label="排序方式" />
          <span>共 {{ player.collection.length }} 张 · 辅助 {{ player.deck.length }} 张</span>
        </div>

        <div v-if="deckOverCap" class="overcap-bar" role="alert">
          <span>当前牌组超出功法容量（{{ player.deck.length }} / {{ deckCap }}），请移出多余辅助牌或一键按推荐精简（不会删除卡牌）。</span>
          <button class="primary" :disabled="!canConfigure(player)" @click="trimDeckToCap">一键精简至 {{ deckCap }} 张</button>
        </div>

        <p v-if="!canConfigure(player)">战斗进行中，结算后可调整装备和培养。</p>
        <p v-if="!collection.length">当前筛选条件下没有符合的卡牌。</p>
        <div class="collection-grid">
          <GameCard v-for="card in collection" :key="card.uid" class="collection-card" :card="catalog[card.id]" size="compact"
            :quality="card.quality" :level="card.level" :stars="card.stars" :combat-level="strength(card)" campaign-growth
            :badge-text="cardAlert(card)"
            :status="cardStatusLabel(player, card)"
            @select="selected = card.uid" />
        </div>
      </template>
      <p v-else>建立角色后查看收藏。</p>
    </section>

    <section v-else class="panel campaign-view">
      <h1>卡牌图鉴</h1>
      <details class="codex-item">
        <summary>装备与辅助共鸣（{{ resonances.length }} 项）</summary>
        <p v-for="res in resonances" :key="res.id">
          {{ res.scope === 'gear' ? '装备' : '辅助' }} · {{ res.name }} ·
          {{ (res.elements ?? res.cards?.map(id => catalog[id].name) ?? [...(res.tags ?? []), ...(res.weapon ? [res.weapon] : [])]).join(' + ') }}
          · ×{{ res.factor / 100 }}
        </p>
      </details>
      <div class="collection-toolbar">
        <input v-model.trim="filter" aria-label="筛选图鉴" placeholder="搜索名称、属性或流派">
        <GameSelect v-model="slotFilter" :options="codexSlotOptions" aria-label="图鉴槽位筛选" />
        <GameSelect v-if="slotFilter === '主功法' || slotFilter === 'all'" v-model="schoolFilter" :options="schoolSelectOptions" aria-label="图鉴流派筛选" />
        <span>{{ player?.discoveries.length ?? 0 }} / {{ cards.length }} 已收录 · 含 {{ curseCards.length }} 张负面劫煞</span>
      </div>
      <div class="collection-grid">
        <GameCard v-for="card in guide" :key="card.id" :card="card" size="compact"
          :status="card.curse ? '滞手负效' : player?.discoveries.includes(card.id) ? '已收录' : undefined" @select="guideDetail = card" />
      </div>
    </section>

    <Teleport to="body">
      <div v-if="guideDetail" class="backdrop" @click.self="guideDetail = null" @keydown.esc="guideDetail = null">
        <section ref="guideDialog" tabindex="-1" class="modal panel" role="dialog" aria-modal="true" :aria-label="guideDetail.name">
          <button class="close" aria-label="关闭" @click="guideDetail = null">×</button>
          <GameCard :card="guideDetail" size="large" class="detail-portrait" :interactive="false" />
          <p>{{ guideDetail.curse ? '负面劫煞' : guideDetail.slot }}<template v-if="manualById[guideDetail.id]"> · {{ manualById[guideDetail.id].school }}</template> · {{ guideDetail.tags.join(' / ') }}<template v-if="!guideDetail.curse"> · {{ realmName(guideDetail.minRealm ?? 0) }}起</template></p>
          <p v-if="manualById[guideDetail.id]">{{ manualById[guideDetail.id].summary }}</p>
          <p v-else-if="treasureById[guideDetail.id]">{{ treasureById[guideDetail.id].summary }}</p>
          <p>{{ describe(guideDetail) }}</p>
        </section>
      </div>
      <div v-if="flash" class="cultivation-flash" role="status">{{ flash }}</div>
      <div v-if="detail && player && tab === 'collection'" class="backdrop card-detail-backdrop" @click.self="selected = null" @keydown.esc="selected = null">
        <section ref="detailDialog" tabindex="-1" class="modal panel modal--sheet" role="dialog" aria-modal="true" :aria-label="catalog[detail.id].name">
          <button class="close" aria-label="关闭" @click="selected = null">×</button>
          <OwnedCardDetail :player="player" :card="detail" @upgraded="animate('升星成功')" />
        </section>
      </div>
      <div v-if="upgradePickerItem && player" class="backdrop card-detail-backdrop" @click.self="upgradePickerItemId = null" @keydown.esc="upgradePickerItemId = null">
        <section ref="upgradePickerDialog" tabindex="-1" class="modal panel modal--sheet modal--picker" role="dialog" aria-modal="true" :aria-label="'选择卡牌使用' + upgradePickerItem.name">
          <button class="close" aria-label="关闭" @click="upgradePickerItemId = null">×</button>
          <header class="owned-sheet__header">
            <div class="owned-sheet__title-row">
              <h2>选牌培养 · {{ upgradePickerItem.name }}</h2>
              <span class="owned-sheet__lv">剩余 ×{{ player.items[upgradePickerItem.id] ?? 0 }}</span>
            </div>
            <p class="owned-sheet__desc">
              {{ upgradePickerItem.id === 'dust' ? '点击任意卡牌立即注入蕴灵砂直升 1 级（不足时注入全部剩余砂）' : itemDescription(upgradePickerItem) + ' · 点击任意卡牌立即使用' }}
            </p>
          </header>
          <div class="owned-sheet__tabs" role="tablist" aria-label="筛选培养目标">
            <button type="button" class="secondary" :aria-selected="upgradePickerFilter === 'equipped'" @click="upgradePickerFilter = 'equipped'">已编入</button>
            <button type="button" class="secondary" :aria-selected="upgradePickerFilter === 'gear'" @click="upgradePickerFilter = 'gear'">固定装备</button>
            <button type="button" class="secondary" :aria-selected="upgradePickerFilter === 'aux'" @click="upgradePickerFilter = 'aux'">辅助牌</button>
            <button type="button" class="secondary" :aria-selected="upgradePickerFilter === 'all'" @click="upgradePickerFilter = 'all'">全部</button>
          </div>
          <div class="owned-sheet__body">
            <div class="picker-card-grid">
              <GameCard v-for="card in upgradePickerCards" :key="card.uid" class="picker-grid-card"
                :card="catalog[card.id]" size="compact"
                :quality="card.quality" :level="card.level" :stars="card.stars"
                :combat-level="strength(card)" campaign-growth
                :status="upgradePickerItem.id === 'dust' ? `升1级需 ${dustForNextLevel(card)}砂` : `经验 ${card.xp}/${levelThreshold(card.level)}`"
                :aria-label="'培养 ' + catalog[card.id].name"
                @select="applyUpgradeItem(card)" />
            </div>
          </div>
        </section>
      </div>
    </Teleport>
  </main>
</template>
