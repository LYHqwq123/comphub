# CompHub 经典苹果生产力风格（Classic Apple Productivity）UI 重构设计文档

日期：2026-12-24  
范围：`comp-web/web`（同时覆盖 GitHub Pages Web 端与 Capacitor Android APK）

---

## 1. 设计目标与动机

### 为什么改
当前 CompHub 前端视觉存在明显的“AI 模板感”：
1. **全局高模糊毛玻璃 + 多色光晕背景**：`axolotl-bg` 叠加四层高饱和径向光晕，全站面板与卡片普遍使用 `backdrop-filter: blur(18px)`，导致底色发脏、文字对比度发飘、低端安卓 WebView 渲染负担偏高。
2. **多色霓虹渐变与彩色外发光**：主按钮与 Logo 使用粉→玫红→青绿三段渐变并附带高饱和彩色阴影；专区容器混用多色渐变背景。
3. **装饰过载与视觉层级分散**：卡片内外多层嵌套半透明容器、大量带厚边框的高饱和彩色胶囊标签、夸张圆角（`rounded-3xl` / `rounded-[28px]`）与重阴影（`shadow-2xl`），导致真正重要的赛事标题与截止日期反而不够突出。

### 设计目标
基于 **Apple Human Interface Guidelines（iOS 18 / macOS Sequoia 生产力应用：日历、提醒事项、备忘录、系统设置）**，将 CompHub 重构为克制、高清晰度、内容优先的苹果原生软件质感：
- **Clarity（清晰）**：系统字体排版驱动层级、高对比实体卡片、`tabular-nums` 对齐数字与日期。
- **Deference（克制）**：界面退后、信息靠前；取消满屏毛玻璃和光晕背景，**仅在滚动穿越的顶部导航栏与移动端底部 Tab Bar 上使用苹果标准通透材质（Vibrancy）**。
- **Depth（层次）**：通过分组灰底 + 纯白实体卡片 + `1px` 极细分隔线建立自然空间层级，而非厚重投影。

### 非目标（Non-Goals）与防回归约束
- **不改业务逻辑与数据契约**：筛选、双报匹配、省赛直连、AI 总结、ICS 导出、本地备份与测试逻辑全部保持不变。
- **保留现有荣誉墙设计**：刚完成打磨的 `HonorsWallSection.tsx`、`HonorOrnaments.tsx` 与 `awardPoster.ts` 保持其典雅/纸感视觉不变，仅验证其弹窗与外层容器在新主题下无割裂感。
- **不破坏旧版用户备份与本地存储**：沿用 `comphub:appearance:v1` 的类型联合值（`UiThemePreset` / `GlassIntensity`），不修改 `userStateValidation.ts` 的校验协议，保证老用户升级后零报错且立即自动切换为全新苹果系统蓝默认观感。
- **不修改外部网盘链接文本**：`LandingCover.tsx` 中夸克、百度、Google Drive、GitHub Releases 链接与文案保持准确可用。
- **Native/PWA 外壳与品牌资产同步范围（已确认纳入本次范围）**：
  1. 同步更新运行时配置色，彻底清除旧版墨绿（`#23664D`）与米白（`#F6F7F4`）——覆盖 `src/services/nativeBridge.ts`（`Browser.open` 工具栏色）、`capacitor.config.ts`（`android.backgroundColor` 与 `LocalNotifications.iconColor`）、`public/manifest.webmanifest`、`android/app/src/main/res/values/colors.xml` 与 `values/ic_launcher_background.xml`；
  2. 重新设计并生成苹果风格的 **App 图标与启动页**：包含矢量 `public/favicon.svg`、`public/apple-touch-icon.png`（180×180）、`public/icon-512.png`（512×512）、全部 5 档密度的 Android `mipmap-*/ic_launcher*.png`（`mdpi`–`xxxhdpi` 共 15 张）以及全部 11 张横竖屏 `drawable*/splash.png`（通过可复现脚本 `scripts/generate-brand-assets.py` 4× 超采样抗锯齿渲染生成）。

