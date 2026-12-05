<script setup lang="ts">
import { computed, ref } from 'vue'
import { CARD_BY_ID, getCardDisplayName } from '../../data/cards'
import { EVOLUTIONS_BY_CARD } from '../../data/evolutions'
import { getCardArtUrl, getRarityFrameUrl, getSceneBgUrl } from '../../data/v3-assets'
import { formatCompactNumber } from '../../engine/format'
import {
  FULL_RESPEC_DAO_YUAN_COST,
  RESPEC_DAO_YUAN_COST,
  canBreakthroughCard,
  getCardExpForNextLevel,
  getCardLevelCapForGrade,
  getCatchUpMultiplier,
} from '../../engine/progression'
import { EVOLUTION_TIER_GRADES, EVOLUTION_TIER_KEYS, GRADE_NAMES, REALM_NAMES } from '../../engine/types'
import type { EvolutionOption, EvolutionTierKey, PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'
import V4SelectSheet from './V4SelectSheet.vue'
import type { SelectSheetOption } from './V4SelectSheet.vue'

const props = defineProps<{
  save: PlayerSaveState
  cardId: string
  readOnly: boolean // true during active battle
  freeRespecScope?: 'xuan' | 'any_tier' | 'full_card' | null
}>()

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'cultivate', cardId: string, kind: 'exp' | 'mastery', times: number): void
  (e: 'breakthrough', cardId: string, option?: EvolutionOption): void
  (e: 'respec-single', cardId: string, tierKey: EvolutionTierKey, opt: EvolutionOption, free: boolean): void
  (e: 'respec-full', cardId: string, map: Partial<Record<EvolutionTierKey, EvolutionOption>>, free: boolean): void
}>()

const tab = ref<'attr' | 'cultivate' | 'evo' | 'record'>(props.freeRespecScope ? 'evo' : 'attr')
const chosenBtOpt = ref<EvolutionOption>('A')
const respecTier = ref<EvolutionTierKey>('xuan')
const respecOpt = ref<EvolutionOption>('A')
const showTierSheet = ref(false)
const showFullRespec = ref(props.freeRespecScope === 'full_card')

const respecTierOptions = computed<SelectSheetOption[]>(() =>
  EVOLUTION_TIER_KEYS.map((tk, idx) => {
    const unlocked = Boolean(owned.value && owned.value.grade >= idx + 2)
    const blockedByScope = props.freeRespecScope === 'xuan' && tk !== 'xuan'
    return {
      value: tk,
      label: `${EVOLUTION_TIER_GRADES[idx]}进化`,
      badge: props.freeRespecScope ? '免费' : `${RESPEC_DAO_YUAN_COST[tk]}道源`,
      desc: unlocked
        ? `当前已选 ${owned.value?.evolutions[tk] ?? '未选'}`
        : '尚未突破至该品阶',
      disabled: !unlocked || blockedByScope,
    }
  }),
)

const currentRespecTierLabel = computed(() => {
  const idx = EVOLUTION_TIER_KEYS.indexOf(respecTier.value)
  const name = idx >= 0 ? EVOLUTION_TIER_GRADES[idx] : '玄品'
  const cost = props.freeRespecScope ? '免费' : `${RESPEC_DAO_YUAN_COST[respecTier.value]}道源`
  return `${name}（${cost}）`
})
const fullMap = ref<Partial<Record<EvolutionTierKey, EvolutionOption>>>({
  xuan: props.save.ownedCards[props.cardId]?.evolutions.xuan ?? 'A',
  di: props.save.ownedCards[props.cardId]?.evolutions.di ?? 'A',
  tian: props.save.ownedCards[props.cardId]?.evolutions.tian ?? 'A',
  sheng: props.save.ownedCards[props.cardId]?.evolutions.sheng ?? 'A',
  xian: props.save.ownedCards[props.cardId]?.evolutions.xian ?? 'A',
})

function openFullRespecEditor() {
  const ev = owned.value?.evolutions ?? {}
  fullMap.value = {
    xuan: ev.xuan ?? 'A',
    di: ev.di ?? 'A',
    tian: ev.tian ?? 'A',
    sheng: ev.sheng ?? 'A',
    xian: ev.xian ?? 'A',
  }
  showFullRespec.value = true
}

