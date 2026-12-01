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

## 个人获奖记录

国赛、省赛、校赛获奖统一由本人手动填写，支持编辑、删除、从「参赛跟进」导入及分享海报。旧版已同步的省赛记录会保留，可转为手动记录继续维护。省赛公开赛事列表仍按原有方式更新。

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

- 在 GitHub 仓库 **Actions → Build CompHub Android APK → Run workflow** 选择 `release`，使用固定签名构建正式 APK；选择 `debug` 则生成包名为 `cn.liaodongu.comphub.debug` 的独立测试 App。
- 推送新的 `v*` 标签会构建并发布正式 APK，供 App 内「检查 APK 更新」识别下载。正式构建缺少签名配置时会立即失败，不再自动发布随机调试签名包。

#### 首次配置固定发布签名

创建并妥善备份一份长期使用的 keystore。在仓库 **Settings → Secrets and variables → Actions** 配置以下四项 Repository secrets，后续版本始终使用同一份密钥：

| Secret | 内容 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | keystore 文件的完整 Base64 内容 |
| `ANDROID_KEYSTORE_PASSWORD` | keystore 密码 |
| `ANDROID_KEY_ALIAS` | 签名密钥别名 |
| `ANDROID_KEY_PASSWORD` | 该签名密钥的密码 |

在仓库根目录运行以下 PowerShell 命令即可在用户目录创建 keystore；`keytool` 会交互询问密码，脚本随后显示配置 GitHub secrets 的命令，不会输出私钥或密码。已存在的密钥会保留：

```powershell
./scripts/initialize-android-signing.ps1
```

将 keystore 转为 Base64 后填入 `ANDROID_KEYSTORE_BASE64`；keystore 和 Base64 内容均不应提交到仓库。本地构建正式包需设置 `ANDROID_KEYSTORE_PATH`（keystore 绝对路径）以及上述三个密码/别名环境变量后运行 `./gradlew assembleRelease`。

#### 已发布调试版的迁移

v1.2.1、v1.2.2 的发布 APK 使用了不同的临时调试密钥。若原签名私钥未保存，无法让新签名 APK 直接覆盖这些旧安装。旧版用户需要先在 App 中导出个人备份，再卸载旧版、安装使用固定签名的正式版并恢复备份；之后保持同一密钥和递增的 `versionCode` 即可覆盖升级。测试 App 与正式版并行安装，数据各自保存。
