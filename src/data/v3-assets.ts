import { assetUrl } from '../engine/format'
import type { CardElement } from '../engine/types'

/**
 * 《万法归一》手机版 V3 美术资源统一映射表（单一数据源）
 *
 * 映射规则：
 * - 卡面（48张）：业务 ID card_01..card_48 与 V3 资源 ID 1:1 完全一致
 * - 对手（44个）：业务 ID enemy_01..enemy_44 与 V3 资源 ID 1:1 完全一致，置于 /art/enemies/
 * - 机缘（75项，含12项修行奇遇）：按 V4 正式中文名精确查表
 * - 敌人特性（20项）：按 V4 正式中文名精确查表
 * - 品阶卡框（7阶）：凡/灵/玄/地/天/圣/仙 透明 3:4 PNG 叠层
 * - 场景（10张）、行者头像（1张）、界面件、6套12帧序列特效与16段 OGG 音频
 *
 * 绝不按数组序号硬配，未知条目返回空串或保底路径以保留原有显示。
 */

export const V3_CARD_ART_MAP: Readonly<Record<string, string>> = {
  card_01: '/v3/cards/card_01.webp',
  card_02: '/v3/cards/card_02.webp',
  card_03: '/v3/cards/card_03.webp',
  card_04: '/v3/cards/card_04.webp',
  card_05: '/v3/cards/card_05.webp',
  card_06: '/v3/cards/card_06.webp',
  card_07: '/v3/cards/card_07.webp',
  card_08: '/v3/cards/card_08.webp',
  card_09: '/v3/cards/card_09.webp',
  card_10: '/v3/cards/card_10.webp',
  card_11: '/v3/cards/card_11.webp',
  card_12: '/v3/cards/card_12.webp',
  card_13: '/v3/cards/card_13.webp',
  card_14: '/v3/cards/card_14.webp',
  card_15: '/v3/cards/card_15.webp',
  card_16: '/v3/cards/card_16.webp',
  card_17: '/v3/cards/card_17.webp',
  card_18: '/v3/cards/card_18.webp',
  card_19: '/v3/cards/card_19.webp',
  card_20: '/v3/cards/card_20.webp',
  card_21: '/v3/cards/card_21.webp',
  card_22: '/v3/cards/card_22.webp',
  card_23: '/v3/cards/card_23.webp',
  card_24: '/v3/cards/card_24.webp',
  card_25: '/v3/cards/card_25.webp',
  card_26: '/v3/cards/card_26.webp',
  card_27: '/v3/cards/card_27.webp',
  card_28: '/v3/cards/card_28.webp',
  card_29: '/v3/cards/card_29.webp',
  card_30: '/v3/cards/card_30.webp',
  card_31: '/v3/cards/card_31.webp',
  card_32: '/v3/cards/card_32.webp',
  card_33: '/v3/cards/card_33.webp',
  card_34: '/v3/cards/card_34.webp',
  card_35: '/v3/cards/card_35.webp',
  card_36: '/v3/cards/card_36.webp',
  card_37: '/v3/cards/card_37.webp',
  card_38: '/v3/cards/card_38.webp',
  card_39: '/v3/cards/card_39.webp',
  card_40: '/v3/cards/card_40.webp',
  card_41: '/v3/cards/card_41.webp',
  card_42: '/v3/cards/card_42.webp',
  card_43: '/v3/cards/card_43.webp',
  card_44: '/v3/cards/card_44.webp',
  card_45: '/v3/cards/card_45.webp',
  card_46: '/v3/cards/card_46.webp',
  card_47: '/v3/cards/card_47.webp',
  card_48: '/v3/cards/card_48.webp',
}

/**
 * 显式卡名与品阶别名 -> 规范业务 ID 映射（涵盖 48 卡原名及装备/招式/法宝各品阶显示别名，如「铁剑」-> card_06「剑」）
 * 绝不按数组下标推断，只通过显式表查 ID。
 */
