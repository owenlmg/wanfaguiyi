<script setup lang="ts">
import { computed, ref } from 'vue'
import { CARD_BY_ID, getCardDisplayName } from '../../data/cards'
import { ENEMY_BY_ID, getPlayerBaseP } from '../../data/enemies'
import { getCardArtUrl, getEnemyArtUrl, getPilgrimPortraitUrl, getSceneBgUrl } from '../../data/v3-assets'
import { getMaxNatalAuxSlots, getUnlockedTreasureSlots } from '../../engine/card-helpers'
import { formatCompactNumber, formatRealmLabel } from '../../engine/format'
import {
  canStartRealmBreakthrough,
  getActivePreset,
  getAvailableInheritances,
  getRequiredCultivation,
} from '../../engine/progression'
import { GLOBAL_CAPS } from '../../engine/types'
import type { PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'switch-preset', presetId: number): void
  (e: 'rename-preset', presetId: number, name: string): void
  (e: 'copy-preset', fromId: number, toId: number): void
  (e: 'update-preset', patch: Partial<{
    manualId: string
    equipmentId: string | null
    useBodyAsWeapon: boolean
    moveId: string
    treasureIds: string[]
    natalAuxIds: string[]
    natalTreasureId: string | null
    enabledAuxIds: string[]
  }>): void
  (e: 'open-breakthrough'): void
  (e: 'start-inheritance', cardId: string): void
}>()

const preset = computed(() => getActivePreset(props.save))
const manualDef = computed(() => CARD_BY_ID[preset.value.manualId])
const baseP = computed(() => Math.round(getPlayerBaseP(props.save.realm, props.save.layer, props.save.ascended, props.save.daoLevel)))
const reqCult = computed(() => getRequiredCultivation(props.save.realm, props.save.layer))
const treasureSlots = computed(() => getUnlockedTreasureSlots(props.save.realm, preset.value.manualId))
const natalSlots = computed(() => getMaxNatalAuxSlots(props.save.realm, preset.value.manualId, props.save.ownedCards[preset.value.manualId]))
const btCheck = computed(() => canStartRealmBreakthrough(props.save))
const cultBgStyle = {
  backgroundImage: `linear-gradient(180deg, rgba(10, 15, 25, 0.65), rgba(8, 12, 22, 0.92)), url('${getSceneBgUrl('cultivation')}')`,
}
const pilgrimPortraitSrc = getPilgrimPortraitUrl()

const modalKind = ref<null | 'manual' | 'equipment' | 'move' | 'treasure' | 'natal' | 'deck' | 'rename' | 'inheritance'>(null)
const renameInput = ref('')

const ownedByCat = (cat: string) =>
  Object.keys(props.save.ownedCards).filter(id => CARD_BY_ID[id]?.category === cat)

const inheritances = computed(() => getAvailableInheritances(props.save))

function toggleEnabledAux(cardId: string) {
  const cur = preset.value.enabledAuxIds.slice()
  const idx = cur.indexOf(cardId)
  if (idx >= 0) {
    if (cur.length <= GLOBAL_CAPS.MIN_DECK_POOL_SIZE) return
    if (preset.value.natalAuxIds.includes(cardId)) return
    cur.splice(idx, 1)
  } else {
    if (cur.length >= GLOBAL_CAPS.MAX_DECK_POOL_SIZE) return
    cur.push(cardId)
  }
  emit('update-preset', { enabledAuxIds: cur })
}

function toggleTreasure(cardId: string) {
  const cur = preset.value.treasureIds.slice()
  const idx = cur.indexOf(cardId)
  if (idx >= 0) {
    cur.splice(idx, 1)
  } else {
    if (cur.length >= treasureSlots.value) cur.shift()
    cur.push(cardId)
  }
  emit('update-preset', { treasureIds: cur })
}

function toggleNatalAux(cardId: string) {
  if (!preset.value.enabledAuxIds.includes(cardId)) return
  const cur = preset.value.natalAuxIds.slice()
  const idx = cur.indexOf(cardId)
  if (idx >= 0) {
    cur.splice(idx, 1)
  } else {
    if (cur.length >= natalSlots.value) cur.shift()
    cur.push(cardId)
  }
  emit('update-preset', { natalAuxIds: cur })
}

function openRename() {
  renameInput.value = preset.value.name
  modalKind.value = 'rename'
}

function saveRename() {
  emit('rename-preset', preset.value.id, renameInput.value)
  modalKind.value = null
}
</script>

