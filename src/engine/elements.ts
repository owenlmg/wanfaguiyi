import { FIVE_ELEMENTS } from './types'
import type { CardElement, FiveElement, RareElement, ResonanceGroup } from './types'

// Generation cycle (相生): 金 -> 水 -> 木 -> 火 -> 土 -> 金
const GEN_NEXT: Record<FiveElement, FiveElement> = {
  金: '水',
  水: '木',
  木: '火',
  火: '土',
  土: '金',
}

// Counter cycle (相克): 金 -> 木 -> 土 -> 水 -> 火 -> 金
const COUNTER_NEXT: Record<FiveElement, FiveElement> = {
  金: '木',
  木: '土',
  土: '水',
  水: '火',
  火: '金',
}

export function isFiveElement(el: CardElement): el is FiveElement {
  return (FIVE_ELEMENTS as readonly string[]).includes(el)
}

export function isRareElement(el: CardElement): el is RareElement {
  return el === '雷' || el === '风' || el === '阴' || el === '阳' || el === '时'
}

export function generates(a: FiveElement, b: FiveElement, inverted = false): boolean {
  return inverted ? COUNTER_NEXT[a] === b : GEN_NEXT[a] === b
}

export function counters(a: FiveElement, b: FiveElement, inverted = false): boolean {
  return inverted ? GEN_NEXT[a] === b : COUNTER_NEXT[a] === b
}

/**
 * Element counter modifier on a card's raw base numerical values vs enemy element.
 * Counter enemy: +0.25 (+25%)
 * Countered by enemy: -0.20 (-20%)
 * Otherwise (same/unrelated/rare/neutral): 0
 */
export function getCounterModifier(
  cardEl: CardElement,
  enemyEl: FiveElement | '无',
  inverted = false,
  immuneNegative = false,
): number {
  if (!isFiveElement(cardEl) || enemyEl === '无') return 0
  if (counters(cardEl, enemyEl, inverted)) return 0.25
  if (counters(enemyEl, cardEl, inverted)) return immuneNegative ? 0 : -0.20
  return 0
}

export const SAME_ELEMENT_BONUS: Record<number, number> = {
  2: 0.2,
  3: 0.5,
  4: 0.9,
  5: 1.4,
}

export const GEN_CHAIN_BONUS: Record<number, number> = {
  2: 0.3,
  3: 0.7,
  4: 1.2,
  5: 2.0,
}

export function sameBonusForCount(n: number): number {
  if (n < 2) return 0
  if (n >= 5) return 1.4
  return SAME_ELEMENT_BONUS[n] ?? 0
}

export function genBonusForLength(n: number): number {
  if (n < 2) return 0
  if (n >= 5) return 2.0
  return GEN_CHAIN_BONUS[n] ?? 0
}

function sameNameForCount(n: number): string {
  if (n >= 5) return '五灵归宗'
  if (n === 4) return '四象同源'
  if (n === 3) return '归元'
  return '同源'
}

function genNameForLength(n: number): string {
  if (n >= 5) return '五行归一'
  if (n === 4) return '四行轮转'
  if (n === 3) return '连环相生'
  return '相生'
}

export interface ResonanceCardInput {
  uid: string
  cardId: string
  element: CardElement
  eligible: boolean // mirror cards only eligible with 乾坤镜地A
  isShangshan?: boolean // 上善若水
}

