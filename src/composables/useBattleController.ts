import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { calculate, canRedraw, canStrike, daoArtById, effectiveTurnLimits, playSlotCostFor, redraw, rulesForRun, selectedSlotCount, toggle, toggleDaoArt, validateStrike } from '../engine'
import type { Encounter, Result, Run, ScoreStep } from '../engine'
import { beginBattle, beginTrial, strikePlayer } from '../campaign'
import type { Player, VictorySummary } from '../campaign'
import { formatMultiplier, formatScoreGain } from '../combat-ui'
import { audioManager, playSettlementSound, playSound, stopSettlementSounds } from '../sound'

export type BoardSnapshot = Pick<
  Run,
  'hand' | 'selected' | 'damage' | 'draw' | 'discard' | 'banished' | 'shuffles' |
  'activeBacklashes' | 'curseStacks' | 'banishedCursesCount' | 'lastCurseNotice' |
  'cardStatuses' | 'corruptionBudget' | 'corruptionsApplied' | 'corruptionShields' |
  'lastCorruptedUids' | 'lastCorruptionNotice' | 'activeBoons'
>

export type SettlementCategory = 'gear' | 'aux' | 'element' | 'resonance' | 'ward' | 'special' | 'dao'

export type SettlementEntry = {
  index: number
  category: SettlementCategory
  categoryLabel: string
  label: string
  detail: string
  stat: 'p' | 'm' | 'r' | 'damage' | 'pierce' | 'ward'
  cue?: ScoreStep['cue']
  sources: string[]
  p: string
  m: string
  r: string
  runningDamage: string
}

export type SettlementState = {
  mode: 'full' | 'fast'
  phase: 'calculating' | 'holding'
  p: string
  m: string
  r: string
  displayDamage: string
  cut: number
  finalP: string
  finalM: string
  finalR: string
  finalDamage: string
  finalRevealed: boolean
  skipped: boolean
  activeIndex: number
  entries: SettlementEntry[]
  hitIntensity: 'normal' | 'heavy' | 'overwhelming'
  killed: boolean
  isNewRecord: boolean
  previousPeak: string
  tick: number
}

export const hitPresentation = {
  normal: { duration: 1150, rays: 6 },
  heavy: { duration: 1450, rays: 12 },
  overwhelming: { duration: 1750, rays: 18 }
}

export function shortNumber(value: string | undefined) {
  if (!value) return '—'
  const whole = value.split('.')[0]
  return whole.length > 7 ? whole[0] + '.' + whole.slice(1, 3) + 'e' + (whole.length - 1) : value
}

function classifyStep(step: ScoreStep): { category: SettlementCategory; categoryLabel: string } {
  if (step.cue === 'ward') {
    if (step.label.startsWith('反噬') || step.label.includes('跨轮反噬') || step.label.includes('反噬')) return { category: 'ward', categoryLabel: '反噬代价' }
    if (step.label.startsWith('滞手') || step.label.startsWith('劫煞')) return { category: 'ward', categoryLabel: '滞手负效' }
    return step.label.includes('五行')
      ? { category: 'element', categoryLabel: '五行受克' }
      : { category: 'ward', categoryLabel: '敌方护体' }
  }
  if (step.cue === 'resonance') {
    return step.label.includes('五行') || step.label.includes('异灵根')
      ? { category: 'element', categoryLabel: '属性生克' }
      : { category: 'resonance', categoryLabel: '共鸣' }
  }
  if (step.cue === 'dao') return { category: 'dao', categoryLabel: '本命道技' }
  if (step.cue === 'expose') return { category: 'special', categoryLabel: '破绽易伤' }
  if (step.sources?.some(s => s.startsWith('g:'))) return { category: 'gear', categoryLabel: '固定装备' }
  if (step.sources?.some(s => s.startsWith('a:'))) return { category: 'aux', categoryLabel: '辅助手牌' }
  return { category: 'special', categoryLabel: '特殊效果' }
}

function parseDecimalToScaled(value: string): bigint {
  const clean = value.replace(/[^0-9.]/g, '')
  if (!clean) return 10000n
  const [whole = '0', frac = ''] = clean.split('.')
  return BigInt(whole || '0') * 10000n + BigInt(frac.padEnd(4, '0').slice(0, 4))
}

