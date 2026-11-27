<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { calculate, cardFace, catalog, describe, gearSlots, newRun, paths, redraw, resonances, toggle } from './engine'
import type { Run, ScoreStep } from './engine'
import { beginBattle, createPlayer, qualityFor, rewardText, rewardTitle, strikePlayer, takeOpportunity } from './campaign'
import type { Player } from './campaign'
import { encounterFor, progression, realmName } from './world'
import { loadPlayer, savePlayer } from './storage'
import { playScoreNote, playSound, setMuted } from './sound'
import CardFace from './CardFace.vue'
import EffectBadges from './EffectBadges.vue'
import CampaignPanel from './CampaignPanel.vue'

const seed = ref('')
const startingPath = ref<string | undefined>()
const player = ref<Player | null>(null)
const run = computed(() => player.value?.battle?.run ?? null)
const tab = ref('battle')
const rewardIndex = ref<number | null>(null)
const chosenOpportunity = computed(() => rewardIndex.value === null ? null : player.value?.pending?.choices[rewardIndex.value])
const treasureFlash = ref('')
let treasureTimer: ReturnType<typeof setTimeout>
const currentRealm = computed(() => {
  if (!player.value) return '炼气初期'
  const rank = player.value.breakthrough === null ? Math.floor(player.value.frontier % progression.stagesPerRealm / progression.stagesPerRank) : 3
  return realmName(player.value.realm) + progression.ranks[rank]
})
const tabs = [{id:'battle', name:'战斗', icon:'⚔'}, {id:'cultivate', name:'修行', icon:'◈'}, {id:'collection', name:'卡库', icon:'▤'}, {id:'codex', name:'图鉴', icon:'◇'}]
const sample = newRun('归一')
const board = computed(() => run.value ?? sample)
const enemy = computed(() => run.value?.expedition?.enemy ?? encounterFor(player.value?.seed ?? '归一', player.value?.frontier ?? 0))
const gearFaces = computed(() => board.value.gear.map(id => cardFace(catalog[id], board.value.gearLevels[id] ?? 0, run.value?.expedition?.campaignGrowth)))
type BoardSnapshot = Pick<Run, 'hand' | 'selected' | 'damage' | 'draw' | 'discard' | 'shuffles'>
const beforeStrike = ref<BoardSnapshot | null>(null)
const effectVisible = ref(false)
const score = ref({ damage: '', p: '0', m: '1.00', r: '1.00', field: '', label: '', sources: [] as string[] })
const scoreIndex = ref(0)
const phase = computed(() => beforeStrike.value ? 'battle' : run.value?.phase ?? 'start')
const visibleBoard = computed(() => beforeStrike.value ?? board.value)
const preview = computed(() => phase.value === 'battle' && !beforeStrike.value && !effectVisible.value && run.value ? calculate(run.value) : null)
const result = computed(() => beforeStrike.value ? null : run.value?.last)
const hand = computed(() => visibleBoard.value.hand.map(uid => board.value.deck.find(card => card.uid === uid)!))
const percent = computed(() => {
  const points = BigInt(visibleBoard.value.damage) * 10000n / BigInt(enemy.value.target)
  return Number(points > 10000n ? 10000n : points) / 100
})
const hitIntensity = computed(() => {
  const damage = BigInt(result.value?.damage ?? 0)
  const target = BigInt(enemy.value.target)
  if (damage >= target) return 'overwhelming'
  if (damage * 5n >= target * 3n) return 'heavy'
  return 'normal'
})
const art = computed(() => 'url("' + import.meta.env.BASE_URL + 'art/' + enemy.value.art + '.webp")')
const ready = ref(false)
const help = ref(false)
const enemyDetail = ref(false)
const ledger = ref(false)
const cardDetail = ref<{id: string; level: number} | null>(null)
const inspectId = ref<number | null>(null)
const inspected = computed(() => hand.value.find(copy => copy.uid === inspectId.value) ?? hand.value.find(copy => visibleBoard.value.selected.includes(copy.uid)) ?? hand.value[0])
const breakthroughFlash = ref(false)
function showBreakthrough() {
  breakthroughFlash.value = true
  setTimeout(() => { breakthroughFlash.value = false }, 950)
}
function shortNumber(value: string | undefined) {
  if (!value) return '—'
  const whole = value.split('.')[0]
  return whole.length > 7 ? whole[0] + '.' + whole.slice(1, 3) + 'e' + (whole.length - 1) : value
}
const storageNotice = ref('')
function closeDialog() {
  help.value = ledger.value = enemyDetail.value = false
  rewardIndex.value = null
  cardDetail.value = null
  equipmentDetail.value = null
}
const effectKey = ref(0)
const deal = ref(0)
const muted = ref(false)
const equipmentDetail = ref<string | null>(null)
let effectTimer: ReturnType<typeof setTimeout>
let scoreTimer: ReturnType<typeof setTimeout>

