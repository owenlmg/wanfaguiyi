<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { CARD_BY_ID, getCardDisplayName } from '../../data/cards'
import { ENEMY_BY_ID, TRAIT_BY_NAME } from '../../data/enemies'
import { OPPORTUNITY_BY_NAME } from '../../data/opportunities'
import {
  getCardArtUrl,
  getEnemyBattleArt,
  getOpportunityArtUrl,
  getRarityFrameUrl,
  getSceneBgUrl,
  getTraitArtUrl,
} from '../../data/v3-assets'
import { canActivateDaoArt, getDaoArtCost, hasAwakening, hasEvo } from '../../engine/card-helpers'
import { getStrikeIntensityTier, validateSelection } from '../../engine/combat'
import type { TreasureActiveAction } from '../../engine/combat'
import { formatCompactNumber, formatRealmLabel } from '../../engine/format'
import { getRequiredCultivation } from '../../engine/progression'
import { EVOLUTION_TIER_GRADES, EVOLUTION_TIER_KEYS, GRADE_NAMES } from '../../engine/types'
import type { BattleState, CardElement, PlayerSaveState, StrikeAnimPayload, StrikeChoreoEvent, StrikeSettlementLog } from '../../engine/types'
import { audioManager } from '../../sound'
import CardTile from './CardTile.vue'
import LiveSettlementBar from './LiveSettlementBar.vue'
import type { LiveSettlementPhase, LiveSettlementViewState } from './LiveSettlementBar.vue'
import SvgIcon from './SvgIcon.vue'
import V3FxPlayer from './V3FxPlayer.vue'

const props = defineProps<{
  save: PlayerSaveState
  battle: BattleState
  busy: boolean
  lastStrikeLog?: StrikeSettlementLog | null
  strikeAnim?: StrikeAnimPayload | null
}>()

const emit = defineEmits<{
  (e: 'strike', selectedUids: string[]): void
  (e: 'strike-anim-done'): void
  (e: 'toggle-dao-art'): void
  (e: 'treasure-action', action: TreasureActiveAction): void
  (e: 'designate-wanfa', cardId: string): void
  (e: 'inspect-card', cardId: string): void
  (e: 'open-strike-detail'): void
  (e: 'toggle-sanmei-burn'): void
  (e: 'toggle-demon-burn'): void
}>()

const selectedUids = ref<string[]>([])
const showTraitModal = ref<string | null>(null)
const showOppModal = ref(false)
const showWanfaModal = ref(false)
const activeTreasureModal = ref<string | null>(null)
const zoomedFixedSlot = ref<{ slotLabel: string; cardId: string; subtitle?: string } | null>(null)
const treasureFeedback = ref('')
const corruptFxKey = ref(0)
const localStrikeLock = ref(false)

// Choreographed strike presentation state (driven STRICTLY by props.strikeAnim.log.choreographyEvents!)
interface FlyingScoreToken {
  id: number
  text: string
  tone: 'power' | 'mul' | 'util' | 'res' | 'neg'
  fromX: number
  fromY: number
  toX: number
  toY: number
}

const battleScreenRef = ref<HTMLElement | null>(null)
const liveBarRef = ref<InstanceType<typeof LiveSettlementBar> | null>(null)

const animPhase = ref<'idle' | 'scoring' | 'synthesize' | 'projectile' | 'impact'>('idle')
const settlementPhase = ref<LiveSettlementPhase>('calculating')
const activeAnimUid = ref<string | null>(null) // single uid in full mode, 'ALL' in fast mode
const activeFixedCardId = ref<string | null>(null)
const revealedCardChips = ref<Record<string, string>>({})
const activeChoreoEvent = ref<StrikeChoreoEvent | null>(null)
const currentStepIdx = ref(0)
const litScoreCol = ref<'none' | 'p' | 'mul' | 'r' | 'both' | 'res'>('none')
const rolledP = ref(0)
const rolledM = ref(1)
const rolledR = ref(1)
const rolledF = ref(1)
const rolledRedPct = ref(0)
const rolledTotal = ref(0)
const intensityTier = ref<1 | 2 | 3>(1)
const totalPopKey = ref(0)
const lethalBroken = ref(false)
const killBreakVisible = ref(false)
const continueReady = ref(false)
const flyingTokens = ref<FlyingScoreToken[]>([])
const impactApplied = ref(false)
const animEnemyHp = ref(0)
const animEnemyShield = ref(0)
const enemyHitPop = ref<{ key: number; damage: number; label?: string } | null>(null)
const enemyImpactFxKey = ref(0)
const enemyResFxKey = ref(0)
const enemyVictoryFxKey = ref(0)
const enemyHitRecoil = ref(false)
const impactShake = ref<'none' | 'light' | 'heavy'>('none')
const showSynthCallout = ref(false)
const showImpactCallout = ref(false)
const projectileKey = ref(0)
const hpGhostPct = ref(100)
const hpGhostInstant = ref(false)
let lastCorruptRound = -1
let activeAnimKeyHandled = 0
let impactFiredForKey = 0
let doneEmittedForKey = 0
let flyingTokenSeq = 0
let hitPopSeq = 0
const choreoTimers: ReturnType<typeof setTimeout>[] = []
let recoilTimer: ReturnType<typeof setTimeout> | null = null
let shakeTimer: ReturnType<typeof setTimeout> | null = null
let hpGhostTimer: ReturnType<typeof setTimeout> | null = null
let rollRafId: number | null = null
let hpRollRafId: number | null = null

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function stopNumberRoll() {
  if (rollRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rollRafId)
    rollRafId = null
  }
}

function stopHpRoll() {
  if (hpRollRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(hpRollRafId)
    hpRollRafId = null
  }
}

function animateEnemyHpRoll(
  fromHp: number,
  toHp: number,
  fromShield: number,
  toShield: number,
  durationMs = 300,
) {
  stopHpRoll()
  if (prefersReducedMotion || durationMs <= 0 || typeof requestAnimationFrame !== 'function') {
    animEnemyHp.value = toHp
    animEnemyShield.value = toShield
    return
  }
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const step = (now: number) => {
    const t = Math.max(0, Math.min(1, (now - start) / durationMs))
    const ease = 1 - Math.pow(1 - t, 3)
    animEnemyHp.value = fromHp + (toHp - fromHp) * ease
    animEnemyShield.value = fromShield + (toShield - fromShield) * ease
    if (t < 1) {
      hpRollRafId = requestAnimationFrame(step)
    } else {
      animEnemyHp.value = toHp
      animEnemyShield.value = toShield
      hpRollRafId = null
    }
  }
  hpRollRafId = requestAnimationFrame(step)
}

function animateScoreboardRoll(
  fromP: number,
  toP: number,
  fromM: number,
  toM: number,
  fromR: number,
  toR: number,
  fromTotal: number,
  toTotal: number,
  durationMs = 175,
) {
  stopNumberRoll()
  if (prefersReducedMotion || durationMs <= 0 || typeof requestAnimationFrame !== 'function') {
    rolledP.value = toP
    rolledM.value = toM
    rolledR.value = toR
    rolledTotal.value = toTotal
    return
  }
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const step = (now: number) => {
    const t = Math.max(0, Math.min(1, (now - start) / durationMs))
    const ease = 1 - Math.pow(1 - t, 3)
    rolledP.value = fromP + (toP - fromP) * ease
    rolledM.value = fromM + (toM - fromM) * ease
    rolledR.value = fromR + (toR - fromR) * ease
    rolledTotal.value = Math.round(fromTotal + (toTotal - fromTotal) * ease)
    if (t < 1) {
      rollRafId = requestAnimationFrame(step)
    } else {
      rolledP.value = toP
      rolledM.value = toM
      rolledR.value = toR
      rolledTotal.value = toTotal
      rollRafId = null
    }
  }
  rollRafId = requestAnimationFrame(step)
}

function spawnFlyingToken(ev: StrikeChoreoEvent) {
  if (prefersReducedMotion || !ev.flyValue || !battleScreenRef.value) return
  const rootRect = battleScreenRef.value.getBoundingClientRect()
  let srcEl: HTMLElement | null = null
  if (ev.uid) {
    srcEl =
      battleScreenRef.value.querySelector<HTMLElement>(`[data-uid="${ev.uid}"] .tile-main-num`) ??
      battleScreenRef.value.querySelector<HTMLElement>(`[data-uid="${ev.uid}"]`)
  } else if (ev.sourceCardId) {
    srcEl = battleScreenRef.value.querySelector<HTMLElement>(`.fixed-chip[data-card-id="${ev.sourceCardId}"]`)
  }
  const bar = liveBarRef.value
  const targetEl =
    ev.affected === 'r' || ev.isResonance
      ? (bar?.rCellRef ?? bar?.mCellRef ?? bar?.pCellRef)
      : ev.affected === 'mul'
        ? (bar?.mCellRef ?? bar?.pCellRef)
        : (bar?.pCellRef ?? bar?.mCellRef)
  if (!targetEl) return
  const tgtRect = targetEl.getBoundingClientRect()
  const toX = tgtRect.left - rootRect.left + tgtRect.width / 2
  const toY = tgtRect.top - rootRect.top + tgtRect.height / 2
  const fromX = srcEl ? srcEl.getBoundingClientRect().left - rootRect.left + srcEl.getBoundingClientRect().width / 2 : rootRect.width / 2
  const fromY = srcEl ? srcEl.getBoundingClientRect().top - rootRect.top + srcEl.getBoundingClientRect().height / 2 : rootRect.height * 0.62

  const id = ++flyingTokenSeq
  flyingTokens.value = [
    ...flyingTokens.value,
    {
      id,
      text: ev.flyValue,
      tone: ev.flyTone ?? (ev.affected === 'r' ? 'res' : ev.affected === 'mul' ? 'mul' : 'power'),
      fromX,
      fromY,
      toX,
      toY,
    },
  ]
  scheduleChoreo(() => {
    flyingTokens.value = flyingTokens.value.filter(t => t.id !== id)
  }, 320)
}

function clearChoreoTimers() {
  for (const t of choreoTimers) clearTimeout(t)
  choreoTimers.length = 0
  stopNumberRoll()
  stopHpRoll()
  if (hpGhostTimer !== null) {
    clearTimeout(hpGhostTimer)
    hpGhostTimer = null
  }
  flyingTokens.value = []
}

function scheduleChoreo(fn: () => void, ms: number) {
  choreoTimers.push(setTimeout(fn, ms))
}

const battleBgStyle = {
  backgroundImage: `url('${getSceneBgUrl('battle')}')`,
}

const fxDisabled = computed(
  () => prefersReducedMotion || !props.save.settings.particles || props.save.settings.animationSpeed === 'instant',
)

const isWanfaLawActive = computed(
  () => (props.battle.activeDaoLaw ?? props.battle.flags.currentReincarnationLaw ?? null) === '万法随心',
)

// Clear selection whenever hand refreshes, and fire non-blocking V3 corrupt FX/SFX if a hand card is eroded
watch(
  () => props.battle.round + '-' + props.battle.hand.map(h => h.uid).join(','),
  () => {
    selectedUids.value = []
    const hasEroded = props.battle.hand.some(h => h.erodedPct > 0)
    if (hasEroded && props.battle.round !== lastCorruptRound) {
      lastCorruptRound = props.battle.round
      corruptFxKey.value += 1
      audioManager.play('corrupt')
    }
  },
  { immediate: true },
)

const enemyTpl = computed(() => ENEMY_BY_ID[props.battle.enemy.templateId])
const enemyBattleArt = computed(() =>
  getEnemyBattleArt(props.battle.enemy.templateId, enemyTpl.value?.artPath ?? '/art/1.webp'),
)
const enemyArtSrc = computed(() => enemyBattleArt.value.url)
const enemyIsStandee = computed(() => enemyBattleArt.value.isStandee)

// Presentation HP / Shield / Attacks / Qi stay frozen at pre-strike snapshot during calculating & reveal,
// then smoothly roll during impact via animEnemyHp!
const displayedEnemyHp = computed(() => {
  if (props.strikeAnim) return Math.max(0, Math.round(animEnemyHp.value))
  return props.battle.enemy.hp
})
const displayedEnemyMaxHp = computed(() =>
  props.strikeAnim ? props.strikeAnim.preEnemyMaxHp : props.battle.enemy.maxHp,
)
const displayedEnemyShield = computed(() => {
  if (props.strikeAnim) return Math.max(0, Math.round(animEnemyShield.value))
  return props.battle.enemy.shield
})
const displayedAttacksLeft = computed(() =>
  props.strikeAnim && !impactApplied.value ? props.strikeAnim.preAttacksLeft : props.battle.attacksLeft,
)
const displayedQi = computed(() =>
  props.strikeAnim && !impactApplied.value ? props.strikeAnim.preQi : props.battle.qi,
)

const enemyHpPct = computed(() => {
  const hpVal = props.strikeAnim ? animEnemyHp.value : props.battle.enemy.hp
  return Math.max(0, Math.min(100, (hpVal / Math.max(1, displayedEnemyMaxHp.value)) * 100))
})
const enemyShieldPct = computed(() => {
  const shVal = props.strikeAnim ? animEnemyShield.value : props.battle.enemy.shield
  return Math.max(0, Math.min(100, (shVal / Math.max(1, displayedEnemyMaxHp.value)) * 100))
})
const primaryFxKey = computed(() => (props.save.equippedEffect === '紫霄仙光' ? 'violet' : 'sword'))

// Keep ghost bar synced when idle / entering a new battle; during strike impact it is driven explicitly per hit segment
watch(
  () => (props.strikeAnim ? null : enemyHpPct.value),
  nextPct => {
    if (nextPct === null) return
    hpGhostInstant.value = true
    hpGhostPct.value = nextPct
  },
  { immediate: true },
)

// Release local strike lock when parent busy clears
watch(
  () => props.busy,
  busy => {
    if (!busy) localStrikeLock.value = false
  },
)

const projectileAccent = computed(() => {
  if (props.save.equippedEffect === '紫霄仙光') return '#C48CFF'
  const anim = props.strikeAnim
  const lastUid = anim?.preSelectedUids[anim.preSelectedUids.length - 1]
  const h = anim?.preHand.find(x => x.uid === lastUid)
  const firstEl = h?.overrideElement ?? (h ? CARD_BY_ID[h.cardId]?.element : undefined) ?? '金'
  const map: Record<CardElement, string> = {
    金: '#FFE08A',
    木: '#7BE89A',
    水: '#75D6FF',
    火: '#FF8552',
    土: '#E6B86E',
    雷: '#B69EFF',
    风: '#7EEED8',
    阴: '#9E8CFF',
    阳: '#FFD466',
    时: '#92E6FF',
    无: '#FFE08A',
  }
  return map[firstEl] ?? '#FFE08A'
})

const impactOverflow = computed(() => {
  const log = props.strikeAnim?.log
  if (!log) return 0
  return log.overflowDamage ?? Math.max(0, log.totalDamage - log.shieldAbsorbed - log.hpDamage)
})

const isHeavyImpact = computed(() => {
  const log = props.strikeAnim?.log
  return Boolean(log && (log.isCrit || log.isDaoArt || log.victory))
})

const isReincarnationPending = computed(() => {
  const anim = props.strikeAnim
  if (!anim || !anim.log.defeat) return false
  if (!props.battle.isLethal) return false
  const prot = props.save.protectSlot?.name
  return prot !== '金蝉脱壳' && prot !== '替死神符'
})

