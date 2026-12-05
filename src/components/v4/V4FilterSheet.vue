<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import SvgIcon from './SvgIcon.vue'

export interface FilterGroupOption {
  value: string | number
  label: string
  accent?: string
}

export interface FilterGroup {
  key: string
  label: string
  options: FilterGroupOption[]
}

const props = defineProps<{
  open: boolean
  title?: string
  groups: FilterGroup[]
  modelValue: Record<string, string | number>
  defaults: Record<string, string | number>
  previewCountFn: (draft: Record<string, string | number>) => number
  itemUnit?: string
}>()

const emit = defineEmits<{
  (e: 'apply', value: Record<string, string | number>): void
  (e: 'close'): void
}>()

const sheetId = `flt_${Math.random().toString(36).slice(2, 9)}`
const draft = ref<Record<string, string | number>>({})
let pushedHistory = false

const previewCount = computed(() => props.previewCountFn(draft.value))
const activeFilterCount = computed(() =>
  Object.keys(props.defaults).filter(k => draft.value[k] !== props.defaults[k]).length,
)

function setGroupValue(groupKey: string, val: string | number) {
  draft.value = { ...draft.value, [groupKey]: val }
}

function resetDraft() {
  draft.value = { ...props.defaults }
}

function handlePopState() {
  if (!props.open || !pushedHistory) return
  pushedHistory = false
  emit('close')
}

function closeWithHistoryCleanup() {
  if (pushedHistory) {
    pushedHistory = false
    try {
      if (window.history.state && window.history.state.v4Sheet === sheetId) {
        window.history.back()
      }
    } catch {}
  }
  emit('close')
}

function confirmApply() {
  emit('apply', { ...draft.value })
  closeWithHistoryCleanup()
}

function handleKeyDown(e: KeyboardEvent) {
  if (!props.open) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeWithHistoryCleanup()
  }
}