export const V3_CARD_ALIAS_TO_ID: Readonly<Record<string, string>> = {
  // 5 功法
  独剑问天诀: 'card_01',
  万法通玄经: 'card_02',
  九转玄功: 'card_03',
  天工御宝经: 'card_04',
  天魔逆命诀: 'card_05',
  // 5 装备（原名 + 7品阶别名）
  剑: 'card_06', 铁剑: 'card_06', 青锋剑: 'card_06', 玄光剑: 'card_06', 紫霄剑: 'card_06', 斩虚剑: 'card_06', 混元剑: 'card_06', 太初仙剑: 'card_06',
  刀: 'card_07', 精铁刀: 'card_07', 寒铁刀: 'card_07', 断岳刀: 'card_07', 裂空刀: 'card_07', 镇魔刀: 'card_07', 破界刀: 'card_07', 开天仙刀: 'card_07',
  枪: 'card_08', 铁枪: 'card_08', 银龙枪: 'card_08', 贯虹枪: 'card_08', 惊雷枪: 'card_08', 破阵枪: 'card_08', 碎星枪: 'card_08', 弑神仙枪: 'card_08',
  幡: 'card_09', 布幡: 'card_09', 灵纹幡: 'card_09', 五行幡: 'card_09', 万法幡: 'card_09', 周天幡: 'card_09', 太虚幡: 'card_09', 鸿蒙仙幡: 'card_09',
  印: 'card_10', 石印: 'card_10', 青玉印: 'card_10', 镇岳印: 'card_10', 山河印: 'card_10', 覆天印: 'card_10', 混元印: 'card_10', 乾坤仙印: 'card_10',
  // 3 招式（原名 + 7品阶别名）
  破军式: 'card_11', 破山式: 'card_11', 断岳式: 'card_11', 裂地式: 'card_11', 撼天式: 'card_11', 破界式: 'card_11', 一力开天: 'card_11',
  惊鸿式: 'card_12', 流光式: 'card_12', 逐月式: 'card_12', 追星式: 'card_12', 惊天式: 'card_12', 刹那式: 'card_12', 一念惊鸿: 'card_12',
  归元式: 'card_13', 聚灵式: 'card_13', 五行式: 'card_13', 四象式: 'card_13', 周天式: 'card_13', 混元式: 'card_13', 万法归一: 'card_13',
  // 5 法宝（原名 + 7品阶别名）
  聚灵葫芦: 'card_14', 青玉葫芦: 'card_14', 玄元葫芦: 'card_14', 纳海葫芦: 'card_14', 吞天葫芦: 'card_14', 混元葫芦: 'card_14', 无极仙葫: 'card_14',
  乾坤镜: 'card_15', 铜镜: 'card_15', 照灵镜: 'card_15', 玄光镜: 'card_15', 两仪镜: 'card_15', 太虚镜: 'card_15', 太初仙镜: 'card_15',
  镇天塔: 'card_16', 石塔: 'card_16', 镇灵塔: 'card_16', 封灵塔: 'card_16', 镇岳塔: 'card_16', 万法塔: 'card_16', 玲珑仙塔: 'card_16',
  造化鼎: 'card_17', 青铜鼎: 'card_17', 炼灵鼎: 'card_17', 玄元鼎: 'card_17', 地火鼎: 'card_17', 混元鼎: 'card_17', 鸿蒙仙鼎: 'card_17',
  光阴轮: 'card_18', 日晷轮: 'card_18', 流光轮: 'card_18', 岁月轮: 'card_18', 四时轮: 'card_18', 宙光轮: 'card_18', 永恒仙轮: 'card_18',
  // 30 辅助牌
  庚金剑气: 'card_19', 破法金针: 'card_20', 藏锋诀: 'card_21', 分光剑影: 'card_22', 剑心通明: 'card_23',
  青木灵种: 'card_24', 枯木逢春: 'card_25', 青藤缠丝: 'card_26', 百草聚灵: 'card_27', 长生真意: 'card_28',
  玄水灵泉: 'card_29', 水镜映月: 'card_30', 沧海潮生: 'card_31', 润物无声: 'card_32', 上善若水: 'card_33',
  赤炎火种: 'card_34', 星火燎原: 'card_35', 三昧真火: 'card_36', 红莲业火: 'card_37', 焚天印: 'card_38',
  戊土灵石: 'card_39', 镇岳真诀: 'card_40', 地脉之力: 'card_41', 不动如山: 'card_42', 厚德载物: 'card_43',
  九霄劫雷: 'card_44', 御风无痕: 'card_45', 太阴真意: 'card_46', 纯阳真意: 'card_47', 岁月回响: 'card_48',
}

