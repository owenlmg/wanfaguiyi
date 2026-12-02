# 《万法归一》V4 需求追踪矩阵（REQUIREMENTS_TRACEABILITY.md）

最后更新：2026-12-01  
状态说明：`NOT_STARTED` 未实现 | `PARTIAL` 部分实现 | `NON_COMPLIANT` 旧代码不符合V4规范 | `IMPLEMENTED` 已实现 | `VERIFIED` 已测试验证 | `BLOCKED` 阻塞

## 1. 核心战斗引擎（STAGE 1）

| 需求ID | 需求描述 | 设计依据 | 实现位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|
| CBT-01 | 确定性随机种子与可回放事件日志 | 战斗与平衡.md; 验收用例 B01 | `src/engine/rng.ts`, `src/engine/combat.ts` | `tests/v4-combat-engine.test.ts` (B01) | **VERIFIED** |
| CBT-02 | `P×M×R×F×(1-D)` 10阶段结算与5类F乘区 | 原文-成长与战斗 L15800/L22000/L22680 | `src/engine/combat.ts`, `src/engine/strike-context.ts` | `tests/v4-combat-engine.test.ts` | **VERIFIED** |
| CBT-03 | 五行相生相克、同源/相生共鸣、不重复计数、上善若水最优解 | 战斗与平衡.md | `src/engine/elements.ts` | `tests/v4-combat-engine.test.ts` | **VERIFIED** |
| CBT-04 | 无弃牌、出招刷新手牌、手牌≤10、出牌≤8、多牌威力分摊 | 总体与成长.md; 原文 L22620 | `src/engine/combat.ts` | `tests/v4-combat-engine.test.ts` | **VERIFIED** |
| CBT-05 | 灵力0-100、普攻+25、金丹解锁5本命神通、最低阈值50 | V4裁决; 战斗与平衡.md | `src/engine/combat.ts`, `src/engine/card-helpers.ts` | `tests/v4-combat-engine.test.ts` | **VERIFIED** |
| CBT-06 | 卡牌侵蚀、净化、确定性数值抵抗、反噬不累计 | V4裁决; 原文 L21008 | `src/engine/combat.ts`, `src/engine/aux-effects.ts` | `tests/v4-combat-engine.test.ts` | **VERIFIED** |
| CBT-07 | 减伤≤90%、穿透、护盾、单击上限、追击（不耗次数/不充能/敌死停止） | 战斗与平衡.md; 验收用例 B02/B04 | `src/engine/combat.ts` | `tests/v4-combat-engine.test.ts` (B02/B04) | **VERIFIED** |
| CBT-08 | 防递归复制、同来源同阶段一次、快照转换、主动代价不可保底抵消 | 原文 L21950; 验收用例 B02/B03 | `src/engine/combat.ts`, `src/engine/fixed-effects.ts`, `src/engine/aux-effects.ts` | `tests/v4-combat-engine.test.ts` (B02/B03) | **VERIFIED** |

## 2. 48张卡牌与720项进化能力（STAGE 2）

| 需求ID | 需求描述 | 设计依据 | 实现位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|
| CRD-01 | 5大主功法（独剑/万法/九转/天工/天魔）基础规则与75项进化 | cards.json `card_01..05`; V4裁决 | `src/data/cards.ts`, `src/engine/fixed-effects.ts`, `src/engine/combat.ts` | `tests/v4-evolutions-720.test.ts` | **VERIFIED** |
| CRD-02 | 5件装备（剑/刀/枪/幡/印）+体修以身为器与75项进化 | cards.json `card_06..10` | `src/data/cards.ts`, `src/engine/fixed-effects.ts` | `tests/v4-evolutions-720.test.ts` | **VERIFIED** |
| CRD-03 | 3种招式（破军/惊鸿/归元）品阶改名与45项进化 | cards.json `card_11..13` | `src/data/cards.ts`, `src/engine/fixed-effects.ts` | `tests/v4-evolutions-720.test.ts` | **VERIFIED** |
| CRD-04 | 5件法宝（聚灵葫芦/乾坤镜/镇天塔/造化鼎/光阴轮）主动能力与75项进化 | cards.json `card_14..18`; V4裁决 | `src/data/cards.ts`, `src/engine/combat.ts`, `src/engine/fixed-effects.ts`, `src/engine/progression.ts` | `tests/v4-evolutions-720.test.ts`, `tests/v4-combat-engine.test.ts` | **VERIFIED** |
| CRD-05 | 25张普通五行辅助牌与375项进化 | cards.json `card_19..43` | `src/data/cards.ts`, `src/engine/aux-effects.ts` | `tests/v4-evolutions-720.test.ts` | **VERIFIED** |
| CRD-06 | 5张稀有属性辅助牌（劫雷/御风/太阴/纯阳/岁月）与75项进化 | cards.json `card_44..48` | `src/data/cards.ts`, `src/engine/aux-effects.ts`, `src/engine/combat.ts` | `tests/v4-evolutions-720.test.ts` | **VERIFIED** |
| CRD-07 | 720节点+48基础可执行映射清单（768/768 MAPPED，零空操作） | V4基准与冲突裁决.md | `src/data/effect-manifest.json`, `scripts/generate-effect-manifest.mjs` | `tests/v4-data-integrity.test.ts`, `tests/v4-evolutions-720.test.ts` | **VERIFIED** |
| CRD-08 | 卡牌Lv1-70、7品阶、参悟、突破、独立三选一、重修、追赶经验、本命灵牌/法宝、牌池12-30 | 总体与成长.md; 验收用例 G01 | `src/engine/progression.ts`, `src/engine/card-helpers.ts` | `tests/v4-progression-storage.test.ts` (G01) | **VERIFIED** |

