<script setup lang="ts">
import { catalog, daoArts, FIVE_ELEMENTS_POWER_BONUS, resonances, SAME_ELEMENT_GEAR_POWER_BONUS, SAME_ELEMENT_POWER_BONUSES } from '../engine'
</script>

<template>
  <h2>试炼规则（V3.0 战斗侵蚀与天赐机缘版）</h2>
  <ul>
    <li><strong>三基础固定槽 + 条件性法宝槽</strong>：常规配置为「主功法 + 装备 + 招式」三槽；仅当主功法或特殊机缘开放法宝槽时，才会显示第 4 个法宝槽（最多装备 1 件法宝）。</li>
    <li><strong>功法改变规则</strong>：主功法决定本场的手牌数量（3~7）、出牌上限（1~5）、出招次数（2~6）、弃牌次数（0~4）、神通可用性与蓄力上限，以及对敌方侵蚀的专属联动。战斗开始时锁定规则快照，胜局积累对应主功法熟练度（入门→小成→大成→圆满）。</li>
    <li><strong>全卡库去重随机抽牌</strong>：开档随机获得 12 张不重复初始辅助牌，每张卡牌在牌库中只保留唯一实例；重复获得同名卡牌时自动转化为大量培养经验（品质更高时同步晋升），不会稀释抽牌池。</li>
    <li><strong>出招后补牌</strong>：抽牌堆空时会把弃牌洗回，直到补足手牌或没有可抽的牌。本场被放逐的牌留在放逐区，主动补牌仍受回收次数限制。</li>
    <li><strong>敌方战斗侵蚀与弃牌化解</strong>：敌人会在开战、手牌补牌或低血量时，向手牌施加「封灵」「魔染」「逆元」「沉重」等 20 种本场临时侵蚀状态（不修改永久卡牌数据，战后自动清除）。<strong>弃掉被侵蚀手牌会将其本场放逐且补牌不再抽回该卡，弃牌补牌绝不触发新的敌方侵蚀</strong>；部分双刃侵蚀亦可主动打出以小博大。</li>
    <li><strong>天赐机缘与去芜存菁</strong>：每场首通胜利固定进入「天赐机缘」三选一（鸿运当头时五选一），机缘池动态平衡新卡、定向培养、升星、经验传承、临时赐福、高风险试炼与「去芜存菁」遗忘精简（辅助牌最低保留 12 张，遗忘返还 70% 已投入培养灵砂）。</li>
    <li><strong>五行相生相克与异灵根</strong>：金克木、木克土、土克水、水克火、火克金，相克 +18%、相生助克 +30%、纯受克 -12%。异灵根 <strong>雷</strong>（破障 +8%）、<strong>风</strong>（助克 +30% 或 +8 韵）、<strong>玄</strong>（免反克，助克 +30% 或太虚 +10%）不受反克。</li>
    <li><strong>同系合击与五行齐聚</strong>：同一招打出至少 3 张辅助牌，且打出的牌全部同属性，触发同系合击。打出 3／4／5 张时，基础威力加成分别为 +{{ SAME_ELEMENT_POWER_BONUSES.slice(3).join('%／+') }}%。主功法、装备和招式每有一槽同系，加成再提高 {{ SAME_ELEMENT_GEAR_POWER_BONUS }} 个百分点。同一招集齐金木水火土，威力 +{{ FIVE_ELEMENTS_POWER_BONUS }}%。劫煞牌和受断脉影响的牌不参与。</li>
    <li><strong>道韵与本命道技</strong>：触发共鸣、弃牌、单牌出招、五行克制或化解护体都会积攒道韵，蓄满后不消耗出招次数即可释放。战斗结束时剩余道韵带入下一场，最多保留至新一场的蓄力上限。部分主功法会禁用神通。</li>
    <li>威力与普通倍率先相加，再结算功法/法宝独立乘算、共鸣与敌方减伤；全部数值采用内部定点数向下截断，同一种子与操作顺序完全复现。</li>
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
