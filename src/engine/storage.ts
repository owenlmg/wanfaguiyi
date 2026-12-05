import { CARD_BY_ID } from '../data/cards'
import { ENEMY_BY_ID } from '../data/enemies'
import { EVOLUTION_TIER_KEYS, GLOBAL_CAPS } from './types'
import type { PlayerSaveState } from './types'

const DB_NAME = 'wanfa-guiyi-v4'
const DB_VERSION = 1
const STORE_SAVES = 'saves'
const STORE_BACKUPS = 'backups'
const MAX_BACKUPS_PER_SLOT = 5
const SYNC_CHANNEL_NAME = 'wanfa-guiyi-v4-sync'
const TAB_ID = `tab-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`

export interface SaveBackupEntry {
  at: number
  label: string
  save: PlayerSaveState
}

export interface SlotSummary {
  slotId: 1 | 2 | 3
  empty: boolean
  name?: string
  realm?: number
  layer?: number
  ascended?: boolean
  daoLevel?: number
  totalWins?: number
  cardCount?: number
  updatedAt?: number
}

export interface ImportPreview {
  valid: boolean
  error?: string
  isLegacyV9?: boolean
  save?: PlayerSaveState
  summary?: {
    name: string
    realm: number
    layer: number
    ascended: boolean
    cardCount: number
    spiritStones: number
    daoYuan: number
    totalWins: number
    updatedAt: number
  }
}

export type SaveSlotResult =
  | { ok: true; revision: number }
  | { ok: false; conflict: true; latest: PlayerSaveState }

let dbPromise: Promise<IDBDatabase> | null = null
let syncChannel: BroadcastChannel | null = null

function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  if (!syncChannel) {
    try {
      syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME)
      const maybeUnref = (syncChannel as unknown as { unref?: () => void }).unref
      if (typeof maybeUnref === 'function') maybeUnref.call(syncChannel)
    } catch {
      return null
    }
  }
  return syncChannel
}

export function subscribeSlotSync(
  handler: (slotId: 1 | 2 | 3, revision: number) => void,
): () => void {
  const ch = getSyncChannel()
  if (!ch) return () => {}
  const onMsg = (ev: MessageEvent) => {
    const data = ev.data
    if (
      data &&
      data.type === 'slot-updated' &&
      data.tabId !== TAB_ID &&
      (data.slotId === 1 || data.slotId === 2 || data.slotId === 3) &&
      typeof data.revision === 'number'
    ) {
      handler(data.slotId, data.revision)
    }
  }
  ch.addEventListener('message', onMsg)
  return () => ch.removeEventListener('message', onMsg)
}

function broadcastSlotUpdate(slotId: 1 | 2 | 3, revision: number): void {
  const ch = getSyncChannel()
  if (!ch) return
  try {
    ch.postMessage({ type: 'slot-updated', slotId, revision, tabId: TAB_ID })
  } catch {
    // Best effort cross-tab notification
  }
}

function openV4Database(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_SAVES)) db.createObjectStore(STORE_SAVES)
      if (!db.objectStoreNames.contains(STORE_BACKUPS)) db.createObjectStore(STORE_BACKUPS)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

export function resetStorageCacheForTest(): void {
  dbPromise = null
}

function slotKey(slotId: 1 | 2 | 3): string {
  return `slot-${slotId}`
}

function backupKey(slotId: 1 | 2 | 3): string {
  return `backups-${slotId}`
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isSafeNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && Number.isSafeInteger(v)
}

function isFiniteNonNeg(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
}

function isValidOppSlot(v: unknown): boolean {
  if (!isObj(v)) return false
  return (
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof v.category === 'string' &&
    typeof v.quality === 'string' &&
    typeof v.remainingBattles === 'number' &&
    Number.isFinite(v.remainingBattles)
  )
}

/**
 * Strictly validates a V4 PlayerSaveState payload (including ALL required nested structures and cross-references)
 * before loading or importing. Rejects malformed/partial saves and legacy V9 saves without overwriting existing data.
 */
