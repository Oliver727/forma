# Forma

Forma 是个人训练管理 PWA，提供今日、训练、挑战、趋势和设置。v0.4.0 优化桌面和移动端布局、训练登记、动作搜索与编辑面板。

## 本地运行

使用 Node.js 20.19 或更高的 20.x、22.13 或更高的 22.x，或 Node.js 24 以上。当前验证环境为 Node.js 26.13.0、npm 11.20.0。

```sh
npm ci
npm run dev
```

开发时打开 [本地开发预览](http://127.0.0.1:5173/forma/)。验证离线和应用安装时，打开 [生产构建预览](http://127.0.0.1:4173/forma/)。

```sh
npm run typecheck
npm run lint
npm run build
npm run preview
```

首次联网打开生产版并完成缓存后，可断网开始、继续和登记训练。安装入口在「设置 → 安装 Forma」。iPhone 可在 Safari 分享菜单中选择「添加到主屏幕」，Windows 11 和 Android 可从支持的浏览器安装。[Apple 使用手册](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/ios) · [MDN 浏览器安装说明](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)

## 训练与记录

- **今日与历史**按本地星期选择计划，支持逐日调整。周历显示今天、选中日、训练记录和恢复日。点开历史日历可查看快照和全部记录，支持更正、确认删除或撤销休息登记。今日的计划完成率只计入已设定的训练任务，自由组数挑战显示实际组数。
- **训练**可从交互式周安排打开计划，也可从训练卡直接开始。默认周计划和动作库可编辑。会话支持暂停和恢复、逐组登记左右侧及按轮交替安排超级组。每组可快捷调整次数和负重，采用计划目标下限或上次同侧重量。保存后定位下一组，结束时显示总结。组间休息可以最小化。
- **挑战**按单组登记实际量、时间和疲劳。今日和挑战页支持按目标快捷登记、撤销最近一次快捷登记和一键开始计时。建议间隔与动作减量提示适用于各自的动作。最近一组轻松达到当前目标后才提出进阶，由用户确认。挑战卡的计划目标进度从初始目标算起，范围型阶段目标以下限为完成线。历史实测达标会单独标记。
- **坡度走**分常规、下肢、恢复三组默认目标。今日分开显示计划参数和实际登记。
- **备份**从设置导出完整 JSON。导入时先检查格式、标识与记录关联，再由用户确认覆盖。在一个数据库事务内恢复训练、未完成会话及配置。
- **Excel**从设置按含首尾的日期范围导出 `.xlsx`。工作簿包含训练总览、正式力量训练、每日挑战、挑战进阶历史、坡度走和训练计划。训练计划同时保留选定日期的快照和标明来源的当前周模板。六张表均有中文表头、冻结首行、筛选、列宽及 A4 打印设置。
- **计时**使用截止或开始时间戳和已累计时长；定时刷新只更新界面。返回应用时重新读取并计算，支持刷新和重启恢复。后台声音或提醒取决于设备能力，应用不安排后台提醒。[浏览器页面生命周期](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)

## 趋势统计口径

- 日期范围包含起止两日，周统计以本地周一为起点，边界周只计入所选日期。图表的数据表与图形使用相同的实测值。
- 趋势的动作选择器支持中文、英文和肌群匹配，支持方向键、Enter、Escape 与触屏。训练组数和有氧时长使用柱状图。
- 力量有效组来自已保存的力量会话，左右侧分别计组。自重、外加负重和计时成绩独立比较。外加负重容量为登记重量乘实际次数的合计，RIR 仅统计已填写的次数组。主肌群分布按已知动作的主肌群归类，未知动作保留为「未归类」。
- 挑战阶段进度取历史实测单组最佳除以当前阶段下限。双侧挑战的单组成绩取两侧较低值，累计次数分侧展示。目标线使用当天最后一次设置，进阶日期可在变更历史中查看。
- 有氧速度、坡度和心率按实际时长加权。心率仅使用有记录的训练时长，未登记数值以空值展示。

## 数据与部署

`src/data/defaults.ts` 只提供初始配置，`database.ts` 负责版本化 Dexie 数据库，`records.ts` 管理写入，`backup.ts` 处理 JSON 校验与恢复。原型时代的数据表结构保留为 v1 声明，正式数据库为 v2。已有主题与旧版真实记录会迁移，初始化不会创建任何训练成绩。[Dexie 版本迁移文档](https://dexie.org/docs/Version/Version.upgrade())

计划保存在 `plans` 表，力量会话和训练组分别记录，历史会话存有独立的计划与动作快照。挑战、进阶、有氧、每日安排和用户偏好各自持久化。源代码与构建产物可发布到 GitHub Pages，私人记录仅存于打开应用的浏览器。开发与生产预览端口属于不同浏览器来源，两个预览间可通过 JSON 迁移数据。

生产文件位于 `dist/`。Vite、清单和 Service Worker 都使用 `/forma/`，页面使用哈希导航。当前阶段仅在本地构建和预览。

默认导出命名的 `forma-*.json` 和 `forma-*.xlsx` 已列入 Git 忽略规则。历史更正会重新计算趋势，已确认的进阶决定保留为独立历史。

## 浏览器验收

生产预览需保持运行。浏览器测试使用已安装的 Chrome、Python Playwright 和 openpyxl。

```sh
npm test
python -m pip install playwright openpyxl
python tests/e2e.py
python tests/analysis.py
python tests/audit.py
python tests/visual.py <截图输出目录>
```

测试使用隔离的浏览器配置和临时备份文件，覆盖会话恢复、逐组登记、挑战进阶、旧数据迁移、备份验证、断网和触屏视口。视觉测试覆盖 375×667、390×844、430×932、768×1024、1366×768、1920×1080 和 3840×2160，包含 3× 和 2× 高 DPI。可用 `FORMA_TEST_URL` 和 `FORMA_TEST_CHANNEL` 指定其他预览与 Chromium 浏览器渠道。

要复验跨版本 PWA 更新，将 `FORMA_PREVIOUS_DIST` 指向 v0.3.1 生产构建目录并运行 `python tests/pwa-update.py`。若使用 v0.3.0，同时设置 `FORMA_PREVIOUS_VERSION=0.3.0`。脚本使用隔离的临时站点，验证更新前后 JSON 数据等值及离线重载。v0.3.1 功能审计见 [AUDIT.md](AUDIT.md)，版本记录见 [CHANGELOG.md](CHANGELOG.md)。

跨设备同步与物理移动设备安装验证留待后续阶段。

## 品牌素材

原始素材使用内置 ImageGen 生成，应用使用 `public/icon-512.png` 及其安装尺寸变体和 `public/strength-hero.webp`。

<details>
<summary>图标与封面生成提示词</summary>

**图标**

Logo-brand asset for Forma, an independent personal strength-training app. Square full-bleed flat dark espresso #201917 field, exactly one centered bold compact uppercase F monogram made of three angular bands of vivid orange #fa6d3c, cut with clean diagonal terminals to suggest forward movement and a lifting stance. Design the glyph as an original geometric logo, simple and identifiable at 24 pixels. Keep all ink within the central 54 percent square safe area for maskable app icons. Uniform solid background to every edge, no outer border or rounding, clean hard edges, no texture or gradients, no shadows, no text other than the single abstract F, no mockups.

**封面**

Wide landscape 3:2 editorial photographic artwork for a premium strength training app. One handsome black cast-iron hex dumbbell seen from close at a slightly elevated 3/4 angle, oriented diagonal bottom left to top right, ridged central iron grip, unlettered black hexagonal heads, strong orange red rim light from the upper right that grazes the edge and reveals the material. Entire left 42 percent completely empty and naturally fading into a flat near-black dark espresso #221a18 with no horizon; object occupies right half only. Dramatic tasteful chiaroscuro, subtly textured studio surfaces, warm dark brown black backdrop, calm premium sports equipment campaign. Keep right face large with enough room around it, use thin burnt-orange highlights along hex edges. No text, no letters or numbers, no graphic line overlays, no people, no logos.

</details>