### 反目标（Anti-Goals）
出现以下任意一项即视为视觉回归：
- 页面背景出现彩色径向光晕（aurora/blob）或装饰性波点网格；
- 正文内容卡片使用 `backdrop-filter: blur`；
- 按钮或大面板使用多色线性渐变或彩色外发光阴影；
- 移动端底部 Tab Bar 使用渐变填充色块或悬浮大圆角胶囊。

---

## 2. 方案对比与选型

1. **经典苹果生产力风（iOS 18 / macOS Sequoia：提醒事项、日历、系统设置）——已选定**
   - 分组浅灰画布（`#F2F2F7` / 深色 `#000000`）+ 实心卡片（`#FFFFFF` / 深色 `#1C1C1E`）+ 极细分隔线 + 单一系统强调色 + 仅导航/底栏使用 Vibrancy。
   - 优点：最耐看、彻底消除“AI 毛玻璃味”、文字可读性最高、Web 与 Android APK 渲染流畅。
2. **最新液态玻璃风（iOS 26 Liquid Glass）——未选**
   - 导航与浮层采用高光折射液态玻璃胶囊。更前卫，但视觉存在感强、安卓 WebView 渲染成本高，且用户当前最反感的正是“满屏玻璃感”。
3. **仅调色不改组件结构——未选**
   - 只把粉色改成蓝色无法解决满屏毛玻璃、渐变卡片底、过度胶囊堆砌和非原生底栏/分段控件问题。

---

## 3. 核心苹果设计系统（Design Tokens）

### 3.1 语义表面与分隔线（`index.css` & `tailwind.config.js`）

| 语义层级 | 浅色模式（Light） | 深色模式（Dark） | 用途 |
| :--- | :--- | :--- | :--- |
| Grouped Canvas（画布底色） | `#F2F2F7` | `#000000` | 页面全局底色、`meta[name="theme-color"]` |
| Elevated Surface（实体卡片/面板） | `#FFFFFF` | `#1C1C1E` | 竞赛卡片、筛选面板、KPI 磁贴、分组列表 |
| Secondary Surface（次级内嵌块） | `#F2F2F7` | `#2C2C2E` | 卡片内日期栏、分组子块、搜索框底色 |
| Control Track（分段控件轨道） | `rgba(118, 118, 128, 0.12)` | `rgba(118, 118, 128, 0.24)` | Segmented Control 底层轨道 |
| Hairline Separator（极细分隔线） | `rgba(60, 60, 67, 0.12)` | `rgba(84, 84, 88, 0.45)` | 卡片边框、列表分割线、导航栏边线 |
| Primary Label（主文字） | `#1D1D1F` | `#F5F5F7` | 标题、正文、数字 |
| Secondary Label（次文字） | `#6E6E73` | `#98989D` | 副标题、主办方、辅助说明 |
| Tertiary Label（弱提示） | `#8E8E93` | `#636366` | 占位符、弱时间标签 |
| Chrome Vibrancy（仅导航与底栏） | `rgba(249, 249, 251, 0.84)` + `saturate(180%) blur(20px)` | `rgba(22, 22, 24, 0.82)` + `saturate(180%) blur(20px)` | Sticky 顶栏、移动端底栏 |

同步更新 `tailwind.config.js` 中的 `canvas.*` 色板：
- `canvas.light: '#F2F2F7'`
- `canvas.surface: '#E5E5EA'`
- `canvas.dark: '#000000'`
- `canvas.darkSurface: '#1C1C1E'`
- `canvas.darkCard: '#2C2C2E'`

同步更新 `index.html` 的 `<meta name="theme-color" content="#F2F2F7" />` 和 `App.tsx` 中所有预设的 `THEME_META_COLOR`（浅色统一 `#F2F2F7`，深色统一 `#000000`）。