export function resolveCardId(cardIdOrAlias?: string | null): string | null {
  if (!cardIdOrAlias) return null
  if (V3_CARD_ART_MAP[cardIdOrAlias]) return cardIdOrAlias
  return V3_CARD_ALIAS_TO_ID[cardIdOrAlias] ?? null
}

export const V3_ENEMY_ART_MAP: Readonly<Record<string, string>> = {
  enemy_01: '/art/enemies/enemy_01.webp',
  enemy_02: '/art/enemies/enemy_02.webp',
  enemy_03: '/art/enemies/enemy_03.webp',
  enemy_04: '/art/enemies/enemy_04.webp',
  enemy_05: '/art/enemies/enemy_05.webp',
  enemy_06: '/art/enemies/enemy_06.webp',
  enemy_07: '/art/enemies/enemy_07.webp',
  enemy_08: '/art/enemies/enemy_08.webp',
  enemy_09: '/art/enemies/enemy_09.webp',
  enemy_10: '/art/enemies/enemy_10.webp',
  enemy_11: '/art/enemies/enemy_11.webp',
  enemy_12: '/art/enemies/enemy_12.webp',
  enemy_13: '/art/enemies/enemy_13.webp',
  enemy_14: '/art/enemies/enemy_14.webp',
  enemy_15: '/art/enemies/enemy_15.webp',
  enemy_16: '/art/enemies/enemy_16.webp',
  enemy_17: '/art/enemies/enemy_17.webp',
  enemy_18: '/art/enemies/enemy_18.webp',
  enemy_19: '/art/enemies/enemy_19.webp',
  enemy_20: '/art/enemies/enemy_20.webp',
  enemy_21: '/art/enemies/enemy_21.webp',
  enemy_22: '/art/enemies/enemy_22.webp',
  enemy_23: '/art/enemies/enemy_23.webp',
  enemy_24: '/art/enemies/enemy_24.webp',
  enemy_25: '/art/enemies/enemy_25.webp',
  enemy_26: '/art/enemies/enemy_26.webp',
  enemy_27: '/art/enemies/enemy_27.webp',
  enemy_28: '/art/enemies/enemy_28.webp',
  enemy_29: '/art/enemies/enemy_29.webp',
  enemy_30: '/art/enemies/enemy_30.webp',
  enemy_31: '/art/enemies/enemy_31.webp',
  enemy_32: '/art/enemies/enemy_32.webp',
  enemy_33: '/art/enemies/enemy_33.webp',
  enemy_34: '/art/enemies/enemy_34.webp',
  enemy_35: '/art/enemies/enemy_35.webp',
  enemy_36: '/art/enemies/enemy_36.webp',
  enemy_37: '/art/enemies/enemy_37.webp',
  enemy_38: '/art/enemies/enemy_38.webp',
  enemy_39: '/art/enemies/enemy_39.webp',
  enemy_40: '/art/enemies/enemy_40.webp',
  enemy_41: '/art/enemies/enemy_41.webp',
  enemy_42: '/art/enemies/enemy_42.webp',
  enemy_43: '/art/enemies/enemy_43.webp',
  enemy_44: '/art/enemies/enemy_44.webp',
}