onMounted(async () => {
  try { player.value = await loadPlayer() }
  catch { storageNotice.value = '浏览器存档不可用。' }
  ready.value = true
})
watch(player, value => {
  if (!ready.value || !value) return
  const snapshot = JSON.parse(JSON.stringify(value)) as Player
  void savePlayer(snapshot).catch(() => { storageNotice.value = '进度保存失败。' })
}, { deep: true })
function sourceClasses(key: string) {
  return {
    'resonant-gear': preview.value?.matches?.some(match => match.scope === 'gear' && match.sources.includes(key)),
    'resonant-aux': preview.value?.matches?.some(match => match.scope === 'aux' && match.sources.includes(key)),
    'enemy-counter': preview.value?.counter?.sources.includes(key),
    'effect-triggered': Boolean(preview.value?.activeEffects?.[key]?.length),
    'scoring-card': beforeStrike.value && score.value.sources.includes(key)
  }
}
function switchSound() {
  muted.value = !muted.value
  setMuted(muted.value)
  if (!muted.value) playSound('select')
}
function chooseCard(uid: number) {
  if (!run.value || beforeStrike.value) return
  effectVisible.value = false
  inspectId.value = uid
  const wasSelected = run.value.selected.includes(uid)
  toggle(run.value, uid)
  if (wasSelected) playSound('release')
  else if (run.value.selected.includes(uid)) playSound('select')
}
function replaceCards() {
  if (!run.value || beforeStrike.value || !run.value.redraws || !run.value.selected.length) return
  effectVisible.value = false
  redraw(run.value)
  playSound('draw')
}
function enter(stage?: number) {
  if (!player.value || !beginBattle(player.value, stage)) return
  clearTimeout(effectTimer)
  clearTimeout(scoreTimer)
  beforeStrike.value = null
  effectVisible.value = false
  inspectId.value = null
  deal.value++
  tab.value = 'battle'
  playSound(enemy.value.boss ? 'boss' : 'start')
}
function start() {
  if (player.value) return
  player.value = createPlayer(seed.value.trim() || crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase(), startingPath.value)
  enter()
}
function strike() {
  const state = run.value
  if (!player.value || !state || beforeStrike.value || state.phase !== 'battle') return
  beforeStrike.value = {
    hand: [...state.hand], selected: [...state.selected], damage: state.damage,
    draw: [...state.draw], discard: [...state.discard], shuffles: state.shuffles
  }
  score.value = { damage: '', p: '0', m: '1.00', r: '1.00', field: '', label: '', sources: [] }
  scoreIndex.value = 0
  clearTimeout(effectTimer)
  effectVisible.value = false
  playSound('strike')
  strikePlayer(player.value)
  const steps: ScoreStep[] = state.last?.scoreSteps ?? []
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const beat = reducedMotion ? 38 : Math.min(120, Math.floor(1300 / Math.max(1, steps.length)))
  const reveal = () => {
    beforeStrike.value = null
    deal.value++
    effectKey.value++
    effectVisible.value = true
    playSound(hitIntensity.value === 'normal' ? 'impact' : hitIntensity.value === 'heavy' ? 'surge' : 'cataclysm')
    if (state.phase === 'reward' || state.phase === 'won') playSound('win')
    if (state.phase === 'lost') playSound('loss')
    effectTimer = setTimeout(() => { effectVisible.value = false }, hitIntensity.value === 'normal' ? 750 : 1150)
  }
  const tick = () => {
    const step = steps[scoreIndex.value]
    if (!step) {
      scoreTimer = setTimeout(reveal, reducedMotion ? 45 : 170)
      return
    }
    if (step.field === 'damage') score.value.damage = String(step.value)
    if (step.field === 'p') score.value.p = String(step.value)
    if (step.field === 'm' || step.field === 'r') score.value[step.field] = String(step.value)
    score.value.field = step.field
    score.value.label = step.label
    score.value.sources = step.sources ?? []
    playScoreNote(scoreIndex.value)
    scoreIndex.value++
    scoreTimer = setTimeout(tick, beat)
  }
  scoreTimer = setTimeout(tick, reducedMotion ? 40 : 140)
}
function selectReward(index: number) {
  rewardIndex.value = index
  playSound('select')
}
function claimReward() {
  if (!player.value || rewardIndex.value === null) return
  const reward = chosenOpportunity.value
  if (!reward || !takeOpportunity(player.value, rewardIndex.value)) return
  rewardIndex.value = null
  playSound(reward.quality >= 2 ? 'cataclysm' : 'reward')
  if (reward.quality >= 2) {
    treasureFlash.value = qualityFor(reward.quality).name + '机缘'
    clearTimeout(treasureTimer)
    treasureTimer = setTimeout(() => { treasureFlash.value = '' }, 950)
  }
}
</script>