#### 严格的 3 层表面嵌套规则（消除“卡片套卡片”，设计者默认决策）
实心化之后绝不能出现“白卡套白卡（`#FFFFFF` 套 `#FFFFFF`）”或“`#1C1C1E` 套 `#1C1C1E`”的层级塌陷，严格执行 3 层表面模型：
- **Tier 0（画布层）**：`#F2F2F7`（浅色）/ `#000000`（深色）。
- **Tier 1（主卡片 / 面板层）**：`#FFFFFF`（浅色）/ `#1C1C1E`（深色）。
- **Tier 2（卡内次级块 `.glass-sub`）**：`#F2F2F7`（浅色）/ `#2C2C2E`（深色）。
- **强制规则（禁止 Tier 1 嵌套 Tier 1）**：
  1. **拆箱列表外框（Apple Grouped Section 模式）**：`DualMatchSection`、`MyHubView` 收藏/跟进/常用入口区、`CalendarView` 年度时间轴月份分组、`LandingCover` Android 下载区等原本用 `.glass-panel` 包裹 `<CompetitionCard>` 或 `.glass-card` 网格的区域，**拆除多余的白色外框**，改为直接落在 Tier 0 画布上的苹果风格分区标题栏（标题 + 数量 + 右侧操作按钮）+ 下方 Tier 1 实体卡片网格；
  2. **承载卡片的弹窗/抽屉使用分组滚动画布**：`CalendarView` 移动端单日底部抽屉与 `CompetitionDetailModal` 等内部渲染 `<CompetitionCard>` 或 `.glass-card` 的弹层，头部/底部操作栏为 Tier 1（`#FFFFFF` / `#1C1C1E`），中间可滚动主体采用分组底色（浅色 `#F2F2F7` / 深色 `#111113`），使内部 Tier 1 卡片自然浮起、且卡片内的 Tier 2 日期块不塌陷；
  3. **无 4 层嵌套的紧凑横滑条**：`UrgentStrip` 内卡片不含 `.glass-sub`，外层保持 Tier 1、内部横滑小卡使用 Tier 2（`#F2F2F7` / `#2C2C2E`）。

### 3.2 系统强调色（macOS Appearance 机制，兼容旧预设 Key）

保持 `UiThemePreset = 'axolotl' | 'glacier' | 'obsidian' | 'minimal'` 不变，但全面升级为 **4 套纯正苹果系统强调色**。切换强调色**只改变交互高亮色，绝不污染画布底色**。

**深浅色按钮对比度规则（设计者默认决策）**：所有实心主按钮与带白字角标统一使用 `bg-brand-600 text-white`（含 `.glass-btn-primary`；把全站零散的 `bg-brand-500 text-white` 一并收敛到 `bg-brand-600 text-white`），并确保 `--brand-600` 在浅色与深色模式下与 `#FFFFFF` 文字均满足 **WCAG AA ≥ 4.5:1** 且在 `#1C1C1E` 深色卡片上清晰可辨；高明度的深色高亮色仅分配给 `--brand-400` / `--brand-300` 用于文字、链接与图标高亮：

| 存储 Key | 界面名称 | 浅色填充 `--brand-600` / 文字高亮 | 深色填充 `--brand-600` / 文字高亮 `--brand-400` | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| `axolotl`（默认） | 系统蓝（System Blue） | `#0071E3`（Apple Web 按钮蓝，4.8:1） / `#007AFF` | `#0071E3`（按钮）/ `#0A84FF` → `#409CFF`（文字图标） | iOS / macOS 经典默认强调色；老用户自动无感升级 |
| `glacier` | 青瓷绿（System Teal） | `#0D8078`（4.9:1） / `#0D8A82` | `#0E857D`（4.6:1）/ `#32C5BA` | 偏 Apple Health / 学术冷静青绿 |
| `obsidian` | 星际靛（System Indigo） | `#5856D6`（5.1:1） / `#5856D6` | `#5E5CE6`（4.6:1）/ `#8E8CF0` | Apple System Indigo，纯色无荧光紫渐变 |
| `minimal` | 石墨灰（Graphite） | `#3A3A3C`（11.4:1） / `#48484A` | `#636366`（5.9:1，在 `#1C1C1E` 上清晰可见）/ `#AEAEB2` | macOS 经典石墨灰极简强调色 |

### 3.3 导航材质档位（兼容旧 `GlassIntensity` Key）

