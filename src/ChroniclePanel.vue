<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { achievementProgress, hitGearNames } from './chronicle'
import type { HistoryEntry } from './chronicle'
import type { Player } from './campaign'
import { catalog } from './engine'

const props = defineProps<{ player: Player }>()
const filter = ref('all')
const page = ref(0)
const pageSize = 20
const filters = [
  { id: 'all', name: '全部' },
  { id: 'combat', name: '战斗' },
  { id: 'growth', name: '成长' },
  { id: 'loot', name: '机缘' },
  { id: 'achievement', name: '成就' }
]
const groups: Record<string, HistoryEntry['kind'][]> = {
  combat: ['clear', 'defeat', 'practice', 'trial'],
  growth: ['start', 'breakthrough', 'equip', 'cultivate', 'star', 'branch', 'salvage'],
  loot: ['loot'], achievement: ['achievement']
}
const names: Record<HistoryEntry['kind'], string> = {
  start:'启程', clear:'首通', defeat:'失利', practice:'历练', trial:'试炼', breakthrough:'突破',
  loot:'机缘', equip:'换装', cultivate:'培养', star:'升星', branch:'分支', salvage:'炼化', achievement:'成就'
}
const achievements = computed(() => achievementProgress(props.player))
const timeline = computed(() => [...props.player.history].reverse().filter(item =>
  filter.value === 'all' || groups[filter.value]?.includes(item.kind)))
const pages = computed(() => Math.max(1, Math.ceil(timeline.value.length / pageSize)))
const entries = computed(() => timeline.value.slice(page.value * pageSize, (page.value + 1) * pageSize))
watch(filter, () => { page.value = 0 })
watch(pages, value => { if (page.value >= value) page.value = value - 1 })
</script>

<template>
  <section class="cultivation-section chronicle-record">
    <h2>最高单次伤害</h2>
    <strong class="record-number">{{ player.peak }}</strong>
    <template v-if="player.bestHit">
      <p>第 {{ player.bestHit.stage + 1 }} 关 · {{ player.bestHit.enemy }}</p>
      <details><summary>查看纪录构筑</summary>
        <p>装备 {{ hitGearNames(player.bestHit) }}</p>
        <p>辅助 {{ player.bestHit.auxiliaries.map(id => catalog[id].name).join('、') || '未选辅助' }}</p>
      </details>
    </template>
    <p v-else-if="player.peak !== '0'">旧档保留了伤害数值。刷新纪录时将记录当时的构筑。</p>
  </section>
  <section class="cultivation-section" aria-label="成就">
    <h2>成就 {{ player.achievements.length }} / {{ achievements.length }}</h2>
    <div class="achievement-grid">
      <article v-for="item in achievements" :key="item.id" :class="{ unlocked: item.unlocked }">
        <strong>{{ item.name }}</strong><small>{{ item.text }}</small>
        <small>{{ item.unlocked ? '已达成' : item.value + ' / ' + item.target }}</small>
      </article>
    </div>
  </section>
  <section class="cultivation-section" aria-label="完整修仙历程">
    <h2>完整修仙历程</h2>
    <div class="collection-actions chronicle-filters">
      <button v-for="entry in filters" :key="entry.id" class="secondary" :aria-pressed="filter === entry.id" @click="filter = entry.id">{{ entry.name }}</button>
    </div>
    <p v-if="!entries.length">暂无此类记录。</p>
    <ol v-else class="chronicle-list" reversed>
      <li v-for="(event, index) in entries" :key="page * pageSize + index">
        <span class="chronicle-kind">{{ names[event.kind] }}</span>
        <strong>{{ event.title }}</strong>
        <small>第 {{ event.stage + 1 }} 关<template v-if="event.detail"> · {{ event.detail }}</template><template v-if="event.damage"> · 累计 {{ event.damage }}</template></small>
      </li>
    </ol>
    <div class="collection-actions">
      <button class="secondary" :disabled="page === 0" @click="page--">上一页</button>
      <span>{{ page + 1 }} / {{ pages }} · {{ timeline.length }} 条</span>
      <button class="secondary" :disabled="page + 1 >= pages" @click="page++">下一页</button>
    </div>
  </section>
</template>
