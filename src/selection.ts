import { calculate } from './engine'
import type { Run } from './engine'

/** Enumerate all legal card selections up to maxCards (supports 1..5). */
export function combinations(hand: readonly number[], maxCards = 3, includeZero = true): number[][] {
  const limit = Math.max(0, Math.min(maxCards, hand.length))
  const choices: number[][] = includeZero ? [[]] : []
  function walk(start: number, current: number[]) {
    if (current.length >= limit) return
    for (let i = start; i < hand.length; i++) {
      const next = [...current, hand[i]]
      choices.push(next)
      walk(i + 1, next)
    }
  }
  walk(0, [])
  return choices
}

/** Stable tie-break: prefer fewer cards, then earliest combination in hand order. */
export function bestSelection(run: Run) {
  const maxPlay = run.rules?.maxPlayCards ?? 3
  const allowZero = run.rules?.allowZeroCards ?? true
  const list = combinations(run.hand, maxPlay, allowZero || run.hand.length === 0)
  let selected: number[] = list[0] ?? []
  let damage = -1n
  for (const choice of list) {
    const candidate = BigInt(calculate({ ...run, selected: choice }, false).damage)
    if (candidate > damage || (candidate === damage && choice.length < selected.length)) {
      selected = choice
      damage = candidate
    }
  }
  return { selected, result: calculate({ ...run, selected }, false) }
}