保持 `GlassIntensity = 'clear' | 'frosted' | 'solid'` 不变，语义重构为苹果导航通透度（正文卡片始终保持高对比实心，不再变透明毛玻璃）：
- `solid`：**经典实感（低透明）** — 顶栏/底栏 96% 不透明，类似开启 iOS「降低透明度」。
- `frosted`（默认）：**标准通透（推荐）** — 顶栏/底栏采用苹果标准 84% 半透明 + `saturate(180%) blur(20px)`，正文卡片 100% 实心。
- `clear`：**轻盈通透** — 顶栏/底栏 74% 半透明 + `saturate(200%) blur(24px)`，正文卡片保持实心。

### 3.4 字体、圆角、阴影与动效规范
- **字体栈**（`tailwind.config.js`）：`'-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"SF Pro Display"', '"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'`。
- **字距与字重**：大标题使用 `tracking-[-0.025em]` + `font-semibold`/`font-bold`（避免粗重的 `font-black`）；数字、日期与倒计时全面 `tabular-nums`；正文字重控制在 `400 / 500 / 600`。
- **圆角层级**：
  - 小标签 / Segmented 滑块：`rounded-md`（6px）或 `rounded-lg`（8px）
  - 按钮 / 输入框 / 内嵌信息块：`rounded-[10px]` 或 `rounded-xl`（10–12px）
  - 卡片 / 分组面板：`rounded-2xl`（14–16px，统一收口，去掉 `rounded-3xl` / `rounded-[28px]`）
  - 居中弹窗：`rounded-2xl`（18–20px）；移动端底部抽屉：`rounded-t-[20px]`
- **阴影规范**：
  - 常规卡片：轻盈环境影 `0 1px 2px rgba(0, 0, 0, 0.04)` + `1px` 极细边线 `rgba(60, 60, 67, 0.10)`；深色模式下主要靠表面明度差（`#000000` → `#1C1C1E` → `#2C2C2E`）和 `rgba(255, 255, 255, 0.08)` 细边区分，不靠黑阴影。
  - Hover 态：极克制的边框增强与 `0 4px 12px rgba(0, 0, 0, 0.06)`，绝不出现彩色霓虹发光影。
  - 弹窗/浮层：`0 20px 50px rgba(0, 0, 0, 0.18)` + `1px` 细边。
- **动效**：统一 `150ms–200ms cubic-bezier(0.2, 0.8, 0.2, 1)`，点击轻压 `active:scale-[0.98]`；遵循 `prefers-reduced-motion`。
- **语义状态色（`constants/taxonomy.ts`）**：统一对齐 Apple 系统语义色（System Green `#34C759`/`#30D158`、System Red `#FF3B30`/`#FF453A`、System Orange `#FF9500`/`#FF9F0A`、System Blue `#007AFF`/`#0A84FF`），采用低饱和浅底（`10–12%` opacity）+ 高对比文字，去掉粗重实心边框。

### 3.5 `index.css` 语义类重定义策略
为保持跨组件一致性并降低侵入风险，直接在 `index.css` 重新定义现有语义类：
- `.axolotl-bg`：纯平苹果分组底色 `background-color: var(--theme-canvas-bg)`，**彻底移除全部径向与线性渐变**。
- `.glass-panel` / `.glass-card`：实心卡片（浅色 `#FFFFFF`，深色 `#1C1C1E`）+ 极细边线 + 微弱环境影，**移除 `backdrop-filter`**。
- `.glass-card-hover`：轻柔边框/背景过渡，**移除彩色阴影**。
- `.glass-sub`：苹果次级内嵌背景（浅色 `#F2F2F7` / `rgba(118,118,128,0.08)`，深色 `#2C2C2E`），**移除 `backdrop-filter`**。
- `.glass-nav`：**唯一保留苹果 Vibrancy 材质**（`saturate(180%) blur(20px)` + 极细分隔线）。
- `.glass-modal`：实心高对比弹窗卡片（浅色 `#FFFFFF`，深色 `#1C1C1E`）+ 细腻暗色遮罩与弹窗阴影。
- `.glass-input`：苹果原生搜索/输入框风格（微灰填充底，聚焦时出现清晰的 2px 系统强调色外环）。
- `.glass-pill-btn`：苹果次级按钮（中性微灰底或纯白细边按钮，Hover 轻度加深，无毛玻璃）。
- `.glass-btn-primary`：纯色苹果系统强调色按钮（`background-color: rgb(var(--brand-600))`，白字，**无多色渐变、无彩色发光阴影**）。
- `.brand-logo-badge`：苹果风格圆角图标块（纯系统强调色或极微妙垂直微光，无彩色投影）。
- 新增 `.apple-segmented` 与 `.apple-segmented-item` 工具类，供顶栏导航、来源筛选、日历视图切换、工具箱子标签、明暗切换复用。