export function validateV4Save(raw: unknown): ImportPreview {
  const payload = isObj(raw) && raw.format === 'wanfa-guiyi-v4' ? raw.save : raw
  if (!isObj(payload)) {
    return { valid: false, error: '存档格式无效：根节点必须是对象' }
  }
  if (payload.format === 'wanfa-guiyi' || payload.version === 9) {
    return {
      valid: false,
      isLegacyV9: true,
      error: '检测到旧版（V9）存档格式。为防止卡牌ID错配或数据损坏，V4 不会覆盖旧档，请开启新修行或保留旧档备份。',
    }
  }
  if (payload.schemaVersion !== 4) {
    return { valid: false, error: `不支持的存档结构版本：${String(payload.schemaVersion)}` }
  }
  if (typeof payload.name !== 'string' || !payload.name.trim()) {
    return { valid: false, error: '存档缺少有效角色道号' }
  }
  if (payload.slotId !== 1 && payload.slotId !== 2 && payload.slotId !== 3) {
    return { valid: false, error: `存档槽位编号非法：${String(payload.slotId)}` }
  }
  if (typeof payload.seed !== 'string' || !payload.seed.trim()) {
    return { valid: false, error: '存档缺少有效随机种子' }
  }
  if (!isSafeNonNegInt(payload.rngState) || payload.rngState === 0 || payload.rngState > 0xffffffff) {
    return { valid: false, error: '存档随机状态非法（不可为0）' }
  }
  if (!isSafeNonNegInt(payload.realm) || payload.realm < 1 || payload.realm > 9) {
    return { valid: false, error: '存档大境界超出范围（1-9）' }
  }
  if (!isSafeNonNegInt(payload.layer) || payload.layer < 1 || payload.layer > 9) {
    return { valid: false, error: '存档小境界层数超出范围（1-9）' }
  }
  if (typeof payload.ascended !== 'boolean') {
    return { valid: false, error: '存档飞升标记缺失或非法' }
  }
  if (!isSafeNonNegInt(payload.daoLevel) || !isFiniteNonNeg(payload.daoExp)) {
    return { valid: false, error: '存档大道等级或经验非法' }
  }
  if (!isSafeNonNegInt(payload.spiritStones) || !isSafeNonNegInt(payload.daoYuan) || !isFiniteNonNeg(payload.cultivation)) {
    return { valid: false, error: '存档货币或修为数值非法' }
  }
  if (!isSafeNonNegInt(payload.winsSinceKuangShi)) {
    return { valid: false, error: '存档保底胜场计数非法' }
  }

  // Validate ownedCards
  if (!isObj(payload.ownedCards)) {
    return { valid: false, error: '存档卡牌集合损坏' }
  }
  const ownedEntries = Object.entries(payload.ownedCards)
  if (ownedEntries.length < 15 || ownedEntries.length > 48) {
    return { valid: false, error: `存档卡牌数量异常（${ownedEntries.length}）` }
  }
  const validEvoOpts = new Set(['A', 'B', 'C'])
  const validTierSet = new Set<string>(EVOLUTION_TIER_KEYS)
  for (const [cid, c] of ownedEntries) {
    if (!CARD_BY_ID[cid] || !isObj(c) || c.cardId !== cid) {
      return { valid: false, error: `存档包含未知或损坏的卡牌条目：${cid}` }
    }
    if (
      !isSafeNonNegInt(c.level) || c.level < 1 || c.level > GLOBAL_CAPS.MAX_CARD_LEVEL ||
      !isSafeNonNegInt(c.grade) || c.grade > 6 ||
      !isSafeNonNegInt(c.exp) || !isSafeNonNegInt(c.mastery)
    ) {
      return { valid: false, error: `卡牌 ${cid} 成长数值非法` }
    }
    if (!isObj(c.evolutions)) {
      return { valid: false, error: `卡牌 ${cid} 进化映射损坏` }
    }
    for (const [tk, opt] of Object.entries(c.evolutions)) {
      if (opt !== undefined && (!validTierSet.has(tk) || !validEvoOpts.has(String(opt)))) {
        return { valid: false, error: `卡牌 ${cid} 包含非法进化选项 ${tk}:${String(opt)}` }
      }
    }
  }

  // Validate presets (must be 5 non-null valid PresetConfig objects)
  if (!Array.isArray(payload.presets) || payload.presets.length !== 5) {
    return { valid: false, error: '存档修行预设数量必须为5套' }
  }
  if (!isSafeNonNegInt(payload.activePresetId) || payload.activePresetId < 1 || payload.activePresetId > 5) {
    return { valid: false, error: '当前激活预设ID超出范围（1-5）' }
  }
  for (let i = 0; i < 5; i++) {
    const p = payload.presets[i]
    if (!isObj(p)) {
      return { valid: false, error: `预设 ${i + 1} 结构缺失或为空` }
    }
    if (typeof p.id !== 'number' || typeof p.name !== 'string' || !p.name.trim()) {
      return { valid: false, error: `预设 ${i + 1} 编号或名称非法` }
    }
    if (typeof p.manualId !== 'string' || !CARD_BY_ID[p.manualId] || CARD_BY_ID[p.manualId].category !== 'manual') {
      return { valid: false, error: `预设 ${i + 1} 主功法非法` }
    }
    if (typeof p.moveId !== 'string' || !CARD_BY_ID[p.moveId] || CARD_BY_ID[p.moveId].category !== 'move') {
      return { valid: false, error: `预设 ${i + 1} 招式非法` }
    }
    if (p.equipmentId !== null && (typeof p.equipmentId !== 'string' || !CARD_BY_ID[p.equipmentId] || CARD_BY_ID[p.equipmentId].category !== 'equipment')) {
      return { valid: false, error: `预设 ${i + 1} 装备非法` }
    }
    if (typeof p.useBodyAsWeapon !== 'boolean') {
      return { valid: false, error: `预设 ${i + 1} 以身为器标记非法` }
    }
    if (
      !Array.isArray(p.treasureIds) ||
      p.treasureIds.length > GLOBAL_CAPS.MAX_TREASURE_SLOTS ||
      p.treasureIds.some(tid => typeof tid !== 'string' || !CARD_BY_ID[tid] || CARD_BY_ID[tid].category !== 'treasure')
    ) {
      return { valid: false, error: `预设 ${i + 1} 法宝槽数据非法` }
    }
    if (
      !Array.isArray(p.natalAuxIds) ||
      p.natalAuxIds.some(aid => typeof aid !== 'string' || !CARD_BY_ID[aid] || CARD_BY_ID[aid].category !== 'auxiliary')
    ) {
      return { valid: false, error: `预设 ${i + 1} 本命灵牌数据非法` }
    }
    if (p.natalTreasureId !== null && (typeof p.natalTreasureId !== 'string' || !CARD_BY_ID[p.natalTreasureId])) {
      return { valid: false, error: `预设 ${i + 1} 本命法宝数据非法` }
    }
    if (
      !Array.isArray(p.enabledAuxIds) ||
      p.enabledAuxIds.length < 1 ||
      p.enabledAuxIds.length > 30 ||
      p.enabledAuxIds.some(aid => typeof aid !== 'string' || !CARD_BY_ID[aid] || CARD_BY_ID[aid].category !== 'auxiliary')
    ) {
      return { valid: false, error: `预设 ${i + 1} 修炼牌池非法` }
    }
  }

  // Validate enemyCandidates (REQUIRED array!)
  if (!Array.isArray(payload.enemyCandidates)) {
    return { valid: false, error: '存档缺少敌人候选列表（enemyCandidates）' }
  }
  for (const cand of payload.enemyCandidates) {
    if (
      !isObj(cand) ||
      typeof cand.candidateId !== 'string' ||
      typeof cand.templateId !== 'string' ||
      !ENEMY_BY_ID[cand.templateId] ||
      typeof cand.name !== 'string' ||
      !isSafeNonNegInt(cand.realm) || cand.realm < 1 || cand.realm > 9 ||
      !isSafeNonNegInt(cand.layer) || cand.layer < 1 || cand.layer > 9 ||
      !isFiniteNonNeg(cand.maxHp) || cand.maxHp <= 0 ||
      !Array.isArray(cand.traits) ||
      typeof cand.isLethal !== 'boolean'
    ) {
      return { valid: false, error: '存档敌人候选数据损坏' }
    }
  }

  // Validate optional mainStage (omitted in older V4 saves -> seamlessly migrated on load)
  if (payload.mainStage !== undefined && payload.mainStage !== null) {
    const ms = payload.mainStage
    if (
      !isObj(ms) ||
      !isSafeNonNegInt(ms.stageNumber) || ms.stageNumber < 1 ||
      !isSafeNonNegInt(ms.normalWinsSinceLethal) ||
      !isSafeNonNegInt(ms.lethalInterval) || ms.lethalInterval < 1
    ) {
      return { valid: false, error: '存档主线关卡进度数据损坏' }
    }
    if (ms.lockedEnemy !== null && ms.lockedEnemy !== undefined) {
      const le = ms.lockedEnemy
      if (
        !isObj(le) ||
        typeof le.candidateId !== 'string' ||
        typeof le.templateId !== 'string' ||
        !ENEMY_BY_ID[le.templateId] ||
        typeof le.name !== 'string' ||
        !isSafeNonNegInt(le.realm) || le.realm < 1 || le.realm > 9 ||
        !isSafeNonNegInt(le.layer) || le.layer < 1 || le.layer > 9 ||
        !isFiniteNonNeg(le.maxHp) || le.maxHp <= 0 ||
        !Array.isArray(le.traits) ||
        typeof le.isLethal !== 'boolean'
      ) {
        return { valid: false, error: '存档锁定对手数据损坏' }
      }
    }
  }

  // Validate opportunity slots & arrays
  if (!Array.isArray(payload.zaoHuaSlots) || payload.zaoHuaSlots.length > 2 || !payload.zaoHuaSlots.every(isValidOppSlot)) {
    return { valid: false, error: '存档天地造化槽位数据非法' }
  }
  if (payload.daoLawSlot !== null && !isValidOppSlot(payload.daoLawSlot)) {
    return { valid: false, error: '存档大道法则槽位数据非法' }
  }
  if (payload.protectSlot !== null && !isValidOppSlot(payload.protectSlot)) {
    return { valid: false, error: '存档护命机缘槽位数据非法' }
  }
  if (payload.destinySlot !== null && !isValidOppSlot(payload.destinySlot)) {
    return { valid: false, error: '存档持续天命槽位数据非法' }
  }
  if (!Array.isArray(payload.earlyUnlockedInheritances) || !Array.isArray(payload.completedInheritances)) {
    return { valid: false, error: '存档传承记录数组缺失' }
  }

  // Validate stats, enemyRecords, chronicles, achievements & endless records
  if (!isObj(payload.stats)) {
    return { valid: false, error: '存档统计数据（stats）缺失' }
  }
  const st = payload.stats
  if (
    !isSafeNonNegInt(st.totalBattles) ||
    !isSafeNonNegInt(st.totalWins) ||
    !isSafeNonNegInt(st.totalLosses) ||
    !isFiniteNonNeg(st.peakDamage) ||
    !isSafeNonNegInt(st.crossRealmWins) ||
    !isSafeNonNegInt(st.reincarnationCount) ||
    !isSafeNonNegInt(st.reincarnationPerfectCount) ||
    !isSafeNonNegInt(st.reincarnationTrialWins) ||
    typeof st.neverDied !== 'boolean' ||
    typeof st.failedTribulationThenRevived !== 'boolean'
  ) {
    return { valid: false, error: '存档统计字段（stats）损坏' }
  }

  if (!isObj(payload.enemyRecords)) {
    return { valid: false, error: '存档故人宿敌记录（enemyRecords）缺失或非法' }
  }
  for (const [eid, rec] of Object.entries(payload.enemyRecords)) {
    if (
      !isObj(rec) ||
      typeof rec.templateId !== 'string' ||
      !isSafeNonNegInt(rec.encounters) ||
      !isSafeNonNegInt(rec.wins) ||
      !isSafeNonNegInt(rec.losses) ||
      !isFiniteNonNeg(rec.peakDamage)
    ) {
      return { valid: false, error: `敌人交手记录 ${eid} 损坏` }
    }
  }

  if (!Array.isArray(payload.chronicles)) {
    return { valid: false, error: '存档修行历程（chronicles）缺失或非法' }
  }
  for (const ch of payload.chronicles) {
    if (!isObj(ch) || typeof ch.id !== 'string' || typeof ch.title !== 'string' || typeof ch.detail !== 'string') {
      return { valid: false, error: '存档历程条目损坏' }
    }
  }
  if (
    !Array.isArray(payload.unlockedTitles) ||
    !Array.isArray(payload.unlockedEffects) ||
    !Array.isArray(payload.unlockedCardBacks) ||
    !Array.isArray(payload.hiddenEventsDone)
  ) {
    return { valid: false, error: '存档成就/外观记录数组缺失' }
  }
  if (!isObj(payload.endlessManualRecords) || !isSafeNonNegInt(payload.endlessHighestFloor) || !isSafeNonNegInt(payload.endlessSelectedFloor)) {
    return { valid: false, error: '存档无尽问道记录损坏' }
  }

  // Validate settings
  if (!isObj(payload.settings)) {
    return { valid: false, error: '存档设置（settings）缺失' }
  }
  const cfg = payload.settings
  if (
    typeof cfg.musicEnabled !== 'boolean' ||
    typeof cfg.sfxEnabled !== 'boolean' ||
    typeof cfg.musicVolume !== 'number' || cfg.musicVolume < 0 || cfg.musicVolume > 1 ||
    typeof cfg.sfxVolume !== 'number' || cfg.sfxVolume < 0 || cfg.sfxVolume > 1 ||
    (cfg.animationSpeed !== 'full' && cfg.animationSpeed !== 'fast' && cfg.animationSpeed !== 'instant') ||
    typeof cfg.screenShake !== 'boolean' ||
    typeof cfg.particles !== 'boolean'
  ) {
    return { valid: false, error: '存档设置字段非法' }
  }

  // Validate optional active runtime sub-objects when non-null
  if (payload.activeBattle !== null && payload.activeBattle !== undefined) {
    const b = payload.activeBattle
    if (
      !isObj(b) ||
      typeof b.battleId !== 'string' ||
      typeof b.seed !== 'string' ||
      !isSafeNonNegInt(b.rngState) || b.rngState === 0 ||
      typeof b.manualId !== 'string' || !CARD_BY_ID[b.manualId] ||
      typeof b.moveId !== 'string' || !CARD_BY_ID[b.moveId] ||
      !isSafeNonNegInt(b.round) || b.round === 0 ||
      !isSafeNonNegInt(b.attacksLeft) || !isSafeNonNegInt(b.maxAttacks) ||
      !isSafeNonNegInt(b.attacksDone) || !isFiniteNonNeg(b.qi) || b.qi > 100 ||
      !Array.isArray(b.enabledAuxIds) || !Array.isArray(b.treasureIds) ||
      !Array.isArray(b.natalAuxIds) || !Array.isArray(b.activeZaoHua) ||
      !Array.isArray(b.hand) ||
      b.hand.some(h => !isObj(h) || typeof h.uid !== 'string' || typeof h.cardId !== 'string' ||
        !CARD_BY_ID[h.cardId] || typeof h.isMirror !== 'boolean' ||
        !isFiniteNonNeg(h.erodedPct) || !isFiniteNonNeg(h.refinedPct)) ||
      new Set(b.hand.map(h => h.uid)).size !== b.hand.length ||
      !Array.isArray(b.tempBuffs) ||
      !isObj(b.cards) ||
      !isObj(b.flags) ||
      !isObj(b.flags.cardsPlayedCount) || !isObj(b.flags.masteryGains) ||
      !Array.isArray(b.flags.woodSeeds) || !Array.isArray(b.flags.cardsDrawnSet) ||
      !Array.isArray(b.flags.prevRoundHandCardIds) ||
      !Array.isArray(b.flags.lastRoundExpiredBuffs) || !Array.isArray(b.flags.lastRoundUnconsumedBuffs) ||
      !isSafeNonNegInt(b.flags.currentRoundMaxPlay) || !isSafeNonNegInt(b.flags.currentRoundHandSize) ||
      !isObj(b.enemy) ||
      !isFiniteNonNeg(b.enemy.hp) || !isFiniteNonNeg(b.enemy.shield) || !isObj(b.enemy.sealedTraits) ||
      !isFiniteNonNeg(b.enemy.maxHp) || b.enemy.maxHp <= 0 ||
      !Array.isArray(b.enemy.traits) ||
      (b.status !== 'ongoing' && b.status !== 'victory' && b.status !== 'defeat')
    ) {
      return { valid: false, error: '存档战斗快照（activeBattle）结构损坏' }
    }
  }
  if (payload.pendingReward !== null && payload.pendingReward !== undefined) {
    const pr = payload.pendingReward
    if (
      !isObj(pr) ||
      typeof pr.settlementId !== 'string' ||
      typeof pr.enemyName !== 'string' ||
      !Array.isArray(pr.choices) ||
      !Array.isArray(pr.cardExpGains) ||
      typeof pr.rerolled !== 'boolean' ||
      typeof pr.claimed !== 'boolean'
    ) {
      return { valid: false, error: '存档待领奖励（pendingReward）结构损坏' }
    }
  }
  if (payload.reincarnation !== null && payload.reincarnation !== undefined) {
    const r = payload.reincarnation
    if (
      !isObj(r) ||
      typeof r.active !== 'boolean' ||
      !isSafeNonNegInt(r.stage) || r.stage < 1 || r.stage > 4 ||
      !Array.isArray(r.stageResults) || r.stageResults.length !== 3
    ) {
      return { valid: false, error: '存档轮回会话（reincarnation）结构损坏' }
    }
  }
  if (payload.tribulation !== null && payload.tribulation !== undefined) {
    const t = payload.tribulation
    if (!isObj(t) || typeof t.active !== 'boolean' || !isSafeNonNegInt(t.stage) || t.stage < 1 || t.stage > 3) {
      return { valid: false, error: '存档天劫会话（tribulation）结构损坏' }
    }
  }
  if (payload.pendingEvent !== null && payload.pendingEvent !== undefined) {
    const e = payload.pendingEvent
    if (!isObj(e) || typeof e.eventId !== 'string' || typeof e.name !== 'string' || typeof e.stage !== 'number' || typeof e.completed !== 'boolean') {
      return { valid: false, error: '存档奇遇状态（pendingEvent）结构损坏' }
    }
  }
  if (payload.pendingPicker !== null && payload.pendingPicker !== undefined) {
    const pk = payload.pendingPicker
    if (!isObj(pk) || typeof pk.kind !== 'string' || typeof pk.title !== 'string' || !Array.isArray(pk.options)) {
      return { valid: false, error: '存档待选弹窗（pendingPicker）结构损坏' }
    }
  }

  const save = payload as unknown as PlayerSaveState
  return {
    valid: true,
    save,
    summary: {
      name: save.name,
      realm: save.realm,
      layer: save.layer,
      ascended: Boolean(save.ascended),
      cardCount: ownedEntries.length,
      spiritStones: save.spiritStones,
      daoYuan: save.daoYuan,
      totalWins: save.stats.totalWins,
      updatedAt: save.updatedAt ?? Date.now(),
    },
  }
}