export const V3_OPPORTUNITY_ART_MAP: Readonly<Record<string, string>> = {
  灵气灌体: '/v3/opportunities/omen_01.webp',
  万年灵乳: '/v3/opportunities/omen_02.webp',
  龙血菩提: '/v3/opportunities/omen_03.webp',
  天心莲: '/v3/opportunities/omen_04.webp',
  五行灵果: '/v3/opportunities/omen_05.webp',
  九转金丹: '/v3/opportunities/omen_06.webp',
  悟道茶: '/v3/opportunities/omen_07.webp',
  造化玉露: '/v3/opportunities/omen_08.webp',
  紫气东来: '/v3/opportunities/omen_09.webp',
  星辰垂照: '/v3/opportunities/omen_10.webp',
  万剑朝宗: '/v3/opportunities/omen_11.webp',
  生机无尽: '/v3/opportunities/omen_12.webp',
  水天一色: '/v3/opportunities/omen_13.webp',
  赤阳当空: '/v3/opportunities/omen_14.webp',
  大地承道: '/v3/opportunities/omen_15.webp',
  万木逢春: '/v3/opportunities/omen_16.webp',
  万法无拘: '/v3/opportunities/omen_17.webp',
  天地开阔: '/v3/opportunities/omen_18.webp',
  大道至简: '/v3/opportunities/omen_19.webp',
  虚实相生: '/v3/opportunities/omen_20.webp',
  光阴逆流: '/v3/opportunities/omen_21.webp',
  大道无常: '/v3/opportunities/omen_22.webp',
  万法随心: '/v3/opportunities/omen_23.webp',
  五行颠倒: '/v3/opportunities/omen_24.webp',
  五行无界: '/v3/opportunities/omen_25.webp',
  五行混沌: '/v3/opportunities/omen_26.webp',
  灵力无尽: '/v3/opportunities/omen_27.webp',
  神通降世: '/v3/opportunities/omen_28.webp',
  燃灵证道: '/v3/opportunities/omen_29.webp',
  万宝齐鸣: '/v3/opportunities/omen_30.webp',
  天道均衡: '/v3/opportunities/omen_31.webp',
  返璞归真: '/v3/opportunities/omen_32.webp',
  仙人附体: '/v3/opportunities/omen_33.webp',
  生死一线: '/v3/opportunities/omen_34.webp',
  破釜沉舟: '/v3/opportunities/omen_35.webp',
  天魔灌顶: '/v3/opportunities/omen_36.webp',
  无名古卷: '/v3/opportunities/omen_37.webp',
  五行秘藏: '/v3/opportunities/omen_38.webp',
  神兵遗藏: '/v3/opportunities/omen_39.webp',
  武道残篇: '/v3/opportunities/omen_40.webp',
  仙人指路: '/v3/opportunities/omen_41.webp',
  洗灵归元: '/v3/opportunities/omen_42.webp',
  天道重塑: '/v3/opportunities/omen_43.webp',
  混元归一: '/v3/opportunities/omen_44.webp',
  大道馈赠: '/v3/opportunities/omen_45.webp',
  天道遗藏: '/v3/opportunities/omen_46.webp',
  古修洞府: '/v3/opportunities/omen_47.webp',
  云游仙人: '/v3/opportunities/omen_48.webp',
  故人重逢: '/v3/opportunities/omen_49.webp',
  宿敌寻仇: '/v3/opportunities/omen_50.webp',
  灵兽认主: '/v3/opportunities/omen_51.webp',
  虚空裂隙: '/v3/opportunities/omen_52.webp',
  梦入太虚: '/v3/opportunities/omen_53.webp',
  天外飞仙: '/v3/opportunities/omen_54.webp',
  心魔来袭: '/v3/opportunities/omen_55.webp',
  天骄盛会: '/v3/opportunities/omen_56.webp',
  古战场遗迹: '/v3/opportunities/omen_57.webp',
  生死问道: '/v3/opportunities/omen_58.webp',
  回天一念: '/v3/opportunities/omen_59.webp',
  向死而生: '/v3/opportunities/omen_60.webp',
  金蝉脱壳: '/v3/opportunities/omen_61.webp',
  替死神符: '/v3/opportunities/omen_62.webp',
  逆转乾坤: '/v3/opportunities/omen_63.webp',
  天命不绝: '/v3/opportunities/omen_64.webp',
  涅槃重生: '/v3/opportunities/omen_65.webp',
  万法皆通: '/v3/opportunities/omen_66.webp',
  天道垂青: '/v3/opportunities/omen_67.webp',
  星河入梦: '/v3/opportunities/omen_68.webp',
  大道留名: '/v3/opportunities/omen_69.webp',
  紫霄仙光: '/v3/opportunities/omen_70.webp',
  万象归藏: '/v3/opportunities/omen_71.webp',
  一念通玄: '/v3/opportunities/omen_72.webp',
  天地同契: '/v3/opportunities/omen_73.webp',
  岁月赠礼: '/v3/opportunities/omen_74.webp',
  仙缘照影: '/v3/opportunities/omen_75.webp',
}

