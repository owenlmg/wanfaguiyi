<script setup lang="ts">
import { computed, ref } from 'vue'
import { HIDDEN_EVENTS_8, TITLES_CATALOG } from '../../data/achievements'
import { CARDS_48 } from '../../data/cards'
import { ENEMIES_44 } from '../../data/enemies'
import {
  getCardBackUrl,
  getEnemyArtUrl,
  getOpportunityArtUrl,
  getPilgrimPortraitUrl,
  getSceneBgUrl,
} from '../../data/v3-assets'
import { formatCompactNumber, formatRealmLabel } from '../../engine/format'
import type { PlayerSaveState } from '../../engine/types'
import SvgIcon from './SvgIcon.vue'

const props = defineProps<{
  save: PlayerSaveState
}>()

const emit = defineEmits<{
  (e: 'equip-title', titleId: string | null): void
  (e: 'equip-effect', effectId: string | null): void
  (e: 'equip-card-back', cardBackId: string | null): void
}>()

type SectionId = null | 'chronicles' | 'battle' | 'collection' | 'enemies' | 'reincarnation' | 'titles'
const activeSection = ref<SectionId>(null)

const entries: { id: Exclude<SectionId, null>; title: string; sub: string }[] = [
  { id: 'chronicles', title: '修行历程', sub: '破境与大事记' },
  { id: 'battle', title: '战斗纪录', sub: '胜负与最高伤害' },
  { id: 'collection', title: '灵牌收录', sub: '已获灵牌与圆满统计' },
  { id: 'enemies', title: '故人宿敌', sub: '交手往事与战绩' },
  { id: 'reincarnation', title: '轮回经历', sub: '三世问道记录' },
  { id: 'titles', title: '成就称号', sub: '纪念称号与隐藏奇缘' },
]

const ownedCount = computed(() => Object.keys(props.save.ownedCards).length)
const xian70Count = computed(() => Object.values(props.save.ownedCards).filter(c => c.grade >= 6 && c.level >= 70).length)
const coreEnemies = ENEMIES_44.filter(e => e.type === '核心修士')

const journalBgStyle = {
  backgroundImage: `linear-gradient(180deg, rgba(10, 15, 25, 0.68), rgba(8, 12, 22, 0.94)), url('${getSceneBgUrl('journal')}')`,
}
const pilgrimAvatarSrc = getPilgrimPortraitUrl()
const violetPreviewSrc = getOpportunityArtUrl('紫霄仙光')
const mirrorBackPreviewSrc = getCardBackUrl('仙缘照影')
</script>