export function exportSaveJson(save: PlayerSaveState): string {
  return JSON.stringify(
    {
      format: 'wanfa-guiyi-v4',
      exportedAt: Date.now(),
      save,
    },
    null,
    2,
  )
}

export function previewImportJson(jsonText: string): ImportPreview {
  try {
    const parsed = JSON.parse(jsonText)
    return validateV4Save(parsed)
  } catch (err) {
    return { valid: false, error: `JSON 解析失败：${err instanceof Error ? err.message : String(err)}` }
  }
}

let writeChain: Promise<unknown> = Promise.resolve()

/**
 * Atomically writes a validated save to IndexedDB with cross-tab optimistic revision locking
 * and up to 5 rolling auto-backups per slot.
 *
 * If another tab has committed a newer saveRevision to the same slot (and forceOverwrite is false),
 * the write is aborted cleanly without clobbering the newer state, returning { ok: false, conflict: true, latest }.
 */
export function saveToSlot(
  save: PlayerSaveState,
  backupLabel?: string,
  opts?: { forceOverwrite?: boolean },
): Promise<SaveSlotResult> {
  const check = validateV4Save(save)
  if (!check.valid) {
    return Promise.reject(new Error(`拒绝写入非法存档：${check.error}`))
  }
  const cloned: PlayerSaveState = JSON.parse(JSON.stringify(save))
  cloned.updatedAt = Date.now()
  const task = writeChain.then(async (): Promise<SaveSlotResult> => {
    // Earlier writes from this same live session may have committed while queued.
    const incomingRev = save.saveRevision ?? 0
    const db = await openV4Database()
    return await new Promise<SaveSlotResult>((resolve, reject) => {
      const tx = db.transaction([STORE_SAVES, STORE_BACKUPS], 'readwrite')
      const saveStore = tx.objectStore(STORE_SAVES)
      const bakStore = tx.objectStore(STORE_BACKUPS)
      let result: SaveSlotResult | null = null

      tx.oncomplete = () => {
        if (result?.ok) {
          save.saveRevision = result.revision
          save.updatedAt = cloned.updatedAt
          broadcastSlotUpdate(cloned.slotId, result.revision)
        }
        resolve(result ?? { ok: true, revision: cloned.saveRevision ?? 1 })
      }
      tx.onabort = () => {
        if (result && !result.ok) {
          resolve(result)
        } else {
          reject(tx.error ?? new Error('IndexedDB transaction aborted'))
        }
      }
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction error'))

      const prevReq = saveStore.get(slotKey(cloned.slotId))
      prevReq.onsuccess = () => {
        const prev = prevReq.result as PlayerSaveState | undefined
        const prevRev = prev?.saveRevision ?? 0
        if (!opts?.forceOverwrite && prev && prevRev > incomingRev) {
          result = { ok: false, conflict: true, latest: prev }
          tx.abort()
          return
        }

        const nextRev = Math.max(prevRev, incomingRev) + 1
        cloned.saveRevision = nextRev

        const bakReq = bakStore.get(backupKey(cloned.slotId))
        bakReq.onsuccess = () => {
          const list = ((bakReq.result ?? []) as SaveBackupEntry[]).slice()
          if (
            backupLabel ||
            !prev ||
            prev.stats.totalBattles !== cloned.stats.totalBattles ||
            prev.realm !== cloned.realm ||
            prev.layer !== cloned.layer
          ) {
            list.unshift({
              at: Date.now(),
              label: backupLabel ?? `${cloned.name} · 胜${cloned.stats.totalWins}`,
              save: prev ?? cloned,
            })
            bakStore.put(list.slice(0, MAX_BACKUPS_PER_SLOT), backupKey(cloned.slotId))
          }
          saveStore.put(cloned, slotKey(cloned.slotId))
          result = { ok: true, revision: nextRev }
        }
      }
    })
  })
  writeChain = task.catch(() => {})
  return task
}

