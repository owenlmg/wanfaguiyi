<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { catalog, currentAttackNumber, daoArtById, daoArts, describe, gearSlots, newRun, paths } from './engine'
import type { DaoArtId } from './engine'
import { canConfigure, canEquip, cardByUid, continueBattle, continueCost, createPlayer, pendingBranches, previewLoadout, setDaoArt, starPlan, strength } from './campaign'
import type { Player } from './campaign'
import { elementCountering, elementMatchup, encounterFor, isBreakthroughStage, progression, realmName } from './world'
import { audioManager, playSound } from './sound'
import GameCard from './GameCard.vue'
import ElementTotem from './components/ElementTotem.vue'
import RewardDialog from './RewardDialog.vue'
import VictoryRitual from './VictoryRitual.vue'
import BossEntrance from './BossEntrance.vue'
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
const handStage = ref<HTMLElement>()

// Mobile portrait ALWAYS uses stacked (3x2 gear + single-row overlapping hand + detail strip).
// Wide desktop / tablet landscape (>= 960px & landscape) may use side-by-side layout.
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
  beforeStrike, settlement, effectVisible, effectKey, deal, ceremony, victoryPending,
  bossIntro, hitDuration, hitIntensity, scoreIndex, score, daoBurst, phase, visibleBoard,
  preview, result, shownHand, clearAnimations, enter, recovery, trial,
  chooseCard, replaceCards, activateDaoArt, strike, skipSettlement, closeSettlement, scoringDisplay, finishVictory
} = useBattleController({ player, run, board, enemy, tab, battleTable })

const tabs = [
  { id: 'battle', name: '战斗', icon: '⚔' },
  { id: 'cultivate', name: '修行', icon: '◈' },
  { id: 'collection', name: '卡库', icon: '▤' },
  { id: 'codex', name: '图鉴', icon: '◇' }
]

const currentRealm = computed(() => {
  if (!player.value) return '炼气初期'
  const rank = player.value.breakthrough === null ? Math.floor(player.value.frontier % progression.stagesPerRealm / progression.stagesPerRank) : 3
  return realmName(player.value.realm) + progression.ranks[rank]
})

const equipped = computed(() => player.value?.gear.map(uid => cardByUid(player.value!, uid)!) ?? [])
const gearIds = computed(() => equipped.value.length ? equipped.value.map(card => card.id) : board.value.gear)
const maxAttacks = computed(() => board.value.expedition?.attacks ?? progression.combat.attacks)
const currentAttack = computed(() => currentAttackNumber(board.value))

const hasCollectionAlert = computed(() => {
  if (!player.value || !canConfigure(player.value)) return false
  return player.value.collection.some(card => pendingBranches(card).length > 0 || starPlan(player.value!, card.uid).enabled)
})

function gearLevel(index: number, id: string) {
  if (phase.value === 'battle') return board.value.gearLevels[id] ?? 0
  return equipped.value[index] ? strength(equipped.value[index]) : 0
}

const preparing = computed(() => Boolean(player.value && !beforeStrike.value && !victoryPending.value && !player.value.pending && canConfigure(player.value)))
const nextEnemy = computed(() => preparing.value && player.value ? encounterFor(player.value.seed, player.value.frontier) : null)
const preparationPreview = computed(() => player.value && nextEnemy.value ? previewLoadout(player.value, nextEnemy.value) : null)
const availableSlots = computed(() => gearSlots.map((_, index) => preparing.value && player.value?.collection.some(card => canEquip(player.value!, index, card))))

const hp = computed(() => {
  const left = BigInt(enemy.value.target) - BigInt(visibleBoard.value.damage)
  return left > 0n ? left : 0n
})
function healthPercent(remaining: bigint) {
  return Number(remaining * 10000n / BigInt(enemy.value.target)) / 100
}
const health = computed(() => healthPercent(hp.value))

const activeCalc = computed(() => {
  if (beforeStrike.value) return null
  if (effectVisible.value || phase.value !== 'battle') return result.value ?? preparationPreview.value
  return preview.value ?? result.value
})

const activeDaoArt = computed(() => {
  const id = run.value?.daoArt ?? player.value?.daoArt ?? 'blade-surge'
  return daoArtById[id]
})
const currentQi = computed(() => run.value?.qi ?? 0)
const daoReady = computed(() => Boolean(run.value && currentQi.value >= activeDaoArt.value.cost))
const daoArmed = computed(() => Boolean(run.value?.daoArtArmed))

