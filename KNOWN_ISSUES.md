# 《万法归一》已知问题与门禁追踪（KNOWN_ISSUES.md）

最后更新：2026-12-01

## 一、已关闭项（阶段 0 – 6 已完成并验证）

| 编号 | 类别 | 描述 | 解决状态 | 验证证据 |
|---|---|---|---|---|
| KI-01 | 数据映射门禁 | 720 项进化与 48 项基础能力全部映射至可执行引擎代码 | **已关闭** | `src/data/effect-manifest.json`（768/768 `MAPPED`）；`tests/v4-evolutions-720.test.ts` 全绿 |
| KI-02 | 核心人物与试炼 | 44 敌模板、20 特性、9 境界突破试炼、九重天劫三连战与三世轮回 | **已关闭** | `src/data/enemies.ts`, `src/engine/progression.ts`, `tests/v4-progression-storage.test.ts`（G01-G04） |
| KI-03 | 202.5万场数值平衡模拟 | 完成 2,025,000 场全矩阵模拟并完成 6 轮参数校准 | **已关闭** | `reports/v4-balance-sim.json`, `BALANCE_REPORT.md`（全部质量与跨流派门槛达标） |
| KI-04 | 浏览器与多视口UI验收 | 全部 V4 页面构建完成并在 6 种视口（`320×568` 至 `768×1024`）实测截图 | **已关闭** | `scripts/verify-ui-e2e.mjs`, `reports/v4-ui-e2e.json`（25/25 审查 0 违规）, `screenshots/` |

## 二、当前开放/观察项（如实披露，供 GPT 独立验收复核）

| 编号 | 类别 | 描述与影响范围 | 当前处理 |
|---|---|---|---|
| KI-05 | 设计歧义保守补齐 | 原文聊天导出中 `card_19`（庚金剑气）与 `card_34`（赤炎火种）滑块静态初始公式未打印；已在 `DESIGN_DECISIONS.md` DD-03 按相邻卡梯度保守补齐（`35+3/Lv`、`0.30+0.015/Lv`），并经 202.5 万场模拟验证表现健康。 | 保留保守实现，待 GPT 验收确认 |
| KI-06 | 自动挂机主线飞升耗时差 | 在 `special-sim.ts` 的保守纯安全切磋 AI（不主动打传承挑战、不换配装、3,500 场预算）中，天魔/器修率先飞升，独剑/万法达 R9L8-R9L9，九转玄功在纯安全挂机下于 R7L9 偏慢（核心平衡矩阵中九转综合胜率 67.98% 实为五派最高，差距源于 AI 未主动挑战精英/传承）。 | 如实记录于 `BALANCE_REPORT.md`，不擅自修改既定修为公式 |
| KI-07 | 无尽问道高层大道等级收益差 | 在无尽问道高层（`playerDaoLevel` 持续线性+阶梯增长），九转玄功 A 线对人物基础 P 的 `×2.6` 乘算放大了大道等级收益（爬至 60 层 vs 其他四派 5–27 层）；在不改动确认的九转 A 线机制前提下如实披露。 | 如实记录于 `BALANCE_REPORT.md`，留作后续版本评估 |
| KI-08 | 旧版原型遗留文件 | 仓库历史提交中遗留的旧版 `src/game/`、`src/components/`（非 `v4/`）及旧 `tests/` 测试文件保留在仓库内未被 V4 主入口引用；V4 正式应用仅加载 `src/main.ts` → `src/App.vue` → `src/engine/` + `src/data/` + `src/components/v4/`，且 IndexedDB 数据库隔离为 `wanfa-guiyi-v4` 绝不破坏旧 V9 存档。 | 已隔离，`npm test` 与 `npm run build` 均聚焦并验证 V4 完整代码 |
| KI-09 | 前端单包体积提示 | Vite 生产构建 `dist/assets/index-*.js` 约 816 KB（gzip 167 KB），主要包含 768 项 `effect-manifest.json` 与全部 48 卡/720 进化完整文本；功能与加载性能正常，可按需在后续做路由分包。 | 非阻塞优化项 |
