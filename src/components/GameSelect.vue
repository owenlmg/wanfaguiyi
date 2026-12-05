<script setup lang="ts" generic="T extends string | number | undefined">
import { computed, ref } from 'vue'
import { playSound } from '../sound'
import SvgIcon from './v4/SvgIcon.vue'
import V4SelectSheet from './v4/V4SelectSheet.vue'
import type { SelectSheetOption } from './v4/V4SelectSheet.vue'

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
const current = computed(() => props.options.find(opt => opt.value === props.modelValue) ?? props.options[0])

const sheetOptions = computed<SelectSheetOption[]>(() =>
  props.options.map((opt, idx) => ({
    value: opt.value === undefined ? `__undef_${idx}` : opt.value,
    label: opt.label,
    desc: opt.hint,
  })),
)

const sheetValue = computed<string | number>(() => {
  if (props.modelValue === undefined) {
    const idx = props.options.findIndex(o => o.value === undefined)
    return idx >= 0 ? `__undef_${idx}` : ''
  }
  return props.modelValue
})

function handleSelect(val: string | number) {
  const matched = props.options.find((opt, idx) =>
    opt.value === undefined ? `__undef_${idx}` === val : opt.value === val,
  )
  if (!matched) return
  if (matched.value !== props.modelValue) {
    emit('update:modelValue', matched.value)
    playSound('select')
  }
  open.value = false
}
</script>

<template>
  <button
    type="button"
    class="game-select-trigger"
    :aria-label="ariaLabel"
    :disabled="disabled"
    @click="!disabled && (open = true)"
  >
    <span class="game-select-value">{{ current?.label ?? '' }}</span>
    <span class="game-select-switch">
      <span>切换</span>
      <SvgIcon name="chevron-down" :size="12" />
    </span>
  </button>

  <V4SelectSheet
    :open="open"
    :title="ariaLabel"
    :options="sheetOptions"
    :model-value="sheetValue"
    @update:model-value="handleSelect"
    @close="open = false"
  />
</template>

<style scoped>
.game-select-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 36px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(212, 175, 106, 0.45);
  background: rgba(12, 18, 30, 0.88);
  color: var(--text, #EAE3D5);
  font-family: var(--font-sans, sans-serif);
  font-size: 13px;
  cursor: pointer;
}

.game-select-value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.game-select-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--gold-bright, #FFE2A1);
  font-size: 11.5px;
  font-weight: 700;
  flex-shrink: 0;
}
</style>
