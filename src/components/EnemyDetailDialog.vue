<script setup lang="ts">
import { computed } from 'vue'
import type { Encounter, Result } from '../engine'
import { corruptionById } from '../corruptions'
import { describeWard, elementCountering, elementGenerating, elementResistedBy } from '../world'

const props = defineProps<{
  enemy: Encounter
  result: Result | null
  currentAttack: number
}>()

const elementInfo = computed(() => {
  const el = props.enemy.element
  if (!el) return null
  const counter = elementCountering(el)
  const assist = elementGenerating(counter)
  const resisted = elementResistedBy(el)
  return { el, counter, assist, resisted }
})
</script>

<template>
  <div class="foe-heading">
    <h2>{{ enemy.name }}</h2>
    <span v-if="elementInfo" class="enemy-element-seal" :data-element="elementInfo.el">
      <strong>{{ elementInfo.el }}</strong>
      <small>五行</small>
    </span>
  </div>
  <p class="enemy-detail-sub">{{ enemy.realm }} · {{ enemy.title }}</p>

  <section v-if="elementInfo" class="cultivation-section">
    <h3>五行相生相克</h3>
    <ul class="enemy-detail-list">
      <li><strong :data-element="elementInfo.counter" class="el-inline">{{ elementInfo.counter }}系克制</strong>：选有{{ elementInfo.counter }}系辅助时伤害 <strong>+18%</strong>，额外 +10 道韵。</li>
      <li><strong :data-element="elementInfo.assist" class="el-inline">{{ elementInfo.assist }}生{{ elementInfo.counter }}助克</strong>：同时选有{{ elementInfo.assist }}系与{{ elementInfo.counter }}系辅助时伤害 <strong>+30%</strong>，额外 +15 道韵。</li>
      <li><strong :data-element="elementInfo.resisted" class="el-inline">{{ elementInfo.resisted }}系受克</strong>：所选辅助全为{{ elementInfo.resisted }}系时受敌反克，伤害 <strong>-12%</strong>。</li>
      <li><strong data-element="雷" class="el-inline">雷</strong>（天雷破障 +8%）、<strong data-element="风" class="el-inline">风</strong>（助克 +30% / 聚气 +8韵）、<strong data-element="玄" class="el-inline">玄</strong>（免受克 / 助克 +30% / 归元 +10%）为异灵根，均不受五行反克。</li>
    </ul>
  </section>

  <section v-if="enemy.corruption" class="cultivation-section">
    <h3>敌方侵蚀 · {{ enemy.corruption.skillName }}</h3>
    <p class="enemy-detail-sub">{{ enemy.corruption.skillText }}</p>
    <ul class="enemy-detail-list">
      <li><strong>本场侵蚀预算</strong>：{{ enemy.corruption.minCorruptions }} ~ {{ enemy.corruption.maxCorruptions }} 张手牌（弃牌补牌不触发新侵蚀）</li>
      <li>
        <strong>可能附加状态</strong>：{{ enemy.corruption.allowedStatuses.map(id => corruptionById[id]?.name ?? id).join('、') }}
      </li>
      <li v-if="enemy.corruption.lowHpSkill">
        <strong>残血反扑 · {{ enemy.corruption.lowHpSkill.name }}</strong>：生命首次低于 {{ enemy.corruption.lowHpSkill.thresholdPct }}% 时施加「{{ corruptionById[enemy.corruption.lowHpSkill.statusId]?.name ?? enemy.corruption.lowHpSkill.statusId }}」
      </li>
    </ul>
  </section>

  <section v-if="enemy.ward || enemy.affixes.length" class="cultivation-section">
    <h3>护体与词缀</h3>
    <ul class="enemy-detail-list">
      <li v-if="enemy.ward">
        <strong>固有护体</strong> · {{ describeWard(enemy.ward) }}
      </li>
      <li v-for="affix in enemy.affixes" :key="affix.id">
        <strong>{{ affix.name }}</strong> · {{ affix.text }}<template v-if="affix.ward">（{{ describeWard(affix.ward) }}）</template>
      </li>
    </ul>
    <p v-if="result" class="enemy-detail-status">
      <template v-if="result.exposed">当前处于<strong>破绽</strong>，所有护体减伤失效且伤害 +25%。</template>
      <template v-else>
        当前减伤 <strong>{{ result.cut }}%</strong><template v-if="result.pierce">（破障 {{ result.pierce }}%，已抵消 {{ result.prevented ?? 0 }}%）</template>
      </template>
    </p>
  </section>

  <section v-if="enemy.rhythm?.length" class="cultivation-section">
    <h3>四招交锋节奏</h3>
    <ol class="rhythm-list">
      <li v-for="step in enemy.rhythm" :key="step.attack" :class="['rhythm-item--' + step.kind, { 'is-current': step.attack === currentAttack }]">
        <span class="rhythm-turn">第 {{ step.attack }} 招</span>
        <strong>{{ step.name }}</strong>
        <small>{{ step.text }}</small>
      </li>
    </ol>
  </section>
</template>
