<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { decodeSave, encodeSave } from './save-format'
import { loadBackups } from './storage'
import type { SaveBackup } from './storage'
import type { Player } from './campaign'

const props = defineProps<{ player: Player | null }>()
const emit = defineEmits<{ replace: [player: Player]; reset: [] }>()
const backups = ref<SaveBackup[]>()
const candidate = ref<Player | null>(null)
const confirmingReset = ref(false)
const error = ref('')

onMounted(async () => {
  try { backups.value = await loadBackups() } catch { error.value = '无法读取自动备份' }
})

function download() {
  if (!props.player) return
  const url = URL.createObjectURL(new Blob([encodeSave(props.player)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'wanfa-guiyi-v7-save.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function choose(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  candidate.value = null
  error.value = ''
  try { candidate.value = decodeSave(JSON.parse(await file.text())) }
  catch { error.value = '无法读取该存档，请确认其为有效的 V7 存档文件。' }
  finally { input.value = '' }
}

function restore(backup: SaveBackup) {
  try { candidate.value = decodeSave(backup.player); error.value = '' }
  catch { error.value = '此备份无法恢复。' }
}
</script>

<template>
  <h2>角色存档</h2>
  <p v-if="error" role="alert" class="save-error">{{ error }}</p>
  <div class="collection-actions">
    <button class="secondary" :disabled="!player" @click="download">导出存档</button>
    <label class="file-button secondary">导入存档 <input aria-label="导入存档" type="file" accept=".json,application/json" @change="choose"></label>
    <button v-if="player" class="secondary danger-button" @click="confirmingReset = !confirmingReset">清除当前存档</button>
  </div>
  <div v-if="confirmingReset" class="cultivation-section">
    <p>确认清除当前浏览器中的角色与自动备份并重新开始？此操作不可撤销。</p>
    <div class="collection-actions">
      <button class="secondary" @click="confirmingReset = false">取消</button>
      <button class="primary" @click="emit('reset')">确认清除</button>
    </div>
  </div>
  <h3>自动备份</h3>
  <p v-if="!backups">读取备份中…</p>
  <p v-else-if="!backups.length">暂无备份</p>
  <div class="save-list">
    <button v-for="(backup, index) in backups" :key="index" class="secondary" @click="restore(backup)">
      {{ new Date(backup.at).toLocaleString() }} · 已通关 {{ backup.player.frontier }} 关
    </button>
  </div>
  <div v-if="candidate" class="cultivation-section">
    <p>载入种子 {{ candidate.seed }} · 已通关 {{ candidate.frontier }} 关。当前进度将保留为自动备份。</p>
    <div class="collection-actions">
      <button class="secondary" @click="candidate = null">取消</button>
      <button class="primary" @click="emit('replace', candidate)">确认替换存档</button>
    </div>
  </div>
</template>