## 3. 完整游戏系统与存档（STAGE 3）

| 需求ID | 需求描述 | 设计依据 | 实现位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|
| SYS-01 | 9大境界×9层（81层）、修为公式、溢出继承、人物基础P、9大试炼 | 总体与成长.md; 原文 L15107 | `src/engine/progression.ts`, `src/data/enemies.ts` | `tests/v4-progression-storage.test.ts` | **VERIFIED** |
| SYS-02 | 44种敌人模板、20种敌人特性、5资质固定倍率、三择敌与特殊相遇 | enemies.json; enemy-traits.json | `src/data/enemies.ts`, `src/engine/progression.ts` | `tests/v4-data-integrity.test.ts`, `tests/v4-combat-engine.test.ts` | **VERIFIED** |
| SYS-03 | 75项天道机缘、6大类槽位限制、品质概率、30胜旷世保底、持久化三选一 | opportunities.json; V3补充设计 | `src/data/opportunities.ts`, `src/engine/progression.ts` | `tests/v4-progression-storage.test.ts` (G02/S01) | **VERIFIED** |
| SYS-04 | 12项修行奇遇双分支、风险确认、防嵌套刷取、事务幂等 | event-branches.json; V3补充设计 | `src/data/opportunities.ts`, `src/engine/progression.ts` | `tests/v4-progression-storage.test.ts` (G02) | **VERIFIED** |
| SYS-05 | 生死斗法、护命优先级、三世轮回三关与V4惩罚规则（40%例/大境保护） | V4裁决; 验收用例 G03 | `src/engine/progression.ts` | `tests/v4-progression-storage.test.ts` (G03) | **VERIFIED** |
| SYS-06 | 九重天劫三连战（肉身/万法/大道）与渡劫飞升 | 敌人机缘轮回.md | `src/engine/progression.ts` | `tests/v4-progression-storage.test.ts` (G04) | **VERIFIED** |
| SYS-07 | 无尽问道（每层×1.04、每10层试炼、大道等级、5功法独立纪录、安全无惩罚） | 原文 L15678/L22300; 验收用例 G04 | `src/engine/progression.ts`, `src/data/enemies.ts` | `tests/v4-progression-storage.test.ts` (G04) | **VERIFIED** |
| SYS-08 | 五套自由命名预设（共享养成、无派系加成）、灵石/道源双货币 | 原文-UI与存档.md; 验收用例 UI05 | `src/engine/progression.ts`, `src/components/v4/CultivationView.vue` | `tests/v4-progression-storage.test.ts`, `scripts/verify-ui-e2e.mjs` | **VERIFIED** |
| SYS-09 | 道录（历程/战绩/收集/故人宿敌/轮回/成就称号）与8项隐藏事件 | 原文-敌人机缘轮回 L18800 | `src/data/achievements.ts`, `src/engine/progression.ts`, `src/components/v4/DaoRecordView.vue` | `tests/v4-data-integrity.test.ts`, `scripts/verify-ui-e2e.mjs` | **VERIFIED** |
| SYS-10 | IndexedDB `wanfa-guiyi-v4` 3槽位+5自动备份+JSON校验导入导出+防刷新重抽+保留旧V9档 | 技术与存档.md; 验收用例 S01/S02/S03 | `src/engine/storage.ts`, `src/components/v4/TianjiView.vue` | `tests/v4-progression-storage.test.ts` (S01-S03), `scripts/verify-ui-e2e.mjs` | **VERIFIED** |

## 4. UI、美术、动画与音效（STAGE 4）

