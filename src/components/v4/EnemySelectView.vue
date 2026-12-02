<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import '../../styles/enemy-select-pilot.css'
import { CARD_BY_ID } from '../../data/cards'
import { ENEMY_BY_ID, TRAIT_BY_NAME } from '../../data/enemies'
import { getEnemyArtUrl, getSceneBgUrl, getTraitArtUrl } from '../../data/v3-assets'
import { assetUrl, formatCompactNumber, formatRealmLabel } from '../../engine/format'
import { canStartRealmBreakthrough, getRequiredCultivation } from '../../engine/progression'
import type { PlayerSaveState } from '../../engine/types'
import { audioManager } from '../../sound'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'start-candidate', candidateId: string): void
  (e: 'switch-preset', presetId: number): void
  (e: 'open-breakthrough'): void
  (e: 'open-endless'): void
  (e: 'open-inheritance'): void
}>()

const btCheck = computed(() => canStartRealmBreakthrough(props.save))
const reqCult = computed(() => getRequiredCultivation(props.save.realm, props.save.layer))
const cultPct = computed(() =>
  props.save.ascended ? 100 : Math.min(100, Math.round((props.save.cultivation / Math.max(1, reqCult.value)) * 100)),
)

const modeLabel = (mode: string) => {
  if (mode === 'spar') return '日常切磋'
  if (mode === 'debate') return '修士论道'
  if (mode === 'cross_realm') return '越境挑战'
  return '生死斗法'
}

const selectedId = ref('')
const detailId = ref('')
watch(
  () => props.save.enemyCandidates.map(c => c.candidateId).join('|'),
  () => {
    if (!props.save.enemyCandidates.some(c => c.candidateId === selectedId.value)) {
      selectedId.value = props.save.enemyCandidates[0]?.candidateId ?? ''
    }
    detailId.value = ''
  },
  { immediate: true },
)
const selected = computed(() => props.save.enemyCandidates.find(c => c.candidateId === selectedId.value))
const detail = computed(() => props.save.enemyCandidates.find(c => c.candidateId === detailId.value))

function selectCandidate(candidateId: string) {
  if (selectedId.value !== candidateId) {
    selectedId.value = candidateId
    audioManager.play('select')
  }
}

