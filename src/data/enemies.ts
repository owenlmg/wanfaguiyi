import type { EnemyQuality, EnemyStyle, EnemyTemplate, EnemyTraitDef, FiveElement, RealmIndex } from '../engine/types'

// 9 Realms constants from V4 总体与成长 & 战斗与平衡
export const REALM_COEFFICIENTS: readonly number[] = [1.0, 1.5, 2.2, 3.2, 4.5, 6.0, 8.0, 10.5, 14.0]
export const REALM_CARD_XP_FACTOR: readonly number[] = [1.0, 1.2, 1.5, 1.8, 2.2, 2.6, 3.0, 3.5, 4.0]
// Calibrated base HP per realm via V4 true 5-style balance simulation (from candidate [450, 1100, 2800, 7000, 18000, 45000, 110000, 280000, 700000])
export const REALM_BASE_HP: number[] = [480, 1180, 2900, 6350, 14500, 18500, 39000, 54000, 238000]

export const QUALITY_CONFIG: Record<
  EnemyQuality,
  { hpMul: number; expMul: number; traitCount: number; stoneMul: number }
> = {
  平庸: { hpMul: 0.75, expMul: 0.7, traitCount: 0, stoneMul: 0.75 },
  普通: { hpMul: 1.0, expMul: 1.0, traitCount: 1, stoneMul: 1.0 },
  精英: { hpMul: 1.48, expMul: 1.5, traitCount: 2, stoneMul: 1.4 },
  天骄: { hpMul: 1.88, expMul: 2.3, traitCount: 3, stoneMul: 2.0 },
  绝世: { hpMul: 2.45, expMul: 3.5, traitCount: 4, stoneMul: 3.0 },
}

export const ENEMY_TRAITS_20: readonly EnemyTraitDef[] = [
  { name: '剑气护体', group: 'defense', rule: '初始拥有20%减伤', sourceLine: 15523, sealable: true },
  { name: '独剑争锋', group: 'disrupt', rule: '使用三张及以上牌时，玩家M降低15%', sourceLine: 15524, sealable: true },
  { name: '剑意渐盛', group: 'growth', rule: '每次出招结束后，对手减伤增加5个百分点，最多20个百分点', sourceLine: 15525, sealable: true },
  { name: '剑心破绽', group: 'weakness', rule: '单牌出招时，对手减伤降低10个百分点', sourceLine: 15526, sealable: false },

  { name: '五行轮转', group: 'weakness', rule: '每轮切换一种抗性属性', supplement: '按金木水火土循环，开局种子选起点；对应属性原始P/M/R增量×0.75，非抗性属性为弱点窗口。', sourceLine: 15527, sealable: true },
  { name: '灵力封禁', group: 'disrupt', rule: '每轮首次神通充能收益降低30%', sourceLine: 15528, sealable: true },
  { name: '万法侵蚀', group: 'disrupt', rule: '每轮随机一张手牌基础收益降低30%', supplement: '每轮抽牌后从真实手牌均匀选一张，原始数值×0.7，持续本轮。', sourceLine: 15529, sealable: true },
  { name: '同源压制', group: 'disrupt', rule: '重复属性牌的基础收益降低15%', supplement: '同属性按选牌顺序，第二张起原始P/M/R增量×0.85。', sourceLine: 15530, sealable: true },

  { name: '金刚之躯', group: 'defense', rule: '每轮抵消一定数值的伤害', supplement: '每次出招主伤害减去最大HP的3%，最低0；追击共享本轮剩余吸收额度。', sourceLine: 15531, sealable: true },
  { name: '生生不息', group: 'growth', rule: '每轮结束恢复3%最大生命', sourceLine: 15532, sealable: true },
  { name: '不灭道体', group: 'defense', rule: '单次伤害超过最大生命40%的部分减半', supplement: '每个独立伤害包超过最大HP40%的部分减半。', sourceLine: 15533, sealable: true },
  { name: '气血衰竭', group: 'weakness', rule: '第三次出招后，对手减伤降低15个百分点', supplement: '第三次出招结束后持续至战斗结束。', sourceLine: 15534, sealable: false },

  { name: '灵宝护身', group: 'defense', rule: '开局获得最大生命15%的护盾', sourceLine: 15535, sealable: true },
  { name: '法宝轮转', group: 'growth', rule: '偶数轮获得最大生命5%的护盾', supplement: '偶数轮开始增加护盾，累计护盾不超过最大HP。', sourceLine: 15536, sealable: true },
  { name: '镇灵宝塔', group: 'disrupt', rule: '玩家临时增益的数值收益降低20%', sourceLine: 15537, sealable: true },
  { name: '器灵反噬', group: 'weakness', rule: '护盾被击破时，对手下一轮减伤降低15个百分点', supplement: '从正护盾降到0时触发，下一轮减伤-15个百分点，不叠加。', sourceLine: 15538, sealable: false },

  { name: '魔气侵染', group: 'disrupt', rule: '每轮降低玩家10点神通能量', supplement: '每轮开始扣10灵力，最低0。', sourceLine: 15539, sealable: true },
  { name: '天魔威压', group: 'disrupt', rule: '前两轮玩家基础P降低20%', supplement: '前两轮总P乘0.8。', sourceLine: 15540, sealable: true },
  { name: '魔功反噬', group: 'weakness', rule: '每隔两轮，对手受到的伤害增加30%', supplement: '偶数出招轮受到伤害×1.3。', sourceLine: 15541, sealable: false },
  { name: '逆命挣扎', group: 'defense', rule: '首次生命低于20%时获得一轮额外减伤', supplement: '首次存活且HP低于20%时，下一轮减伤+20个百分点，仅一次。', sourceLine: 15542, sealable: true },
]

