<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  breakRealm, breakthroughReady, cardByUid, cardPity, canConfigure,
  cultivateCard, dustForNextLevel, itemDescription, items, levelThreshold,
  pendingBranches, recentTrainingStages, redundantCommonUids, salvageCards,
  salvageYield, setDaoArt, starPlan, strength, trainingRemaining, useItem
} from './campaign'
import type { OwnedCard, Player } from './campaign'
import { cards, catalog, curseCards, daoArts, describe, resonances } from './engine'
import type { Card, DaoArtId } from './engine'
import { encounterFor, progression, realmFor, realmName, realmPower } from './world'
import { playSound } from './sound'
import OwnedCardDetail from './OwnedCardDetail.vue'
import ChroniclePanel from './ChroniclePanel.vue'
import GameCard from './GameCard.vue'
import GameSelect from './components/GameSelect.vue'
import { collectionStats } from './chronicle'

const props = defineProps<{ tab: string; player: Player | null }>()
const emit = defineEmits<{ train: [stage: number]; trial: []; recovery: []; challenge: []; breakthrough: [] }>()

const trainingStage = ref<number | ''>('')
const filter = ref('')
const slotFilter = ref('all')
const qualityFilter = ref(-1)
const statusFilter = ref<'all' | 'actionable' | 'equipped' | 'unused'>('all')
const sortMode = ref<'strength' | 'quality' | 'level' | 'recent'>('strength')
const confirmingBatchSalvage = ref(false)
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
  qualityFilter.value = -1
  statusFilter.value = 'all'
  confirmingBatchSalvage.value = false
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
const quickTraining = computed(() => props.player ? recentTrainingStages(props.player, 6) : [])
const redundantUids = computed(() => props.player ? redundantCommonUids(props.player) : [])
const redundantSummary = computed(() => {
  if (!props.player || !redundantUids.value.length) return null
  let dust = 0
  for (const uid of redundantUids.value) {
    const card = cardByUid(props.player, uid)
    if (card) dust += salvageYield(card).dust
  }
  return { count: redundantUids.value.length, dust }
})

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

function cardAlert(card: OwnedCard) {
  if (!props.player) return undefined
  if (pendingBranches(card).length) return '待参悟'
  if (starPlan(props.player, card.uid).enabled) return '可升星'
  return undefined
}

function batchSalvage() {
  if (!props.player) return
  const result = salvageCards(props.player, redundantUids.value)
  confirmingBatchSalvage.value = false
  if (result) {
    playSound('reward')
    animate(`炼化 ${result.count} 张 · 蕴灵砂 +${result.dust}`)
  }
}

