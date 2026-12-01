// Purely commemorative titles & hidden events (ZERO permanent combat stats per V4 spec!)

export interface TitleDef {
  id: string
  name: string
  conditionText: string
  category: 'reincarnation' | 'hidden' | 'destiny' | 'ascension'
}

export const TITLES_CATALOG: readonly TitleDef[] = [
  // 6 Reincarnation commemorative titles (原文 L18350)
  { id: '初渡忘川', name: '初渡忘川', conditionText: '首次经历三世轮回', category: 'reincarnation' },
  { id: '道心不灭', name: '道心不灭', conditionText: '首次轮回三关全胜圆满归来', category: 'reincarnation' },
  { id: '九世归来', name: '九世归来', conditionText: '累计经历九次三世轮回', category: 'reincarnation' },
  { id: '向死而生', name: '向死而生', conditionText: '触发逆命机缘后反败为胜', category: 'reincarnation' },
  { id: '命不由天', name: '命不由天', conditionText: '渡劫失败后圆满复生，最终成功飞升', category: 'reincarnation' },
  { id: '不入轮回', name: '不入轮回', conditionText: '从未死亡并成功渡劫飞升', category: 'reincarnation' },

  // Ascension & Hidden Event titles (原文 L18800)
  { id: '飞升道君', name: '飞升道君', conditionText: '渡过九重天劫，成功飞升', category: 'ascension' },
  { id: '一剑惊世', name: '一剑惊世', conditionText: '首次单次出招击败同境界或更高境界天骄', category: 'hidden' },
  { id: '五行证道', name: '五行证道', conditionText: '首次完成五行归一共鸣', category: 'hidden' },
  { id: '一法万年', name: '一法万年', conditionText: '第一张卡牌达到仙品70级', category: 'hidden' },
  { id: '万法归一', name: '万法归一', conditionText: '全部48张卡牌达到仙品70级', category: 'hidden' },
  { id: '万宝朝宗', name: '万宝朝宗', conditionText: '首次在一场战斗中触发三件法宝', category: 'hidden' },
  { id: '逆境登仙', name: '逆境登仙', conditionText: '首次击败高一个大境界的绝世修士', category: 'hidden' },

  // Destiny opportunity title
  { id: '大道留名', name: '大道留名', conditionText: '获天命奇缘「大道留名」', category: 'destiny' },
]

export const HIDDEN_EVENTS_8: readonly {
  id: string
  name: string
  conditionText: string
  rewardText: string
}[] = [
  { id: 'he_oneshot_tianjiao', name: '一剑惊世', conditionText: '首次单次出招击败同境界及以上天骄', rewardText: '解锁称号「一剑惊世」' },
  { id: 'he_five_unity', name: '五行证道', conditionText: '首次完成五行归一共鸣', rewardText: '解锁称号「五行证道」并获赠五行灵果' },
  { id: 'he_destiny_comeback', name: '生死悟道', conditionText: '触发逆命机缘后反败为胜', rewardText: '解锁称号「向死而生」并获赠2点道源' },
  { id: 'he_perfect_reincarnation', name: '轮回见道', conditionText: '首次轮回三关全胜', rewardText: '解锁称号「道心不灭」' },
  { id: 'he_three_treasures', name: '万宝朝宗', conditionText: '首次在一场战斗中触发三件法宝', rewardText: '解锁称号与特效「万宝朝宗」' },
  { id: 'he_cross_jueshi', name: '逆境登仙', conditionText: '首次击败高一个大境界的绝世修士', rewardText: '解锁称号「逆境登仙」并获赠5点道源' },
  { id: 'he_first_lv70', name: '一法万年', conditionText: '第一张卡牌达到仙品70级', rewardText: '解锁称号「一法万年」' },
  { id: 'he_all_48_lv70', name: '万法归一', conditionText: '全部48张卡牌达到仙品70级', rewardText: '解锁终极称号与特效「万法归一」' },
]