export const TRAIT_BY_NAME: Record<string, EnemyTraitDef> = Object.fromEntries(
  ENEMY_TRAITS_20.map(t => [t.name, t]),
)

const STYLE_TRAITS: Record<EnemyStyle, readonly string[]> = {
  剑: ['剑气护体', '剑心破绽', '独剑争锋', '剑意渐盛'],
  法: ['五行轮转', '同源压制', '灵力封禁', '万法侵蚀'],
  体: ['金刚之躯', '气血衰竭', '生生不息', '不灭道体'],
  器: ['灵宝护身', '器灵反噬', '法宝轮转', '镇灵宝塔'],
  魔: ['魔气侵染', '魔功反噬', '天魔威压', '逆命挣扎'],
}

const STYLE_HP_FACTOR: Record<EnemyStyle, number> = {
  剑: 0.9,
  法: 0.85,
  体: 0.8,
  器: 0.9,
  魔: 1.0,
}

const STYLE_DEFAULT_ELEMENT: Record<EnemyStyle, FiveElement> = {
  剑: '金',
  法: '水',
  体: '木',
  器: '土',
  魔: '火',
}

function makeEnemy(
  id: string,
  name: string,
  type: EnemyTemplate['type'],
  style: EnemyStyle,
  realmMin: RealmIndex,
  artIndex: number,
  title?: string,
  element?: FiveElement,
  intro?: string,
): EnemyTemplate {
  return {
    id,
    name,
    type,
    style,
    traitOrder: STYLE_TRAITS[style],
    hpFactor: type === '试炼' ? 0.56 : STYLE_HP_FACTOR[style],
    realmMin,
    element: element ?? STYLE_DEFAULT_ELEMENT[style],
    title: title ?? `${style}道修士`,
    artPath: `/art/${((artIndex - 1) % 8) + 1}.webp`,
    dialogues: intro
      ? {
          intro,
          rematchWin: `「上次败于你手，今日我${name}定要讨教新法！」`,
          rematchLoss: `「道友卷土重来，且看你如今精进几何。」`,
        }
      : undefined,
  }
}

