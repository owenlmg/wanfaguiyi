import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Player } from '../campaign'
import { clearPlayerSave, loadPlayer, savePlayer } from '../storage'

export function usePlayerStorage() {
  const player = ref<Player | null>(null)
  const ready = ref(false)
  const storageNotice = ref('')
  const replacingSave = ref(false)

  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let dirty = false
  let suppressWatch = false

  function persistNow() {
    clearTimeout(saveTimer)
    saveTimer = undefined
    if (!ready.value || !player.value) return
    dirty = false
    const snapshot = JSON.parse(JSON.stringify(player.value)) as Player
    void savePlayer(snapshot).catch(() => {
      storageNotice.value = '进度保存失败。'
    })
  }

  function scheduleSave() {
    if (!ready.value || !player.value || suppressWatch) return
    dirty = true
    clearTimeout(saveTimer)
    saveTimer = setTimeout(persistNow, 200)
  }

  const flushOnHide = () => {
    if (dirty) persistNow()
  }

  onMounted(async () => {
    window.addEventListener('pagehide', flushOnHide)
    try {
      player.value = await loadPlayer()
    } catch {
      storageNotice.value = '浏览器存档不可用。'
    }
    ready.value = true
  })

  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', flushOnHide)
    if (dirty) persistNow()
    clearTimeout(saveTimer)
  })

  watch(player, scheduleSave, { deep: true })

  async function replaceSave(replacement: Player, onDone?: () => void) {
    if (replacingSave.value) return
    replacingSave.value = true
    clearTimeout(saveTimer)
    dirty = false
    try {
      const snapshot = JSON.parse(JSON.stringify(replacement)) as Player
      await savePlayer(snapshot, true)
      suppressWatch = true
      player.value = snapshot
      storageNotice.value = ''
      onDone?.()
      queueMicrotask(() => { suppressWatch = false })
    } catch {
      storageNotice.value = '存档恢复失败。'
    } finally {
      replacingSave.value = false
    }
  }

  async function resetSave(onDone?: () => void) {
    if (replacingSave.value) return
    replacingSave.value = true
    clearTimeout(saveTimer)
    dirty = false
    try {
      await clearPlayerSave()
      suppressWatch = true
      player.value = null
      storageNotice.value = ''
      onDone?.()
      queueMicrotask(() => { suppressWatch = false })
    } catch {
      storageNotice.value = '重置存档失败。'
    } finally {
      replacingSave.value = false
    }
  }

  return { player, ready, storageNotice, replacingSave, replaceSave, resetSave }
}