export const V3_TRAIT_ART_MAP: Readonly<Record<string, string>> = {
  剑气护体: '/v3/traits/trait_01.webp',
  独剑争锋: '/v3/traits/trait_02.webp',
  剑意渐盛: '/v3/traits/trait_03.webp',
  剑心破绽: '/v3/traits/trait_04.webp',
  五行轮转: '/v3/traits/trait_05.webp',
  灵力封禁: '/v3/traits/trait_06.webp',
  万法侵蚀: '/v3/traits/trait_07.webp',
  同源压制: '/v3/traits/trait_08.webp',
  金刚之躯: '/v3/traits/trait_09.webp',
  生生不息: '/v3/traits/trait_10.webp',
  不灭道体: '/v3/traits/trait_11.webp',
  气血衰竭: '/v3/traits/trait_12.webp',
  灵宝护身: '/v3/traits/trait_13.webp',
  法宝轮转: '/v3/traits/trait_14.webp',
  镇灵宝塔: '/v3/traits/trait_15.webp',
  器灵反噬: '/v3/traits/trait_16.webp',
  魔气侵染: '/v3/traits/trait_17.webp',
  天魔威压: '/v3/traits/trait_18.webp',
  魔功反噬: '/v3/traits/trait_19.webp',
  逆命挣扎: '/v3/traits/trait_20.webp',
}

export const V3_RARITY_FRAME_MAP: readonly string[] = [
  '/v3/interface/frame-fan.png',   // 0 凡
  '/v3/interface/frame-ling.png',  // 1 灵
  '/v3/interface/frame-xuan.png',  // 2 玄
  '/v3/interface/frame-di.png',    // 3 地
  '/v3/interface/frame-tian.png',  // 4 天
  '/v3/interface/frame-sheng.png', // 5 圣
  '/v3/interface/frame-xian.png',  // 6 仙
]

export type V3SceneKey =
  | 'home'
  | 'cultivation'
  | 'battle'
  | 'enemy-select'
  | 'reward'
  | 'breakthrough'
  | 'reincarnation'
  | 'endless'
  | 'journal'
  | 'inventory'

export const V3_SCENE_MAP: Readonly<Record<V3SceneKey, string>> = {
  home: '/v3/backgrounds/home.webp',
  cultivation: '/v3/backgrounds/cultivation.webp',
  battle: '/v3/backgrounds/battle.webp',
  'enemy-select': '/v3/backgrounds/enemy-select.webp',
  reward: '/v3/backgrounds/reward.webp',
  breakthrough: '/v3/backgrounds/breakthrough.webp',
  reincarnation: '/v3/backgrounds/reincarnation.webp',
  endless: '/v3/backgrounds/endless.webp',
  journal: '/v3/backgrounds/journal.webp',
  inventory: '/v3/backgrounds/inventory.webp',
}

export const V3_PORTRAIT_PILGRIM = '/v3/portraits/pilgrim.webp'

