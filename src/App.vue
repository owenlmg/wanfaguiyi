<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import BattleView from './components/v4/BattleView.vue'
import BreakthroughView from './components/v4/BreakthroughView.vue'
import CardDetailView from './components/v4/CardDetailView.vue'
import CultivationView from './components/v4/CultivationView.vue'
import DaoRecordView from './components/v4/DaoRecordView.vue'
import EndlessView from './components/v4/EndlessView.vue'
import EnemySelectView from './components/v4/EnemySelectView.vue'
import EventAndPickerModal from './components/v4/EventAndPickerModal.vue'
import HomeView from './components/v4/HomeView.vue'
import LibraryView from './components/v4/LibraryView.vue'
import ReincarnationView from './components/v4/ReincarnationView.vue'
import SettlementOverlay from './components/v4/SettlementOverlay.vue'
import SvgIcon from './components/v4/SvgIcon.vue'
import TianjiView from './components/v4/TianjiView.vue'
import V3FxPlayer from './components/v4/V3FxPlayer.vue'
import VictoryRewardView from './components/v4/VictoryRewardView.vue'
import { DEFAULT_STARTER_MANUAL_ID } from './data/cards'
import { ENEMY_BY_ID, getEnemyMaxHp, getTraitsForEnemy } from './data/enemies'
import { getNavIconUrl } from './data/v3-assets'
import { designateWanfaCard, executeStrike, toggleDaoArt, useTreasureActive } from './engine/combat'
import type { TreasureActiveAction } from './engine/combat'
import {
  breakthroughCard,
  claimOpportunityChoice,
  closeReincarnationSummary,
  copyPresetTo,
  createNewPlayerSave,
  cultivateCardWithStones,
  defaultSettings,
  ensureMainStage,
  finalizeReincarnation,
  getActivePreset,
  getNextMainStageEncounter,
  normalizePreset,
  renamePreset,
  rerollVictoryOpportunities,
  resolveEventBranch,
  resolvePendingPicker,
  respecCardEvolution,
  respecFullCardMap,
  settleFinishedBattle,
  skipReincarnation,
  startBreakthroughBattle,
  startCandidateBattle,
  startEndlessBattle,
  startInheritanceBattle,
  startNextMainStageBattle,
  startReincarnationStage,
  switchPreset,
} from './engine/progression'
import {
  deleteSlotSave,
  hasLegacyV9Save,
  importJsonToSlot,
  listSlotSummaries,
  loadFromSlot,
  loadSlotBackups,
  restoreBackupToSlot,
  saveToSlot,
  subscribeSlotSync,
} from './engine/storage'
import type { SaveBackupEntry, SlotSummary } from './engine/storage'
import type {
  EvolutionOption,
  EvolutionTierKey,
  GameSettings,
  PlayerSaveState,
  StrikeAnimPayload,
  StrikeSettlementLog,
} from './engine/types'
import { audioManager } from './sound'

type MainTab = 'battle' | 'cultivate' | 'library' | 'record' | 'tianji'
type SubView = null | 'breakthrough' | 'endless'

const loading = ref(true)
const slots = ref<SlotSummary[]>([])
const backups = ref<SaveBackupEntry[]>([])
const legacyV9Detected = ref(false)

const save = ref<PlayerSaveState | null>(null)
const isPreviewMode = ref(false)
const guestSettings = ref<GameSettings>(defaultSettings())
const homeMode = ref(true)
const homeTianjiSection = ref<null | 'audio' | 'saves'>(null)

const activeTab = ref<MainTab>('battle')
const subView = ref<SubView>(null)
const cardDetailId = ref<string | null>(null)
const freeRespecScope = ref<'xuan' | 'any_tier' | 'full_card' | null>(null)
const reincAdjustingCultivation = ref(false)
const eventAdjustingCultivation = ref(false)
let unsubscribeSlotSync: (() => void) | null = null

const activeSettlementLog = ref<StrikeSettlementLog | null>(null)
const lastStrikeLog = ref<StrikeSettlementLog | null>(null)
const inspectingStrikeLog = ref<StrikeSettlementLog | null>(null)
const activeStrikeAnim = ref<StrikeAnimPayload | null>(null)
let strikeAnimCounter = 0
const strikeBusy = ref(false)
const toastMessage = ref('')

function clearInlineStrikeState() {
  activeStrikeAnim.value = null
  inspectingStrikeLog.value = null
}
const breakthroughFxKey = ref(0)
let toastTimer: ReturnType<typeof setTimeout> | null = null