function submitFullRespec() {
  if (!owned.value) return
  const payload: Partial<Record<EvolutionTierKey, EvolutionOption>> = {}
  for (let i = 0; i < EVOLUTION_TIER_KEYS.length; i++) {
    const tk = EVOLUTION_TIER_KEYS[i]
    if (owned.value.grade >= i + 2) {
      payload[tk] = fullMap.value[tk] ?? 'A'
    }
  }
  emit('respec-full', props.cardId, payload, props.freeRespecScope === 'full_card')
  showFullRespec.value = false
}
const feedback = ref('')

const def = computed(() => CARD_BY_ID[props.cardId])
const owned = computed(() => props.save.ownedCards[props.cardId] ?? null)
const grade = computed(() => owned.value?.grade ?? 0)
const displayName = computed(() => getCardDisplayName(props.cardId, grade.value, owned.value?.customName))
const heroArtSrc = computed(() => getCardArtUrl(props.cardId, def.value?.artPath))
const heroFrameSrc = computed(() => getRarityFrameUrl(grade.value))
const detailBgStyle = {
  backgroundImage: `linear-gradient(180deg, rgba(10, 15, 25, 0.72), rgba(8, 12, 22, 0.94)), url('${getSceneBgUrl('inventory')}')`,
}
const evos = computed(() => EVOLUTIONS_BY_CARD[props.cardId] ?? [])
const btCheck = computed(() => canBreakthroughCard(props.save, props.cardId))
const nextLvReq = computed(() => (owned.value ? getCardExpForNextLevel(owned.value.level) : 20))
const lvCap = computed(() => getCardLevelCapForGrade(grade.value))
const catchUp = computed(() => getCatchUpMultiplier(props.save, props.cardId))

const stonesToCapCount = computed(() => {
  if (!owned.value) return 0
  let lv = owned.value.level
  let exp = owned.value.exp
  let need = 0
  while (lv < lvCap.value) {
    const req = getCardExpForNextLevel(lv)
    if (exp >= req) {
      exp -= req
      lv++
    } else {
      need += req - exp
      exp = 0
      lv++
    }
  }
  const times = Math.ceil(need / 100)
  return Math.min(times, Math.floor(props.save.spiritStones / 100))
})

function evoFor(tierIdx: number, opt: EvolutionOption) {
  return evos.value.find(e => e.id === `${props.cardId}_${tierIdx + 1}${opt}`)
}

function showMsg(msg: string) {
  feedback.value = msg
  setTimeout(() => { feedback.value = '' }, 2200)
}
</script>