const art = (id: string) => getEnemyArtUrl(id, ENEMY_BY_ID[id]?.artPath ?? '/ui-pilot/mountains.jpg')
const scene = {
  '--wf-scene': `url('${getSceneBgUrl('enemy-select')}')`,
  '--wf-corner': `url('${assetUrl('/ui-pilot/corners.svg')}')`,
}
</script>
<template>
  <div class="v4-page-scroll wf-select" :style="scene">
    <h2 class="wf-heading">择敌问道</h2><p class="wf-kicker">择一对手切磋 · 在战斗中精进修为</p>
    <section class="wf-status">
      <div><div class="wf-realm">{{ formatRealmLabel(save.realm, save.layer, save.ascended, save.daoLevel) }}</div><div v-if="!save.ascended" class="wf-cult">修为 {{ formatCompactNumber(save.cultivation) }} / {{ formatCompactNumber(reqCult) }}</div><div v-if="!save.ascended" class="wf-meter" role="progressbar" :aria-valuenow="cultPct" aria-valuemin="0" aria-valuemax="100" aria-label="修为进度"><i :style="{width: cultPct+'%'}" /></div></div>
      <div class="wf-money"><span><SvgIcon name="stone" :size="17" /> 灵石 {{ formatCompactNumber(save.spiritStones) }}</span><span><SvgIcon name="daoyuan" :size="17" /> 道源 {{ save.daoYuan }}</span></div>
      <div v-if="save.zaoHuaSlots.length || save.daoLawSlot || save.protectSlot || save.destinySlot" class="wf-opp"><span v-for="z in save.zaoHuaSlots" :key="z.name">{{ z.name }} · {{ z.remainingBattles }}场</span><span v-if="save.daoLawSlot">法则·{{ save.daoLawSlot.name }}</span><span v-if="save.destinySlot">天命·{{ save.destinySlot.name }}({{ save.destinySlot.remainingBattles }})</span><span v-if="save.protectSlot">护命·{{ save.protectSlot.name }}</span></div>
    </section>
    <div class="wf-special"><button v-if="btCheck.can" @click="emit('open-breakthrough')">{{ btCheck.isTribulation ? '开启九重天劫' : '前往境界突破试炼' }}</button><button v-if="save.ascended" @click="emit('open-endless')">无尽问道 · 最高{{ save.endlessHighestFloor }}层 · 安全挑战</button><button v-if="save.realm >= 2 || save.ascended || save.earlyUnlockedInheritances.length > 0" @click="emit('open-inheritance')">传承挑战</button></div>
    <div class="wf-list">
      <article v-for="cand in save.enemyCandidates" :key="cand.candidateId" class="wf-card" :class="{lethal:cand.isLethal,'is-selected':selectedId===cand.candidateId}">
        <i v-for="c in ['tl','tr','br','bl']" :key="c" class="wf-corner" :class="c" />
        <div class="wf-art"><img :src="art(cand.templateId)" :alt="cand.name"/><span class="wf-mode">{{ modeLabel(cand.mode) }}</span></div>
        <div class="wf-info"><div class="wf-name">{{ cand.name }} <span class="wf-quality">{{ cand.quality }}</span><span v-if="cand.specialEncounter" class="wf-quality">{{ cand.specialEncounter }}</span></div><div class="wf-sub">{{ formatRealmLabel(cand.realm,cand.layer) }} · {{ cand.style }}修</div><div class="wf-hp">生命 {{ formatCompactNumber(cand.maxHp) }} <i /></div><div class="wf-traits"><b v-for="t in cand.traits" :key="t">{{ t }}</b><span v-if="!cand.traits.length">无特殊能力</span></div><div class="wf-rewards"><span>修为 <b>+{{ formatCompactNumber(cand.baseCultivation) }}</b></span><span>灵石 <b>+{{ cand.baseSpiritStones }}</b></span><span>胜后三选一</span></div><div class="wf-risk">{{ cand.isLethal ? '战败坠入轮回' : '无死亡风险' }}</div><button v-if="cand.traits.length" class="wf-detail" type="button" :aria-expanded="detailId === cand.candidateId" @click="detailId=detailId===cand.candidateId?'':cand.candidateId">特性详情</button></div>
        <button type="button" class="wf-pick" :aria-label="'选择'+cand.name" :aria-pressed="selectedId===cand.candidateId" @click="selectCandidate(cand.candidateId)" />
      </article>
    </div>
    <section v-if="detail" class="wf-detail-panel">
      <b>{{ detail.name }} · 特性详情</b>
      <div v-for="t in detail.traits" :key="t" class="wf-trait-detail-row">
        <img v-if="getTraitArtUrl(t)" :src="getTraitArtUrl(t)" :alt="t" class="wf-trait-icon" loading="lazy" />
        <div>
          <b>{{ t }}</b> {{ TRAIT_BY_NAME[t]?.rule }}
          <span v-if="TRAIT_BY_NAME[t]?.supplement"> · {{ TRAIT_BY_NAME[t]?.supplement }}</span>
        </div>
      </div>
      <button type="button" @click="detailId=''">关闭详情</button>
    </section>
    <div class="wf-dock">
    <label class="wf-preset">当前配置<select :value="save.activePresetId" @change="emit('switch-preset', Number(($event.target as HTMLSelectElement).value))"><option v-for="p in save.presets" :key="p.id" :value="p.id">{{ p.name }} · {{ CARD_BY_ID[p.manualId]?.name }}</option></select></label>
    <button type="button" class="wf-start" :disabled="!selected" @click="selected && emit('start-candidate',selected.candidateId)">开始问道</button><p v-if="selected" class="wf-selected-label">已选 {{ selected.name }} · {{ selected.isLethal?'战败坠入轮回':'无死亡风险' }}</p>
    </div>
  </div>
</template>

<style scoped>
.wf-trait-detail-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 6px 0;
}

.wf-trait-icon {
  width: 34px;
  height: 34px;
  border-radius: 4px;
  object-fit: cover;
  border: 1px solid #9b7540;
  flex-shrink: 0;
}
</style>