const currentSettings = computed<GameSettings>(() => save.value?.settings ?? guestSettings.value)
const globalFxDisabled = computed(
  () => !currentSettings.value.particles || currentSettings.value.animationSpeed === 'instant',
)

function triggerBreakthroughFx() {
  if (!globalFxDisabled.value) {
    breakthroughFxKey.value += 1
  }
}

function showToast(msg: string, ms = 3200) {
  if (!msg) return
  toastMessage.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastMessage.value = ''
  }, ms)
}

function syncAudioSettings(s: GameSettings) {
  audioManager.configure({
    music: s.musicEnabled,
    effects: s.sfxEnabled,
    musicVolume: s.musicVolume,
    effectsVolume: s.sfxVolume,
    settlementMode: s.animationSpeed === 'instant' ? 'off' : s.animationSpeed,
  })
}

watch(
  currentSettings,
  s => syncAudioSettings(s),
  { deep: true, immediate: true },
)

watch(
  () => ({
    home: homeMode.value,
    battle: save.value?.activeBattle,
    victory: save.value?.pendingReward,
  }),
  ({ home, battle, victory }) => {
    if (home) {
      audioManager.setScene('quiet')
      return
    }
    if (battle) {
      if (
        battle.mode === 'breakthrough' ||
        battle.mode === 'tribulation' ||
        battle.enemy.quality === '绝世'
      ) {
        audioManager.setScene('boss')
      } else if (battle.enemy.quality === '精英' || battle.enemy.quality === '天骄') {
        audioManager.setScene('elite')
      } else {
        audioManager.setScene('battle')
      }
      return
    }
    if (victory) {
      audioManager.setScene('reward')
      return
    }
    audioManager.setScene('hub')
  },
  { immediate: true },
)

async function refreshStorageLists() {
  slots.value = await listSlotSummaries()
  if (save.value) {
    backups.value = await loadSlotBackups(save.value.slotId)
  } else {
    backups.value = []
  }
}

async function persistSave(backupLabel?: string, opts?: { forceOverwrite?: boolean }) {
  if (!save.value || isPreviewMode.value) return
  const session = save.value
  const res = await saveToSlot(session, backupLabel, opts)
  if (save.value !== session) return
  if (!res.ok && res.conflict && res.latest) {
    // WF-010: Cross-tab optimistic locking prevented clobbering newer committed state
    save.value = res.latest
    showToast('检测到另一标签页已更新该存档，已自动同步最新进度', 3800)
  }
  await refreshStorageLists()
}

function enterLoadedSave(loaded: PlayerSaveState) {
  // Recover cleanly if reloaded right on a finished battle before settlement ran
  let needsSave = false
  if (loaded.activeBattle && loaded.activeBattle.status !== 'ongoing') {
    settleFinishedBattle(loaded)
    needsSave = true
  }
  if (!loaded.mainStage || !loaded.mainStage.lockedEnemy || !Array.isArray(loaded.enemyCandidates) || loaded.enemyCandidates.length === 0) {
    ensureMainStage(loaded)
    needsSave = true
  }
  isPreviewMode.value = false
  save.value = loaded
  homeMode.value = false
  homeTianjiSection.value = null
  subView.value = null
  cardDetailId.value = null
  freeRespecScope.value = null
  reincAdjustingCultivation.value = false
  eventAdjustingCultivation.value = false
  activeSettlementLog.value = null
  lastStrikeLog.value = null
  clearInlineStrikeState()
  strikeBusy.value = false
  activeTab.value = 'battle'
  if (needsSave) {
    void persistSave()
  } else {
    void refreshStorageLists()
  }
}

function buildLiWuyaPreviewSave(): PlayerSaveState {
  const fresh = createNewPlayerSave({
    slotId: 1,
    name: '青云',
    starterManualId: 'card_04',
    seed: 'liwuya-showcase-v1',
  })
  fresh.settings.animationSpeed = 'fast'
  const tpl = ENEMY_BY_ID['enemy_13']
  const quality = '普通' as const
  const maxHp = getEnemyMaxHp(1, 1, quality, tpl.hpFactor)
  const traits = getTraitsForEnemy(tpl, quality, 1)
  fresh.enemyCandidates[0] = {
    ...fresh.enemyCandidates[0],
    candidateId: 'cand_liwuya_showcase',
    templateId: 'enemy_13',
    name: tpl.name,
    style: tpl.style,
    quality,
    mode: 'spar',
    isLethal: false,
    realm: 1,
    layer: 1,
    maxHp,
    traits,
  }
  const battle = startCandidateBattle(fresh, 'cand_liwuya_showcase')
  const fixedHand = ['card_23', 'card_43', 'card_32', 'card_24', 'card_19'] as const
  for (let i = 0; i < fixedHand.length && i < battle.hand.length; i++) {
    battle.hand[i].cardId = fixedHand[i]
  }
  fresh.activeBattle = battle
  return fresh
}