<template>
  <div class="detail-page" :style="detailBgStyle">
    <header class="v4-topbar">
      <h2 class="v4-title" style="font-size: 18px">{{ displayName }}</h2>
    </header>

    <div class="v4-page-scroll no-nav detail-body">
      <!-- Hero Large Card Art + V3 Rarity Frame + Core Header -->
      <div class="v4-panel hero-card" :class="`grade-border-${grade}`" :data-card-id="cardId">
        <div class="hero-art-box">
          <img :src="heroArtSrc" :alt="displayName" :data-card-art="cardId" class="hero-art" />
          <img :src="heroFrameSrc" alt="" class="hero-frame" aria-hidden="true" />
        </div>
        <div class="hero-info">
          <div class="hi-top">
            <span class="v4-pill" :style="{ color: `var(--grade-${grade})`, borderColor: `var(--grade-${grade})` }">
              {{ GRADE_NAMES[grade] }}
            </span>
            <span v-if="owned" class="v4-pill v4-pill-gold v4-num">Lv.{{ owned.level }} / {{ lvCap }}</span>
            <span v-else class="v4-pill">未获得</span>
            <span v-if="def?.element !== '无'" class="v4-pill">{{ def?.element }}属性</span>
          </div>
          <div class="hi-role">{{ def?.roleTag }}</div>
          <p class="hi-flavor">「{{ def?.flavor }}」</p>
          <div v-if="!owned" class="unlock-note">获取方式：{{ def?.unlockNote }}</div>
        </div>
      </div>

      <!-- 4 Sub-tabs (NO dismantle!) -->
      <div class="sub-tabs">
        <button type="button" class="sub-tab" :class="{ active: tab === 'attr' }" @click="tab = 'attr'">属性</button>
        <button type="button" class="sub-tab" :class="{ active: tab === 'cultivate' }" :disabled="readOnly || !owned" @click="tab = 'cultivate'">培养</button>
        <button type="button" class="sub-tab" :class="{ active: tab === 'evo' }" @click="tab = 'evo'">进化与重修</button>
        <button type="button" class="sub-tab" :class="{ active: tab === 'record' }" :disabled="!owned" @click="tab = 'record'">道录</button>
      </div>

      <div v-if="feedback" class="v4-pill v4-pill-gold" style="align-self: center">{{ feedback }}</div>

      <!-- TAB 1: Attributes -->
      <div v-if="tab === 'attr'" class="v4-panel info-stack">
        <div class="info-block">
          <span class="ib-title">基础能力</span>
          <p class="ib-text">{{ def?.baseSummary }}</p>
        </div>
        <div class="info-block">
          <span class="ib-title">灵品觉醒 · {{ def?.awakeningName }} {{ grade >= 1 ? '（已觉醒）' : '（灵品解锁）' }}</span>
          <p class="ib-text">{{ def?.awakeningSummary }}</p>
        </div>
        <div v-if="def?.manualConfig" class="info-block">
          <span class="ib-title">本命神通 · {{ def.manualConfig.daoArtName }}（金丹解锁）</span>
          <p class="ib-text">{{ def.manualConfig.daoArtDesc }}</p>
        </div>
        <div class="info-block">
          <span class="ib-title">专属参悟条件</span>
          <p class="ib-text">{{ def?.masteryCondition }}</p>
        </div>
        <div v-if="owned" class="v4-num stat-line">
          <span>当前经验：{{ owned.exp }} / {{ nextLvReq }}</span>
          <span>累计参悟：{{ owned.mastery }}</span>
          <span v-if="catchUp > 1" style="color: var(--success)">大道反哺 ×{{ catchUp }}</span>
        </div>
      </div>

      <!-- TAB 2: Spirit Stone Cultivation -->
      <div v-else-if="tab === 'cultivate' && owned" class="v4-panel info-stack">
        <div class="stat-line v4-num">
          <span>拥有灵石：{{ formatCompactNumber(save.spiritStones) }}</span>
          <span>当前等级：Lv.{{ owned.level }} / {{ lvCap }}</span>
          <span>累计参悟：{{ owned.mastery }}</span>
        </div>

        <div class="cult-btns">
          <button
            type="button"
            class="v4-btn v4-btn-primary"
            :disabled="save.spiritStones < 100"
            @click="emit('cultivate', cardId, 'exp', 1); showMsg('注入100经验')"
          >
            静心参悟（100灵石 → +100经验）
          </button>
          <button
            type="button"
            class="v4-btn"
            :disabled="stonesToCapCount <= 0"
            @click="emit('cultivate', cardId, 'exp', stonesToCapCount); showMsg(`批量培养至当前上限（消耗${stonesToCapCount * 100}灵石）`)"
          >
            一键培养至当前上限（需 {{ stonesToCapCount * 100 }} 灵石）
          </button>
          <button
            type="button"
            class="v4-btn"
            :disabled="save.spiritStones < 300"
            @click="emit('cultivate', cardId, 'mastery', 1); showMsg('参悟进度+10')"
          >
            悟道修行（300灵石 → +10参悟）
          </button>
        </div>

        <!-- Breakthrough trigger -->
        <div class="bt-section">
          <div class="ib-title">品阶突破</div>
          <div v-if="grade >= 6" style="font-size: 13px; color: var(--gold-bright)">已臻仙品最高品阶！</div>
          <template v-else>
            <div v-if="btCheck.nextReq" class="bt-reqs v4-num">
              <span>目标：{{ btCheck.nextReq.gradeName }}</span>
              <span>等级 Lv.{{ btCheck.nextReq.reqLevel }}</span>
              <span>境界 {{ REALM_NAMES[btCheck.nextReq.reqRealm - 1] }}</span>
              <span>参悟 {{ owned.mastery }} / {{ btCheck.nextReq.reqMastery }}</span>
            </div>
            <div v-if="btCheck.can && btCheck.nextReq && btCheck.nextReq.targetGrade >= 2" class="bt-pick-row">
              <div style="font-size: 12px; color: var(--gold); margin-bottom: 6px">
                选择突破领悟方向（各品阶独立三选一，不限制后续品阶选择）：
              </div>
              <button
                v-for="opt in (['A', 'B', 'C'] as const)"
                :key="opt"
                type="button"
                class="evo-opt-btn"
                :class="{ active: chosenBtOpt === opt }"
                @click="chosenBtOpt = opt"
              >
                <strong>{{ opt }}</strong>
                <span>{{ evoFor(btCheck.nextReq.targetGrade - 2, opt)?.effective_rule }}</span>
              </button>
            </div>
            <button
              type="button"
              class="v4-btn v4-btn-primary"
              style="width: 100%; margin-top: 8px"
              :disabled="!btCheck.can"
              @click="emit('breakthrough', cardId, btCheck.nextReq && btCheck.nextReq.targetGrade >= 2 ? chosenBtOpt : undefined)"
            >
              {{ btCheck.can ? `突破至${btCheck.nextReq?.gradeName}` : btCheck.reason }}
            </button>
          </template>
        </div>
      </div>

      <!-- TAB 3: 5-Tier Independent Evolutions & Dao Yuan Respec -->
      <div v-else-if="tab === 'evo'" class="info-stack">
        <div class="v4-panel" style="font-size: 12px; color: var(--gold)">
          五阶独立三选一（243种自由组合）：任意品阶选择均不限制下一品阶方向。
        </div>

        <div v-for="(tk, idx) in EVOLUTION_TIER_KEYS" :key="tk" class="v4-panel tier-card">
          <div class="tc-head">
            <strong :style="{ color: `var(--grade-${idx + 2})` }">{{ EVOLUTION_TIER_GRADES[idx] }}进化</strong>
            <span class="v4-pill" :class="{ 'v4-pill-gold': owned && owned.grade >= idx + 2 }">
              {{ owned && owned.grade >= idx + 2 ? `已选 ${owned.evolutions[tk] ?? '未选'}` : '未解锁' }}
            </span>
          </div>
          <div class="tc-opts">
            <div
              v-for="opt in (['A', 'B', 'C'] as const)"
              :key="opt"
              class="tc-opt"
              :class="{ chosen: owned?.evolutions[tk] === opt }"
            >
              <span class="opt-letter">{{ opt }}</span>
              <span class="opt-rule">{{ evoFor(idx, opt)?.effective_rule }}</span>
            </div>
          </div>
        </div>

        <!-- Dao Yuan Respec Controls (Non-battle & grade >= 2) -->
        <div v-if="!readOnly && owned && owned.grade >= 2" class="v4-panel info-stack">
          <div class="ib-title">
            {{ freeRespecScope ? '免费重修机缘生效中' : `大道重修（当前道源：${save.daoYuan}）` }}
          </div>
          <div class="respec-controls">
            <button
              type="button"
              class="tier-trigger-btn"
              data-testid="respec-tier-btn"
              @click="showTierSheet = true"
            >
              <span class="ttb-lbl">重修品阶</span>
              <strong class="ttb-val">{{ currentRespecTierLabel }}</strong>
              <span class="ttb-act">切换</span>
            </button>

            <div class="respec-opt-bar">
              <div class="seg-group" role="radiogroup" aria-label="改选分支">
                <button
                  v-for="opt in (['A', 'B', 'C'] as const)"
                  :key="opt"
                  type="button"
                  role="radio"
                  :aria-checked="respecOpt === opt"
                  class="seg-btn"
                  :class="{ active: respecOpt === opt }"
                  @click="respecOpt = opt"
                >
                  改选 {{ opt }}
                </button>
              </div>
              <button
                type="button"
                class="v4-btn v4-btn-primary v4-btn-sm"
                @click="emit('respec-single', cardId, respecTier, respecOpt, Boolean(freeRespecScope))"
              >
                重修单阶
              </button>
            </div>
          </div>

          <V4SelectSheet
            :open="showTierSheet"
            title="选择重修品阶"
            subtitle="仅可重修当前已解锁的进化品阶"
            :options="respecTierOptions"
            :model-value="respecTier"
            @update:model-value="val => { respecTier = val as EvolutionTierKey }"
            @close="showTierSheet = false"
          />
          <!-- WF-004: Per-tier independent A/B/C full-card respec selector -->
          <div style="border-top: 1px solid var(--border-soft); padding-top: 10px; margin-top: 4px">
            <button
              v-if="!showFullRespec"
              type="button"
              class="v4-btn"
              style="width: 100%"
              :disabled="freeRespecScope !== 'full_card' && save.daoYuan < FULL_RESPEC_DAO_YUAN_COST"
              @click="openFullRespecEditor"
            >
              整卡重修 · 逐阶自选（{{ freeRespecScope === 'full_card' ? '免费' : `${FULL_RESPEC_DAO_YUAN_COST}道源` }}）
            </button>
            <div v-else class="full-respec-box">
              <div style="font-size: 13px; color: var(--gold-bright); font-weight: 700">
                整卡重修：为各已解锁品阶分别选择 A / B / C（保留等级与经验）
              </div>
              <div
                v-for="(tk, idx) in EVOLUTION_TIER_KEYS"
                :key="`fr-${tk}`"
                class="fr-tier-row"
                :class="{ locked: owned.grade < idx + 2 }"
              >
                <span class="fr-tier-lbl" :style="{ color: `var(--grade-${idx + 2})` }">
                  {{ EVOLUTION_TIER_GRADES[idx] }}
                </span>
                <div v-if="owned.grade >= idx + 2" class="fr-opt-group">
                  <button
                    v-for="opt in (['A', 'B', 'C'] as const)"
                    :key="`fr-${tk}-${opt}`"
                    type="button"
                    class="v4-btn v4-btn-sm fr-opt-btn"
                    :class="{ 'v4-btn-primary': fullMap[tk] === opt }"
                    :aria-label="`${EVOLUTION_TIER_GRADES[idx]}选${opt}`"
                    @click="fullMap[tk] = opt"
                  >
                    {{ opt }}
                  </button>
                </div>
                <span v-else class="v4-pill">未解锁</span>
              </div>
              <div style="display: flex; gap: 8px; margin-top: 6px">
                <button type="button" class="v4-btn" style="flex: 1" @click="showFullRespec = false">取消</button>
                <button
                  type="button"
                  class="v4-btn v4-btn-primary"
                  style="flex: 2"
                  :disabled="freeRespecScope !== 'full_card' && save.daoYuan < FULL_RESPEC_DAO_YUAN_COST"
                  @click="submitFullRespec"
                >
                  确认整卡重修（{{ freeRespecScope === 'full_card' ? '免费' : `${FULL_RESPEC_DAO_YUAN_COST}道源` }}）
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 4: Card Dao Record -->
      <div v-else-if="tab === 'record' && owned" class="v4-panel info-stack v4-num">
        <div class="rec-row"><span>累计出战次数</span><strong>{{ owned.timesPlayed }}</strong></div>
        <div class="rec-row"><span>参与胜利场次</span><strong>{{ owned.timesWon }}</strong></div>
        <div class="rec-row"><span>最高同场单招伤害</span><strong>{{ formatCompactNumber(owned.bestContribution) }}</strong></div>
        <div class="rec-row"><span>累计参悟进度</span><strong>{{ owned.mastery }}</strong></div>
      </div>
    </div>

    <footer class="v4-bottom-bar">
      <button type="button" class="v4-back-btn" @click="emit('back')">
        <SvgIcon name="back" :size="16" />返回
      </button>
    </footer>
  </div>