const liveSettlementState = computed<LiveSettlementViewState | null>(() => {
  const anim = props.strikeAnim
  if (!anim) return null
  const log = anim.log
  const prevPeak = anim.previousPeakDamage ?? 0
  const isNewRecord = log.totalDamage > prevPeak && log.totalDamage > 0
  const isTerminal = log.victory || log.defeat
  return {
    phase: settlementPhase.value,
    p: rolledP.value,
    m: rolledM.value,
    r: rolledR.value,
    fFactor: rolledF.value,
    redPct: rolledRedPct.value,
    displayDamage: rolledTotal.value,
    finalDamage: log.totalDamage,
    hpDamage: log.hpDamage,
    overflowDamage: impactOverflow.value,
    enemyHpBefore: log.enemyHpBefore,
    enemyHpAfter: log.enemyHpAfter,
    currentEnemyHp: displayedEnemyHp.value,
    cutPct: Math.round(log.effectiveReduction * 100),
    activeEvent: activeChoreoEvent.value,
    stepIndex: currentStepIdx.value,
    totalSteps: log.choreographyEvents?.length ?? 0,
    intensityTier: intensityTier.value,
    killed: log.victory,
    killBreakVisible: killBreakVisible.value,
    isDefeat: log.defeat,
    isReincarnationPending: isReincarnationPending.value,
    awaitingContinue: settlementPhase.value === 'post_impact' && isTerminal,
    continueReady: continueReady.value,
    isCrit: log.isCrit,
    isDaoArt: log.isDaoArt,
    isOneShotKill: log.isOneShotKill,
    isNewRecord,
    previousPeak: prevPeak,
    litCol: litScoreCol.value,
    popTick: totalPopKey.value,
  }
})

function lockFinalScoreboard(log: StrikeSettlementLog) {
  stopNumberRoll()
  rolledP.value = log.finalP
  rolledM.value = log.finalM
  rolledR.value = log.finalR
  rolledF.value = log.fZones.total
  rolledRedPct.value = Math.round(log.effectiveReduction * 100)
  rolledTotal.value = log.totalDamage
  intensityTier.value = getStrikeIntensityTier(log.totalDamage, log.choreoBaselineDamage ?? 85)
}

function triggerHitFeedback(anim: StrikeAnimPayload, damage: number, label: string | undefined, isPrimary: boolean, isFinalVictoryHit: boolean) {
  const log = anim.log
  const finalTier = getStrikeIntensityTier(log.totalDamage, log.choreoBaselineDamage ?? 85)
  intensityTier.value = finalTier

  if (isPrimary) {
    audioManager.playBurstImpact(finalTier, isFinalVictoryHit, log.isDaoArt)
  } else {
    audioManager.play('impact', true)
  }

  enemyImpactFxKey.value += 1
  if (isPrimary && log.resonances.length > 0) enemyResFxKey.value += 1

  enemyHitPop.value = { key: ++hitPopSeq, damage, label }

  if (!prefersReducedMotion && anim.mode !== 'instant') {
    enemyHitRecoil.value = true
    if (recoilTimer !== null) clearTimeout(recoilTimer)
    recoilTimer = setTimeout(() => {
      enemyHitRecoil.value = false
      recoilTimer = null
    }, finalTier >= 3 || isFinalVictoryHit ? 270 : 190)

    if (props.save.settings.screenShake && (finalTier >= 2 || isFinalVictoryHit || log.isCrit || log.isDaoArt)) {
      impactShake.value = finalTier >= 3 || isFinalVictoryHit || log.isDaoArt ? 'heavy' : 'light'
      if (shakeTimer !== null) clearTimeout(shakeTimer)
      shakeTimer = setTimeout(() => {
        impactShake.value = 'none'
        shakeTimer = null
      }, impactShake.value === 'heavy' ? 250 : 145)
    }
  }
}

function enterPostImpact(anim: StrikeAnimPayload, fromSkip: boolean) {
  if (doneEmittedForKey === anim.key) return
  const log = anim.log
  stopHpRoll()
  animEnemyHp.value = log.enemyHpAfter
  animEnemyShield.value = props.battle.enemy.shield
  animPhase.value = 'impact'
  settlementPhase.value = 'post_impact'
  impactApplied.value = true
  showSynthCallout.value = false
  showImpactCallout.value = true
  activeAnimUid.value = null
  activeFixedCardId.value = null
  litScoreCol.value = 'none'
  lockFinalScoreboard(log)

  // Kill break FX & badge appear strictly AFTER HP bar finishes draining to 0!
  if (log.victory) {
    killBreakVisible.value = true
    enemyVictoryFxKey.value += 1
    if (!fromSkip && anim.mode !== 'instant') {
      audioManager.play('kill', true)
    }
  }

  const prevPeak = anim.previousPeakDamage ?? 0
  if (log.totalDamage > prevPeak && log.totalDamage > 0 && !fromSkip) {
    audioManager.play('rare', true)
  }

  const isTerminal = log.victory || log.defeat
  if (isTerminal) {
    // Terminal strike (Victory / Defeat / Reincarnation): NEVER auto-leave! Show explicit 「继续」 button with anti-click-through guard.
    continueReady.value = false
    scheduleChoreo(() => {
      continueReady.value = true
    }, fromSkip ? 220 : 120)
    return
  }

  // Ongoing strike: keep 「本招总分」 + settled HP visible >= 1s in full/skip mode before unlocking next hand
  const isNewRec = log.totalDamage > prevPeak && log.totalDamage > 0
  const holdMs =
    anim.mode === 'instant'
      ? 360
      : anim.mode === 'fast' && !fromSkip
        ? 720
        : isNewRec
          ? 1350
          : 1120
  scheduleChoreo(() => finishChoreography(anim), holdMs)
}

function startImpactSequence(anim: StrikeAnimPayload, drainMs: number, segGapMs: number) {
  if (impactFiredForKey === anim.key) return
  impactFiredForKey = anim.key
  animPhase.value = 'impact'
  settlementPhase.value = 'impact'
  impactApplied.value = true
  showSynthCallout.value = false
  showImpactCallout.value = true
  activeAnimUid.value = null
  activeFixedCardId.value = null
  litScoreCol.value = 'none'

  const log = anim.log
  lockFinalScoreboard(log)

  const maxHp = Math.max(1, anim.preEnemyMaxHp)
  const segments =
    log.hitSegments && log.hitSegments.length > 0
      ? log.hitSegments
      : [
          {
            label: '主击命中',
            damage: log.totalDamage,
            hpBefore: log.enemyHpBefore,
            hpAfter: log.enemyHpAfter,
            shieldBefore: anim.preEnemyShield,
            shieldAfter: props.battle.enemy.shield,
            killed: log.victory,
          },
        ]

  segments.forEach((seg, idx) => {
    const startAt = idx * segGapMs
    const isLast = idx === segments.length - 1
    const runSeg = () => {
      // Pin pale-gold ghost bar at pre-hit width before rolling red bar down smoothly
      hpGhostInstant.value = true
      hpGhostPct.value = Math.max(0, Math.min(100, (seg.hpBefore / maxHp) * 100))

      triggerHitFeedback(
        anim,
        seg.damage,
        idx > 0 ? seg.label : undefined,
        idx === 0,
        isLast && log.victory,
      )

      animateEnemyHpRoll(seg.hpBefore, seg.hpAfter, seg.shieldBefore, seg.shieldAfter, drainMs)

      // Pale-gold ghost lingers half a beat (260ms), then smoothly shrinks to seg.hpAfter
      if (hpGhostTimer !== null) clearTimeout(hpGhostTimer)
      const targetGhostPct = Math.max(0, Math.min(100, (seg.hpAfter / maxHp) * 100))
      hpGhostTimer = setTimeout(() => {
        hpGhostInstant.value = false
        hpGhostPct.value = targetGhostPct
        hpGhostTimer = null
      }, 260)
    }

    if (startAt === 0) runSeg()
    else scheduleChoreo(runSeg, startAt)
  })

  const totalImpactMs = (segments.length - 1) * segGapMs + drainMs + 40
  scheduleChoreo(() => enterPostImpact(anim, false), totalImpactMs)
}

function finishChoreography(anim: StrikeAnimPayload) {
  if (doneEmittedForKey === anim.key) return
  doneEmittedForKey = anim.key
  clearChoreoTimers()
  animPhase.value = 'idle'
  settlementPhase.value = 'calculating'
  activeAnimUid.value = null
  activeFixedCardId.value = null
  revealedCardChips.value = {}
  activeChoreoEvent.value = null
  currentStepIdx.value = 0
  litScoreCol.value = 'none'
  lethalBroken.value = false
  killBreakVisible.value = false
  continueReady.value = false
  enemyHitPop.value = null
  intensityTier.value = 1
  showSynthCallout.value = false
  showImpactCallout.value = false
  enemyHitRecoil.value = false
  impactShake.value = 'none'
  emit('strike-anim-done')
}

function skipChoreography() {
  const anim = props.strikeAnim
  if (!anim || doneEmittedForKey === anim.key) return
  // Already settled in post_impact: clicking skip / enemy backdrop MUST NOT trigger 「继续」 or auto-close!
  if (settlementPhase.value === 'post_impact') return
  clearChoreoTimers()
  audioManager.stopSettlementSounds()

  const log = anim.log
  const maxHp = Math.max(1, anim.preEnemyMaxHp)
  if (log.totalDamage >= anim.preEnemyHp + anim.preEnemyShield) {
    lethalBroken.value = true
  }
  lockFinalScoreboard(log)

  // Fire impact SFX/VFX at most ONCE if not yet triggered
  if (impactFiredForKey !== anim.key) {
    impactFiredForKey = anim.key
    triggerHitFeedback(anim, log.totalDamage, undefined, true, log.victory)
  }

  hpGhostInstant.value = true
  hpGhostPct.value = Math.max(0, Math.min(100, (log.enemyHpAfter / maxHp) * 100))
  enterPostImpact(anim, true)
}

function closeChoreography() {
  const anim = props.strikeAnim
  if (!anim || doneEmittedForKey === anim.key) return
  const isTerminal = anim.log.victory || anim.log.defeat
  // Anti-click-through guard: ignore premature click on 「继续」 right after 「跳过」
  if (isTerminal && settlementPhase.value === 'post_impact' && !continueReady.value) return
  clearChoreoTimers()
  audioManager.stopSettlementSounds()
  if (impactFiredForKey !== anim.key) {
    impactFiredForKey = anim.key
  }
  finishChoreography(anim)
}