export interface ResonanceEvalOptions {
  inverted?: boolean          // 大道法则: 五行颠倒
  boundlessSame?: boolean     // 大道法则: 五行无界 (different 5-elements can form 同源)
  rareSpecialResonance?: boolean // 万法通玄经天C: 稀有属性参与特殊共鸣
  sameScaleBonus?: number     // additive % bonus to 同源共鸣 (e.g. 0.3 = +30%)
  genScaleBonus?: number      // additive % bonus to 相生共鸣
  allResScaleBonus?: number   // additive % bonus to all 五行共鸣
  metalSameScaleBonus?: number // 分光剑影天A/仙A 金属性同源共鸣额外加成
  woodFireGenScaleBonus?: number // 星火燎原圣B 木生火相生共鸣额外加成
  fireSameScaleBonus?: number // 星火燎原天A 火属性同源共鸣额外加成
  shangshanResScaleBonus?: number // 上善若水B线 本牌参与的共鸣收益+%
  globalResMultiplier?: number // e.g. 五行混沌 ×3, 天地同契 ×2, 五行灵果 ×2
  // 器修玄C / 天C (V4裁决): 每个已装备法宝与本轮同一普通属性至少2张辅助牌形成一次R+0.3（每轮最多一次）
  equippedTreasureCount?: number
  enableArtificerTreasureRes?: boolean
  artificerTreasureResScale?: number // +0.5 from 器修天C
}

export interface ResonanceEvalResult {
  groups: ResonanceGroup[]
  totalBaseR: number
  totalFinalR: number
  shangshanResolvedElement?: FiveElement
  hasFiveElementUnity: boolean // 五行归一
  hasGenChain3Plus: boolean
  hasSame3Plus: boolean
  participatingElements: FiveElement[]
}

/**
 * Exact partition solver for at most 8 eligible cards.
 * Each card can belong to at most ONE resonance group (strict V4 rule).
 * Finds the partition maximizing total base R bonus (ties broken deterministically).
 */
