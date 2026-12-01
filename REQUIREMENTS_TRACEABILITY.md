# 《万法归一》V4 需求追踪矩阵（REQUIREMENTS_TRACEABILITY.md）

状态说明：`NOT_STARTED` 未实现 | `PARTIAL` 部分实现 | `NON_COMPLIANT` 旧代码不符合V4规范 | `IMPLEMENTED` 已实现 | `VERIFIED` 已测试验证 | `BLOCKED` 阻塞

## 1. 核心战斗引擎（STAGE 1）

| 需求ID | 需求描述 | 设计依据 | 现有代码状态 | 目标代码位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|---|
| CBT-01 | 确定性随机种子与可回放事件日志 | 战斗与平衡.md; 验收用例 B01 | PARTIAL（旧引擎） | `src/engine/rng.ts`, `src/engine/combat.ts` | `tests/combat-engine.test.ts` | NOT_STARTED |
| CBT-02 | `P×M×R×F×(1-D)` 10阶段结算与5类F乘区 | 原文-成长与战斗 L15800/L22000/L22680 | NON_COMPLIANT（旧无F5区） | `src/engine/combat.ts` | `tests/combat-engine.test.ts` | NOT_STARTED |
| CBT-03 | 五行相生相克、同源/相生共鸣、不重复计数 | 战斗与平衡.md | NON_COMPLIANT（旧公式不同） | `src/engine/elements.ts` | `tests/elements.test.ts` | NOT_STARTED |
| CBT-04 | 无弃牌、出招刷新手牌、手牌≤10、出牌≤8、多牌威力分摊 | 总体与成长.md; 原文 L22620 | NON_COMPLIANT（旧含弃牌） | `src/engine/combat.ts` | `tests/combat-engine.test.ts` | NOT_STARTED |
| CBT-05 | 灵力0-100、普攻+25、金丹解锁5本命神通、最低阈值50 | V4裁决; 战斗与平衡.md | NON_COMPLIANT | `src/engine/combat.ts` | `tests/combat-engine.test.ts` | NOT_STARTED |
| CBT-06 | 卡牌侵蚀、净化、确定性数值抵抗、反噬不累计 | V4裁决; 原文 L21008 | NON_COMPLIANT | `src/engine/combat.ts` | `tests/combat-engine.test.ts` | NOT_STARTED |
| CBT-07 | 减伤≤90%、穿透、护盾、单击上限、追击（不耗次数/不充能/敌死停止） | 战斗与平衡.md; 验收用例 B02/B04 | NON_COMPLIANT | `src/engine/combat.ts` | `tests/combat-engine.test.ts` | NOT_STARTED |
| CBT-08 | 防递归复制、同来源同阶段一次、快照转换、主动代价不可保底抵消 | 原文 L21950; 验收用例 B02 | NOT_STARTED | `src/engine/combat.ts` | `tests/combat-engine.test.ts` | NOT_STARTED |

## 2. 48张卡牌与720项进化能力（STAGE 2）

