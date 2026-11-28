<script setup lang="ts">
import type { Result } from '../engine'
import { formatMultiplier, formatSettlement } from '../combat-ui'
import { shortNumber } from '../composables/useBattleController'

defineProps<{
  preview?: Result | null
  last?: Result | null
}>()
</script>

<template>
  <h2>伤害明细</h2>
  <p>倍率显示四舍五入至两位小数，实际伤害按内部定点数精确计算。</p>

  <details v-if="preview" open>
    <summary>当前预计伤害 · {{ shortNumber(preview.damage) }}</summary>
    <div class="ledger-summary-stats">
      <span data-stat="p">威力 P <strong>{{ shortNumber(preview.p) }}</strong></span>
      <span data-stat="m">倍率 M <strong>{{ formatMultiplier(preview.m) }}</strong></span>
      <span data-stat="r">共鸣 R <strong>{{ formatMultiplier(preview.rawR ?? preview.r) }}</strong></span>
      <span data-stat="damage">预计 <strong>{{ shortNumber(preview.damage) }}</strong></span>
    </div>
    <p>
      装备共鸣 ×{{ formatMultiplier(preview.gearR) }} · 辅助共鸣 ×{{ formatMultiplier(preview.auxiliaryR) }}
      <template v-if="preview.independentFactor && preview.independentFactor !== '1.0000'"> · 功法/法宝独立修正 ×{{ formatMultiplier(preview.independentFactor) }}</template>
      <template v-if="preview.exposed"> · 破绽 +25%</template>
      <template v-else-if="preview.cut"> · 减伤 {{ preview.cut }}%</template>
    </p>
    <ol>
      <li v-for="(step, index) in preview.steps" :key="'p-' + index" class="settlement-step">
        {{ formatSettlement(step) }}
      </li>
    </ol>
  </details>

  <details v-if="last" :open="!preview">
    <summary>上次出招 · {{ shortNumber(last.damage) }}</summary>
    <div class="ledger-summary-stats">
      <span data-stat="p">威力 P <strong>{{ shortNumber(last.p) }}</strong></span>
      <span data-stat="m">倍率 M <strong>{{ formatMultiplier(last.m) }}</strong></span>
      <span data-stat="r">共鸣 R <strong>{{ formatMultiplier(last.rawR ?? last.r) }}</strong></span>
      <span data-stat="damage">实际 <strong>{{ shortNumber(last.damage) }}</strong></span>
    </div>
    <p>
      装备共鸣 ×{{ formatMultiplier(last.gearR) }} · 辅助共鸣 ×{{ formatMultiplier(last.auxiliaryR) }}
      <template v-if="last.independentFactor && last.independentFactor !== '1.0000'"> · 功法/法宝独立修正 ×{{ formatMultiplier(last.independentFactor) }}</template>
      <template v-if="last.exposed"> · 破绽 +25%</template>
      <template v-else-if="last.cut"> · 减伤 {{ last.cut }}%</template>
    </p>
    <ol>
      <li v-for="(step, index) in last.steps" :key="'l-' + index" class="settlement-step">
        {{ formatSettlement(step) }}
      </li>
    </ol>
  </details>

  <p v-if="!preview && !last">进入战斗后可查看预计与实际伤害结算步骤。</p>
</template>
