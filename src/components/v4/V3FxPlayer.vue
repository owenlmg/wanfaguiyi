<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { V3_FX_MAP, getFxAssetUrl } from '../../data/v3-assets'
import type { V3FxKey } from '../../data/v3-assets'

const props = defineProps<{
  fxKey: V3FxKey
  /** Increment playKey to trigger a fresh non-blocking 12-frame playback */
  playKey?: number
  size?: number
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'done'): void
}>()

const frame = ref(-1)
let rafId = 0
let startTs = 0

const prefersReduced =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const spec = computed(() => V3_FX_MAP[props.fxKey])

const spriteStyle = computed(() => {
  const f = Math.max(0, Math.min(spec.value.frames - 1, frame.value))
  const col = f % spec.value.cols
  const row = Math.floor(f / spec.value.cols)
  const xPct = spec.value.cols > 1 ? (col / (spec.value.cols - 1)) * 100 : 0
  const yPct = spec.value.rows > 1 ? (row / (spec.value.rows - 1)) * 100 : 0
  const sz = props.size ?? 192
  return {
    width: `${sz}px`,
    height: `${sz}px`,
    backgroundImage: `url('${getFxAssetUrl(props.fxKey)}')`,
    backgroundSize: `${spec.value.cols * 100}% ${spec.value.rows * 100}%`,
    backgroundPosition: `${xPct}% ${yPct}%`,
  }
})

function stop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  frame.value = -1
}

function play() {
  stop()
  if (props.disabled || prefersReduced) {
    emit('done')
    return
  }
  startTs = performance.now()
  const frameMs = 1000 / spec.value.fps
  const totalFrames = spec.value.frames

  const step = (now: number) => {
    const idx = Math.floor((now - startTs) / frameMs)
    if (idx >= totalFrames) {
      stop()
      emit('done')
      return
    }
    frame.value = idx
    rafId = requestAnimationFrame(step)
  }
  frame.value = 0
  rafId = requestAnimationFrame(step)
}

watch(
  () => [props.fxKey, props.playKey, props.disabled],
  () => {
    if ((props.playKey ?? 0) > 0 && !props.disabled) {
      play()
    } else if (props.disabled) {
      stop()
    }
  },
)

onMounted(() => {
  if ((props.playKey ?? 1) > 0 && !props.disabled) {
    play()
  }
})

onUnmounted(stop)
</script>

<template>
  <div v-if="frame >= 0" class="v3-fx-sprite" :style="spriteStyle" aria-hidden="true" />
</template>

<style scoped>
.v3-fx-sprite {
  pointer-events: none;
  background-repeat: no-repeat;
  will-change: background-position;
  filter: drop-shadow(0 0 12px rgba(255, 226, 161, 0.35));
}
</style>