// Drive the 4-phase continuous scoring -> reveal -> impact HP drain -> post_impact timeline STRICTLY from props.strikeAnim.log
watch(
  () => props.strikeAnim,
  anim => {
    clearChoreoTimers()
    if (!anim) {
      animPhase.value = 'idle'
      settlementPhase.value = 'calculating'
      activeAnimUid.value = null
      activeFixedCardId.value = null
      revealedCardChips.value = {}
      activeChoreoEvent.value = null
      currentStepIdx.value = 0
      litScoreCol.value = 'none'
      lethalBroken.value = false
      killBreakVisible.value = false
      continueReady.value = false
      enemyHitPop.value = null
      intensityTier.value = 1
      impactApplied.value = false
      showSynthCallout.value = false
      showImpactCallout.value = false
      return
    }
    if (anim.key === activeAnimKeyHandled) return
    activeAnimKeyHandled = anim.key
    impactApplied.value = false
    settlementPhase.value = 'calculating'
    showSynthCallout.value = false
    showImpactCallout.value = false
    activeAnimUid.value = null
    activeFixedCardId.value = null
    revealedCardChips.value = {}
    activeChoreoEvent.value = null
    currentStepIdx.value = 0
    litScoreCol.value = 'none'
    lethalBroken.value = false
    killBreakVisible.value = false
    continueReady.value = false
    enemyHitPop.value = null
    intensityTier.value = 1

    const log = anim.log
    const events = log.choreographyEvents ?? []
    const initP = log.choreoInitP ?? log.finalP
    const initM = 1.0
    const initR = 1.0
    const initTotal = Math.round(initP * initM * initR)
    const baselineDamage = log.choreoBaselineDamage ?? 85
    const lethalThreshold = anim.preEnemyHp + anim.preEnemyShield
    const mode = prefersReducedMotion ? 'instant' : anim.mode
    const maxHp = Math.max(1, anim.preEnemyMaxHp)

    // STRICT FIRST FRAME: ONLY starting values (P=base, M=1.00, R=1.00) AND enemy HP frozen at preEnemyHp!
    rolledP.value = initP
    rolledM.value = initM
    rolledR.value = initR
    rolledF.value = 1.0
    rolledRedPct.value = 0
    rolledTotal.value = initTotal
    animEnemyHp.value = anim.preEnemyHp
    animEnemyShield.value = anim.preEnemyShield
    hpGhostInstant.value = true
    hpGhostPct.value = Math.max(0, Math.min(100, (anim.preEnemyHp / maxHp) * 100))

    // 1. INSTANT / REDUCED-MOTION: immediate settled post_impact (terminal strikes still wait for explicit 「继续」)
    if (mode === 'instant') {
      if (log.totalDamage >= lethalThreshold) lethalBroken.value = true
      impactFiredForKey = anim.key
      triggerHitFeedback(anim, log.totalDamage, undefined, true, log.victory)
      hpGhostInstant.value = true
      hpGhostPct.value = Math.max(0, Math.min(100, (log.enemyHpAfter / maxHp) * 100))
      enterPostImpact(anim, false)
      return
    }

    // 2. FAST MODE: brisk P->M->R sweep -> brief 「本招总分」 reveal (HP frozen) -> projectile -> smooth 240ms HP drain -> post_impact
    if (mode === 'fast') {
      animPhase.value = 'scoring'
      activeAnimUid.value = 'ALL'
      const chipMap: Record<string, string> = {}
      for (const ev of events) {
        if (ev.uid) chipMap[ev.uid] = ev.flyValue ?? ev.deltaText
      }
      revealedCardChips.value = chipMap
      const endTier = getStrikeIntensityTier(log.totalDamage, baselineDamage)

      // Stage 1: P sweeps up
      scheduleChoreo(() => {
        currentStepIdx.value = Math.min(events.length, Math.max(1, Math.ceil(events.length / 3)))
        litScoreCol.value = 'p'
        activeChoreoEvent.value = events.find(e => e.affected === 'p') ?? events[0] ?? null
        totalPopKey.value += 1
        animateScoreboardRoll(initP, log.finalP, initM, initM, initR, initR, initTotal, Math.round(log.finalP), 120)
        audioManager.playSettlementTick('power', 0, endTier)
      }, 95)

      // Stage 2: M sweeps up
      scheduleChoreo(() => {
        currentStepIdx.value = Math.min(events.length, Math.max(1, Math.ceil((events.length * 2) / 3)))
        litScoreCol.value = 'mul'
        activeChoreoEvent.value = events.find(e => e.affected === 'mul') ?? activeChoreoEvent.value
        totalPopKey.value += 1
        animateScoreboardRoll(log.finalP, log.finalP, initM, log.finalM, initR, initR, Math.round(log.finalP), Math.round(log.finalP * log.finalM), 125)
        audioManager.playSettlementTick('mult', 2, endTier)
      }, 240)

      // Stage 3: Reveal final 「本招总分」 with HP STILL frozen!
      scheduleChoreo(() => {
        currentStepIdx.value = events.length
        settlementPhase.value = 'reveal'
        animPhase.value = 'synthesize'
        activeAnimUid.value = null
        activeFixedCardId.value = null
        litScoreCol.value = 'none'
        lockFinalScoreboard(log)
        totalPopKey.value += 1
        if (log.totalDamage >= lethalThreshold) {
          lethalBroken.value = true
          audioManager.playLethalBreak()
        } else {
          audioManager.play('fine', true)
        }
      }, 410)

      // Stage 4: Projectile launch
      scheduleChoreo(() => {
        animPhase.value = 'projectile'
        projectileKey.value += 1
      }, 590)

      // Stage 5: Impact + smooth 240ms HP drain
      scheduleChoreo(() => {
        startImpactSequence(anim, 240, 280)
      }, 700)
      return
    }

    // 3. FULL MODE: play EVERY triggered effect in engine order (340ms normal / 560ms major)
    //    -> Reveal 「本招总分」 (480ms pause, HP STILL frozen) -> Projectile (160ms) -> Impact + smooth 300ms HP drain -> Post-impact!
    animPhase.value = 'scoring'
    let cursorMs = 110
    let effectiveHits = 0
    let brokenTriggered = false

    events.forEach((ev, idx) => {
      const triggerAt = cursorMs
      const stepNumber = idx + 1
      const stepMBefore = ev.mBefore ?? 1.0
      const stepMAfter = ev.mAfter ?? stepMBefore
      const stepRBefore = ev.rBefore ?? 1.0
      const stepRAfter = ev.rAfter ?? stepRBefore
      const stepTotalBefore = ev.totalBefore ?? Math.round(ev.pBefore * ev.mulBefore)
      const stepTotalAfter = ev.totalAfter ?? Math.round(ev.pAfter * ev.mulAfter)
      const stepDelta = stepTotalAfter - stepTotalBefore

      const isMajorStep = Boolean(
        ev.isMajor ||
          ev.isResonance ||
          ev.kind === 'crit' ||
          ev.kind === 'dao_art' ||
          ev.kind === 'reduction' ||
          ev.kind === 'absorb' ||
          ev.kind === 'followup',
      )

      // Exact pacing: 340ms normal (300-400ms band), 560ms major/resonance/modifier (500-650ms band)
      const stepDur = isMajorStep ? 560 : 340

      const stepEffectiveIdx = effectiveHits
      if (stepDelta !== 0 || ev.affected !== 'none') effectiveHits += 1

      const willBreakLethalHere = !brokenTriggered && stepTotalAfter >= lethalThreshold
      if (willBreakLethalHere) {
        brokenTriggered = true
      }

      scheduleChoreo(() => {
        currentStepIdx.value = stepNumber
        activeChoreoEvent.value = ev
        activeAnimUid.value = ev.uid ?? null
        activeFixedCardId.value = ev.uid ? null : (ev.sourceCardId ?? null)
        if (ev.uid) {
          revealedCardChips.value = { ...revealedCardChips.value, [ev.uid]: ev.flyValue ?? ev.deltaText }
        }

        spawnFlyingToken(ev)

        const landDelay = prefersReducedMotion ? 0 : 85
        scheduleChoreo(() => {
          litScoreCol.value = ev.isResonance ? 'res' : ev.affected === 'none' ? 'both' : ev.affected
          if (ev.fAfter !== undefined) rolledF.value = ev.fAfter
          if (ev.redAfter !== undefined) rolledRedPct.value = Math.round(ev.redAfter)

          const nextTier = getStrikeIntensityTier(stepTotalAfter, baselineDamage)
          const crossedTierUp = nextTier > intensityTier.value
          intensityTier.value = nextTier
          if (stepTotalAfter !== stepTotalBefore || crossedTierUp) {
            totalPopKey.value += 1
          }

          animateScoreboardRoll(
            ev.pBefore,
            ev.pAfter,
            stepMBefore,
            stepMAfter,
            stepRBefore,
            stepRAfter,
            stepTotalBefore,
            stepTotalAfter,
            Math.min(190, stepDur - 105),
          )

          if (ev.isResonance) audioManager.playSettlementTick('resonance', stepEffectiveIdx, nextTier)
          else if (ev.isNegative) audioManager.playSettlementTick('ward', stepEffectiveIdx, nextTier)
          else if (ev.kind === 'dao_art' || ev.kind === 'crit') audioManager.playSettlementTick('dao', stepEffectiveIdx, nextTier)
          else if (ev.affected === 'mul') audioManager.playSettlementTick('mult', stepEffectiveIdx, nextTier)
          else audioManager.playSettlementTick('power', stepEffectiveIdx, nextTier)

          if (willBreakLethalHere) {
            lethalBroken.value = true
            audioManager.playLethalBreak()
          }
        }, landDelay)
      }, triggerAt)

      cursorMs += stepDur
    })

    // Phase 2: REVEAL 「本招总分」 in place with a clear pause (~480ms) while enemy HP stays 100% FROZEN!
    const tReveal = Math.max(260, cursorMs + 70)
    scheduleChoreo(() => {
      settlementPhase.value = 'reveal'
      animPhase.value = 'synthesize'
      activeAnimUid.value = null
      activeFixedCardId.value = null
      litScoreCol.value = 'none'
      lockFinalScoreboard(log)
      totalPopKey.value += 1
      if (!brokenTriggered && log.totalDamage >= lethalThreshold) {
        lethalBroken.value = true
        audioManager.playLethalBreak()
      } else {
        audioManager.play('fine', true)
      }
    }, tReveal)

    // Sword-qi projectile flies from score center -> enemy (HP STILL frozen until it arrives!)
    const tProj = tReveal + 480
    scheduleChoreo(() => {
      animPhase.value = 'projectile'
      projectileKey.value += 1
    }, tProj)

    // Phase 3: IMPACT -> synchronized heavy hit + floating -N + smooth 300ms HP drain + pale-gold ghost -> Phase 4 post_impact!
    const tImpact = tProj + 160
    scheduleChoreo(() => {
      startImpactSequence(anim, 300, 420)
    }, tImpact)
  },
  { immediate: true },
)

const displayedHand = computed(() => (props.strikeAnim ? props.strikeAnim.preHand : props.battle.hand))

function getCardAnimState(uid: string): 'idle' | 'queued' | 'active' | 'dim' {
  const anim = props.strikeAnim
  if (!anim || anim.mode === 'instant' || prefersReducedMotion) return 'idle'
  if (animPhase.value === 'impact' || animPhase.value === 'idle') return 'idle'
  const idx = anim.preSelectedUids.indexOf(uid)
  if (idx < 0) return 'dim'
  if (activeAnimUid.value === 'ALL') return 'active'
  if (activeAnimUid.value === uid) return 'active'
  return 'queued'
}

function getCardAnimChip(uid: string): string | null {
  const anim = props.strikeAnim
  if (!anim || animPhase.value === 'idle' || animPhase.value === 'impact') return null
  return revealedCardChips.value[uid] ?? null
}
const validation = computed(() => validateSelection(props.battle, selectedUids.value))
const daoArtCost = computed(() => getDaoArtCost(props.battle))
const daoArtReady = computed(() => canActivateDaoArt(props.battle))
const daoArtName = computed(() => CARD_BY_ID[props.battle.manualId]?.manualConfig?.daoArtName ?? '神通')

const activeOpps = computed(() => {
  const list: { name: string; category: string; detail: string }[] = []
  for (const z of props.battle.activeZaoHua) {
    list.push({ name: z, category: '天地造化', detail: OPPORTUNITY_BY_NAME[z]?.ruleText ?? '' })
  }
  if (props.battle.activeDaoLaw) {
    list.push({ name: props.battle.activeDaoLaw, category: '大道法则', detail: OPPORTUNITY_BY_NAME[props.battle.activeDaoLaw]?.ruleText ?? '' })
  }
  if (props.battle.flags.currentReincarnationLaw) {
    list.push({ name: props.battle.flags.currentReincarnationLaw, category: '轮回法则', detail: OPPORTUNITY_BY_NAME[props.battle.flags.currentReincarnationLaw]?.ruleText ?? '' })
  }
  if (props.battle.activeDestiny) {
    list.push({ name: props.battle.activeDestiny, category: '天命奇缘', detail: OPPORTUNITY_BY_NAME[props.battle.activeDestiny]?.ruleText ?? '' })
  }
  if (props.battle.activeProtect) {
    list.push({ name: props.battle.activeProtect, category: '护命机缘', detail: OPPORTUNITY_BY_NAME[props.battle.activeProtect]?.ruleText ?? '' })
  }
  return list
})

// Hand layout: 5 -> 3+2 centered; others -> 3-column readable grid inside scrollable .hand-zone (never crush into 4 tiny columns)
const handRow1 = computed(() => {
  const n = displayedHand.value.length
  if (n === 5) return displayedHand.value.slice(0, 3)
  return displayedHand.value
})
const handRow2 = computed(() => (displayedHand.value.length === 5 ? displayedHand.value.slice(3, 5) : []))
const handGridCols = computed(() => 3)

const hasSanmeiInSelected = computed(() =>
  selectedUids.value.some(uid => {
    const h = props.battle.hand.find(x => x.uid === uid)
    return h && h.cardId === 'card_36' && !h.isMirror && (hasEvo(props.battle, 'card_36', 1, 'B', h) || hasEvo(props.battle, 'card_36', 3, 'B', h))
  }),
)
const canDemonBurnAll = computed(
  () =>
    props.battle.manualId === 'card_05' &&
    hasEvo(props.battle, 'card_05', 5, 'C') &&
    !props.battle.flags.demonBurnAllQiUsed &&
    props.battle.qi > 0,
)

const cultivationReq = computed(() => getRequiredCultivation(props.save.realm, props.save.layer))
const cultivationPct = computed(() =>
  props.save.ascended ? 100 : Math.min(100, Math.round((props.save.cultivation / Math.max(1, cultivationReq.value)) * 100)),
)

function toggleCard(uid: string) {
  if (props.busy) return
  const idx = selectedUids.value.indexOf(uid)
  if (idx >= 0) {
    selectedUids.value.splice(idx, 1)
    audioManager.play('release')
  } else {
    const next = [...selectedUids.value, uid]
    const check = validateSelection(props.battle, next)
    if (check.legal || next.length <= props.battle.flags.currentRoundMaxPlay + 2) {
      selectedUids.value = next
      audioManager.play('select')
    }
  }
}

function handleStrike() {
  if (props.busy || localStrikeLock.value || props.battle.status !== 'ongoing' || !validation.value.legal) return
  localStrikeLock.value = true
  emit('strike', selectedUids.value.slice())
}

const lastSelectedCardId = computed(() => {
  if (selectedUids.value.length === 0) return null
  const lastUid = selectedUids.value[selectedUids.value.length - 1]
  return props.battle.hand.find(h => h.uid === lastUid)?.cardId ?? null
})

function inspectSelectedCard() {
  if (!lastSelectedCardId.value) return
  audioManager.play('inspect')
  emit('inspect-card', lastSelectedCardId.value)
}

function openFixedZoom(slotLabel: string, cardId: string | null, subtitle?: string) {
  const resolvedId = cardId ?? props.battle.manualId
  if (!resolvedId) return
  audioManager.play('inspect')
  zoomedFixedSlot.value = { slotLabel, cardId: resolvedId, subtitle }
}

const zoomedCardDef = computed(() => (zoomedFixedSlot.value ? CARD_BY_ID[zoomedFixedSlot.value.cardId] : null))
const zoomedCardOwned = computed(() => (zoomedFixedSlot.value ? props.battle.cards[zoomedFixedSlot.value.cardId] ?? null : null))
const zoomedCardGrade = computed(() => zoomedCardOwned.value?.grade ?? 0)
const zoomedCardName = computed(() =>
  zoomedFixedSlot.value
    ? getCardDisplayName(zoomedFixedSlot.value.cardId, zoomedCardGrade.value, zoomedCardOwned.value?.customName)
    : '',
)

function runTreasureAction(action: TreasureActiveAction) {
  emit('treasure-action', action)
  treasureFeedback.value = '已触发法宝能力'
  setTimeout(() => {
    treasureFeedback.value = ''
  }, 1500)
}

const sealableEnemyTraits = computed(() =>
  props.battle.enemy.traits.filter(t => TRAIT_BY_NAME[t]?.sealable),
)
const chosenSealTraits = ref<string[]>([])
function toggleSealTrait(t: string) {
  const max = hasEvo(props.battle, 'card_16', 3, 'A') ? 2 : 1
  const idx = chosenSealTraits.value.indexOf(t)
  if (idx >= 0) chosenSealTraits.value.splice(idx, 1)
  else if (chosenSealTraits.value.length < max) chosenSealTraits.value.push(t)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    showTraitModal.value = null
    showOppModal.value = false
    showWanfaModal.value = false
    activeTreasureModal.value = null
    zoomedFixedSlot.value = null
    return
  }
  if (props.busy || showTraitModal.value || showOppModal.value || showWanfaModal.value || activeTreasureModal.value || zoomedFixedSlot.value) return
  if (e.key >= '1' && e.key <= '9') {
    const idx = Number(e.key) - 1
    if (props.battle.hand[idx]) toggleCard(props.battle.hand[idx].uid)
  } else if (e.key === '0' && props.battle.hand[9]) {
    toggleCard(props.battle.hand[9].uid)
  } else if (e.code === 'Space') {
    e.preventDefault()
    handleStrike()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  clearChoreoTimers()
  if (recoilTimer !== null) clearTimeout(recoilTimer)
  if (shakeTimer !== null) clearTimeout(shakeTimer)
  if (hpGhostTimer !== null) clearTimeout(hpGhostTimer)
})

const equipDisplayName = computed(() => {
  if (props.battle.useBodyAsWeapon) return '以身为器'
  if (!props.battle.equipmentId) return '无装备'
  const c = props.battle.cards[props.battle.equipmentId]
  return getCardDisplayName(props.battle.equipmentId, c?.grade ?? 0, c?.customName)
})
const moveDisplayName = computed(() => {
  const c = props.battle.cards[props.battle.moveId]
  return getCardDisplayName(props.battle.moveId, c?.grade ?? 0, c?.customName)
})
const manualDisplayName = computed(() => CARD_BY_ID[props.battle.manualId]?.name ?? '')
</script>