onMounted(async () => {
  unsubscribeSlotSync = subscribeSlotSync(async (slotId, revision) => {
    if (isPreviewMode.value) return
    await refreshStorageLists()
    if (!save.value || save.value.slotId !== slotId) return
    const localRev = save.value.saveRevision ?? 0
    if (revision > localRev || revision === 0) {
      const latest = await loadFromSlot(slotId)
      if (!latest) {
        save.value = null
        homeMode.value = true
        showToast(`槽位 ${slotId} 已在另一标签页中清空`, 3500)
        return
      }
      save.value = latest
      showToast('另一标签页已更新此存档，已自动同步最新进度', 3200)
    }
  })
  try {
    slots.value = await listSlotSummaries()
    legacyV9Detected.value = await hasLegacyV9Save()
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      if (params.get('preview') === 'liwuya') {
        isPreviewMode.value = true
        const previewSave = buildLiWuyaPreviewSave()
        const sp = params.get('speed')
        if (sp === 'full' || sp === 'fast' || sp === 'instant') {
          previewSave.settings.animationSpeed = sp
        }
        save.value = previewSave
        homeMode.value = false
        homeTianjiSection.value = null
        subView.value = null
        cardDetailId.value = null
        activeTab.value = 'battle'
      }
    }
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  if (unsubscribeSlotSync) {
    unsubscribeSlotSync()
    unsubscribeSlotSync = null
  }
})

// ---- Home / Slot Actions ----
async function handleContinueSlot(slotId: 1 | 2 | 3) {
  const loaded = await loadFromSlot(slotId)
  if (!loaded) {
    showToast('该存档位为空，请新建角色')
    return
  }
  audioManager.play('start')
  enterLoadedSave(loaded)
}

async function handleCreateChar(payload: { slotId: 1 | 2 | 3; name: string; starterManualId: string }) {
  const fresh = createNewPlayerSave({
    slotId: payload.slotId,
    name: payload.name,
    starterManualId: DEFAULT_STARTER_MANUAL_ID,
    seed: `wfgy-${Date.now().toString(36)}`,
  })
  audioManager.play('start')
  isPreviewMode.value = false
  save.value = fresh
  homeMode.value = false
  homeTianjiSection.value = null
  subView.value = null
  cardDetailId.value = null
  activeTab.value = 'battle'
  await persistSave('初入仙途', { forceOverwrite: true })
  showToast(`${fresh.name} 踏入问道之途`)
}

async function handleDeleteSlot(slotId: 1 | 2 | 3) {
  await deleteSlotSave(slotId)
  if (save.value?.slotId === slotId) {
    save.value = null
    homeMode.value = true
    homeTianjiSection.value = null
  }
  await refreshStorageLists()
  showToast(`槽位 ${slotId} 已清空`)
}

async function handleImportSlot(slotId: 1 | 2 | 3, jsonText: string) {
  const res = await importJsonToSlot(slotId, jsonText)
  if (!res.ok || !res.save) {
    showToast(res.error ?? '导入失败')
    return
  }
  await refreshStorageLists()
  enterLoadedSave(res.save)
  showToast(`已成功导入至槽位 ${slotId}`)
}

async function handleRestoreBackup(slotId: 1 | 2 | 3, backupIndex: number) {
  const restored = await restoreBackupToSlot(slotId, backupIndex)
  if (!restored) {
    showToast('恢复备份失败')
    return
  }
  enterLoadedSave(restored)
  showToast('已恢复自动备份')
}

function handleUpdateSettings(patch: Partial<GameSettings>) {
  if (save.value) {
    save.value.settings = { ...save.value.settings, ...patch }
    void persistSave()
  } else {
    guestSettings.value = { ...guestSettings.value, ...patch }
  }
}

// ---- Battle Start & Combat Actions ----
function handleStartNextStage() {
  if (!save.value) return
  try {
    const enc = getNextMainStageEncounter(save.value)
    startNextMainStageBattle(save.value)
    audioManager.play(enc.isLethal ? 'boss' : 'draw')
    subView.value = null
    const backupLabel =
      enc.kind === 'breakthrough' || enc.kind === 'tribulation'
        ? '突破试炼前'
        : enc.isLethal
          ? '周期死战前'
          : undefined
    void persistSave(backupLabel)
  } catch (err) {
    showToast(err instanceof Error ? err.message : '无法开始问道')
  }
}

