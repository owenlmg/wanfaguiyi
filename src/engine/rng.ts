// Deterministic PRNG (Mulberry32) with fully serializable uint32 state.
// Guaranteed non-zero state and 100% replayable across engine, saves, and simulator.

export function hashSeed(seed: string | number): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    const u = Math.floor(Math.abs(seed)) >>> 0
    return u === 0 ? 0x9e3779b9 : u
  }
  const str = String(seed || 'wanfa-guiyi-v4')
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h === 0 ? 0x9e3779b9 : h
}

export class SeededRNG {
  private _state: number

  constructor(seed: string | number) {
    this._state = typeof seed === 'number' ? ((seed >>> 0) || 0x9e3779b9) : hashSeed(seed)
  }

  static fromState(state: number): SeededRNG {
    const rng = new SeededRNG(1)
    rng._state = (state >>> 0) || 0x9e3779b9
    return rng
  }

  get state(): number {
    return this._state >>> 0
  }

  setState(state: number): void {
    this._state = (state >>> 0) || 0x9e3779b9
  }

  clone(): SeededRNG {
    return SeededRNG.fromState(this._state)
  }

  /** Returns a deterministic float in [0, 1). */
  next(): number {
    this._state = (this._state + 0x6d2b79f5) >>> 0
    if (this._state === 0) this._state = 0x6d2b79f5
    let t = Math.imul(this._state ^ (this._state >>> 15), 1 | this._state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** Returns a deterministic integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    if (max <= min) return min
    return min + Math.floor(this.next() * (max - min + 1))
  }

  /** Returns true with probability p in [0, 1]. */
  chance(p: number): boolean {
    if (p <= 0) return false
    if (p >= 1) return true
    return this.next() < p
  }

  /** Picks one item uniformly from non-empty array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('SeededRNG.pick called on empty array')
    return items[Math.floor(this.next() * items.length)]
  }

  /** Returns a new Fisher-Yates shuffled copy of the array. */
  shuffle<T>(items: readonly T[]): T[] {
    const arr = items.slice()
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1))
      const tmp = arr[i]
      arr[i] = arr[j]
      arr[j] = tmp
    }
    return arr
  }

  /** Picks an item by non-negative weights. */
  pickWeighted<T>(items: readonly T[], weightOf: (item: T) => number): T {
    if (items.length === 0) throw new Error('SeededRNG.pickWeighted called on empty array')
    let total = 0
    for (const item of items) total += Math.max(0, weightOf(item))
    if (total <= 0) return items[0]
    let roll = this.next() * total
    for (const item of items) {
      roll -= Math.max(0, weightOf(item))
      if (roll <= 0) return item
    }
    return items[items.length - 1]
  }
}