</template>

<style scoped>
.detail-page {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background-size: cover;
  background-position: center top;
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hero-card {
  display: flex;
  gap: 12px;
  align-items: center;
}

.hero-art-box {
  position: relative;
  width: 96px;
  aspect-ratio: 3 / 4;
  border-radius: 6px;
  overflow: hidden;
  background: #090E17;
  flex-shrink: 0;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.65);
}

.hero-art {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.hero-frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
}

.hero-info {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hi-top {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.hi-role {
  font-size: 13px;
  color: var(--gold);
  font-weight: 600;
}

.hi-flavor {
  margin: 0;
  font-size: 12px;
  color: var(--text-sub);
  font-style: italic;
}

.unlock-note {
  font-size: 12px;
  color: var(--gold-bright);
}

.sub-tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.sub-tab {
  min-height: 44px;
  border-radius: 6px;
  border: 1px solid var(--border-soft);
  background: var(--panel);
  color: var(--text-sub);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.sub-tab.active {
  border-color: var(--gold-bright);
  color: var(--gold-bright);
  background: rgba(121, 97, 58, 0.32);
}

.sub-tab:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.info-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ib-title {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--gold);
  margin-bottom: 4px;
}

.ib-text {
  margin: 0;
  font-size: 13px;
  color: var(--text);
}

.stat-line {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 13px;
  color: var(--text-sub);
  padding-top: 8px;
  border-top: 1px solid var(--border-soft);
}

.cult-btns {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bt-section {
  padding-top: 10px;
  border-top: 1px solid var(--border-soft);
}

.bt-reqs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--text-sub);
  margin-bottom: 8px;
}

.bt-pick-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.evo-opt-btn {
  display: flex;
  gap: 8px;
  align-items: center;
  text-align: left;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-soft);
  background: rgba(11, 16, 25, 0.78);
  color: var(--text);
  font-size: 13px;
  cursor: pointer;
}

