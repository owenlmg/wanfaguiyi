<script setup lang="ts" generic="T extends string | number | undefined">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { playSound } from '../sound'

export type SelectOption<V = string | number | undefined> = {
  value: V
  label: string
  hint?: string
  quality?: number
}

const props = defineProps<{
  modelValue: T
  options: SelectOption<T>[]
  ariaLabel: string
  disabled?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

const open = ref(false)
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
const activeIndex = ref(0)
const menuStyle = ref<Record<string, string>>({})

const current = computed(() => props.options.find(opt => opt.value === props.modelValue) ?? props.options[0])

function positionMenu() {
  const el = trigger.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const viewportHeight = window.innerHeight
  const viewportWidth = window.innerWidth
  const estimatedHeight = Math.min(280, props.options.length * 36 + 12)
  const openUp = rect.bottom + estimatedHeight + 8 > viewportHeight && rect.top > estimatedHeight
  const width = Math.max(rect.width, 136)
  const left = Math.min(Math.max(8, rect.left), viewportWidth - width - 8)
  menuStyle.value = openUp
    ? { left: left + 'px', bottom: (viewportHeight - rect.top + 4) + 'px', minWidth: width + 'px' }
    : { left: left + 'px', top: (rect.bottom + 4) + 'px', minWidth: width + 'px' }
}

function close(restoreFocus = false) {
  if (!open.value) return
  open.value = false
  unbindGlobal()
  if (restoreFocus) trigger.value?.focus({ preventScroll: true })
}

function onOutsidePointer(event: PointerEvent) {
  const target = event.target as Node | null
  if (!target) return
  if (trigger.value?.contains(target) || menu.value?.contains(target)) return
  close()
}

function onViewportChange() {
  if (open.value) positionMenu()
}

function bindGlobal() {
  window.addEventListener('pointerdown', onOutsidePointer, true)
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
}

function unbindGlobal() {
  window.removeEventListener('pointerdown', onOutsidePointer, true)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
}

async function toggleOpen() {
  if (props.disabled) return
  if (open.value) {
    close()
    return
  }
  activeIndex.value = Math.max(0, props.options.findIndex(opt => opt.value === props.modelValue))
  positionMenu()
  open.value = true
  bindGlobal()
  await nextTick()
  menu.value?.focus({ preventScroll: true })
}

function pick(option: SelectOption<T>) {
  if (option.value !== props.modelValue) {
    emit('update:modelValue', option.value)
    playSound('select')
  }
  close(true)
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    void toggleOpen()
  }
}

function onMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close(true)
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % props.options.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + props.options.length) % props.options.length
  } else if (event.key === 'Home') {
    event.preventDefault()
    activeIndex.value = 0
  } else if (event.key === 'End') {
    event.preventDefault()
    activeIndex.value = props.options.length - 1
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    const opt = props.options[activeIndex.value]
    if (opt) pick(opt)
  } else if (event.key === 'Tab') {
    close()
  }
}

onBeforeUnmount(unbindGlobal)
</script>

<template>
  <button ref="trigger" type="button" class="game-select" :class="{ 'is-open': open }"
    role="combobox" :aria-label="ariaLabel" :aria-expanded="open" aria-haspopup="listbox"
    :disabled="disabled" @click="toggleOpen" @keydown="onTriggerKeydown">
    <span class="game-select__value" :data-quality="current?.quality">
      <i v-if="current?.quality !== undefined" class="game-select__dot" aria-hidden="true"></i>
      {{ current?.label }}
    </span>
    <span class="game-select__arrow" aria-hidden="true">▾</span>
  </button>

  <Teleport to="body">
    <Transition name="select-pop">
      <ul v-if="open" ref="menu" tabindex="-1" class="game-select__menu" :style="menuStyle"
        role="listbox" :aria-label="ariaLabel" @keydown="onMenuKeydown">
        <li v-for="(opt, idx) in options" :key="String(opt.value)" role="option"
          class="game-select__option"
          :class="{ 'is-selected': opt.value === modelValue, 'is-active': idx === activeIndex }"
          :aria-selected="opt.value === modelValue"
          :data-quality="opt.quality"
          @mouseenter="activeIndex = idx"
          @click="pick(opt)">
          <span class="game-select__mark" aria-hidden="true">{{ opt.value === modelValue ? '◈' : '' }}</span>
          <span class="game-select__option-label">
            <i v-if="opt.quality !== undefined" class="game-select__dot" aria-hidden="true"></i>
            {{ opt.label }}
          </span>
          <small v-if="opt.hint" class="game-select__hint">{{ opt.hint }}</small>
        </li>
      </ul>
    </Transition>
  </Teleport>
</template>
