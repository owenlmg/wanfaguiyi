<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{ source: HTMLElement; target: HTMLElement }>()
const emit = defineEmits<{ impact: [] }>()
const canvas = ref<HTMLCanvasElement>()
let frame = 0

onMounted(() => {
  const layer = canvas.value
  const ctx = layer?.getContext('2d')
  if (!layer || !ctx) return

  const start = performance.now()
  const travelMs = 65
  const duration = 145
  const offsets = [0, -.55, .74, -.93, .34, -.4, .76, -.45, 0]
  let impacted = false

  function draw(now: number) {
    if (!layer || !ctx || !props.source.isConnected || !props.target.isConnected) return
    const elapsed = now - start
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.round(layer.clientWidth * dpr)
    const height = Math.round(layer.clientHeight * dpr)
    if (layer.width !== width || layer.height !== height) {
      layer.width = width
      layer.height = height
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width / dpr, height / dpr)
    if (elapsed >= duration && impacted) return

    const source = props.source.getBoundingClientRect()
    const target = props.target.getBoundingClientRect()
    const x = source.left + source.width * .76
    const y = source.top + source.height * .52
    const dx = target.left + target.width * .5 - x
    const dy = target.top + target.height * .42 - y
    const length = Math.hypot(dx, dy) || 1
    const amplitude = Math.min(24, length * .12)
    const segments = offsets.length - 1
    const visible = Math.min(segments, Math.max(0, elapsed / travelMs) * segments)

    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let step = 1; step <= Math.ceil(visible); step++) {
      const fraction = Math.min(1, visible - step + 1)
      const position = (step - 1 + fraction) / segments
      const jitter = (offsets[step - 1] + (offsets[step] - offsets[step - 1]) * fraction) * amplitude
      ctx.lineTo(x + dx * position - dy / length * jitter, y + dy * position + dx / length * jitter)
    }
    ctx.globalAlpha = Math.min(1, Math.max(.28, (duration - elapsed) / (duration - travelMs)))
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#b775ff'
    ctx.shadowColor = '#b856ff'
    ctx.shadowBlur = 13
    ctx.lineWidth = 7
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.strokeStyle = '#fff4ff'
    ctx.lineWidth = 2.4
    ctx.stroke()

    if (!impacted && visible === segments) {
      impacted = true
      emit('impact')
    }
    frame = requestAnimationFrame(draw)
  }

  frame = requestAnimationFrame(draw)
})

onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <Teleport to="body">
    <canvas ref="canvas" class="opening-lightning" aria-hidden="true"></canvas>
  </Teleport>
</template>