function handleStartBreakthrough() {
  if (!save.value) return
  try {
    startBreakthroughBattle(save.value)
    audioManager.play('boss')
    subView.value = null
    void persistSave('突破试炼前')
  } catch (err) {
    showToast(err instanceof Error ? err.message : '未满足突破条件')
  }
}

function handleStartEndless(floor: number) {
  if (!save.value) return
  try {
    startEndlessBattle(save.value, floor)
    audioManager.play('draw')
    subView.value = null
    void persistSave()
  } catch (err) {
    showToast(err instanceof Error ? err.message : '无法进入无尽问道')
  }
}

function handleStartInheritance(cardId: string) {
  if (!save.value) return
  try {
    startInheritanceBattle(save.value, cardId)
    audioManager.play('rank-boss')
    subView.value = null
    void persistSave()
  } catch (err) {
    showToast(err instanceof Error ? err.message : '传承试炼尚未开启')
  }
}

function handleToggleDaoArt() {
  if (!save.value?.activeBattle) return
  const armed = toggleDaoArt(save.value.activeBattle)
  audioManager.play(armed ? 'dao' : 'release')
  void persistSave()
}

function handleTreasureAction(action: TreasureActiveAction) {
  if (!save.value?.activeBattle) return
  const res = useTreasureActive(save.value.activeBattle, action)
  audioManager.play(res.ok ? 'resonance' : 'release')
  showToast(res.message, 2200)
  void persistSave()
}

function handleToggleSanmeiBurn() {
  if (!save.value?.activeBattle) return
  const b = save.value.activeBattle
  b.flags.sanmeiBurnQi = !b.flags.sanmeiBurnQi
  audioManager.play('select')
  void persistSave()
}

function handleToggleDemonBurn() {
  if (!save.value?.activeBattle) return
  const b = save.value.activeBattle
  b.flags.demonBurnAllQi = !b.flags.demonBurnAllQi
  audioManager.play('select')
  void persistSave()
}

function handleDesignateWanfa(cardId: string) {
  if (!save.value?.activeBattle) return
  const res = designateWanfaCard(save.value.activeBattle, cardId)
  audioManager.play(res.ok ? 'resonance' : 'release')
  showToast(res.message, 2600)
  if (res.ok) {
    void persistSave()
  }
}

function handleStrike(selectedUids: string[]) {
  if (!save.value?.activeBattle || strikeBusy.value) return
  const battle = save.value.activeBattle
  if (battle.status !== 'ongoing') return
  try {
    strikeBusy.value = true
    inspectingStrikeLog.value = null
    // Snapshot pre-strike visual state BEFORE engine mutates hand/HP/attacks so choreography can lift played cards and drop HP on the exact impact beat
    const preHand = battle.hand.map(h => ({ ...h }))
    const preSelectedUids = selectedUids.slice()
    const preEnemyHp = battle.enemy.hp
    const preEnemyMaxHp = battle.enemy.maxHp
    const preEnemyShield = battle.enemy.shield
    const preAttacksLeft = battle.attacksLeft
    const preQi = battle.qi
    const previousPeakDamage = Math.max(save.value.stats.peakDamage, battle.peakStrikeDamage)

    const { log } = executeStrike(battle, selectedUids)
    lastStrikeLog.value = log
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const effectiveMode = prefersReduced ? 'instant' : save.value.settings.animationSpeed

    strikeAnimCounter += 1
    activeStrikeAnim.value = {
      key: strikeAnimCounter,
      mode: effectiveMode,
      log,
      preHand,
      preSelectedUids,
      preEnemyHp,
      preEnemyMaxHp,
      preEnemyShield,
      preAttacksLeft,
      preQi,
      previousPeakDamage,
    }
    void persistSave()
  } catch (err) {
    strikeBusy.value = false
    showToast(err instanceof Error ? err.message : '出招失败')
  }
}

function handleSettlementDone() {
  activeSettlementLog.value = null
  activeStrikeAnim.value = null
  strikeBusy.value = false
  if (!save.value) return
  const battle = save.value.activeBattle
  if (battle && battle.status !== 'ongoing') {
    lastStrikeLog.value = null
    clearInlineStrikeState()
    const mode = battle.mode
    const res = settleFinishedBattle(save.value)
    if (res.kind === 'victory' || res.kind === 'tribulation_next') {
      if (mode === 'tribulation' && save.value.ascended) {
        audioManager.play('ascension')
        triggerBreakthroughFx()
        void persistSave('渡劫飞升')
      } else if (mode === 'breakthrough') {
        audioManager.play('breakthrough')
        triggerBreakthroughFx()
        void persistSave('境界突破')
      } else {
        audioManager.play('win')
        void persistSave()
      }
      if (res.message && res.kind !== 'victory') showToast(res.message, 4200)
    } else if (res.kind === 'defeat') {
      audioManager.play(save.value.reincarnation ? 'reincarnate' : 'loss')
      void persistSave(save.value.reincarnation ? '开启三世轮回' : undefined)
      if (res.message) showToast(res.message, 4200)
    } else {
      void persistSave()
      if (res.message) showToast(res.message, 3600)
    }
  } else {
    void persistSave()
  }
}