const resonanceMatches = computed(() => (preparationPreview.value ?? (effectVisible.value ? result.value : preview.value) ?? result.value)?.matches ?? [])
const equipmentDetail = ref<number | null>(null)
const equippedDetail = computed(() => equipmentDetail.value === null ? undefined : equipped.value[equipmentDetail.value])
const equipmentResonances = computed(() => {
  if (equipmentDetail.value === null) return []
  const source = 'g:' + gearIds.value[equipmentDetail.value]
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
const cardDetail = ref<{ id: string; level: number; uid?: number } | null>(null)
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
  shownHand.value.filter(copy => catalog[copy.id]?.curse).map(copy => copy.uid)
)
const selectedCurseCount = computed(() =>
  visibleBoard.value.selected.filter(uid => handCurseUids.value.includes(uid)).length
)

// Two-row centered hand layout: 5 cards -> Row 1 (3 cards) + Row 2 (2 cards centered), zero overlap.
const handRows = computed(() => {
  const list = shownHand.value
  if (list.length <= 3) return [list]
  if (list.length === 4) return [list.slice(0, 2), list.slice(2)]
  if (list.length <= 6) return [list.slice(0, 3), list.slice(3)]
  const split = Math.ceil(list.length / 2)
  return [list.slice(0, split), list.slice(split)]
})

// Dynamic space allocation:
// - Compact landscape 3x2 Fixed Equipment (height reduced 30%-35%)
// - Hero 3+2 Centered Auxiliary Hand using all freed vertical space (zero overlap, identical card dimensions)
const boardMetrics = computed(() => {
  const rows = handRows.value
  const rowCount = Math.max(1, rows.length)
  const maxCols = Math.max(1, ...rows.map(r => r.length))
  const stageW = Math.max(296, handStageWidth.value - 6)
  const availH = Math.max(360, tableSize.value.h)
  const isSide = effectiveLayout.value === 'side'

  const colGap = stageW >= 380 ? 8 : 6
  const rowGap = availH < 480 ? 6 : 8
  const maxCardW = Math.floor((stageW - colGap * (maxCols - 1)) / maxCols)

  const gearColW = isSide ? Math.max(96, (tableSize.value.w * 0.38 - 22) / 3) : Math.max(96, (tableSize.value.w - 22) / 3)
  let gearH: number
  let cardW: number
  let cardH: number

  if (isSide) {
    gearH = Math.max(66, Math.min(96, Math.round(gearColW * 0.68)))
    const sideRowH = Math.floor((Math.max(280, availH - 70) - rowGap * (rowCount - 1)) / rowCount)
    cardW = Math.min(148, maxCardW)
    cardH = Math.max(120, Math.min(Math.round(cardW * 1.5), sideRowH))
  } else {
    // Chrome: gear header(22) + hand header(20) + small hand pad(10) + panel pads/gaps(22) = ~74px
    const chromeH = availH < 480 ? 70 : 78
    const cardsBudget = Math.max(280, availH - chromeH)
    // Compact landscape 3x2 fixed equipment
    const rawGearH = Math.floor(cardsBudget * 0.165)
    gearH = Math.max(54, Math.min(Math.round(gearColW * 0.72), 98, rawGearH))
    // Give ALL remaining vertical space to the 2-row 3+2 hero auxiliary hand
    const handBudget = Math.max(220, cardsBudget - gearH * 2)
    const maxRowH = Math.floor((handBudget - rowGap * (rowCount - 1)) / rowCount)
    cardH = Math.max(106, Math.min(Math.round(maxCardW * 1.54), maxRowH))
    cardW = Math.min(maxCardW, Math.max(96, Math.round(cardH * 1.02)))
  }

  return {
    gearStyle: {
      '--gear-h': `${gearH}px`
    },
    handStyle: {
      '--card-w': `${cardW}px`,
      '--card-h': `${cardH}px`,
      '--hand-col-gap': `${colGap}px`,
      '--hand-row-gap': `${rowGap}px`
    }
  }
})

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

function showCard(copy: { id: string; level: number; uid?: number }, origin: HTMLElement) {
  inspectOrigin = origin
  cardDetail.value = copy
  playSound('inspect')
}

function transitionDetail(element: Element, done: () => void, entering: boolean) {
  const animations = cardZoom(element, inspectOrigin, entering)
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
    :data-phase="phase" :data-layout="effectiveLayout" :class="{ preparing, 'is-settling': Boolean(settlement) }">

    <!-- Enemy background fused with dual-layer health progress (no standalone health bar) -->
    <section class="arena" :style="{ '--art': art, '--hp-pct': (run ? health : 100) + '%' }" aria-label="敌人信息"
      :class="{
        'boss-arena': enemy.boss,
        'is-settling': Boolean(settlement),
        'is-hit': effectVisible,
        'is-critical': Boolean(run && health > 0 && health < 20),
        'foe-defeated': effectVisible && phase === 'reward',
        'boss-defeated': enemy.boss && effectVisible && phase === 'reward'
      }"
      :data-hit="effectVisible ? hitIntensity : undefined">
      <div class="arena__bg arena__bg--gray" aria-hidden="true"></div>
      <div class="arena__bg arena__bg--color" aria-hidden="true"></div>
      <div class="arena__hp-tint" aria-hidden="true"></div>
      <div v-if="run && health > 0 && health < 100" class="arena__hp-edge" :class="{ 'is-hit': effectVisible }" aria-hidden="true"></div>
      <div v-if="effectVisible" :key="'hit-flash-' + effectKey" class="arena__hit-flash" aria-hidden="true"></div>
      <div class="arena-shade" aria-hidden="true"></div>

      <div :key="board.stage" class="foe">
        <div class="foe-top-row">
          <span class="eyebrow">
            <i></i>
            {{ enemy.boss ? (isBreakthroughStage(enemy.stage) ? '破境首领' : '守境首领') : enemy.rank === 'rare' ? '稀有妖兽' : enemy.rank === 'elite' ? '精英敌人' : enemy.rank === 'special' ? '特殊敌人' : '试炼' }}
          </span>
          <button v-if="enemy.affixes.length || enemy.ward || enemy.rhythm?.length" class="foe-mechanism" :class="{ 'is-exposed': preview?.exposed }" type="button" @click="enemyDetail = true">
            {{ mechanism }} ↗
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
      <template v-if="effectVisible && result">
        <div :key="'slash-' + effectKey" class="slash" aria-hidden="true"></div>
        <div :key="'burst-' + effectKey" class="score-burst" aria-hidden="true">
          <i v-for="n in hitPresentation[hitIntensity].rays" :key="n" :style="{ '--ray': n * 360 / hitPresentation[hitIntensity].rays + 'deg' }"></i>
        </div>
      </template>
      <div v-if="breakthroughFlash || treasureFlash" class="breakthrough-flash" role="status">
        {{ breakthroughFlash ? '境界突破' : treasureFlash }}
      </div>
    </section>

    <p v-if="storageNotice" role="alert" class="warning">{{ storageNotice }}</p>

    <!-- Scrollable battle board: 3x2 Fixed Equipment -> Single-Row Overlapping Hand -> Unified Detail Bar -->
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
        <div class="gear-grid">
          <GameCard v-for="(id, index) in gearIds" :key="index" class="gear-card"
            :data-source="'g:' + id"
            :class="[sourceClasses('g:' + id), { 'gear-slot-alternative': availableSlots[index] }]"
            :card="catalog[id]" size="compact" thumbnail
            :disabled="Boolean(beforeStrike || settlement)"
            :resonant="isResonant('g:' + id)"
            :label="gearSlots[index] + (index >= 4 ? (index - 3) : '')"
            :aria-label="catalog[id].name + ' · ' + gearSlots[index]" :quality="equipped[index]?.quality"
            :level="equipped[index]?.level ?? 0" :stars="equipped[index]?.stars" :combat-level="gearLevel(index, id)"
            :campaign-growth="run?.expedition?.campaignGrowth ?? Boolean(equipped[index])"
            :score="scoringDisplay('g:' + id)?.text" :score-stat="scoringDisplay('g:' + id)?.stat" :score-tick="scoreIndex"
            :active-effects="(preview ?? preparationPreview)?.activeEffects?.['g:' + id]"
            @select="showEquipment(index, $event)" />
        </div>
      </section>

      <section v-if="!preparing && (phase === 'start' || phase === 'battle')" class="hand-panel panel" aria-label="辅助手牌">
        <div class="section-line">
          <h2>
            <i></i>手牌
            <small>{{ visibleBoard.selected.length }}/3</small>
            <span v-if="limitNotice" class="limit-keep-hint" role="status">已达上限 3/3 · 点击已选牌取消</span>
            <span v-else-if="phase === 'battle' && handCurseUids.length" class="curse-hand-hint" role="status">
              {{ selectedCurseCount ? '点弃牌本场放逐 · 不再出现' : '手含劫煞/双刃 · 弃牌可本场放逐' }}
            </span>
            <span v-else-if="phase === 'battle' && visibleBoard.selected.length === 1" class="solo-keep-hint">单牌留手</span>
          </h2>
          <div class="hand-header-right">
            <span class="hold-tip">点击选牌 · 长按详情</span>
            <span class="piles">牌<b>{{ visibleBoard.draw.length }}</b>·弃<b>{{ visibleBoard.discard.length }}</b><template v-if="visibleBoard.banished?.length">·驱<b class="pile-banished">{{ visibleBoard.banished.length }}</b></template></span>
          </div>
        </div>
        <div ref="handStage" class="hand-stage">
          <div class="hand-rows" :style="boardMetrics.handStyle"
            :class="['hand-count-' + shownHand.length, { 'has-selection': visibleBoard.selected.length > 0 }]">
            <div v-for="(row, rIdx) in handRows" :key="rIdx" class="hand-row-line">
              <div v-for="(copy, cIdx) in row" :key="deal + '-' + copy.uid" class="hand-slot"
                :class="{
                  'is-selected': visibleBoard.selected.includes(copy.uid),
                  'is-scoring-slot': beforeStrike && score.sources.includes('a:' + copy.uid)
                }">
                <GameCard class="hand-card" :data-source="'a:' + copy.uid"
                  :style="{ '--deal-index': rIdx * 3 + cIdx }" :class="sourceClasses('a:' + copy.uid)"
                  :card="catalog[copy.id]" minimal
                  :level="player && cardByUid(player, copy.uid)?.level || 0"
                  :quality="player ? cardByUid(player, copy.uid)?.quality : undefined"
                  :stars="player ? cardByUid(player, copy.uid)?.stars : undefined"
                  :combat-level="copy.level" :campaign-growth="run?.expedition?.campaignGrowth"
                  :disabled="!run || Boolean(beforeStrike)"
                  :selected="visibleBoard.selected.includes(copy.uid)"
                  :select-order="selectionOrder(copy.uid)"
                  :resonant="isResonant('a:' + copy.uid)"
                  hold-details
                  :matchup="phase === 'battle' ? elementMatchup(catalog[copy.id].element, enemy.element) : undefined"
                  :score="scoringDisplay('a:' + copy.uid)?.text" :score-stat="scoringDisplay('a:' + copy.uid)?.stat" :score-tick="scoreIndex"
                  :active-effects="preview?.activeEffects?.['a:' + copy.uid]"
                  @select="onHandCardClick(copy.uid)" @detail="showCard(copy, $event)" />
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
        <p class="prep-tip">点击左侧任意固定装备可弹出大卡面，进行详情查看、升级培养、选分支或换装对比。</p>
        <div class="dao-art-picker" aria-label="本命道技选择">
          <span>本命道技</span>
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
      <div class="actions" :class="{ 'has-recovery': phase === 'lost', 'has-continue': phase === 'lost' && Boolean(resumeCost) }">
        <button v-if="phase === 'lost'" class="secondary" @click="recovery">静心历练</button>
        <button v-if="phase === 'lost' && resumeCost" class="dao-button is-ready continue-button" @click="resumeFight">
          <span>燃元续战 +2招</span>
          <small>耗 {{ resumeCost.kind === 'dust' ? '蕴灵砂×1' : '修为×5' }}</small>
        </button>
        <button v-if="player.breakthrough !== null" class="primary" @click="tab = 'cultivate'">前往修行突破</button>
        <button v-else class="primary" @click="enter()">{{ phase === 'lost' ? '重战第 ' + (player.frontier + 1) + ' 关' : '挑战第 ' + (player.frontier + 1) + ' 关' }}</button>
      </div>
    </div>

    <div v-if="phase === 'battle'" class="combat-dock">
      <div class="actions battle-actions">
        <button class="secondary redraw-btn"
          :class="{ 'is-dispel': selectedCurseCount > 0 && board.redraws > 0, 'has-curse-target': handCurseUids.length > 0 && !selectedCurseCount && board.redraws > 0 }"
          :disabled="!run || Boolean(beforeStrike) || !board.redraws || !visibleBoard.selected.length" @click="replaceCards">
          <span>{{ selectedCurseCount > 0 ? '驱散弃牌' : '弃牌' }}</span>
          <small>余 {{ board.redraws }}</small>
        </button>
        <button class="dao-button" :class="{ 'is-ready': daoReady, 'is-armed': daoArmed }"
          :style="{ '--qi': currentQi + '%' }"
          :disabled="!run || Boolean(beforeStrike) || (!daoReady && !daoArmed)"
          :aria-pressed="daoArmed"
          :title="`${activeDaoArt.name}（${activeDaoArt.summary}）`"
          @click="activateDaoArt">
          <span class="dao-button__fill" aria-hidden="true"></span>
          <span class="dao-button__label">{{ daoArmed ? '已蓄势 · ' + activeDaoArt.name : activeDaoArt.name }}</span>
          <small class="dao-button__meta">
            <template v-if="daoArmed">点击取消</template>
            <template v-else-if="daoReady">蓄满 · 点击释放</template>
            <template v-else>{{ currentQi }}/{{ activeDaoArt.cost }}<template v-if="preview?.qiGain"> (+{{ preview.qiGain }})</template></template>
          </small>
        </button>
        <button class="primary strike" :disabled="!run || Boolean(beforeStrike) || Boolean(settlement)" @click="strike">
          <span class="strike-main">{{ beforeStrike || settlement ? '结算中…' : '出招' }}</span>
        </button>
      </div>
    </div>

    <!-- Translucent floating score calculation popup right over the live battle page -->
    <LiveSettlementBar v-if="settlement" :state="settlement" @skip="skipSettlement" @close="closeSettlement" />
  </main>

  <CampaignPanel v-else :inert="Boolean(bossIntro || settlement || ceremony || rewardOpen)" :tab="tab" :player="player"
    @train="enter" @trial="trial" @recovery="recovery" @challenge="enter()" @breakthrough="showBreakthrough" />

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
      <section tabindex="-1" class="modal panel" :class="{ 'modal--sheet': equipmentDetail !== null && Boolean(player && equippedDetail) }" role="dialog" aria-modal="true"
        :aria-label="settingsDialog ? '系统设置' : resonanceDialog ? '共鸣详情' : enemyDetail ? '敌人详情' : ledger ? '伤害明细' : cardDetail ? catalog[cardDetail.id].name : equipmentDetail !== null ? catalog[gearIds[equipmentDetail]].name : '试炼详情'">
        <button class="close" aria-label="关闭" @click="closeDialog">×</button>
        <SettingsDialog v-if="settingsDialog" :player="player" v-model:layout="layoutPref" @replace="handleReplaceSave" @reset="handleResetSave" />
        <ResonanceDialog v-else-if="resonanceDialog" :matches="resonanceMatches" :resonance-levels="board.resonanceLevels"
          :gear-r="activeCalc?.gearR" :auxiliary-r="activeCalc?.auxiliaryR" :element-relation="activeCalc?.elementRelation" />
        <EnemyDetailDialog v-else-if="enemyDetail" :enemy="enemy" :result="preview ?? result" :current-attack="currentAttack" />
        <LedgerDialog v-else-if="ledger" :preview="preview" :last="run?.last" />
        <CardDetailDialog v-else-if="cardDetail" :card-id="cardDetail.id" :combat-level="cardDetail.level"
          :owned="player && cardDetail.uid !== undefined ? cardByUid(player, cardDetail.uid) : undefined"
          :campaign-growth="run?.expedition?.campaignGrowth"
          :enemy-element="enemy.element"
          :active-effects="cardDetail.uid !== undefined ? preview?.activeEffects?.['a:' + cardDetail.uid] : undefined"
          :active-resonance-ids="resonanceMatches.map(m => m.id)" />
        <template v-else-if="equipmentDetail !== null">
          <OwnedCardDetail v-if="player && equippedDetail" :player="player" :card="equippedDetail" :slot="equipmentDetail"
            dismissible @dismiss="closeDialog" @upgraded="showTreasure('升星成功')" />
          <template v-else>
            <GameCard :card="catalog[gearIds[equipmentDetail]]" size="large" class="detail-portrait" aria-label="关闭装备详情" @select="closeDialog" />
            <p>{{ formatCardText(describe(catalog[gearIds[equipmentDetail]])) }}</p>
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
    <div v-if="tab === 'battle' && effectVisible && result" :key="effectKey" class="damage-display"
      :data-hit="hitIntensity" :style="{ '--hit-duration': hitDuration + 'ms' }" role="status">
      <span class="sr-only">本次伤害 {{ result.damage }}</span>
      <strong aria-hidden="true">−{{ shortNumber(result.damage) }}</strong>
    </div>
  </Teleport>

  <BossEntrance v-if="bossIntro" :name="enemy.name" :realm="enemy.realm" :health="shortNumber(enemy.target)" :artwork="art"
    :major="isBreakthroughStage(enemy.stage)" @finish="bossIntro = false" />
  <VictoryRitual v-if="ceremony" :summary="ceremony" :has-reward="Boolean(player?.pending)" @finish="finishVictory" />
  <RewardDialog v-if="rewardOpen && player" :player="player" @claimed="onClaim" />
</template>