// All 44 exact enemy templates from V4规范包/06-结构化数据/enemies.json
export const ENEMIES_44: readonly EnemyTemplate[] = [
  // 15 核心修士 (enemy_01 .. enemy_15)
  makeEnemy('enemy_01', '顾长风', '核心修士', '剑', 1, 1, '孤锋剑修', '金', '「剑道贵精不贵多，道友请出招。」'),
  makeEnemy('enemy_02', '沈孤鸿', '核心修士', '剑', 1, 2, '天涯断剑', '金', '「孤鸿掠影，一剑可决生死。」'),
  makeEnemy('enemy_03', '谢无尘', '核心修士', '剑', 1, 3, '无尘剑宗', '金', '「心无尘埃，剑自通明。」'),
  makeEnemy('enemy_04', '苏清漪', '核心修士', '法', 1, 4, '玄水灵女', '水', '「五行流转，生生不息，请道友品鉴。」'),
  makeEnemy('enemy_05', '林青竹', '核心修士', '法', 1, 5, '青木散人', '木', '「草木有灵，万法同源。」'),
  makeEnemy('enemy_06', '云知微', '核心修士', '法', 1, 6, '观澜法修', '水', '「见微知著，以法演天机。」'),
  makeEnemy('enemy_07', '石惊山', '核心修士', '体', 1, 7, '磐石武尊', '土', '「来！让我看看你能否撼动这具肉身！」'),
  makeEnemy('enemy_08', '韩铁衣', '核心修士', '体', 1, 8, '铁骨战修', '土', '「千锤百炼，方成金刚不坏！」'),
  makeEnemy('enemy_09', '秦苍岳', '核心修士', '体', 1, 1, '苍岳镇山', '木', '「岳峙渊渟，久战方见真章。」'),
  makeEnemy('enemy_10', '陆千机', '核心修士', '器', 1, 2, '天工阁主', '土', '「百器齐鸣，且试我千机阵法。」'),
  makeEnemy('enemy_11', '白灵枢', '核心修士', '器', 1, 3, '灵枢器师', '金', '「法宝通灵，非蛮力可破。」'),
  makeEnemy('enemy_12', '墨玄机', '核心修士', '器', 1, 4, '墨门机关', '土', '「器有灵性，以巧破力。」'),
  makeEnemy('enemy_13', '厉无涯', '核心修士', '魔', 1, 5, '血煞魔君', '火', '「修仙本就是逆天争命，何必畏首畏尾！」'),
  makeEnemy('enemy_14', '宁红衣', '核心修士', '魔', 1, 6, '红莲妖女', '火', '「业火焚心，你敢接我几招？」'),
  makeEnemy('enemy_15', '夜沉渊', '核心修士', '魔', 1, 7, '幽渊魔主', '火', '「渊深无底，逆命者存。」'),

  // 15 普通修士 (enemy_16 .. enemy_30)
  makeEnemy('enemy_16', '许青锋', '普通修士', '剑', 1, 1, '青锋剑徒', '金'),
  makeEnemy('enemy_17', '柳寒舟', '普通修士', '剑', 1, 2, '寒江剑客', '金'),
  makeEnemy('enemy_18', '程问剑', '普通修士', '剑', 1, 3, '问剑散修', '金'),
  makeEnemy('enemy_19', '方云溪', '普通修士', '法', 1, 4, '云溪法徒', '水'),
  makeEnemy('enemy_20', '叶灵溪', '普通修士', '法', 1, 5, '灵溪修士', '木'),
  makeEnemy('enemy_21', '温玄清', '普通修士', '法', 1, 6, '玄清道人', '水'),
  makeEnemy('enemy_22', '岳山', '普通修士', '体', 1, 7, '开山体修', '土'),
  makeEnemy('enemy_23', '周铁骨', '普通修士', '体', 1, 8, '铁骨力士', '土'),
  makeEnemy('enemy_24', '孟岩', '普通修士', '体', 1, 1, '巨岩武修', '土'),
  makeEnemy('enemy_25', '陈百炼', '普通修士', '器', 1, 2, '百炼器徒', '金'),
  makeEnemy('enemy_26', '宋灵机', '普通修士', '器', 1, 3, '灵机道友', '土'),
  makeEnemy('enemy_27', '唐宝生', '普通修士', '器', 1, 4, '御宝散修', '土'),
  makeEnemy('enemy_28', '罗玄夜', '普通修士', '魔', 1, 5, '玄夜魔徒', '火'),
  makeEnemy('enemy_29', '季无常', '普通修士', '魔', 1, 6, '无常散魔', '火'),
  makeEnemy('enemy_30', '闻赤霄', '普通修士', '魔', 1, 7, '赤霄魔修', '火'),

  // 5 灵兽 (enemy_31 .. enemy_35)
  makeEnemy('enemy_31', '青鳞蛟', '灵兽', '法', 1, 4, '沧海异兽', '水'),
  makeEnemy('enemy_32', '玄岩龟', '灵兽', '体', 1, 7, '太古灵龟', '土'),
  makeEnemy('enemy_33', '赤焰狐', '灵兽', '魔', 1, 6, '九尾妖狐', '火'),
  makeEnemy('enemy_34', '雷翼鹰', '灵兽', '剑', 1, 3, '九霄雷禽', '金'),
  makeEnemy('enemy_35', '噬灵藤妖', '灵兽', '器', 1, 5, '古林妖藤', '木'),

  // 9 境界试炼 (enemy_36 .. enemy_44)
  makeEnemy('enemy_36', '铸就道基', '试炼', '剑', 1, 1, '筑基试炼 · 基础出牌', '金', '「道基初立，唯破锋者可登筑基。」'),
  makeEnemy('enemy_37', '凝丹问道', '试炼', '法', 2, 4, '金丹试炼 · 卡牌组合', '水', '「金丹大道，考校五行调和与灵力运转。」'),
  makeEnemy('enemy_38', '心魔问心', '试炼', '体', 3, 7, '元婴试炼 · 抗压持久', '木', '「元婴初成，须经肉身心魔双重锤炼。」'),
  makeEnemy('enemy_39', '神念争锋', '试炼', '器', 4, 2, '化神试炼 · 特殊能力', '土', '「神念化形，以器破阵方入化神。」'),
  makeEnemy('enemy_40', '虚空论道', '试炼', '魔', 5, 5, '炼虚试炼 · 应对变化', '火', '「虚空无常，唯明心见性者可渡。」'),
  makeEnemy('enemy_41', '万法合一', '试炼', '剑', 6, 3, '合体试炼 · 整体流派', '金', '「万法归流，合体之境考校流派完整度。」'),
  makeEnemy('enemy_42', '大道争锋', '试炼', '法', 7, 6, '大乘试炼 · 综合实力', '水', '「大乘问天，万法交锋唯强者立。」'),
  makeEnemy('enemy_43', '天道问心', '试炼', '体', 8, 8, '渡劫试炼 · 终极准备', '土', '「渡劫在即，且证你道心如岳。」'),
  makeEnemy('enemy_44', '九重天劫', '试炼', '器', 9, 8, '飞升试炼 · 三重天劫', '无' as unknown as FiveElement, '「九重天劫降临，肉身、万法、大道三劫并考！」'),
]