| 需求ID | 需求描述 | 设计依据 | 现有代码状态 | 目标代码位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|---|
| CRD-01 | 5大主功法（独剑/万法/九转/天工/天魔）基础规则与75项进化 | cards.json `card_01..05`; V4裁决 | NON_COMPLIANT（旧30+功法） | `src/data/cards.ts`, `src/engine/evolution-handlers.ts` | `tests/evolutions-720.test.ts` | NOT_STARTED |
| CRD-02 | 5件装备（剑/刀/枪/幡/印）+体修以身为器与75项进化 | cards.json `card_06..10` | NON_COMPLIANT | `src/data/cards.ts`, `src/engine/evolution-handlers.ts` | `tests/evolutions-720.test.ts` | NOT_STARTED |
| CRD-03 | 3种招式（破军/惊鸿/归元）品阶改名与45项进化 | cards.json `card_11..13` | NON_COMPLIANT | `src/data/cards.ts`, `src/engine/evolution-handlers.ts` | `tests/evolutions-720.test.ts` | NOT_STARTED |
| CRD-04 | 5件法宝（聚灵葫芦/乾坤镜/镇天塔/造化鼎/光阴轮）主动能力与75项进化 | cards.json `card_14..18`; V4裁决 | NON_COMPLIANT | `src/data/cards.ts`, `src/engine/evolution-handlers.ts` | `tests/evolutions-720.test.ts` | NOT_STARTED |
| CRD-05 | 25张普通五行辅助牌与375项进化 | cards.json `card_19..43` | NON_COMPLIANT | `src/data/cards.ts`, `src/engine/evolution-handlers.ts` | `tests/evolutions-720.test.ts` | NOT_STARTED |
| CRD-06 | 5张稀有属性辅助牌（劫雷/御风/太阴/纯阳/岁月）与75项进化 | cards.json `card_44..48` | NON_COMPLIANT | `src/data/cards.ts`, `src/engine/evolution-handlers.ts` | `tests/evolutions-720.test.ts` | NOT_STARTED |
| CRD-07 | 720节点+48基础可执行映射清单（零空操作） | V4基准与冲突裁决.md | NOT_STARTED | `src/data/effect-manifest.json` | `tests/data-integrity.test.ts`, `tests/evolutions-720.test.ts` | NOT_STARTED |
| CRD-08 | 卡牌Lv1-70、7品阶、参悟、突破、独立三选一、重修、追赶经验、本命灵牌/法宝、牌池12-30 | 总体与成长.md; 验收用例 G01 | NON_COMPLIANT | `src/engine/progression.ts` | `tests/progression.test.ts` | NOT_STARTED |

## 3. 完整游戏系统与存档（STAGE 3）

| 需求ID | 需求描述 | 设计依据 | 现有代码状态 | 目标代码位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|---|
| SYS-01 | 9大境界×9层（81层）、修为公式、溢出继承、人物基础P、9大试炼 | 总体与成长.md; 原文 L15107 | NON_COMPLIANT | `src/engine/progression.ts` | `tests/progression.test.ts` | NOT_STARTED |
| SYS-02 | 44种敌人模板、20种敌人特性、5资质固定倍率、三择敌与特殊相遇 | enemies.json; enemy-traits.json | NON_COMPLIANT | `src/data/enemies.ts`, `src/engine/progression.ts` | `tests/enemies-traits.test.ts` | NOT_STARTED |
| SYS-03 | 75项天道机缘、6大类槽位限制、品质概率、30胜旷世保底、持久化三选一 | opportunities.json; V3补充设计 | NON_COMPLIANT | `src/data/opportunities.ts`, `src/engine/progression.ts` | `tests/opportunities-events.test.ts` | NOT_STARTED |
| SYS-04 | 12项修行奇遇双分支、风险确认、防嵌套刷取、事务幂等 | event-branches.json; V3补充设计 | NOT_STARTED | `src/engine/progression.ts` | `tests/opportunities-events.test.ts` | NOT_STARTED |
| SYS-05 | 生死斗法、护命优先级、三世轮回三关与V4惩罚规则（40%例/大境保护） | V4裁决; 验收用例 G03 | NOT_STARTED | `src/engine/progression.ts` | `tests/reincarnation.test.ts` | NOT_STARTED |
| SYS-06 | 九重天劫三连战（肉身/万法/大道）与渡劫飞升 | 敌人机缘轮回.md | NOT_STARTED | `src/engine/progression.ts` | `tests/ascension-endless.test.ts` | NOT_STARTED |
| SYS-07 | 无尽问道（每层×1.04、每10层试炼、大道等级、5功法独立纪录、安全无惩罚） | 原文 L15678/L22300; 验收用例 G04 | NOT_STARTED | `src/engine/progression.ts` | `tests/ascension-endless.test.ts` | NOT_STARTED |
| SYS-08 | 五套自由命名预设（共享养成、无派系加成）、灵石/道源双货币 | 原文-UI与存档.md; 验收用例 UI05 | NOT_STARTED | `src/engine/progression.ts` | `tests/progression.test.ts` | NOT_STARTED |
| SYS-09 | 道录（历程/战绩/收集/故人宿敌/轮回/成就称号）与8项隐藏事件 | 原文-敌人机缘轮回 L18800 | PARTIAL（旧版） | `src/engine/progression.ts`, `src/data/achievements.ts` | `tests/progression.test.ts` | NOT_STARTED |
| SYS-10 | IndexedDB 3槽位+5自动备份+JSON校验导入导出+防刷新重抽/双标签幂等+保留旧档 | 技术与存档.md; 验收用例 S01/S02/S03 | PARTIAL（旧V9） | `src/engine/storage.ts` | `tests/storage-v4.test.ts` | NOT_STARTED |

