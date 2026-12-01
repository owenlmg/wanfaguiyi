import { CARD_BY_ID } from '../data/cards'
import { GLOBAL_CAPS } from './types'
import type { PlayerSaveState } from './types'

const DB_NAME = 'wanfa-guiyi-v4'
const DB_VERSION = 1
const STORE_SAVES = 'saves'
const STORE_BACKUPS = 'backups'
const MAX_BACKUPS_PER_SLOT = 5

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

let dbPromise: Promise<IDBDatabase> | null = null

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
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function isSafeNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
}

/**
 * Strictly validates a V4 PlayerSaveState payload before loading or importing.
 * Detects obsolete/legacy V9 saves cleanly without corrupting or wiping anything!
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
  if (!isSafeNonNegInt(payload.spiritStones) || !isSafeNonNegInt(payload.daoYuan) || !isSafeNonNegInt(payload.cultivation)) {
    return { valid: false, error: '存档货币或修为数值非法' }
  }
  if (!isObj(payload.ownedCards)) {
    return { valid: false, error: '存档卡牌集合损坏' }
  }
  const ownedEntries = Object.entries(payload.ownedCards)
  if (ownedEntries.length < 15 || ownedEntries.length > 48) {
    return { valid: false, error: `存档卡牌数量异常（${ownedEntries.length}）` }
  }
  for (const [cid, c] of ownedEntries) {
    if (!CARD_BY_ID[cid] || !isObj(c)) {
      return { valid: false, error: `存档包含未知卡牌ID：${cid}` }
    }
    if (
      !isSafeNonNegInt(c.level) || c.level < 1 || c.level > GLOBAL_CAPS.MAX_CARD_LEVEL ||
      !isSafeNonNegInt(c.grade) || c.grade > 6 ||
      !isSafeNonNegInt(c.exp) || !isSafeNonNegInt(c.mastery)
    ) {
      return { valid: false, error: `卡牌 ${cid} 成长数值非法` }
    }
  }
  if (!Array.isArray(payload.presets) || payload.presets.length !== 5) {
    return { valid: false, error: '存档修行预设数量必须为5套' }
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
      totalWins: save.stats?.totalWins ?? 0,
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

let writeChain: Promise<void> = Promise.resolve()

/**
 * Atomically writes a save to IndexedDB and keeps up to 5 rolling auto-backups for that slot.
 */
export function saveToSlot(save: PlayerSaveState, backupLabel?: string): Promise<void> {
  const cloned: PlayerSaveState = JSON.parse(JSON.stringify(save))
  cloned.updatedAt = Date.now()
  const task = writeChain.then(async () => {
    const db = await openV4Database()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_SAVES, STORE_BACKUPS], 'readwrite')
      const saveStore = tx.objectStore(STORE_SAVES)
      const bakStore = tx.objectStore(STORE_BACKUPS)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction error'))

      const prevReq = saveStore.get(slotKey(cloned.slotId))
      prevReq.onsuccess = () => {
        const prev = prevReq.result as PlayerSaveState | undefined
        const bakReq = bakStore.get(backupKey(cloned.slotId))
        bakReq.onsuccess = () => {
          const list = ((bakReq.result ?? []) as SaveBackupEntry[]).slice()
          if (backupLabel || !prev || prev.stats.totalBattles !== cloned.stats.totalBattles || prev.realm !== cloned.realm || prev.layer !== cloned.layer) {
            list.unshift({
              at: Date.now(),
              label: backupLabel ?? `${cloned.name} · 胜${cloned.stats.totalWins}`,
              save: prev ?? cloned,
            })
            bakStore.put(list.slice(0, MAX_BACKUPS_PER_SLOT), backupKey(cloned.slotId))
          }
          saveStore.put(cloned, slotKey(cloned.slotId))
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
export async function importJsonToSlot(slotId: 1 | 2 | 3, jsonText: string): Promise<{ ok: boolean; error?: string; save?: PlayerSaveState }> {
  const preview = previewImportJson(jsonText)
  if (!preview.valid || !preview.save) {
    return { ok: false, error: preview.error ?? '导入校验失败' }
  }
  const imported: PlayerSaveState = { ...preview.save, slotId, updatedAt: Date.now() }
  await saveToSlot(imported, '导入前自动备份')
  return { ok: true, save: imported }
}

export async function restoreBackupToSlot(slotId: 1 | 2 | 3, backupIndex: number): Promise<PlayerSaveState | null> {
  const backups = await loadSlotBackups(slotId)
  const target = backups[backupIndex]
  if (!target) return null
  const check = validateV4Save(target.save)
  if (!check.valid || !check.save) return null
  const restored: PlayerSaveState = { ...check.save, slotId, updatedAt: Date.now() }
  await saveToSlot(restored, '恢复备份前留存')
  return restored
}

export async function deleteSlotSave(slotId: 1 | 2 | 3): Promise<void> {
  const db = await openV4Database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SAVES, STORE_BACKUPS], 'readwrite')
    tx.oncomplete = () => resolve()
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
        const g = tx.objectStore('runs').get('player-v9')
        g.onsuccess = () => {
          db.close()
          resolve(Boolean(g.result))
        }
        g.onerror = () => {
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