// ---- Victory Reward, Events & Pickers ----
function handleClaimOpportunity(oppName: string) {
  if (!save.value) return
  const res = claimOpportunityChoice(save.value, oppName)
  audioManager.play(res.ok ? 'reward' : 'release')
  showToast(res.message, 3200)
  void persistSave()
}

function handleRerollOpportunities() {
  if (!save.value) return
  const res = rerollVictoryOpportunities(save.value)
  audioManager.play(res.ok ? 'flip' : 'release')
  showToast(res.message, 2500)
  void persistSave()
}

function handleEventChoice(choiceIndex: 0 | 1, confirmedRisk: boolean) {
  if (!save.value) return
  const res = resolveEventBranch(save.value, choiceIndex, confirmedRisk)
  if (res.startedBattle || !save.value.pendingEvent) {
    eventAdjustingCultivation.value = false
  }
  audioManager.play(res.startedBattle ? 'boss' : res.ok ? 'reward' : 'release')
  showToast(res.message, 3500)
  void persistSave()
}

function handlePickerSelect(option: string | null) {
  if (!save.value) return
  const res = resolvePendingPicker(save.value, option)
  audioManager.play(res.ok ? 'reward' : 'release')
  showToast(res.message, 3000)
  void persistSave()
}

function handleOpenFreeRespec(cardId: string) {
  if (!save.value?.pendingPicker || save.value.pendingPicker.kind !== 'pick_free_respec') return
  freeRespecScope.value = save.value.pendingPicker.respecScope ?? 'any_tier'
  cardDetailId.value = cardId
}

// ---- Reincarnation ----
function handleStartReincStage() {
  if (!save.value) return
  try {
    startReincarnationStage(save.value)
    audioManager.play('boss')
    reincAdjustingCultivation.value = false
    void persistSave()
  } catch (err) {
    showToast(err instanceof Error ? err.message : '无法开始轮回战')
  }
}

function handleSkipReincarnation() {
  if (!save.value) return
  const msg = skipReincarnation(save.value)
  audioManager.play('reincarnate')
  showToast(msg, 4000)
  void persistSave('轮回重修')
}

function handleFinishReincarnation() {
  if (!save.value?.reincarnation) return
  if (save.value.reincarnation.summaryApplied) {
    closeReincarnationSummary(save.value)
    reincAdjustingCultivation.value = false
    audioManager.play('reincarnate')
    void persistSave('轮回归来')
  } else {
    const msg = finalizeReincarnation(save.value)
    audioManager.play('reincarnate')
    showToast(msg, 4000)
    void persistSave('轮回归来')
  }
}

// ---- Cultivation, Presets & Card Detail ----
function handleSwitchPreset(presetId: number) {
  if (!save.value) return
  if (switchPreset(save.value, presetId)) {
    audioManager.play('select')
    void persistSave()
  }
}

function handleRenamePreset(presetId: number, name: string) {
  if (!save.value) return
  if (renamePreset(save.value, presetId, name)) {
    void persistSave()
  }
}

function handleCopyPreset(fromId: number, toId: number) {
  if (!save.value) return
  if (copyPresetTo(save.value, fromId, toId)) {
    audioManager.play('select')
    showToast(`已复制至方案 ${toId}`)
    void persistSave()
  }
}

function handleUpdatePreset(
  patch: Partial<{
    manualId: string
    equipmentId: string | null
    useBodyAsWeapon: boolean
    moveId: string
    treasureIds: string[]
    natalAuxIds: string[]
    natalTreasureId: string | null
    enabledAuxIds: string[]
  }>,
) {
  if (!save.value) return
  const preset = getActivePreset(save.value)
  Object.assign(preset, patch)
  normalizePreset(save.value, preset)
  audioManager.play('select')
  void persistSave()
}

function handleCultivateCard(cardId: string, kind: 'exp' | 'mastery', times: number) {
  if (!save.value) return
  const res = cultivateCardWithStones(save.value, cardId, kind, times)
  audioManager.play(res.ok ? 'fine' : 'release')
  showToast(res.message, 2200)
  void persistSave()
}

