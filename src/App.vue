<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  canRedraw, canStrike, catalog, currentAttackNumber, daoArtById, daoArts,
  describe, gearSlots, manualById, newRun, paths, rulesForRun, selectedSlotCount, TREASURE_SLOT_INDEX
} from './engine'
import type { DaoArtId } from './engine'
import { riskBoonById, tempBoonById } from './corruptions'
import {
  activeRulesFor, applyDeckTrim, canConfigure, canEquip, cardByUid, continueBattle,
  continueCost, createPlayer, deckCapacityFor, equipCard, isDeckOverCapacity,
  pendingBranches, previewLoadout, recommendDeckUids, setDaoArt, starPlan, strength
} from './campaign'
import type { Player } from './campaign'
import { BASE_BATTLE_RULES } from './rules'
import { elementCountering, elementMatchup, encounterFor, isBreakthroughStage, progression, realmName } from './world'
import { audioManager, playSound } from './sound'
import GameCard from './GameCard.vue'
import ElementTotem from './components/ElementTotem.vue'
import RewardDialog from './RewardDialog.vue'
import VictoryRitual from './VictoryRitual.vue'
import BossEntrance from './BossEntrance.vue'
import OpeningLightning from './components/OpeningLightning.vue'
import CampaignPanel from './CampaignPanel.vue'
import OwnedCardDetail from './OwnedCardDetail.vue'
import EnemyDetailDialog from './components/EnemyDetailDialog.vue'
import LedgerDialog from './components/LedgerDialog.vue'
import CardDetailDialog from './components/CardDetailDialog.vue'
import GameSelect from './components/GameSelect.vue'
import SettingsDialog from './components/SettingsDialog.vue'
import type { LayoutPreference } from './components/SettingsDialog.vue'
import ResonanceDialog from './components/ResonanceDialog.vue'
import LiveSettlementBar from './components/LiveSettlementBar.vue'
import { cardZoom } from './card-zoom'
import { formatCardText } from './combat-ui'
import { usePlayerStorage } from './composables/usePlayerStorage'
import { hitPresentation, shortNumber, useBattleController } from './composables/useBattleController'

const seed = ref('')
const startingPath = ref<string | undefined>()
const pathOptions = computed(() => [
  { value: undefined as string | undefined, label: '通用开局', hint: '均衡起步' },
  ...paths.map(path => ({ value: path.id as string | undefined, label: path.name, hint: path.tag }))
])
const tab = ref('battle')
const battleTable = ref<HTMLElement>()
const enemyArena = ref<HTMLElement>()
const handStage = ref<HTMLElement>()

// Wide screens can center the battle board in a narrower column.
function loadLayoutPref(): LayoutPreference {
  try {
    const saved = localStorage.getItem('wanfa-layout')
    if (saved === 'auto' || saved === 'side' || saved === 'stacked') return saved
  } catch {}
  return 'auto'
}
const layoutPref = ref<LayoutPreference>(loadLayoutPref())
const viewportWidth = ref(typeof window === 'undefined' ? 1024 : window.innerWidth)
const viewportHeight = ref(typeof window === 'undefined' ? 768 : window.innerHeight)
const tableSize = ref({ w: typeof window === 'undefined' ? 390 : window.innerWidth - 10, h: typeof window === 'undefined' ? 620 : window.innerHeight - 210 })
const handStageWidth = ref(typeof window === 'undefined' ? 390 : Math.min(window.innerWidth - 16, 760))

const isWideLandscape = computed(() => viewportWidth.value >= 960 && viewportWidth.value > viewportHeight.value)
const effectiveLayout = computed<'side' | 'stacked'>(() => {
  if (!isWideLandscape.value) return 'stacked'
  if (layoutPref.value === 'stacked') return 'stacked'
  return 'side'
})
watch(layoutPref, value => {
  try { localStorage.setItem('wanfa-layout', value) } catch {}
})
function onResize() {
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
  if (battleTable.value) {
    tableSize.value = { w: battleTable.value.clientWidth, h: battleTable.value.clientHeight }
  }
  if (handStage.value) handStageWidth.value = handStage.value.clientWidth
}

const { player, ready, storageNotice, replacingSave, replaceSave, resetSave } = usePlayerStorage()
const run = computed(() => player.value?.battle?.run ?? null)
const sample = newRun('归一')
const board = computed(() => run.value ?? sample)
const enemy = computed(() => run.value?.expedition?.enemy ?? encounterFor(player.value?.seed ?? '归一', player.value?.frontier ?? 0))

const {
  beforeStrike, hpDeducted, standaloneDamageVisible, settlement, effectVisible, effectKey, deal, ceremony, victoryPending,
  bossIntro, opening, isOpeningHand, openingDealt, openingFlyingUid, openingBoltUid, openingCardMs, isOpeningCorruptionHidden,
  showOpeningImpact, concealOpeningCorruption, finishBossIntro, hitDuration, hitIntensity, scoreIndex, score, daoBurst, phase, visibleBoard,
  preview, result, shownHand, turnLimits, strikeValidation, clearAnimations, enter, trial,
  chooseCard, replaceCards, activateDaoArt, strike, skipSettlement, closeSettlement, scoringDisplay, finishVictory
} = useBattleController({ player, run, board, enemy, tab, battleTable })

const openingBoltTarget = computed(() => openingBoltUid.value === null ? null
  : battleTable.value?.querySelector<HTMLElement>(`.hand-card[data-source="a:${openingBoltUid.value}"]`))

const tabs = [
  { id: 'battle', name: '战斗', icon: '⚔' },
  { id: 'cultivate', name: '修行', icon: '◈' },
  { id: 'collection', name: '牌库', icon: '▤' },
  { id: 'codex', name: '图鉴', icon: '◇' }
]

const currentRealm = computed(() => {
  if (!player.value) return '炼气初期'
  const rank = player.value.breakthrough === null ? Math.floor(player.value.frontier % progression.stagesPerRealm / progression.stagesPerRank) : 3
  return realmName(player.value.realm) + progression.ranks[rank]
})

const equipped = computed(() => player.value?.gear.map(uid => cardByUid(player.value!, uid)!) ?? [])
const gearIds = computed(() => equipped.value.length ? equipped.value.map(card => card.id) : board.value.gear)
const activeRules = computed(() => run.value ? rulesForRun(run.value) : player.value ? activeRulesFor(player.value) : BASE_BATTLE_RULES)
const activeManualId = computed(() => gearIds.value[0] ?? 'breath')
const activeManual = computed(() => manualById[activeManualId.value])
const treasureSlotUnlocked = computed(() => activeRules.value.treasureSlots >= 1)
const equippedTreasure = computed(() => player.value && player.value.treasure !== null ? cardByUid(player.value, player.value.treasure) : undefined)
const treasureId = computed(() => phase.value === 'battle' ? (board.value.treasure ?? null) : (equippedTreasure.value?.id ?? null))
const fixedSlotCount = computed(() => treasureSlotUnlocked.value ? 4 : 3)
const maxAttacks = computed(() => activeRules.value.maxAttacks)
const currentAttack = computed(() => currentAttackNumber(board.value))

const deckCap = computed(() => player.value ? deckCapacityFor(player.value) : BASE_BATTLE_RULES.deckCapacity)
const deckOverCap = computed(() => Boolean(player.value && isDeckOverCapacity(player.value)))
const treasureCandidates = computed(() => {
  if (!player.value || !treasureSlotUnlocked.value) return []
  return player.value.collection
    .filter(card => canEquip(player.value!, TREASURE_SLOT_INDEX, card))
    .sort((a, b) => strength(b) - strength(a) || b.quality - a.quality)
})

const hasCollectionAlert = computed(() => {
  if (!player.value || !canConfigure(player.value)) return false
  return player.value.collection.some(card => pendingBranches(card).length > 0 || starPlan(player.value!, card.uid).enabled)
})