export const ENEMY_BY_ID: Record<string, EnemyTemplate> = Object.fromEntries(
  ENEMIES_44.map(e => [e.id, e]),
)

export const BREAKTHROUGH_TRIAL_IDS: readonly string[] = [
  'enemy_36', // 炼气9 -> 筑基1
  'enemy_37', // 筑基9 -> 金丹1
  'enemy_38', // 金丹9 -> 元婴1
  'enemy_39', // 元婴9 -> 化神1
  'enemy_40', // 化神9 -> 炼虚1
  'enemy_41', // 炼虚9 -> 合体1
  'enemy_42', // 合体9 -> 大乘1
  'enemy_43', // 大乘9 -> 渡劫1
  'enemy_44', // 渡劫9 -> 飞升（九重天劫3连战）
]

export const TRIBULATION_STAGES: readonly {
  stage: 1 | 2 | 3
  name: string
  subtitle: string
  style: EnemyStyle
  traits: readonly string[]
  hpFactor: number
}[] = [
  {
    stage: 1,
    name: '肉身之劫',
    subtitle: '第一至三重天劫 · 考验基础威力与持续输出',
    style: '体',
    traits: ['金刚之躯', '生生不息', '气血衰竭'],
    hpFactor: 0.85,
  },
  {
    stage: 2,
    name: '万法之劫',
    subtitle: '第四至六重天劫 · 考验属性组合与抵抗封禁',
    style: '法',
    traits: ['五行轮转', '万法侵蚀', '灵力封禁'],
    hpFactor: 0.9,
  },
  {
    stage: 3,
    name: '大道之劫',
    subtitle: '第七至九重天劫 · 考验完整流派综合实力',
    style: '器',
    traits: ['灵宝护身', '剑气护体', '器灵反噬', '魔功反噬'],
    hpFactor: 1.0,
  },
]

