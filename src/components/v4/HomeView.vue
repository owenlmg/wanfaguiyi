<script setup lang="ts">
import { ref } from 'vue'
import { CARDS_48 } from '../../data/cards'
import { getCardArtUrl, getRarityFrameUrl, getSceneBgUrl } from '../../data/v3-assets'
import { formatRealmLabel } from '../../engine/format'
import type { SlotSummary } from '../../engine/storage'
import type { RealmIndex } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  slots: SlotSummary[]
  hasLegacyV9: boolean
}>()

const emit = defineEmits<{
  (e: 'continue-slot', slotId: 1 | 2 | 3): void
  (e: 'create-char', payload: { slotId: 1 | 2 | 3; name: string; starterManualId: string }): void
  (e: 'open-slots'): void
  (e: 'open-settings'): void
}>()

const manuals = CARDS_48.filter(c => c.category === 'manual')
const showCreator = ref(false)
const charName = ref('青云')
const selectedManual = ref('card_01')
const targetSlot = ref<1 | 2 | 3>(1)

const homeBgStyle = {
  backgroundImage: `url('${getSceneBgUrl('home')}'), radial-gradient(circle at 50% 25%, #1D2B42 0%, #0B1019 72%)`,
}
const fanFrameUrl = getRarityFrameUrl(0)

const latestSlot = () => {
  const occupied = props.slots.filter(s => !s.empty)
  if (occupied.length === 0) return null
  return occupied.slice().sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0]
}

function openCreateModal() {
  const empty = props.slots.find(s => s.empty)
  targetSlot.value = empty ? empty.slotId : 1
  showCreator.value = true
}

function confirmCreate() {
  emit('create-char', {
    slotId: targetSlot.value,
    name: charName.value.trim() || '问道修士',
    starterManualId: selectedManual.value,
  })
  showCreator.value = false
}
</script>

<template>
  <div class="home-screen">
    <div class="home-bg" :style="homeBgStyle" />
    <div class="home-veil" />

    <!-- Reserved top-right 56x56 host safe zone -->
    <div class="home-safe-top" />

    <div class="home-content">
      <div class="home-emblem">
        <div class="home-subtitle">以牌证道 · 万法归真</div>
        <h1 class="home-title">万法归一</h1>
        <p class="home-desc">九大境界 · 48张灵牌 · 720项自由进化 · 三世轮回 · 无尽问道</p>
      </div>

      <div v-if="hasLegacyV9" class="home-legacy-note">
        检测到旧版存档已安全保留在本地，V4 采用独立存档库，绝不覆盖旧档。
      </div>

      <!-- Four Home Entries per V4 spec -->
      <div class="home-actions">
        <button
          type="button"
          class="v4-btn v4-btn-primary home-action-btn"
          :disabled="!latestSlot()"
          @click="latestSlot() && emit('continue-slot', latestSlot()!.slotId)"
        >
          <SvgIcon name="nav-battle" :size="20" />
          <span class="btn-label">
            <span>继续修行</span>
            <small v-if="latestSlot()" class="btn-sub">
              {{ latestSlot()!.name }} · {{ formatRealmLabel((latestSlot()!.realm ?? 1) as RealmIndex, latestSlot()!.layer ?? 1, latestSlot()!.ascended, latestSlot()!.daoLevel) }}
            </small>
            <small v-else class="btn-sub">暂无本地存档</small>
          </span>
        </button>

        <button type="button" class="v4-btn home-action-btn" @click="openCreateModal">
          <SvgIcon name="nav-cultivate" :size="20" />
          <span class="btn-label">
            <span>开启新旅程</span>
            <small class="btn-sub">择一道主功法，自炼气一层起步</small>
          </span>
        </button>

        <button type="button" class="v4-btn home-action-btn" @click="emit('open-slots')">
          <SvgIcon name="nav-record" :size="20" />
          <span class="btn-label">
            <span>存档管理</span>
            <small class="btn-sub">三存档槽 · 自动备份 · JSON导入导出</small>
          </span>
        </button>

        <button type="button" class="v4-btn home-action-btn" @click="emit('open-settings')">
          <SvgIcon name="nav-tianji" :size="20" />
          <span class="btn-label">
            <span>天机设置</span>
            <small class="btn-sub">声音 · 演出速度 · 震屏与粒子</small>
          </span>
        </button>
      </div>

      <div class="home-footer">纯前端本地运行 · 无商城 · 无抽卡 · V4.0</div>
    </div>

    <!-- New Character Creation Modal -->
    <div v-if="showCreator" class="v4-modal-backdrop" @click.self="showCreator = false">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <button type="button" class="v4-back-btn" @click="showCreator = false">
            <SvgIcon name="back" :size="16" />返回
          </button>
          <h2 class="v4-title" style="font-size: 18px">开启新修行</h2>
        </div>

        <div class="v4-modal-body creator-body">
          <label class="field-block">
            <span class="field-label">道号</span>
            <input v-model="charName" maxlength="12" class="v4-input" placeholder="输入道号（如：青云）" />
          </label>

          <div class="field-block">
            <span class="field-label">存档槽位</span>
            <div class="slot-row">
              <button
                v-for="s in slots"
                :key="s.slotId"
                type="button"
                class="v4-btn v4-btn-sm slot-btn"
                :class="{ 'v4-btn-primary': targetSlot === s.slotId }"
                @click="targetSlot = s.slotId"
              >
                槽位{{ s.slotId }}（{{ s.empty ? '空闲' : s.name }}）
              </button>
            </div>
          </div>

          <div class="field-block">
            <span class="field-label">选择初始主功法（筑基后可习得全部五功法，随时切换）</span>
            <div class="manual-list">
              <button
                v-for="m in manuals"
                :key="m.id"
                type="button"
                class="manual-pick"
                :class="{ active: selectedManual === m.id }"
                @click="selectedManual = m.id"
              >
                <div class="manual-thumb-wrap">
                  <img :src="getCardArtUrl(m.id, m.artPath)" :alt="m.name" class="manual-thumb" loading="lazy" />
                  <img :src="fanFrameUrl" alt="" class="manual-thumb-frame" aria-hidden="true" />
                </div>
                <div class="manual-pick-info">
                  <div class="manual-pick-head">
                    <span class="manual-name">{{ m.name }}</span>
                    <span class="v4-pill v4-pill-gold">{{ m.roleTag }}</span>
                  </div>
                  <div class="manual-summary">{{ m.baseSummary }}</div>
                </div>
              </button>
            </div>
          </div>
        </div>

        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="showCreator = false">取消</button>
          <button type="button" class="v4-btn v4-btn-primary" @click="confirmCreate">踏入仙途</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.home-screen {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--bg);
}

