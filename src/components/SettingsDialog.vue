<script setup lang="ts">
import { ref } from 'vue'
import type { Player } from '../campaign'
import AudioSettings from '../AudioSettings.vue'
import SavePanel from '../SavePanel.vue'
import HelpDialog from './HelpDialog.vue'
import { audioManager, playSound } from '../sound'
import type { SettlementMode } from '../sound'

export type LayoutPreference = 'auto' | 'side' | 'stacked'

const props = defineProps<{
  player: Player | null
  layout: LayoutPreference
  initialTab?: 'display' | 'audio' | 'save' | 'rules'
}>()

const emit = defineEmits<{
  'update:layout': [value: LayoutPreference]
  replace: [player: Player]
  reset: []
}>()

const section = ref<'display' | 'audio' | 'save' | 'rules'>(props.initialTab ?? 'display')

const navItems: { id: 'display' | 'audio' | 'save' | 'rules'; name: string }[] = [
  { id: 'display', name: '布局与画面' },
  { id: 'audio', name: '声音' },
  { id: 'save', name: '存档' },
  { id: 'rules', name: '规则' }
]

const layoutOptions: { id: LayoutPreference; name: string; desc: string }[] = [
  { id: 'auto', name: '自动适配', desc: '手机竖屏采用3×2装备+单排手牌；宽屏横屏自动切换左右分栏' },
  { id: 'stacked', name: '上下布局', desc: '固定装备3×2网格在上，辅助手牌单排重叠在下' },
  { id: 'side', name: '宽屏左右分栏', desc: '仅桌面与平板横屏生效，左侧装备列、右侧手牌区' }
]

const settlementOptions: { id: SettlementMode; name: string; desc: string }[] = [
  { id: 'full', name: '完整演出', desc: '默认模式：主页面卡牌逐张触发、数字实时飞涨' },
  { id: 'fast', name: '快速结算', desc: '约 0.5 秒快速汇总 + 1.5 秒结果停留' },
  { id: 'off', name: '直接出伤', desc: '跳过过程动画，直接展示受击与生命变化' }
]

function pickLayout(value: LayoutPreference) {
  emit('update:layout', value)
  playSound('select')
}

function pickSettlementMode(mode: SettlementMode) {
  audioManager.configure({ settlementMode: mode })
  playSound('select')
}
</script>

<template>
  <div class="settings-dialog">
    <h2>系统设置</h2>
    <div class="settings-tabs" role="tablist" aria-label="设置分类">
      <button v-for="item in navItems" :key="item.id" type="button" role="tab" class="secondary"
        :aria-selected="section === item.id" @click="section = item.id; playSound('select')">
        {{ item.name }}
      </button>
    </div>

    <div v-if="section === 'display'" class="settings-panel">
      <section class="cultivation-section">
        <h3>伤害结算动画</h3>
        <div class="layout-choices">
          <button v-for="opt in settlementOptions" :key="opt.id" type="button" class="reward-card"
            :class="{ selected: audioManager.settings.settlementMode === opt.id }"
            :aria-pressed="audioManager.settings.settlementMode === opt.id"
            @click="pickSettlementMode(opt.id)">
            <strong>{{ opt.name }}</strong>
            <small>{{ opt.desc }}</small>
          </button>
        </div>
      </section>
      <section class="cultivation-section">
        <h3>战斗牌桌布局</h3>
        <div class="layout-choices">
          <button v-for="opt in layoutOptions" :key="opt.id" type="button" class="reward-card"
            :class="{ selected: layout === opt.id }" @click="pickLayout(opt.id)">
            <strong>{{ opt.name }}</strong>
            <small>{{ opt.desc }}</small>
          </button>
        </div>
      </section>
      <section v-if="player" class="cultivation-section">
        <h3>当前角色信息</h3>
        <p>世界种子：<strong>{{ player.seed }}</strong> · 已首通 {{ player.frontier }} 关</p>
      </section>
    </div>

    <div v-else-if="section === 'audio'" class="settings-panel">
      <AudioSettings />
    </div>

    <div v-else-if="section === 'save'" class="settings-panel">
      <SavePanel :player="player" @replace="emit('replace', $event)" @reset="emit('reset')" />
    </div>

    <div v-else class="settings-panel">
      <HelpDialog />
    </div>
  </div>
</template>