.evo-opt-btn.active {
  border-color: var(--gold-bright);
  background: rgba(121, 97, 58, 0.35);
}

.tc-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.tc-opts {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.tc-opt {
  display: flex;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.65);
  border: 1px solid transparent;
  font-size: 13px;
}

.tc-opt.chosen {
  border-color: var(--gold);
  background: rgba(121, 97, 58, 0.25);
}

.opt-letter {
  font-weight: 800;
  color: var(--gold-bright);
  width: 16px;
  flex-shrink: 0;
}

.respec-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tier-trigger-btn {
  width: 100%;
  min-height: 44px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid rgba(212, 175, 106, 0.5);
  background: rgba(11, 16, 26, 0.88);
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-family: var(--font-sans);
}

.ttb-lbl {
  font-size: 12px;
  color: var(--text-sub);
}

.ttb-val {
  flex: 1;
  text-align: left;
  font-size: 13.5px;
  color: var(--gold-bright);
}

.ttb-act {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid rgba(212, 175, 106, 0.5);
  background: rgba(121, 97, 58, 0.28);
  color: var(--gold-bright);
}

.respec-opt-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.seg-group {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  border: 1px solid rgba(121, 97, 58, 0.4);
  background: rgba(9, 14, 23, 0.88);
}

.seg-btn {
  min-height: 36px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.seg-btn.active {
  border-color: rgba(238, 200, 122, 0.82);
  background: linear-gradient(180deg, rgba(108, 82, 40, 0.55), rgba(46, 36, 20, 0.82));
  color: var(--gold-bright);
}

.rec-row {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  padding: 6px 0;
  border-bottom: 1px solid var(--border-soft);
}

.full-respec-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: rgba(11, 16, 25, 0.8);
}

.fr-tier-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.fr-tier-row.locked {
  opacity: 0.55;
}

.fr-tier-lbl {
  font-size: 13px;
  font-weight: 700;
  min-width: 48px;
}

.fr-opt-group {
  display: flex;
  gap: 6px;
}

.fr-opt-btn {
  min-width: 44px;
  min-height: 44px;
  font-weight: 700;
}
</style>