function gearLevel(index: number, id: string) {
  if (phase.value === 'battle') return board.value.gearLevels[id] ?? 0
  if (index === TREASURE_SLOT_INDEX) return equippedTreasure.value ? strength(equippedTreasure.value) : 0
  return equipped.value[index] ? strength(equipped.value[index]) : 0
}

const preparing = computed(() => Boolean(player.value && !beforeStrike.value && !victoryPending.value && !player.value.pending && canConfigure(player.value)))
const nextEnemy = computed(() => preparing.value && player.value ? encounterFor(player.value.seed, player.value.frontier) : null)
const preparationPreview = computed(() => player.value && nextEnemy.value ? previewLoadout(player.value, nextEnemy.value) : null)
const availableSlots = computed(() => [
  ...gearSlots.map((_, index) => preparing.value && player.value?.collection.some(card => canEquip(player.value!, index, card))),
  preparing.value && treasureSlotUnlocked.value && Boolean(player.value?.collection.some(card => canEquip(player.value!, TREASURE_SLOT_INDEX, card)))
])

const hp = computed(() => {
  const dealt = hpDeducted.value ? board.value.damage : visibleBoard.value.damage
  const left = BigInt(enemy.value.target) - BigInt(dealt)
  return left > 0n ? left : 0n
})
const activeImpactIntensity = computed(() => settlement.value?.hitIntensity ?? hitIntensity.value)
function healthPercent(remaining: bigint) {
  return Number(remaining * 10000n / BigInt(enemy.value.target)) / 100
}
const health = computed(() => healthPercent(hp.value))

const activeCalc = computed(() => {
  if (beforeStrike.value) return null
  if (effectVisible.value || phase.value !== 'battle') return result.value ?? preparationPreview.value
  return preview.value ?? result.value
})

const elementPowerPreview = computed(() => {
  const combos = preview.value?.elementPowerCombos
  if (!combos?.length) return null
  return {
    name: combos.length === 1 ? combos[0].name : '属性组合',
    percent: combos.reduce((total, combo) => total + combo.percent, 0),
    detail: combos.map(combo => `${combo.name} +${combo.percent}%${combo.fixedMatches ? `（固定配置同系 ${combo.fixedMatches} 槽）` : ''}`).join(' · ')
  }
})

const activeDaoArt = computed(() => {
  const id = run.value?.daoArt ?? player.value?.daoArt ?? 'blade-surge'
  return daoArtById[id]
})
const currentQi = computed(() => run.value?.qi ?? 0)
const skillEnergyMax = computed(() => activeRules.value.skillEnergyMax)
const skillAllowed = computed(() => activeRules.value.allowSkill)
const daoReady = computed(() => Boolean(run.value && skillAllowed.value && currentQi.value >= skillEnergyMax.value))
const daoArmed = computed(() => Boolean(run.value?.daoArtArmed && skillAllowed.value))
const canRedrawNow = computed(() => Boolean(run.value && !opening.value && !beforeStrike.value && !settlement.value && canRedraw(run.value)))
const canStrikeNow = computed(() => Boolean(run.value && !opening.value && !beforeStrike.value && !settlement.value && canStrike(run.value)))
const hasFreeGourdDiscard = computed(() => Boolean(board.value.treasure === 'zijin-gourd' && !board.value.freeDiscardUsed))

const resonanceMatches = computed(() => (preparationPreview.value ?? (effectVisible.value ? result.value : preview.value) ?? result.value)?.matches ?? [])
const equipmentDetail = ref<number | null>(null)
const equippedDetail = computed(() => {
  if (equipmentDetail.value === null) return undefined
  if (equipmentDetail.value === TREASURE_SLOT_INDEX) return equippedTreasure.value
  return equipped.value[equipmentDetail.value]
})
const equipmentDetailCardId = computed(() => {
  if (equipmentDetail.value === null) return undefined
  if (equipmentDetail.value === TREASURE_SLOT_INDEX) return treasureId.value ?? undefined
  return gearIds.value[equipmentDetail.value]
})
const equipmentResonances = computed(() => {
  if (equipmentDetail.value === null || !equipmentDetailCardId.value) return []
  const source = 'g:' + equipmentDetailCardId.value
  return resonanceMatches.value.filter(match => match.sources.includes(source))
})

const mechanism = computed(() => {
  if (beforeStrike.value && score.value.cut) return '敌方减伤 ' + score.value.cut + '%'
  return (preview.value ?? result.value)?.counter?.text ?? (enemy.value.ward ? '敌方减伤 ' + enemy.value.ward.cut + '%' : enemy.value.affixes.map(affix => affix.name).join(' · ') || enemy.value.title)
})

const art = computed(() => 'url("' + import.meta.env.BASE_URL + 'art/' + enemy.value.art + '.webp")')

// Dialogs & transient flashes
const settingsDialog = ref(false)
const resonanceDialog = ref(false)
const enemyDetail = ref(false)
const ledger = ref(false)
const effectiveMaxPlay = computed(() => turnLimits.value?.maxPlayCards ?? activeRules.value.maxPlayCards)
const usedPlaySlots = computed(() => run.value ? selectedSlotCount(run.value, visibleBoard.value.selected) : visibleBoard.value.selected.length)
const activeBacklashes = computed(() => visibleBoard.value.activeBacklashes ?? [])
const banishedCursesCount = computed(() => visibleBoard.value.banishedCursesCount ?? 0)
const activeBoonsDisplay = computed(() => {
  const list = phase.value === 'battle'
    ? [...(visibleBoard.value.activeBoons ?? []), ...(player.value?.activeBoons.filter(b => b.kind === 'temp' && tempBoonById[b.id]?.duration !== 'nextBattle') ?? [])]
    : (player.value?.activeBoons ?? [])
  const seen = new Set<string>()
  return list.flatMap(b => {
    const key = `${b.kind}:${b.id}`
    if (seen.has(key) || b.remaining <= 0) return []
    seen.add(key)
    const def = b.kind === 'risk' ? riskBoonById[b.id] : tempBoonById[b.id]
    if (!def) return []
    const detail = b.kind === 'risk'
      ? `${(def as typeof riskBoonById[string]).benefitText} ｜ 代价：${(def as typeof riskBoonById[string]).costText}`
      : (def as typeof tempBoonById[string]).summary
    return [{
      key,
      kind: b.kind,
      icon: def.icon,
      name: def.name,
      remaining: b.remaining,
      detail
    }]
  })
})
const corruptionSummaryPill = computed(() => {
  const corr = enemy.value.corruption
  if (!corr) return ''
  if (phase.value === 'battle') {
    const applied = visibleBoard.value.corruptionsApplied ?? 0
    const budget = visibleBoard.value.corruptionBudget ?? corr.maxCorruptions
    return `${corr.skillName} ${applied}/${budget}`
  }
  return `${corr.skillName} · ${corr.minCorruptions}~${corr.maxCorruptions}张`
})
function formatBacklashEffect(item: { kind: 'damageFactor' | 'maxPlayMod' | 'handSizeMod'; value: number }) {
  if (item.kind === 'damageFactor') return `伤害×${item.value}`
  if (item.kind === 'maxPlayMod') return `出牌上限${item.value >= 0 ? '+' : ''}${item.value}`
  return `手牌${item.value >= 0 ? '+' : ''}${item.value}`
}
const strikeBlockedReason = computed(() => {
  if (!run.value || phase.value !== 'battle' || beforeStrike.value || settlement.value) return ''
  if (!run.value.selected.length) return ''
  return strikeValidation.value?.ok ? '' : (strikeValidation.value?.reason ?? '')
})

const cardDetail = ref<{ id: string; level: number; uid?: number; temporary?: boolean } | null>(null)
const treasureFlash = ref('')
const breakthroughFlash = ref(false)
let treasureTimer: ReturnType<typeof setTimeout> | undefined
let breakthroughTimer: ReturnType<typeof setTimeout> | undefined
let inspectOrigin: HTMLElement | null = null