<template>
  <div class="v4-page-scroll cult-page" :style="cultBgStyle">
    <!-- Top Status Card -->
    <div class="v4-panel cult-top">
      <div>
        <h2 class="v4-title" style="font-size: 20px">{{ save.name }} · 修行</h2>
        <div class="ct-sub v4-num">
          {{ formatRealmLabel(save.realm, save.layer, save.ascended, save.daoLevel) }}
          <span v-if="!save.ascended"> · 修为 {{ formatCompactNumber(save.cultivation) }} / {{ formatCompactNumber(reqCult) }}</span>
        </div>
      </div>
      <div class="ct-cur v4-num">
        <span><SvgIcon name="stone" :size="14" /> {{ formatCompactNumber(save.spiritStones) }}</span>
        <span><SvgIcon name="daoyuan" :size="14" /> {{ save.daoYuan }}</span>
      </div>
    </div>

    <!-- Centerpiece Meditating Cultivator Surrounded by Clickable Slots (NO sidebar, NO HP/Defense!) -->
    <div class="v4-panel altar-panel">
      <div class="altar-grid">
        <button type="button" class="slot-node" :data-card-id="preset.manualId" @click="modalKind = 'manual'">
          <img :src="getCardArtUrl(preset.manualId, manualDef?.artPath)" :alt="manualDef?.name" :data-card-art="preset.manualId" class="sn-thumb" />
          <span class="sn-lbl">主功法</span>
          <strong class="sn-val">{{ manualDef?.name }}</strong>
        </button>

        <button type="button" class="slot-node" :data-card-id="preset.moveId" @click="modalKind = 'move'">
          <img :src="getCardArtUrl(preset.moveId, CARD_BY_ID[preset.moveId]?.artPath)" :alt="getCardDisplayName(preset.moveId, save.ownedCards[preset.moveId]?.grade ?? 0)" :data-card-art="preset.moveId" class="sn-thumb" />
          <span class="sn-lbl">招式</span>
          <strong class="sn-val">{{ getCardDisplayName(preset.moveId, save.ownedCards[preset.moveId]?.grade ?? 0) }}</strong>
        </button>

        <button type="button" class="slot-node" :data-card-id="preset.useBodyAsWeapon ? preset.manualId : (preset.equipmentId ?? 'card_06')" @click="modalKind = 'equipment'">
          <img
            v-if="!preset.useBodyAsWeapon && preset.equipmentId"
            :src="getCardArtUrl(preset.equipmentId, CARD_BY_ID[preset.equipmentId]?.artPath)"
            :alt="getCardDisplayName(preset.equipmentId, save.ownedCards[preset.equipmentId]?.grade ?? 0)"
            :data-card-art="preset.equipmentId"
            class="sn-thumb"
          />
          <span class="sn-lbl">装备</span>
          <strong class="sn-val">
            {{ preset.useBodyAsWeapon ? '以身为器' : getCardDisplayName(preset.equipmentId ?? 'card_06', save.ownedCards[preset.equipmentId ?? 'card_06']?.grade ?? 0) }}
          </strong>
        </button>

        <!-- Centerpiece V3 Pilgrim Portrait -->
        <div class="altar-center">
          <div class="meditate-ring">
            <img :src="pilgrimPortraitSrc" alt="问道行者" class="meditate-img" />
          </div>
        </div>

        <button type="button" class="slot-node" :data-card-id="preset.treasureIds[0] ?? ''" @click="modalKind = 'treasure'">
          <img
            v-if="preset.treasureIds[0]"
            :src="getCardArtUrl(preset.treasureIds[0], CARD_BY_ID[preset.treasureIds[0]]?.artPath)"
            :alt="getCardDisplayName(preset.treasureIds[0], save.ownedCards[preset.treasureIds[0]]?.grade ?? 0)"
            :data-card-art="preset.treasureIds[0]"
            class="sn-thumb"
          />
          <span class="sn-lbl">法宝({{ preset.treasureIds.length }}/{{ treasureSlots }})</span>
          <strong class="sn-val">
            {{ preset.treasureIds.length > 0 ? preset.treasureIds.map(id => CARD_BY_ID[id]?.name).join('·') : (treasureSlots === 0 ? '未解锁' : '点击装备') }}
          </strong>
        </button>

        <button type="button" class="slot-node" @click="modalKind = 'natal'">
          <span class="sn-lbl">本命灵牌({{ preset.natalAuxIds.length }}/{{ natalSlots }})</span>
          <strong class="sn-val">
            {{ preset.natalAuxIds.length > 0 ? preset.natalAuxIds.map(id => CARD_BY_ID[id]?.name).join('·') : (natalSlots === 0 ? '筑基解锁' : '点击指定') }}
          </strong>
        </button>

        <button type="button" class="slot-node" @click="modalKind = 'deck'">
          <span class="sn-lbl">修炼牌池</span>
          <strong class="sn-val v4-num">已启用 {{ preset.enabledAuxIds.length }} 张</strong>
        </button>
      </div>

      <!-- True Combat Stats (Base P, Hand, MaxPlay, Attacks, Treasure Slots — NO HP/Defense!) -->
      <div class="combat-stats-row v4-num">
        <div><span>人物基础P</span><strong>{{ baseP }}</strong></div>
        <div><span>基准手牌</span><strong>{{ manualDef?.manualConfig?.handSize }}</strong></div>
        <div><span>基准出牌</span><strong>{{ manualDef?.manualConfig?.maxPlay }}</strong></div>
        <div><span>基准出招</span><strong>{{ manualDef?.manualConfig?.maxAttacks }}</strong></div>
        <div><span>法宝槽</span><strong>{{ treasureSlots }}</strong></div>
      </div>
    </div>

    <!-- 5 Customizable Presets (default 1..5, ZERO fixed school bonuses!) -->
    <div class="v4-panel preset-panel">
      <div class="pp-head">
        <span style="font-size: 13px; color: var(--gold); font-weight: 700">修行预设（5套自由命名 · 共享卡牌养成）</span>
        <button type="button" class="v4-btn v4-btn-sm" style="min-height: 44px" @click="openRename">重命名</button>
      </div>
      <div class="pp-grid">
        <button
          v-for="p in save.presets"
          :key="p.id"
          type="button"
          class="v4-btn v4-btn-sm"
          :class="{ 'v4-btn-primary': p.id === save.activePresetId }"
          @click="emit('switch-preset', p.id)"
        >
          {{ p.name }}
        </button>
      </div>
    </div>

    <!-- Breakthrough & Inheritance Entries -->
    <div class="cult-footer-actions">
      <button
        type="button"
        class="v4-btn"
        :class="{ 'v4-btn-primary': btCheck.can }"
        :disabled="!btCheck.can"
        @click="emit('open-breakthrough')"
      >
        <SvgIcon name="breakthrough" :size="16" />
        <span>{{ btCheck.can ? (save.realm === 9 ? '开启九重天劫' : '境界突破') : (btCheck.reason ?? '境界突破') }}</span>
      </button>

      <button type="button" class="v4-btn" @click="modalKind = 'inheritance'">
        <SvgIcon name="nav-record" :size="16" />
        <span>传承挑战</span>
      </button>
    </div>

    <!-- Configuration Modals -->
    <div v-if="modalKind" class="v4-modal-backdrop" @click.self="modalKind = null">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <h3 class="v4-title" style="font-size: 17px">
            {{
              modalKind === 'manual' ? '切换主功法'
              : modalKind === 'equipment' ? '更换装备'
              : modalKind === 'move' ? '更换招式'
              : modalKind === 'treasure' ? `装备法宝（上限 ${treasureSlots} 件）`
              : modalKind === 'natal' ? `指定本命灵牌（上限 ${natalSlots} 张）`
              : modalKind === 'deck' ? `修炼牌池（已启用 ${preset.enabledAuxIds.length} 张）`
              : modalKind === 'inheritance' ? '固定传承挑战'
              : '重命名当前预设'
            }}
          </h3>
        </div>

        <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 8px">
          <template v-if="modalKind === 'manual'">
            <button
              v-for="id in ownedByCat('manual')"
              :key="id"
              type="button"
              class="v4-panel pick-item"
              :class="{ active: preset.manualId === id }"
              @click="emit('update-preset', { manualId: id }); modalKind = null"
            >
              <strong>{{ CARD_BY_ID[id]?.name }}</strong>
              <div style="font-size: 12px; color: var(--text-sub)">{{ CARD_BY_ID[id]?.baseSummary }}</div>
            </button>
            <div v-if="ownedByCat('manual').length < 5" style="font-size: 12px; color: var(--text-sub); padding: 4px 2px">
              其余主功法需通过筑基期「传承挑战」或胜利机缘「仙人指路」奖励获得。
            </div>
            <button
              v-if="ownedByCat('manual').length < 5 && (save.realm >= 2 || save.ascended || save.earlyUnlockedInheritances.length > 0)"
              type="button"
              class="v4-btn v4-btn-sm"
              @click="modalKind = 'inheritance'"
            >
              前往传承挑战获取其他功法
            </button>
          </template>

          <template v-else-if="modalKind === 'equipment'">
            <button
              v-if="preset.manualId === 'card_03'"
              type="button"
              class="v4-panel pick-item"
              :class="{ active: preset.useBodyAsWeapon }"
              @click="emit('update-preset', { useBodyAsWeapon: true, equipmentId: null }); modalKind = null"
            >
              <strong>以身为器（九转玄功专属）</strong>
              <div style="font-size: 12px; color: var(--text-sub)">不假外物，威力随九转玄功等级品阶成长</div>
            </button>
            <button
              v-for="id in ownedByCat('equipment')"
              :key="id"
              type="button"
              class="v4-panel pick-item"
              :class="{ active: !preset.useBodyAsWeapon && preset.equipmentId === id }"
              @click="emit('update-preset', { useBodyAsWeapon: false, equipmentId: id }); modalKind = null"
            >
              <strong>{{ getCardDisplayName(id, save.ownedCards[id]?.grade ?? 0) }}</strong>
              <div style="font-size: 12px; color: var(--text-sub)">{{ CARD_BY_ID[id]?.baseSummary }}</div>
            </button>
          </template>

          <template v-else-if="modalKind === 'move'">
            <button
              v-for="id in ownedByCat('move')"
              :key="id"
              type="button"
              class="v4-panel pick-item"
              :class="{ active: preset.moveId === id }"
              @click="emit('update-preset', { moveId: id }); modalKind = null"
            >
              <strong>{{ getCardDisplayName(id, save.ownedCards[id]?.grade ?? 0) }}</strong>
              <div style="font-size: 12px; color: var(--text-sub)">{{ CARD_BY_ID[id]?.baseSummary }}</div>
            </button>
          </template>

          <template v-else-if="modalKind === 'treasure'">
            <p v-if="treasureSlots === 0" style="color: var(--text-sub); margin: 0">
              普通功法金丹期解锁首件法宝槽，天工御宝经筑基期解锁。
            </p>
            <p v-else-if="ownedByCat('treasure').length === 0" style="color: var(--text-sub); margin: 0">
              尚未获得法宝，可通过传承挑战获取。
            </p>
            <div v-for="id in ownedByCat('treasure')" :key="id" class="v4-panel pick-item" :class="{ active: preset.treasureIds.includes(id) }">
              <div style="display: flex; justify-content: space-between; align-items: center">
                <strong>{{ getCardDisplayName(id, save.ownedCards[id]?.grade ?? 0) }}</strong>
                <div style="display: flex; gap: 6px">
                  <button
                    v-if="save.realm >= 4 && preset.treasureIds.includes(id)"
                    type="button"
                    class="v4-btn v4-btn-sm"
                    :class="{ 'v4-btn-primary': preset.natalTreasureId === id }"
                    @click="emit('update-preset', { natalTreasureId: id })"
                  >
                    {{ preset.natalTreasureId === id ? '本命法宝' : '设为本命' }}
                  </button>
                  <button type="button" class="v4-btn v4-btn-sm" @click="toggleTreasure(id)">
                    {{ preset.treasureIds.includes(id) ? '卸下' : '装备' }}
                  </button>
                </div>
              </div>
              <div style="font-size: 12px; color: var(--text-sub); margin-top: 4px">{{ CARD_BY_ID[id]?.baseSummary }}</div>
            </div>
          </template>

          <template v-else-if="modalKind === 'natal'">
            <p v-if="natalSlots === 0" style="color: var(--text-sub); margin: 0">达到筑基期解锁本命灵牌（开局必抽）。</p>
            <button
              v-for="id in preset.enabledAuxIds"
              :key="id"
              type="button"
              class="v4-panel pick-item"
              :class="{ active: preset.natalAuxIds.includes(id) }"
              :disabled="natalSlots === 0"
              @click="toggleNatalAux(id)"
            >
              <div style="display: flex; justify-content: space-between">
                <strong>{{ CARD_BY_ID[id]?.name }}</strong>
                <span class="v4-pill">{{ CARD_BY_ID[id]?.element }}</span>
              </div>
            </button>
          </template>

          <template v-else-if="modalKind === 'deck'">
            <div style="font-size: 12px; color: var(--text-sub)">
              至少启用 12 张辅助牌；本命灵牌不可停用；新获得的辅助牌默认未启用，可在此随时开启。
            </div>
            <button
              v-for="id in ownedByCat('auxiliary')"
              :key="id"
              type="button"
              class="v4-panel pick-item"
              :class="{ active: preset.enabledAuxIds.includes(id) }"
              @click="toggleEnabledAux(id)"
            >
              <div style="display: flex; justify-content: space-between; align-items: center">
                <span>
                  <strong>{{ CARD_BY_ID[id]?.name }}</strong>
                  <small style="color: var(--text-sub); margin-left: 6px">Lv.{{ save.ownedCards[id]?.level }}</small>
                </span>
                <span class="v4-pill" :class="{ 'v4-pill-gold': preset.enabledAuxIds.includes(id) }">
                  {{ preset.natalAuxIds.includes(id) ? '本命·启用' : preset.enabledAuxIds.includes(id) ? '已启用' : '未启用' }}
                </span>
              </div>
            </button>
          </template>

          <template v-else-if="modalKind === 'inheritance'">
            <div v-for="ch in inheritances" :key="ch.cardId" class="v4-panel pick-item inh-card">
              <div class="inh-row">
                <img
                  :src="getEnemyArtUrl(ch.enemyTemplateId, ENEMY_BY_ID[ch.enemyTemplateId]?.artPath)"
                  :alt="ENEMY_BY_ID[ch.enemyTemplateId]?.name"
                  class="inh-avatar"
                  loading="lazy"
                />
                <div style="flex: 1; min-width: 0">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; gap: 6px">
                    <strong>{{ ch.title }}</strong>
                    <span v-if="ch.owned" class="v4-pill v4-pill-safe">已拥有</span>
                    <span v-else-if="ch.unlocked" class="v4-pill v4-pill-gold">可挑战</span>
                    <span v-else class="v4-pill">未解锁</span>
                  </div>
                  <div style="font-size: 12px; color: var(--text-sub); margin-bottom: 6px">{{ ch.description }}</div>
                </div>
              </div>
              <button
                type="button"
                class="v4-btn v4-btn-sm v4-btn-primary"
                :disabled="!ch.unlocked"
                @click="modalKind = null; emit('start-inheritance', ch.cardId)"
              >
                {{ ch.owned ? '再次切磋（安全）' : '发起传承挑战（安全）' }}
              </button>
            </div>
          </template>

          <template v-else-if="modalKind === 'rename'">
            <input v-model="renameInput" maxlength="12" class="v4-input" placeholder="输入预设名称" />
            <button type="button" class="v4-btn v4-btn-primary" @click="saveRename">保存名称</button>
          </template>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-back-btn" style="flex: 1" @click="modalKind = null">
            <SvgIcon name="back" :size="16" />返回
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cult-page {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background-size: cover;
  background-position: center top;
}