function estimateRunningDamage(pStr: string, mStr: string, rStr: string, cut: number, wardApplied: boolean): string {
  try {
    const p = BigInt((pStr || '0').split('.')[0] || '0')
    const m = parseDecimalToScaled(mStr || '1')
    let r = parseDecimalToScaled(rStr || '1')
    if (wardApplied && cut > 0) r = r * BigInt(100 - cut) / 100n
    return String(p * m * r / 100000000n)
  } catch {
    return '0'
  }
}

export function buildSettlementEntries(steps: ScoreStep[], initialM: string, cut: number): SettlementEntry[] {
  let curP = '0'
  let curM = initialM
  let curR = '1.00'
  let wardApplied = false
  let curDamage = '0'
  return steps.map((step, index) => {
    const { category, categoryLabel } = classifyStep(step)
    let detail = ''
    let stat: SettlementEntry['stat'] = 'p'

    if (step.field === 'p') {
      const gain = formatScoreGain('p', curP, String(step.value))
      curP = String(step.value)
      detail = gain ? '威力 ' + gain : '威力 → ' + shortNumber(curP)
      stat = step.cue === 'ward' ? 'ward' : 'p'
      curDamage = estimateRunningDamage(curP, curM, curR, cut, wardApplied)
    } else if (step.field === 'm') {
      const gain = formatScoreGain('m', curM, String(step.value))
      curM = String(step.value)
      detail = gain ? '倍率 ' + gain : '倍率 ×' + formatMultiplier(curM)
      stat = step.cue === 'ward' ? 'ward' : 'm'
      curDamage = estimateRunningDamage(curP, curM, curR, cut, wardApplied)
    } else if (step.field === 'r') {
      if (step.cue === 'ward' && step.label.startsWith('劫煞')) {
        const prev = Number(curR) || 1
        const next = Number(step.value) || prev
        const ratio = prev > 0 ? next / prev : next
        curR = String(step.value)
        detail = `共鸣 ×${ratio.toFixed(2).replace(/\.?0+$/, '')}`
        stat = 'ward'
      } else if (step.cue === 'ward') {
        wardApplied = true
        detail = cut > 0 ? `敌方减伤 ${cut}%` : '护体触发'
        stat = 'ward'
      } else {
        const prev = Number(curR) || 1
        const next = Number(step.value) || prev
        const ratio = prev > 0 ? next / prev : next
        curR = String(step.value)
        detail = ratio > 1.001 ? `共鸣 ×${ratio.toFixed(2).replace(/\.?0+$/, '')}` : `共鸣 → ×${formatMultiplier(curR)}`
        stat = 'r'
      }
      curDamage = estimateRunningDamage(curP, curM, curR, cut, wardApplied)
    } else if (step.field === 'pierce') {
      detail = `破障 → ${step.value}%`
      stat = 'pierce'
    } else if (step.field === 'damage') {
      curDamage = String(step.value)
      detail = step.cue === 'ward'
        ? (step.label.startsWith('劫煞') ? `劫煞折损 → ${shortNumber(curDamage)}` : '受克减伤 -12%')
        : `伤害 → ${shortNumber(curDamage)}`
      stat = step.cue === 'ward' ? 'ward' : 'damage'
    } else if (step.field === 'draw') {
      detail = `补牌 +${step.value}`
      stat = 'p'
    } else {
      detail = `威力成长 +${step.value}`
      stat = 'p'
    }

    return {
      index,
      category,
      categoryLabel,
      label: step.label,
      detail,
      stat,
      cue: step.cue,
      sources: step.sources ?? [],
      p: curP,
      m: curM,
      r: curR,
      runningDamage: curDamage
    }
  })
}

function computeIntensity(damageStr: string, targetStr: string): 'normal' | 'heavy' | 'overwhelming' {
  const damage = BigInt(damageStr || '0')
  const target = BigInt(targetStr || '1')
  if (damage >= target) return 'overwhelming'
  if (damage * 5n >= target * 3n) return 'heavy'
  return 'normal'
}

