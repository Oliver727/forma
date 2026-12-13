# Forma

Forma 是个人训练管理 PWA，提供今日、训练、挑战、趋势和设置。当前版本支持真实训练登记和本地持久化。

## 本地运行

使用 Node.js 20.19 或更高的 20.x、22.13 或更高的 22.x，或 Node.js 24 以上。当前验证环境为 Node.js 26.13.0、npm 11.20.0。

```sh
npm ci
npm run dev
```

开发预览位于 http://127.0.0.1:5173/forma/ 。验证离线和应用安装时，请使用生产构建预览 http://127.0.0.1:4173/forma/ 。

```sh
npm run typecheck
npm run lint
npm run build
npm run preview
```

首次联网打开生产版并完成缓存后，可断网开始、继续和登记训练。安装入口在「设置 → 安装 Forma」。iPhone 可在 Safari 分享菜单中选择「添加到主屏幕」，Windows 11 和 Android 可从支持的浏览器安装。[Apple 使用手册](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/ios) · [MDN 浏览器安装说明](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)

## 训练与记录

- **今日**按本地星期选择计划，支持逐日调整安排和查看历史。训练、挑战和坡度走分别统计，主动休息从待完成项目中移除。
- **训练**支持编辑默认周计划和动作库、暂停和恢复会话、逐组登记左右侧、按轮交替安排超级组、控制组间休息、纠正已登记成绩。完成和跳过的计划保留当时的快照。
- **挑战**按单组登记实际量、时间和疲劳，支持计时、间隔、休息和减量。最近一组轻松完成当前目标后才提出进阶，确认后才修改目标。
- **坡度走**分常规、下肢、恢复三组默认目标，实际登记值可独立修改。
- **备份**从设置导出完整 JSON。导入时先检查格式、标识与记录关联，再由用户确认覆盖。在一个数据库事务内恢复训练、未完成会话及配置。

## 数据与部署

`src/data/defaults.ts` 只提供初始配置，`database.ts` 负责版本化 Dexie 数据库，`records.ts` 管理写入，`backup.ts` 处理 JSON 校验与恢复。原型时代的数据表结构保留为 v1 声明，正式数据库为 v2。已有主题与旧版真实记录会迁移，初始化不会创建任何训练成绩。[Dexie 版本迁移文档](https://dexie.org/docs/Version/Version.upgrade())

计划保存在 `plans` 表，力量会话和训练组分别记录，历史会话存有独立的计划与动作快照。挑战、进阶、有氧、每日安排和用户偏好各自持久化。源代码与构建产物可发布到 GitHub Pages，私人记录仅存于打开应用的浏览器。开发与生产预览端口属于不同浏览器来源，两个预览间可通过 JSON 迁移数据。

生产文件位于 `dist/`。Vite、清单和 Service Worker 都使用 `/forma/`，页面使用哈希导航。当前阶段仅在本地构建和预览。

## 浏览器验收

生产预览保持运行时，用已安装的 Chrome 和 Python Playwright 执行：

```sh
python -m pip install playwright
python tests/e2e.py
```

测试使用隔离的浏览器配置和临时备份文件，覆盖会话恢复、逐组登记、挑战进阶、旧数据迁移、备份验证、断网和触屏视口。可用 `FORMA_TEST_URL` 和 `FORMA_TEST_CHANNEL` 指定其他预览与 Chromium 浏览器渠道。

跨设备同步、Excel 导出与原生移动设备安装验证留待后续阶段。

## 品牌素材

原始素材使用内置 ImageGen 生成，应用使用 `public/icon-512.png` 及其安装尺寸变体和 `public/strength-hero.webp`。

<details>
<summary>图标与封面生成提示词</summary>

**图标**

Logo-brand asset for Forma, an independent personal strength-training app. Square full-bleed flat dark espresso #201917 field, exactly one centered bold compact uppercase F monogram made of three angular bands of vivid orange #fa6d3c, cut with clean diagonal terminals to suggest forward movement and a lifting stance. Design the glyph as an original geometric logo, simple and identifiable at 24 pixels. Keep all ink within the central 54 percent square safe area for maskable app icons. Uniform solid background to every edge, no outer border or rounding, clean hard edges, no texture or gradients, no shadows, no text other than the single abstract F, no mockups.

**封面**

Wide landscape 3:2 editorial photographic artwork for a premium strength training app. One handsome black cast-iron hex dumbbell seen from close at a slightly elevated 3/4 angle, oriented diagonal bottom left to top right, ridged central iron grip, unlettered black hexagonal heads, strong orange red rim light from the upper right that grazes the edge and reveals the material. Entire left 42 percent completely empty and naturally fading into a flat near-black dark espresso #221a18 with no horizon; object occupies right half only. Dramatic tasteful chiaroscuro, subtly textured studio surfaces, warm dark brown black backdrop, calm premium sports equipment campaign. Keep right face large with enough room around it, use thin burnt-orange highlights along hex edges. No text, no letters or numbers, no graphic line overlays, no people, no logos.

</details>