.inh-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.inh-avatar {
  width: 48px;
  height: 48px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid var(--gold);
  flex-shrink: 0;
}

.cult-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.ct-sub {
  font-size: 12px;
  color: var(--text-sub);
  margin-top: 2px;
}

.ct-cur {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-size: 13px;
  color: var(--gold-bright);
}

.altar-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.altar-grid {
  display: grid;
  grid-template-columns: 1fr 1.15fr 1fr;
  grid-template-rows: auto auto auto;
  gap: 8px;
  align-items: center;
}

.altar-center {
  grid-column: 2;
  grid-row: 1 / 4;
  display: flex;
  align-items: center;
  justify-content: center;
}

.meditate-ring {
  padding: 4px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 226, 161, 0.35) 0%, rgba(232, 196, 123, 0.08) 70%);
  box-shadow: 0 0 28px rgba(232, 196, 123, 0.42);
}

.meditate-img {
  width: 100%;
  max-width: 162px;
  aspect-ratio: 1 / 1;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--gold-bright);
  display: block;
}

.sn-thumb {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  object-fit: cover;
  border: 1px solid var(--border);
  margin-bottom: 2px;
}

.slot-node {
  min-height: 54px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: rgba(11, 16, 25, 0.85);
  color: var(--text);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  cursor: pointer;
}

.slot-node:hover {
  border-color: var(--gold-bright);
}

.sn-lbl {
  font-size: 11px;
  color: var(--text-sub);
}

.sn-val {
  font-size: 12px;
  color: var(--gold-bright);
  word-break: break-all;
}

.combat-stats-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
  text-align: center;
  padding-top: 8px;
  border-top: 1px solid var(--border-soft);
}

.combat-stats-row span {
  display: block;
  font-size: 11px;
  color: var(--text-sub);
}

.combat-stats-row strong {
  font-size: 14px;
  color: var(--gold-bright);
}

.pp-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.pp-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}

.cult-footer-actions {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 8px;
}

.pick-item {
  width: 100%;
  text-align: left;
  cursor: pointer;
}

.pick-item.active {
  border-color: var(--gold-bright);
  background: rgba(121, 97, 58, 0.28);
}

.v4-input {
  width: 100%;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 14px;
}
</style>