function solvePartitionForFixedElements(
  cards: readonly ResonanceCardInput[],
  opts: ResonanceEvalOptions,
): { groups: ResonanceGroup[]; totalBaseR: number; totalFinalR: number } {
  const inverted = Boolean(opts.inverted)
  const boundlessSame = Boolean(opts.boundlessSame)
  const fiveCards = cards.filter(c => c.eligible && isFiveElement(c.element))
  const rareCards = cards.filter(c => c.eligible && isRareElement(c.element))

  // Build candidate groups (bitmask over fiveCards indices)
  const n = fiveCards.length
  interface CandGroup {
    mask: number
    kind: 'same' | 'gen'
    name: string
    elements: FiveElement[]
    uids: string[]
    hasShangshan: boolean
    baseBonusR: number
    finalBonusR: number
  }
  const candidates: CandGroup[] = []

  const computeFinal = (
    kind: 'same' | 'gen',
    elements: FiveElement[],
    hasShangshan: boolean,
    baseR: number,
  ): number => {
    let scale = 1 + (opts.allResScaleBonus ?? 0)
    if (kind === 'same') {
      scale += opts.sameScaleBonus ?? 0
      if (elements.every(e => e === '金')) scale += opts.metalSameScaleBonus ?? 0
      if (elements.every(e => e === '火')) scale += opts.fireSameScaleBonus ?? 0
    } else {
      scale += opts.genScaleBonus ?? 0
      if (elements.includes('木') && elements.includes('火') && generates('木', '火', inverted)) {
        scale += opts.woodFireGenScaleBonus ?? 0
      }
    }
    if (hasShangshan) scale += opts.shangshanResScaleBonus ?? 0
    const mul = opts.globalResMultiplier ?? 1
    return baseR * Math.max(0, scale) * mul
  }

  // Enumerate all subsets of size >= 2 (max 2^8 = 256 subsets -> instantaneous!)
  const totalMasks = 1 << n
  for (let mask = 3; mask < totalMasks; mask++) {
    const idxs: number[] = []
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) idxs.push(i)
    }
    if (idxs.length < 2) continue
    const subCards = idxs.map(i => fiveCards[i])
    const els = subCards.map(c => c.element as FiveElement)
    const uids = subCards.map(c => c.uid)
    const hasShangshan = subCards.some(c => c.isShangshan)

    // 1. Check 同源 (all same element, or any ordinary elements if 五行无界)
    const allSame = els.every(e => e === els[0])
    if (allSame || boundlessSame) {
      const baseR = sameBonusForCount(idxs.length)
      candidates.push({
        mask,
        kind: 'same',
        name: sameNameForCount(idxs.length),
        elements: els,
        uids,
        hasShangshan,
        baseBonusR: baseR,
        finalBonusR: computeFinal('same', els, hasShangshan, baseR),
      })
    }

    // 2. Check 相生 (all distinct elements forming a consecutive generation chain, or all 5)
    if (idxs.length <= 5) {
      const unique = new Set(els)
      if (unique.size === idxs.length) {
        let isChain = false
        if (unique.size === 5) {
          isChain = true
        } else {
          // Check if there exists a start element in unique that chains through all elements
          for (const start of unique) {
            let cur: FiveElement = start
            let count = 1
            while (count < unique.size) {
              const nextEl = inverted ? COUNTER_NEXT[cur] : GEN_NEXT[cur]
              if (unique.has(nextEl)) {
                cur = nextEl
                count++
              } else {
                break
              }
            }
            if (count === unique.size) {
              isChain = true
              break
            }
          }
        }
        if (isChain) {
          const baseR = genBonusForLength(idxs.length)
          candidates.push({
            mask,
            kind: 'gen',
            name: genNameForLength(idxs.length),
            elements: els,
            uids,
            hasShangshan,
            baseBonusR: baseR,
            finalBonusR: computeFinal('gen', els, hasShangshan, baseR),
          })
        }
      }
    }
  }

  // Pick best candidate per exact mask (prefer higher finalBonusR, then higher baseBonusR, then 'gen' over 'same')
  const bestByMask = new Map<number, CandGroup>()
  for (const c of candidates) {
    const prev = bestByMask.get(c.mask)
    if (
      !prev ||
      c.finalBonusR > prev.finalBonusR + 1e-9 ||
      (Math.abs(c.finalBonusR - prev.finalBonusR) <= 1e-9 && c.baseBonusR > prev.baseBonusR + 1e-9)
    ) {
      bestByMask.set(c.mask, c)
    }
  }
  const uniqCands = Array.from(bestByMask.values())

  // Exact DP / DFS over disjoint masks
  let bestScore = -1
  let bestBase = -1
  let bestChosen: CandGroup[] = []

  const dfs = (startIdx: number, usedMask: number, curFinal: number, curBase: number, chosen: CandGroup[]) => {
    if (
      curFinal > bestScore + 1e-9 ||
      (Math.abs(curFinal - bestScore) <= 1e-9 && curBase > bestBase + 1e-9)
    ) {
      bestScore = curFinal
      bestBase = curBase
      bestChosen = chosen.slice()
    }
    for (let i = startIdx; i < uniqCands.length; i++) {
      const cand = uniqCands[i]
      if ((usedMask & cand.mask) !== 0) continue
      chosen.push(cand)
      dfs(i + 1, usedMask | cand.mask, curFinal + cand.finalBonusR, curBase + cand.baseBonusR, chosen)
      chosen.pop()
    }
  }
  dfs(0, 0, 0, 0, [])

  const groups: ResonanceGroup[] = bestChosen.map(g => ({
    kind: g.kind,
    name: g.name,
    elements: g.elements,
    cardUids: g.uids,
    baseBonusR: g.baseBonusR,
    finalBonusR: g.finalBonusR,
  }))

  // Special Rare Resonance (万法通玄经天C: 稀有属性参与特殊共鸣)
  if (opts.rareSpecialResonance && rareCards.length > 0 && cards.length >= 2) {
    const baseR = rareCards.length >= 2 ? 0.5 + 0.3 * (rareCards.length - 2) : 0.3
    const mul = opts.globalResMultiplier ?? 1
    const scale = 1 + (opts.allResScaleBonus ?? 0)
    groups.push({
      kind: 'rare',
      name: '万法异象',
      elements: rareCards.map(c => c.element),
      cardUids: rareCards.map(c => c.uid),
      baseBonusR: baseR,
      finalBonusR: baseR * scale * mul,
    })
  }

  // V4 Ruling: 器修玄C (card_04_1C) & 天C (card_04_3C)
  // 每个已装备法宝与本轮同一普通属性至少2张辅助牌形成一次R+0.3（每轮最多一次），天C只放大该共鸣增量+50%
  if (opts.enableArtificerTreasureRes && (opts.equippedTreasureCount ?? 0) > 0) {
    const countByEl: Partial<Record<FiveElement, number>> = {}
    for (const c of fiveCards) {
      const el = c.element as FiveElement
      countByEl[el] = (countByEl[el] ?? 0) + 1
    }
    const qualifyingEl = FIVE_ELEMENTS.find(el => (countByEl[el] ?? 0) >= 2)
    if (qualifyingEl) {
      const baseR = 0.3 // once per round per V4 ruling
      const scale = 1 + (opts.artificerTreasureResScale ?? 0)
      groups.push({
        kind: 'treasure_aux',
        name: '器法共鸣',
        elements: [qualifyingEl],
        cardUids: fiveCards.filter(c => c.element === qualifyingEl).slice(0, 2).map(c => c.uid),
        baseBonusR: baseR,
        finalBonusR: baseR * scale,
      })
    }
  }

  const totalBaseR = groups.reduce((s, g) => s + g.baseBonusR, 0)
  const totalFinalR = groups.reduce((s, g) => s + g.finalBonusR, 0)
  return { groups, totalBaseR, totalFinalR }
}