watch(
  () => props.open,
  isOpen => {
    if (isOpen) {
      draft.value = { ...props.modelValue }
      try {
        window.history.pushState({ ...(window.history.state ?? {}), v4Sheet: sheetId }, '')
        pushedHistory = true
      } catch {
        pushedHistory = false
      }
      window.addEventListener('popstate', handlePopState)
      window.addEventListener('keydown', handleKeyDown, true)
    } else {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('keydown', handleKeyDown, true)
      if (pushedHistory) {
        pushedHistory = false
        try {
          if (window.history.state && window.history.state.v4Sheet === sheetId) {
            window.history.back()
          }
        } catch {}
      }
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('popstate', handlePopState)
  window.removeEventListener('keydown', handleKeyDown, true)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="v4-sheet-fade">
      <div
        v-if="open"
        class="v4-sheet-backdrop"
        role="dialog"
        aria-modal="true"
        :aria-label="title ?? '组合筛选'"
        data-testid="v4-filter-sheet"
        @click.self="closeWithHistoryCleanup"
      >
        <div class="v4-sheet-panel">
          <div class="sheet-handle" aria-hidden="true" />
          <header class="sheet-head">
            <div class="sheet-head-txt">
              <h3 class="v4-title sheet-title">{{ title ?? '灵牌筛选' }}</h3>
              <span v-if="activeFilterCount > 0" class="active-badge v4-num">已选 {{ activeFilterCount }} 项</span>
            </div>
            <button
              type="button"
              class="sheet-close-btn"
              aria-label="取消筛选"
              @click="closeWithHistoryCleanup"
            >
              取消
            </button>
          </header>

          <div class="sheet-body">
            <section v-for="g in groups" :key="g.key" class="flt-group">
              <div class="flt-group-title">{{ g.label }}</div>
              <div class="flt-chips" role="radiogroup" :aria-label="g.label">
                <button
                  v-for="opt in g.options"
                  :key="`${g.key}-${String(opt.value)}`"
                  type="button"
                  role="radio"
                  :aria-checked="draft[g.key] === opt.value"
                  :data-filter-group="g.key"
                  :data-filter-value="String(opt.value)"
                  class="flt-chip"
                  :class="{ active: draft[g.key] === opt.value }"
                  :style="opt.accent && draft[g.key] === opt.value ? { borderColor: opt.accent, color: opt.accent } : undefined"
                  @click="setGroupValue(g.key, opt.value)"
                >
                  <SvgIcon v-if="draft[g.key] === opt.value" name="check" :size="12" />
                  <span>{{ opt.label }}</span>
                </button>
              </div>
            </section>
          </div>

          <footer class="sheet-foot">
            <button
              type="button"
              class="v4-btn foot-reset-btn"
              data-testid="filter-reset-btn"
              @click="resetDraft"
            >
              重置
            </button>
            <button
              type="button"
              class="v4-btn v4-btn-primary foot-apply-btn v4-num"
              data-testid="filter-apply-btn"
              @click="confirmApply"
            >
              查看 {{ previewCount }} {{ itemUnit ?? '张' }}
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.v4-sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 220;
  background: rgba(4, 7, 14, 0.76);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.v4-sheet-panel {
  width: min(100%, 480px);
  max-height: 82dvh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #161F31 0%, #0D1422 100%);
  border: 1px solid rgba(212, 175, 106, 0.56);
  border-bottom: none;
  border-radius: 16px 16px 0 0;
  box-shadow: 0 -10px 36px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 228, 168, 0.16);
  overflow: hidden;
}

@media (min-width: 640px) {
  .v4-sheet-backdrop {
    align-items: center;
    padding: 20px;
  }
  .v4-sheet-panel {
    max-width: 440px;
    border-bottom: 1px solid rgba(212, 175, 106, 0.56);
    border-radius: 14px;
  }
}

.sheet-handle {
  width: 38px;
  height: 4px;
  border-radius: 999px;
  background: rgba(212, 175, 106, 0.42);
  margin: 8px auto 2px;
  flex-shrink: 0;
}

.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 16px 12px;
  border-bottom: 1px solid rgba(121, 97, 58, 0.34);
  flex-shrink: 0;
}

.sheet-head-txt {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sheet-title {
  font-size: 16px;
  color: var(--gold-bright);
  letter-spacing: 0.06em;
}

.active-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(121, 97, 58, 0.36);
  border: 1px solid rgba(212, 175, 106, 0.55);
  color: var(--gold-bright);
}

.sheet-close-btn {
  min-height: 36px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(154, 166, 186, 0.32);
  background: rgba(16, 24, 38, 0.8);
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: 13px;
  cursor: pointer;
}

.sheet-body {
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: 54dvh;
}

.flt-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.flt-group-title {
  font-family: var(--font-serif);
  font-size: 13px;
  font-weight: 700;
  color: var(--gold);
  letter-spacing: 0.06em;
}

.flt-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.flt-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid rgba(121, 97, 58, 0.38);
  background: rgba(11, 16, 26, 0.88);
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease, color 0.14s ease;
}

.flt-chip.active {
  border-color: rgba(238, 200, 122, 0.88);
  background: linear-gradient(180deg, rgba(84, 64, 32, 0.48), rgba(34, 27, 16, 0.74));
  color: var(--gold-bright);
}

.sheet-foot {
  display: flex;
  gap: 10px;
  padding: 10px 16px calc(12px + var(--safe-bottom, 0px));
  border-top: 1px solid rgba(121, 97, 58, 0.36);
  background: rgba(10, 15, 25, 0.94);
  flex-shrink: 0;
}

.foot-reset-btn {
  flex: 0 0 92px;
  min-height: 44px;
}

.foot-apply-btn {
  flex: 1 1 auto;
  min-height: 44px;
  font-size: 15px;
  font-weight: 700;
}

.v4-sheet-fade-enter-active,
.v4-sheet-fade-leave-active {
  transition: opacity 0.18s ease;
}
.v4-sheet-fade-enter-active .v4-sheet-panel,
.v4-sheet-fade-leave-active .v4-sheet-panel {
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.v4-sheet-fade-enter-from,
.v4-sheet-fade-leave-to {
  opacity: 0;
}
.v4-sheet-fade-enter-from .v4-sheet-panel,
.v4-sheet-fade-leave-to .v4-sheet-panel {
  transform: translateY(28px);
}
</style>
