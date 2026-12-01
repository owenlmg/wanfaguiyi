import type { EnemyQuality, OpportunityCategory, OpportunityQuality } from '../engine/types'

export interface OpportunityStaticDef {
  id: string
  name: string
  category: OpportunityCategory
  quality: OpportunityQuality
  ruleText: string
  duration?: number // battle count for 天地造化 / 持续天命; 1 for 大道法则; -1 for 逆命
  sourceLine?: number
  cosmeticType?: 'title' | 'effect' | 'cardBack'
  cosmeticId?: string
}

export interface EventBranchChoiceDef {
  label: string
  resultText: string
  kind: 'battle' | 'grant_opp' | 'leave'
  isLethal?: boolean
  battleQuality?: EnemyQuality
  battleCount?: number // 3 for 天骄盛会
  counterManual?: boolean // 心魔来袭
  tempSwitchPreset?: boolean // 古战场遗迹
  rewardOppName?: string
  fallbackOppName?: string
}

export interface EventBranchDef {
  name: string
  intro: string
  choices: [EventBranchChoiceDef, EventBranchChoiceDef]
}

// Quality probability matrix from V4 敌人机缘轮回.md (percentage out of 100)
export const OPPORTUNITY_QUALITY_WEIGHTS: Record<EnemyQuality, Record<OpportunityQuality, number>> = {
  平庸: { 寻常: 75, 灵妙: 21, 珍稀: 3.8, 旷世: 0.19, 天命: 0.01 },
  普通: { 寻常: 55, 灵妙: 32, 珍稀: 11, 旷世: 1.9, 天命: 0.1 },
  精英: { 寻常: 40, 灵妙: 35, 珍稀: 20, 旷世: 4.7, 天命: 0.3 },
  天骄: { 寻常: 25, 灵妙: 35, 珍稀: 30, 旷世: 9, 天命: 1 },
  绝世: { 寻常: 10, 灵妙: 30, 珍稀: 40, 旷世: 18, 天命: 2 },
}

