<script setup lang="ts">
import { catalog, resonances } from '../engine'
import type { ElementRelation } from '../engine'
import { formatMultiplier } from '../combat-ui'

type Match = { id: string; name: string; scope: string; sources: string[] }

const props = defineProps<{
  matches: Match[]
  resonanceLevels: Record<string, number>
  gearR?: string
  auxiliaryR?: string
  elementRelation?: ElementRelation
}>()

function factorText(id: string) {
  const res = resonances.find(item => item.id === id)
  if (!res) return ''
  const level = props.resonanceLevels[id] ?? 0
  const total = res.factor + level * res.upgrade
  return '×' + (total / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function sourceNames(sources: string[]) {
  return sources
    .filter(s => s.startsWith('g:'))
    .map(s => catalog[s.slice(2)]?.name)
    .filter(Boolean)
    .join(' + ')
}
</script>

<template>
  <h2>共鸣与五行联动</h2>
  <p class="resonance-dialog-summary">
    装备共鸣 <strong>×{{ formatMultiplier(gearR) }}</strong> · 辅助共鸣 <strong>×{{ formatMultiplier(auxiliaryR) }}</strong>
  </p>

  <section v-if="elementRelation && (elementRelation.status !== 'neutral' || elementRelation.exoticLabels?.length)" class="cultivation-section">
    <h3>五行与异灵根</h3>
    <div class="resonance-dialog-tags">
      <span v-if="elementRelation.status !== 'neutral' && elementRelation.status !== 'exotic'"
        class="element-rel-badge" :class="'element-rel-badge--' + elementRelation.status">
        {{ elementRelation.label }}
      </span>
      <span v-for="label in elementRelation.exoticLabels ?? []" :key="label" class="element-rel-badge element-rel-badge--exotic">
        {{ label }}
      </span>
    </div>
  </section>

  <section class="cultivation-section">
    <h3>已触发共鸣（{{ matches.length }}）</h3>
    <p v-if="!matches.length">当前尚未触发共鸣。调整装备组合或选择相生/同频属性的辅助牌即可激活。</p>
    <ul v-else class="resonance-detail-list">
      <li v-for="match in matches" :key="match.id" :data-scope="match.scope">
        <span class="res-scope-tag">{{ match.scope === 'gear' ? '装备' : '辅助' }}</span>
        <strong>{{ match.name }}<sup v-if="resonanceLevels[match.id]">+{{ resonanceLevels[match.id] }}</sup></strong>
        <span class="res-factor">{{ factorText(match.id) }}</span>
        <small v-if="match.scope === 'gear' && sourceNames(match.sources)">{{ sourceNames(match.sources) }}</small>
      </li>
    </ul>
  </section>
</template>