export async function loadFromSlot(slotId: 1 | 2 | 3): Promise<PlayerSaveState | null> {
  const db = await openV4Database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SAVES, 'readonly')
    const req = tx.objectStore(STORE_SAVES).get(slotKey(slotId))
    req.onsuccess = () => {
      if (!req.result) return resolve(null)
      const check = validateV4Save(req.result)
      resolve(check.valid && check.save ? check.save : null)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function listSlotSummaries(): Promise<SlotSummary[]> {
  const result: SlotSummary[] = []
  for (const id of [1, 2, 3] as const) {
    const save = await loadFromSlot(id).catch(() => null)
    if (!save) {
      result.push({ slotId: id, empty: true })
    } else {
      result.push({
        slotId: id,
        empty: false,
        name: save.name,
        realm: save.realm,
        layer: save.layer,
        ascended: save.ascended,
        daoLevel: save.daoLevel,
        totalWins: save.stats.totalWins,
        cardCount: Object.keys(save.ownedCards).length,
        updatedAt: save.updatedAt,
      })
    }
  }
  return result
}

export async function loadSlotBackups(slotId: 1 | 2 | 3): Promise<SaveBackupEntry[]> {
  const db = await openV4Database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BACKUPS, 'readonly')
    const req = tx.objectStore(STORE_BACKUPS).get(backupKey(slotId))
    req.onsuccess = () => resolve((req.result ?? []) as SaveBackupEntry[])
    req.onerror = () => reject(req.error)
  })
}

