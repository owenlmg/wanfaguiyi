<script setup lang="ts">
import { ref } from 'vue'
import { formatRealmLabel } from '../../engine/format'
import { exportSaveJson, previewImportJson } from '../../engine/storage'
import type { ImportPreview, SaveBackupEntry, SlotSummary } from '../../engine/storage'
import type { GameSettings, PlayerSaveState, RealmIndex } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  save: PlayerSaveState | null
  settings: GameSettings
  slots: SlotSummary[]
  backups: SaveBackupEntry[]
  initialSection?: null | 'audio' | 'anim' | 'saves' | 'guide'
  hasBottomNav?: boolean
}>()

const emit = defineEmits<{
  (e: 'update-settings', patch: Partial<GameSettings>): void
  (e: 'load-slot', slotId: 1 | 2 | 3): void
  (e: 'delete-slot', slotId: 1 | 2 | 3): void
  (e: 'import-slot', slotId: 1 | 2 | 3, jsonText: string): void
  (e: 'restore-backup', slotId: 1 | 2 | 3, backupIndex: number): void
  (e: 'back-home'): void
}>()

const section = ref<null | 'audio' | 'anim' | 'saves' | 'guide'>(props.initialSection ?? null)
const importText = ref('')
const importTargetSlot = ref<1 | 2 | 3>(props.save?.slotId ?? 1)
const importPreview = ref<ImportPreview | null>(null)
const deleteConfirmSlot = ref<1 | 2 | 3 | null>(null)
const statusMsg = ref('')

function showToast(msg: string) {
  statusMsg.value = msg
  setTimeout(() => { statusMsg.value = '' }, 2500)
}

function handleExport() {
  if (!props.save) return
  const json = exportSaveJson(props.save)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `wanfa-guiyi-v4-slot${props.save.slotId}.json`
  a.click()
  URL.revokeObjectURL(url)
  showToast('已导出本地 JSON 存档文件')
}

function handlePreviewImport() {
  importPreview.value = previewImportJson(importText.value)
}

function confirmImport() {
  if (!importPreview.value?.valid) return
  emit('import-slot', importTargetSlot.value, importText.value)
  importPreview.value = null
  importText.value = ''
  showToast(`已导入至槽位 ${importTargetSlot.value}（原档已自动备份）`)
}

function onFilePick(ev: Event) {
  const file = (ev.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    importText.value = String(reader.result ?? '')
    handlePreviewImport()
  }
  reader.readAsText(file)
}
</script>