## 4. UI、美术、动画与音效（STAGE 4）

| 需求ID | 需求描述 | 设计依据 | 现有代码状态 | 目标代码位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|---|
| UI-01 | 暗金仙侠Token、手机竖屏优先、桌面≤480px、右上56×56禁交互、无横溢 | 强制工程验收规范.md; UI01 | NON_COMPLIANT | `src/styles/v4-tokens.css`, `src/styles/v4-layout.css` | `tests/e2e-browser.mjs` | NOT_STARTED |
| UI-02 | 战斗页：敌立绘背景血条→固定槽→3+2手牌(7-10自适应)→操作(无血条/预计伤害/弃牌)→进 | 逐页布局与草图.md; UI01/UI02 | NON_COMPLIANT | `src/components/v4/BattleView.vue` | `tests/e2e-browser.mjs` | NOT_STARTED |
| UI-03 | 伤害结算演出（完整/快速/即时）、跳过一致、震屏粒子独立开关、尊重reduced-motion | 动画与验收.md; UI06 | PARTIAL | `src/components/v4/SettlementOverlay.vue` | `tests/e2e-browser.mjs` | NOT_STARTED |
| UI-04 | 胜利结算与三选一机缘、奇遇双分支、择敌三纵排、突破、轮回、无尽页面 | 逐页布局与草图.md | NON_COMPLIANT | `src/components/v4/*.vue` | `tests/e2e-browser.mjs` | NOT_STARTED |
| UI-05 | 纳戒（3列48卡+筛选+独立全屏单卡详情4页签）与修行（居中环绕+5预设+牌池+传承） | 强制工程验收规范.md; UI04/UI05 | NON_COMPLIANT | `src/components/v4/LibraryView.vue`, `CultivationView.vue`, `CardDetailView.vue` | `tests/e2e-browser.mjs` | NOT_STARTED |
| UI-06 | 道录（2×3六入口目录+无侧栏全屏二级页）、首页四入口、天机（声音/演出/存档/说明） | 强制工程验收规范.md; UI03 | NON_COMPLIANT | `src/components/v4/DaoRecordView.vue`, `HomeView.vue`, `TianjiView.vue` | `tests/e2e-browser.mjs` | NOT_STARTED |
| UI-07 | 独立正式美术资源（48卡图/立绘/背景/SVG图标，零Emoji、零整张草图作背景）与音效 | 全局与组件.md; 强制工程验收规范 | PARTIAL | `public/assets/`, `src/components/v4/SvgIcon.vue`, `src/sound.ts` | `tests/e2e-browser.mjs` | NOT_STARTED |

## 5. 数值平衡模拟与完整验证（STAGE 5 & 6）

| 需求ID | 需求描述 | 设计依据 | 现有代码状态 | 目标代码位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|---|
| SIM-01 | 复用正式引擎执行202.5万场平衡矩阵模拟与6策略对比 | 战斗与平衡.md; 验收用例 B05 | NON_COMPLIANT（旧脚本） | `src/sim/balance-sim.ts`, `src/sim/strategies.ts` | `BALANCE_REPORT.md` | NOT_STARTED |
| SIM-02 | 720进化收益、主线飞升速度、无尽问道推进、极端组合防递归异常测试 | 原文 L22400/L22714 | NOT_STARTED | `src/sim/special-sim.ts` | `BALANCE_REPORT.md` | NOT_STARTED |
| VER-01 | 5视口真实浏览器全页面截图、E2E完整通关（建角→飞升→无尽）与生产构建 | 动画与验收.md; 最终交付要求 | NOT_STARTED | `scripts/verify-ui.mjs`, `screenshots/` | `DELIVERY_REPORT.md` | NOT_STARTED |