/**
 * Safely imports a validated JSON save into target slot, ALWAYS preserving the previous save in backups first!
 * Never overwrites original save if validation fails!
 */
export async function importJsonToSlot(
  slotId: 1 | 2 | 3,
  jsonText: string,
): Promise<{ ok: boolean; error?: string; save?: PlayerSaveState }> {
  const preview = previewImportJson(jsonText)
  if (!preview.valid || !preview.save) {
    return { ok: false, error: preview.error ?? '导入校验失败' }
  }
  const imported: PlayerSaveState = { ...preview.save, slotId, updatedAt: Date.now() }
  const res = await saveToSlot(imported, '导入前自动备份', { forceOverwrite: true })
  if (!res.ok) {
    return { ok: false, error: '写入存档失败' }
  }
  return { ok: true, save: imported }
}

export async function restoreBackupToSlot(slotId: 1 | 2 | 3, backupIndex: number): Promise<PlayerSaveState | null> {
  const backups = await loadSlotBackups(slotId)
  const target = backups[backupIndex]
  if (!target) return null
  const check = validateV4Save(target.save)
  if (!check.valid || !check.save) return null
  const restored: PlayerSaveState = { ...check.save, slotId, updatedAt: Date.now() }
  await saveToSlot(restored, '恢复备份前留存', { forceOverwrite: true })
  return restored
}

export async function deleteSlotSave(slotId: 1 | 2 | 3): Promise<void> {
  const db = await openV4Database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SAVES, STORE_BACKUPS], 'readwrite')
    tx.oncomplete = () => {
      broadcastSlotUpdate(slotId, Date.now())
      resolve()
    }
    tx.onabort = () => reject(tx.error)
    tx.objectStore(STORE_SAVES).delete(slotKey(slotId))
    tx.objectStore(STORE_BACKUPS).delete(backupKey(slotId))
  })
}

/**
 * Read-only check whether an older V9 save exists in the legacy 'wanfa-guiyi' DB (never deletes it!).
 */
export async function hasLegacyV9Save(): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false
  return new Promise(resolve => {
    try {
      const req = indexedDB.open('wanfa-guiyi', 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('runs')) req.result.createObjectStore('runs')
      }
      req.onsuccess = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('runs')) {
          db.close()
          return resolve(false)
        }
        const tx = db.transaction('runs', 'readonly')
        const getReq = tx.objectStore('runs').get('player-v9')
        getReq.onsuccess = () => {
          const found = Boolean(getReq.result)
          db.close()
          resolve(found)
        }
        getReq.onerror = () => {
          db.close()
          resolve(false)
        }
      }
      req.onerror = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
}