<template>
  <!-- Level 1: Clean 2x3 Directory Grid (NO sidebar, NO dashboard clutter per V4 UI spec!) -->
  <div v-if="activeSection === null" class="v4-page-scroll dao-dir-page" :style="journalBgStyle">
    <div class="v4-panel dao-intro">
      <div class="di-head">
        <img :src="pilgrimAvatarSrc" alt="行者头像" class="di-avatar" />
        <div style="flex: 1; min-width: 0">
          <h2 class="v4-title" style="font-size: 22px">万世道录</h2>
          <div class="di-meta">
            <span>{{ save.name }} · {{ formatRealmLabel(save.realm, save.layer, save.ascended, save.daoLevel) }}</span>
            <span v-if="save.equippedTitle" class="v4-pill v4-pill-gold">{{ save.equippedTitle }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="dao-grid-2x3">
      <button
        v-for="item in entries"
        :key="item.id"
        type="button"
        class="v4-panel dao-entry-btn"
        @click="activeSection = item.id"
      >
        <strong class="de-title">{{ item.title }}</strong>
        <span class="de-sub">{{ item.sub }}</span>
      </button>
    </div>
  </div>

  <!-- Level 2: Full-Screen Subpage with Bottom Thumb-Friendly Back Bar -->
  <div v-else class="dao-sub-page" :style="journalBgStyle">
    <header class="v4-topbar">
      <h2 class="v4-title" style="font-size: 18px">{{ entries.find(e => e.id === activeSection)?.title }}</h2>
    </header>

    <div class="v4-page-scroll no-nav dao-sub-body">
      <!-- 1. 修行历程 -->
      <template v-if="activeSection === 'chronicles'">
        <div v-for="c in save.chronicles.slice(0, 60)" :key="c.id" class="v4-panel">
          <div style="font-weight: 700; color: var(--gold-bright); margin-bottom: 2px">{{ c.title }}</div>
          <div style="font-size: 13px; color: var(--text-sub)">{{ c.detail }}</div>
        </div>
      </template>

      <!-- 2. 战斗纪录 -->
      <template v-else-if="activeSection === 'battle'">
        <div class="v4-panel stat-table v4-num">
          <div class="st-row"><span>累计斗法</span><strong>{{ save.stats.totalBattles }} 场</strong></div>
          <div class="st-row"><span>累计胜场</span><strong>{{ save.stats.totalWins }} 场</strong></div>
          <div class="st-row"><span>累计败场</span><strong>{{ save.stats.totalLosses }} 场</strong></div>
          <div class="st-row"><span>单招最高伤害</span><strong>{{ formatCompactNumber(save.stats.peakDamage) }}</strong></div>
          <div class="st-row"><span>最高伤害对手</span><strong>{{ save.stats.peakDamageEnemy || '暂无' }}</strong></div>
          <div class="st-row"><span>越境胜场</span><strong>{{ save.stats.crossRealmWins }} 场</strong></div>
          <div class="st-row"><span>无尽最高层</span><strong>第 {{ save.endlessHighestFloor }} 层</strong></div>
        </div>
      </template>

      <!-- 3. 灵牌收录 -->
      <template v-else-if="activeSection === 'collection'">
        <div class="v4-panel stat-table v4-num">
          <div class="st-row"><span>已获灵牌</span><strong>{{ ownedCount }} 张</strong></div>
          <div class="st-row"><span>仙品Lv.70圆满</span><strong>{{ xian70Count }} 张</strong></div>
          <div class="st-row"><span>辅助牌</span><strong>{{ CARDS_48.filter(c => c.category === 'auxiliary' && save.ownedCards[c.id]).length }} 张</strong></div>
          <div class="st-row"><span>主功法</span><strong>{{ CARDS_48.filter(c => c.category === 'manual' && save.ownedCards[c.id]).length }} 门</strong></div>
          <div class="st-row"><span>装备</span><strong>{{ CARDS_48.filter(c => c.category === 'equipment' && save.ownedCards[c.id]).length }} 件</strong></div>
          <div class="st-row"><span>招式</span><strong>{{ CARDS_48.filter(c => c.category === 'move' && save.ownedCards[c.id]).length }} 式</strong></div>
          <div class="st-row"><span>法宝</span><strong>{{ CARDS_48.filter(c => c.category === 'treasure' && save.ownedCards[c.id]).length }} 件</strong></div>
        </div>
      </template>

      <!-- 4. 故人宿敌 (with V3 enemy portraits!) -->
      <template v-else-if="activeSection === 'enemies'">
        <div v-for="e in coreEnemies" :key="e.id" class="v4-panel enemy-rec-card">
          <img :src="getEnemyArtUrl(e.id, e.artPath)" :alt="e.name" class="er-avatar" loading="lazy" />
          <div style="flex: 1; min-width: 0">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; gap: 6px; flex-wrap: wrap">
              <strong style="color: var(--gold-bright)">{{ e.name }}（{{ e.style }}修 · {{ e.title }}）</strong>
              <span class="v4-pill v4-num">
                胜{{ save.enemyRecords[e.id]?.wins ?? 0 }} / 负{{ save.enemyRecords[e.id]?.losses ?? 0 }}
              </span>
            </div>
            <div style="font-size: 12px; color: var(--text-sub)">
              {{ e.dialogues?.intro }}
            </div>
          </div>
        </div>
      </template>

      <!-- 5. 轮回经历 -->
      <template v-else-if="activeSection === 'reincarnation'">
        <div class="v4-panel stat-table v4-num">
          <div class="st-row"><span>历经轮回次数</span><strong>{{ save.stats.reincarnationCount }}</strong></div>
          <div class="st-row"><span>三关全胜圆满归来</span><strong>{{ save.stats.reincarnationPerfectCount }}</strong></div>
          <div class="st-row"><span>轮回试炼累计胜场</span><strong>{{ save.stats.reincarnationTrialWins }}</strong></div>
          <div class="st-row"><span>不入轮回之身</span><strong>{{ save.stats.neverDied ? '从未陨落' : '已渡忘川' }}</strong></div>
        </div>
      </template>

      <!-- 6. 成就称号 -->
      <template v-else-if="activeSection === 'titles'">
        <div class="v4-panel" style="font-size: 12px; color: var(--text-sub)">
          所有称号与隐藏奇缘均为修行纪念，不提供永久战斗属性加成。
        </div>
        <div v-for="t in TITLES_CATALOG" :key="t.id" class="v4-panel title-card">
          <div>
            <strong :style="{ color: save.unlockedTitles.includes(t.id) ? 'var(--gold-bright)' : 'var(--text-sub)' }">
              {{ t.name }}
            </strong>
            <div style="font-size: 12px; color: var(--text-sub)">{{ t.conditionText }}</div>
          </div>
          <button
            v-if="save.unlockedTitles.includes(t.id)"
            type="button"
            class="v4-btn v4-btn-sm"
            :class="{ 'v4-btn-primary': save.equippedTitle === t.id }"
            @click="emit('equip-title', save.equippedTitle === t.id ? null : t.id)"
          >
            {{ save.equippedTitle === t.id ? '已佩戴' : '佩戴' }}
          </button>
          <span v-else class="v4-pill">未解锁</span>
        </div>

        <h3 class="v4-title" style="font-size: 16px; margin-top: 8px">天命专属外观（纯视觉表现 · 零属性加成）</h3>
        <div class="v4-panel title-card">
          <div class="cosmetic-info">
            <img v-if="violetPreviewSrc" :src="violetPreviewSrc" alt="紫霄仙光" class="cosmetic-thumb" loading="lazy" />
            <div>
              <strong :style="{ color: save.unlockedEffects.includes('紫霄仙光') ? 'var(--gold-bright)' : 'var(--text-sub)' }">
                出招特效 · 紫霄仙光
              </strong>
              <div style="font-size: 12px; color: var(--text-sub)">通过天命奇缘「紫霄仙光」解锁，结算时绽放紫金仙雷辉光</div>
            </div>
          </div>
          <button
            v-if="save.unlockedEffects.includes('紫霄仙光')"
            type="button"
            class="v4-btn v4-btn-sm"
            :class="{ 'v4-btn-primary': save.equippedEffect === '紫霄仙光' }"
            @click="emit('equip-effect', save.equippedEffect === '紫霄仙光' ? null : '紫霄仙光')"
          >
            {{ save.equippedEffect === '紫霄仙光' ? '已启用' : '启用' }}
          </button>
          <span v-else class="v4-pill">未解锁</span>
        </div>
        <div class="v4-panel title-card">
          <div class="cosmetic-info">
            <img :src="mirrorBackPreviewSrc" alt="仙缘照影" class="cosmetic-thumb cosmetic-cardback-thumb" loading="lazy" />
            <div>
              <strong :style="{ color: save.unlockedCardBacks.includes('仙缘照影') ? 'var(--gold-bright)' : 'var(--text-sub)' }">
                专属卡背 · 仙缘照影
              </strong>
              <div style="font-size: 12px; color: var(--text-sub)">通过天命奇缘「仙缘照影」解锁，灵牌呈现仙缘金纹流光框饰</div>
            </div>
          </div>
          <button
            v-if="save.unlockedCardBacks.includes('仙缘照影')"
            type="button"
            class="v4-btn v4-btn-sm"
            :class="{ 'v4-btn-primary': save.equippedCardBack === '仙缘照影' }"
            @click="emit('equip-card-back', save.equippedCardBack === '仙缘照影' ? null : '仙缘照影')"
          >
            {{ save.equippedCardBack === '仙缘照影' ? '已启用' : '启用' }}
          </button>
          <span v-else class="v4-pill">未解锁</span>
        </div>

        <h3 class="v4-title" style="font-size: 16px; margin-top: 8px">隐藏奇缘录（8项）</h3>
        <div v-for="h in HIDDEN_EVENTS_8" :key="h.id" class="v4-panel">
          <div style="display: flex; justify-content: space-between">
            <strong style="color: var(--gold)">{{ h.name }}</strong>
            <span class="v4-pill" :class="{ 'v4-pill-safe': save.hiddenEventsDone.includes(h.id) }">
              {{ save.hiddenEventsDone.includes(h.id) ? '已触发' : '未触发' }}
            </span>
          </div>
          <div style="font-size: 12px; color: var(--text-sub); margin-top: 2px">{{ h.conditionText }}</div>
        </div>
      </template>
    </div>

    <footer class="v4-bottom-bar above-nav">
      <button type="button" class="v4-back-btn" @click="activeSection = null">
        <SvgIcon name="back" :size="16" />返回道录
      </button>
    </footer>
  </div>
</template>

<style scoped>
.dao-dir-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background-size: cover;
  background-position: center top;
}

.di-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.di-avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  object-fit: cover;
  border: 1.5px solid var(--gold);
  flex-shrink: 0;
}

.di-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
  font-size: 13px;
  color: var(--text-sub);
}

.dao-grid-2x3 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.dao-entry-btn {
  min-height: 92px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  text-align: center;
}

.dao-entry-btn:hover {
  border-color: var(--gold-bright);
}

.de-title {
  font-family: var(--font-serif);
  font-size: 18px;
  color: var(--gold-bright);
}

.de-sub {
  font-size: 12px;
  color: var(--text-sub);
}

.dao-sub-page {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background-size: cover;
  background-position: center top;
}

.dao-sub-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.enemy-rec-card {
  display: flex;
  align-items: center;
  gap: 10px;
}

.er-avatar {
  width: 48px;
  height: 48px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid var(--gold);
  flex-shrink: 0;
}

.cosmetic-info {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
}

.cosmetic-thumb {
  width: 42px;
  height: 42px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid var(--gold);
  flex-shrink: 0;
}

.cosmetic-cardback-thumb {
  width: 34px;
  height: 45px;
}

.stat-table {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.st-row {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border-soft);
}

.title-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
</style>