export function useBattleController(options: {
  player: Ref<Player | null>
  run: ComputedRef<Run | null>
  board: ComputedRef<Run>
  enemy: ComputedRef<Encounter>
  tab: Ref<string>
  battleTable: Ref<HTMLElement | undefined>
}) {
  const { player, run, board, enemy, tab, battleTable } = options

  const beforeStrike = ref<BoardSnapshot | null>(null)
  const hpDeducted = ref(false)
  const standaloneDamageVisible = ref(false)
  const settlement = ref<SettlementState | null>(null)
  const effectVisible = ref(false)
  const effectKey = ref(0)
  const deal = ref(0)
  const handPage = ref(0)
  const ceremony = ref<VictorySummary | null>(null)
  const victoryPending = ref(false)
  const bossIntro = ref(false)
  const opening = ref<'waiting' | 'deal' | null>(null)
  const openingDeal = ref<number | null>(null)
  const isOpeningHand = computed(() => openingDeal.value === deal.value)
  const openingDealt = ref(new Set<number>())
  const openingHits = ref(new Set<number>())
  const openingFlyingUid = ref<number | null>(null)
  const openingBoltUid = ref<number | null>(null)
  const openingCardMs = 265
  const concealOpeningCorruption = computed(() =>
    (run.value?.lastCorruptedUids ?? []).some(isOpeningCorruptionHidden))
  const hitDuration = ref(0)
  const scoreIndex = ref(0)
  const daoBurst = ref<{ name: string; tag: string; key: number } | null>(null)
  const score = ref({
    damage: '',
    p: '0',
    m: '1.00',
    r: '1.00',
    gain: undefined as string | undefined,
    field: '',
    label: '',
    sources: [] as string[],
    cue: undefined as ScoreStep['cue'],
    cut: 0
  })

  type PendingStrike = {
    result: Result | null
    summary: VictorySummary | null
    killed: boolean
    lost: boolean
    intensity: 'normal' | 'heavy' | 'overwhelming'
    impactPlayed: boolean
    completed: boolean
  }

  let activeStrike: PendingStrike | null = null
  let effectTimer: ReturnType<typeof setTimeout> | undefined
  let scoreTimer: ReturnType<typeof setTimeout> | undefined
  let killTimer: ReturnType<typeof setTimeout> | undefined
  let daoBurstTimer: ReturnType<typeof setTimeout> | undefined
  let openingTimer: ReturnType<typeof setTimeout> | undefined
  let daoBurstKey = 0

  const phase = computed(() => beforeStrike.value ? 'battle' : run.value?.phase ?? 'start')
  const visibleBoard = computed(() => beforeStrike.value ?? board.value)
  const preview = computed(() => phase.value === 'battle' && !beforeStrike.value && run.value ? calculate(run.value) : null)
  const result = computed(() => beforeStrike.value ? null : run.value?.last ?? null)
  const hand = computed(() => visibleBoard.value.hand.map(uid => board.value.deck.find(card => card.uid === uid)!))
  const handPages = computed(() => 1)
  const shownHand = computed(() => hand.value)

  const hitIntensity = computed(() => {
    const damage = BigInt(result.value?.damage ?? 0)
    const target = BigInt(enemy.value.target)
    if (damage >= target) return 'overwhelming' as const
    if (damage * 5n >= target * 3n) return 'heavy' as const
    return 'normal' as const
  })

  watch(deal, () => { handPage.value = 0 }, { flush: 'post' })

  // If user switches tab away from battle during settlement, complete visual lock cleanly without losing committed state.
  watch(tab, nextTab => {
    if (nextTab !== 'battle') finishOpening()
    if (nextTab !== 'battle' && activeStrike && !activeStrike.completed) {
      finishSettlement(true)
    }
  })

  // Play a dedicated ready chime when Qi crosses from <cost to >=cost (respecting BattleRules).
  watch(() => run.value?.qi ?? 0, (nextQi, prevQi) => {
    if (!run.value || run.value.phase !== 'battle') return
    const rules = rulesForRun(run.value)
    if (!rules.allowSkill) return
    const cost = rules.skillEnergyMax
    if (prevQi !== undefined && prevQi < cost && nextQi >= cost) {
      playSound('dao-ready')
    }
  })

  // Subtle audio cue when enemy applies fresh corruption status(es) to hand cards.
  watch(() => (run.value?.lastCorruptedUids ?? []).join(','), (nextKey, prevKey) => {
    if (!run.value || run.value.phase !== 'battle') return
    if (!opening.value && nextKey && nextKey !== prevKey) {
      playSound('ward')
    }
  })

  function finishOpening() {
    clearTimeout(openingTimer)
    opening.value = null
    openingDealt.value.clear()
    openingHits.value.clear()
    openingFlyingUid.value = null
    openingBoltUid.value = null
  }

  function isOpeningCorruptionHidden(uid: number) {
    return opening.value !== null && !openingHits.value.has(uid)
  }

  function showOpeningImpact(uid: number) {
    if (openingBoltUid.value !== uid || openingHits.value.has(uid)) return
    openingHits.value.add(uid)
    playSound('ward')
  }

  function startOpeningDeal() {
    if (opening.value !== 'waiting' || !run.value) return
    const order = [...run.value.hand]
    const corrupted = new Set(run.value.lastCorruptedUids ?? [])
    const launchMs = 90
    opening.value = 'deal'
    playSound('draw')

    function dealNext(index: number) {
      if (index >= order.length) {
        finishOpening()
        return
      }
      const uid = order[index]
      openingBoltUid.value = null
      openingFlyingUid.value = uid
      openingDealt.value.add(uid)
      if (!corrupted.has(uid)) {
        openingTimer = setTimeout(() => dealNext(index + 1), openingCardMs)
        return
      }
      openingTimer = setTimeout(() => {
        openingBoltUid.value = uid
        openingTimer = setTimeout(() => {
          showOpeningImpact(uid)
          dealNext(index + 1)
        }, openingCardMs - launchMs)
      }, launchMs)
    }
    dealNext(0)
  }

  function finishBossIntro() {
    bossIntro.value = false
    startOpeningDeal()
  }

  function triggerDaoBurst(name: string, tag: string) {
    clearTimeout(daoBurstTimer)
    daoBurst.value = { name, tag, key: ++daoBurstKey }
    const fast = audioManager.settings.fast || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    daoBurstTimer = setTimeout(() => { daoBurst.value = null }, fast ? 360 : 880)
  }

  function clearAnimations() {
    finishOpening()
    clearTimeout(scoreTimer)
    clearTimeout(effectTimer)
    clearTimeout(killTimer)
    clearTimeout(daoBurstTimer)
    stopSettlementSounds()
    activeStrike = null
    beforeStrike.value = null
    hpDeducted.value = false
    standaloneDamageVisible.value = false
    settlement.value = null
    ceremony.value = null
    victoryPending.value = false
    bossIntro.value = false
    effectVisible.value = false
    daoBurst.value = null
  }

  onBeforeUnmount(clearAnimations)

  function entered() {
    finishOpening()
    clearTimeout(effectTimer)
    clearTimeout(scoreTimer)
    clearTimeout(killTimer)
    clearTimeout(daoBurstTimer)
    stopSettlementSounds()
    activeStrike = null
    beforeStrike.value = null
    hpDeducted.value = false
    standaloneDamageVisible.value = false
    settlement.value = null
    effectVisible.value = false
    daoBurst.value = null
    if (battleTable.value) battleTable.value.scrollTop = 0
    deal.value++
    tab.value = 'battle'
    bossIntro.value = enemy.value.boss
    if (!bossIntro.value) playSound('start')
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!audioManager.settings.fast && !reduced) {
      openingDeal.value = deal.value
      opening.value = 'waiting'
      if (!bossIntro.value) startOpeningDeal()
    }
  }

  function enter(stage?: number) {
    if (!player.value || !beginBattle(player.value, stage)) return false
    entered()
    return true
  }

  function trial() {
    if (player.value && beginTrial(player.value)) entered()
  }

  const turnLimits = computed(() => run.value ? effectiveTurnLimits(run.value) : null)
  const strikeValidation = computed(() => run.value ? validateStrike(run.value) : { ok: false, qiCost: 0, redrawCost: 0, extraAttackCost: 0 })

  function chooseCard(uid: number): 'selected' | 'deselected' | 'limit' | 'ignored' {
    if (!run.value || opening.value || beforeStrike.value || settlement.value) return 'ignored'
    effectVisible.value = false
    const limits = effectiveTurnLimits(run.value)
    const wasSelected = run.value.selected.includes(uid)
    if (!wasSelected && selectedSlotCount(run.value) + playSlotCostFor(run.value, uid) > limits.maxPlayCards) {
      playSound('inspect')
      return 'limit'
    }
    toggle(run.value, uid)
    if (wasSelected) {
      playSound('release')
      return 'deselected'
    }
    if (run.value.selected.includes(uid)) {
      playSound('select')
      return 'selected'
    }
    return 'ignored'
  }

  function replaceCards() {
    if (!run.value || opening.value || beforeStrike.value || settlement.value || !canRedraw(run.value)) return
    effectVisible.value = false
    redraw(run.value)
    playSound('draw')
  }

  function activateDaoArt() {
    if (!run.value || opening.value || beforeStrike.value || settlement.value || !run.value.daoArt) return
    const rules = rulesForRun(run.value)
    if (!rules.allowSkill) return
    const art = daoArtById[run.value.daoArt]
    const wasArmed = Boolean(run.value.daoArtArmed)
    if (!toggleDaoArt(run.value)) return
    effectVisible.value = false
    if (wasArmed) {
      playSound('release')
    } else {
      playSound('dao')
      triggerDaoBurst(art.name, art.tag)
    }
  }

  function triggerEnemyImpact(pending: PendingStrike, showFloatingNumber: boolean) {
    const reducedMotion = audioManager.settings.fast || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    hpDeducted.value = true
    pending.impactPlayed = true
    effectKey.value++
    effectVisible.value = true
    standaloneDamageVisible.value = showFloatingNumber
    playSound(pending.intensity === 'normal' ? 'impact' : pending.intensity === 'heavy' ? 'surge' : 'cataclysm')
    if (pending.killed) {
      killTimer = setTimeout(() => playSound('kill'), reducedMotion ? 60 : 140)
    }
    hitDuration.value = reducedMotion
      ? (pending.killed ? 720 : 620)
      : (pending.killed ? 1250 : hitPresentation[pending.intensity].duration)
    clearTimeout(effectTimer)
    effectTimer = setTimeout(() => {
      effectVisible.value = false
      standaloneDamageVisible.value = false
      if (showFloatingNumber) {
        if (pending.summary) ceremony.value = pending.summary
        victoryPending.value = false
      }
    }, hitDuration.value)
  }

  // Single idempotent completion funnel shared by full playback, fast playback, off mode, skip, and close.
  // Engine state has ALREADY been atomically committed once in strike(); this NEVER touches combat data.
  function finishSettlement(silent = false) {
    const pending = activeStrike
    if (!pending || pending.completed) return
    pending.completed = true
    clearTimeout(scoreTimer)
    clearTimeout(killTimer)
    stopSettlementSounds()

    settlement.value = null
    beforeStrike.value = null
    hpDeducted.value = false
    score.value.sources = []
    deal.value++

    if (silent) {
      effectVisible.value = false
      standaloneDamageVisible.value = false
      victoryPending.value = false
      if (pending.summary) ceremony.value = pending.summary
      return
    }

    // In full/fast mode, HP deduction & enemy hit VFX ALREADY played when score calculation finished!
    // Do NOT show a duplicate standalone damage number after the popup closes.
    if (pending.impactPlayed) {
      standaloneDamageVisible.value = false
      if (pending.lost) playSound('loss')
      if (pending.summary) {
        victoryPending.value = true
        clearTimeout(effectTimer)
        effectTimer = setTimeout(() => {
          effectVisible.value = false
          ceremony.value = pending.summary
          victoryPending.value = false
        }, 180)
      }
      return
    }

    // Mode 'off' (no settlement popup was shown): directly apply hit VFX + brief standalone readout.
    if (pending.lost) playSound('loss')
    victoryPending.value = Boolean(pending.summary)
    triggerEnemyImpact(pending, true)
  }

  function enterHoldPhase(holdMs: number) {
    const modal = settlement.value
    if (!modal || modal.phase === 'holding') return
    clearTimeout(scoreTimer)
    stopSettlementSounds()
    modal.phase = 'holding'
    modal.p = modal.finalP
    modal.m = modal.finalM
    modal.r = modal.finalR
    modal.displayDamage = modal.finalDamage
    modal.activeIndex = modal.entries.length - 1
    modal.finalRevealed = true
    score.value.sources = []
    // Score calculation is done: immediately deduct enemy HP and fire impact VFX on the enemy banner!
    if (activeStrike && !activeStrike.impactPlayed) {
      triggerEnemyImpact(activeStrike, false)
    } else {
      playSound(modal.hitIntensity === 'overwhelming' ? 'cataclysm' : modal.hitIntensity === 'heavy' ? 'surge' : 'impact')
    }
    if (modal.isNewRecord) playSound('rare')
    scoreTimer = setTimeout(() => finishSettlement(false), holdMs)
  }

  function skipSettlement() {
    const modal = settlement.value
    if (!modal || modal.phase === 'holding') return
    modal.skipped = true
    const holdMs = modal.mode === 'fast' ? 1500 : 3000
    enterHoldPhase(holdMs)
  }

  function closeSettlement() {
    clearTimeout(scoreTimer)
    stopSettlementSounds()
    if (activeStrike && !activeStrike.impactPlayed) {
      triggerEnemyImpact(activeStrike, false)
    }
    finishSettlement(false)
  }

  function strike() {
    const state = run.value
    if (!player.value || !state || opening.value || ceremony.value || bossIntro.value || beforeStrike.value || settlement.value || !canStrike(state)) return
    const releasingDao = Boolean(state.daoArtArmed && state.daoArt)
    const art = state.daoArt ? daoArtById[state.daoArt] : undefined
    const targetBefore = enemy.value.target
    const previousPeak = BigInt(player.value.peak || '0')

    hpDeducted.value = false
    standaloneDamageVisible.value = false
    beforeStrike.value = {
      hand: [...state.hand],
      selected: [...state.selected],
      damage: state.damage,
      draw: [...state.draw],
      discard: [...state.discard],
      banished: [...(state.banished ?? [])],
      shuffles: state.shuffles,
      activeBacklashes: state.activeBacklashes ? state.activeBacklashes.map(b => ({ ...b })) : [],
      curseStacks: state.curseStacks ? { ...state.curseStacks } : {},
      banishedCursesCount: state.banishedCursesCount ?? 0,
      lastCurseNotice: state.lastCurseNotice,
      cardStatuses: state.cardStatuses ? Object.fromEntries(Object.entries(state.cardStatuses).map(([k, v]) => [k, { ...v }])) : {},
      corruptionBudget: state.corruptionBudget,
      corruptionsApplied: state.corruptionsApplied,
      corruptionShields: state.corruptionShields,
      lastCorruptedUids: [...(state.lastCorruptedUids ?? [])],
      lastCorruptionNotice: state.lastCorruptionNotice,
      activeBoons: state.activeBoons ? state.activeBoons.map(b => ({ ...b })) : []
    }

    const baseMultiplier = 100n + BigInt(state.expedition?.bonusM ?? '0')
    const initialMultiplier = baseMultiplier / 100n + '.' + String(baseMultiplier % 100n).padStart(2, '0')
    score.value = {
      damage: '',
      p: '0',
      m: initialMultiplier,
      r: '1.00',
      gain: undefined,
      field: '',
      label: '',
      sources: [],
      cue: undefined,
      cut: 0
    }
    scoreIndex.value = 0
    clearTimeout(effectTimer)
    clearTimeout(scoreTimer)
    clearTimeout(killTimer)
    effectVisible.value = false

    if (releasingDao && art) {
      playSound('dao')
      triggerDaoBurst(art.name, art.tag)
    }
    playSound('strike')

    // Single authoritative engine mutation — runs ONCE regardless of settlement mode / skip / close.
    const summary = strikePlayer(player.value) ?? null
    const settledResult = state.last ?? null
    const postPhase = String(state.phase)
    const killed = postPhase === 'reward'
    const lost = postPhase === 'lost'
    const intensity = computeIntensity(settledResult?.damage ?? '0', targetBefore)

    activeStrike = {
      result: settledResult,
      summary,
      killed,
      lost,
      intensity,
      impactPlayed: false,
      completed: false
    }

    const mode = audioManager.settings.settlementMode
    const steps: ScoreStep[] = settledResult?.scoreSteps ?? []
    const cut = settledResult?.cut ?? 0
    const entries = buildSettlementEntries(steps, initialMultiplier, cut)
    const finalP = settledResult?.p ?? '0'
    const finalM = settledResult?.m ?? initialMultiplier
    const finalR = settledResult?.rawR ?? settledResult?.r ?? '1.00'
    const finalDamage = settledResult?.damage ?? '0'
    const isNewRecord = BigInt(finalDamage || '0') > previousPeak && BigInt(finalDamage || '0') > 0n

    // Mode 3: Off — skip settlement modal completely, go directly to hit + background HP retreat.
    if (mode === 'off') {
      finishSettlement(false)
      return
    }

    // Mode 2: Fast — ~0.5s dynamic on-board sweep + ~1.5s static result hold.
    if (mode === 'fast') {
      settlement.value = {
        mode: 'fast',
        phase: 'calculating',
        p: '0',
        m: initialMultiplier,
        r: '1.00',
        displayDamage: '0',
        cut,
        finalP,
        finalM,
        finalR,
        finalDamage,
        finalRevealed: false,
        skipped: false,
        activeIndex: -1,
        entries,
        hitIntensity: intensity,
        killed,
        isNewRecord,
        previousPeak: String(previousPeak),
        tick: 0
      }
      const pIdx = entries.reduce((acc, e, i) => (e.stat === 'p' ? i : acc), -1)
      const mIdx = entries.reduce((acc, e, i) => (e.stat === 'm' ? i : acc), pIdx)
      const stages: { delay: number; run: () => void }[] = [
        {
          delay: 150,
          run: () => {
            if (!settlement.value || settlement.value.phase === 'holding') return
            settlement.value.p = finalP
            settlement.value.displayDamage = pIdx >= 0 ? entries[pIdx].runningDamage : finalP
            settlement.value.activeIndex = Math.max(settlement.value.activeIndex, pIdx)
            settlement.value.tick++
            score.value.sources = entries.filter(e => e.stat === 'p').flatMap(e => e.sources)
            playSettlementSound('power', 0)
          }
        },
        {
          delay: 170,
          run: () => {
            if (!settlement.value || settlement.value.phase === 'holding') return
            settlement.value.m = finalM
            settlement.value.displayDamage = mIdx >= 0 ? entries[mIdx].runningDamage : settlement.value.displayDamage
            settlement.value.activeIndex = Math.max(settlement.value.activeIndex, mIdx)
            settlement.value.tick++
            score.value.sources = entries.filter(e => e.stat === 'm').flatMap(e => e.sources)
            playSettlementSound('mult', 2)
          }
        },
        {
          delay: 170,
          run: () => {
            if (!settlement.value || settlement.value.phase === 'holding') return
            settlement.value.r = finalR
            settlement.value.displayDamage = finalDamage
            settlement.value.activeIndex = entries.length - 1
            settlement.value.tick++
            if (entries.some(e => e.cue === 'resonance')) playSettlementSound('resonance', 0)
            else if (entries.some(e => e.cue === 'ward')) playSettlementSound('ward', 0)
            enterHoldPhase(1500)
          }
        }
      ]
      let cursor = 0
      const runStage = () => {
        const stage = stages[cursor++]
        if (!stage) return
        scoreTimer = setTimeout(() => {
          stage.run()
          if (cursor < stages.length && settlement.value && settlement.value.phase === 'calculating') runStage()
        }, stage.delay)
      }
      runStage()
      return
    }

    // Mode 1: Full — snappy 1.5-2.0s on-board card-by-card calculation + 2.6s static final result hold.
    settlement.value = {
      mode: 'full',
      phase: 'calculating',
      p: '0',
      m: initialMultiplier,
      r: '1.00',
      displayDamage: '0',
      cut,
      finalP,
      finalM,
      finalR,
      finalDamage,
      finalRevealed: false,
      skipped: false,
      activeIndex: -1,
      entries,
      hitIntensity: intensity,
      killed,
      isNewRecord,
      previousPeak: String(previousPeak),
      tick: 0
    }

    const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isImportant = (e: SettlementEntry | undefined) =>
      Boolean(e && (e.cue === 'resonance' || e.cue === 'ward' || e.cue === 'dao' || e.cue === 'expose'))
    const totalWeight = entries.reduce((sum, e) => sum + (isImportant(e) ? 1.35 : 1), 0) || 1
    // Phase 1 dynamic on-board calculation: 1.6s ~ 2.2s; Phase 2 result hold: 2.6s.
    const desiredCalcMs = reducedMotion
      ? 420
      : Math.max(1600, Math.min(2200, Math.round(totalWeight * 175)))
    const unitBeat = desiredCalcMs / totalWeight
    let multStepCount = 0
    let powerStepCount = 0

    const tick = () => {
      const modal = settlement.value
      if (!modal || modal.phase === 'holding') return
      const idx = scoreIndex.value
      const entry = entries[idx]
      const rawStep = steps[idx]

      if (!entry || !rawStep) {
        enterHoldPhase(reducedMotion ? 1400 : 2600)
        return
      }

      // Sync card highlight + floating gain popups directly on the main battle board!
      score.value.gain = rawStep.field === 'p' || rawStep.field === 'm'
        ? formatScoreGain(rawStep.field, score.value[rawStep.field], String(rawStep.value))
        : undefined
      if (rawStep.field === 'damage') score.value.damage = String(rawStep.value)
      if (rawStep.field === 'p') score.value.p = String(rawStep.value)
      if (rawStep.field === 'm' || (rawStep.field === 'r' && rawStep.cue !== 'ward')) score.value[rawStep.field] = String(rawStep.value)
      if (rawStep.cue === 'ward') score.value.cut = cut
      score.value.cue = rawStep.cue
      score.value.field = rawStep.field
      score.value.label = rawStep.label
      score.value.sources = rawStep.sources ?? []

      // Update live soaring P, M, R & running damage total!
      modal.p = entry.p
      modal.m = entry.m
      modal.r = entry.r
      modal.displayDamage = entry.runningDamage
      modal.activeIndex = idx
      modal.tick++

      // Distinct audio per phase
      if (rawStep.cue === 'resonance') playSettlementSound('resonance', idx)
      else if (rawStep.cue === 'ward') playSettlementSound('ward', idx)
      else if (rawStep.cue === 'dao' || rawStep.cue === 'expose') playSettlementSound('dao', idx)
      else if (rawStep.field === 'm') playSettlementSound('mult', multStepCount++)
      else playSettlementSound('power', powerStepCount++)

      const stepDelay = Math.round(unitBeat * (isImportant(entry) ? 1.35 : 1))
      scoreIndex.value++
      scoreTimer = setTimeout(tick, Math.max(reducedMotion ? 45 : 75, Math.min(310, stepDelay)))
    }

    scoreTimer = setTimeout(tick, reducedMotion ? 50 : 90)
  }

  function scoringDisplay(key: string): { text: string; stat: string } | undefined {
    if (!beforeStrike.value || !score.value.sources.includes(key)) return undefined
    if (score.value.cue === 'ward' && score.value.label.startsWith('劫煞')) {
      if (score.value.field === 'p') return { text: score.value.gain ? 'P ' + score.value.gain : '威力削弱', stat: 'ward' }
      if (score.value.field === 'm') return { text: score.value.gain ? 'M ' + score.value.gain : '倍率削弱', stat: 'ward' }
      if (score.value.field === 'r') return { text: '共鸣削弱', stat: 'ward' }
      if (score.value.field === 'damage') return { text: '劫煞折损', stat: 'ward' }
    }
    if (score.value.cue === 'resonance') return { text: '共鸣 ×' + formatMultiplier(score.value.r), stat: 'r' }
    if (score.value.field === 'p') return { text: score.value.gain ? 'P ' + score.value.gain : '威力 ' + shortNumber(score.value.p), stat: 'p' }
    if (score.value.field === 'm') return { text: score.value.gain ? 'M ' + score.value.gain : '倍率 ×' + formatMultiplier(score.value.m), stat: 'm' }
    if (score.value.field === 'r') return { text: 'R ×' + formatMultiplier(score.value.r), stat: 'r' }
    if (score.value.field === 'damage') return { text: '追加伤害', stat: 'damage' }
    if (score.value.field === 'pierce') return { text: '破障', stat: 'pierce' }
    if (score.value.field === 'draw') return { text: '补牌 +1', stat: 'p' }
    return { text: '威力成长', stat: 'p' }
  }

  function finishVictory() {
    ceremony.value = null
  }

  return {
    beforeStrike,
    hpDeducted,
    standaloneDamageVisible,
    settlement,
    effectVisible,
    effectKey,
    deal,
    handPage,
    ceremony,
    victoryPending,
    bossIntro,
    opening,
    isOpeningHand,
    openingDealt,
    openingFlyingUid,
    openingBoltUid,
    openingCardMs,
    isOpeningCorruptionHidden,
    showOpeningImpact,
    concealOpeningCorruption,
    finishBossIntro,
    hitDuration,
    hitIntensity,
    scoreIndex,
    score,
    daoBurst,
    phase,
    visibleBoard,
    preview,
    result,
    turnLimits,
    strikeValidation,
    hand,
    handPages,
    shownHand,
    clearAnimations,
    enter,
    trial,
    chooseCard,
    replaceCards,
    activateDaoArt,
    strike,
    skipSettlement,
    closeSettlement,
    scoringDisplay,
    finishVictory
  }
}