<template>
  <!-- Level 1: Grouped Tianji Menu (NO auto-next-wave! NO cloud!) -->
  <div v-if="section === null" class="v4-page-scroll tianji-dir">
    <div class="v4-panel">
      <h2 class="v4-title" style="font-size: 22px">天机</h2>
      <div style="font-size: 12px; color: var(--text-sub); margin-top: 2px">
        掌控声音、演出节奏、本地存档与修行法则说明
      </div>
    </div>

    <div class="tj-grid">
      <button type="button" class="v4-panel tj-card" @click="section = 'audio'">
        <SvgIcon name="music" :size="24" />
        <strong>声音设置</strong>
        <span>音乐与音效独立开关、音量</span>
      </button>
      <button type="button" class="v4-panel tj-card" @click="section = 'anim'">
        <SvgIcon name="daoart" :size="24" />
        <strong>战斗演出</strong>
        <span>完整 / 快速 / 即时 · 震屏与粒子</span>
      </button>
      <button type="button" class="v4-panel tj-card" @click="section = 'saves'">
        <SvgIcon name="nav-record" :size="24" />
        <strong>存档管理</strong>
        <span>三存档槽 · 自动备份 · 导入导出</span>
      </button>
      <button type="button" class="v4-panel tj-card" @click="section = 'guide'">
        <SvgIcon name="nav-tianji" :size="24" />
        <strong>游戏说明</strong>
        <span>P/M/R/F 公式 · 五行共鸣 · 轮回规则</span>
      </button>
    </div>

    <button type="button" class="v4-btn" style="width: 100%" @click="emit('back-home')">
      返回首页
    </button>
  </div>

  <!-- Level 2: Sub-sections -->
  <div v-else class="tj-sub-page">
    <header class="v4-topbar">
      <h2 class="v4-title" style="font-size: 18px">
        {{ section === 'audio' ? '声音设置' : section === 'anim' ? '战斗演出' : section === 'saves' ? '存档管理' : '游戏说明' }}
      </h2>
    </header>

    <div class="v4-page-scroll no-nav tj-sub-body">
      <div v-if="statusMsg" class="v4-pill v4-pill-gold" style="align-self: center">{{ statusMsg }}</div>

      <!-- 1. Audio -->
      <template v-if="section === 'audio'">
        <div class="v4-panel setting-stack">
          <div class="s-row">
            <span>背景音乐</span>
            <button
              type="button"
              class="v4-btn v4-btn-sm"
              :class="{ 'v4-btn-primary': settings.musicEnabled }"
              @click="emit('update-settings', { musicEnabled: !settings.musicEnabled })"
            >
              {{ settings.musicEnabled ? '已开启' : '已关闭' }}
            </button>
          </div>
          <label class="s-slider">
            <span>音乐音量：{{ Math.round(settings.musicVolume * 100) }}%</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              :value="settings.musicVolume"
              @input="emit('update-settings', { musicVolume: Number(($event.target as HTMLInputElement).value) })"
            />
          </label>
          <div class="s-row">
            <span>战斗与交互音效</span>
            <button
              type="button"
              class="v4-btn v4-btn-sm"
              :class="{ 'v4-btn-primary': settings.sfxEnabled }"
              @click="emit('update-settings', { sfxEnabled: !settings.sfxEnabled })"
            >
              {{ settings.sfxEnabled ? '已开启' : '已关闭' }}
            </button>
          </div>
          <label class="s-slider">
            <span>音效音量：{{ Math.round(settings.sfxVolume * 100) }}%</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              :value="settings.sfxVolume"
              @input="emit('update-settings', { sfxVolume: Number(($event.target as HTMLInputElement).value) })"
            />
          </label>
        </div>
      </template>

      <!-- 2. Animation -->
      <template v-else-if="section === 'anim'">
        <div class="v4-panel setting-stack">
          <div>
            <div style="margin-bottom: 8px; color: var(--gold)">结算动画速度</div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px">
              <button
                v-for="m in ([['full', '完整(2.8s)'], ['fast', '快速(0.8s)'], ['instant', '即时']] as const)"
                :key="m[0]"
                type="button"
                class="v4-btn v4-btn-sm"
                :class="{ 'v4-btn-primary': settings.animationSpeed === m[0] }"
                @click="emit('update-settings', { animationSpeed: m[0] })"
              >
                {{ m[1] }}
              </button>
            </div>
          </div>
          <div class="s-row">
            <span>暴击/重击震屏</span>
            <button
              type="button"
              class="v4-btn v4-btn-sm"
              :class="{ 'v4-btn-primary': settings.screenShake }"
              @click="emit('update-settings', { screenShake: !settings.screenShake })"
            >
              {{ settings.screenShake ? '开启' : '关闭' }}
            </button>
          </div>
          <div class="s-row">
            <span>五行粒子特效</span>
            <button
              type="button"
              class="v4-btn v4-btn-sm"
              :class="{ 'v4-btn-primary': settings.particles }"
              @click="emit('update-settings', { particles: !settings.particles })"
            >
              {{ settings.particles ? '开启' : '关闭' }}
            </button>
          </div>
        </div>
      </template>

      <!-- 3. Local Save Slots, Backups, JSON Export/Import -->
      <template v-else-if="section === 'saves'">
        <div class="v4-panel" style="font-size: 12px; color: var(--gold)">
          提醒：本游戏为纯前端本地 IndexedDB 存档，清理浏览器数据或更换域名可能导致本地存档丢失，请定期导出 JSON 备份。
        </div>

        <div v-for="s in slots" :key="s.slotId" class="v4-panel slot-card">
          <div style="display: flex; justify-content: space-between; align-items: center">
            <div>
              <strong style="color: var(--gold-bright)">槽位 {{ s.slotId }} · {{ s.empty ? '空闲' : s.name }}</strong>
              <div v-if="!s.empty" style="font-size: 12px; color: var(--text-sub)" class="v4-num">
                {{ formatRealmLabel((s.realm ?? 1) as RealmIndex, s.layer ?? 1, s.ascended, s.daoLevel) }} · 卡牌 {{ s.cardCount }}张 · 胜 {{ s.totalWins }}
              </div>
            </div>
            <div style="display: flex; gap: 6px">
              <button v-if="!s.empty" type="button" class="v4-btn v4-btn-sm v4-btn-primary" @click="emit('load-slot', s.slotId)">
                载入
              </button>
              <button v-if="!s.empty" type="button" class="v4-btn v4-btn-sm v4-btn-danger" @click="deleteConfirmSlot = s.slotId">
                删除
              </button>
            </div>
          </div>
        </div>

        <!-- Export & Import -->
        <div class="v4-panel setting-stack">
          <button type="button" class="v4-btn v4-btn-primary" :disabled="!save" @click="handleExport">
            导出当前存档（JSON）
          </button>

          <div style="border-top: 1px solid var(--border-soft); padding-top: 10px">
            <div style="font-size: 13px; color: var(--gold); margin-bottom: 6px">导入本地 JSON 存档（校验预览后确认覆盖）</div>
            <input type="file" accept=".json,application/json" style="margin-bottom: 8px; width: 100%" @change="onFilePick" />
            <textarea
              v-model="importText"
              rows="3"
              class="v4-textarea"
              placeholder="或粘贴导出的 JSON 存档内容..."
            />
            <div class="slot-seg-wrap">
              <div class="seg-group" role="radiogroup" aria-label="选择导入槽位">
                <button
                  v-for="slotNum in ([1, 2, 3] as const)"
                  :key="slotNum"
                  type="button"
                  role="radio"
                  :aria-checked="importTargetSlot === slotNum"
                  class="seg-btn"
                  :class="{ active: importTargetSlot === slotNum }"
                  :data-testid="`import-slot-${slotNum}`"
                  @click="importTargetSlot = slotNum"
                >
                  槽位 {{ slotNum }}
                </button>
              </div>
              <button type="button" class="v4-btn v4-btn-sm" style="flex: 1" @click="handlePreviewImport">
                校验并预览
              </button>
            </div>

            <div v-if="importPreview" class="v4-panel" style="margin-top: 8px">
              <div v-if="!importPreview.valid" style="color: var(--danger); font-size: 13px">
                校验未通过：{{ importPreview.error }}
              </div>
              <div v-else style="display: flex; flex-direction: column; gap: 6px; font-size: 13px">
                <div style="color: var(--success)">校验通过！存档预览：</div>
                <div>道号：{{ importPreview.summary?.name }} · 卡牌 {{ importPreview.summary?.cardCount }}张 · 灵石 {{ importPreview.summary?.spiritStones }} · 道源 {{ importPreview.summary?.daoYuan }}</div>
                <button type="button" class="v4-btn v4-btn-primary v4-btn-sm" @click="confirmImport">
                  确认覆盖槽位 {{ importTargetSlot }}（自动备份原档）
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Auto Backups -->
        <div v-if="save && backups.length > 0" class="v4-panel setting-stack">
          <div style="font-size: 13px; color: var(--gold)">当前槽位自动备份（最多保留5份）</div>
          <div v-for="(b, i) in backups" :key="b.at + i" class="s-row">
            <span style="font-size: 12px">{{ b.label }}（{{ new Date(b.at).toLocaleTimeString() }}）</span>
            <button type="button" class="v4-btn v4-btn-sm" @click="emit('restore-backup', save.slotId, i)">恢复</button>
          </div>
        </div>

        <!-- Delete secondary confirmation modal -->
        <div v-if="deleteConfirmSlot" class="v4-modal-backdrop" @click.self="deleteConfirmSlot = null">
          <div class="v4-modal">
            <div class="v4-modal-head"><h3 class="v4-title" style="font-size: 17px">确认删除存档</h3></div>
            <div class="v4-modal-body">确认永久删除槽位 {{ deleteConfirmSlot }} 及其备份？此操作不可撤销！</div>
            <div class="v4-modal-foot">
              <button type="button" class="v4-btn" @click="deleteConfirmSlot = null">取消</button>
              <button type="button" class="v4-btn v4-btn-danger" @click="emit('delete-slot', deleteConfirmSlot!); deleteConfirmSlot = null">确认删除</button>
            </div>
          </div>
        </div>
      </template>

      <!-- 4. Game Guide -->
      <template v-else-if="section === 'guide'">
        <div class="v4-panel setting-stack" style="font-size: 13px">
          <div><strong style="color: var(--gold-bright)">伤害公式：</strong>Damage = P × M × R × F × (1 − D)</div>
          <div><strong style="color: var(--gold-bright)">五行相生：</strong>金→水→木→火→土→金（2/3/4/5行相生 R+0.3/+0.7/+1.2/+2.0）</div>
          <div><strong style="color: var(--gold-bright)">同源共鸣：</strong>2/3/4/5张同属性 R+0.2/+0.5/+0.9/+1.4（默认每张牌至多参与一组共鸣）</div>
          <div><strong style="color: var(--gold-bright)">五行相克：</strong>金→木→土→水→火→金（克制对手卡牌基础数值+25%，被克-20%）</div>
          <div><strong style="color: var(--gold-bright)">双货币：</strong>灵石用于卡牌经验与参悟；道源用于重修进化与单次重抽机缘。</div>
          <div><strong style="color: var(--gold-bright)">生死与轮回：</strong>切磋、论道、传承、无尽安全；生死斗法、越境、突破、天劫战败则触发护命或进入三世轮回。</div>
        </div>
      </template>
    </div>

    <footer class="v4-bottom-bar" :class="{ 'above-nav': hasBottomNav }">
      <button type="button" class="v4-back-btn" @click="section = null">
        <SvgIcon name="back" :size="16" />返回天机
      </button>
    </footer>
  </div>
</template>

<style scoped>
.tianji-dir {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tj-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.tj-card {
  min-height: 104px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  color: var(--gold-bright);
  text-align: center;
}

.tj-card span {
  font-size: 12px;
  color: var(--text-sub);
}

.tj-sub-page {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.tj-sub-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.setting-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.s-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.s-slider {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: var(--text-sub);
}

.v4-textarea {
  width: 100%;
  padding: 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 12px;
  font-family: monospace;
}

.slot-seg-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
}

.seg-group {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  border: 1px solid rgba(121, 97, 58, 0.4);
  background: rgba(9, 14, 23, 0.88);
}

.seg-btn {
  min-height: 44px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.seg-btn.active {
  border-color: rgba(238, 200, 122, 0.82);
  background: linear-gradient(180deg, rgba(108, 82, 40, 0.55), rgba(46, 36, 20, 0.82));
  color: var(--gold-bright);
}
</style>