/**
 * Resolves resonances including 上善若水 optimal element auto-selection.
 * Spec rule (L20100): enumerate all 5 elements, pick the one maximizing base resonance;
 * tie-break: prefer 水, then 金/木/水/火/土 order.
 */
export function evaluateResonances(
  cards: readonly ResonanceCardInput[],
  opts: ResonanceEvalOptions = {},
): ResonanceEvalResult {
  const shangshanIdx = cards.findIndex(c => c.eligible && c.isShangshan)

  let bestSolved = solvePartitionForFixedElements(cards, opts)
  let resolvedEl: FiveElement | undefined = shangshanIdx >= 0 ? '水' : undefined

  if (shangshanIdx >= 0) {
    // Check 水 first for tie-breaking preference, then 金木火土
    const order: FiveElement[] = ['水', '金', '木', '火', '土']
    let bestBase = -1
    let bestFinal = -1
    for (const el of order) {
      const cloned = cards.map((c, idx) => (idx === shangshanIdx ? { ...c, element: el } : c))
      const solved = solvePartitionForFixedElements(cloned, opts)
      if (
        solved.totalBaseR > bestBase + 1e-9 ||
        (Math.abs(solved.totalBaseR - bestBase) <= 1e-9 && solved.totalFinalR > bestFinal + 1e-9)
      ) {
        bestBase = solved.totalBaseR
        bestFinal = solved.totalFinalR
        bestSolved = solved
        resolvedEl = el
      }
    }
  }

  const participatingSet = new Set<FiveElement>()
  for (const g of bestSolved.groups) {
    for (const el of g.elements) {
      if (isFiveElement(el)) participatingSet.add(el)
    }
  }

  const hasFiveElementUnity = bestSolved.groups.some(g => g.kind === 'gen' && g.name === '五行归一')
  const hasGenChain3Plus = bestSolved.groups.some(g => g.kind === 'gen' && g.elements.length >= 3)
  const hasSame3Plus = bestSolved.groups.some(g => g.kind === 'same' && g.elements.length >= 3)

  return {
    groups: bestSolved.groups,
    totalBaseR: bestSolved.totalBaseR,
    totalFinalR: bestSolved.totalFinalR,
    shangshanResolvedElement: resolvedEl,
    hasFiveElementUnity,
    hasGenChain3Plus,
    hasSame3Plus,
    participatingElements: Array.from(participatingSet),
  }
}