function onSingleSalvaged(summary: string) {
  selected.value = null
  animate(summary)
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
      if (upgradePickerFilter.value === 'equipped') return player.gear.includes(card.uid) || player.deck.includes(card.uid)
      if (upgradePickerFilter.value === 'gear') return def.slot !== '辅助'
      if (upgradePickerFilter.value === 'aux') return def.slot === '辅助'
      return true
    })
    .sort((a, b) =>
      Number(player.gear.includes(b.uid)) - Number(player.gear.includes(a.uid)) ||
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

const slotOptions = ['all', '主功法', '外功', '武器', '心法', '法宝', '辅助']
const slotSelectOptions = [
  { value: 'all', label: '全部槽位' },
  ...slotOptions.slice(1).map(slot => ({ value: slot, label: slot }))
]
const codexSlotOptions = [
  ...slotSelectOptions,
  { value: 'curse', label: '负面劫煞' }
]
const qualitySelectOptions = [
  { value: -1, label: '全部品质' },
  ...progression.quality.map((q, index) => ({ value: index, label: q.name, quality: index }))
]
const statusSelectOptions: { value: 'all' | 'actionable' | 'equipped' | 'unused'; label: string }[] = [
  { value: 'all', label: '全部状态' },
  { value: 'actionable', label: '可升星 / 待参悟' },
  { value: 'equipped', label: '已装备 / 入牌库' },
  { value: 'unused', label: '闲置副本' }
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
      if (filter.value && ![def.name, def.slot, def.element, ...def.tags].some(text => text.includes(filter.value))) return false
      if (slotFilter.value !== 'all' && def.slot !== slotFilter.value) return false
      if (qualityFilter.value >= 0 && card.quality !== qualityFilter.value) return false
      if (statusFilter.value === 'actionable' && !pendingBranches(card).length && !starPlan(player, card.uid).enabled) return false
      if (statusFilter.value === 'equipped' && !player.gear.includes(card.uid) && !player.deck.includes(card.uid)) return false
      if (statusFilter.value === 'unused' && (player.gear.includes(card.uid) || player.deck.includes(card.uid))) return false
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
  return pool.filter(card =>
    (!filter.value || [card.name, card.slot, card.element, ...card.tags].some(text => text.includes(filter.value))) &&
    (slotFilter.value === 'all' || slotFilter.value === 'curse' || card.slot === slotFilter.value)
  )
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

        <div class="cultivation-section">
          <h2>本命道技</h2>
          <p>战斗中通过共鸣、弃牌、单牌出招或化解护体积攒道韵，满 100 点即可在不消耗出招次数的情况下释放。</p>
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
            <span v-if="nextRealm.hand">起手抽牌 +{{ nextRealm.hand }}</span>
            <span v-if="nextRealm.redraws">每关弃牌 +{{ nextRealm.redraws }}</span>
          </div>
          <p>修为 {{ player.cultivation }} / {{ progression.cultivation.required }} · 破境玉 {{ player.items.core }} / {{ progression.breakthroughCore }}</p>
          <p v-if="nextRealm.missing > 0n">还差 {{ nextRealm.missing }} 点修为。旧关历练每胜一场 +{{ progression.cultivation.training }}，也可使用悟道茶。</p>
          <p>修为达标后可挑战破境试炼。试炼胜利后手动消耗破境玉完成突破。</p>
          <button v-if="player.trialPassed" class="primary" :disabled="!breakthroughReady(player)" @click="breakthrough">消耗破境玉并突破</button>
          <button v-else class="primary" :disabled="!breakthroughReady(player)" @click="emit('trial')">{{ player.pending ? '先领取首通机缘' : '挑战破境试炼' }}</button>
        </div>

        <div v-if="player.defeats" class="cultivation-section">
          <h2>静心历练</h2>
          <p>挑战固定练习对手，胜利可获得修为和卡牌经验。次数不限。</p>
          <button class="secondary" :disabled="!canConfigure(player) || Boolean(player.pending)" @click="emit('recovery')">开始静心历练</button>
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
      <h1>永久卡库</h1>
      <template v-if="player">
        <details v-if="stats" class="cultivation-section collection-stats">
          <summary>收藏统计 · 已收录 {{ stats.discovered }} / {{ stats.total }} · 库存 {{ stats.owned }} 张</summary>
          <p>同名副本 {{ stats.duplicates }} 张</p>
          <div class="quality-stats"><span v-for="(item, index) in stats.byQuality" :key="item.name" :data-quality="index">{{ item.name }} {{ item.count }}</span></div>
          <p>{{ stats.bySlot.map(entry => entry.slot + ' ' + entry.seen + '/' + entry.total).join(' · ') }}</p>
        </details>

        <div class="collection-toolbar">
          <input v-model.trim="filter" aria-label="筛选卡库" placeholder="搜索名称、属性或流派">
          <GameSelect v-model="slotFilter" :options="slotSelectOptions" aria-label="按槽位筛选" />
          <GameSelect v-model="qualityFilter" :options="qualitySelectOptions" aria-label="按品质筛选" />
          <GameSelect v-model="statusFilter" :options="statusSelectOptions" aria-label="按状态筛选" />
          <GameSelect v-model="sortMode" :options="sortSelectOptions" aria-label="排序方式" />
          <span>牌库 {{ player.deck.length }} / {{ progression.deck.max }}</span>
        </div>

        <div v-if="redundantSummary" class="salvage-bar">
          <span>可一键炼化 <b>{{ redundantSummary.count }}</b> 张多余凡品副本（预计获得蕴灵砂 ×{{ redundantSummary.dust }}）</span>
          <button v-if="!confirmingBatchSalvage" class="secondary" :disabled="!canConfigure(player)" @click="confirmingBatchSalvage = true">一键炼化副本</button>
          <div v-else class="collection-actions">
            <button class="secondary" @click="confirmingBatchSalvage = false">取消</button>
            <button class="primary" :disabled="!canConfigure(player)" @click="batchSalvage">确认炼化</button>
          </div>
        </div>

        <p v-if="!canConfigure(player)">战斗进行中，结算后可调整装备、炼化和培养。</p>
        <p v-if="!collection.length">当前筛选条件下没有符合的卡牌。</p>
        <div class="collection-grid">
          <GameCard v-for="card in collection" :key="card.uid" class="collection-card" :card="catalog[card.id]" size="compact"
            :quality="card.quality" :level="card.level" :stars="card.stars" :combat-level="strength(card)" campaign-growth
            :badge-text="cardAlert(card)"
            :status="player.gear.includes(card.uid) ? '已装备' : player.deck.includes(card.uid) ? '已入牌库' : undefined"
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
          <p>{{ guideDetail.curse ? '负面劫煞' : guideDetail.slot }} · {{ guideDetail.tags.join(' / ') }}<template v-if="!guideDetail.curse"> · {{ realmName(guideDetail.minRealm ?? 0) }}起</template></p>
          <p>{{ describe(guideDetail) }}</p>
        </section>
      </div>
      <div v-if="flash" class="cultivation-flash" role="status">{{ flash }}</div>
      <div v-if="detail && player && tab === 'collection'" class="backdrop card-detail-backdrop" @click.self="selected = null" @keydown.esc="selected = null">
        <section ref="detailDialog" tabindex="-1" class="modal panel modal--sheet" role="dialog" aria-modal="true" :aria-label="catalog[detail.id].name">
          <button class="close" aria-label="关闭" @click="selected = null">×</button>
          <OwnedCardDetail :player="player" :card="detail" @upgraded="animate('升星成功')" @salvaged="onSingleSalvaged" />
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