---

## 4. 分页面与组件视觉改造方案

### 4.1 顶栏与移动端底栏（`Header.tsx`, `ScrollToTopButton.tsx`, `Toast.tsx`）
- **桌面顶栏**：高度 `56px`（`h-14`），采用 `.glass-nav` 苹果半透明材质 + 底部极细线。
  - 左侧品牌区：干净的圆角图标 + `CompHub` 标题（移除冗余边框小胶囊“竞赛日历站”或弱化为浅灰文字副标）。
  - 中央导航：苹果 **Segmented Control** 样式（微灰轨道，选中项为纯白/深灰立体滑块 + 系统强调色或深色文字，简洁克制）。
  - 右侧工具区：苹果圆角搜索框（`bg-black/[0.05]` / `dark:bg-white/[0.08]`，去掉外框杂乱感）、封面入口图标改为中性/系统强调色（去掉突兀的 `#FF5A36`）、数据状态点、纯色“订阅日历”按钮、明暗切换。
- **移动端底部 Tab Bar**：标准 iOS Tab Bar 形态——贴底无顶圆角（移除 `rounded-t-2xl`）、顶部 `1px` 极细分割线、苹果半透明 Vibrancy 背景；**去掉选中态渐变背景块**，选中项以系统强调色图标 + 清晰文字呈现，未选中为 Apple Secondary Gray（`#8E8E93`），触控区域满足 ≥44px。
- **ScrollToTopButton & Toast**：`ScrollToTopButton` 改为苹果风格圆形悬浮按钮（纯白/深灰实底 + 极细边 + 柔和阴影）；`Toast` 改为苹果 Dynamic Island / HUD 风格的紧凑深色胶囊提示。

### 4.2 赛事总览首页（`App.tsx`, `DailyBriefCard.tsx`, `UrgentStrip.tsx`, `DualMatchSection.tsx`, `FilterBar.tsx`, `CompetitionCard.tsx`, `AnnouncementBar.tsx`）
- **KPI 概览磁贴（`KpiTile` in `App.tsx`）**：参考 **iOS 提醒事项（Reminders）顶部 2×2 / 4 列智能列表卡片**——纯白实心卡片，左/上为干净的苹果圆形/方圆形纯色小图标徽章（系统蓝/绿/橙/石墨，去掉毛玻璃与半透明边框），右侧/下方大号 `tabular-nums` 清晰数字 + 简洁标签，视觉立刻整齐干练。
- **今日备赛简报（`DailyBriefCard.tsx`）**：改为紧凑的苹果分组信息条，指标按钮采用克制的浅灰底 + 语义小圆点 + 粗体数字（不再五颜六色满屏着色），仅当 `7天内截止 > 0` 时给数字一点克制的 System Red 高亮。
- **公告条（`AnnouncementBar.tsx`）**：去掉重阴影和彩色玻璃底；使用纯白实心分组卡片，通过左侧小图标或干净的语义小圆点区分重要/更新/普通公告。
- **近期紧急速览（`UrgentStrip.tsx`）**：**彻底移除粉红渐变大底框**（`from-rose-500/10 via-pink-500/5`），改为标准苹果分组区块；标题左侧克制的 System Red 小圆点与数量角标，横向卡片使用干净的子卡片底色（`#F2F2F7` / `dark:bg-[#2C2C2E]`）配清晰截止倒计时。
- **校省双报专区（`DualMatchSection.tsx`）**：**移除青蓝渐变外框与发光图标块**；按 3 层表面规则拆除多余白色外框，直接落在 Tier 0 画布上呈现清晰分区标题栏 + 2 列 Tier 1 实体双报卡片；操作按钮层级分明（主操作实心系统蓝「去省赛」、次操作中性底「去校赛」、底部极细线分隔辅助操作）。
- **筛选面板（`FilterBar.tsx`）**：
  - 级别与学科标签取消厚边框玻璃胶囊；未选中用极浅中性灰底（`bg-black/[0.045]` / `dark:bg-white/[0.08]`），选中用实心强调色或高对比深色胶囊。
  - 来源切换升级为苹果 **Segmented Control**。
  - 底部分隔线统一采用苹果极细分隔线。
