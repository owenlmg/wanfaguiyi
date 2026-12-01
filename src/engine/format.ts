import { REALM_NAMES } from './types'
import type { RealmIndex } from './types'

const LAYER_CN = ['一层', '二层', '三层', '四层', '五层', '六层', '七层', '八层', '九层']

export function formatRealmLabel(realm: RealmIndex, layer: number, ascended = false, daoLevel = 0): string {
  if (ascended) return `飞升 · 大道Lv.${daoLevel}`
  const rName = REALM_NAMES[Math.max(0, Math.min(8, realm - 1))]
  const lName = LAYER_CN[Math.max(0, Math.min(8, layer - 1))]
  return `${rName}${lName}`
}

export function formatCompactNumber(val: number): string {
  if (!Number.isFinite(val)) return '0'
  const abs = Math.abs(val)
  const sign = val < 0 ? '-' : ''
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}兆`
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`
  if (abs >= 1e5) return `${sign}${(abs / 1e4).toFixed(1)}万`
  return `${sign}${Math.round(abs).toLocaleString('en-US')}`
}

export function formatExactNumber(val: number): string {
  if (!Number.isFinite(val)) return '0'
  return Math.round(val).toLocaleString('en-US')
}

export function assetUrl(p?: string): string {
  if (!p) return ''
  if (p.startsWith('http://') || p.startsWith('https://') || p.startsWith('data:')) return p
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
  const cleanBase = base.endsWith('/') ? base : `${base}/`
  const cleanPath = p.startsWith('/') ? p.slice(1) : p
  return `${cleanBase}${cleanPath}`
}