const isFullscreen = ref(false)
const fullscreenSupported = ref(false)
function syncFullscreen() {
  const doc = document as Document & { webkitFullscreenElement?: Element | null }
  isFullscreen.value = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement)
}
async function toggleFullscreen() {
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null
    webkitExitFullscreen?: () => Promise<void> | void
  }
  const root = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void
  }
  try {
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) await doc.exitFullscreen()
      else await doc.webkitExitFullscreen?.()
    } else {
      if (root.requestFullscreen) await root.requestFullscreen()
      else await root.webkitRequestFullscreen?.()
    }
    playSound('inspect')
  } catch {
    // Fullscreen may be rejected by browser policy.
  }
}

let tableObserver: ResizeObserver | null = null
let handObserver: ResizeObserver | null = null
let linkFrame = 0
let resonancePulseTimer: ReturnType<typeof setTimeout> | undefined
let limitNoticeTimer: ReturnType<typeof setTimeout> | undefined

const boardSize = ref({ w: 0, h: 0 })
const resonanceLines = ref<{ key: string; d: string; scope: string }[]>([])
const resonanceNodes = ref<{ key: string; x: number; y: number }[]>([])
const resonancePulseActive = ref(false)

const limitNotice = ref(false)
const handCurseUids = computed(() =>
  shownHand.value
    .filter(copy => Boolean(visibleBoard.value.cardStatuses?.[copy.uid] || catalog[copy.id]?.curse))
    .map(copy => copy.uid)
)
const selectedCurseCount = computed(() =>
  visibleBoard.value.selected.filter(uid => handCurseUids.value.includes(uid)).length
)

// Dynamic non-overlapping hand layout:
// 3 -> [3], 4 -> [2,2], 5 -> [3,2], 6 -> [3,3], 7 -> [4,3] (last row centered, zero overlap).
const handRows = computed(() => {
  const list = shownHand.value
  if (list.length <= 3) return [list]
  if (list.length === 4) return [list.slice(0, 2), list.slice(2)]
  if (list.length <= 6) return [list.slice(0, 3), list.slice(3)]
  const split = Math.ceil(list.length / 2)
  return [list.slice(0, split), list.slice(split)]
})
const handMaxCols = computed(() => Math.max(1, ...handRows.value.map(r => r.length)))

const boardMetrics = computed(() => {
  const rowCount = Math.max(1, handRows.value.length)
  const maxCols = handMaxCols.value
  const gearCols = fixedSlotCount.value
  const stageW = Math.max(296, handStageWidth.value - 6)
  const availH = Math.max(360, tableSize.value.h)
  const colGap = maxCols >= 4 ? (stageW >= 380 ? 5 : 4) : (stageW >= 380 ? 8 : 6)
  const rowGap = availH < 480 ? 6 : 8
  const maxCardW = Math.floor((stageW - colGap * (maxCols - 1)) / maxCols)
  const gearColW = Math.max(68, (Math.min(tableSize.value.w, 640) - 16 - 5 * (gearCols - 1)) / gearCols)
  const gearH = Math.max(56, Math.min(82, Math.round(gearColW * .58), Math.round(availH * .16)))
  const handBudget = Math.max(200, availH - gearH - 172)
  const maxRowH = Math.floor((handBudget - rowGap * (rowCount - 1)) / rowCount)

  let cardW: number
  let cardH: number
  if (rowCount === 1) {
    cardW = Math.min(maxCardW, 134)
    cardH = Math.max(142, Math.min(Math.round(cardW * 1.54), maxRowH, 232))
  } else if (maxCols >= 4) {
    cardW = Math.min(maxCardW, 124)
    cardH = Math.max(112, Math.min(Math.round(cardW * 1.62), maxRowH))
  } else if (maxCols === 2) {
    cardW = Math.min(maxCardW, 138)
    cardH = Math.max(120, Math.min(Math.round(cardW * 1.42), maxRowH))
  } else {
    cardH = Math.max(116, Math.min(Math.round(maxCardW * 1.52), maxRowH, 198))
    cardW = Math.min(maxCardW, Math.max(96, Math.round(cardH * 0.96)), 148)
  }

  return {
    gearStyle: {
      '--gear-h': `${gearH}px`,
      '--gear-cols': String(gearCols)
    },
    handStyle: {
      '--card-w': `${cardW}px`,
      '--card-h': `${cardH}px`,
      '--hand-col-gap': `${colGap}px`,
      '--hand-row-gap': `${rowGap}px`
    }
  }
})

function applyRecommendedDeckTrim() {
  if (!player.value) return
  const keep = recommendDeckUids(player.value)
  if (applyDeckTrim(player.value, keep)) {
    playSound('select')
    showTreasure(`牌组已精简至 ${player.value.deck.length} 张`)
  }
}

function quickEquipTreasure(uid: number) {
  if (!player.value) return
  if (equipCard(player.value, TREASURE_SLOT_INDEX, uid)) {
    playSound('select')
    closeDialog()
  }
}

function onHandCardClick(uid: number) {
  if (!run.value || beforeStrike.value || settlement.value) return
  const outcome = chooseCard(uid)
  if (outcome === 'limit') {
    limitNotice.value = true
    clearTimeout(limitNoticeTimer)
    limitNoticeTimer = setTimeout(() => { limitNotice.value = false }, 2200)
  } else {
    limitNotice.value = false
    clearTimeout(limitNoticeTimer)
  }
}

// Resonance connection lines are hidden by default; shown ONLY on resonance trigger pulse & settlement step
const resonanceSignature = computed(() =>
  resonanceMatches.value.map(m => `${m.id}:${m.sources.join(',')}`).sort().join('|')
)
const showResonanceLinks = computed(() => Boolean(
  resonanceMatches.value.length &&
  tab.value === 'battle' &&
  !preparing.value &&
  ((beforeStrike.value && score.value.cue === 'resonance') || resonancePulseActive.value)
))

watch(resonanceSignature, (nextSig, prevSig) => {
  if (!nextSig || nextSig === prevSig || phase.value !== 'battle' || beforeStrike.value) return
  resonancePulseActive.value = true
  clearTimeout(resonancePulseTimer)
  const fast = audioManager.settings.fast || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  resonancePulseTimer = setTimeout(() => { resonancePulseActive.value = false }, fast ? 460 : 1250)
})

function updateResonanceLinks() {
  const table = battleTable.value
  const matches = resonanceMatches.value
  if (!table || !showResonanceLinks.value || !matches.length) {
    resonanceLines.value = []
    resonanceNodes.value = []
    return
  }
  const rect = table.getBoundingClientRect()
  const contentHeight = Array.from(table.children)
    .filter(el => !el.classList.contains('resonance-links'))
    .reduce((max, el) => {
      const h = (el as HTMLElement).offsetTop + (el as HTMLElement).offsetHeight
      return h > max ? h : max
    }, table.clientHeight)
  boardSize.value = { w: Math.max(1, table.clientWidth), h: Math.max(1, contentHeight) }
  const centers = new Map<string, { x: number; y: number }>()
  table.querySelectorAll<HTMLElement>('[data-source]').forEach(el => {
    const key = el.dataset.source
    if (!key) return
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) return
    // Anchor slightly above card center (over artwork zone) so lines never cover bottom titles/stats.
    centers.set(key, {
      x: r.left - rect.left + table.scrollLeft + r.width / 2,
      y: r.top - rect.top + table.scrollTop + r.height * 0.42
    })
  })
  const lines: { key: string; d: string; scope: string }[] = []
  const nodeMap = new Map<string, { key: string; x: number; y: number }>()
  const seenPairs = new Set<string>()
  for (const match of matches) {
    if (beforeStrike.value && score.value.sources.length) {
      const overlaps = match.sources.some(src => score.value.sources.includes(src))
      if (!overlaps) continue
    }
    const pts = match.sources
      .map(src => ({ src, pt: centers.get(src) }))
      .filter((entry): entry is { src: string; pt: { x: number; y: number } } => Boolean(entry.pt))
    if (pts.length < 2) continue
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const pairKey = a.src < b.src ? `${a.src}|${b.src}` : `${b.src}|${a.src}`
      if (seenPairs.has(pairKey)) continue
      seenPairs.add(pairKey)
      const mx = (a.pt.x + b.pt.x) / 2
      const my = (a.pt.y + b.pt.y) / 2
      const dx = b.pt.x - a.pt.x
      const dy = b.pt.y - a.pt.y
      const dist = Math.hypot(dx, dy) || 1
      const curve = Math.min(22, dist * 0.14)
      const cx = mx - (dy / dist) * curve
      const cy = my + (dx / dist) * curve
      lines.push({
        key: `${match.id}-${pairKey}`,
        d: `M ${a.pt.x.toFixed(1)} ${a.pt.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.pt.x.toFixed(1)} ${b.pt.y.toFixed(1)}`,
        scope: match.scope
      })
      nodeMap.set(a.src, { key: a.src, x: a.pt.x, y: a.pt.y })
      nodeMap.set(b.src, { key: b.src, x: b.pt.x, y: b.pt.y })
    }
  }
  resonanceLines.value = lines
  resonanceNodes.value = [...nodeMap.values()]
}

