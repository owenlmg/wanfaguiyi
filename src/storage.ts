import type { Run } from './engine'
import { migratePlayer } from './campaign'
import type { Player } from './campaign'
import { migrateRun } from './migration'
import { emptyRecords, recordRun } from './records'
import type { Records } from './records'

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

export async function loadPlayer() {
  const db = await database()
  const read = (key: string) => new Promise<unknown>((resolve, reject) => {
    const request = db.transaction('runs').objectStore('runs').get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const current = await read('player-v3')
  const player = migratePlayer(current ?? await read('current'))
  if (player && !current) {
    const records = await loadRecords()
    if (BigInt(records.highest) > BigInt(player.peak)) player.peak = records.highest
    await savePlayer(player)
  }
  return player
}
export async function savePlayer(player: Player) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('runs', 'readwrite')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    transaction.objectStore('runs').put(player, 'player-v3')
  })
}