export const REINCARNATION_STAGES: readonly {
  stage: 1 | 2 | 3
  title: string
  enemyName: string
  quote: string
  ruleSummary: string
  quality: EnemyQuality
  hpFactor: number
}[] = [
  {
    stage: 1,
    title: '前尘 · 忘川渡',
    enemyName: '忘川引渡人',
    quote: '前尘往事，皆入忘川。唯有道心不灭，方可渡此彼岸。',
    ruleSummary: '无法使用法宝和天道机缘，只凭自身功法、装备、招式与辅助牌。',
    quality: '普通',
    hpFactor: 0.85,
  },
  {
    stage: 2,
    title: '今生 · 心魔劫',
    enemyName: '自身心魔',
    quote: '世间最难战胜之人，从来不是别人，而是自己。',
    ruleSummary: '根据当前功法生成针对性敌方特性，考验流派适应力。',
    quality: '精英',
    hpFactor: 0.95,
  },
  {
    stage: 3,
    title: '来世 · 天命门',
    enemyName: '轮回道主',
    quote: '天命既定，生死有数。若欲归去，便以己身问天。',
    ruleSummary: '每轮随机降临一种预设大道法则，考验临场应变与综合实力。',
    quality: '天骄',
    hpFactor: 0.9,
  },
]

/**
 * Overflow-safe strictly monotonic power-of-10 helper:
 * - Exact 10^log10Val for all normal/high realms & endless floors (log10Val <= 150, i.e. up to 1e150)
 * - Smoothly compressed strictly monotonic exponent beyond 1e150 (capped below 1e260) so
 *   unbounded Dao Level (e.g. 100,000) and Endless Floor (e.g. 20,000) NEVER overflow to Infinity,
 *   remain strictly ordered (f(n) > f(n-1)), JSON-serializable, and safely displayable.
 */
function safeMonotonicPow10(log10Val: number): number {
  if (!Number.isFinite(log10Val)) return 1e260
  if (log10Val <= 150) return Math.pow(10, log10Val)
  const excess = log10Val - 150
  const compressed = 150 + 110 * (excess / (excess + 500))
  return Math.pow(10, compressed)
}

export function getPlayerBaseP(realm: RealmIndex, layer: number, ascended = false, daoLevel = 0): number {
  const base = 20 * Math.pow(1.6, realm - 1) * (1 + 0.05 * (layer - 1))
  if (!ascended || daoLevel <= 0) return base
  const ascendedBase = 20 * Math.pow(1.6, 8) * (1 + 0.05 * 8) // 渡劫九层基准
  const log10Val =
    Math.log10(ascendedBase) +
    Math.log10(1 + 0.008 * daoLevel) +
    Math.floor(daoLevel / 25) * Math.log10(1.15)
  return safeMonotonicPow10(log10Val)
}