.home-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  opacity: 0.84;
  pointer-events: none;
}

.home-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(11, 16, 25, 0.38) 0%, rgba(11, 16, 25, 0.72) 60%, rgba(11, 16, 25, 0.94) 100%);
  pointer-events: none;
}

.home-safe-top {
  height: calc(max(56px, var(--safe-top)));
  flex-shrink: 0;
}

.home-content {
  position: relative;
  z-index: 2;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 16px 20px calc(24px + var(--safe-bottom));
  gap: 20px;
}

.home-emblem {
  text-align: center;
  padding-top: 12px;
}

.home-subtitle {
  font-size: 13px;
  color: var(--gold);
  letter-spacing: 0.25em;
  margin-bottom: 8px;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.85);
}

.home-title {
  font-family: var(--font-serif);
  font-size: 40px;
  line-height: 1.15;
  margin: 0;
  letter-spacing: 0.14em;
  background: linear-gradient(180deg, #FFF3CC 0%, #E8C47B 58%, #A88240 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 4px 16px rgba(0, 0, 0, 0.85));
}

.home-desc {
  margin: 12px 0 0;
  font-size: 13px;
  color: var(--text);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9);
}

.home-legacy-note {
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid var(--border-soft);
  background: rgba(20, 28, 41, 0.85);
  color: var(--gold);
  font-size: 12px;
  text-align: center;
}

.home-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.home-action-btn {
  width: 100%;
  justify-content: flex-start;
  padding: 12px 16px;
  min-height: 56px;
  text-align: left;
}

.btn-label {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.btn-sub {
  font-size: 12px;
  font-weight: 400;
  color: var(--text-sub);
}

.home-footer {
  text-align: center;
  font-size: 12px;
  color: var(--text-sub);
}

.creator-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 13px;
  color: var(--gold);
  font-weight: 600;
}

.v4-input {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 14px;
  font-family: var(--font-sans);
}

.slot-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.slot-btn {
  font-size: 12px;
  padding: 6px;
}

.manual-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.manual-pick {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  background: rgba(11, 16, 25, 0.8);
  color: var(--text);
  cursor: pointer;
}

.manual-pick.active {
  border-color: var(--gold-bright);
  background: rgba(121, 97, 58, 0.28);
}

.manual-thumb-wrap {
  position: relative;
  width: 48px;
  height: 64px;
  border-radius: 4px;
  overflow: hidden;
  flex-shrink: 0;
  background: #090E17;
}

.manual-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.manual-thumb-frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
}

.manual-pick-info {
  flex: 1 1 auto;
  min-width: 0;
}

.manual-pick-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.manual-name {
  font-family: var(--font-serif);
  font-size: 15px;
  color: var(--gold-bright);
  font-weight: 700;
}

.manual-summary {
  font-size: 12px;
  color: var(--text-sub);
}
</style>