| 需求ID | 需求描述 | 设计依据 | 实现位置 | 测试用例 | 当前状态 |
|---|---|---|---|---|---|
| UI-01 | 暗金仙侠Token、手机竖屏优先、桌面≤480px、右上56×56禁交互、无横溢 | 强制工程验收规范.md; UI01 | `src/styles/v4-theme.css`, `src/App.vue` | `scripts/verify-ui-e2e.mjs` (6视口 25次审查 0违规) | **VERIFIED** |
| UI-02 | 战斗页：敌立绘背景血条→固定槽→3+2手牌(7-10自适应)→操作(无血条/预计伤害/弃牌)→进度 | 逐页布局与草图.md; UI01/UI02 | `src/components/v4/BattleView.vue`, `src/components/v4/CardTile.vue` | `scripts/verify-ui-e2e.mjs`, `screenshots/battle-*.png` | **VERIFIED** |
| UI-03 | 伤害结算演出（完整/快速/即时）、跳过一致、震屏粒子独立开关、尊重reduced-motion | 动画与验收.md; UI06 | `src/components/v4/SettlementOverlay.vue` | `scripts/verify-ui-e2e.mjs`, `screenshots/settlement-390x844.png` | **VERIFIED** |
| UI-04 | 胜利结算与三选一机缘、奇遇双分支、择敌三纵排、突破、轮回、无尽页面 | 逐页布局与草图.md | `src/components/v4/{VictoryReward,EventAndPickerModal,EnemySelect,Breakthrough,Reincarnation,Endless}View.vue` | `scripts/verify-ui-e2e.mjs`, `screenshots/*.png` | **VERIFIED** |
| UI-05 | 纳戒（3列48卡+筛选+独立全屏单卡详情4页签无分解）与修行（居中环绕+5预设+牌池+传承） | 强制工程验收规范.md; UI04/UI05 | `src/components/v4/{Library,Cultivation,CardDetail}View.vue` | `scripts/verify-ui-e2e.mjs`, `screenshots/{library,cultivation,card-detail}-390x844.png` | **VERIFIED** |
| UI-06 | 道录（2×3六入口目录+无侧栏全屏二级页）、首页四入口、天机（无自动下一波） | 强制工程验收规范.md; UI03 | `src/components/v4/{DaoRecord,Home,Tianji}View.vue` | `scripts/verify-ui-e2e.mjs`, `screenshots/{dao-record,home,tianji}-390x844.png` | **VERIFIED** |
| UI-07 | 独立正式美术资源（4定制场景原画+48卡图+8敌立绘+矢量SVG，零Emoji）与WebAudio音效 | 全局与组件.md; 强制工程验收规范 | `public/assets/`, `public/cards/`, `public/art/`, `src/components/v4/SvgIcon.vue`, `src/sound.ts` | `tests/v4-data-integrity.test.ts` (D02), `scripts/verify-ui-e2e.mjs` (0断图/0Emoji) | **VERIFIED** |

## 5. 数值平衡模拟与完整验证（STAGE 5 & 6）

| 需求ID | 需求描述 | 设计依据 | 实现位置 | 测试用例 / 证据 | 当前状态 |
|---|---|---|---|---|---|
| SIM-01 | 复用正式引擎执行202.5万场平衡矩阵模拟与6策略对比 | 战斗与平衡.md; 验收用例 B05 | `src/sim/{strategies,balance-worker,balance-sim}.ts` | `reports/v4-balance-sim.json` (2,025,000场), `BALANCE_REPORT.md` | **VERIFIED** |
| SIM-02 | 720进化收益、主线飞升速度、无尽问道推进、10组极端组合防递归异常测试 | 原文 L22400/L22714 | `src/sim/special-sim.ts` | `reports/v4-special-sim.json`, `BALANCE_REPORT.md` | **VERIFIED** |
| VER-01 | 6视口真实浏览器全页面截图、E2E完整验证、17项自动化测试与正式生产构建 | 动画与验收.md; 最终交付要求 | `scripts/verify-ui-e2e.mjs`, `screenshots/`, `dist/` | `reports/v4-ui-e2e.json`, `DELIVERY_REPORT.md` | **VERIFIED** |

## 接管复核索引

以 [逐项历史验收矩阵](acceptance-reports/ACCEPTANCE_MATRIX.md) 的 1051 行作为逐卡、逐节点、敌人、特性、机缘及 81 层基线。历史结论归属于其原始提交，不能迁移为当前通过结论。当前项目状态和证据见 [TEST_REPORT](TEST_REPORT.md) 与 [当前已知事项](KNOWN_ISSUES.md)。

|区块|接管后状态|证据|
|---|---|---|
|存档异常、并发|已实现且验证正确（所测场景）|快速同会话队列、旧快照拒绝和坏战斗快照专项测试|
|择敌试制版业务接入|已实现，等待本轮浏览器和目视记录|组件和样式采用已确认包，候选 ID 与引擎直连|
|逐节点数值与时序|部分实现/部分验证|历史差分不能证明规则语义，待逐节点合格断言|
|完整五派正常飞升|实现错误或策略不足|重新运行主线模拟，体修未飞升，战斗量不符合门槛|
|全页视觉重制|部分实现|共享装饰、择敌、战斗与原有页面，见 UI_VISUAL_REVIEW|
