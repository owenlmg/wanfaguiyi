<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import type { VictorySummary } from './campaign'
import { audioManager, playSound } from './sound'
defineProps<{ summary: VictorySummary; hasReward: boolean }>()
const emit = defineEmits<{ finish: [] }>()
const dialog = ref<HTMLElement>()
let timer: ReturnType<typeof setTimeout>
function finish() {
  clearTimeout(timer)
  emit('finish')
}
onMounted(() => {
  dialog.value?.focus()
  playSound('win')
  const fast = audioManager.settings.fast || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  timer = setTimeout(finish, fast ? 420 : 1960)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <Teleport to="body">
    <div ref="dialog" class="ritual-overlay victory-overlay" role="dialog" aria-modal="true" aria-labelledby="victory-heading" tabindex="-1"
      :class="{ 'victory-fast': audioManager.settings.fast }" @click.self="finish" @keydown.esc="finish">
      <div class="victory-banner" @click="finish">
        <p>{{ summary.mode === 'trial' ? '破境试炼' : summary.mode === 'training' ? '历练告捷' : '首通告捷' }}</p>
        <h2 id="victory-heading">战斗胜利</h2>
        <dl class="victory-stats">
          <div><dt>本场修为</dt><dd>+{{ summary.cultivation }}</dd></div>
          <div><dt>卡牌经验合计</dt><dd>+{{ summary.cardXp }}</dd></div>
          <div><dt>本场最高伤害</dt><dd>{{ summary.peak }}</dd></div>
        </dl>
        <div v-if="summary.masteryNotice" class="victory-levelups victory-mastery">
          <strong>功法精进</strong>
          <span>{{ summary.masteryNotice }}</span>
        </div>
        <div v-if="summary.levelUps?.length" class="victory-levelups">
          <strong>卡牌升级</strong>
          <span>{{ summary.levelUps.map(item => `${item.name} Lv.${item.from}→Lv.${item.to}`).join(' · ') }}</span>
        </div>
        <button class="secondary" @click.stop="finish">{{ hasReward ? '跳过 · 查看机缘' : '跳过 · 返回战斗' }}</button>
      </div>
    </div>
  </Teleport>
</template>