- **赛事卡片（`CompetitionCard.tsx`）**：
  - **治理标签堆砌**：收敛顶部徽章数量与视觉重量——采用更柔和、低噪点的扁平标签（无厚描边），状态改为简洁的“圆点 + 文字”，让视线第一眼落到**赛事标题**（`15px` `font-semibold` `tracking-[-0.01em]`）与**截止日期**上。
  - 日期区块采用无边框的苹果次级填充块（`#F2F2F7` / `dark:bg-[#2C2C2E]`），去除嵌套毛玻璃。
  - 底部操作栏用极细分隔线与克制的系统强调色文字按钮呈现，交互区域清晰不拥挤。

### 4.3 Web 封面页（`LandingCover.tsx`）
参考 **Apple 官网产品页 + macOS 应用介绍页** 的留白与克制：
- **彻底移除** `axolotl-bg` 彩色光晕、固定波点背景图层与突兀的 `#FF5A36` 橙红色点缀；改用 Apple 浅灰/纯白层次（浅色 `#F5F5F7`，深色 `#000000`）+ 统一的系统强调色（默认 Apple System Blue `#007AFF`）。
- **Hero 排版**：居中或左右黄金比例保持清晰，主标题收紧字距（`font-bold tracking-[-0.03em]`），主按钮为苹果标志性的纯色圆润胶囊/圆角按钮，次按钮为浅灰实底按钮。
- **宣传片展示框**：去掉夸张的 `rounded-[26px] shadow-2xl` 玻璃盒，改为干净的苹果硬件窗口画框（纯白/深灰精简外框 + 极细边线 + 轻柔环境影），顶部精简窗口控制条。
- **核心亮点与下载渠道区**：4 列实体卡片，统一苹果图标底色与间距，下载卡片保持四个渠道清晰直观且保留原有链接与提取码功能。

### 4.4 日历、白名单目录、工具箱、设置与弹窗
- **竞赛日历（`CalendarView.tsx`）**：
  - 顶部月历/时间轴切换改为标准苹果 **Segmented Control**；月份前后切换与「今天」组成苹果风格工具条；
  - 「今天」日期采用 Apple Calendar 标志性的**实心红色/强调色圆点徽章**；日期格子边框改用苹果极细线；移动端日期详情抽屉顶部加一条苹果标准 Sheet Grabber（`w-9 h-1 rounded-full`）。
- **白名单目录（`CatalogView.tsx`）**：
  - 12 月热力格移除 `from-amber-400 to-brand-600` 渐变，改用清晰纯净的苹果语义实色（常规报名月 = System Orange 柔和实色、常规比赛月 = System Accent 实色、双重月份 = 清晰双色分段或主色加角标），当前月用干净的 `ring-2` 标识。
  - 免责说明条改为中性微灰提示卡，减少视觉干扰。
- **备赛工具箱（`ToolboxView.tsx`, `SignatureTool.tsx`, `TeamInfoTool.tsx`）**：
  - 顶部三个子功能切换改为苹果 **Segmented Control**（不再用三个大面积主色按钮互相抢焦点）；
  - 软仓/云析工具卡片与表单输入框自动继承苹果实心卡片与极细分隔线风格，合规提示改为克制中性/暖灰提示块。