function handleBreakthroughCard(cardId: string, option?: EvolutionOption) {
  if (!save.value) return
  const res = breakthroughCard(save.value, cardId, option)
  audioManager.play(res.ok ? 'breakthrough' : 'release')
  if (res.ok) triggerBreakthroughFx()
  showToast(res.message, 3000)
  void persistSave('卡牌突破')
}

function handleRespecSingle(cardId: string, tierKey: EvolutionTierKey, opt: EvolutionOption, free: boolean) {
  if (!save.value) return
  const res = respecCardEvolution(save.value, cardId, 'single', tierKey, opt, free)
  if (res.ok && free && save.value.pendingPicker?.kind === 'pick_free_respec') {
    save.value.pendingPicker = null
    freeRespecScope.value = null
  }
  audioManager.play(res.ok ? 'rare' : 'release')
  showToast(res.message, 2800)
  void persistSave()
}

function handleRespecFull(
  cardId: string,
  map: Partial<Record<EvolutionTierKey, EvolutionOption>>,
  free: boolean,
) {
  if (!save.value) return
  const res = respecFullCardMap(save.value, cardId, map, free)
  if (res.ok && free && save.value.pendingPicker?.kind === 'pick_free_respec') {
    save.value.pendingPicker = null
    freeRespecScope.value = null
  }
  audioManager.play(res.ok ? 'legend' : 'release')
  showToast(res.message, 2800)
  void persistSave()
}

function handleEquipTitle(titleId: string | null) {
  if (!save.value) return
  save.value.equippedTitle = titleId
  audioManager.play('select')
  void persistSave()
}

function handleEquipEffect(effectId: string | null) {
  if (!save.value) return
  save.value.equippedEffect = effectId
  audioManager.play('select')
  showToast(effectId ? `已启用特效「${effectId}」` : '已关闭天命特效', 2200)
  void persistSave()
}

function handleEquipCardBack(cardBackId: string | null) {
  if (!save.value) return
  save.value.equippedCardBack = cardBackId
  audioManager.play('select')
  showToast(cardBackId ? `已启用卡背「${cardBackId}」` : '已恢复默认卡背', 2200)
  void persistSave()
}

function handleNavClick(tabId: MainTab) {
  if (save.value?.activeBattle) {
    if (tabId !== 'battle') {
      showToast('斗法进行中，请先完成本场战斗（可点击灵牌查看只读详情）', 2600)
    }
    return
  }
  activeTab.value = tabId
  audioManager.play('tap')
}

const showBottomNav = computed(() => {
  if (homeMode.value || !save.value) return false
  if (cardDetailId.value) return false
  if (save.value.reincarnation && !reincAdjustingCultivation.value) return false
  if (save.value.pendingReward) return false
  if (subView.value !== null) return false
  if (reincAdjustingCultivation.value || eventAdjustingCultivation.value) return false
  return true
})

const navTabs: { id: MainTab; label: string; icon: 'nav-battle' | 'nav-cultivate' | 'nav-ring' | 'nav-record' | 'nav-tianji' }[] = [
  { id: 'battle', label: '问道', icon: 'nav-battle' },
  { id: 'cultivate', label: '修行', icon: 'nav-cultivate' },
  { id: 'library', label: '纳戒', icon: 'nav-ring' },
  { id: 'record', label: '道录', icon: 'nav-record' },
  { id: 'tianji', label: '天机', icon: 'nav-tianji' },
]
</script>

