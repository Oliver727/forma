# Forma

Forma 是个人训练管理 PWA，提供今日、训练、挑战、趋势和设置，通过 GitHub Pages 发布。v0.5.3 支持按动作设置休息时间，并用 JSON 与 GPT 交换周计划。

[打开正式版 Forma](https://oliver727.github.io/forma/)

## 本地运行

建议使用受支持的 Node.js LTS 版本。GitHub Actions 使用 Node.js 26 LTS，根据 `package-lock.json` 执行 `npm ci`。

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

## 安装与更新

首次联网打开正式版后，在「设置 → 版本与更新」确认离线缓存就绪。之后可离线打开应用、开始或继续会话、登记记录及查看趋势。

- **Windows 11** 用 Chrome 或 Edge 打开正式版，使用地址栏的安装图标，或在浏览器菜单中安装页面为应用。[Chrome 安装说明](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DDesktop)
- **iPhone** 用 Safari 打开正式版，通过分享菜单选择「添加到主屏幕」。若显示「作为网页 App 打开」，开启后点「添加」。[Apple 安装说明](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/ios)
- **Android** 用 Chrome 打开正式版，通过菜单选择「添加到主屏幕」或「安装应用」，再确认安装。[Chrome Android 安装说明](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid)

有新版本时，应用会显示「更新应用」。也可联网进入「设置 → 版本与更新」检查并确认。进行中的会话可选择稍后更新，或确认先保存草稿再载入当前页。更新会清理过期的应用资源，训练记录仍保留在同一浏览器来源的 IndexedDB 中。检查受浏览器生命周期影响，在 iPhone 上建议从应用前台确认。

## 训练与记录

在手机首页点日期可直接选日，点日历图标可查看历史。训练封面右上角可调整当日安排。点今日进度中的项目可以跳到对应区域。训练时用加减按钮调整次数与重量，点选填项可登记时长、RIR 和备注。休息栏右侧可调整倒计时。

### 每周用 GPT 调整计划

1. 在「训练 → GPT 周计划」选择本周或往周，点「复制给 GPT」或「下载 JSON」。导出的是当前循环模板和调整说明。周次只影响所附的实绩，取消勾选可只发模板。文件包含计划备注，不含逐组私人备注、未完成会话或整库备份。内容由你自行发送。
2. 请 GPT 返回 `forma-week` 版本 1 的 JSON。保留 `weekOf`（所选周的周一）和计划 `id`。可只返回需要更新的计划，每个返回的计划必须提供完整的 `exercises` 数组。保留已有动作的标识和名称，删除动作就移除对应行，移动动作就调整顺序。新增动作省略 `id` 和 `movementId`，例如下面这一行。

```json
{"name":"哑铃卧推","english":"Dumbbell press","sets":3,"unit":"reps","min":8,"max":12,"weightKg":10,"unilateral":false,"restSeconds":120,"superset":"","note":""}
```

3. 每行动作的 `restSeconds` 都必须是 0 至 3600 的整数。组数用 `sets`，外加重量用 `weightKg`，目标上下限用 `min` 和 `max`。按次数用 `reps`，按秒用 `seconds`，按左右侧次数用 `sides` 并设 `unilateral` 为 true。超级组共用同一个非空 `superset` 编号。
4. 在「导入新计划」粘贴返回内容或选择文件，预览后确认。导入仅更新已有循环计划及所需动作库，下一次开始训练即生效，不会按日期自动切换。所附 `results` 不会写回。调整前可下载原周计划留存，之后可以重新导入。

### 组间休息

- 在「训练 → 编辑计划」里按动作设置 0 至 3600 秒。0 秒跳过计时。原有计划可在「查看建议休息时长」预览并采用建议值。
- 内置计划把引体向上设为 180 秒，背包深蹲、分腿蹲和单腿硬拉 150 秒，划船、推举等 120 秒，侧平举 75 秒，核心练习 60 秒。这些是可调整的起点。多关节和单关节动作的区间参考 [IUSCA 立场文件第 11 页](https://andrewvigotsky.com/studies/Schoenfeld_2021_IJSC_hypertrophy_pos_stand.pdf#page=11)，具体秒数为应用预设。
- 单侧动作完成两侧后开始休息。超级组完成同一轮的所有动作后，使用该轮按计划排在最后的动作时长。添加、删除或乱序登记时，以本轮实际存在的训练组为准。整场最后一组完成后不计时。
- 计时中点「−15」「+15」只调整当前剩余时间。点设置可重新指定时长，默认仅对当前休息生效。未计时时，可预设下一次休息。选择应用到后续组只影响这次训练，在设置里点「后续恢复计划」即可取消覆盖。
- 暂停训练会一并暂停倒计时，恢复训练后自动继续。若已单独暂停计时，恢复训练后仍需手动继续。
- 休息结束后，训练页和最小化计时器只显示屏幕提醒。锁屏或切换应用后，返回时会按截止时间刷新。

### 记录与分析

同一动作做多组时，点「沿用上一组」可填入本次会话上一个同侧已完成组的次数与重量。核对后点「完成此组」才会计入成绩。还有组未完成时，点「结束」会先显示确认窗口，可返回继续训练。挑战页点间隔一行可展开实测量与进阶详情。

- **今日与历史**按本地星期选择计划，支持逐日调整。周历显示今天、选中日、训练记录和恢复日。点开历史日历可查看快照和全部记录，支持更正、确认删除或撤销休息登记。今日的计划完成率只计入已设定的训练任务，自由组数挑战显示实际组数。
- **训练**可从交互式周安排打开计划，也可从训练卡直接开始。默认周计划和动作库可编辑。会话支持暂停和恢复、逐组登记左右侧及按轮交替安排超级组。每组可快捷调整次数和负重，采用计划目标下限或上次同侧重量。保存后定位下一组，结束时显示总结。组间休息可以最小化。
- **挑战**按单组登记实际量、时间和疲劳。今日和挑战页支持按目标快捷登记、撤销最近一次快捷登记和一键开始计时。建议间隔与动作减量提示适用于各自的动作。最近一组轻松达到当前目标后才提出进阶，由用户确认。挑战卡的计划目标进度从初始目标算起，范围型阶段目标以下限为完成线。历史实测达标会单独标记。
- **坡度走**分常规、下肢、恢复三组默认目标。今日分开显示计划参数和实际登记。
- **备份**从设置导出完整 JSON。导入时先检查格式、标识与记录关联，再由用户确认覆盖。训练计划、动作库和挑战配置均不能为空，训练历史可以为空。在一个数据库事务内恢复训练、未完成会话及配置。
- **Excel**从设置按含首尾的日期范围导出 `.xlsx`。工作簿包含训练总览、正式力量训练、每日挑战、挑战进阶历史、坡度走和训练计划。训练计划同时保留选定日期的快照和标明来源的当前周模板。六张表均有中文表头、冻结首行、筛选、列宽及 A4 打印设置。
- **计时**使用截止或开始时间戳和已累计时长；定时刷新只更新界面。返回应用时重新读取并计算，支持刷新和重启恢复。应用不安排后台提醒。[浏览器页面生命周期](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)

## 趋势统计口径

- 日期范围包含起止两日，周统计以本地周一为起点，边界周只计入所选日期。图表的数据表与图形使用相同的实测值。
- 趋势的动作选择器支持中文、英文和肌群匹配，支持方向键、Enter、Escape 与触屏。训练组数和有氧时长使用柱状图。
- 力量有效组来自已保存的力量会话，左右侧分别计组。自重、外加负重和计时成绩独立比较。外加负重容量为登记重量乘实际次数的合计，RIR 仅统计已填写的次数组。主肌群分布按已知动作的主肌群归类，未知动作保留为「未归类」。
- 挑战阶段进度取历史实测单组最佳除以当前阶段下限。双侧挑战的单组成绩取两侧较低值，累计次数分侧展示。目标线使用当天最后一次设置，进阶日期可在变更历史中查看。
- 有氧速度、坡度和心率按实际时长加权。心率仅使用有记录的训练时长，未登记数值以空值展示。

## 数据与部署

`src/data/defaults.ts` 只提供初始配置，`database.ts` 负责版本化 Dexie 数据库，`records.ts` 管理写入，`backup.ts` 处理 JSON 校验与恢复。原型时代的数据表结构保留为 v1 声明，正式数据库为 v2。已有主题与旧版真实记录会迁移，初始化不会创建任何训练成绩。[Dexie 版本迁移文档](https://dexie.org/docs/Version/Version.upgrade())

计划保存在 `plans` 表，力量会话和训练组分别记录，历史会话存有独立的计划与动作快照。挑战、进阶、有氧、每日安排和用户偏好各自持久化。GitHub Pages 托管静态程序，训练记录留在浏览器的 IndexedDB 中。

本地开发、生产预览和正式 HTTPS 地址属于不同的浏览器存储来源。迁移时，在原地址打开「设置 → 数据备份与恢复 → 导出 JSON 备份」。然后在正式版打开同一设置，选择备份文件并核对预览，确认覆盖正式版当前浏览器中的 Forma 数据。已有正式版记录时，可先导出一份正式版备份。导入后检查训练历史和未完成会话。

生产文件位于 `dist/`。Vite、清单和 Service Worker 都使用 `/forma/`，页面链接使用哈希导航，例如 [正式版训练页](https://oliver727.github.io/forma/#training)。`main` 更新会启动 [Pages 部署工作流](https://github.com/Oliver727/forma/actions/workflows/deploy.yml)，也可在 Actions 页面手动运行。只有类型检查、Lint、单元测试、生产构建和浏览器回归全部成功后才会发布 `dist/`。

默认导出命名的 `forma-*.json` 和 `forma-*.xlsx` 已列入 Git 忽略规则。历史更正会重新计算趋势，已确认的进阶决定保留为独立历史。

## 浏览器验收

生产预览需保持运行。浏览器测试使用已安装的 Chrome、Python Playwright 和 openpyxl。

```sh
npm test
python -m pip install playwright openpyxl
python tests/e2e.py
python tests/rest.py
python tests/weekly.py
python tests/analysis.py
python tests/audit.py
python tests/release.py
python tests/visual.py <截图输出目录>
```

测试使用隔离的浏览器配置和临时备份文件，覆盖会话恢复、逐组登记、挑战进阶、旧数据迁移、备份验证、断网和触屏视口。视觉测试覆盖 375×667、390×844、430×932、440×763、440×956、768×1024、1366×768、1920×1080 和 3840×2160，包含 3× 和 2× 高 DPI。可用 `FORMA_TEST_URL` 和 `FORMA_TEST_CHANNEL` 指定其他预览与 Chromium 浏览器渠道。

运行 `python -m playwright install webkit` 后，用 `python tests/iphone.py` 在 WebKit 中按 iPhone 16 Pro Max 的两种视口验证首屏操作、登记、休息计时及导航。脚本还会在 Chromium 中创建 1,200 次历史会话、32,400 个训练组和 12,000 条挑战记录，检查上次重量和登记时的数据库读取范围。模拟视口无法覆盖实体设备的系统键盘、安全区域和安装行为。

离线 Excel 验收使用独立浏览器配置。测试在断网前确认 `/forma/` 范围的 Service Worker 已激活并控制页面，且应用壳与 Excel 模块已缓存，再验证离线导出文件。

要复验跨版本 PWA 更新，将 `FORMA_PREVIOUS_DIST` 指向 v0.5.2 生产构建目录并运行 `python tests/pwa-update.py`。脚本使用隔离的临时站点，验证更新前后 JSON 数据等值、未完成会话和离线重载。v0.3.1 功能审计见 [AUDIT.md](AUDIT.md)，版本记录见 [CHANGELOG.md](CHANGELOG.md)。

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