- **我的与设置（`MyHubView.tsx`, `DeveloperOptionsSection.tsx`）**：
  - 顶部子模块导航采用苹果 **Segmented Control**；
  - 移除省赛提示条的 `from-amber-500/15 via-white/55 to-brand-500/10` 渐变，改为干净的分组通知卡；
  - 外观设置区块从「美西螈界面主题与毛玻璃风格」升级为 **「外观与强调色」**（模仿 macOS 系统设置）：
    1. 明暗外观：浅色 / 深色 Segmented Control；
    2. 系统强调色：4 个纯净圆形色点（系统蓝 / 青瓷绿 / 星际靛 / 石墨灰），选中态带苹果经典的同心细环；
    3. 导航栏通透度：经典实感 / 标准通透 / 柔和通透 Segmented Control。
  - **荣誉墙（`HonorsWallSection.tsx`）**：保持原有纸感/奖牌设计不动，仅核对其模态框在新 `.glass-modal` 下的表现。
- **各类弹窗（`CompetitionDetailModal.tsx`, `AiSummaryModal.tsx`, `Modals.tsx`, `AnnouncementBar.tsx` 中的 `AnnouncementModal`）**：
  - 统一采用实心苹果 Sheet/Dialog（`#FFFFFF` / `#1C1C1E`，轻度暗化遮罩 `bg-black/40`，移除 `rounded-3xl` 改用 `rounded-2xl` / 移动端 `rounded-t-[20px]`），移动端底部弹出窗增加苹果 Sheet 顶部拖拽指示条。

### 4.5 苹果风格 App 图标与启动页（Icon & Splash Screen）
- **App 图标视觉（`favicon.svg`、`apple-touch-icon.png`、`icon-512.png`、Android `ic_launcher*`）**：
  - 采用纯正 Apple System Blue 单色光学渐变底（顶部 `#0A84FF` → 底部 `#0062D6`，纯净同色相微纵深，无彩虹渐变、无外发光）；Android 自适应图标背景色 `ic_launcher_background` 设为 `#0071E3`，保证在圆角矩形/圆形/水滴等所有安卓图标裁切下无白边。
  - 中央为精致的纯白日历卡片徽标（符合 Android Adaptive Icon 66% 安全区）：柔和圆角白色卡身 + 顶部浅冰蓝/系统红点缀标头与两枚极简装订环 + 干净的 3×2 日程圆点网格，其中一枚高亮为苹果 System Orange/Red（`#FF3B30`）标识关键截止日，16×16 浏览器标签页与桌面大图标下均极高辨识度。
  - 同步更新 `index.html` 引入 `<link rel="apple-touch-icon" href="./apple-touch-icon.png" />` 并更新 `manifest.webmanifest` 注册 `favicon.svg` 与 `icon-512.png`。
- **Android 启动页（`drawable*/splash.png`，全部 11 档横竖屏分辨率）**：
  - 参考 iOS 原生应用冷启动画面的极致克制：纯平苹果浅灰分组背景 `#F2F2F7`（与 `capacitor.config.ts` `backgroundColor` 和 Web 加载态完全同色，冷启动切换零闪烁）。
  - 居中放置 CompHub 苹果连续圆角（Squircle）App 图标，配极柔和的自然投影；底部安全区上方排布克制的 `CompHub` 标识字（`#1D1D1F`）与浅灰副标（`#8E8E93`），大面积留白、无多余装饰。

---

## 5. 留给实现者决定的细节

以下细节可由实现者在遵循上述规范的前提下微调：
- 各子组件内次要间距（如 `p-4` vs `p-3.5`、`gap-2.5` vs `gap-3`）以视觉呼吸感为准；
- 图标描边粗细（Lucide 默认 `strokeWidth={1.75}` 或 `2`）与微调字号（`11px`–`15px`）；
- 各组件内遗留的 `stone-*` 与 `slate-*` 中性文字色统一收口为同一中性灰体系（减少暖灰与冷灰混用带来的杂乱感）。

---

## 6. 验证计划

1. **自动化验证**：
   - `npm run test`（全部 15 个测试套件、43 项单测通过，特别确认外观配置与备份校验零回归）
   - `npm run typecheck`
   - `npm run build`
2. **视觉与响应式验收**（启动本地 dev server 在浏览器/预览中逐页检查）：
   - 桌面端（1440px）+ 移动端（390px）
   - 浅色模式 + 深色模式
   - 覆盖视图：Web 封面页、赛事总览、竞赛日历、白名单目录、备赛工具箱、我的与设置（外观切换 + 荣誉墙回归确认）、赛事详情与 AI 总结弹窗。
