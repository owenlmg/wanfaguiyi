<script setup lang="ts">
import { catalog, daoArts, resonances } from '../engine'
</script>

<template>
  <h2>试炼规则</h2>
  <ul>
    <li>每关最多出招四次，累计伤害达到敌方目标生命即破关。选牌时会高亮已触发的共鸣、条件效果与护体化解状态，出招后逐步揭晓最终伤害。</li>
    <li>每手默认五张，最多选三张。常规出招后整手进入弃牌堆；<strong>恰选一张辅助出招时，其余未选手牌将保留至下一招</strong>再补抽至上限。弃牌仅替换所选牌，每关默认两次。</li>
    <li>首通机缘可自由领取、选择「化繁为简」舍弃牌库弱牌，或点击「放弃机缘」直接跳过（不消耗保底计数）。</li>
    <li>固定装备每次出招均生效；仅所选辅助牌参与属性共鸣。抽牌堆不足时自动洗回弃牌堆。</li>
    <li><strong>五行相生相克与异灵根</strong>：所有敌人具备金、木、水、火、土五行属性。相克（金克木、木克土、土克水、水克火、火克金）伤害 <strong>+18%</strong>；配上游相生牌（金→水→木→火→土→金）形成「相生助克」提升至 <strong>+30%</strong>；全被反克则 <strong>-12%</strong>。异灵根 <strong>雷</strong>（破障 +8%）、<strong>风</strong>（助克 +30% 或 +8 韵）、<strong>玄</strong>（免反克，助克 +30% 或太虚 +10%）跳出五行之外，绝不受反克。</li>
    <li><strong>道韵与本命道技</strong>：触发共鸣、弃牌、单牌出招、五行克制或化解护体都会积攒道韵。满 100 点即可在出招前激活本命道技（不消耗出招次数），战间可随时切换三系道技。</li>
    <li><strong>动态节奏</strong>：精英与首领按出招序次切换姿态（如「凝盾」增防、「破绽」无视护体并易伤 +25%），可提前留牌与道技精准对齐破绽。</li>
    <li>威力与普通倍率先相加，再结算独立乘算、共鸣与敌方减伤；乘算采用内部定点数向下截断，最终伤害向下取整。同一种子与操作顺序完全复现。</li>
  </ul>
  <p class="badge-legend">
    <span data-effect="p">威力 +</span>
    <span data-effect="m">倍率 +</span>
    <span data-effect="x">倍率 ×</span>
    <span data-effect="pierce">破障</span>
  </p>
  <details>
    <summary>本命道技</summary>
    <ul>
      <li v-for="art in daoArts" :key="art.id"><strong>{{ art.name }}</strong>（{{ art.tag }}）· {{ art.summary }}</li>
    </ul>
  </details>
  <details>
    <summary>共鸣图谱（{{ resonances.length }} 项）</summary>
    <ul>
      <li v-for="res in resonances" :key="res.id">
        {{ res.scope === 'gear' ? '装备' : '辅助' }} · {{ res.name }} ·
        {{ (res.elements ?? res.cards?.map(id => catalog[id].name) ?? [...(res.tags ?? []), ...(res.weapon ? [res.weapon] : [])]).join(' + ') }}
        · R ×{{ res.factor / 100 }}
      </li>
    </ul>
  </details>
</template>
