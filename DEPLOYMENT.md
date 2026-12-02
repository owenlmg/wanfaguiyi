# 本地运行与部署

使用 Node 22、npm 及锁文件。解压后在含 package.json 的目录执行：

```sh
npm ci
npm test
npm run dev
npm run build
npm run preview
```

Vite 的生产基路径为 `/xx/`。将 dist 中资源部署到静态服务的 `/xx/`，无需后端。浏览器 IndexedDB 以源隔离。部署迁移前建议通过游戏天机页面导出存档。包内 BUILD_INFO.json 记录构建对应提交及接管前已有工作区修改。
