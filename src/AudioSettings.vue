<script setup lang="ts">
import { audioManager } from './sound'
import type { SettlementMode } from './sound'
import { playSound } from './sound'

function volume(key: 'musicVolume' | 'effectsVolume', event: Event) {
  audioManager.configure({ [key]: Number((event.target as HTMLInputElement).value) })
}

const settlementOptions: { id: SettlementMode; name: string; desc: string }[] = [
  { id: 'full', name: '完整演出', desc: '主页面卡牌逐张亮起、数字实时飞涨 + 结果停留' },
  { id: 'fast', name: '快速结算', desc: '约 0.5 秒快速汇总数字飞涨 + 1.5 秒停留' },
  { id: 'off', name: '直接出伤', desc: '跳过过程动画，直接展示受击与背景生命变化' }
]

function setMode(mode: SettlementMode) {
  audioManager.configure({ settlementMode: mode })
  playSound('select')
}
</script>

<template>
  <h2>声音与动画</h2>
  <div class="audio-settings">
    <label><input type="checkbox" :checked="audioManager.settings.music" @change="audioManager.configure({ music: ($event.target as HTMLInputElement).checked })">背景音乐</label>
    <label>音乐音量 <input type="range" min="0" max="1" step="0.01" :value="audioManager.settings.musicVolume" @input="volume('musicVolume', $event)"></label>
    <label><input type="checkbox" :checked="audioManager.settings.effects" @change="audioManager.configure({ effects: ($event.target as HTMLInputElement).checked })">游戏音效</label>
    <label>音效音量 <input type="range" min="0" max="1" step="0.01" :value="audioManager.settings.effectsVolume" @input="volume('effectsVolume', $event)"></label>
    <label><input type="checkbox" :checked="audioManager.settings.fast" @change="audioManager.configure({ fast: ($event.target as HTMLInputElement).checked })">快速翻牌与过场</label>
  </div>
  <section class="cultivation-section">
    <h3>伤害结算动画</h3>
    <div class="layout-choices">
      <button v-for="opt in settlementOptions" :key="opt.id" type="button" class="reward-card"
        :class="{ selected: audioManager.settings.settlementMode === opt.id }"
        :aria-pressed="audioManager.settings.settlementMode === opt.id"
        @click="setMode(opt.id)">
        <strong>{{ opt.name }}</strong>
        <small>{{ opt.desc }}</small>
      </button>
    </div>
  </section>
</template>