<template>
  <div
    ref="battleScreenRef"
    class="battle-screen"
    :class="{
      'impact-shake': impactShake === 'heavy',
      'impact-shake-light': impactShake === 'light',
    }"
  >
    <div class="battle-scene-bg" :style="battleBgStyle" />
    <div class="battle-scene-veil" />

    <!-- Flying Contribution Tokens: arc from triggering card's top-right value / fixed slot -> Power or Multiplier box! -->
    <div v-if="flyingTokens.length > 0" class="flying-token-layer" aria-hidden="true">
      <div
        v-for="tk in flyingTokens"
        :key="tk.id"
        class="flying-score-token v4-num"
        :class="`ft-${tk.tone}`"
        :style="{
          '--fx-from-x': `${tk.fromX}px`,
          '--fx-from-y': `${tk.fromY}px`,
          '--fx-to-x': `${tk.toX}px`,
          '--fx-to-y': `${tk.toY}px`,
        }"
      >
        <SvgIcon v-if="tk.tone === 'power'" name="power" :size="11" />
        <SvgIcon v-else-if="tk.tone === 'mul' || tk.tone === 'res'" name="mul" :size="11" />
        <span>{{ tk.text }}</span>
      </div>
    </div>

    <!-- Live Settlement Bar: 万法演算 -> 本招总分 -> 剑光命中扣血 -> 演算完成 / 继续 -->
    <LiveSettlementBar
      v-if="liveSettlementState"
      ref="liveBarRef"
      :state="liveSettlementState"
      :fx-disabled="fxDisabled"
      @skip="skipChoreography"
      @continue="closeChoreography"
      @close="closeChoreography"
    />

    <!-- Elemental Projectile Streak from Score Center -> Enemy (zero-cost skip in instant/reduced-motion) -->
    <div
      v-if="animPhase === 'projectile' && !prefersReducedMotion"
      :key="`proj-${projectileKey}`"
      class="strike-projectile-layer"
      :class="{ 'is-fast': strikeAnim?.mode === 'fast', 'is-burst': intensityTier >= 3 }"
      :style="{ '--proj-color': projectileAccent }"
      aria-hidden="true"
    >
      <div class="strike-projectile-beam" />
      <div class="strike-projectile-orb" />
    </div>

    <!-- 1. Hero Enemy Stage (Reference 28: centered portrait fading into scene, side metadata, bottom-hugging HP bar) -->
    <section class="enemy-stage">
      <!-- Floating translucent top HUD (strictly clears top-right 56x56 host safe zone) -->
      <header class="battle-hud-top">
        <div class="tb-left">
          <span class="tb-realm">{{ formatRealmLabel(save.realm, save.layer, save.ascended, save.daoLevel) }}</span>
          <span v-if="battle.isLethal" class="hud-tag hud-danger">生死斗法</span>
          <span v-else-if="battle.mode === 'reincarnation'" class="hud-tag hud-gold">三世轮回</span>
          <span v-else-if="battle.mode === 'endless'" class="hud-tag hud-gold">无尽{{ battle.contextMeta?.endlessFloor }}层</span>
          <span v-else class="hud-tag hud-safe">安全切磋</span>
        </div>
        <div class="tb-right">
          <span class="cur-chip v4-num"><SvgIcon name="stone" :size="13" />{{ formatCompactNumber(save.spiritStones) }}</span>
          <button
            v-if="activeOpps.length > 0"
            type="button"
            class="opp-chip-btn"
            @click="showOppModal = true"
          >
            机缘({{ activeOpps.length }})
          </button>
        </div>
      </header>

      <!-- Hero Stage: Standee (3-layer) when exclusive art exists, else Atmospheric Scene + Name + HP Bar -->
      <div
        class="enemy-hero-visual"
        :class="{
          'is-standee-stage': enemyIsStandee,
          'is-scene-only': !enemyIsStandee,
          'enemy-recoil': enemyHitRecoil,
          'enemy-heavy-recoil': enemyHitRecoil && isHeavyImpact,
          'enemy-defeated': killBreakVisible,
        }"
        @click="strikeAnim && settlementPhase !== 'post_impact' && skipChoreography()"
      >
        <!-- Layer 1: Distant Mountain Arena Backdrop (always rendered for both standee & scene-only battles) -->
        <div class="enemy-stage-bg" :style="battleBgStyle" aria-hidden="true" />
        <div class="enemy-stage-atmos" aria-hidden="true" />

        <!-- Layer 2: Exclusive Battle Standee ONLY (no small avatar fallback when no standee exists) -->
        <img
          v-if="enemyIsStandee"
          :src="enemyArtSrc"
          :alt="battle.enemy.name"
          class="enemy-portrait-img enemy-hero-art is-standee"
        />

        <!-- Layer 3: Delicate Foreground Cloud Mist along lower edge -->
        <div class="enemy-fg-mist" aria-hidden="true" />

        <!-- Non-blocking V3 Impact / Resonance / Victory FX over enemy -->
        <div v-if="enemyImpactFxKey > 0 || enemyResFxKey > 0 || enemyVictoryFxKey > 0" class="enemy-fx-layer" aria-hidden="true">
          <V3FxPlayer v-if="enemyImpactFxKey > 0" :fx-key="primaryFxKey" :play-key="enemyImpactFxKey" :size="172" :disabled="fxDisabled" />
          <V3FxPlayer v-if="enemyResFxKey > 0" fx-key="resonance" :play-key="enemyResFxKey" :size="168" :disabled="fxDisabled" />
          <V3FxPlayer v-if="enemyVictoryFxKey > 0" fx-key="victory" :play-key="enemyVictoryFxKey" :size="190" :disabled="fxDisabled" />
        </div>

        <!-- Enemy Floating Damage Pop on EXACT impact beat (e.g. -96) -->
        <div
          v-if="enemyHitPop"
          :key="`hitpop-${enemyHitPop.key}`"
          class="enemy-hit-pop v4-num"
          :class="{ 'is-heavy': isHeavyImpact, 'is-kill': killBreakVisible }"
          data-testid="enemy-hit-pop"
          aria-hidden="true"
        >
          <span v-if="enemyHitPop.label" class="ehp-tag">{{ enemyHitPop.label }}</span>
          <span class="ehp-num">−{{ formatCompactNumber(enemyHitPop.damage) }}</span>
        </div>

        <!-- Enemy Identity: upper-left plaque when standee exists, centered dignified calligraphy over scene when no standee -->
        <div v-if="enemyIsStandee" class="enemy-side-left is-standee">
          <div class="enemy-name">{{ battle.enemy.name }}</div>
          <div class="enemy-sub-line">
            <span class="enemy-quality-txt">{{ battle.enemy.quality }}</span>
            <span class="enemy-realm">{{ formatRealmLabel(battle.enemy.realm, battle.enemy.layer) }}</span>
          </div>
        </div>
        <div v-else class="enemy-scene-center">
          <div class="enemy-scene-name">{{ battle.enemy.name }}</div>
          <div class="enemy-sub-line enemy-scene-sub">
            <span class="enemy-quality-txt">{{ battle.enemy.quality }}</span>
            <span class="enemy-realm">{{ formatRealmLabel(battle.enemy.realm, battle.enemy.layer) }}</span>
            <span class="enemy-realm">· {{ battle.enemy.style }}修</span>
          </div>
        </div>

        <!-- Right overlay: Traits & active debuffs (strictly below 56x56 top-right safe zone, clear of face) -->
        <div
          v-if="battle.enemy.traits.length > 0 || battle.enemy.entangleStacks > 0 || battle.enemy.flawStacks > 0 || battle.enemy.currentResistElement"
          class="enemy-side-right"
          :class="{ 'is-standee': enemyIsStandee }"
        >
          <button
            v-for="t in battle.enemy.traits"
            :key="t"
            type="button"
            class="trait-tag"
            :class="{ sealed: Boolean(battle.enemy.sealedTraits[t]) }"
            @click="showTraitModal = t"
          >
            <span class="trait-label">
              <img v-if="enemyIsStandee && getTraitArtUrl(t)" :src="getTraitArtUrl(t)" alt="" class="trait-mini-icon" />
              <span>{{ t }}<span v-if="battle.enemy.sealedTraits[t]">(封)</span></span>
            </span>
          </button>
          <span v-if="battle.enemy.currentResistElement" class="resist-chip">抗{{ battle.enemy.currentResistElement }}</span>
          <span v-if="battle.enemy.entangleStacks > 0" class="debuff-chip">缠绕{{ battle.enemy.entangleStacks }}</span>
          <span v-if="battle.enemy.flawStacks > 0" class="debuff-chip">破绽{{ battle.enemy.flawStacks }}</span>
        </div>
      </div>

      <!-- HP Bar hugging the bottom edge of the enemy stage (stays frozen until EXACT impact beat, then smoothly drains with pale-gold ghost!) -->
      <div
        class="enemy-hp-bar"
        :class="{
          'hp-hit-flash': enemyHitRecoil,
          'hp-lethal-cracked': lethalBroken && !impactApplied,
        }"
        data-testid="enemy-hp-bar"
      >
        <div
          class="enemy-hp-ghost"
          :class="{ 'no-transition': hpGhostInstant }"
          :style="{ width: `${hpGhostPct}%` }"
        />
        <div
          class="enemy-hp-fill"
          :class="{ 'is-raf-rolling': Boolean(strikeAnim) }"
          :style="{ width: `${enemyHpPct}%` }"
        />
        <div v-if="displayedEnemyShield > 0" class="enemy-shield-fill" :style="{ width: `${enemyShieldPct}%` }" />
        <div v-if="lethalBroken && !impactApplied" class="hp-crack-fissure" aria-hidden="true" />
        <div class="enemy-hp-overlay v4-num">
          <span data-testid="enemy-hp-text">气血 {{ formatCompactNumber(displayedEnemyHp) }} / {{ formatCompactNumber(displayedEnemyMaxHp) }}</span>
          <span v-if="killBreakVisible" class="hp-break-badge" data-testid="hp-kill-break-badge">击破</span>
          <span v-else-if="lethalBroken && !impactApplied" class="hp-break-badge" data-testid="lethal-break-badge">破敌</span>
          <span v-else-if="displayedEnemyShield > 0" class="shield-txt">
            <SvgIcon name="shield" :size="12" />护盾 {{ formatCompactNumber(displayedEnemyShield) }}
          </span>
        </div>
      </div>
    </section>

    <!-- 2. Fixed Equipment Strip ALWAYS visible so 功法/装备/招式/法宝 light up right from their own positions during strikes! -->
    <section class="fixed-strip" :class="{ 'is-striking': Boolean(strikeAnim) }" aria-label="固定装备栏">
      <button
        type="button"
        class="fixed-chip"
        :class="{ 'is-source-lit': activeFixedCardId === battle.manualId }"
        :data-card-id="battle.manualId"
        @click="!strikeAnim && openFixedZoom('主功法', battle.manualId)"
      >
        <img
          :src="getCardArtUrl(battle.manualId, CARD_BY_ID[battle.manualId]?.artPath)"
          :alt="manualDisplayName"
          :data-card-art="battle.manualId"
          class="fc-thumb"
        />
        <span class="fc-name">{{ manualDisplayName }}</span>
      </button>
      <button
        type="button"
        class="fixed-chip"
        :class="{ 'is-source-lit': activeFixedCardId === (battle.equipmentId && !battle.useBodyAsWeapon ? battle.equipmentId : battle.manualId) }"
        :data-card-id="battle.equipmentId && !battle.useBodyAsWeapon ? battle.equipmentId : battle.manualId"
        @click="!strikeAnim && (battle.useBodyAsWeapon
          ? openFixedZoom('以身为器', battle.manualId, '九转玄功专属：不假外物，肉身即兵')
          : openFixedZoom('装备', battle.equipmentId))"
      >
        <img
          :src="battle.equipmentId && !battle.useBodyAsWeapon
            ? getCardArtUrl(battle.equipmentId, CARD_BY_ID[battle.equipmentId]?.artPath)
            : getCardArtUrl(battle.manualId, CARD_BY_ID[battle.manualId]?.artPath)"
          :alt="equipDisplayName"
          :data-card-art="battle.equipmentId && !battle.useBodyAsWeapon ? battle.equipmentId : battle.manualId"
          class="fc-thumb"
        />
        <span class="fc-name">{{ equipDisplayName }}</span>
      </button>
      <button
        type="button"
        class="fixed-chip"
        :class="{ 'is-source-lit': activeFixedCardId === battle.moveId }"
        :data-card-id="battle.moveId"
        @click="!strikeAnim && openFixedZoom('招式', battle.moveId)"
      >
        <img
          :src="getCardArtUrl(battle.moveId, CARD_BY_ID[battle.moveId]?.artPath)"
          :alt="moveDisplayName"
          :data-card-art="battle.moveId"
          class="fc-thumb"
        />
        <span class="fc-name">{{ moveDisplayName }}</span>
      </button>
      <button
        v-for="tid in battle.treasureIds"
        :key="tid"
        type="button"
        class="fixed-chip treasure-chip"
        :class="{ 'is-source-lit': activeFixedCardId === tid }"
        :data-card-id="tid"
        @click="!strikeAnim && (activeTreasureModal = tid)"
      >
        <img
          :src="getCardArtUrl(tid, CARD_BY_ID[tid]?.artPath)"
          :alt="getCardDisplayName(tid, battle.cards[tid]?.grade ?? 0)"
          :data-card-art="tid"
          class="fc-thumb"
        />
        <span class="fc-name">
          {{ getCardDisplayName(tid, battle.cards[tid]?.grade ?? 0) }}
          <small v-if="tid === 'card_14'" class="v4-num">({{ battle.flags.gourdStoredQi }})</small>
          <small v-else-if="tid === 'card_18'" class="v4-num">({{ Math.floor(battle.flags.wheelTime) }})</small>
        </span>
      </button>
    </section>

    <!-- 3. Hand Cards Area (5 cards = 3+2 centered; >6 cards = only hand-zone scrolls) -->
    <section class="hand-zone" :class="{ scrollable: battle.hand.length > 6 }">
      <!-- Non-blocking V3 Erosion FX -->
      <div v-if="corruptFxKey > 0" class="hand-fx-anchor" aria-hidden="true">
        <V3FxPlayer fx-key="corrupt" :play-key="corruptFxKey" :size="172" :disabled="fxDisabled" />
      </div>

      <!-- Fixed-height non-shifting hand info row / Live Engine Event Ticker during strike -->
      <div class="hand-header">
        <div v-if="strikeAnim" class="strike-ribbon v4-num" aria-live="polite">
          <span
            v-if="activeChoreoEvent"
            :key="activeChoreoEvent.id"
            class="sr-chip sr-live-ev"
            :class="{
              'sr-power': activeChoreoEvent.affected === 'p',
              'sr-mul': activeChoreoEvent.affected === 'mul' && !activeChoreoEvent.isResonance && !activeChoreoEvent.isNegative,
              'sr-res': activeChoreoEvent.isResonance,
              'sr-debuff': activeChoreoEvent.isNegative,
              'sr-card sr-lit': activeChoreoEvent.kind === 'card' && activeChoreoEvent.affected === 'none',
            }"
          >
            <strong class="sr-name">{{ activeChoreoEvent.sourceLabel }}</strong>
            <span class="sr-val">{{ activeChoreoEvent.deltaText }}</span>
          </span>
          <span v-else-if="settlementPhase === 'reveal'" class="sr-chip sr-power">
            本招总分 {{ formatCompactNumber(strikeAnim.log.totalDamage) }}
          </span>
          <span v-else-if="settlementPhase === 'impact' || settlementPhase === 'post_impact'" class="sr-chip" :class="killBreakVisible ? 'sr-crit' : 'sr-res'">
            {{ killBreakVisible ? `击破！造成 ${formatCompactNumber(strikeAnim.log.totalDamage)} 伤害` : `命中！气血 ${formatCompactNumber(strikeAnim.log.enemyHpBefore)} → ${formatCompactNumber(displayedEnemyHp)}` }}
          </span>
        </div>

        <template v-else>
          <span class="hand-count v4-num">
            手牌 {{ displayedHand.length }} 张 · 已选 {{ selectedUids.length }} / {{ battle.flags.currentRoundMaxPlay }}
          </span>
          <span v-if="!validation.legal && selectedUids.length > 0" class="illegal-inline">
            {{ validation.reason }}
          </span>
          <span v-else-if="!isWanfaLawActive" class="hand-inspect-hint">长按牌面看详情</span>
          <button
            v-if="isWanfaLawActive"
            type="button"
            class="v4-btn v4-btn-sm wanfa-btn"
            :class="{ 'v4-btn-primary': !battle.flags.wanfaUsedThisRound }"
            :disabled="busy || Boolean(battle.flags.wanfaUsedThisRound)"
            @click="showWanfaModal = true"
          >
            {{ battle.flags.wanfaUsedThisRound ? '万法随心(已用)' : '万法随心' }}
          </button>
        </template>
      </div>

      <div v-if="displayedHand.length === 5" class="hand-3plus2">
        <div class="hand-row-3">
          <CardTile
            v-for="h in handRow1"
            :key="h.uid"
            :uid="h.uid"
            :card-id="h.cardId"
            :owned="battle.cards[h.cardId]"
            :override-element="h.overrideElement"
            :strike-number="strikeAnim ? strikeAnim.log.strikeIndex : (battle.attacksDone + 1)"
            :selected-order="strikeAnim ? (strikeAnim.preSelectedUids.indexOf(h.uid) + 1) : (selectedUids.indexOf(h.uid) + 1)"
            :anim-state="getCardAnimState(h.uid)"
            :anim-chip="getCardAnimChip(h.uid)"
            :is-natal="battle.natalAuxIds.includes(h.cardId) && !h.isMirror"
            :is-eroded="h.erodedPct > 0"
            :is-locked="h.locked"
            :is-mirror="h.isMirror"
            :is-free-play="h.cardId === 'card_45' && !h.isMirror"
            :is-refined="h.refinedPct > 0"
            :card-back="save.equippedCardBack"
            @click="toggleCard(h.uid)"
            @inspect="emit('inspect-card', h.cardId)"
          />
        </div>
        <div class="hand-row-2">
          <div v-for="h in handRow2" :key="h.uid" class="hand-row-2-item">
            <CardTile
              :uid="h.uid"
              :card-id="h.cardId"
              :owned="battle.cards[h.cardId]"
              :override-element="h.overrideElement"
              :strike-number="strikeAnim ? strikeAnim.log.strikeIndex : (battle.attacksDone + 1)"
              :selected-order="strikeAnim ? (strikeAnim.preSelectedUids.indexOf(h.uid) + 1) : (selectedUids.indexOf(h.uid) + 1)"
              :anim-state="getCardAnimState(h.uid)"
              :anim-chip="getCardAnimChip(h.uid)"
              :is-natal="battle.natalAuxIds.includes(h.cardId) && !h.isMirror"
              :is-eroded="h.erodedPct > 0"
              :is-locked="h.locked"
              :is-mirror="h.isMirror"
              :is-free-play="h.cardId === 'card_45' && !h.isMirror"
              :is-refined="h.refinedPct > 0"
              :card-back="save.equippedCardBack"
              @click="toggleCard(h.uid)"
              @inspect="emit('inspect-card', h.cardId)"
            />
          </div>
        </div>
      </div>

      <div v-else class="hand-grid-auto" :style="{ '--cols': handGridCols }">
        <CardTile
          v-for="h in displayedHand"
          :key="h.uid"
          :uid="h.uid"
          :card-id="h.cardId"
          :owned="battle.cards[h.cardId]"
          :override-element="h.overrideElement"
          :strike-number="strikeAnim ? strikeAnim.log.strikeIndex : (battle.attacksDone + 1)"
          :selected-order="strikeAnim ? (strikeAnim.preSelectedUids.indexOf(h.uid) + 1) : (selectedUids.indexOf(h.uid) + 1)"
          :anim-state="getCardAnimState(h.uid)"
          :anim-chip="getCardAnimChip(h.uid)"
          :is-natal="battle.natalAuxIds.includes(h.cardId) && !h.isMirror"
          :is-eroded="h.erodedPct > 0"
          :is-locked="h.locked"
          :is-mirror="h.isMirror"
          :is-free-play="h.cardId === 'card_45' && !h.isMirror"
          :is-refined="h.refinedPct > 0"
          :card-back="save.equippedCardBack"
          @click="toggleCard(h.uid)"
          @inspect="emit('inspect-card', h.cardId)"
        />
      </div>
    </section>

    <!-- 4. Action Zone: 「出招」 is the SINGLE prominent CTA, flanked by Qi, remaining attacks & restrained Dao Art -->
    <section class="action-zone">
      <div v-if="hasSanmeiInSelected || canDemonBurnAll" class="opt-switches">
        <button
          v-if="hasSanmeiInSelected"
          type="button"
          class="v4-pill"
          :class="{ 'v4-pill-gold': battle.flags.sanmeiBurnQi }"
          @click="emit('toggle-sanmei-burn')"
        >
          三昧额外燃灵：{{ battle.flags.sanmeiBurnQi ? '开' : '关' }}
        </button>
        <button
          v-if="canDemonBurnAll"
          type="button"
          class="v4-pill"
          :class="{ 'v4-pill-danger': battle.flags.demonBurnAllQi }"
          @click="emit('toggle-demon-burn')"
        >
          焚灵成魔：{{ battle.flags.demonBurnAllQi ? '已激活' : '关闭' }}
        </button>
      </div>

      <div class="action-main-row">
        <div class="qi-col">
          <div class="qi-top v4-num">
            <span>灵力 {{ displayedQi }}/100</span>
            <span>出招 {{ displayedAttacksLeft }}/{{ battle.maxAttacks }}</span>
          </div>
          <div class="qi-bar-track">
            <div class="qi-bar-fill" :style="{ width: `${displayedQi}%` }" />
          </div>
          <div class="dao-row">
            <button
              type="button"
              class="dao-art-btn"
              :class="{ 'dao-armed': battle.flags.daoArtArmed, 'dao-ready': daoArtReady && !battle.flags.daoArtArmed }"
              :disabled="!daoArtReady || busy"
              @click="emit('toggle-dao-art')"
            >
              <SvgIcon name="daoart" :size="14" />
              <span>{{ battle.daoArtUnlocked ? `${daoArtName}(${daoArtCost})` : '神通(金丹解锁)' }}</span>
            </button>
            <button
              type="button"
              class="inspect-sel-btn"
              :disabled="!lastSelectedCardId || busy"
              title="查看当前选中卡牌详情"
              aria-label="查看已选牌详情"
              @click="inspectSelectedCard"
            >
              详情
            </button>
            <button
              v-if="lastStrikeLog"
              type="button"
              class="inspect-sel-btn last-strike-pill"
              title="查看上一招 P/M/R/F 结算明细"
              aria-label="结算明细"
              @click="emit('open-strike-detail')"
            >
              明细
            </button>
          </div>
        </div>

        <button
          type="button"
          class="v4-btn v4-btn-primary strike-btn"
          :class="{ 'strike-ready': !busy && !localStrikeLock && validation.legal }"
          :disabled="busy || localStrikeLock || !validation.legal"
          @click="handleStrike"
        >
          出招
        </button>
      </div>

      <!-- Subtle cultivation hairline (no bulky extra row) -->
      <div
        class="cult-hairline"
        :title="save.ascended ? `大道Lv.${save.daoLevel}` : `修为 ${cultivationPct}%`"
      >
        <div class="cult-hairline-fill" :style="{ width: `${cultivationPct}%` }" />
      </div>
    </section>

    <!-- Fixed Equipment Enlarged Card Preview Modal (preserves hand selection on close) -->
    <div v-if="zoomedFixedSlot && zoomedCardDef" class="v4-modal-backdrop" @click.self="zoomedFixedSlot = null">
      <div class="v4-modal fixed-zoom-modal" role="dialog" :aria-label="`${zoomedFixedSlot.slotLabel}放大查看`">
        <div class="v4-modal-head">
          <span class="v4-pill v4-pill-gold">{{ zoomedFixedSlot.slotLabel }}</span>
          <h3 class="v4-title" style="font-size: 17px">{{ zoomedCardName }}</h3>
        </div>
        <div class="v4-modal-body fixed-zoom-body">
          <div class="zoom-card-stage">
            <div class="zoom-framed-card" :data-card-id="zoomedFixedSlot.cardId">
              <img
                :src="getCardArtUrl(zoomedFixedSlot.cardId, zoomedCardDef.artPath)"
                :alt="zoomedCardName"
                :data-card-art="zoomedFixedSlot.cardId"
                class="zoom-card-art"
              />
              <img :src="getRarityFrameUrl(zoomedCardGrade)" alt="" class="zoom-card-frame" aria-hidden="true" />
            </div>
            <div class="zoom-card-meta">
              <div class="zoom-badges">
                <span class="v4-pill" :style="{ color: `var(--grade-${zoomedCardGrade})`, borderColor: `var(--grade-${zoomedCardGrade})` }">
                  {{ GRADE_NAMES[zoomedCardGrade] }}
                </span>
                <span v-if="zoomedCardOwned" class="v4-pill v4-pill-gold v4-num">Lv.{{ zoomedCardOwned.level }}</span>
                <span class="v4-pill">{{ zoomedCardDef.roleTag }}</span>
              </div>
              <p v-if="zoomedFixedSlot.subtitle" class="zoom-sub-note">{{ zoomedFixedSlot.subtitle }}</p>
              <p class="zoom-desc">{{ zoomedCardDef.baseSummary }}</p>
              <p class="zoom-awake">
                <strong>{{ zoomedCardDef.awakeningName }}：</strong>{{ zoomedCardDef.awakeningSummary }}
              </p>
              <div v-if="zoomedCardOwned && zoomedCardGrade >= 2" class="zoom-evos">
                <span
                  v-for="(tk, idx) in EVOLUTION_TIER_KEYS"
                  :key="tk"
                  v-show="zoomedCardOwned.grade >= idx + 2 && zoomedCardOwned.evolutions[tk]"
                  class="v4-pill v4-pill-gold"
                >
                  {{ EVOLUTION_TIER_GRADES[idx] }}·{{ zoomedCardOwned.evolutions[tk] }}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div class="v4-modal-foot">
          <button
            type="button"
            class="v4-btn"
            @click="emit('inspect-card', zoomedFixedSlot!.cardId); zoomedFixedSlot = null"
          >
            查看完整详情
          </button>
          <button type="button" class="v4-btn v4-btn-primary" @click="zoomedFixedSlot = null">关闭</button>
        </div>
      </div>
    </div>

    <!-- Trait Detail Modal -->
    <div v-if="showTraitModal" class="v4-modal-backdrop" @click.self="showTraitModal = null">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <img
            v-if="getTraitArtUrl(showTraitModal)"
            :src="getTraitArtUrl(showTraitModal)"
            :alt="showTraitModal"
            class="modal-head-thumb"
          />
          <h3 class="v4-title" style="font-size: 17px">敌方特性 · {{ showTraitModal }}</h3>
        </div>
        <div class="v4-modal-body">
          <p style="margin: 0 0 8px">{{ TRAIT_BY_NAME[showTraitModal]?.rule }}</p>
          <p v-if="TRAIT_BY_NAME[showTraitModal]?.supplement" style="margin: 0; color: var(--text-sub); font-size: 13px">
            {{ TRAIT_BY_NAME[showTraitModal]?.supplement }}
          </p>
          <p style="margin: 10px 0 0; font-size: 12px; color: var(--gold)">
            可封印性：{{ TRAIT_BY_NAME[showTraitModal]?.sealable ? '可被镇天塔封印' : '弱点/固有机制（不可封印）' }}
          </p>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="showTraitModal = null">关闭</button>
        </div>
      </div>
    </div>

    <!-- Active Opportunities Modal -->
    <div v-if="showOppModal" class="v4-modal-backdrop" @click.self="showOppModal = false">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <h3 class="v4-title" style="font-size: 17px">当前生效机缘</h3>
        </div>
        <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 8px">
          <div v-for="o in activeOpps" :key="o.name" class="v4-panel opp-modal-item">
            <img
              v-if="getOpportunityArtUrl(o.name)"
              :src="getOpportunityArtUrl(o.name)"
              :alt="o.name"
              class="opp-modal-thumb"
            />
            <div style="flex: 1; min-width: 0">
              <div style="display: flex; justify-content: space-between; margin-bottom: 4px; gap: 6px">
                <strong style="color: var(--gold-bright)">{{ o.name }}</strong>
                <span class="v4-pill">{{ o.category }}</span>
              </div>
              <div style="font-size: 13px; color: var(--text-sub)">{{ o.detail }}</div>
            </div>
          </div>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="showOppModal = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- 万法随心 Designated Card Modal -->
    <div v-if="showWanfaModal" class="v4-modal-backdrop" @click.self="showWanfaModal = false">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <h3 class="v4-title" style="font-size: 17px">天道法则 · 万法随心</h3>
        </div>
        <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 8px">
          <div style="font-size: 13px; color: var(--text-sub)">
            每回合可指定 1 张已启用辅助牌立即置入手牌（不重复本命灵牌，不突破手牌上限）。
          </div>
          <div class="wanfa-pick-grid">
            <button
              v-for="cid in battle.enabledAuxIds"
              :key="cid"
              type="button"
              class="v4-btn v4-btn-sm"
              :class="{ 'v4-btn-primary': battle.flags.wanfaDesignatedCardId === cid }"
              @click="emit('designate-wanfa', cid); showWanfaModal = false"
            >
              {{ getCardDisplayName(cid, battle.cards[cid]?.grade ?? 0) }}
            </button>
          </div>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="showWanfaModal = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- Treasure Active Operation Modal -->
    <div v-if="activeTreasureModal" class="v4-modal-backdrop" @click.self="activeTreasureModal = null">
      <div class="v4-modal">
        <div class="v4-modal-head">
          <img
            :src="getCardArtUrl(activeTreasureModal, CARD_BY_ID[activeTreasureModal]?.artPath)"
            :alt="getCardDisplayName(activeTreasureModal, battle.cards[activeTreasureModal]?.grade ?? 0)"
            class="modal-head-thumb"
          />
          <h3 class="v4-title" style="font-size: 17px">
            法宝 · {{ getCardDisplayName(activeTreasureModal, battle.cards[activeTreasureModal]?.grade ?? 0) }}
          </h3>
        </div>
        <div class="v4-modal-body" style="display: flex; flex-direction: column; gap: 10px">
          <div style="font-size: 13px; color: var(--text-sub)">
            {{ CARD_BY_ID[activeTreasureModal]?.baseSummary }}
          </div>
          <div v-if="treasureFeedback" class="v4-pill v4-pill-gold">{{ treasureFeedback }}</div>

          <template v-if="activeTreasureModal === 'card_14'">
            <div class="v4-num">当前储灵：{{ battle.flags.gourdStoredQi }} / {{ battle.flags.gourdMaxStorage }}</div>
            <button
              type="button"
              class="v4-btn v4-btn-primary"
              :disabled="battle.flags.gourdUsedThisRound || battle.flags.gourdStoredQi <= 0 || battle.qi >= 100"
              @click="runTreasureAction({ treasureId: 'card_14', kind: 'transfer_qi' })"
            >
              引灵（转移储灵至神通能量）
            </button>
          </template>

          <template v-else-if="activeTreasureModal === 'card_15'">
            <div class="v4-num">剩余映照：{{ battle.flags.mirrorCloneUsesLeft }} ｜ 留影：{{ battle.flags.mirrorRetainUsesLeft }}</div>
            <div v-for="h in battle.hand.filter(x => !x.isMirror)" :key="h.uid" class="tre-row">
              <span>{{ CARD_BY_ID[h.cardId]?.name }}</span>
              <div style="display: flex; gap: 6px">
                <button
                  type="button"
                  class="v4-btn v4-btn-sm"
                  :disabled="battle.flags.mirrorCloneUsesLeft <= 0"
                  @click="runTreasureAction({ treasureId: 'card_15', kind: 'mirror_clone', targetUid: h.uid })"
                >
                  映照
                </button>
                <button
                  type="button"
                  class="v4-btn v4-btn-sm"
                  :disabled="battle.flags.mirrorRetainUsesLeft <= 0"
                  @click="runTreasureAction({ treasureId: 'card_15', kind: 'retain_card', targetUid: h.uid })"
                >
                  留影
                </button>
              </div>
            </div>
          </template>

          <template v-else-if="activeTreasureModal === 'card_16'">
            <div class="v4-num">剩余镇封次数：{{ battle.flags.towerSealUsesLeft }}</div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px">
              <button
                v-for="t in sealableEnemyTraits"
                :key="t"
                type="button"
                class="v4-btn v4-btn-sm"
                :class="{ 'v4-btn-primary': chosenSealTraits.includes(t) }"
                @click="toggleSealTrait(t)"
              >
                {{ t }}
              </button>
            </div>
            <button
              type="button"
              class="v4-btn v4-btn-primary"
              :disabled="battle.flags.towerSealUsesLeft <= 0 || chosenSealTraits.length === 0"
              @click="runTreasureAction({ treasureId: 'card_16', kind: 'seal_traits', traitNames: chosenSealTraits.slice() }); chosenSealTraits = []"
            >
              镇封所选能力
            </button>
          </template>

          <template v-else-if="activeTreasureModal === 'card_17'">
            <div class="v4-num">剩余炼法次数：{{ battle.flags.cauldronRefineUsesLeft }}</div>
            <div v-for="h in battle.hand.filter(x => !x.isMirror)" :key="h.uid" class="tre-row">
              <span>{{ CARD_BY_ID[h.cardId]?.name }}</span>
              <button
                type="button"
                class="v4-btn v4-btn-sm"
                :disabled="battle.flags.cauldronRefineUsesLeft <= 0"
                @click="runTreasureAction({ treasureId: 'card_17', kind: 'refine_card', targetUid: h.uid })"
              >
                炼法强化
              </button>
            </div>
          </template>

          <template v-else-if="activeTreasureModal === 'card_18'">
            <div class="v4-num">当前时光：{{ Math.floor(battle.flags.wheelTime) }} / 100</div>
            <button
              v-if="hasAwakening(battle, 'card_18')"
              type="button"
              class="v4-btn"
              @click="runTreasureAction({ treasureId: 'card_18', kind: 'extend_buff' })"
            >
              回溯：延长临时增益
            </button>
            <button
              v-if="hasEvo(battle, 'card_18', 1, 'B')"
              type="button"
              class="v4-btn"
              @click="runTreasureAction({ treasureId: 'card_18', kind: 'recover_buff' })"
            >
              逆流：恢复上轮增益（30时光）
            </button>
            <button
              v-if="hasEvo(battle, 'card_18', 3, 'B')"
              type="button"
              class="v4-btn"
              @click="runTreasureAction({ treasureId: 'card_18', kind: 'undo_enemy_defense' })"
            >
              逆流：撤销敌方最近防御增益（50时光）
            </button>
            <button
              v-if="hasEvo(battle, 'card_18', 2, 'C')"
              type="button"
              class="v4-btn v4-btn-primary"
              @click="runTreasureAction({ treasureId: 'card_18', kind: 'add_attack' })"
            >
              续命：出招次数+1（{{ hasEvo(battle, 'card_18', 4, 'C') ? 60 : 80 }}时光）
            </button>
          </template>
        </div>
        <div class="v4-modal-foot">
          <button type="button" class="v4-btn" @click="emit('inspect-card', activeTreasureModal!); activeTreasureModal = null">
            卡牌详情
          </button>
          <button type="button" class="v4-btn v4-btn-primary" @click="activeTreasureModal = null">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.battle-screen {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  padding-bottom: calc(var(--nav-height) + var(--safe-bottom));
  overflow: hidden;
  background: #080C15;
}