<template>
  <header class="topbar">
    <div class="top-inner">
      <div class="brand"><span class="brand-seal" aria-hidden="true">萬</span><div><strong>万法归一</strong><small>THE PATH OF TEN THOUSAND ARTS</small></div></div>
      <nav>
        <span v-if="player" class="seed">种子 {{ player.seed }}</span>
        <button class="nav-button sound-toggle" :aria-label="muted ? '开启音效' : '关闭音效'" :aria-pressed="!muted" @click="switchSound"><span aria-hidden="true">{{ muted ? '♪ ×' : '♪' }}</span><span class="sound-label">{{ muted ? '静音' : '音效' }}</span></button>
        <button class="nav-button" @click="help = true">? <span>规则</span></button>
      </nav>
    </div>
  </header>

  <main v-if="tab === 'battle'" class="shell" :data-phase="phase">
    <section class="status" aria-label="当前进度">
      <div class="stat"><span>当前境界</span><strong class="realm"><i></i>{{ currentRealm }}</strong></div>
      <div class="stat"><span>当前关卡</span><strong>第 {{ enemy.stage + 1 }} 关</strong></div>
      <div class="stat damage-stat"><span>累计伤害 / 目标</span><strong><b>{{ shortNumber(visibleBoard.damage) }}</b> <small>/ {{ shortNumber(enemy.target) }}</small></strong><div class="progress" role="progressbar" aria-label="累计伤害" :aria-valuenow="Math.round(percent)" aria-valuemax="100"><div :style="{ width: percent + '%' }"></div></div></div>
      <div class="stat attempts"><span>剩余出招</span><strong><b>{{ board.attacks }}</b> <small>/ 4</small></strong><div class="pips" aria-hidden="true"><i v-for="n in 4" :key="n" :class="{ used: n > board.attacks }"></i></div></div>
    </section>

    <section class="arena" :style="{ '--art': art }" aria-label="敌人与伤害结算" :class="{ 'boss-arena': enemy.boss, 'boss-defeated': enemy.boss && effectVisible && (phase === 'reward' || phase === 'won') }" :data-hit="effectVisible ? hitIntensity : undefined">
      <div class="arena-shade"></div>
      <div :key="board.stage" class="foe">
        <div class="eyebrow"><i></i> 第 {{ enemy.stage + 1 }} 关 · {{ enemy.boss ? '守关强敌' : '试炼' }}</div>
        <h1>{{ enemy.name }}</h1>
        <p>{{ enemy.title }}</p>
        <div v-if="enemy.affixes.length" class="foe-affixes"><button v-for="affix in enemy.affixes" :key="affix.id" type="button" :title="affix.text" @click="enemyDetail = true">{{ affix.name }}</button></div>
        <form v-if="!player" class="start" @submit.prevent="start()">
          <select v-model="startingPath" aria-label="开局流派"><option :value="undefined">通用开局</option><option v-for="path in paths" :key="path.id" :value="path.id">{{ path.name }}</option></select>
          <input v-model="seed" maxlength="32" aria-label="固定种子" placeholder="种子（可选）">
          <button class="primary" :disabled="!ready">开始试炼 <span aria-hidden="true">→</span></button>
        </form>
        <div v-else-if="phase !== 'battle'" class="foe-rule"><i></i>{{ phase === 'lost' ? '试炼失败' : phase === 'reward' ? '试炼已通过' : '待挑战' }}</div>
      </div>
      <template v-if="effectVisible && result">
        <div :key="'slash-' + effectKey" class="slash" aria-hidden="true"></div>
        <div v-if="hitIntensity !== 'normal'" :key="'burst-' + effectKey" class="score-burst" aria-hidden="true">
          <i v-for="n in 12" :key="n" :style="{ '--ray': n * 30 + 'deg' }"></i>
        </div>
        <div :key="effectKey" class="hit" role="status">−{{ shortNumber(result.damage) }}</div>
      </template>
      <div v-if="breakthroughFlash || treasureFlash" class="breakthrough-flash" role="status">{{ breakthroughFlash ? '境界突破' : treasureFlash }}</div>
      <aside class="prediction" :aria-busy="Boolean(beforeStrike)">
        <div class="prediction-title"><span>◈</span> {{ beforeStrike ? '正在结算' : preview ? '伤害预览' : result ? '上次出招' : '伤害结算' }}</div>
        <div class="formula">
          <div><small>威力 P</small><strong :key="beforeStrike && score.field === 'p' ? scoreIndex : 'p'" :class="{ 'score-pop': beforeStrike && score.field === 'p' }">{{ shortNumber(beforeStrike ? score.p : preview?.p ?? result?.p) }}</strong></div><span>×</span>
          <div><small>倍率 M</small><strong :key="beforeStrike && score.field === 'm' ? scoreIndex : 'm'" :class="{ 'score-pop': beforeStrike && score.field === 'm' }">{{ shortNumber(beforeStrike ? score.m : preview?.m ?? result?.m) }}</strong></div><span>×</span>
          <div><small>共鸣 R</small><strong :key="beforeStrike && score.field === 'r' ? scoreIndex : 'r'" :class="{ 'score-pop': beforeStrike && score.field === 'r' }">{{ shortNumber(beforeStrike ? score.r : preview?.r ?? result?.r) }}</strong></div>
        </div>
        <div class="output"><span>最终伤害</span><strong :key="effectKey" :class="{ 'score-pop': effectVisible }">{{ shortNumber(preview?.damage ?? result?.damage ?? (beforeStrike ? score.damage : '')) }}</strong></div>
        <div class="resonance">
          <span>{{ beforeStrike ? '◈ 生效中' : '◈ 共鸣' }}</span>
          <div v-if="beforeStrike">{{ score.label || '起势' }}</div>
          <div v-else-if="preview?.matches?.length || result?.matches?.length" class="resonance-badges"><span v-for="match in preview?.matches ?? result?.matches" :key="match.id" :data-scope="match.scope" :title="match.scope === 'gear' ? '装备共鸣' : '辅助共鸣'">{{ match.scope === 'gear' ? '装' : '辅' }} · {{ match.name }}<sup v-if="board.resonanceLevels[match.id]">+{{ board.resonanceLevels[match.id] }}</sup></span></div>
          <div v-else>{{ preview ? '未触发共鸣' : result?.resonances.join(' · ') || '出招后揭晓' }}</div>
          <small v-if="preview?.counter" class="counter-status" :class="{ countered: !preview.cut }">{{ preview.counter.text }}</small>
        </div>
        <button class="text-button" :disabled="!result && !preview" @click="ledger = true">查看结算步骤 <span aria-hidden="true">↗</span></button>
      </aside>
    </section>

    <p v-if="storageNotice" role="alert" class="warning">{{ storageNotice }}</p>

    <section v-if="player?.pending && !beforeStrike" class="reward panel">
      <div class="section-line"><h2><i></i>随机机缘</h2><span>第 {{ player.pending.stage + 1 }} 关首通 · 三选一</span></div>
      <div class="reward-grid">
        <button v-for="(reward, index) in player.pending.choices" :key="index" class="reward-card" :data-quality="reward.quality" @click="selectReward(index)">
          <span>{{ qualityFor(reward.quality).name }}</span><strong>{{ rewardTitle(reward) }}</strong><small>{{ rewardText(reward) }}</small>
        </button>
      </div>
    </section>

    <section class="equipment panel" aria-label="固定装备">
      <div class="section-line"><h2><i></i>固定装备</h2><span>{{ phase === 'battle' ? '装备在每次出招时生效' : '在卡库更换装备' }}</span></div>
      <div class="gear-grid">
        <div v-for="(id, index) in board.gear" :key="index" class="gear" :class="sourceClasses('g:' + id)" :data-element="catalog[id].element">
          <button class="gear-info" :aria-label="catalog[id].name + ' · ' + gearSlots[index]" @click="equipmentDetail = id">
            <span class="gear-icon" aria-hidden="true">{{ catalog[id].icon }}</span>
            <span class="gear-copy">
              <span class="gear-meta"><span>{{ gearSlots[index] }}{{ index >= 4 ? ' ' + (index - 3) : '' }}</span><EffectBadges :badges="gearFaces[index].badges" /></span>
              <strong>{{ catalog[id].name }}<sup v-if="board.gearLevels[id]">+{{ board.gearLevels[id] }}</sup></strong>
              <small v-for="(effect, effectIndex) in gearFaces[index].special" :key="effectIndex" class="special-effect" :class="{ triggered: preview?.activeEffects?.['g:' + id]?.includes(effect.index) }" :data-effect="effect.op">{{ effect.description }}</small>
            </span>
          </button>
        </div>
      </div>
    </section>

    <section v-if="phase === 'start' || phase === 'battle'" class="hand-panel panel" aria-label="辅助手牌">
      <div class="section-line"><h2><i></i>辅助手牌 <small>{{ visibleBoard.selected.length }} / 3 已选</small></h2><span class="piles">抽牌堆 <b>{{ visibleBoard.draw.length }}</b> <em></em> 弃牌堆 <b>{{ visibleBoard.discard.length }}</b><template v-if="visibleBoard.shuffles"> <em></em> 洗牌 <b>{{ visibleBoard.shuffles }}</b></template></span></div>
      <div class="hand" :style="{ '--hand-size': hand.length }">
        <button v-for="(copy, index) in hand" :key="deal + '-' + copy.uid" :style="{ '--deal-index': index }" type="button" class="card" :class="[sourceClasses('a:' + copy.uid), { selected: visibleBoard.selected.includes(copy.uid) }]" :data-element="catalog[copy.id].element" :disabled="!run || Boolean(beforeStrike)" :aria-pressed="visibleBoard.selected.includes(copy.uid)" @focus="inspectId = copy.uid" @pointerenter="$event.pointerType === 'mouse' && (inspectId = copy.uid)" @click="chooseCard(copy.uid)">
          <CardFace :card="catalog[copy.id]" :level="copy.level" :campaign-growth="run?.expedition?.campaignGrowth" :selected="visibleBoard.selected.includes(copy.uid)" :active-effects="preview?.activeEffects?.['a:' + copy.uid]" />
        </button>
      </div>
      <button v-if="inspected" class="hand-detail" :class="sourceClasses('a:' + inspected.uid)" :disabled="Boolean(beforeStrike)" @click="cardDetail = inspected">
        <strong>{{ catalog[inspected.id].name }}{{ inspected.level ? ' +' + inspected.level : '' }}</strong>
        <span>{{ describe(catalog[inspected.id], inspected.level, run?.expedition?.campaignGrowth) }}</span><i aria-hidden="true">↗</i>
      </button>
      <div class="actions">
        <button class="secondary" :disabled="!run || Boolean(beforeStrike) || !board.redraws || !visibleBoard.selected.length" @click="replaceCards">↻　弃牌 <small>{{ board.redraws }} / {{ board.redraws + board.usedRedraws }}</small></button>
        <button class="primary strike" :disabled="!run || Boolean(beforeStrike)" @click="strike">{{ beforeStrike ? '结算中' : '⚔　出 招' }}</button>
        <button v-if="result" class="text-button last" @click="ledger = true">上次结算 · {{ result.damage }}</button>
      </div>
    </section>

    <section v-if="player && !beforeStrike && !player.pending && phase !== 'battle'" class="end panel">
      <h2>{{ phase === 'lost' ? '试炼止步' : '继续修行' }}</h2>
      <p>{{ phase === 'lost' ? '角色成长已保留' : '已累计首通 ' + player.frontier + ' 关' }}</p>
      <button v-if="player.breakthrough !== null" class="primary" @click="tab = 'cultivate'">前往修行突破</button>
      <button v-else class="primary" @click="enter()">{{ phase === 'lost' ? '继续挑战' : '挑战第 ' + (player.frontier + 1) + ' 关' }}</button>
    </section>
  </main>

  <CampaignPanel v-else :tab="tab" :player="player" @train="enter" @breakthrough="showBreakthrough" />
  <nav class="campaign-nav" aria-label="修仙导航">
    <button v-for="item in tabs" :key="item.id" :aria-current="tab === item.id ? 'page' : undefined" @click="tab = item.id"><i>{{ item.icon }}</i>{{ item.name }}<span v-if="item.id === 'battle' && player?.pending && !beforeStrike" class="pending-dot" aria-label="待领机缘"></span></button>
  </nav>

  <div v-if="help || ledger || equipmentDetail || cardDetail || chosenOpportunity || enemyDetail" class="backdrop" @click.self="closeDialog" @keydown.esc="closeDialog">
    <section tabindex="-1" class="modal panel" role="dialog" aria-modal="true" :aria-label="chosenOpportunity ? '机缘详情' : enemyDetail ? '敌人词缀' : help ? '试炼规则' : ledger ? '伤害结算' : cardDetail ? catalog[cardDetail.id].name : equipmentDetail ? catalog[equipmentDetail].name : '试炼详情'">
      <button class="close" aria-label="关闭" @click="closeDialog">×</button>
      <template v-if="chosenOpportunity">
        <h2>{{ rewardTitle(chosenOpportunity) }}</h2>
        <p class="reward-quality-label" :data-quality="chosenOpportunity.quality">{{ qualityFor(chosenOpportunity.quality).name }}机缘</p>
        <p>{{ rewardText(chosenOpportunity) }}</p>
        <div class="collection-actions"><button class="secondary" @click="closeDialog">返回</button><button class="primary" @click="claimReward">领取机缘</button></div>
      </template>
      <template v-else-if="enemyDetail">
        <h2>{{ enemy.name }}</h2>
        <p>{{ enemy.title }}</p>
        <ul><li v-for="affix in enemy.affixes" :key="affix.id">{{ affix.name }} · {{ affix.text }}</li></ul>
      </template>
      <template v-else-if="help">
        <h2>试炼规则</h2>
        <ul><li>每关最多出招四次。累计伤害达到目标即破关。</li><li>每手默认五张，最多选三张。出招后整手进入弃牌堆；弃牌则仅替换所选牌，每关默认两次。</li><li>仅所选辅助牌的属性参与共鸣。固定装备每次生效。</li><li>威力与普通倍率先相加，随后处理独立乘算、共鸣与敌人减伤。乘算保留四位小数并向下截断，最终伤害向下取整。</li><li>抽牌堆不足时洗回此前累积的弃牌。同一随机种子与操作顺序会得到相同结果。</li></ul>
        <p class="badge-legend"><span data-effect="p">威力 +</span><span data-effect="m">倍率 +</span><span data-effect="x">倍率 ×</span><span data-effect="pierce">破甲</span></p>
        <details><summary>共鸣图谱</summary><ul><li v-for="res in resonances" :key="res.name">{{ res.name }} · {{ (res.elements ?? res.cards?.map(id => catalog[id].name) ?? [...(res.tags ?? []), ...(res.weapon ? [res.weapon] : [])]).join(' + ') }} · R ×{{ res.factor / 100 }}</li></ul></details>
      </template>
      <template v-else-if="ledger">
        <h2>伤害结算</h2>
        <details v-if="preview" open><summary>本次预览 · {{ preview.damage }}</summary><ol><li v-for="(step, index) in preview.steps" :key="index">{{ step }}</li></ol></details>
        <details open v-if="run?.last"><summary>上次出招 · {{ run.last.damage }}</summary><ol><li v-for="(step, index) in run.last.steps" :key="index" class="settlement-step" :style="{ animationDelay: Math.min(index, 18) * 38 + 'ms' }">{{ step }}</li></ol></details>
      </template>
      <template v-else-if="cardDetail">
        <h2>{{ catalog[cardDetail.id].name }}{{ cardDetail.level ? ' +' + cardDetail.level : '' }}</h2>
        <p>{{ catalog[cardDetail.id].element }}系 · {{ catalog[cardDetail.id].tags.join(' / ') }}</p>
        <p>{{ describe(catalog[cardDetail.id], cardDetail.level, run?.expedition?.campaignGrowth) }}</p>
      </template>
      <template v-else-if="equipmentDetail">
        <h2>{{ catalog[equipmentDetail].name }}</h2>
        <p>{{ [catalog[equipmentDetail].slot, catalog[equipmentDetail].weapon, ...catalog[equipmentDetail].tags].filter(Boolean).join(' · ') }} · {{ describe(catalog[equipmentDetail], board.gearLevels[equipmentDetail] ?? 0, run?.expedition?.campaignGrowth) }}</p>
      </template>
    </section>
  </div>
</template>