export const V3_INTERFACE_MAP = {
  selected: '/v3/interface/selected.png',
  panel: '/v3/interface/panel.png',
  cardBack: '/v3/interface/card-back.png',
  mirrorBack: '/v3/interface/mirror-back.png',
  lock: '/v3/interface/lock-normal.png',
  tick: '/v3/interface/tick-normal.png',
  returnIcon: '/v3/interface/return-normal.png',
  corruption: '/v3/interface/corruption-normal.png',
  buttonGoldNormal: '/v3/interface/button-gold-normal.png',
  buttonGoldPressed: '/v3/interface/button-gold-pressed.png',
  buttonGoldFocus: '/v3/interface/button-gold-focus.png',
  buttonGoldDisabled: '/v3/interface/button-gold-disabled.png',
  buttonRedNormal: '/v3/interface/button-red-normal.png',
  buttonRedPressed: '/v3/interface/button-red-pressed.png',
  buttonRedFocus: '/v3/interface/button-red-focus.png',
  buttonRedDisabled: '/v3/interface/button-red-disabled.png',
  buttonBlueNormal: '/v3/interface/button-blue-normal.png',
  buttonBluePressed: '/v3/interface/button-blue-pressed.png',
  buttonBlueFocus: '/v3/interface/button-blue-focus.png',
  buttonBlueDisabled: '/v3/interface/button-blue-disabled.png',
} as const

export type V3NavKey = 'battle' | 'cultivate' | 'library' | 'record' | 'tianji'

export const V3_NAV_ICON_MAP: Readonly<Record<V3NavKey, { normal: string; selected: string }>> = {
  battle: { normal: '/v3/interface/quest-normal.png', selected: '/v3/interface/quest-selected.png' },
  cultivate: { normal: '/v3/interface/cultivate-normal.png', selected: '/v3/interface/cultivate-selected.png' },
  library: { normal: '/v3/interface/inventory-normal.png', selected: '/v3/interface/inventory-selected.png' },
  record: { normal: '/v3/interface/journal-normal.png', selected: '/v3/interface/journal-selected.png' },
  tianji: { normal: '/v3/interface/settings-normal.png', selected: '/v3/interface/settings-selected.png' },
}

export const V3_RARE_ELEMENT_ICON_MAP: Readonly<Partial<Record<CardElement, string>>> = {
  雷: '/v3/interface/thunder-normal.png',
  风: '/v3/interface/wind-normal.png',
  阴: '/v3/interface/moon-normal.png',
  阳: '/v3/interface/sun-normal.png',
  时: '/v3/interface/time-normal.png',
}

export type V3FxKey = 'sword' | 'resonance' | 'violet' | 'victory' | 'corrupt' | 'breakthrough'

export const V3_FX_MAP: Readonly<Record<V3FxKey, { path: string; cols: number; rows: number; frames: number; fps: number }>> = {
  sword: { path: '/v3/fx/sword.png', cols: 4, rows: 3, frames: 12, fps: 24 },
  resonance: { path: '/v3/fx/resonance.png', cols: 4, rows: 3, frames: 12, fps: 24 },
  violet: { path: '/v3/fx/violet.png', cols: 4, rows: 3, frames: 12, fps: 24 },
  victory: { path: '/v3/fx/victory.png', cols: 4, rows: 3, frames: 12, fps: 24 },
  corrupt: { path: '/v3/fx/corrupt.png', cols: 4, rows: 3, frames: 12, fps: 24 },
  breakthrough: { path: '/v3/fx/breakthrough.png', cols: 4, rows: 3, frames: 12, fps: 24 },
}

export type V3AudioKey =
  | 'tap'
  | 'select'
  | 'deal'
  | 'turn'
  | 'sword'
  | 'hit'
  | 'resonate'
  | 'corrupt'
  | 'reward'
  | 'victory'
  | 'defeat'
  | 'level'
  | 'break'
  | 'reincarnate'
  | 'clouds'
  | 'duel'

export const V3_AUDIO_MAP: Readonly<Record<V3AudioKey, string>> = {
  tap: '/v3/audio/tap.ogg',
  select: '/v3/audio/select.ogg',
  deal: '/v3/audio/deal.ogg',
  turn: '/v3/audio/turn.ogg',
  sword: '/v3/audio/sword.ogg',
  hit: '/v3/audio/hit.ogg',
  resonate: '/v3/audio/resonate.ogg',
  corrupt: '/v3/audio/corrupt.ogg',
  reward: '/v3/audio/reward.ogg',
  victory: '/v3/audio/victory.ogg',
  defeat: '/v3/audio/defeat.ogg',
  level: '/v3/audio/level.ogg',
  break: '/v3/audio/break.ogg',
  reincarnate: '/v3/audio/reincarnate.ogg',
  clouds: '/v3/audio/clouds.ogg',
  duel: '/v3/audio/duel.ogg',
}

