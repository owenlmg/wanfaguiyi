<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import SvgIcon from './SvgIcon.vue'

export interface SelectSheetOption {
  value: string | number
  label: string
  desc?: string
  badge?: string
  disabled?: boolean
}

const props = defineProps<{
  open: boolean
  title: string
  subtitle?: string
  options: SelectSheetOption[]
  modelValue: string | number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number): void
  (e: 'close'): void
}>()

const sheetId = `sel_${Math.random().toString(36).slice(2, 9)}`
const focusIdx = ref(0)
const listRef = ref<HTMLElement | null>(null)
let pushedHistory = false

function syncInitialFocus() {
  const idx = props.options.findIndex(o => o.value === props.modelValue && !o.disabled)
  focusIdx.value = idx >= 0 ? idx : Math.max(0, props.options.findIndex(o => !o.disabled))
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

function chooseOption(opt: SelectSheetOption) {
  if (opt.disabled) return
  emit('update:modelValue', opt.value)
  closeWithHistoryCleanup()
}

function moveFocus(step: number) {
  const len = props.options.length
  if (len === 0) return
  let next = focusIdx.value
  for (let i = 0; i < len; i++) {
    next = (next + step + len) % len
    if (!props.options[next]?.disabled) {
      focusIdx.value = next
      break
    }
  }
  void nextTick(() => {
    const btns = listRef.value?.querySelectorAll<HTMLButtonElement>('[data-sheet-opt]')
    btns?.[focusIdx.value]?.focus()
  })
}

function handleKeyDown(e: KeyboardEvent) {
  if (!props.open) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeWithHistoryCleanup()
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    moveFocus(1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    moveFocus(-1)
  } else if (e.key === 'Home') {
    e.preventDefault()
    focusIdx.value = Math.max(0, props.options.findIndex(o => !o.disabled))
  } else if (e.key === 'End') {
    e.preventDefault()
    for (let i = props.options.length - 1; i >= 0; i--) {
      if (!props.options[i]?.disabled) {
        focusIdx.value = i
        break
      }
    }
  }
}

watch(
  () => props.open,
  isOpen => {
    if (isOpen) {
      syncInitialFocus()
      try {
        window.history.pushState({ ...(window.history.state ?? {}), v4Sheet: sheetId }, '')
        pushedHistory = true
      } catch {
        pushedHistory = false
      }
      window.addEventListener('popstate', handlePopState)
      window.addEventListener('keydown', handleKeyDown, true)
      void nextTick(() => {
        const btns = listRef.value?.querySelectorAll<HTMLButtonElement>('[data-sheet-opt]')
        const activeBtn = btns?.[focusIdx.value]
        activeBtn?.focus()
        activeBtn?.scrollIntoView({ block: 'nearest' })
      })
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
        :aria-label="title"
        data-testid="v4-select-sheet"
        @click.self="closeWithHistoryCleanup"
      >
        <div class="v4-sheet-panel">
          <div class="sheet-handle" aria-hidden="true" />
          <header class="sheet-head">
            <div class="sheet-head-txt">
              <h3 class="v4-title sheet-title">{{ title }}</h3>
              <p v-if="subtitle" class="sheet-sub">{{ subtitle }}</p>
            </div>
            <button
              type="button"
              class="sheet-close-btn"
              aria-label="关闭选择面板"
              @click="closeWithHistoryCleanup"
            >
              取消
            </button>
          </header>

          <div ref="listRef" class="sheet-list" role="listbox" :aria-label="title">
            <button
              v-for="(opt, idx) in options"
              :key="String(opt.value)"
              type="button"
              role="option"
              data-sheet-opt
              class="sheet-opt-row"
              :class="{
                active: opt.value === modelValue,
                disabled: opt.disabled,
                focused: idx === focusIdx,
              }"
              :aria-selected="opt.value === modelValue"
              :disabled="opt.disabled"
              @click="chooseOption(opt)"
              @focus="focusIdx = idx"
            >
              <div class="sor-main">
                <div class="sor-title-line">
                  <span class="sor-label">{{ opt.label }}</span>
                  <span v-if="opt.badge" class="sor-badge">{{ opt.badge }}</span>
                </div>
                <div v-if="opt.desc" class="sor-desc">{{ opt.desc }}</div>
              </div>
              <span class="sor-check" aria-hidden="true">
                <SvgIcon v-if="opt.value === modelValue" name="check" :size="16" />
              </span>
            </button>
          </div>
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
  max-height: 78dvh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #161F31 0%, #0D1422 100%);
  border: 1px solid rgba(212, 175, 106, 0.56);
  border-bottom: none;
  border-radius: 16px 16px 0 0;
  box-shadow: 0 -10px 36px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 228, 168, 0.16);
  padding-bottom: calc(12px + var(--safe-bottom, 0px));
  overflow: hidden;
}

@media (min-width: 640px) {
  .v4-sheet-backdrop {
    align-items: center;
    padding: 20px;
  }
  .v4-sheet-panel {
    max-width: 420px;
    border-bottom: 1px solid rgba(212, 175, 106, 0.56);
    border-radius: 14px;
    padding-bottom: 12px;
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
  min-width: 0;
}

.sheet-title {
  font-size: 16px;
  color: var(--gold-bright);
  letter-spacing: 0.06em;
}

.sheet-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-sub);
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

.sheet-list {
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 10px 14px 4px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 58dvh;
}

.sheet-opt-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 48px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(121, 97, 58, 0.34);
  background: rgba(12, 18, 30, 0.86);
  color: var(--text);
  text-align: left;
  font-family: var(--font-sans);
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease, transform 0.1s ease;
}

.sheet-opt-row:active:not(:disabled) {
  transform: scale(0.985);
}

.sheet-opt-row:focus-visible {
  outline: 2px solid var(--gold-bright);
  outline-offset: 1px;
}

.sheet-opt-row.active {
  border-color: rgba(238, 200, 122, 0.88);
  background: linear-gradient(180deg, rgba(84, 64, 32, 0.44), rgba(34, 27, 16, 0.72));
  box-shadow: inset 0 0 0 1px rgba(255, 228, 168, 0.16);
}

.sheet-opt-row.disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.sor-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sor-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sor-label {
  font-family: var(--font-serif);
  font-size: 14.5px;
  font-weight: 700;
  color: #FFF7E8;
}

.sheet-opt-row.active .sor-label {
  color: var(--gold-bright);
}

.sor-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid rgba(212, 175, 106, 0.42);
  background: rgba(121, 97, 58, 0.28);
  color: var(--gold-bright);
}

.sor-desc {
  font-size: 12px;
  color: var(--text-sub);
  line-height: 1.35;
}

.sor-check {
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gold-bright);
  flex-shrink: 0;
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