.battle-screen.impact-shake {
  animation: heavyImpactShake 0.24s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

.battle-screen.impact-shake-light {
  animation: lightImpactShake 0.15s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

@keyframes lightImpactShake {
  0%, 100% { transform: translate3d(0, 0, 0); }
  25% { transform: translate3d(-2px, 1px, 0); }
  55% { transform: translate3d(2px, -1px, 0); }
  80% { transform: translate3d(-1px, 0, 0); }
}

@keyframes heavyImpactShake {
  0%, 100% { transform: translate3d(0, 0, 0); }
  18% { transform: translate3d(-4px, 2px, 0); }
  38% { transform: translate3d(4px, -2px, 0); }
  58% { transform: translate3d(-3px, 1px, 0); }
  78% { transform: translate3d(2px, -1px, 0); }
}

/* Central Synthesis Callout: 「本招伤害 N」 clearly synthesized BEFORE enemy HP drops! */
.strike-synth-callout {
  position: absolute;
  left: 50%;
  top: 40%;
  transform: translate(-50%, -50%);
  z-index: 28;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 10px 24px 11px;
  border-radius: 12px;
  background: radial-gradient(ellipse at center, rgba(36, 26, 14, 0.96) 0%, rgba(12, 16, 28, 0.95) 100%);
  border: 2px solid #FFE29E;
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.85), 0 0 26px rgba(255, 210, 118, 0.52);
  cursor: pointer;
  animation: synthPopIn 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.strike-synth-callout.is-heavy {
  border-color: #FFAE7A;
  box-shadow: 0 14px 38px rgba(0, 0, 0, 0.88), 0 0 32px rgba(244, 118, 62, 0.68);
}

.ssc-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #EBD4A6;
  letter-spacing: 2px;
}

.ssc-num {
  font-family: var(--font-serif);
  font-size: 40px;
  font-weight: 900;
  line-height: 1;
  color: #FFF0BC;
  text-shadow: 0 2px 14px rgba(242, 126, 46, 0.9), 0 0 18px rgba(255, 224, 138, 0.72);
}

@keyframes synthPopIn {
  0% { opacity: 0; transform: translate(-50%, -35%) scale(0.72); }
  70% { opacity: 1; transform: translate(-50%, -52%) scale(1.06); }
  100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}

/* Elemental light streak traveling from hand zone -> enemy */
.strike-projectile-layer {
  position: absolute;
  inset: 0;
  z-index: 25;
  pointer-events: none;
  overflow: hidden;
}

.strike-projectile-beam {
  position: absolute;
  left: 50%;
  top: 56%;
  width: 10px;
  height: 132px;
  border-radius: 999px;
  transform: translate(-50%, 0);
  background: linear-gradient(
    180deg,
    #FFFFFF 0%,
    var(--proj-color, #FFE08A) 34%,
    rgba(255, 224, 138, 0.28) 76%,
    transparent 100%
  );
  box-shadow: 0 0 18px var(--proj-color, #FFE08A), 0 0 34px var(--proj-color, #FFE08A);
  animation: strikeBeamFlight 0.185s cubic-bezier(0.16, 0.88, 0.3, 1) forwards;
}

.strike-projectile-orb {
  position: absolute;
  left: 50%;
  top: 56%;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle, #FFFFFF 0%, var(--proj-color, #FFE08A) 58%, transparent 100%);
  box-shadow: 0 0 16px #FFFFFF, 0 0 28px var(--proj-color, #FFE08A);
  animation: strikeOrbFlight 0.185s cubic-bezier(0.16, 0.88, 0.3, 1) forwards;
}

.strike-projectile-layer.is-fast .strike-projectile-beam,
.strike-projectile-layer.is-fast .strike-projectile-orb {
  animation-duration: 0.13s;
}

@keyframes strikeBeamFlight {
  0% {
    top: 62%;
    opacity: 0.25;
    transform: translate(-50%, 0) scaleY(0.55) scaleX(0.8);
  }
  25% {
    opacity: 1;
    transform: translate(-50%, 0) scaleY(1.18) scaleX(1.1);
  }
  100% {
    top: 12%;
    opacity: 0.92;
    transform: translate(-50%, 0) scaleY(0.82) scaleX(1.25);
  }
}

@keyframes strikeOrbFlight {
  0% {
    top: 62%;
    opacity: 0.4;
    transform: translate(-50%, -50%) scale(0.75);
  }
  30% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1.18);
  }
  100% {
    top: 15%;
    opacity: 1;
    transform: translate(-50%, -50%) scale(1.42);
  }
}

.battle-scene-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center top;
  opacity: 0.42;
  pointer-events: none;
  z-index: 0;
}

