import type { Run } from './engine'
import { decodeSave } from './save-format'
import type { Player } from './campaign'
import { migrateRun } from './legacy/migration'
import { emptyRecords, recordRun } from './legacy/records'
import type { Records } from './legacy/records'

let opening: Promise<IDBDatabase> | undefined
function database() {
  return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('wanfa-guiyi', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('runs')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function loadRun(): Promise<Run | null> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const request = db.transaction('runs').objectStore('runs').get('current')
    request.onsuccess = () => {
      try { resolve(migrateRun(request.result)) } catch (error) { reject(error) }
    }
    request.onerror = () => reject(request.error)
  })
}

export async function loadRecords(): Promise<Records> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const request = db.transaction('runs').objectStore('runs').get('records')
    request.onsuccess = () => resolve(request.result ?? emptyRecords())
    request.onerror = () => reject(request.error)
  })
}

export async function saveRun(run: Run): Promise<Records> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('runs', 'readwrite')
    const store = transaction.objectStore('runs')
    let records = emptyRecords()
    transaction.oncomplete = () => resolve(records)
    transaction.onabort = () => reject(transaction.error)
    store.put(run, 'current')
    const request = store.get('records')
    request.onsuccess = () => {
      const previous = request.result ?? emptyRecords()
      records = recordRun(previous, run)
      if (records !== previous) store.put(records, 'records')
    }
  })
}

const PLAYER_KEY = 'player-v9'
const BACKUP_KEY = 'player-backups-v9'
const LEGACY_KEYS = ['player-v7', 'player-v7-premigration-backup', 'player-v8', 'player-backups-v8', 'current']
export type SaveBackup = { at: number; checkpoint: string; player: Player }

async function readPlayerData(key: string): Promise<unknown> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const request = db.transaction('runs').objectStore('runs').get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function purgeLegacySaves(): Promise<void> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('runs', 'readwrite')
    const store = transaction.objectStore('runs')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    for (const key of LEGACY_KEYS) store.delete(key)
  })
}

export async function loadPlayer(): Promise<Player | null> {
  // V3.0: automatically delete legacy V7/V8 saves so every upgraded player starts fresh cleanly!
  await purgeLegacySaves().catch(() => {})
  const current = await readPlayerData(PLAYER_KEY)
  if (!current) return null
  try {
    return decodeSave(current)
  } catch {
    return null
  }
}

export async function loadLegacyV7Backup(): Promise<{ at: number; version: number; raw: unknown } | null> {
  return null
}

export async function loadBackups() {
  return (await readPlayerData(BACKUP_KEY) ?? []) as SaveBackup[]
}

export async function clearPlayerSave() {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('runs', 'readwrite')
    const store = transaction.objectStore('runs')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    store.delete(PLAYER_KEY)
    store.delete(BACKUP_KEY)
    for (const key of LEGACY_KEYS) store.delete(key)
  })
}

function checkpoint(player: Player) {
  return [
    player.seed, player.daoArt, player.frontier, player.realm, player.attempts,
    player.battle?.run.phase, player.battle?.run.qi ?? 0, player.battle?.run.daoArtArmed ? 1 : 0,
    player.pending ? 'pending' : 'claimed', player.trialPassed, player.cultivation,
    player.pity, player.defeats, player.history.length, player.gear.join(), player.treasure ?? 'none', player.deck.join(),
    Object.entries(player.manualMastery ?? {}).map(([id, count]) => id + ':' + count).join(','),
    player.collection.map(card => [card.uid, card.level, card.stars, card.xp, Object.values(card.branches ?? {}).join('-')].join(':')).join(','),
    Object.entries(player.items).map(([id, count]) => id + ':' + count).join(',')
  ].join('|')
}

let writeQueue: Promise<void> = Promise.resolve()

async function commitPlayer(player: Player, preserveCurrent: boolean) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('runs', 'readwrite')
    const store = transaction.objectStore('runs')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    const current = store.get(PLAYER_KEY)
    current.onsuccess = () => {
      const previous = current.result as Player | undefined
      if (!previous || preserveCurrent || checkpoint(previous) !== checkpoint(player)) {
        const request = store.get(BACKUP_KEY)
        request.onsuccess = () => {
          const list = (request.result ?? []) as SaveBackup[]
          const snapshot = previous && preserveCurrent ? previous : player
          store.put([{ at: Date.now(), checkpoint: checkpoint(snapshot), player: snapshot }, ...list].slice(0, 3), BACKUP_KEY)
        }
      }
      store.put(player, PLAYER_KEY)
    }
  })
}

export function savePlayer(player: Player, preserveCurrent = false): Promise<void> {
  const task = writeQueue.then(() => commitPlayer(player, preserveCurrent))
  writeQueue = task.catch(() => {})
  return task
}
