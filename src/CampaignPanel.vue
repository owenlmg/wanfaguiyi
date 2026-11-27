<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { breakRealm, cardByUid, canConfigure, cultivateCard, editDeck, equipCard, items, levelThreshold, qualityFor, raiseStar, starPlan, strength, trainingRemaining } from './campaign'
import type { Player } from './campaign'
import { cards, catalog, describe, gearSlots, resonances } from './engine'
import { encounterFor, progression, realmFor, realmName } from './world'
import { playSound } from './sound'

const props = defineProps<{ tab: string; player: Player | null }>()
const emit = defineEmits<{ train: [stage: number]; breakthrough: [] }>()
const trainingStage = ref<number | ''>('')
const filter = ref('')
const selected = ref<number | null>(null)
watch(() => props.tab, () => {
  filter.value = ''
  selected.value = null
})
const detail = computed(() => props.player && selected.value !== null ? cardByUid(props.player, selected.value) : null)
const upgradePlan = computed(() => detail.value && props.player ? starPlan(props.player, detail.value.uid) : null)
const flash = ref('')
let flashTimer: ReturnType<typeof setTimeout>
function animate(text: string) {
  flash.value = text
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => { flash.value = '' }, 900)
}
function cultivate(uid: number) {
  if (props.player && cultivateCard(props.player, uid)) playSound('reward')
}
function star(uid: number) {
  if (props.player && raiseStar(props.player, uid)) {
    playSound('cataclysm')
    animate('升星成功')
  }
}
function breakthrough() {
  if (props.player && breakRealm(props.player)) {
    playSound('cataclysm')
    animate(props.player.realm === 9 ? '渡劫飞升' : '境界突破')
    emit('breakthrough')
  }
}
const usableSlots = computed(() => detail.value ? gearSlots.flatMap((slot, index) => slot === catalog[detail.value!.id].slot ? [index] : []) : [])
const collection = computed(() => props.player?.collection.filter(card => [catalog[card.id].name, catalog[card.id].slot, ...catalog[card.id].tags].some(text => text.includes(filter.value))) ?? [])
const guide = computed(() => cards.filter(card => [card.name, card.slot, ...card.tags].some(text => text.includes(filter.value))))
function changeDeck(uid: number) {
  if (props.player && editDeck(props.player, uid)) playSound('select')
}
function changeGear(slot: number, uid: number) {
  if (props.player && equipCard(props.player, slot, uid)) playSound('select')
}
</script>

