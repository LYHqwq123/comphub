# CompHub · 高校竞赛日历与聚合站（Web + Android APK）

基于「云端静态基座 + Android 端侧直连」混合架构的高校竞赛信息聚合与日程管理平台，覆盖辽东学院校赛、辽宁省大创竞赛平台以及高教学会 84 项白名单参考目录，支持校省双报自动配对、AI 赛事规则总结、GitHub Issues 公告栏、本地截止提醒与 `.ics` 日历导出。

## 架构说明

- **云端静态站点（GitHub Pages）**：每日定时通过 Python 管线抓取辽东学院校赛（`--sources liaodong_school`）、生成白名单匹配与 `.ics` 订阅文件，并从仓库拥有者的 GitHub Issues 同步公告栏 `announcements.json`。
- **Android 手机端（Capacitor 8）**：
  - 校赛、白名单目录与公告从远端静态 JSON 拉取（带本地持久化缓存 + 安装包内置快照兜底）；
  - **省赛由手机端通过 `CapacitorHttp` 直接抓取 `cxcy.upln.cn` 公开接口**，并在端侧实时完成分类、白名单归属回填与校省双报匹配。

## 目录结构

```text
.github/workflows/
  sync-and-deploy.yml        # 定时采集校赛、同步 GitHub Issues 公告并部署 GitHub Pages
  build-android-apk.yml      # 云端构建 Android APK（支持手动触发与 v* Tag 自动发布 Release）
comp-web/
  data/                      # 84 项白名单目录与本校分级覆写配置
  pipeline/                  # Python 校赛采集、清洗、公告导出、契约校验与单元测试
  web/                       # Vite + React 18 + TypeScript + Tailwind CSS 前端与 Capacitor Android 工程
    android/                 # Capacitor 8 生成的 Android 原生工程壳
    public/data/             # 管线产出的静态数据（meta/competitions/catalog/calendar.ics/announcements）
```

## 公告发布指南（GitHub Issues + 微信公众号跳转）

1. 使用**仓库拥有者账号**在 GitHub 仓库的 **Issues** 新建一条 Issue。
2. 添加标签 `announcement`（需置顶加 `pinned`，红色重要提醒加 `important`，版本更新加 `update`）。
3. 正文支持 Markdown；如果在正文里粘贴了微信公众号文章链接（`https://mp.weixin.qq.com/s/...`），公告卡片会自动生成「阅读微信公众号原文」跳转按钮。
4. 创建/编辑/关闭 Issue 后，GitHub Actions 会自动更新 `announcements.json`。

## AI 赛事总结配置

打开手机端「我的 → AI 与 App 设置」，选择预设平台（DeepSeek、硅基流动、通义千问、智谱、Kimi、OpenAI 或自定义兼容地址）并填入你自己的 `API Key`（仅保存在手机本地，不上传任何第三方服务器）。点击任意赛事卡片的「AI总结」或双报专区的「AI 对比总结」，软件会按需抓取官网正文并生成结构化参赛指南。

## 本地运行与构建

### 1. 数据管线与测试（Python 3.11+）

```powershell
cd comp-web
python -m pip install -r pipeline/requirements.txt
python -m pytest -q pipeline/tests
python -m pipeline.validate --out web/public/data
```

### 2. 前端开发、单测与 Capacitor 同步（Node.js 24+）

```powershell
cd comp-web/web
npm ci
npm run test       # 运行端侧省赛解析、双报匹配、分类、合并、AI 与备份测试
npm run typecheck  # TypeScript 类型检查
npm run build      # 产出静态目录 dist/
npx cap sync android
```

### 3. 云端构建 Android APK

- 在 GitHub 仓库 **Actions → Build CompHub Android APK → Run workflow** 点击运行即可下载调试版 `.apk`（无需本机安装 Android Studio）。
- 推送 `v*` 标签（如 `v1.0.0`）会自动打包并在 GitHub Releases 发布 APK，供 App 内「检查 APK 更新」识别下载；若需正式签名包，可在仓库 Secrets 配置 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。