function scheduleResonanceLinks() {
  cancelAnimationFrame(linkFrame)
  void nextTick(() => {
    linkFrame = requestAnimationFrame(updateResonanceLinks)
  })
}

watch([showResonanceLinks, resonanceMatches, effectiveLayout, shownHand, tab, preparing, deal, scoreIndex], scheduleResonanceLinks, { deep: false })

watch(handStage, el => {
  handObserver?.disconnect()
  if (el && typeof ResizeObserver !== 'undefined') {
    handStageWidth.value = el.clientWidth || viewportWidth.value - 16
    handObserver = new ResizeObserver(() => {
      if (handStage.value) handStageWidth.value = handStage.value.clientWidth
    })
    handObserver.observe(el)
  }
})

onMounted(() => {
  const doc = document as Document & { webkitFullscreenEnabled?: boolean }
  fullscreenSupported.value = Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled)
  syncFullscreen()
  document.addEventListener('fullscreenchange', syncFullscreen)
  document.addEventListener('webkitfullscreenchange', syncFullscreen)
  window.addEventListener('resize', onResize, { passive: true })
  if (typeof ResizeObserver !== 'undefined' && battleTable.value) {
    tableSize.value = { w: battleTable.value.clientWidth, h: battleTable.value.clientHeight }
    tableObserver = new ResizeObserver(() => {
      if (battleTable.value) {
        tableSize.value = { w: battleTable.value.clientWidth, h: battleTable.value.clientHeight }
      }
      scheduleResonanceLinks()
    })
    tableObserver.observe(battleTable.value)
  }
  if (handStage.value) handStageWidth.value = handStage.value.clientWidth
  scheduleResonanceLinks()
})

onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', syncFullscreen)
  document.removeEventListener('webkitfullscreenchange', syncFullscreen)
  window.removeEventListener('resize', onResize)
  tableObserver?.disconnect()
  handObserver?.disconnect()
  cancelAnimationFrame(linkFrame)
  clearTimeout(resonancePulseTimer)
  clearTimeout(limitNoticeTimer)
  clearTimeout(treasureTimer)
  clearTimeout(breakthroughTimer)
})

function showTreasure(message: string) {
  treasureFlash.value = message
  clearTimeout(treasureTimer)
  treasureTimer = setTimeout(() => { treasureFlash.value = '' }, 950)
}
function showBreakthrough() {
  breakthroughFlash.value = true
  clearTimeout(breakthroughTimer)
  breakthroughTimer = setTimeout(() => { breakthroughFlash.value = false }, 950)
}

// Clicking fixed equipment always opens full large card modal (details + cultivation + swap).
function showEquipment(index: number, event: MouseEvent) {
  inspectOrigin = event.currentTarget as HTMLElement
  equipmentDetail.value = index
  playSound('inspect')
}

function showCard(copy: { id: string; level: number; uid?: number; temporary?: boolean }, origin: HTMLElement) {
  inspectOrigin = origin
  cardDetail.value = copy
  playSound('inspect')
}

function transitionDetail(element: Element, done: () => void, entering: boolean) {
  const zoomOrigin = inspectOrigin?.closest('.hand-slot')?.querySelector<HTMLElement>('.hand-card') ?? inspectOrigin
  const animations = cardZoom(element, zoomOrigin, entering)
  if (entering) (element.querySelector<HTMLElement>('[role="dialog"]'))?.focus({ preventScroll: true })
  void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
    if (entering) animations.forEach(animation => animation.cancel())
    done()
    if (!entering) {
      inspectOrigin?.focus({ preventScroll: true })
      inspectOrigin = null
    }
  })
}

function closeDialog() {
  settingsDialog.value = false
  resonanceDialog.value = false
  ledger.value = false
  enemyDetail.value = false
  cardDetail.value = null
  equipmentDetail.value = null
}

function handleReplaceSave(replacement: Player) {
  void replaceSave(replacement, () => {
    clearAnimations()
    closeDialog()
    tab.value = 'battle'
  })
}

function handleResetSave() {
  void resetSave(() => {
    clearAnimations()
    closeDialog()
    tab.value = 'battle'
  })
}

function selectionOrder(uid: number) {
  const idx = visibleBoard.value.selected.indexOf(uid)
  return idx >= 0 ? idx + 1 : undefined
}

function isResonant(key: string) {
  return resonanceMatches.value.some(match => match.sources.includes(key))
}

function sourceClasses(key: string) {
  const gearRes = (preview.value ?? preparationPreview.value)?.matches?.some(match => match.scope === 'gear' && match.sources.includes(key))
  const auxRes = preview.value?.matches?.some(match => match.scope === 'aux' && match.sources.includes(key))
  return {
    'state-resonant-gear': gearRes,
    'state-resonant-aux': auxRes,
    'state-counter': preview.value?.counter?.sources.includes(key),
    'state-effect-lit': Boolean(preview.value?.activeEffects?.[key]?.length),
    'state-scoring': beforeStrike.value && score.value.sources.includes(key)
  }
}

const rewardOpen = computed(() => Boolean(player.value?.pending && !beforeStrike.value && !settlement.value && !ceremony.value && !victoryPending.value && !replacingSave.value))
watch([rewardOpen, phase, tab, enemy, ceremony], () => {
  if (rewardOpen.value) audioManager.setScene('reward')
  else if (tab.value === 'battle' && phase.value === 'battle') {
    audioManager.setScene(enemy.value.boss ? 'boss' : enemy.value.rank ? 'elite' : 'battle')
  } else if (!ceremony.value) audioManager.setScene('quiet')
}, { immediate: true })

function onClaim(quality: number) {
  if (quality >= 2) showTreasure(quality === 3 ? '仙品机缘' : '玄品机缘')
}

const resumeCost = computed(() => player.value ? continueCost(player.value) : null)
const defeatReward = computed(() => player.value?.battle?.defeatReward ?? null)

function resumeFight() {
  if (!player.value || !continueBattle(player.value)) return
  deal.value++
  playSound('dao')
  showTreasure('燃元续战 · 额外 +2 招')
}

function pickDaoArt(id: DaoArtId) {
  if (player.value && setDaoArt(player.value, id)) playSound('select')
}

function start() {
  if (player.value) return
  player.value = createPlayer(
    seed.value.trim() || crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase(),
    startingPath.value
  )
  enter()
}
</script>