// ---- Unified Accessor Helpers ----

export function getCardArtUrl(cardId?: string | null, fallbackPath?: string): string {
  const canonicalId = resolveCardId(cardId)
  if (canonicalId && V3_CARD_ART_MAP[canonicalId]) {
    return assetUrl(V3_CARD_ART_MAP[canonicalId])
  }
  return fallbackPath ? assetUrl(fallbackPath) : ''
}

export const V3_ENEMY_BATTLE_STANDEE_MAP: Readonly<Partial<Record<string, string>>> = {
  enemy_13: '/art/enemies/battle-enemy_13.webp',
}

export function getEnemyArtUrl(enemyTemplateId?: string | null, fallbackPath?: string): string {
  if (enemyTemplateId && V3_ENEMY_ART_MAP[enemyTemplateId]) {
    return assetUrl(V3_ENEMY_ART_MAP[enemyTemplateId])
  }
  return fallbackPath ? assetUrl(fallbackPath) : ''
}

export function getEnemyBattleArt(
  enemyTemplateId?: string | null,
  fallbackPath?: string,
): { url: string; isStandee: boolean } {
  if (enemyTemplateId && V3_ENEMY_BATTLE_STANDEE_MAP[enemyTemplateId]) {
    return { url: assetUrl(V3_ENEMY_BATTLE_STANDEE_MAP[enemyTemplateId]!), isStandee: true }
  }
  return { url: getEnemyArtUrl(enemyTemplateId, fallbackPath), isStandee: false }
}

export function getOpportunityArtUrl(oppName?: string | null): string {
  if (oppName && V3_OPPORTUNITY_ART_MAP[oppName]) {
    return assetUrl(V3_OPPORTUNITY_ART_MAP[oppName])
  }
  return ''
}

export function getTraitArtUrl(traitName?: string | null): string {
  if (traitName && V3_TRAIT_ART_MAP[traitName]) {
    return assetUrl(V3_TRAIT_ART_MAP[traitName])
  }
  return ''
}

export function getRarityFrameUrl(grade: number): string {
  const idx = Math.max(0, Math.min(V3_RARITY_FRAME_MAP.length - 1, Math.floor(grade)))
  return assetUrl(V3_RARITY_FRAME_MAP[idx])
}

export function getSceneBgUrl(scene: V3SceneKey): string {
  return assetUrl(V3_SCENE_MAP[scene])
}

export function getPilgrimPortraitUrl(): string {
  return assetUrl(V3_PORTRAIT_PILGRIM)
}

export function getCardBackUrl(equippedCardBack?: string | null): string {
  if (equippedCardBack === '仙缘照影') {
    return assetUrl(V3_INTERFACE_MAP.mirrorBack)
  }
  return assetUrl(V3_INTERFACE_MAP.cardBack)
}

export function getNavIconUrl(tab: V3NavKey, active: boolean): string {
  const entry = V3_NAV_ICON_MAP[tab]
  return assetUrl(active ? entry.selected : entry.normal)
}

export function getRareElementIconUrl(el: CardElement): string {
  const path = V3_RARE_ELEMENT_ICON_MAP[el]
  return path ? assetUrl(path) : ''
}

export function getInterfaceAssetUrl(key: keyof typeof V3_INTERFACE_MAP): string {
  return assetUrl(V3_INTERFACE_MAP[key])
}

export function getFxAssetUrl(key: V3FxKey): string {
  return assetUrl(V3_FX_MAP[key].path)
}

export function getAudioAssetUrl(key: V3AudioKey): string {
  return assetUrl(V3_AUDIO_MAP[key])
}
