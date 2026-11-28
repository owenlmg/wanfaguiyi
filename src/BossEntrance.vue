<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { audioManager, playSound } from './sound'

const props = defineProps<{ name: string; realm: string; health: string; artwork: string; major: boolean }>()
const emit = defineEmits<{ finish: [] }>()
const dialog = ref<HTMLElement>()
let timer: ReturnType<typeof setTimeout>
function finish() {
  clearTimeout(timer)
  emit('finish')
}
onMounted(() => {
  dialog.value?.focus({ preventScroll: true })
  playSound(props.major ? 'boss' : 'rank-boss')
  const fast = audioManager.settings.fast || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  timer = setTimeout(finish, fast ? 500 : props.major ? 1750 : 1350)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <Teleport to="body">
    <section ref="dialog" class="boss-entrance" :class="{ 'boss-entrance--major': major }" :style="{ '--boss-art': artwork }"
      role="dialog" aria-modal="true" aria-labelledby="boss-entrance-heading" tabindex="-1" @keydown.esc="finish" @click.self="finish">
      <div class="boss-entrance__banner">
        <p>{{ realm }} · {{ major ? '破境首领' : '守境首领' }}</p>
        <h2 id="boss-entrance-heading">{{ name }}</h2>
        <p>生命 {{ health }}</p>
        <button class="secondary" type="button" @click="finish">跳过登场</button>
      </div>
    </section>
  </Teleport>
</template>