<template>
  <div class="v4-shell">
    <!-- Persistent Top-Right 56x56 Host Safe Zone (NEVER place buttons here) -->
    <div class="v4-host-safe-zone" aria-hidden="true" />

    <!-- Loading Splash -->
    <div v-if="loading" class="loading-screen">
      <div class="v4-title" style="font-size: 28px">万法归一</div>
      <div style="font-size: 13px; color: var(--text-muted)">天道运转中...</div>
    </div>

    <!-- 1. Home / Standalone Tianji from Home -->
    <template v-else-if="homeMode">
      <TianjiView
        v-if="homeTianjiSection"
        :save="save"
        :settings="currentSettings"
        :slots="slots"
        :backups="backups"
        :initial-section="homeTianjiSection"
        @update-settings="handleUpdateSettings"
        @load-slot="handleContinueSlot"
        @delete-slot="handleDeleteSlot"
        @import-slot="handleImportSlot"
        @restore-backup="handleRestoreBackup"
        @back-home="homeTianjiSection = null"
      />
      <HomeView
        v-else
        :slots="slots"
        :has-legacy-v9="legacyV9Detected"
        @continue-slot="handleContinueSlot"
        @create-char="handleCreateChar"
        @open-slots="homeTianjiSection = 'saves'"
        @open-settings="homeTianjiSection = 'audio'"
      />
    </template>

    <!-- 2. Active Save Screens -->
    <template v-else-if="save">
      <!-- Full-screen Card Detail Secondary View -->
      <CardDetailView
        v-if="cardDetailId"
        :save="save"
        :card-id="cardDetailId"
        :read-only="save.activeBattle !== null"
        :free-respec-scope="freeRespecScope"
        @back="cardDetailId = null; freeRespecScope = null"
        @cultivate="handleCultivateCard"
        @breakthrough="handleBreakthroughCard"
        @respec-single="handleRespecSingle"
        @respec-full="handleRespecFull"
      />

      <!-- Active Battle View -->
      <BattleView
        v-else-if="save.activeBattle"
        :save="save"
        :battle="save.activeBattle"
        :busy="strikeBusy"
        :last-strike-log="lastStrikeLog"
        :strike-anim="activeStrikeAnim"
        @strike="handleStrike"
        @strike-anim-done="handleSettlementDone"
        @toggle-dao-art="handleToggleDaoArt"
        @treasure-action="handleTreasureAction"
        @inspect-card="cardDetailId = $event"
        @open-strike-detail="lastStrikeLog && (inspectingStrikeLog = lastStrikeLog)"
        @toggle-sanmei-burn="handleToggleSanmeiBurn"
        @toggle-demon-burn="handleToggleDemonBurn"
        @designate-wanfa="handleDesignateWanfa"
      />

      <!-- Event Inter-Stage Adjusting Cultivation Mode (WF-005: 天骄盛会战间备战) -->
      <div v-else-if="save.pendingEvent && eventAdjustingCultivation" class="reinc-cult-wrap">
        <header class="v4-topbar">
          <h2 class="v4-title" style="font-size: 16px">奇遇战间 · 调整配置</h2>
        </header>
        <div style="flex: 1; min-height: 0; overflow: hidden">
          <CultivationView
            :save="save"
            @switch-preset="handleSwitchPreset"
            @rename-preset="handleRenamePreset"
            @copy-preset="handleCopyPreset"
            @update-preset="handleUpdatePreset"
            @open-breakthrough="eventAdjustingCultivation = false"
            @start-inheritance="handleStartInheritance"
          />
        </div>
        <footer class="v4-bottom-bar">
          <button type="button" class="v4-back-btn" @click="eventAdjustingCultivation = false">
            <SvgIcon name="back" :size="16" />返回奇遇迎战
          </button>
        </footer>
      </div>

      <!-- Reincarnation Adjusting Cultivation Mode -->
      <div v-else-if="save.reincarnation && reincAdjustingCultivation" class="reinc-cult-wrap">
        <header class="v4-topbar">
          <h2 class="v4-title" style="font-size: 16px">轮回备战 · 调整配装</h2>
        </header>
        <div style="flex: 1; min-height: 0; overflow: hidden">
          <CultivationView
            :save="save"
            @switch-preset="handleSwitchPreset"
            @rename-preset="handleRenamePreset"
            @copy-preset="handleCopyPreset"
            @update-preset="handleUpdatePreset"
            @open-breakthrough="reincAdjustingCultivation = false"
            @start-inheritance="handleStartInheritance"
          />
        </div>
        <footer class="v4-bottom-bar">
          <button type="button" class="v4-back-btn" @click="reincAdjustingCultivation = false">
            <SvgIcon name="back" :size="16" />返回轮回
          </button>
        </footer>
      </div>

      <!-- Reincarnation Three-Stage Screen -->
      <ReincarnationView
        v-else-if="save.reincarnation"
        :save="save"
        @start-stage="handleStartReincStage"
        @open-cultivation="reincAdjustingCultivation = true"
        @skip="handleSkipReincarnation"
        @finish="handleFinishReincarnation"
      />

      <!-- Victory & 3-Choice Opportunity Screen -->
      <VictoryRewardView
        v-else-if="save.pendingReward"
        :save="save"
        :reward="save.pendingReward"
        @claim="handleClaimOpportunity"
        @reroll="handleRerollOpportunities"
      />

      <!-- Breakthrough / Tribulation Secondary Screen -->
      <BreakthroughView
        v-else-if="subView === 'breakthrough'"
        :save="save"
        @back="subView = null"
        @start="handleStartBreakthrough"
      />

      <!-- Endless Mode Secondary Screen -->
      <EndlessView
        v-else-if="subView === 'endless'"
        :save="save"
        @back="subView = null"
        @start-floor="handleStartEndless"
      />

      <!-- Main 5-Tab Views -->
      <template v-else>
        <EnemySelectView
          v-if="activeTab === 'battle'"
          :save="save"
          @start-next-stage="handleStartNextStage"
          @open-cultivation="activeTab = 'cultivate'"
          @switch-preset="handleSwitchPreset"
          @open-endless="subView = 'endless'"
          @open-inheritance="activeTab = 'cultivate'"
        />
        <CultivationView
          v-else-if="activeTab === 'cultivate'"
          :save="save"
          @switch-preset="handleSwitchPreset"
          @rename-preset="handleRenamePreset"
          @copy-preset="handleCopyPreset"
          @update-preset="handleUpdatePreset"
          @open-breakthrough="subView = 'breakthrough'"
          @start-inheritance="handleStartInheritance"
        />
        <LibraryView
          v-else-if="activeTab === 'library'"
          :save="save"
          @open-card="cardDetailId = $event"
        />
        <DaoRecordView
          v-else-if="activeTab === 'record'"
          :save="save"
          @equip-title="handleEquipTitle"
          @equip-effect="handleEquipEffect"
          @equip-card-back="handleEquipCardBack"
        />
        <TianjiView
          v-else-if="activeTab === 'tianji'"
          :save="save"
          :settings="save.settings"
          :slots="slots"
          :backups="backups"
          :has-bottom-nav="true"
          @update-settings="handleUpdateSettings"
          @load-slot="handleContinueSlot"
          @delete-slot="handleDeleteSlot"
          @import-slot="handleImportSlot"
          @restore-backup="handleRestoreBackup"
          @back-home="homeMode = true; homeTianjiSection = null"
        />
      </template>

      <!-- Strike Settlement Overlay (active演出 OR on-demand 结算明细 inspect) -->
      <SettlementOverlay
        v-if="activeSettlementLog || inspectingStrikeLog"
        :log="(activeSettlementLog ?? inspectingStrikeLog)!"
        :settings="save.settings"
        :equipped-effect="save.equippedEffect"
        :inspect-only="Boolean(!activeSettlementLog && inspectingStrikeLog)"
        @done="activeSettlementLog ? handleSettlementDone() : (inspectingStrikeLog = null)"
      />

      <!-- 12 Event Branches & Pending Pickers Modal -->
      <EventAndPickerModal
        v-if="!save.activeBattle && !cardDetailId && !eventAdjustingCultivation && (save.pendingEvent || save.pendingPicker)"
        :save="save"
        @event-choice="handleEventChoice"
        @picker-select="handlePickerSelect"
        @open-free-respec="handleOpenFreeRespec"
        @open-cultivation="eventAdjustingCultivation = true"
      />

      <!-- Fixed 5-Tab Bottom Navigation (V3 dual-state icons) -->
      <nav v-if="showBottomNav" class="v4-bottom-nav" aria-label="主导航">
        <button
          v-for="tab in navTabs"
          :key="tab.id"
          type="button"
          class="v4-nav-item"
          :class="{ active: (save.activeBattle ? 'battle' : activeTab) === tab.id }"
          @click="handleNavClick(tab.id)"
        >
          <img
            :src="getNavIconUrl(tab.id, (save.activeBattle ? 'battle' : activeTab) === tab.id)"
            alt=""
            class="v3-nav-icon"
          />
          <span>{{ tab.label }}</span>
        </button>
      </nav>
    </template>

    <!-- Non-blocking Global Breakthrough FX Overlay -->
    <div v-if="breakthroughFxKey > 0" class="v3-global-fx" aria-hidden="true">
      <V3FxPlayer fx-key="breakthrough" :play-key="breakthroughFxKey" :size="210" :disabled="globalFxDisabled" />
    </div>

    <!-- Non-blocking Floating Toast -->
    <div v-if="toastMessage" class="v4-toast" role="status" aria-live="polite">
      {{ toastMessage }}
    </div>
  </div>
</template>

<style scoped>
.loading-screen {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.reinc-cult-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.v3-nav-icon {
  width: 22px;
  height: 22px;
  object-fit: contain;
  display: block;
}

.v3-global-fx {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 140;
}

.v4-toast {
  position: fixed;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 95;
  max-width: min(360px, calc(100vw - 80px));
  padding: 9px 14px;
  border-radius: var(--radius-md);
  background: rgba(24, 19, 17, 0.96);
  border: 1px solid var(--border-gold);
  color: var(--gold-bright);
  font-size: 13px;
  font-weight: 600;
  text-align: center;
  box-shadow: var(--shadow-lg);
  pointer-events: none;
}
</style>
