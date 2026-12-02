# 《万法归一》已知问题与门禁追踪（KNOWN_ISSUES.md）

最后更新：2026-12-02

## 一、已关闭项（阶段 0 – 6 及 2026-12-02 验收整改已完成并验证）

| 编号 | 类别 | 描述 | 解决状态 | 验证证据 |
|---|---|---|---|---|
| KI-01 | 数据映射门禁 | 720 项进化与 48 项基础能力全部映射至可执行引擎代码 | **已关闭** | `src/data/effect-manifest.json`（768/768 `MAPPED`）；`tests/v4-evolutions-720.test.ts` 全绿 |
| KI-02 | 核心人物与试炼 | 44 敌模板、20 特性、9 境界突破试炼、九重天劫三连战与三世轮回 | **已关闭** | `src/data/enemies.ts`, `src/engine/progression.ts`, `tests/v4-progression-storage.test.ts`（G01-G04） |
| KI-03 | 数值平衡模拟与去混杂复校 | 完成 2,025,000 场核心矩阵 + 202,500 场真配对统一策略复校，五派常规档极差降至 4.29–5.04 pp，无尽极差降至 8 层，五派主线全部飞升 | **已关闭** | `reports/v4-balance-sim-paired.json`, `reports/v4-special-sim.json`, `BALANCE_REPORT.md` |
| KI-04 | 浏览器与多视口UI验收 | 全部 V4 页面构建完成并在 6 种视口（`320×568` 至 `768×1024`）实测截图，全部触控目标 ≥ 44×44px，战斗保留5栏底导航，原型图对齐完成 | **已关闭** | `scripts/verify-ui-e2e.mjs`, `reports/v4-ui-e2e.json`（25/25 审查 0 违规 / 0 小触控目标）, `screenshots/` |
| KI-07 | 无尽问道高层大道等级收益差（原 WF-006） | 经真配对参数复校后五派无尽爬塔收敛至 28–36 层（极差 8 层 ≤ 10 层） | **已关闭** | `reports/v4-special-sim.json`, `BALANCE_REPORT.md` 第五节 |
| KI-10 | 独立验收 12 项缺陷全量整改（WF-001 ~ WF-012） | 深度嵌套存档校验、重抽保底隔离、万法随心手牌指定、整卡逐阶 A/B/C 洗点、天骄盛会战间配装、平衡复校、高索引大数防溢出、44×44 与战斗底导航、天命特效/卡背消耗、多标签页乐观锁同步、1-8境天骄突破试炼单一数据源、纳戒本命筛选 | **已关闭** | `tests/v4-regression-acceptance.test.ts`（26/26 PASS）、`acceptance-tests/engine-audit.ts`（7/7 PASS）、`npm run verify:e2e`（25/25 PASS） |

## 二、当前开放/观察项（如实披露，供 GPT 独立验收复核）

| 编号 | 类别 | 描述与影响范围 | 当前处理 |
|---|---|---|---|
| KI-05 | 设计歧义保守补齐 | 原文聊天导出中 `card_19`（庚金剑气）与 `card_34`（赤炎火种）滑块静态初始公式未打印；已在 `DESIGN_DECISIONS.md` DD-03 按相邻卡梯度保守补齐（`35+3/Lv`、`0.30+0.015/Lv`），并经模拟验证表现健康。 | 保留保守实现，待 GPT 验收确认 |
| KI-06 | 自动挂机主线飞升耗时差 | 在 `special-sim.ts` 的保守纯安全挂机 AI 中，全部 5 派系均已独立完成 1→9 境渡劫飞升（`card_05` 869 场、`card_02` 991 场、`card_01` 1,285 场、`card_04` 3,045 场、`card_03` 3,113 场），体/器修在纯安全挂机脚本下因不主动换构筑仍偏慢。 | 如实记录于 `BALANCE_REPORT.md`，不擅自修改既定修为公式 |
| KI-08 | 旧版原型遗留文件 | 仓库历史提交中遗留的旧版 `src/game/`、`src/components/`（非 `v4/`）及旧 `tests/` 测试文件保留在仓库内未被 V4 主入口引用；V4 正式应用仅加载 `src/main.ts` → `src/App.vue` → `src/engine/` + `src/data/` + `src/components/v4/`，且 IndexedDB 数据库隔离为 `wanfa-guiyi-v4` 绝不破坏旧 V9 存档。 | 已隔离，`npm test` 与 `npm run build` 均聚焦并验证 V4 完整代码 |
| KI-09 | 前端单包体积提示 | Vite 生产构建 `dist/assets/index-*.js` 约 838 KB（gzip 173 KB），主要包含 768 项 `effect-manifest.json` 与全部 48 卡/720 进化完整文本；功能与加载性能正常，可按需在后续做路由分包。 | 非阻塞优化项 |