// All 75 Opportunities verbatim from V4规范包/06-结构化数据/opportunities.json
export const OPPORTUNITIES_75: readonly OpportunityStaticDef[] = [
  // ============ 1. 天地造化 (16) ============
  { id: 'opp_01', category: '天地造化', name: '灵气灌体', quality: '寻常', ruleText: '开局获得30点灵力', duration: 3, sourceLine: 18495 },
  { id: 'opp_02', category: '天地造化', name: '万年灵乳', quality: '旷世', ruleText: '开局灵力全满', duration: 3, sourceLine: 18496 },
  { id: 'opp_03', category: '天地造化', name: '龙血菩提', quality: '灵妙', ruleText: '基础威力P提高50%', duration: 3, sourceLine: 18497 },
  { id: 'opp_04', category: '天地造化', name: '天心莲', quality: '寻常', ruleText: '免疫首次普通负面状态', duration: 5, sourceLine: 18498 },
  { id: 'opp_05', category: '天地造化', name: '五行灵果', quality: '旷世', ruleText: '五行共鸣收益提高100%', duration: 3, sourceLine: 18499 },
  { id: 'opp_06', category: '天地造化', name: '九转金丹', quality: '旷世', ruleText: '额外获得1次出招机会', duration: 3, sourceLine: 18500 },
  { id: 'opp_07', category: '天地造化', name: '悟道茶', quality: '灵妙', ruleText: '辅助牌临时提升一个品阶', duration: 1, sourceLine: 18501 },
  { id: 'opp_08', category: '天地造化', name: '造化玉露', quality: '灵妙', ruleText: '装备数值型进化效果提高50%', duration: 3, sourceLine: 18502 },
  { id: 'opp_09', category: '天地造化', name: '紫气东来', quality: '旷世', ruleText: '首次出招伤害翻倍', duration: 3, sourceLine: 18503 },
  { id: 'opp_10', category: '天地造化', name: '星辰垂照', quality: '灵妙', ruleText: '每次正常出招额外充能15点', duration: 3, sourceLine: 18504 },
  { id: 'opp_11', category: '天地造化', name: '万剑朝宗', quality: '灵妙', ruleText: '金属性牌基础数值翻倍', duration: 5, sourceLine: 18505 },
  { id: 'opp_12', category: '天地造化', name: '生机无尽', quality: '灵妙', ruleText: '战斗内成长型增益收益提高50%', duration: 5, sourceLine: 18506 },
  { id: 'opp_13', category: '天地造化', name: '水天一色', quality: '灵妙', ruleText: '水属性牌基础数值翻倍', duration: 5, sourceLine: 18507 },
  { id: 'opp_14', category: '天地造化', name: '赤阳当空', quality: '灵妙', ruleText: '火属性牌基础数值翻倍', duration: 5, sourceLine: 18508 },
  { id: 'opp_15', category: '天地造化', name: '大地承道', quality: '灵妙', ruleText: '土属性牌基础数值翻倍', duration: 5, sourceLine: 18509 },
  { id: 'opp_16', category: '天地造化', name: '万木逢春', quality: '灵妙', ruleText: '木属性牌基础数值翻倍', duration: 5, sourceLine: 18510 },

  // ============ 2. 大道法则 (20) ============
  { id: 'opp_17', category: '大道法则', name: '万法无拘', quality: '珍稀', ruleText: '出牌上限+2', duration: 1, sourceLine: 18528 },
  { id: 'opp_18', category: '大道法则', name: '天地开阔', quality: '珍稀', ruleText: '手牌数量+3', duration: 1, sourceLine: 18529 },
  { id: 'opp_19', category: '大道法则', name: '大道至简', quality: '珍稀', ruleText: '只能使用一张辅助牌，该牌基础数值×4', duration: 1, sourceLine: 18530 },
  { id: 'opp_20', category: '大道法则', name: '虚实相生', quality: '珍稀', ruleText: '每轮随机一张手牌生成弱化镜像（原始数值25%，占手牌槽）', duration: 1, sourceLine: 18531 },
  { id: 'opp_21', category: '大道法则', name: '光阴逆流', quality: '珍稀', ruleText: '偶数轮重新获得上一轮的原始手牌', duration: 1, sourceLine: 18532 },
  { id: 'opp_22', category: '大道法则', name: '大道无常', quality: '珍稀', ruleText: '每轮随机改变手牌数量和出牌上限（基准±1，不超上限）', duration: 1, sourceLine: 18533 },
  { id: 'opp_23', category: '大道法则', name: '万法随心', quality: '珍稀', ruleText: '每轮可额外指定抽取一张已启用辅助牌（占手牌槽）', duration: 1, sourceLine: 18534 },
  { id: 'opp_24', category: '大道法则', name: '五行颠倒', quality: '珍稀', ruleText: '五行相生与相克关系反转', duration: 1, sourceLine: 18540 },
  { id: 'opp_25', category: '大道法则', name: '五行无界', quality: '珍稀', ruleText: '不同五行牌可以形成同源共鸣', duration: 1, sourceLine: 18541 },
  { id: 'opp_26', category: '大道法则', name: '五行混沌', quality: '珍稀', ruleText: '每轮随机改变普通手牌属性，共鸣收益×3', duration: 1, sourceLine: 18542 },
  { id: 'opp_27', category: '大道法则', name: '灵力无尽', quality: '珍稀', ruleText: '辅助牌不消耗灵力', duration: 1, sourceLine: 18543 },
  { id: 'opp_28', category: '大道法则', name: '神通降世', quality: '珍稀', ruleText: '每轮开始时神通能量全满', duration: 1, sourceLine: 18544 },
  { id: 'opp_29', category: '大道法则', name: '燃灵证道', quality: '珍稀', ruleText: '辅助牌基础数值翻倍，但无法释放神通', duration: 1, sourceLine: 18545 },
  { id: 'opp_30', category: '大道法则', name: '万宝齐鸣', quality: '旷世', ruleText: '所有未装备的已拥有法宝各提供25%可数值化基础战斗效果', duration: 1, sourceLine: 18551 },
  { id: 'opp_31', category: '大道法则', name: '天道均衡', quality: '珍稀', ruleText: '辅助牌临时提升至同类别最高卡牌等级', duration: 1, sourceLine: 18552 },
  { id: 'opp_32', category: '大道法则', name: '返璞归真', quality: '珍稀', ruleText: '禁用辅助牌进化能力，但基础数值×3', duration: 1, sourceLine: 18553 },
  { id: 'opp_33', category: '大道法则', name: '仙人附体', quality: '旷世', ruleText: '随机一张启用的辅助牌临时达到仙品70级，并获得随机进化', duration: 1, sourceLine: 18554 },
  { id: 'opp_34', category: '大道法则', name: '生死一线', quality: '珍稀', ruleText: '出招次数-1，最终伤害×2.5', duration: 1, sourceLine: 18555 },
  { id: 'opp_35', category: '大道法则', name: '破釜沉舟', quality: '旷世', ruleText: '前面所有出招伤害减半，最后一次伤害×10', duration: 1, sourceLine: 18556 },
  { id: 'opp_36', category: '大道法则', name: '天魔灌顶', quality: '珍稀', ruleText: '最终伤害×3，但出招次数-2，最低1次', duration: 1, sourceLine: 18557 },

  // ============ 3. 上古传承 (10) ============
  { id: 'opp_37', category: '上古传承', name: '无名古卷', quality: '寻常', ruleText: '随机获得一张已开放但未拥有的普通辅助牌', sourceLine: 18579 },
  { id: 'opp_38', category: '上古传承', name: '五行秘藏', quality: '珍稀', ruleText: '从三张未拥有的普通辅助牌中选择一张', sourceLine: 18580 },
  { id: 'opp_39', category: '上古传承', name: '神兵遗藏', quality: '珍稀', ruleText: '获得一件未拥有的装备', sourceLine: 18581 },
  { id: 'opp_40', category: '上古传承', name: '武道残篇', quality: '珍稀', ruleText: '获得一种未拥有的招式', sourceLine: 18582 },
  { id: 'opp_41', category: '上古传承', name: '仙人指路', quality: '珍稀', ruleText: '提前开放下一大境界的一项传承挑战', sourceLine: 18583 },
  { id: 'opp_42', category: '上古传承', name: '洗灵归元', quality: '珍稀', ruleText: '免费重塑一次玄品进化', sourceLine: 18584 },
  { id: 'opp_43', category: '上古传承', name: '天道重塑', quality: '珍稀', ruleText: '免费重塑任意一次已解锁进化', sourceLine: 18585 },
  { id: 'opp_44', category: '上古传承', name: '混元归一', quality: '旷世', ruleText: '免费重塑一张卡牌的全部进化', sourceLine: 18586 },
  { id: 'opp_45', category: '上古传承', name: '大道馈赠', quality: '寻常', ruleText: '获得2点道源', sourceLine: 18587 },
  { id: 'opp_46', category: '上古传承', name: '天道遗藏', quality: '旷世', ruleText: '获得5点道源', sourceLine: 18588 },

  // ============ 4. 修行奇遇 (12) ============
  { id: 'opp_47', category: '修行奇遇', name: '古修洞府', quality: '珍稀', ruleText: '进入事件：可挑战守护者赢取无名古卷（无候选则大道馈赠）', sourceLine: 18606 },
  { id: 'opp_48', category: '修行奇遇', name: '云游仙人', quality: '珍稀', ruleText: '进入事件：接受指点获灵气灌体，或挑战试炼赢万法无拘', sourceLine: 18607 },
  { id: 'opp_49', category: '修行奇遇', name: '故人重逢', quality: '寻常', ruleText: '进入事件：与故人再次论道，胜后获天心莲', sourceLine: 18608 },
  { id: 'opp_50', category: '修行奇遇', name: '宿敌寻仇', quality: '珍稀', ruleText: '进入事件：可接受生死斗法，胜后获紫气东来', sourceLine: 18609 },
  { id: 'opp_51', category: '修行奇遇', name: '灵兽认主', quality: '珍稀', ruleText: '进入事件：接受灵兽助战获生机无尽', sourceLine: 18610 },
  { id: 'opp_52', category: '修行奇遇', name: '虚空裂隙', quality: '珍稀', ruleText: '进入事件：探索裂隙激战精英，胜后获五行混沌', sourceLine: 18611 },
  { id: 'opp_53', category: '修行奇遇', name: '梦入太虚', quality: '珍稀', ruleText: '进入事件：体验仙法获仙人附体', sourceLine: 18612 },
  { id: 'opp_54', category: '修行奇遇', name: '天外飞仙', quality: '珍稀', ruleText: '进入事件：安全切磋高人，胜后获造化玉露', sourceLine: 18613 },
  { id: 'opp_55', category: '修行奇遇', name: '心魔来袭', quality: '珍稀', ruleText: '进入事件：直面克制当前功法的心魔，胜后获天心莲', sourceLine: 18614 },
  { id: 'opp_56', category: '修行奇遇', name: '天骄盛会', quality: '旷世', ruleText: '进入事件：连战三名天骄（安全），全胜获九转金丹', sourceLine: 18615 },
  { id: 'opp_57', category: '修行奇遇', name: '古战场遗迹', quality: '珍稀', ruleText: '进入事件：以临时切换配置挑战精英，胜后获造化玉露', sourceLine: 18616 },
  { id: 'opp_58', category: '修行奇遇', name: '生死问道', quality: '旷世', ruleText: '进入事件：致死绝世战，胜后获天道重塑（无可重修则大道馈赠）', sourceLine: 18617 },

  // ============ 5. 逆命机缘 (7) ============
  { id: 'opp_59', category: '逆命机缘', name: '回天一念', quality: '灵妙', ruleText: '即将战败时增加1次出招', duration: -1, sourceLine: 18635 },
  { id: 'opp_60', category: '逆命机缘', name: '向死而生', quality: '珍稀', ruleText: '即将战败时增加2次出招并刷新手牌', duration: -1, sourceLine: 18636 },
  { id: 'opp_61', category: '逆命机缘', name: '金蝉脱壳', quality: '珍稀', ruleText: '免除一次死亡惩罚及轮回', duration: -1, sourceLine: 18637 },
  { id: 'opp_62', category: '逆命机缘', name: '替死神符', quality: '旷世', ruleText: '死亡后无损脱离斗法', duration: -1, sourceLine: 18638 },
  { id: 'opp_63', category: '逆命机缘', name: '逆转乾坤', quality: '旷世', ruleText: '战败前重置本场战斗一次', duration: -1, sourceLine: 18639 },
  { id: 'opp_64', category: '逆命机缘', name: '天命不绝', quality: '天命', ruleText: '死亡无修为损失，可参加特殊轮回', duration: -1, sourceLine: 18640 },
  { id: 'opp_65', category: '逆命机缘', name: '涅槃重生', quality: '天命', ruleText: '增加2次出招、灵力全满、解除普通负面状态', duration: -1, sourceLine: 18641 },

  // ============ 6. 天命奇缘 (10) ============
  { id: 'opp_66', category: '天命奇缘', name: '万法皆通', quality: '天命', ruleText: '接下来3场，已解锁进化层的三个数值型选项均生效；互斥规则仅原选项生效', duration: 3 },
  { id: 'opp_67', category: '天命奇缘', name: '天道垂青', quality: '天命', ruleText: '接下来3场首次出招最终伤害×2', duration: 3 },
  { id: 'opp_68', category: '天命奇缘', name: '星河入梦', quality: '天命', ruleText: '接下来3场开局灵力100', duration: 3 },
  { id: 'opp_69', category: '天命奇缘', name: '大道留名', quality: '天命', ruleText: '解锁永久纪念称号「大道留名」（无战斗属性）', cosmeticType: 'title', cosmeticId: '大道留名' },
  { id: 'opp_70', category: '天命奇缘', name: '紫霄仙光', quality: '天命', ruleText: '解锁「紫霄仙光」专属出招特效（无战斗属性）', cosmeticType: 'effect', cosmeticId: '紫霄仙光' },
  { id: 'opp_71', category: '天命奇缘', name: '万象归藏', quality: '天命', ruleText: '从已开放未拥有普通辅助牌中任选一张' },
  { id: 'opp_72', category: '天命奇缘', name: '一念通玄', quality: '天命', ruleText: '免费重修一张已拥有卡牌全部已解锁进化' },
  { id: 'opp_73', category: '天命奇缘', name: '天地同契', quality: '天命', ruleText: '接下来3场普通五行共鸣增量×2', duration: 3 },
  { id: 'opp_74', category: '天命奇缘', name: '岁月赠礼', quality: '天命', ruleText: '接下来3场首次正常出招不消耗次数（计入普通额外次数上限）', duration: 3 },
  { id: 'opp_75', category: '天命奇缘', name: '仙缘照影', quality: '天命', ruleText: '解锁「仙缘照影」专属卡背（无战斗属性）', cosmeticType: 'cardBack', cosmeticId: '仙缘照影' },
]