<template>
  <main class="campaign-page shell">
    <section v-if="tab === 'cultivate'" class="panel campaign-view">
      <h1>修行</h1>
      <template v-if="player">
        <div class="cultivation-summary"><strong>{{ realmName(player.realm) }}</strong><span>已首通 {{ player.frontier }} 关</span><span>最高伤害 {{ player.peak }}</span></div>
        <div class="item-grid"><article v-for="item in items" :key="item.id"><strong>{{ item.name }} ×{{ player.items[item.id] ?? 0 }}</strong><small>{{ item.description }}</small></article></div>
        <div v-if="player.breakthrough !== null" class="cultivation-section">
          <h2>{{ player.breakthrough === 9 ? '渡劫飞升' : '境界突破' }}</h2>
          <p>进入{{ realmName(player.breakthrough) }} · {{ realmFor(player.breakthrough).unlock }}</p>
          <button class="primary" :disabled="Boolean(player.pending) || !canConfigure(player) || player.items.core < progression.breakthroughCore" @click="breakthrough">{{ player.pending ? '先领取首通机缘' : '消耗破境玉并突破' }}</button>
        </div>
        <div v-if="player.frontier" class="cultivation-section">
          <h2>旧关历练</h2>
          <p>每关最多获得 {{ progression.trainingPerStage }} 次历练资源，首通机缘只发放一次。</p>
          <div class="collection-actions">
            <input v-model.number="trainingStage" type="number" min="1" :max="player.frontier" placeholder="关卡编号" aria-label="历练关卡">
            <button class="secondary" :disabled="!canConfigure(player) || Boolean(player.pending) || player.breakthrough !== null || typeof trainingStage !== 'number' || !Number.isSafeInteger(trainingStage) || trainingStage < 1 || trainingStage > player.frontier" @click="emit('train', Number(trainingStage) - 1)">开始历练</button>
            <span v-if="typeof trainingStage === 'number' && trainingStage >= 1 && trainingStage <= player.frontier">剩余收益 {{ trainingRemaining(player, trainingStage - 1) }} 次<template v-if="Number.isSafeInteger(trainingStage)"> · {{ encounterFor(player.seed, trainingStage - 1).name }}</template></span>
          </div>
        </div>
        <p>永久威力 +{{ player.power }} · 永久倍率 +{{ player.mult }} 个百分点</p>
        <details v-if="player.history.length"><summary>首通记录</summary><p v-for="win in player.history.slice(-12).reverse()" :key="win.stage">第 {{ win.stage + 1 }} 关 · {{ win.boss ? '突破首领' : '首通' }} · 累计伤害 {{ win.damage }}</p></details>
        <details v-if="Object.keys(player.resonanceLevels).length"><summary>共鸣强化</summary><p v-for="(level,id) in player.resonanceLevels" :key="id">{{ resonances.find(item => item.id === id)?.name }} +{{ level }}</p></details>
      </template>
      <p v-else>在战斗页建立角色后开始修行。</p>
    </section>

    <section v-else-if="tab === 'collection'" class="panel campaign-view">
      <h1>永久卡库</h1>
      <template v-if="player">
        <div class="collection-toolbar"><input v-model.trim="filter" aria-label="筛选卡库" placeholder="搜索名称、槽位或流派"><span>牌库 {{ player.deck.length }} / {{ progression.deck.max }}</span></div>
        <p v-if="!canConfigure(player)">战斗进行中，结算后可调整装备和牌库。</p>
        <div class="collection-grid">
          <button v-for="card in collection" :key="card.uid" class="collection-card" :data-quality="card.quality" @click="selected = card.uid">
            <i aria-hidden="true">{{ catalog[card.id].icon }}</i><strong>{{ catalog[card.id].name }}</strong><small>{{ qualityFor(card.quality).name }} · Lv.{{ card.level + 1 }}<template v-if="card.stars"> · ★{{ card.stars }}</template> · {{ player.gear.includes(card.uid) ? '已装备' : player.deck.includes(card.uid) ? '已入牌库' : catalog[card.id].slot }}</small>
          </button>
        </div>
      </template>
      <p v-else>建立角色后查看收藏。</p>
    </section>

    <section v-else class="panel campaign-view">
      <h1>卡牌图鉴</h1>
      <details class="codex-item"><summary>装备与辅助共鸣</summary><p v-for="res in resonances" :key="res.id">{{ res.scope === 'gear' ? '装备' : '辅助' }} · {{ res.name }} · {{ (res.elements ?? res.cards?.map(id => catalog[id].name) ?? [...(res.tags ?? []), ...(res.weapon ? [res.weapon] : [])]).join(' + ') }} · ×{{ res.factor / 100 }}</p></details>
      <div class="collection-toolbar"><input v-model.trim="filter" aria-label="筛选图鉴" placeholder="搜索名称、槽位或流派"><span>{{ player?.discoveries.length ?? 0 }} / {{ cards.length }} 已收录</span></div>
      <details v-for="card in guide" :key="card.id" class="codex-item">
        <summary>{{ card.icon }}　{{ card.name }} <small>{{ card.slot }} · {{ card.element }}</small></summary>
        <p>{{ card.tags.join(' / ') }}{{ card.weapon ? ' · ' + card.weapon : '' }} · {{ qualityFor(card.quality ?? 0).name }} · {{ realmName(card.minRealm ?? 0) }}起</p><p>{{ describe(card) }}</p>
      </details>
    </section>

    <Teleport to="body">
      <div v-if="flash" class="cultivation-flash" role="status">{{ flash }}</div>
      <div v-if="detail && player && tab === 'collection'" class="backdrop" @click.self="selected = null" @keydown.esc="selected = null">
        <section class="modal panel" role="dialog" aria-modal="true" :aria-label="catalog[detail.id].name">
          <button class="close" aria-label="关闭" @click="selected = null">×</button>
          <h2>{{ catalog[detail.id].name }}</h2>
          <p>{{ qualityFor(detail.quality).name }} · Lv.{{ detail.level + 1 }} · {{ catalog[detail.id].tags.join(' / ') }}</p>
          <p>{{ describe(catalog[detail.id], strength(detail), true) }}</p>
          <div class="cultivation-section">
            <h3>卡牌培养</h3>
            <p>经验 {{ detail.xp }} / {{ levelThreshold(detail.level) }} · 星级 {{ detail.stars }} · 同名副本 {{ player.collection.filter(copy => copy.id === detail!.id).length }}</p>
            <progress :value="detail.xp" :max="levelThreshold(detail.level)" aria-label="卡牌经验"></progress>
            <div class="collection-actions">
              <button class="secondary" :disabled="!canConfigure(player) || player.items.dust < 1" @click="cultivate(detail.uid)">注入蕴灵砂</button>
              <button class="primary" :disabled="!upgradePlan?.enabled" @click="star(detail.uid)">升星</button>
            </div>
            <p v-if="!realmFor(player.realm).canStar">筑基后解锁升星。</p>
            <p v-else-if="upgradePlan?.needed">需要 {{ upgradePlan.needed }} 张未编入的同名牌和 {{ upgradePlan.cost }} 枚星粹。每缺一枚星粹可用两枚破境玉替代。可用副本 {{ upgradePlan.candidates.length }} 张。</p>
            <p v-else>已达最高星级。</p>
          </div>
          <div class="collection-actions">
            <button v-if="catalog[detail.id].slot === '辅助'" class="secondary" :disabled="!canConfigure(player) || (player.deck.includes(detail.uid) ? player.deck.length <= progression.deck.min : player.deck.length >= progression.deck.max)" @click="changeDeck(detail.uid)">{{ player.deck.includes(detail.uid) ? '移出牌库' : '加入牌库' }}</button>
            <button v-for="slot in usableSlots" :key="slot" class="secondary" :disabled="!canConfigure(player) || player.gear.includes(detail.uid)" @click="changeGear(slot,detail.uid)">装备至{{ gearSlots[slot] }}{{ slot >= 4 ? ' ' + (slot - 3) : '' }}</button>
          </div>
        </section>
      </div>
    </Teleport>
  </main>
</template>
