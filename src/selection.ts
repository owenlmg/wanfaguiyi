import { calculate } from './engine'
import type { Run } from './engine'

export function combinations(hand: readonly number[]): number[][] {
  const choices: number[][] = [[]]
  for (let i = 0; i < hand.length; i++) {
    choices.push([hand[i]])
    for (let j = i + 1; j < hand.length; j++) {
      choices.push([hand[i], hand[j]])
      for (let k = j + 1; k < hand.length; k++) choices.push([hand[i], hand[j], hand[k]])
    }
  }
  return choices
}

/** Stable tie-break: prefer fewer cards, then the earliest combination in hand order. */
export function bestSelection(run: Run) {
  let selected: number[] = []
  let damage = -1n
  for (const choice of combinations(run.hand)) {
    const candidate = BigInt(calculate({ ...run, selected: choice }, false).damage)
    if (candidate > damage || candidate === damage && choice.length < selected.length) {
      selected = choice
      damage = candidate
    }
  }
  return { selected, result: calculate({ ...run, selected }, false) }
}