export function getEnemyMaxHp(
  realm: RealmIndex,
  layer: number,
  quality: EnemyQuality,
  templateHpFactor: number,
): number {
  const hr = REALM_BASE_HP[realm - 1]
  const layerMul = Math.pow(1.1, layer - 1)
  const qMul = QUALITY_CONFIG[quality].hpMul
  return Math.max(100, Math.round(hr * layerMul * qMul * templateHpFactor))
}

export function getEndlessEnemyMaxHp(floor: number, templateHpFactor = 0.9): number {
  const h0 = 240_000 // Calibrated smoothly above Realm 9 Ascension Lv70 Xian output (V4 candidate h0; frozen 1.04^(n-1))
  const isSpecial = floor % 10 === 0
  const safeFloor = Math.max(1, Math.floor(floor))
  const log10Val =
    Math.log10(h0 * templateHpFactor * (isSpecial ? 1.25 : 1)) +
    (safeFloor - 1) * Math.log10(1.04)
  const val = safeMonotonicPow10(log10Val)
  return val < 1e15 ? Math.round(val) : val
}

/**
 * Single source of truth for Realm 1-8 Breakthrough Trials (frozen V3/V4 rule: same-realm layer-9 天骄)
 * and Realm 9 九重天劫 (3-stage 天骄 tribulation). Consumed by BOTH BreakthroughView UI and startBreakthroughBattle.
 */
export function getBreakthroughTrialConfig(realm: RealmIndex, tribulationStage: 1 | 2 | 3 = 1): {
  isTribulation: boolean
  templateId: string
  name: string
  quality: EnemyQuality
  realm: RealmIndex
  layer: number
  hp: number
  traits: string[]
} {
  if (realm === 9) {
    const stg = TRIBULATION_STAGES[Math.max(0, Math.min(2, tribulationStage - 1))]
    const hp = getEnemyMaxHp(9, 9, '天骄', stg.hpFactor * 0.34)
    return {
      isTribulation: true,
      templateId: 'enemy_44',
      name: `九重天劫 · ${stg.name}`,
      quality: '天骄',
      realm: 9,
      layer: 9,
      hp,
      traits: stg.traits.slice(),
    }
  }
  const trialId = BREAKTHROUGH_TRIAL_IDS[realm - 1]
  const tpl = ENEMY_BY_ID[trialId]
  const traits = getTraitsForEnemy(tpl, '天骄', realm)
  const hp = getEnemyMaxHp(realm, 9, '天骄', tpl.hpFactor * 0.54)
  return {
    isTribulation: false,
    templateId: tpl.id,
    name: tpl.name,
    quality: '天骄',
    realm,
    layer: 9,
    hp,
    traits,
  }
}

export function getGuChangfengTraitsForRealm(realm: RealmIndex, quality: EnemyQuality): string[] {
  // Gu Changfeng historical progression: unlocks traits smoothly while honoring quality count
  const count = QUALITY_CONFIG[quality].traitCount
  const baseOrder = realm >= 5
    ? ['剑气护体', '剑意渐盛', '独剑争锋', '剑心破绽']
    : ['剑气护体', '剑心破绽', '独剑争锋', '剑意渐盛']
  const list = baseOrder.slice(0, count)
  // 绝世至少一弱点
  if (quality === '绝世' && !list.includes('剑心破绽')) {
    list[list.length - 1] = '剑心破绽'
  }
  return list
}

export function getTraitsForEnemy(template: EnemyTemplate, quality: EnemyQuality, realm: RealmIndex): string[] {
  if (template.id === 'enemy_01') {
    return getGuChangfengTraitsForRealm(realm, quality)
  }
  const count = QUALITY_CONFIG[quality].traitCount
  return template.traitOrder.slice(0, count)
}