.battle-scene-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 12, 22, 0.35) 0%, rgba(8, 12, 22, 0.78) 42%, rgba(8, 12, 22, 0.95) 100%);
  pointer-events: none;
  z-index: 0;
}

.enemy-stage,
.fixed-strip,
.hand-zone,
.action-zone {
  position: relative;
  z-index: 2;
}

/* ===== 1. Enemy Hero Stage (Reference Image 28) ===== */
.enemy-stage {
  position: relative;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.battle-hud-top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: calc(max(6px, var(--safe-top))) calc(var(--host-safe-tr) + 8px) 4px 10px;
  background: linear-gradient(180deg, rgba(6, 10, 18, 0.85) 0%, rgba(6, 10, 18, 0) 100%);
}

.tb-left,
.tb-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.tb-realm {
  font-family: var(--font-serif);
  font-size: 13px;
  font-weight: 700;
  color: var(--gold-bright);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
}

.hud-tag {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 3px;
  white-space: nowrap;
}
.hud-safe { background: rgba(20, 62, 42, 0.72); color: #B4ECCB; }
.hud-gold { background: rgba(110, 82, 38, 0.72); color: var(--gold-bright); }
.hud-danger { background: rgba(128, 30, 30, 0.78); color: #FFB4B0; }

.cur-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--text);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
}

.opp-chip-btn {
  min-width: 44px;
  min-height: 44px;
  padding: 0 8px;
  border: none;
  background: transparent;
  color: var(--gold-bright);
  font-size: 12px;
  font-weight: 700;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95);
  cursor: pointer;
}

.enemy-hero-visual {
  position: relative;
  height: clamp(134px, 21dvh, 186px);
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 45%, rgba(45, 36, 26, 0.5), rgba(8, 12, 21, 0.95) 75%);
}

.enemy-hero-visual.is-standee-stage {
  height: clamp(168px, 24dvh, 208px);
  background: #0B1220;
}

.enemy-hero-visual.enemy-hitpause .enemy-hero-art,
.enemy-hero-visual.enemy-hitpause .enemy-scene-center {
  transform: scale(1.016);
  filter: brightness(1.42) contrast(1.08) drop-shadow(0 0 18px rgba(255, 224, 150, 0.72));
  transition: none;
}

.enemy-hero-visual.enemy-recoil .enemy-hero-art,
.enemy-hero-visual.enemy-recoil .enemy-scene-center {
  transform: scale(1.032) translateY(-6px);
  filter: brightness(1.24) drop-shadow(0 0 16px rgba(255, 194, 118, 0.62));
  transition: transform 0.085s cubic-bezier(0.2, 0.9, 0.3, 1), filter 0.14s ease;
}

.enemy-hero-visual.enemy-heavy-recoil .enemy-hero-art,
.enemy-hero-visual.enemy-heavy-recoil .enemy-scene-center {
  transform: scale(1.055) translateY(-10px);
  filter: brightness(1.44) drop-shadow(0 0 24px rgba(255, 128, 72, 0.85));
}

.enemy-scene-center {
  position: relative;
  z-index: 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 8px 18px;
  margin-top: 10px;
  border-radius: 10px;
  background: radial-gradient(ellipse at center, rgba(10, 15, 26, 0.72) 0%, rgba(10, 15, 26, 0.18) 80%, transparent 100%);
  pointer-events: none;
  transition: transform 0.16s ease, filter 0.16s ease;
}

.enemy-scene-name {
  font-family: var(--font-serif);
  font-size: 28px;
  line-height: 1.12;
  font-weight: 800;
  letter-spacing: 3px;
  color: var(--gold-bright);
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.95), 0 0 18px rgba(232, 196, 123, 0.45);
}

.enemy-scene-sub {
  justify-content: center;
}

