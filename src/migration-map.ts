import type { CardSlot, LegacyCardSlot } from './types'

export type CardMigrationRecord = {
  id: string
  name: string
  oldSlot: LegacyCardSlot
  newSlot: CardSlot
  reason: string
}

/** Explicit migration records for legacy 心法 / 武器 / 外功 cards in V2.0 */
export const HEART_CARD_MIGRATIONS: CardMigrationRecord[] = [
  { id: 'heart', name: '静心诀', oldSlot: '心法', newSlot: '辅助', reason: '单次出招触发倍率（选至少2张辅助），转为辅助牌并保留原图' },
  { id: 'ember-heart', name: '焚余录', oldSlot: '心法', newSlot: '辅助', reason: '弃牌后单次触发成长，转为辅助牌' },
  { id: 'star-heart', name: '群星入怀', oldSlot: '心法', newSlot: '辅助', reason: '单次多元属性追伤触发，转为辅助牌' },
  { id: 'nine-hearts', name: '九问心', oldSlot: '心法', newSlot: '辅助', reason: '弃牌后单牌单次爆发，转为辅助牌' },
  { id: 'stone-heart', name: '抱石守中', oldSlot: '心法', newSlot: '辅助', reason: '针对敌方护体单次触发，转为辅助牌' },
  { id: 'clear-heart', name: '澄剑心', oldSlot: '心法', newSlot: '主功法', reason: '剑修单牌抽牌流规则型核心，升格为主功法' },
  { id: 'bell-heart', name: '钟鸣无念', oldSlot: '心法', newSlot: '主功法', reason: '雷修共鸣抽牌规则型核心，升格为主功法' },
  { id: 'heart-of-silence', name: '守一古诀', oldSlot: '心法', newSlot: '主功法', reason: '单牌长期参悟规则型核心，升格为主功法' }
]

export const SLOT_RENAMES: { oldSlot: LegacyCardSlot; newSlot: CardSlot; note: string }[] = [
  { oldSlot: '主功法', newSlot: '主功法', note: '保留为主功法核心槽位（槽位 0）' },
  { oldSlot: '武器', newSlot: '装备', note: '全部武器统一归入装备槽位（槽位 1），基础威力按三槽位重新平衡' },
  { oldSlot: '外功', newSlot: '招式', note: '全部外功统一归入招式槽位（槽位 2），倍率与组合触发重新平衡' },
  { oldSlot: '心法', newSlot: '辅助', note: '规则型心法升格为主功法，单次触发型心法转化为辅助牌并保留成长' },
  { oldSlot: '法宝', newSlot: '法宝', note: '取消双法宝常驻槽，改为受主功法/机缘解锁的条件性单法宝槽' }
]