export const OPPORTUNITY_BY_NAME: Record<string, OpportunityStaticDef> = Object.fromEntries(
  OPPORTUNITIES_75.map(o => [o.name, o]),
)

export const OPPORTUNITY_BY_ID: Record<string, OpportunityStaticDef> = Object.fromEntries(
  OPPORTUNITIES_75.map(o => [o.id, o]),
)

// All 12 Event Branches verbatim from V4规范包/06-结构化数据/event-branches.json
export const EVENT_BRANCHES_12: readonly EventBranchDef[] = [
  {
    name: '古修洞府',
    intro: '山间云雾散去，一座尘封千年的古修洞府显现，石门前灵阵守护森严。',
    choices: [
      { label: '接受守护者挑战', resultText: '安全精英战；胜利获得无名古卷（无候选则大道馈赠）', kind: 'battle', isLethal: false, battleQuality: '精英', rewardOppName: '无名古卷', fallbackOppName: '大道馈赠' },
      { label: '离开', resultText: '安然离去，无收益', kind: 'leave' },
    ],
  },
  {
    name: '云游仙人',
    intro: '松下青石，一位云游散仙含笑望来，似有意点拨一二。',
    choices: [
      { label: '接受指点', resultText: '获得天地造化「灵气灌体」', kind: 'grant_opp', rewardOppName: '灵气灌体' },
      { label: '接受试炼', resultText: '安全天骄战；胜利获得大道法则「万法无拘」', kind: 'battle', isLethal: false, battleQuality: '天骄', rewardOppName: '万法无拘' },
    ],
  },
  {
    name: '故人重逢',
    intro: '道途偶遇旧识，对方境界精进，邀你以法相会。',
    choices: [
      { label: '再次论道', resultText: '安全普通战；胜利获得天地造化「天心莲」', kind: 'battle', isLethal: false, battleQuality: '普通', rewardOppName: '天心莲' },
      { label: '告别', resultText: '拱手辞别，无收益', kind: 'leave' },
    ],
  },
  {
    name: '宿敌寻仇',
    intro: '杀机骤临！宿敌拦路约战生死斗法，战败将坠入轮回。',
    choices: [
      { label: '接受生死斗法', resultText: '致死精英战；胜利获得天地造化「紫气东来」', kind: 'battle', isLethal: true, battleQuality: '精英', rewardOppName: '紫气东来' },
      { label: '拒绝', resultText: '避其锋芒，无收益', kind: 'leave' },
    ],
  },
  {
    name: '灵兽认主',
    intro: '一只灵气盎然的瑞兽驻足身前，愿暂借灵力同行数战。',
    choices: [
      { label: '接受灵兽助战', resultText: '获得天地造化「生机无尽」', kind: 'grant_opp', rewardOppName: '生机无尽' },
      { label: '放归', resultText: '任其归山，无收益', kind: 'leave' },
    ],
  },
  {
    name: '虚空裂隙',
    intro: '虚空骤然撕裂，法则紊乱之处隐有奇异灵光。',
    choices: [
      { label: '进入裂隙', resultText: '安全精英战；胜利获得大道法则「五行混沌」', kind: 'battle', isLethal: false, battleQuality: '精英', rewardOppName: '五行混沌' },
      { label: '离开', resultText: '远离裂隙，无收益', kind: 'leave' },
    ],
  },
  {
    name: '梦入太虚',
    intro: '神念恍惚间入太虚幻境，一缕仙人道韵垂落识海。',
    choices: [
      { label: '体验仙法', resultText: '获得大道法则「仙人附体」', kind: 'grant_opp', rewardOppName: '仙人附体' },
      { label: '醒来', resultText: '守心自醒，无收益', kind: 'leave' },
    ],
  },
  {
    name: '天外飞仙',
    intro: '云端剑光如虹，一位高阶修士路过，愿赐你一场无伤切磋。',
    choices: [
      { label: '请教仙人', resultText: '安全天骄战；胜利获得天地造化「造化玉露」', kind: 'battle', isLethal: false, battleQuality: '天骄', rewardOppName: '造化玉露' },
      { label: '告辞', resultText: '拱手行礼离去，无收益', kind: 'leave' },
    ],
  },
  {
    name: '心魔来袭',
    intro: '静坐之际灵台生波，一道专克当前功法的心魔幻影浮现。',
    choices: [
      { label: '直面心魔', resultText: '安全精英战（克制当前功法特性）；胜利获得「天心莲」', kind: 'battle', isLethal: false, battleQuality: '精英', counterManual: true, rewardOppName: '天心莲' },
      { label: '静心离开', resultText: '敛神定心，无收益', kind: 'leave' },
    ],
  },
  {
    name: '天骄盛会',
    intro: '各方天骄云集论道台，连胜三阵者可得旷世灵丹。',
    choices: [
      { label: '参加盛会', resultText: '连续3场安全天骄战（关间可换配置）；全胜获得「九转金丹」', kind: 'battle', isLethal: false, battleQuality: '天骄', battleCount: 3, rewardOppName: '九转金丹' },
      { label: '退出', resultText: '旁观片刻后离去，无收益', kind: 'leave' },
    ],
  },
  {
    name: '古战场遗迹',
    intro: '残碑断剑间古法回响，须暂借他道功法印证此战（不改永久预设）。',
    choices: [
      { label: '体验古法', resultText: '安全精英战（临时切换合法配置）；胜利获得「造化玉露」', kind: 'battle', isLethal: false, battleQuality: '精英', tempSwitchPreset: true, rewardOppName: '造化玉露' },
      { label: '离开', resultText: '辞别古迹，无收益', kind: 'leave' },
    ],
  },
  {
    name: '生死问道',
    intro: '一名绝世强者立于绝峰之上，邀你以性命相搏，问道重塑之机。',
    choices: [
      { label: '接受挑战', resultText: '致死绝世战；胜利获得「天道重塑」（无可重修则大道馈赠）', kind: 'battle', isLethal: true, battleQuality: '绝世', rewardOppName: '天道重塑', fallbackOppName: '大道馈赠' },
      { label: '拒绝', resultText: '审时度势退去，无收益', kind: 'leave' },
    ],
  },
]

export const EVENT_BRANCH_BY_NAME: Record<string, EventBranchDef> = Object.fromEntries(
  EVENT_BRANCHES_12.map(e => [e.name, e]),
)