.impact-hitpause-ring {
  position: absolute;
  left: 50%;
  top: 44%;
  z-index: 6;
  width: 76px;
  height: 76px;
  border-radius: 50%;
  border: 3px solid var(--proj-color, #FFE08A);
  box-shadow: 0 0 22px var(--proj-color, #FFE08A), inset 0 0 14px rgba(255, 255, 255, 0.7);
  transform: translate(-50%, -50%) scale(0.45);
  pointer-events: none;
  animation: hitPauseRing 0.075s ease-out forwards;
}

@keyframes hitPauseRing {
  0% { opacity: 1; transform: translate(-50%, -50%) scale(0.42); }
  100% { opacity: 0.92; transform: translate(-50%, -50%) scale(1.18); }
}

/* Layer 1: Distant celestial mountain scene backdrop */
.enemy-stage-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
  background-size: cover;
  background-position: center 10%;
  opacity: 0.94;
  filter: brightness(0.95) contrast(1.06);
  pointer-events: none;
}

/* Soft outer framing vignette ONLY — keeps celestial halo & distant peaks vividly visible behind character */
.enemy-stage-atmos {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    linear-gradient(180deg, rgba(6, 10, 18, 0.56) 0%, rgba(6, 10, 18, 0.04) 26%, rgba(6, 10, 18, 0) 68%, rgba(8, 12, 22, 0.58) 100%),
    linear-gradient(90deg, rgba(6, 10, 18, 0.48) 0%, transparent 22%, transparent 78%, rgba(6, 10, 18, 0.48) 100%);
}

/* Centered portrait seamlessly melted into the scene via mask + vignette (fallback for non-standee enemies) */
.enemy-hero-art {
  position: relative;
  z-index: 2;
  width: min(68%, 248px);
  height: 100%;
  object-fit: cover;
  object-position: center 18%;
  display: block;
  -webkit-mask-image: radial-gradient(ellipse 68% 82% at 50% 44%, #000 52%, transparent 100%);
  mask-image: radial-gradient(ellipse 68% 82% at 50% 44%, #000 52%, transparent 100%);
  transition: transform 0.16s ease, filter 0.16s ease;
}

/* Layer 2: Horizontal half-body transparent battle standee (no box border, no mask clipping!) */
.enemy-hero-art.is-standee {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 6%;
  -webkit-mask-image: none;
  mask-image: none;
  filter: drop-shadow(0 4px 16px rgba(0, 0, 0, 0.65));
}

/* Layer 3: Subtle foreground mist wisps drifting across lower robes (never obscures face) */
.enemy-fg-mist {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 30%;
  z-index: 3;
  pointer-events: none;
  background:
    radial-gradient(ellipse 52% 80% at 14% 100%, rgba(188, 206, 232, 0.24) 0%, transparent 72%),
    radial-gradient(ellipse 54% 75% at 86% 100%, rgba(196, 212, 236, 0.22) 0%, transparent 72%),
    radial-gradient(ellipse 70% 60% at 50% 108%, rgba(212, 184, 134, 0.16) 0%, transparent 70%),
    linear-gradient(180deg, transparent 0%, rgba(10, 14, 24, 0.56) 100%);
}

.enemy-stage-fade {
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
  background:
    linear-gradient(90deg, rgba(7, 11, 19, 0.9) 0%, rgba(7, 11, 19, 0.25) 26%, rgba(7, 11, 19, 0) 50%, rgba(7, 11, 19, 0.28) 74%, rgba(7, 11, 19, 0.9) 100%),
    linear-gradient(180deg, rgba(7, 11, 19, 0.45) 0%, rgba(7, 11, 19, 0) 30%, rgba(7, 11, 19, 0) 70%, rgba(7, 11, 19, 0.88) 100%);
}

.enemy-fx-layer {
  position: absolute;
  inset: 0;
  z-index: 6;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

.inline-hit-callout {
  position: absolute;
  left: 50%;
  top: 44%;
  transform: translate(-50%, -50%);
  z-index: 7;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 5px 14px;
  border-radius: 10px;
  background: rgba(12, 16, 28, 0.88);
  border: 1px solid rgba(255, 220, 142, 0.82);
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.82), 0 0 16px rgba(255, 210, 118, 0.28);
  animation: hitPopHold 0.68s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.inline-hit-callout.is-heavy {
  border-color: rgba(255, 152, 88, 0.96);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.86), 0 0 24px rgba(255, 118, 56, 0.56);
}

.ihc-badges {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ihc-tag {
  padding: 0 5px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 800;
  color: #FFF4DC;
  background: rgba(168, 86, 32, 0.85);
  border: 1px solid rgba(255, 206, 128, 0.72);
}

.ihc-crit {
  background: linear-gradient(180deg, #D94538, #9A1E24);
  color: #FFF7E0;
}

.ihc-dmg {
  font-family: var(--font-serif);
  font-size: 30px;
  font-weight: 900;
  line-height: 1.04;
  color: #FFE49E;
  text-shadow: 0 2px 10px rgba(235, 92, 42, 0.84), 0 0 14px rgba(255, 214, 120, 0.62);
}

.inline-hit-callout.is-heavy .ihc-dmg {
  font-size: 34px;
  color: #FFF0B8;
  text-shadow: 0 2px 14px rgba(235, 62, 32, 0.95), 0 0 18px rgba(255, 186, 92, 0.78);
}

.ihc-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  color: #F5E6CC;
  white-space: nowrap;
}

.ihc-actual {
  color: #FFB482;
}

@keyframes hitPopHold {
  0% { opacity: 0; transform: translate(-50%, -26%) scale(0.76); }
  22% { opacity: 1; transform: translate(-50%, -52%) scale(1.08); }
  38% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  100% { opacity: 1; transform: translate(-50%, -54%) scale(1); }
}

.enemy-side-left {
  position: absolute;
  left: 10px;
  bottom: 8px;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 44%;
  pointer-events: none;
}

/* On horizontal standee stage, anchor name plaque cleanly in upper-left open sky (never blocking face or raised hand!) */
.enemy-side-left.is-standee {
  top: 40px;
  bottom: auto;
  left: 10px;
  padding: 4px 8px;
  border-radius: 6px;
  border-left: 2px solid var(--gold-bright);
  background: linear-gradient(90deg, rgba(8, 12, 22, 0.78) 0%, rgba(8, 12, 22, 0.25) 100%);
  max-width: 34%;
}

.enemy-name {
  font-family: var(--font-serif);
  font-size: 20px;
  line-height: 1.15;
  font-weight: 800;
  color: var(--gold-bright);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.95), 0 0 12px rgba(232, 196, 123, 0.35);
}

.enemy-sub-line {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
}

.enemy-quality-txt {
  color: var(--gold);
  font-weight: 700;
}

.enemy-realm {
  color: var(--text-sub);
}

.enemy-side-right {
  position: absolute;
  right: 8px;
  top: 58px;
  bottom: 0;
  z-index: 4;
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: flex-end;
  align-content: flex-end;
  justify-content: flex-end;
  gap: 2px;
  max-width: 58%;
}

/* On standee stage, anchor trait badges cleanly in upper-right open sky below 56px safe zone */
.enemy-side-right.is-standee {
  top: 58px;
  bottom: auto;
  flex-direction: column;
  align-items: flex-end;
  align-content: flex-end;
  max-width: 34%;
}

.trait-tag {
  min-width: 44px;
  min-height: 44px;
  padding: 0 2px;
  margin: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding-bottom: 6px;
}

.enemy-side-right.is-standee .trait-tag {
  align-items: center;
  padding-bottom: 0;
}

.trait-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 5px;
  background: rgba(10, 15, 26, 0.8);
  border: 1px solid rgba(212, 168, 96, 0.45);
  border-left: 2px solid var(--gold-bright);
  color: #FFF4DF;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
}

.trait-mini-icon {
  width: 15px;
  height: 15px;
  border-radius: 3px;
  object-fit: cover;
  flex-shrink: 0;
}

.trait-tag.sealed .trait-label {
  opacity: 0.45;
  text-decoration: line-through;
}

.resist-chip,
.debuff-chip {
  padding: 1px 6px;
  margin-top: 2px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(10, 15, 25, 0.78);
  color: var(--gold-bright);
}

.debuff-chip {
  color: #B4ECCB;
}

/* HP bar hugging lower edge of portrait */
.enemy-hp-bar {
  position: relative;
  height: 22px;
  background: linear-gradient(180deg, #1E0B10 0%, #11060A 100%);
  border-top: 1px solid rgba(232, 196, 123, 0.72);
  border-bottom: 1px solid rgba(212, 168, 96, 0.65);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
  overflow: hidden;
  transition: box-shadow 0.14s ease, border-color 0.14s ease;
}

.enemy-hp-bar.hp-hit-flash {
  border-top-color: #FFF0B8;
  border-bottom-color: #FFB46E;
  box-shadow: 0 0 16px rgba(255, 190, 96, 0.72);
}

.enemy-hp-ghost {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: linear-gradient(90deg, rgba(255, 232, 168, 0.92) 0%, rgba(242, 198, 108, 0.84) 100%);
  box-shadow: 0 0 10px rgba(255, 224, 140, 0.55);
  transition: width 0.38s cubic-bezier(0.22, 1, 0.36, 1);
}

.enemy-hp-ghost.no-transition {
  transition: none;
}

.enemy-hp-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: linear-gradient(90deg, #8F1E22 0%, #D94538 70%, #F27D52 100%);
  box-shadow: 0 0 12px rgba(235, 88, 66, 0.65);
  transition: width 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.enemy-hp-fill.is-raf-rolling {
  transition: none;
}

/* Floating enemy damage pop on exact impact beat (e.g. -96) */
.enemy-hit-pop {
  position: absolute;
  left: 50%;
  top: 44%;
  transform: translate(-50%, -50%);
  z-index: 16;
  pointer-events: none;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  animation: enemyHitPopFloat 0.92s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.ehp-tag {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  color: #FFF2C8;
  background: rgba(16, 10, 6, 0.86);
  border: 1px solid rgba(255, 212, 118, 0.72);
  white-space: nowrap;
}

.ehp-num {
  font-family: var(--font-serif);
  font-size: 32px;
  font-weight: 900;
  line-height: 1;
  color: #FFF4DC;
  -webkit-text-stroke: 1.2px rgba(108, 18, 12, 0.9);
  text-shadow:
    0 2px 12px rgba(226, 62, 42, 0.95),
    0 0 22px rgba(255, 198, 92, 0.75);
}

.enemy-hit-pop.is-heavy .ehp-num {
  font-size: 38px;
  color: #FFE49E;
  text-shadow:
    0 2px 14px rgba(238, 72, 34, 0.98),
    0 0 28px rgba(255, 214, 112, 0.88);
}

.enemy-hit-pop.is-kill .ehp-num {
  font-size: 40px;
  color: #FFF2BC;
}

@keyframes enemyHitPopFloat {
  0% {
    opacity: 0;
    transform: translate(-50%, -20%) scale(0.68);
  }
  18% {
    opacity: 1;
    transform: translate(-50%, -56%) scale(1.16);
  }
  38% {
    opacity: 1;
    transform: translate(-50%, -68%) scale(1);
  }
  78% {
    opacity: 0.96;
    transform: translate(-50%, -84%) scale(0.98);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -104%) scale(0.94);
  }
}

.enemy-shield-fill {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 4px;
  background: linear-gradient(90deg, #5BA8E0, #A8E2FF);
  transition: width 0.35s ease;
}

.enemy-hp-overlay {
  position: relative;
  z-index: 2;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 12px;
  font-weight: 700;
  color: #FFF4E0;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95);
}

.shield-txt {
  color: #A8E2FF;
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.enemy-hero-visual.enemy-defeated .enemy-hero-art,
.enemy-hero-visual.enemy-defeated .enemy-scene-center {
  filter: grayscale(0.55) brightness(0.68);
  transform: scale(0.97) translateY(3px);
  transition: filter 0.28s ease, transform 0.28s ease;
}

.ihc-kill {
  background: linear-gradient(180deg, #E8B044, #A65E18);
  color: #1A0E04;
  border-color: #FFF0B8;
}

.ihc-overflow {
  font-size: 11px;
  font-weight: 700;
  color: #FFB888;
  white-space: nowrap;
}

/* ===== Balatro-Style Flying Contribution Tokens ===== */
.flying-token-layer {
  position: absolute;
  inset: 0;
  z-index: 36;
  pointer-events: none;
  overflow: hidden;
}

.flying-score-token {
  position: absolute;
  left: 0;
  top: 0;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 900;
  white-space: nowrap;
  background: rgba(8, 12, 22, 0.94);
  border: 1px solid rgba(255, 226, 146, 0.88);
  color: #FFE596;
  box-shadow: 0 0 14px rgba(255, 214, 118, 0.65), 0 4px 10px rgba(0, 0, 0, 0.78);
  animation: score-token-fly 0.28s cubic-bezier(0.22, 0.9, 0.34, 1) forwards;
}

.flying-score-token.ft-mul,
.flying-score-token.ft-res {
  border-color: rgba(122, 235, 255, 0.9);
  color: #8BF0FF;
  box-shadow: 0 0 14px rgba(102, 224, 255, 0.68), 0 4px 10px rgba(0, 0, 0, 0.78);
}

.flying-score-token.ft-util {
  border-color: rgba(146, 247, 200, 0.85);
  color: #9BF8CC;
}

.flying-score-token.ft-neg {
  border-color: rgba(242, 118, 110, 0.9);
  color: #FFB4AE;
}

@keyframes score-token-fly {
  0% {
    opacity: 0.2;
    transform: translate3d(calc(var(--fx-from-x) - 50%), calc(var(--fx-from-y) - 50%), 0) scale(0.75);
  }
  28% {
    opacity: 1;
    transform: translate3d(
      calc((var(--fx-from-x) * 0.65 + var(--fx-to-x) * 0.35) - 50%),
      calc((var(--fx-from-y) * 0.65 + var(--fx-to-y) * 0.35) - 68%),
      0
    ) scale(1.14);
  }
  100% {
    opacity: 0;
    transform: translate3d(calc(var(--fx-to-x) - 50%), calc(var(--fx-to-y) - 50%), 0) scale(0.84);
  }
}

/* ===== Stable Central Balatro-Style Scoring Stage (Tier 1 / Tier 2 / Tier 3 Escalation!) ===== */
.strike-stage-hud {
  position: absolute;
  left: 50%;
  top: 262px;
  transform: translate(-50%, -50%);
  z-index: 28;
  width: min(88vw, 316px);
  padding: 6px 12px 6px;
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(14, 21, 35, 0.95) 0%, rgba(7, 11, 20, 0.97) 100%);
  border: 1.4px solid rgba(212, 175, 106, 0.64);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(255, 228, 168, 0.16);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.22s ease, transform 0.2s ease;
}

/* Tier 2 (强力一击): golden filigree ignites, warmer glow */
.strike-stage-hud.tier-2 {
  border-color: #FFD978;
  box-shadow:
    0 0 22px rgba(255, 208, 104, 0.44),
    0 12px 34px rgba(0, 0, 0, 0.86),
    inset 0 0 14px rgba(255, 214, 118, 0.16);
}

/* Tier 3 (高爆发): deep golden-cyan burst aura + orbiting sword-qi streaks OUTSIDE digits! */
.strike-stage-hud.tier-3 {
  border-color: #FFF0AE;
  background: linear-gradient(180deg, rgba(32, 24, 14, 0.97) 0%, rgba(10, 14, 26, 0.98) 100%);
  box-shadow:
    0 0 34px rgba(255, 194, 78, 0.65),
    0 0 18px rgba(116, 226, 255, 0.35),
    0 14px 38px rgba(0, 0, 0, 0.9),
    inset 0 0 18px rgba(255, 220, 128, 0.22);
}

.strike-stage-hud.is-locked {
  transform: translate(-50%, -50%) scale(1.045);
}

.burst-orbit-ring {
  position: absolute;
  inset: -10px;
  border-radius: 18px;
  pointer-events: none;
  overflow: visible;
}

.orbit-streak {
  position: absolute;
  inset: 0;
  border-radius: 18px;
  border: 1.5px solid transparent;
}

.orbit-streak.s1 {
  border-top-color: #FFE492;
  border-right-color: rgba(255, 212, 108, 0.45);
  filter: drop-shadow(0 0 6px rgba(255, 214, 118, 0.85));
  animation: orbit-spin 1.15s linear infinite;
}

.orbit-streak.s2 {
  inset: -4px;
  border-bottom-color: #7CEBFF;
  border-left-color: rgba(124, 235, 255, 0.45);
  filter: drop-shadow(0 0 6px rgba(124, 235, 255, 0.85));
  animation: orbit-spin 1.45s linear reverse infinite;
}

.orbit-streak.s3 {
  inset: 2px;
  border-top-color: rgba(255, 248, 210, 0.7);
  animation: orbit-pulse 0.7s ease-in-out infinite alternate;
}

@keyframes orbit-spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

@keyframes orbit-pulse {
  0% { opacity: 0.35; }
  100% { opacity: 0.9; }
}

.ss-formula-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
}

.sb-col {
  flex: 1 1 0;
  min-width: 96px;
  height: 34px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(154, 124, 72, 0.44);
  background: rgba(8, 12, 22, 0.88);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  transition: border-color 0.14s ease, box-shadow 0.14s ease, transform 0.14s ease, background 0.14s ease;
}

.sb-power {
  color: #FFE28A;
}

.sb-mul {
  color: #7AEBFF;
}

.sb-icon {
  flex-shrink: 0;
}

.sb-val {
  font-family: var(--font-serif);
  font-size: 19px;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.sb-col.sb-power.is-lit {
  border-color: #FFE49E;
  background: linear-gradient(180deg, rgba(96, 68, 22, 0.92), rgba(44, 30, 10, 0.94));
  box-shadow: 0 0 15px rgba(255, 214, 118, 0.56);
}

.sb-col.sb-mul.is-lit {
  border-color: #8CE2FF;
  background: linear-gradient(180deg, rgba(20, 66, 98, 0.92), rgba(10, 34, 54, 0.94));
  box-shadow: 0 0 15px rgba(118, 214, 255, 0.56);
}

.sb-col.sb-mul.is-res {
  border-color: #FFD878;
  background: linear-gradient(180deg, rgba(112, 64, 18, 0.96), rgba(56, 30, 10, 0.96));
  box-shadow: 0 0 20px rgba(255, 198, 88, 0.72);
}

.sb-col.sb-mul.is-res .sb-val {
  color: #FFF0B8;
}

.sb-col.is-bump {
  animation: sb-slot-bump 0.2s cubic-bezier(0.2, 1.4, 0.4, 1);
}

@keyframes sb-slot-bump {
  0% { transform: scale(1); }
  45% { transform: scale(1.12); }
  100% { transform: scale(1.03); }
}

.sb-op {
  font-family: var(--font-serif);
  font-size: 17px;
  font-weight: 800;
  color: var(--gold);
}

.ss-total-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
}

.ss-total-lbl {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 700;
  color: rgba(232, 214, 182, 0.84);
  letter-spacing: 0.08em;
}

.ss-total-num {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  animation: score-total-pop 0.22s cubic-bezier(0.2, 1.38, 0.35, 1);
}

.ss-total-main {
  position: relative;
  z-index: 2;
  font-family: var(--font-serif);
  font-size: 29px;
  font-weight: 900;
  line-height: 1.02;
  color: #FFF6DC;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.92), 0 0 12px rgba(255, 224, 146, 0.35);
}

.strike-stage-hud.tier-2 .ss-total-main {
  font-size: 32px;
  color: #FFE496;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.95), 0 0 18px rgba(255, 206, 92, 0.65);
}

.strike-stage-hud.tier-3 .ss-total-main {
  font-size: 35px;
  color: #FFF3BF;
  text-shadow:
    0 2px 10px rgba(0, 0, 0, 0.98),
    0 0 22px rgba(255, 196, 72, 0.85),
    0 0 34px rgba(255, 142, 54, 0.55);
}

/* Tier 3 luminous score trail/echo strictly behind the crisp foreground number */
.ss-total-echo {
  position: absolute;
  inset: 0;
  z-index: 1;
  font-family: var(--font-serif);
  font-size: 35px;
  font-weight: 900;
  line-height: 1.02;
  color: rgba(255, 196, 78, 0.45);
  filter: blur(3px);
  transform: scale(1.14);
  pointer-events: none;
}

@keyframes score-total-pop {
  0% { transform: scale(0.86); }
  55% { transform: scale(1.13); }
  100% { transform: scale(1); }
}

.ss-reason-row {
  min-height: 19px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ss-reason-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  color: #EAE0CE;
  background: rgba(18, 26, 42, 0.86);
  border: 1px solid rgba(164, 142, 98, 0.38);
  white-space: nowrap;
}

.ss-reason-pill strong {
  color: #FFE49E;
}

.ss-reason-pill.is-res {
  border-color: rgba(255, 214, 118, 0.85);
  background: rgba(102, 58, 16, 0.9);
  color: #FFF4D4;
}

.ss-reason-pill.is-neg {
  border-color: rgba(238, 108, 100, 0.82);
  background: rgba(94, 24, 24, 0.88);
  color: #FFC6C0;
}

.ss-reason-pill.is-lock {
  border-color: rgba(255, 224, 146, 0.72);
  color: #FFE8A8;
}

/* Independent "破敌" (Lethal Break) Crack Light on Enemy HP Bar while remaining cards keep scoring! */
.enemy-hp-bar.hp-lethal-cracked {
  box-shadow: 0 0 18px rgba(255, 116, 72, 0.85), inset 0 0 10px rgba(255, 232, 162, 0.72);
  border-color: #FFD978;
}

.hp-crack-fissure {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  background:
    repeating-linear-gradient(
      -55deg,
      transparent 0px,
      transparent 16px,
      rgba(255, 242, 186, 0.72) 16px,
      rgba(255, 146, 78, 0.92) 18.5px,
      transparent 20px
    );
  animation: hp-crack-pulse 0.45s ease-in-out infinite alternate;
}

@keyframes hp-crack-pulse {
  0% { opacity: 0.45; }
  100% { opacity: 0.95; }
}

.hp-break-badge {
  display: inline-flex;
  align-items: center;
  padding: 0 7px;
  border-radius: 4px;
  background: linear-gradient(180deg, #FFE494, #E07A28);
  color: #1A0B02;
  font-family: var(--font-serif);
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.08em;
  box-shadow: 0 0 10px rgba(255, 194, 72, 0.9);
  animation: score-total-pop 0.25s cubic-bezier(0.2, 1.4, 0.4, 1);
}

.fixed-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: linear-gradient(180deg, rgba(16, 22, 34, 0.92) 0%, rgba(10, 14, 24, 0.86) 100%);
  border-bottom: 1px solid rgba(121, 97, 58, 0.45);
  overflow-x: auto;
  flex-shrink: 0;
  scrollbar-width: none;
}

.fixed-strip::-webkit-scrollbar {
  display: none;
}

.fixed-chip {
  flex: 1 0 auto;
  min-width: 72px;
  min-height: 44px;
  padding: 3px 6px;
  border-radius: 5px;
  border: 1px solid rgba(121, 97, 58, 0.35);
  background: rgba(12, 18, 29, 0.72);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.14s ease, box-shadow 0.14s ease, transform 0.14s ease, background 0.14s ease;
}

.fixed-chip.is-source-lit {
  border-color: #FFE496;
  background: linear-gradient(180deg, rgba(102, 74, 26, 0.92), rgba(44, 30, 12, 0.95));
  box-shadow: 0 0 16px rgba(255, 214, 118, 0.72);
  transform: translateY(-2px) scale(1.04);
  z-index: 4;
}

.fixed-chip:hover {
  border-color: var(--gold);
}

.treasure-chip {
  border-color: rgba(232, 196, 123, 0.65);
  background: rgba(92, 68, 32, 0.28);
}

.fc-thumb {
  width: 26px;
  height: 26px;
  border-radius: 4px;
  object-fit: cover;
  border: 1px solid rgba(232, 196, 123, 0.55);
  flex-shrink: 0;
}

.fc-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--gold-bright);
  white-space: nowrap;
}

/* ===== 3. Hand Zone (5 cards = 3+2 centered; >6 scrolls ONLY hand-zone) ===== */
.hand-zone {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 4px 10px 4px;
  overflow-y: auto;
  overflow-x: hidden;
}

.hand-fx-anchor {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 12;
}

.hand-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 24px;
  min-height: 24px;
  margin-bottom: 4px;
  flex-shrink: 0;
}

/* Narrow In-Battle Settlement Ribbon (replaces hand-header text with ZERO layout shift) */
.strike-ribbon {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  overflow: hidden;
  white-space: nowrap;
}

.sr-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
  flex-shrink: 0;
  border: 1px solid rgba(232, 196, 123, 0.45);
  background: rgba(12, 18, 30, 0.9);
  color: #F4E8D2;
  animation: ribbonChipIn 0.16s cubic-bezier(0.18, 0.9, 0.3, 1) both;
}

.sr-card {
  border-color: rgba(212, 168, 96, 0.42);
}

.sr-card.sr-lit {
  border-color: var(--gold-bright);
  background: linear-gradient(180deg, rgba(64, 48, 22, 0.96), rgba(32, 24, 12, 0.96));
  box-shadow: 0 0 10px rgba(242, 206, 130, 0.45);
}

.sr-name {
  font-weight: 700;
  color: #FFF4DF;
}

.sr-val {
  font-weight: 800;
  color: var(--gold-bright);
}

.sr-power {
  border-color: rgba(255, 224, 140, 0.85);
  background: linear-gradient(180deg, rgba(62, 46, 18, 0.96), rgba(30, 22, 10, 0.96));
  color: #FFE9AA;
  box-shadow: 0 0 10px rgba(255, 214, 118, 0.38);
}

.sr-mul {
  border-color: rgba(132, 214, 255, 0.78);
  background: rgba(16, 44, 68, 0.92);
  color: #B6E7FF;
}

.sr-res {
  border-color: rgba(255, 198, 104, 0.88);
  background: linear-gradient(180deg, rgba(84, 52, 18, 0.95), rgba(44, 26, 10, 0.95));
  color: #FFE49E;
  box-shadow: 0 0 10px rgba(255, 188, 86, 0.42);
}

.sr-crit {
  border-color: rgba(255, 128, 92, 0.92);
  background: linear-gradient(180deg, rgba(138, 34, 30, 0.95), rgba(76, 18, 18, 0.95));
  color: #FFD6C8;
  box-shadow: 0 0 12px rgba(235, 88, 66, 0.45);
}

.sr-debuff {
  border-color: rgba(176, 146, 214, 0.72);
  background: rgba(44, 26, 58, 0.92);
  color: #DEC8FF;
}

@keyframes ribbonChipIn {
  0% { opacity: 0; transform: translateY(3px) scale(0.92); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

.hand-count {
  font-size: 12px;
  color: var(--text-sub);
  white-space: nowrap;
}

.illegal-inline {
  font-size: 11px;
  color: var(--danger);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wanfa-btn {
  min-height: 44px;
  padding: 2px 8px;
  font-size: 12px;
}

.wanfa-pick-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

.hand-3plus2 {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: auto 0;
}

.hand-row-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
}

.hand-row-2 {
  display: flex;
  justify-content: center;
  align-items: stretch;
  gap: 7px;
}

.hand-row-2-item {
  width: calc((100% - 14px) / 3);
  display: flex;
}

.hand-grid-auto {
  display: grid;
  grid-template-columns: repeat(var(--cols, 3), 1fr);
  gap: 6px;
}

/* ===== 4. Action Zone (Single prominent 「出招」 CTA + Qi/Attacks beside it) ===== */
.action-zone {
  position: relative;
  flex-shrink: 0;
  padding: 6px 10px 8px;
  background: linear-gradient(180deg, rgba(13, 19, 31, 0.94) 0%, #080C15 100%);
  border-top: 1px solid rgba(168, 130, 68, 0.65);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.opt-switches {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.action-main-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.qi-col {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.qi-top {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
}

.qi-bar-track {
  height: 6px;
  border-radius: 999px;
  background: #162033;
  overflow: hidden;
  border: 1px solid rgba(121, 97, 58, 0.45);
}

.qi-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, #4B9AE0, #8CE0FF);
  transition: width 0.25s ease;
}

.hand-inspect-hint {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}

.dao-row {
  display: flex;
  gap: 6px;
}

/* Restrained secondary Dao Art control — does not compete with 「出招」 */
.dao-art-btn {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 44px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid rgba(121, 97, 58, 0.45);
  background: rgba(16, 23, 36, 0.85);
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
}

.inspect-sel-btn {
  flex: 0 0 48px;
  min-width: 44px;
  min-height: 44px;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid rgba(121, 97, 58, 0.5);
  background: rgba(16, 23, 36, 0.85);
  color: var(--gold-bright);
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.inspect-sel-btn:disabled {
  opacity: 0.42;
  color: var(--text-sub);
  cursor: not-allowed;
}

.dao-art-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.dao-art-btn.dao-ready {
  border-color: var(--gold);
  color: var(--gold-bright);
}

.dao-art-btn.dao-armed {
  border-color: #FFE2A1;
  background: rgba(121, 86, 30, 0.55);
  color: #FFF5D4;
  box-shadow: 0 0 10px rgba(255, 226, 161, 0.4);
}

/* Single prominent focal CTA button — unmistakable even before selecting cards, blazing gold when ready */
.strike-btn {
  flex: 0 0 108px;
  min-height: 64px;
  font-family: var(--font-serif);
  font-size: 23px;
  font-weight: 800;
  letter-spacing: 0.14em;
  border-radius: 12px;
  border: 2px solid #FFE2A1;
  background: linear-gradient(180deg, #D9A344 0%, #9E5E1B 52%, #68330D 100%);
  color: #FFF8E6;
  text-shadow: 0 2px 6px rgba(45, 18, 4, 0.85);
  box-shadow:
    inset 0 1px 0 rgba(255, 244, 206, 0.75),
    0 0 14px rgba(232, 178, 76, 0.35),
    0 4px 16px rgba(0, 0, 0, 0.7);
}

.strike-btn:disabled {
  opacity: 0.82;
  border-color: rgba(232, 196, 123, 0.75);
  background: linear-gradient(180deg, #8B6528 0%, #593A14 55%, #3C240B 100%);
  color: #F4DFAF;
  box-shadow: inset 0 1px 0 rgba(255, 232, 176, 0.35), 0 3px 12px rgba(0, 0, 0, 0.6);
}

.strike-btn.strike-ready {
  opacity: 1;
  border-color: #FFF0BE;
  background: linear-gradient(180deg, #E8B44F 0%, #B36A1B 50%, #73390D 100%);
  color: #FFFDF4;
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 220, 0.85),
    0 0 22px rgba(248, 194, 78, 0.72),
    0 4px 18px rgba(0, 0, 0, 0.75);
}

.cult-hairline {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(26, 34, 51, 0.9);
}

.cult-hairline-fill {
  height: 100%;
  background: linear-gradient(90deg, #9C7E49, #FFE2A1);
}

/* ===== Modals ===== */
.fixed-zoom-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.zoom-card-stage {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.zoom-framed-card {
  position: relative;
  width: 108px;
  aspect-ratio: 3 / 4;
  border-radius: 6px;
  overflow: hidden;
  background: #090E17;
  flex-shrink: 0;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.75);
}

.zoom-card-art {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.zoom-card-frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
}

.zoom-card-meta {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.zoom-badges,
.zoom-evos {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.zoom-sub-note {
  margin: 0;
  font-size: 12px;
  color: var(--gold);
}

.zoom-desc,
.zoom-awake {
  margin: 0;
  font-size: 12.5px;
  color: var(--text);
  line-height: 1.45;
}

.zoom-awake strong {
  color: var(--gold-bright);
}

.modal-head-thumb {
  width: 30px;
  height: 30px;
  border-radius: 5px;
  object-fit: cover;
  border: 1px solid var(--gold);
  flex-shrink: 0;
}

.opp-modal-item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.opp-modal-thumb {
  width: 44px;
  height: 44px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.tre-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(11, 16, 25, 0.7);
  border: 1px solid var(--border-soft);
}

/* ===== Small Screen (320x568) Spacing & Stage Height Adjustments (keep readable fonts!) ===== */
@media (max-height: 640px) {
  .enemy-hero-visual,
  .enemy-hero-visual.is-standee-stage {
    height: 100px;
  }
  .enemy-side-left.is-standee {
    top: auto;
    bottom: 6px;
    padding: 2px 6px;
  }
  .enemy-side-right,
  .enemy-side-right.is-standee {
    top: 56px;
    bottom: auto;
    flex-direction: row;
    flex-wrap: nowrap;
    align-items: flex-start;
    max-width: 58%;
  }
  .enemy-name {
    font-size: 17px;
  }
  .enemy-scene-center {
    margin-top: -6px;
    padding: 2px 10px;
    gap: 1px;
  }
  .enemy-scene-name {
    font-size: 19px;
  }
  .enemy-scene-sub {
    font-size: 11px;
  }
  .enemy-hp-bar {
    height: 18px;
  }
  .strike-scoreboard {
    height: 49px;
    min-height: 49px;
    padding: 3px 8px;
    gap: 8px;
  }
  .sb-col {
    min-width: 96px;
    height: 36px;
    padding: 0 8px;
  }
  .sb-val {
    font-size: 17px;
  }
  .fixed-strip {
    padding: 2px 8px;
    gap: 5px;
  }
  .fixed-chip {
    padding: 2px 5px;
  }
  .fc-thumb {
    width: 24px;
    height: 24px;
  }
  .hand-zone {
    padding: 2px 6px 2px;
  }
  .hand-header {
    height: 16px;
    min-height: 16px;
    margin-bottom: 2px;
  }
  .sr-chip {
    font-size: 10px;
    padding: 1px 5px;
  }
  .hand-3plus2 {
    gap: 4px;
  }
  .hand-row-3,
  .hand-row-2 {
    gap: 4px;
  }
  .hand-row-2-item {
    width: calc((100% - 8px) / 3);
  }
  .action-zone {
    padding: 4px 8px 6px;
    gap: 3px;
  }
  .qi-col {
    gap: 2px;
  }
  .strike-btn {
    min-height: 54px;
    flex-basis: 88px;
    font-size: 19px;
  }
}

@media (max-width: 340px) {
  .zoom-framed-card {
    width: 88px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .battle-screen.impact-shake,
  .strike-projectile-beam,
  .strike-projectile-orb,
  .impact-hitpause-ring,
  .sr-chip,
  .inline-hit-callout {
    animation: none !important;
  }
  .enemy-hero-visual.enemy-recoil .enemy-hero-art,
  .enemy-hero-visual.enemy-heavy-recoil .enemy-hero-art,
  .enemy-hero-visual.enemy-hitpause .enemy-hero-art,
  .enemy-hero-visual.enemy-recoil .enemy-scene-center,
  .enemy-hero-visual.enemy-heavy-recoil .enemy-scene-center,
  .enemy-hero-visual.enemy-hitpause .enemy-scene-center {
    transform: none !important;
    transition: none !important;
  }
}
</style>