<template>
  <header class="topbar" :inert="Boolean(bossIntro || settlement || victoryPending || ceremony || rewardOpen)">
    <div class="top-inner">
      <div class="brand">
        <span class="brand-seal" aria-hidden="true">萬</span>
        <div class="brand-meta">
          <strong>万法归一</strong>
          <span v-if="tab === 'battle'" class="top-stage-pill">
            {{ currentRealm }} · 第{{ enemy.stage + 1 }}关 · 出招<b>{{ board.attacks }}/{{ maxAttacks }}</b>
          </span>
        </div>
      </div>
      <nav>
        <button v-if="fullscreenSupported" class="nav-button nav-icon-btn fullscreen-toggle"
          :aria-label="isFullscreen ? '退出全屏' : '切换全屏'" :aria-pressed="isFullscreen"
          :title="isFullscreen ? '退出全屏' : '全屏显示'" @click="toggleFullscreen">
          <svg v-if="!isFullscreen" class="nav-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
          </svg>
          <svg v-else class="nav-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 2.5V6H2.5M10 6V2.5h3.5M10 13.5V10h3.5M6 10v3.5H2.5" />
          </svg>
        </button>
        <button class="nav-button settings-toggle" aria-label="系统设置" title="布局、声音、结算动画、存档与规则" @click="settingsDialog = true; playSound('inspect')">
          <svg class="nav-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="8" cy="8" r="2.4" />
            <path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1" />
          </svg>
          <span>设置</span>
        </button>
      </nav>
    </div>
  </header>

  <main v-if="tab === 'battle'" class="shell battle-shell" :inert="Boolean(bossIntro || ceremony || rewardOpen)"
    :data-phase="phase" :data-layout="effectiveLayout" :data-opening="opening"
    :class="{ preparing, 'is-opening-hand': isOpeningHand, 'is-settling': Boolean(settlement) }">

    <p v-if="storageNotice" role="alert" class="warning">{{ storageNotice }}</p>

    <!-- Equipment, enemy and hand share the scrollable battle board. -->
    <div ref="battleTable" class="battle-table">
      <svg v-if="resonanceLines.length" class="resonance-links" :viewBox="`0 0 ${boardSize.w} ${boardSize.h}`"
        :width="boardSize.w" :height="boardSize.h" aria-hidden="true">
        <path v-for="line in resonanceLines" :key="line.key" :d="line.d" class="resonance-link-arc"
          :class="'resonance-link-arc--' + line.scope" />
        <circle v-for="node in resonanceNodes" :key="node.key" :cx="node.x" :cy="node.y" r="3.5" class="resonance-link-node" />
      </svg>
      <section class="equipment panel" aria-label="固定装备" :style="boardMetrics.gearStyle">
        <div class="section-line">
          <h2><i></i>装备</h2>
          <div class="gear-header-actions">
            <span v-if="preparing" class="prep-hint">点击换装培养</span>
            <button type="button" class="resonance-pill" :class="{ 'has-matches': resonanceMatches.length > 0 }"
              @click="resonanceDialog = true; playSound('inspect')">
              <span>共鸣 <b>{{ resonanceMatches.length }}</b></span>
              <span v-if="preview?.elementRelation && preview.elementRelation.status !== 'neutral' && preview.elementRelation.status !== 'exotic'"
                class="pill-el-tag" :class="'pill-el-tag--' + preview.elementRelation.status">
                {{ preview.elementRelation.status === 'synergy-counter' ? '助克' : preview.elementRelation.status === 'counter' ? '相克' : '受克' }}
              </span>
              <i aria-hidden="true">▾</i>
            </button>
            <button type="button" class="ledger-pill" :disabled="!preview && !result"
              title="查看伤害计算明细（不会触发出招）" @click="ledger = true; playSound('inspect')">
              伤害明细↗
            </button>
          </div>
        </div>
        <div class="gear-grid" :class="'gear-grid--' + fixedSlotCount">
          <GameCard v-for="(id, index) in gearIds" :key="index" class="gear-card"
            :data-source="'g:' + id"
            :class="[sourceClasses('g:' + id), { 'gear-slot-alternative': availableSlots[index] }]"
            :card="catalog[id]" size="compact" thumbnail
            :disabled="Boolean(beforeStrike || settlement)"
            :resonant="isResonant('g:' + id)"
            :label="gearSlots[index]"
            :aria-label="catalog[id].name + ' · ' + gearSlots[index]" :quality="equipped[index]?.quality"
            :level="equipped[index]?.level ?? 0" :stars="equipped[index]?.stars" :combat-level="gearLevel(index, id)"
            :campaign-growth="run?.expedition?.campaignGrowth ?? Boolean(equipped[index])"
            :score="scoringDisplay('g:' + id)?.text" :score-stat="scoringDisplay('g:' + id)?.stat" :score-tick="scoreIndex"
            :active-effects="(preview ?? preparationPreview)?.activeEffects?.['g:' + id]"
            @select="showEquipment(index, $event)" />
          <!-- Conditional 4th Treasure Slot: ONLY rendered when unlocked by manual/condition -->
          <template v-if="treasureSlotUnlocked">
            <GameCard v-if="treasureId" class="gear-card gear-card--treasure"
              :data-source="'g:' + treasureId"
              :class="[sourceClasses('g:' + treasureId), { 'gear-slot-alternative': availableSlots[TREASURE_SLOT_INDEX] }]"
              :card="catalog[treasureId]" size="compact" thumbnail
              :disabled="Boolean(beforeStrike || settlement)"
              :resonant="isResonant('g:' + treasureId)"
              label="法宝"
              :aria-label="catalog[treasureId].name + ' · 法宝'" :quality="equippedTreasure?.quality"
              :level="equippedTreasure?.level ?? 0" :stars="equippedTreasure?.stars" :combat-level="gearLevel(TREASURE_SLOT_INDEX, treasureId)"
              :campaign-growth="run?.expedition?.campaignGrowth ?? Boolean(equippedTreasure)"
              :score="scoringDisplay('g:' + treasureId)?.text" :score-stat="scoringDisplay('g:' + treasureId)?.stat" :score-tick="scoreIndex"
              :active-effects="(preview ?? preparationPreview)?.activeEffects?.['g:' + treasureId]"
              @select="showEquipment(TREASURE_SLOT_INDEX, $event)" />
            <button v-else type="button" class="gear-card gear-card--empty-treasure"
              :disabled="Boolean(beforeStrike || settlement) || !preparing"
              aria-label="法宝槽（已开放，点击装备法宝）"
              @click="showEquipment(TREASURE_SLOT_INDEX, $event)">
              <span class="empty-treasure__tag">法宝槽 · 已开</span>
              <strong>＋ 装备法宝</strong>
              <small>{{ treasureCandidates.length ? `可选 ${treasureCandidates.length} 件` : '暂无库存' }}</small>
            </button>
          </template>
        </div>
      </section>

      <!-- Enemy background fused with dual-layer health progress (no standalone health bar) -->
      <section ref="enemyArena" class="arena" :style="{ '--art': art, '--hp-pct': (run ? health : 100) + '%' }" aria-label="敌人信息"
        :class="{
          'boss-arena': enemy.boss,
          'is-settling': Boolean(settlement),
          'is-hit': effectVisible,
          'is-critical': Boolean(run && health > 0 && health < 20),
          'foe-defeated': effectVisible && (hp === 0n || phase === 'reward'),
          'boss-defeated': enemy.boss && effectVisible && (hp === 0n || phase === 'reward')
        }"
        :data-hit="effectVisible ? activeImpactIntensity : undefined">
        <div class="arena__bg arena__bg--gray" aria-hidden="true"></div>
        <div class="arena__bg arena__bg--color" aria-hidden="true"></div>
        <div class="arena__hp-tint" aria-hidden="true"></div>
        <div v-if="run && health > 0 && health < 100" class="arena__hp-edge" :class="{ 'is-hit': effectVisible }" aria-hidden="true"></div>
        <div v-if="effectVisible" :key="'hit-flash-' + effectKey" class="arena__hit-flash" aria-hidden="true"></div>
        <div class="arena-shade" aria-hidden="true"></div>
        <div v-if="openingBoltUid !== null" :key="openingBoltUid" class="arena__opening-cast" aria-hidden="true"></div>

        <div :key="board.stage" class="foe">
          <div class="foe-top-row">
            <span class="eyebrow">
              <i></i>
              {{ enemy.boss ? (isBreakthroughStage(enemy.stage) ? '破境首领' : '守境首领') : enemy.rank === 'rare' ? '稀有妖兽' : enemy.rank === 'elite' ? '精英敌人' : enemy.rank === 'special' ? '特殊敌人' : '试炼' }}
            </span>
            <button v-if="enemy.affixes.length || enemy.ward || enemy.rhythm?.length" class="foe-mechanism" :class="{ 'is-exposed': preview?.exposed }" type="button" @click="enemyDetail = true">
              {{ mechanism }} ↗
            </button>
            <button v-if="corruptionSummaryPill" class="foe-corruption-chip" type="button" :title="enemy.corruption?.skillText" @click="enemyDetail = true">
              侵蚀·{{ corruptionSummaryPill }}
            </button>
          </div>

          <div class="foe-heading">
            <h1>{{ enemy.name }}</h1>
            <button v-if="enemy.element" type="button" class="enemy-element-seal" :data-element="enemy.element"
              :title="`敌人属${enemy.element} · ${elementCountering(enemy.element)}克${enemy.element}`"
              @click="enemyDetail = true">
              <ElementTotem :element="enemy.element" compact />
              <small>{{ elementCountering(enemy.element) }}克</small>
            </button>
            <div v-if="enemy.rhythm?.length && run" class="rhythm-strip" aria-label="敌人四招节奏">
              <button v-for="step in enemy.rhythm" :key="step.attack" type="button" class="rhythm-chip"
                :class="['rhythm-chip--' + step.kind, { 'is-current': step.attack === currentAttack, 'is-past': step.attack < currentAttack }]"
                :title="`第 ${step.attack} 招 · ${step.name}：${step.text}`"
                @click="enemyDetail = true">
                <span>{{ step.attack }}</span>{{ step.name }}
              </button>
            </div>
          </div>

          <form v-if="!player" class="start" @submit.prevent="start()">
            <GameSelect v-model="startingPath" :options="pathOptions" aria-label="开局流派" />
            <input v-model="seed" maxlength="32" aria-label="固定种子" placeholder="种子（可选）">
            <button class="primary" :disabled="!ready">开始试炼 <span aria-hidden="true">→</span></button>
          </form>
        </div>

        <!-- Independent bottom-right HP readout + percentage (unaffected by background clip/grayscale) -->
        <div v-if="player && run" class="enemy-hp-corner"
          :class="{ 'is-hit': effectVisible, 'is-critical': health > 0 && health < 20 }"
          role="progressbar" aria-label="敌人生命" :aria-valuenow="Math.round(health)" aria-valuemin="0" aria-valuemax="100">
          <strong>{{ shortNumber(String(hp)) }}</strong>
          <span>/ {{ shortNumber(enemy.target) }}</span>
          <em class="enemy-hp-pct">{{ hp > 0n ? Math.max(1, Math.round(health)) : 0 }}%</em>
        </div>

        <div v-if="beforeStrike && score.cue === 'resonance'" :key="'resonance-' + scoreIndex" class="resonance-flash" aria-hidden="true"></div>
        <template v-if="effectVisible">
          <div :key="'slash-' + effectKey" class="slash" aria-hidden="true"></div>
          <div :key="'slash2-' + effectKey" class="slash slash--secondary" aria-hidden="true"></div>
          <div :key="'wave-' + effectKey" class="arena__shockwave" aria-hidden="true"></div>
          <div :key="'burst-' + effectKey" class="score-burst" aria-hidden="true">
            <i v-for="n in hitPresentation[activeImpactIntensity].rays" :key="n" :style="{ '--ray': n * 360 / hitPresentation[activeImpactIntensity].rays + 'deg' }"></i>
          </div>
        </template>
        <div v-if="breakthroughFlash || treasureFlash" class="breakthrough-flash" role="status">
          {{ breakthroughFlash ? '境界突破' : treasureFlash }}
        </div>
      </section>

      <section v-if="!preparing && (phase === 'start' || phase === 'battle')" class="hand-panel panel" aria-label="辅助手牌">
        <!-- Compact active temporary/risk boons + shields + cross-turn backlash strip -->
        <div v-if="phase === 'battle' && (activeBoonsDisplay.length || (visibleBoard.corruptionShields ?? 0) > 0 || activeBacklashes.length || (activeManualId === 'tunmo-shitian' && banishedCursesCount > 0) || visibleBoard.lastCorruptionNotice || visibleBoard.lastCurseNotice)"
          class="backlash-strip" role="status" aria-label="机缘、护心与侵蚀状态">
          <span v-if="(visibleBoard.corruptionShields ?? 0) > 0" class="boon-chip boon-chip--shield" title="可自动抵消敌方施加的侵蚀状态">
            <i>护</i>抵消侵蚀 余{{ visibleBoard.corruptionShields }}次
          </span>
          <span v-for="boon in activeBoonsDisplay" :key="boon.key" class="boon-chip" :class="{ 'boon-chip--risk': boon.kind === 'risk' }" :title="boon.detail">
            <i>{{ boon.icon }}</i>{{ boon.name }}<em v-if="boon.remaining > 1">×{{ boon.remaining }}</em>
          </span>
          <span v-for="(item, idx) in activeBacklashes" :key="item.id + '-' + idx" class="backlash-chip">
            <b>{{ item.sourceName }}</b>
            {{ formatBacklashEffect(item) }}
            <em>余{{ item.remaining }}招</em>
          </span>
          <span v-if="activeManualId === 'tunmo-shitian' && banishedCursesCount > 0" class="banish-count-chip">
            吞魔已放逐 {{ Math.min(5, banishedCursesCount) }}/5 · 伤+{{ Math.min(5, banishedCursesCount) * 15 }}%
          </span>
          <span v-if="visibleBoard.lastCorruptionNotice || visibleBoard.lastCurseNotice" class="curse-notice-pill"
            :class="{ 'opening-corruption-hidden': concealOpeningCorruption }">
            {{ visibleBoard.lastCorruptionNotice || visibleBoard.lastCurseNotice }}
          </span>
        </div>
        <div ref="handStage" class="hand-stage" :style="{ '--opening-card-ms': openingCardMs + 'ms' }">
          <div class="hand-rows" :style="boardMetrics.handStyle"
            :class="['hand-count-' + shownHand.length, 'hand-cols-' + handMaxCols, { 'has-selection': visibleBoard.selected.length > 0 }]">
            <div v-for="(row, rIdx) in handRows" :key="rIdx" class="hand-row-line">
              <div v-for="(copy, cIdx) in row" :key="deal + '-' + copy.uid" class="hand-slot"
                :style="{ '--deal-index': rIdx * handMaxCols + cIdx }"
                :class="{
                  'is-selected': visibleBoard.selected.includes(copy.uid),
                  'is-opening-undealt': opening && !openingDealt.has(copy.uid),
                  'is-opening-flying': openingFlyingUid === copy.uid,
                  'is-opening-hit': openingBoltUid === copy.uid && !isOpeningCorruptionHidden(copy.uid),
                  'is-scoring-slot': beforeStrike && score.sources.includes('a:' + copy.uid)
                }">
                <GameCard class="hand-card" :data-source="'a:' + copy.uid"
                  :class="sourceClasses('a:' + copy.uid)"
                  :card="catalog[copy.id]" minimal
                  :level="copy.temporary ? 0 : (player && cardByUid(player, copy.uid)?.level || 0)"
                  :quality="copy.temporary ? 0 : (player ? cardByUid(player, copy.uid)?.quality : undefined)"
                  :stars="copy.temporary ? 0 : (player ? cardByUid(player, copy.uid)?.stars : undefined)"
                  :combat-level="copy.level" :campaign-growth="run?.expedition?.campaignGrowth"
                  :curse-stacks="visibleBoard.curseStacks?.[copy.uid]"
                  :temporary="copy.temporary"
                  :corruption="isOpeningCorruptionHidden(copy.uid) ? undefined : visibleBoard.cardStatuses?.[copy.uid]"
                  :just-corrupted="!isOpeningCorruptionHidden(copy.uid) && visibleBoard.lastCorruptedUids?.includes(copy.uid)"
                  :disabled="!run || Boolean(opening || beforeStrike)"
                  :selected="visibleBoard.selected.includes(copy.uid)"
                  :select-order="selectionOrder(copy.uid)"
                  :resonant="isResonant('a:' + copy.uid)"
                  hold-details
                  :matchup="phase === 'battle' ? elementMatchup(catalog[copy.id].element, enemy.element) : undefined"
                  :score="scoringDisplay('a:' + copy.uid)?.text" :score-stat="scoringDisplay('a:' + copy.uid)?.stat" :score-tick="scoreIndex"
                  :active-effects="preview?.activeEffects?.['a:' + copy.uid]"
                  @select="onHandCardClick(copy.uid)" @detail="showCard(copy, $event)" />
                <button class="hand-card-detail" type="button" :disabled="!run || Boolean(opening || beforeStrike)"
                  :aria-label="'查看' + catalog[copy.id].name + '详情'" title="卡牌详情"
                  @click="showCard(copy, $event.currentTarget as HTMLElement)">
                  <span aria-hidden="true">i</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section v-if="player && preparing" class="end panel preparation">
        <div class="section-line">
          <h2>{{ phase === 'lost' ? '暂未破关 · 进度保留' : '战间整备' }}</h2>
          <span>首通 {{ player.frontier }} 关</span>
        </div>
        <div v-if="deckOverCap" class="deck-overcap-banner" role="alert">
          <p>
            <strong>牌组超出当前功法容量：</strong>已编入 <b>{{ player.deck.length }}</b> 张，当前上限 <b>{{ deckCap }}</b> 张（切换功法不会删除任何卡牌，请调整编队后开战）。
          </p>
          <div class="collection-actions">
            <button type="button" class="primary" @click="applyRecommendedDeckTrim">一键按推荐精简至 {{ deckCap }} 张</button>
            <button type="button" class="secondary" @click="tab = 'collection'">前往牌库调整</button>
          </div>
        </div>
        <div v-if="phase === 'lost'" class="defeat-summary">
          <p>距离破关还差 <strong>{{ shortNumber(String(hp)) }}</strong> 伤害。境界、卡牌、等级与已通关进度均完整保留。</p>
          <p v-if="defeatReward && (defeatReward.cultivation || defeatReward.cardXp)" class="defeat-gains">
            砥砺所得：修为 <strong>+{{ defeatReward.cultivation }}</strong> · 经验 <strong>+{{ defeatReward.cardXp }}</strong>
            <template v-if="defeatReward.levelUps.length">
              · 升级：<strong>{{ defeatReward.levelUps.map(u => `${u.name} Lv.${u.from}→Lv.${u.to}`).join('、') }}</strong>
            </template>
          </p>
        </div>
        <p v-else-if="nextEnemy && player.breakthrough === null" class="preparation-next">
          下关：第{{ player.frontier + 1 }}关 · {{ nextEnemy.name }}<template v-if="nextEnemy.element">（{{ nextEnemy.element }}）</template>
          <template v-if="nextEnemy.boss"> · {{ isBreakthroughStage(nextEnemy.stage) ? '破境首领' : '守境首领' }}</template>
        </p>
        <p class="prep-tip">
          当前主功法：<strong>{{ catalog[activeManualId]?.name }}</strong>
          <template v-if="activeManual">（{{ activeManual.school }} · {{ activeManual.restrictionHint }}）</template>
          · 点击上方固定槽位可查看规则对比、换装或培养。
        </p>
        <div v-if="activeBoonsDisplay.length" class="backlash-strip" role="status" aria-label="待生效机缘">
          <span v-for="boon in activeBoonsDisplay" :key="boon.key" class="boon-chip" :class="{ 'boon-chip--risk': boon.kind === 'risk' }" :title="boon.detail">
            <i>{{ boon.icon }}</i>{{ boon.name }}<em v-if="boon.remaining > 1">×{{ boon.remaining }}</em>
          </span>
        </div>
        <div class="dao-art-picker" aria-label="本命道技选择">
          <span>本命道技<template v-if="!skillAllowed">（当前功法禁用神通）</template></span>
          <div class="dao-art-options">
            <button v-for="dao in daoArts" :key="dao.id" type="button" class="secondary"
              :aria-pressed="player.daoArt === dao.id" :title="dao.summary" @click="pickDaoArt(dao.id)">
              {{ dao.name }}<small>{{ dao.tag }}</small>
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- Bottom combat action dock -->
    <div v-if="player && preparing" class="combat-dock preparation-dock">
      <div class="actions" :class="{ 'has-continue': phase === 'lost' && Boolean(resumeCost) }">
        <button v-if="phase === 'lost' && resumeCost" class="dao-button is-ready continue-button" @click="resumeFight">
          <span>燃元续战 +2招</span>
          <small>耗 {{ resumeCost.kind === 'dust' ? '蕴灵砂×1' : '修为×5' }}</small>
        </button>
        <button v-if="player.breakthrough !== null" class="primary" @click="tab = 'cultivate'">前往修行突破</button>
        <button v-else class="primary" :disabled="deckOverCap" @click="enter()">
          {{ deckOverCap ? `请先精简牌组至 ${deckCap} 张` : (phase === 'lost' ? '重战第 ' + (player.frontier + 1) + ' 关' : '挑战第 ' + (player.frontier + 1) + ' 关') }}
        </button>
      </div>
    </div>

    <div v-if="phase === 'battle'" class="combat-dock">
      <div v-if="strikeBlockedReason" class="strike-block-banner" role="alert">
        ⚠ {{ strikeBlockedReason }}
      </div>
      <div class="actions battle-actions">
        <button class="secondary redraw-btn"
          :class="{ 'is-dispel': selectedCurseCount > 0 && canRedrawNow, 'has-curse-target': handCurseUids.length > 0 && !selectedCurseCount && (board.redraws > 0 || hasFreeGourdDiscard) }"
          :disabled="!canRedrawNow" @click="replaceCards">
          <span>{{ activeRules.maxDiscards === 0 && !hasFreeGourdDiscard ? '禁弃牌' : (selectedCurseCount > 0 ? '驱散弃牌' : '弃牌') }}</span>
          <small v-if="activeRules.maxDiscards === 0 && !hasFreeGourdDiscard">功法限制</small>
          <small v-else>余 {{ board.redraws }}<template v-if="hasFreeGourdDiscard"> (+1免)</template></small>
        </button>
        <button class="dao-button" :class="{ 'is-ready': daoReady, 'is-armed': daoArmed, 'is-disabled-rule': !skillAllowed }"
          :style="{ '--qi': (skillAllowed ? Math.min(100, Math.round(currentQi * 100 / Math.max(1, skillEnergyMax))) : 0) + '%' }"
          :disabled="!run || Boolean(opening || beforeStrike) || !skillAllowed || (!daoReady && !daoArmed)"
          :aria-pressed="daoArmed"
          :title="!skillAllowed ? `${activeManual?.name ?? '当前功法'}禁用神通` : `${activeDaoArt.name}（${activeDaoArt.summary}）`"
          @click="activateDaoArt">
          <span class="dao-button__fill" aria-hidden="true"></span>
          <span class="dao-button__label">
            <template v-if="!skillAllowed">神通禁用</template>
            <template v-else>{{ daoArmed ? '已蓄势 · ' + activeDaoArt.name : activeDaoArt.name }}</template>
          </span>
          <small class="dao-button__meta">
            <template v-if="!skillAllowed">{{ activeManual?.name ?? '功法限制' }}</template>
            <template v-else-if="daoArmed">点击取消</template>
            <template v-else-if="daoReady">蓄满 · 点击释放</template>
            <template v-else>{{ currentQi }}/{{ skillEnergyMax }}<template v-if="preview?.qiGain"> (+{{ preview.qiGain }})</template></template>
          </small>
        </button>
        <button class="primary strike" :class="{ 'is-selection-full': limitNotice }" :disabled="!canStrikeNow" @click="strike">
          <span class="strike-main">{{ beforeStrike || settlement ? '结算中…' : '出招' }}</span>
          <small class="strike-card-counts" title="已占用名额／本招出牌上限">
            已选 {{ usedPlaySlots }}/{{ effectiveMaxPlay }}
          </small>
          <small v-if="elementPowerPreview" class="strike-element-power" :title="elementPowerPreview.detail">
            {{ elementPowerPreview.name }} · 威力 +{{ elementPowerPreview.percent }}%
          </small>
        </button>
      </div>
      <span class="sr-only" role="status">{{ limitNotice ? '出牌名额已满，点击已选牌可取消。' : '' }}</span>
    </div>

    <!-- Translucent floating score calculation popup right over the live battle page -->
    <LiveSettlementBar v-if="settlement" :state="settlement" @skip="skipSettlement" @close="closeSettlement" />
    <OpeningLightning v-if="openingBoltUid !== null && openingBoltTarget && enemyArena"
      :key="openingBoltUid" :source="enemyArena" :target="openingBoltTarget"
      @impact="showOpeningImpact(openingBoltUid)" />
  </main>

  <CampaignPanel v-else :inert="Boolean(bossIntro || settlement || ceremony || rewardOpen)" :tab="tab" :player="player"
    @train="enter" @trial="trial" @challenge="enter()" @breakthrough="showBreakthrough" />

  <nav class="campaign-nav" :inert="Boolean(bossIntro || settlement || victoryPending || ceremony || rewardOpen)" aria-label="修仙导航">
    <button v-for="item in tabs" :key="item.id" :aria-current="tab === item.id ? 'page' : undefined" @click="tab = item.id">
      <i>{{ item.icon }}</i>{{ item.name }}
      <span v-if="item.id === 'battle' && player?.pending && !beforeStrike" class="pending-dot" aria-label="待领机缘"></span>
      <span v-else-if="item.id === 'collection' && hasCollectionAlert" class="pending-dot" aria-label="待培养卡牌"></span>
    </button>
  </nav>

  <Transition :css="false" @enter="(el, done) => transitionDetail(el, done, true)" @leave="(el, done) => transitionDetail(el, done, false)">
    <div v-if="settingsDialog || resonanceDialog || ledger || equipmentDetail !== null || cardDetail || enemyDetail"
      class="backdrop"
      :class="{ 'card-detail-backdrop': cardDetail || equipmentDetail !== null, 'equipment-popover': equipmentDetail !== null }"
      :inert="Boolean(bossIntro || settlement || ceremony || rewardOpen)"
      @click.self="closeDialog" @keydown.esc="closeDialog">
      <section tabindex="-1" class="modal panel" :class="{ 'modal--sheet': equipmentDetail !== null && Boolean(player && (equippedDetail || equipmentDetail === TREASURE_SLOT_INDEX)) }" role="dialog" aria-modal="true"
        :aria-label="settingsDialog ? '系统设置' : resonanceDialog ? '共鸣详情' : enemyDetail ? '敌人详情' : ledger ? '伤害明细' : cardDetail ? catalog[cardDetail.id].name : equipmentDetail !== null ? (equipmentDetailCardId ? catalog[equipmentDetailCardId].name : '装备法宝') : '试炼详情'">
        <button class="close" aria-label="关闭" @click="closeDialog">×</button>
        <SettingsDialog v-if="settingsDialog" :player="player" v-model:layout="layoutPref" @replace="handleReplaceSave" @reset="handleResetSave" />
        <ResonanceDialog v-else-if="resonanceDialog" :matches="resonanceMatches" :resonance-levels="board.resonanceLevels"
          :gear-r="activeCalc?.gearR" :auxiliary-r="activeCalc?.auxiliaryR" :element-relation="activeCalc?.elementRelation" />
        <EnemyDetailDialog v-else-if="enemyDetail" :enemy="enemy" :result="preview ?? result" :current-attack="currentAttack" />
        <LedgerDialog v-else-if="ledger" :preview="preview" :last="run?.last" />
        <CardDetailDialog v-else-if="cardDetail" :card-id="cardDetail.id" :combat-level="cardDetail.level"
          :owned="!cardDetail.temporary && player && cardDetail.uid !== undefined ? cardByUid(player, cardDetail.uid) : undefined"
          :temporary="cardDetail.temporary"
          :curse-stacks="cardDetail.uid !== undefined ? visibleBoard.curseStacks?.[cardDetail.uid] : undefined"
          :corruption="cardDetail.uid !== undefined ? visibleBoard.cardStatuses?.[cardDetail.uid] : undefined"
          :campaign-growth="run?.expedition?.campaignGrowth"
          :enemy-element="enemy.element"
          :active-effects="cardDetail.uid !== undefined ? preview?.activeEffects?.['a:' + cardDetail.uid] : undefined"
          :active-resonance-ids="resonanceMatches.map(m => m.id)" />
        <template v-else-if="equipmentDetail !== null">
          <OwnedCardDetail v-if="player && equippedDetail" :player="player" :card="equippedDetail" :slot="equipmentDetail"
            dismissible @dismiss="closeDialog" @upgraded="showTreasure('升星成功')" />
          <div v-else-if="player && equipmentDetail === TREASURE_SLOT_INDEX" class="owned-sheet">
            <header class="owned-sheet__header">
              <div class="owned-sheet__title-row">
                <h2>法宝槽 · 选择法宝</h2>
                <span class="owned-sheet__lv">可选 {{ treasureCandidates.length }} 件</span>
              </div>
              <p class="owned-sheet__desc">当前主功法已开放 1 个条件性法宝槽，点击下方任意法宝立即装备。</p>
            </header>
            <div class="owned-sheet__body">
              <p v-if="!treasureCandidates.length" class="sheet-notice">当前库存暂无可用法宝，可通过首通机缘获取法宝。</p>
              <div v-else class="gear-candidate-list gear-candidate-list--spacious">
                <div v-for="item in treasureCandidates" :key="item.uid" class="swap-candidate-row">
                  <GameCard :card="catalog[item.id]" size="compact" horizontal
                    :quality="item.quality" :level="item.level" :stars="item.stars"
                    :combat-level="strength(item)" campaign-growth
                    status="点击装备"
                    :aria-label="'装备法宝 ' + catalog[item.id].name" @select="quickEquipTreasure(item.uid)" />
                </div>
              </div>
            </div>
          </div>
          <template v-else-if="equipmentDetailCardId">
            <GameCard :card="catalog[equipmentDetailCardId]" size="large" class="detail-portrait" aria-label="关闭装备详情" @select="closeDialog" />
            <p>{{ formatCardText(describe(catalog[equipmentDetailCardId])) }}</p>
          </template>
        </template>
      </section>
    </div>
  </Transition>

  <Teleport to="body">
    <div v-if="daoBurst" :key="'dao-' + daoBurst.key" class="dao-art-burst" aria-hidden="true">
      <div class="dao-art-burst__ring"></div>
      <div class="dao-art-burst__sigil">
        <span>本命道技 · {{ daoBurst.tag }}</span>
        <strong>{{ daoBurst.name }}</strong>
      </div>
    </div>
    <div v-if="tab === 'battle' && standaloneDamageVisible && result" :key="effectKey" class="damage-display"
      :data-hit="hitIntensity" :style="{ '--hit-duration': hitDuration + 'ms' }" role="status">
      <span class="sr-only">本次伤害 {{ result.damage }}</span>
      <strong aria-hidden="true">−{{ shortNumber(result.damage) }}</strong>
    </div>
  </Teleport>

  <BossEntrance v-if="bossIntro" :name="enemy.name" :realm="enemy.realm" :health="shortNumber(enemy.target)" :artwork="art"
    :major="isBreakthroughStage(enemy.stage)" @finish="finishBossIntro" />
  <VictoryRitual v-if="ceremony" :summary="ceremony" :has-reward="Boolean(player?.pending)" @finish="finishVictory" />
  <RewardDialog v-if="rewardOpen && player" :player="player" @claimed="onClaim" />
</template>
