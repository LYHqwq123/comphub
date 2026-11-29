# CompHub（高校竞赛日历与聚合站）前后端协作开发文档 v1.0

> **文档用途**：本规格书是 **前后端并行协作的唯一强契约**。  
> **角色分工**：
> - **后端 / 数据采集管线（GPT 负责）**：负责 `data/` 权威静态目录、`pipeline/` Python 采集/清洗/匹配/分类/`.ics` 生成管线、`pytest` 单元测试及定时调度脚本，产出严格符合本文档契约的静态文件到 `web/public/data/`。
> - **前端 / Web 站点（Antigravity 负责）**：负责 `web/` 响应式网站（PWA），基于 `web/public/data/` 静态数据实现校省双报专区、竞赛日历（月历/时间轴）、学科类型与国内 A/B 类多维筛选、搜索、收藏、增量 `NEW` 提醒与日历订阅体验。

---

## 1. 产品定位与整体架构

面向高校学生（以**辽东学院校赛 + 辽宁省赛**为核心锚点，扩展**教育部/中国高等教育学会 84 项白名单赛事**及实测公开全国竞赛源）的全平台响应式竞赛日历与信息聚合网站。

### 1.1 为什么采用「静态前端 + 定时数据管线」架构

1. **全平台兼容、零安装门槛**：覆盖 Windows / Mac / Android / iOS / 微信群内打开，跳转原平台直接复用用户浏览器登录态与文件上传下载。
2. **零常驻后端运维成本**：定时脚本每日采集一次全网共享，不给高校服务器造成多人并发压力，静态产物可免费托管于 Cloudflare Pages / EdgeOne Pages / GitHub Pages 或任意 Nginx。
3. **规避浏览器 CORS 限制**：由 Python 定时管线统一抓取并编译为静态 JSON + `.ics`，前端纯读同源静态文件。
4. **国内/海外调度解耦**：管线脚本不强绑定 GitHub Actions；若高校站点屏蔽海外 IP，可将同一套 Python 脚本无缝部署到国内轻量服务器 / 云函数 / 校内定时机，再把产物同步至静态站。

### 1.2 推荐项目目录结构

建议在 `comp-web/` 目录（或独立 Git 仓库）组织代码，与原 Android 工程隔离：

```text
comp-web/
├── data/                              # 【后端/共同维护】静态权威参考配置
│   ├── whitelist_catalog.json         # 高教学会 84 项白名单目录 + 惯例月份 + 官网 + AB类参考
│   └── school_tier_overrides.json     # （可选）本校教务处 A/B 类认定覆写表
├── pipeline/                          # 【GPT 负责】Python 3.11+ 数据采集与生成管线
│   ├── requirements.txt
│   ├── sources/
│   │   ├── base.py                    # Source 抽象基类、超时/重试/故障隔离
│   │   ├── liaodong_school.py         # 辽东学院校赛抓取（移植已验证 44 页分页逻辑）
│   │   ├── liaoning_provincial.py     # 辽宁省赛 JSON API（移植 queryOngoing + 跨年窗口）
│   │   ├── external_public.py         # 经实测无反爬的外部公开源（可选）
│   │   └── rss_source.py              # 通用 RSS 2.0 / Atom 采集器（可选）
│   ├── core/
│   │   ├── models.py                  # 数据模型与契约校验
│   │   ├── date_parser.py             # 结构化日期解析与状态推断
│   │   ├── matcher.py                 # 校省双报清洗与一对一匹配（含高频简称同义词）
│   │   ├── classifier.py              # 学科多标签分类 + 白名单匹配 + AB 类参考分级
│   │   └── ics_builder.py             # RFC 5545 标准 .ics 日历订阅文件生成
│   ├── build_data.py                  # CLI 入口：采集 → 容错降级 → 匹配分类 → 输出静态产物
│   └── tests/                         # pytest 离线单元测试 + fixtures（严禁单测联网）
│       └── fixtures/
├── web/                               # 【前端负责】Vite + React 18 + TypeScript + Tailwind CSS
│   ├── public/
│   │   └── data/                      # 【唯一交接目录】后端写入，前端只读
│   │       ├── meta.json
│   │       ├── competitions.json
│   │       ├── catalog.json
│   │       └── calendar.ics
│   ├── src/
│   └── package.json
└── .github/workflows/
    └── sync-and-deploy.yml            # 定时同步 + pytest + 前端构建 + 静态发布
```

---

## 2. 前后端强数据契约（Contract-First）

> **铁律**：以下 4 个文件的路径、字段名、枚举值和空值语义为前后端唯一接口。任何一方如需变更字段，必须先同步更新本文档并递增 `schemaVersion`。

### 2.1 公共枚举定义

#### 学科方向 / 比赛类型（`CategoryId`，支持多标签数组）

| 枚举值 | 中文展示名 | 典型代表赛事 / 关键词 |
|---|---|---|
| `math_modeling` | 数学建模 | 全国大学生数学建模竞赛、美赛 MCM/ICM、华为杯、泰迪杯、统计建模、数学竞赛 |
| `electronics` | 电子 / 电赛 | 全国大学生电子设计竞赛（电赛）、嵌入式芯片与系统设计、集成电路、智能汽车、光电设计、单片机、大唐杯 |
| `software_algo` | 软件与算法 | 蓝桥杯、ACM-ICPC、CCPC、中国高校计算机大赛、计算机设计大赛、中国软件杯、信息安全、人工智能、智算、大数据 |
| `robotics_mech` | 机器人 / 机械 | RoboMaster、RoboCon、中国机器人大赛、睿抗 RAICOM、高校智能机器人创意大赛、机械创新设计、工程实践、先进成图 |
| `innovation_startup` | 创新创业 | 中国国际大学生创新大赛（原互联网+）、挑战杯、创青春、三创赛（电子商务）、学创杯、职业规划大赛 |
| `design_art` | 设计艺术 | 华灿奖、全国大学生广告艺术大赛、米兰设计周、未来设计师（NCDA）、三维数字化、建筑、书法、微电影 |
| `business_lang` | 经管 / 外语 | 外研社英语系列赛、市场调查与分析、物流设计、商业精英挑战赛、管理决策模拟、财会、金融、法学 |
| `other` | 其他 | 未命中以上方向的竞赛（仅当无其他分类命中时使用） |

#### 赛事参考级别（`TierId`）

| 枚举值 | 中文展示名 | 判定口径（严禁对未知赛事瞎猜！） |
|---|---|---|
| `national_a_ref` | 国内A类(参考) | 命中 `whitelist_catalog.json` 中标为头部核心国赛的条目（或本校覆写表指定为 A 类） |
| `national_b_ref` | 国内B类(参考) | 命中 `whitelist_catalog.json` 中其余高教学会白名单赛事（或本校覆写表指定为 B 类） |
| `provincial` | 省级赛事 | 来自辽宁省赛平台 `liaoning_provincial` 或主办方明确为省级教育厅/省赛组委会且未命中白名单 |
| `school` | 校级赛事 | 来自辽东学院校赛平台 `liaodong_school` 且未命中白名单/省赛 |
| `unclassified` | 未分级 | 来自第三方源且未命中白名单，**一律不得臆测 A/B 级** |

> **合规提示约束**：A/B 类划分在不同高校的保研/综测/学分目录中存在差异。前后端必须统一呈现“参考分级”定位，并在 UI 上注明：**“分级参考中国高等教育学会全国高校竞赛目录，实际认可以本校教务处最新目录为准”**。

#### 赛事状态（`StatusId`）

- `upcoming`：未开始（`today < startDate`）
- `ongoing`：进行中（`startDate <= today <= endDate`，或源码明确标注“报名中/进行中”）
- `ended`：已结束（`endDate < today`，或源码明确标注“已截止/已结束”）
- `unknown`：缺少可靠日期与状态文本，**不可猜测**

#### 来源分类（`SourceCategory`）

- `school`（校赛 / 校内通知）
- `provincial`（省赛 / 省厅通知）
- `national`（全国权威源 / 聚合源）
- `custom`（RSS / 自定义订阅）

---

### 2.2 文件一：`web/public/data/meta.json`

记录本次构建元信息与每个数据源的健康状态（用于前端展示“上次更新于 XX”、单源降级告警、数据统计）。

```json
{
  "schemaVersion": "1.0",
  "generatedAt": "2026-11-29T08:00:00+08:00",
  "timezone": "Asia/Shanghai",
  "counts": {
    "total": 393,
    "dualMatches": 18,
    "active": 42,
    "whitelistMatched": 65
  },
  "sources": [
    {
      "id": "liaodong_school",
      "name": "辽东学院校赛",
      "category": "school",
      "homeUrl": "https://sc.liaodongu.edu.cn/comp/front/comp/list",
      "status": "ok",
      "count": 303,
      "fetchedAt": "2026-11-29T07:59:40+08:00",
      "degradedFromCache": false,
      "message": "已同步全部 303 项公开校赛（44 页）"
    },
    {
      "id": "liaoning_provincial",
      "name": "辽宁省大创竞赛平台",
      "category": "provincial",
      "homeUrl": "https://cxcy.upln.cn/match",
      "status": "ok",
      "count": 90,
      "fetchedAt": "2026-11-29T07:59:12+08:00",
      "degradedFromCache": false,
      "message": "已同步 2026–2027 年公开省赛 90 项"
    }
  ]
}
```

`sources[].status` 枚举：
- `"ok"`：本次采集完整成功；
- `"partial"`：采集到部分数据但存在截断/不完整提示；
- `"fallback_cached"`：本次抓取失败，已自动回退保留上次成功快照（**绝不清空已有数据**）；
- `"error"`：本次失败且无历史快照可用。

---

### 2.3 文件二：`web/public/data/competitions.json`

主赛事列表与校省双报匹配结果。

```json
{
  "schemaVersion": "1.0",
  "generatedAt": "2026-11-29T08:00:00+08:00",
  "competitions": [
    {
      "id": "school:956",
      "title": "第十八届蓝桥杯全国软件和信息技术专业人才大赛",
      "url": "https://sc.liaodongu.edu.cn/comp/front/comp/info?id=956",
      "sourceId": "liaodong_school",
      "sourceName": "辽东学院校赛",
      "sourceCategory": "school",
      "organizer": "蓝桥杯全国大学生软件和信息技术大赛组委会",
      "year": 2026,
      "status": "ongoing",
      "registrationDeadline": null,
      "registrationDeadlineRaw": null,
      "startDate": "2026-10-28",
      "endDate": "2026-12-17",
      "scheduleText": "比赛时间：2026.10.28 至 2026.12.17",
      "categories": ["software_algo", "electronics"],
      "tier": "national_a_ref",
      "inNationalWhitelist": true,
      "catalogId": "lanqiao",
      "firstSeenAt": "2026-11-15T08:00:00+08:00"
    }
  ],
  "dualMatches": [
    {
      "id": "school:957__provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1",
      "displayTitle": "2026年辽宁省两岸新锐设计竞赛“华灿奖”",
      "schoolCompetitionId": "school:957",
      "provincialCompetitionId": "provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1",
      "score": 1.0
    }
  ]
}
```

**字段硬约束**：
1. `id` 必须**跨次运行稳定且确定**（如校赛取 `school:<query_id>`，省赛取 `provincial:<comId>`，其他源取 `<sourceId>:<sha256(url)[:12]>`），前端依赖此 `id` 存储用户收藏和“已阅/NEW”状态。
2. `url` 必须经过校验，仅允许 `http://` 或 `https://`。
3. `registrationDeadline` / `startDate` / `endDate` 必须为 `YYYY-MM-DD` 或 `null`；**严禁把 `endDate`（比赛结束日期）填入 `registrationDeadline`（报名截止日期）**。
4. `firstSeenAt`：管线读取上一次生成的 `competitions.json`，对已存在 `id` 沿用其旧 `firstSeenAt`，仅新出现的 `id` 写入本次 `generatedAt`（这样前端可结合用户上次访问时间，精准标出 `NEW` 新赛）。
5. `categories` 非空数组，至少含 1 项（未命中任何方向时填 `["other"]`）。

---

### 2.4 文件三：`web/public/data/catalog.json`

由 `data/whitelist_catalog.json` 经管线结合当年度真实抓取结果编译输出，支撑日历中的**「高教学会白名单常驻备赛年历」**与**「已发布当年通知点亮」**。

```json
{
  "schemaVersion": "1.0",
  "generatedAt": "2026-11-29T08:00:00+08:00",
  "catalogVersion": "中国高等教育学会全国普通高校大学生竞赛目录（84项参考）",
  "disclaimer": "国内 A/B 类为基于高教学会竞赛目录的通用参考分级，具体保研加分与创新学分认定请以本校教务处最新目录为准；备赛月份为往年惯例参考，不代表当年正式通知。",
  "items": [
    {
      "id": "cumcm",
      "canonicalName": "全国大学生数学建模竞赛",
      "aliases": ["数学建模", "高教社杯", "国赛数模", "数模国赛"],
      "categories": ["math_modeling"],
      "inNationalWhitelist": true,
      "referenceTier": "national_a_ref",
      "typicalSignupMonths": [6, 7, 8],
      "typicalEventMonths": [9],
      "officialUrl": "https://www.mcm.edu.cn/",
      "matchedCompetitionIds": []
    },
    {
      "id": "nuedc",
      "canonicalName": "全国大学生电子设计竞赛",
      "aliases": ["电赛", "全国电赛", "大学生电子设计"],
      "categories": ["electronics"],
      "inNationalWhitelist": true,
      "referenceTier": "national_a_ref",
      "typicalSignupMonths": [4, 5, 6],
      "typicalEventMonths": [7, 8],
      "officialUrl": "http://nuedc.xjtu.edu.cn/",
      "matchedCompetitionIds": []
    }
  ]
}
```

---

### 2.5 文件四：`web/public/data/calendar.ics`

标准 RFC 5545 iCalendar 文件，供苹果日历 / Android / Outlook / 飞书 / 钉钉直接订阅：

- 编码：UTF-8，行尾严格使用 `\r\n`（CRLF），超 75 字节行按 RFC 5545 折行；
- 头部包含：`BEGIN:VCALENDAR`、`VERSION:2.0`、`PRODID:-//CompHub//Competition Calendar//ZH`、`X-WR-CALNAME:高校竞赛日历`、`X-WR-TIMEZONE:Asia/Shanghai`；
- **事件收录规则**：
  - 仅收录 `competitions.json` 中**拥有明确真实日期**（`registrationDeadline` 或 `startDate`）的真实赛事（且过滤掉超过 180 天前已结束的旧归档，避免订阅日历臃肿）；
  - **严禁将 `catalog.json` 中的“往年惯例月份”写入 `.ics`**；
  - 有 `registrationDeadline` 时生成全天事件 `[报名截止] <title>`，附带提前 3 天与提前 1 天的 `VALARM`；
  - 有 `startDate` 时生成全天事件 `[比赛] <title>`（`DTSTART;VALUE=DATE` ~ `DTEND;VALUE=DATE`，注意 RFC 5545 全天事件的 `DTEND` 为**排他次日 `endDate + 1 day`**）；
  - `UID` 必须稳定幂等（如 `<id>-deadline@comphub`、`<id>-event@comphub`），防止用户日历每次刷新产生重复日程；
  - `DESCRIPTION` 内附主办方、参考级别、学科标签与详情链接，`URL` 字段填赛事详情 URL。

---

## 3. 后端 / 数据管线详细规格（GPT 任务书）

### 3.1 必须精准移植的两大核心真源

原 Android 仓库已经完成对两大真实平台的协议核验与样例固化，**GPT 必须直接参考以下既有文件实现 Python 版采集器，不要重新瞎猜接口**：

1. **辽东学院校赛（`pipeline/sources/liaodong_school.py`）**
   - 参考源码：[CompetitionPageParser.kt](../app/src/main/java/com/compbrowser/app/data/repo/CompetitionPageParser.kt)、[CompetitionRepository.kt#L120-L165](../app/src/main/java/com/compbrowser/app/data/repo/CompetitionRepository.kt#L120-L165)
   - 参考样本：[school-list.html](../app/src/test/resources/fixtures/school-list.html)
   - 采集规范：
     - 入口：`https://sc.liaodongu.edu.cn/comp/front/comp/list`
     - 解析内联 `<script>` 中的 `.pagination({ totalData, showData, current, ... })` 及翻页模板 `window.location.href = '...page=' + api.getCurrent() + '&title='`，同源安全校验；
     - 限制最大并发 ≤ 4，单页请求支持最多 2 次指数退避重试（超时 15s）；
     - 校验每页页码、总数一致及解析条目数；仅在完整通过时返回 `status = "ok"`；
     - 提取：`id`（取 query 参数 `id`，合成 `school:<id>`）、`title`、`url`（`/comp/front/comp/info?id=...`）、`organizer`（`.org span` 或 `主办方：` 后文本）、`scheduleText`（`比赛时间：...`）并解析 `startDate` / `endDate`；根据 `Asia/Shanghai` 当天日期推算 `status`。

2. **辽宁省赛（`pipeline/sources/liaoning_provincial.py`）**
   - 参考源码：[ProvincialCompetitionApi.kt](../app/src/main/java/com/compbrowser/app/data/repo/ProvincialCompetitionApi.kt)、[CompetitionRepository.kt#L167-L196](../app/src/main/java/com/compbrowser/app/data/repo/CompetitionRepository.kt#L167-L196)
   - 参考样本：[provincial-query-ongoing.json](../app/src/test/resources/fixtures/provincial-query-ongoing.json)
   - 采集规范：
     - 接口：`GET https://cxcy.upln.cn/provincial/match/competition/queryOngoing?year=<Y>&code=3&pageNo=<N>&pageSize=50&column=createTime&order=desc`
     - 详情：`https://cxcy.upln.cn/match/details?comId=<id>`，`id` 为 `provincial:<id>`；
     - **跨年防漏窗口**：按 `Asia/Shanghai` 当前日期：
       - 11–12 月：查 `[year, year + 1]`（次年若返回 0 条宽容跳过）；
       - 1–2 月：查 `[year - 1, year]`；
       - 3–10 月：查 `[year]`；
       - 多年度结果按 `id` 去重。
     - 严格校验 `success == true`、`result.records` 与 `result.total`，绝不把 401/错误响应伪装成空列表。

### 3.2 校省双报匹配算法（`pipeline/core/matcher.py`）

完整移植 [CompetitionMatcher.kt](../app/src/main/java/com/compbrowser/app/data/repo/CompetitionMatcher.kt) 并增强：
1. **年份防跨年误配**：提取标题中的 `20\d{2}`；标题无年份时兜底取 `year` / `startDate` / `endDate` / `registrationDeadline` 年份；两边均有年份且不一致直接跳过。
2. **噪声词剥离 + 高频简称同义词归一化**：
   - NFKC 规范化 + 小写化；
   - 先做高频同义词映射（如 `互联网+` / `国创赛` → `中国国际大学生创新`，`三创赛` → `电子商务创新创意创业`，`数模` → `数学建模`，`电赛` → `电子设计`）；
   - 再剥离年份、`第X届`、`关于举办/关于开展/普通高等学校/校内选拔赛/校内选拔/辽东学院/辽宁省/实施方案/大学生/全国/高校/校赛/省赛/通知/大赛/竞赛` 及非字母数字标点。
3. **相似度与一对一锁定**：
   - 清洗后长度 `< 3` 返回 `0.0`；
   - `score = max(包含度 ? 0.5 + 0.5 * minLen/maxLen : 0.0, 0.65 * bigram_dice + 0.35 * normalized_edit_similarity)`；
   - 阈值 `>= 0.65`，按 `(score DESC, school.id ASC, provincial.id ASC)` 贪心 1-to-1 锁定。

### 3.3 权威白名单目录与分类器（`data/whitelist_catalog.json` & `pipeline/core/classifier.py`）

- 在 `data/whitelist_catalog.json` 中内置中国高等教育学会竞赛目录主体（覆盖主流白名单赛事：数模、电赛、蓝桥杯、ACM-ICPC、国创赛、挑战杯、三创赛、智能车、RoboMaster/RoboCon、机械创新、工程实践、化工设计、先进成图、光电、集成电路、嵌入式、信安、计算机设计、中国高校计算机大赛、软件杯、广告艺术、华灿奖、米兰设计周、外研社英语、市场调查、物流设计等）。
- 分类器两级策略：
  1. 先与 `whitelist_catalog.json`（含 `canonicalName` 与 `aliases`）匹配 → 命中即写入 `inNationalWhitelist = true`、`catalogId`、`tier`（并应用 `school_tier_overrides.json` 若存在）、合并对应 `categories`；
  2. 未命中目录时，用确定性关键词规则表归类 `categories`（支持多标签），并按来源确定 `tier`（`provincial` / `school` / `unclassified`），**严禁把未知比赛胡乱标记为 A/B 类**。

### 3.4 外部公开源扩源纪律（防脆弱、防违规）

- 借鉴 GitHub 上 `tobyberry666/competition-calendar` 与 `Nemoyuzx/contest-ddl` 的多源插件架构，但**严守三条铁律**：
  1. **先实测、后编码**：新增任何外部源（如辽东学院教务处通知、辽宁省教育厅通知、赛氪公开页、我爱竞赛网等）前，必须实测返回 HTTP 200 且正文可直接提取真实标题与链接；
  2. **绝不绕过反爬/验证码**：遇到 WAF、Cloudflare Turnstile、滑块验证码或登录墙，**立即放弃抓取**，仅作为官网直达入口提供给前端导航；
  3. **单源故障隔离 + 快照降级**：`build_data.py` 必须读取现有 `web/public/data/competitions.json` 作为上一次快照。任一源抓取抛异常时，仅回退保留该源的上一次有效记录并在 `meta.json` 置 `status = "fallback_cached"`，确保其余源照常更新、整个管线不中断。

### 3.5 定时任务与部署兼容性

- `pipeline/build_data.py` 支持 CLI 参数：
  - `--out web/public/data`（输出目录）
  - `--prev web/public/data/competitions.json`（上次快照，用于继承 `firstSeenAt` 和单源降级）
  - `--sources all` 或逗号分隔指定源（方便国内外分源测试/运行）
- `.github/workflows/sync-and-deploy.yml`：
  - 支持 `schedule`（每日北京时间 08:00，即 `cron: "0 0 * * *"`）与 `workflow_dispatch` 手动触发；
  - 流程：`pytest` → 运行 `build_data.py` → 校验契约文件非空且有效 → 若数据有变化则 commit 产物 → 构建 `web/` 并发布静态页。
- 若实测 GitHub Actions 海外机房无法直连 `sc.liaodongu.edu.cn` / `cxcy.upln.cn`，同一套 `build_data.py` 可直接在**国内轻量服务器 / 云函数 / 校内机器** cron 运行并推送 `web/public/data/`。

### 3.6 后端必须交付的 `pytest` 单元测试（全部离线）

| 测试文件 | 必测内容 |
|---|---|
| `test_liaodong_school.py` | 复用真实 `school-list.html` fixture：验证 44 页/303 条分页识别、7 条卡片提取、`organizer` 提取、起止日期解析与状态推断、非法跨站翻页拒绝 |
| `test_liaoning_provincial.py` | 复用真实 `provincial-query-ongoing.json` fixture：验证 90 条总数解析、状态计算、登录失败 401 抛异常、跨年窗口（1月/6月/12月） |
| `test_matcher.py` | 跨年拒配、噪声词剥离、简称同义词正例（互联网+↔国创赛、电赛↔电子设计、数模↔数学建模）、纯噪声/短词防误配、1-to-1 贪心锁定 |
| `test_classifier.py` | 白名单精确命中、多标签归类（如蓝桥杯→软件+电子）、未知校赛归 `school` 而不瞎标 AB 类、本校覆写表生效 |
| `test_ics_builder.py` | CRLF 换行、RFC 5545 排他 `DTEND`（+1天）、稳定 `UID` 幂等性、报名截止含 `VALARM`、不输出惯例参考月份 |
| `test_pipeline_resilience.py` | 单源抛错时自动保留旧快照并标 `fallback_cached`、旧赛事 `firstSeenAt` 保持不变、新赛事写入新 `firstSeenAt`、输出 JSON 严格符合第 2 节 Schema |

---

## 4. 前端 / Web 站点详细规格（Antigravity 负责）

### 4.1 技术选型

- **技术栈**：`Vite + React 18 + TypeScript + Tailwind CSS` + `lucide-react` 图标 + PWA Manifest（支持添加到手机主屏幕）。
- **零运行时依赖**：纯静态编译产物 `web/dist/`，仅通过 `fetch('./data/*.json')` 读取同源静态契约数据，无需后端服务器。

### 4.2 页面结构与核心功能

1. **顶部导航与全局控制**：
   - 品牌标题 + 视图切换：**「赛事总览」** / **「竞赛日历」** / **「白名单目录」**；
   - 全局搜索框（实时匹配标题、主办方、别名）；
   - 数据同步状态指示（上次更新时间 + 点击展开各数据源健康详情与一键直达官网）；
   - **「订阅日历 (.ics)」**弹窗：一键复制 `.ics` 订阅地址、直接下载 `.ics` 文件、附 iOS / Android / Windows 简明订阅步骤；
   - 深色 / 浅色主题切换。

2. **「赛事总览」视图**：
   - **新发现提醒横幅**：对比用户 `localStorage` 中上次已阅时间 / 已见 `id` 集合，高亮展示「新发现 N 项赛事」（点击一键筛选或标记已阅）；
   - **「校省双报专区」置顶卡片组**：展示 `dualMatches`，每张卡片显示白名单/参考级别徽标、学科标签、时间节点，并列提供**「去校赛」**与**「去省赛」**外链按钮（`target="_blank" rel="noopener noreferrer"`）；
   - **多维组合筛选条**：
     - 级别筛选：`全部` / `国内A类(参考)` / `国内B类(参考)` / `高教学会白名单` / `省级` / `校级`；
     - 学科类型筛选：`全部` / `数学建模` / `电子/电赛` / `软件与算法` / `机器人/机械` / `创新创业` / `设计艺术` / `经管/外语`；
     - 状态与收藏开关：`隐藏已结束`、`仅看新增 NEW`、`仅看我收藏`、`按来源 Tab 切换`；
   - **竞赛卡片**：清晰展示标题、参考级别徽标、学科标签、状态徽标、主办方、独立展示报名截止与比赛时间（附倒计时天数）、收藏按钮、单条导出 `.ics` 按钮与官网直达链接。

3. **「竞赛日历」视图（核心防漏赛体验）**：
   - 复配顶部**学科类型 + 级别（A/B类/白名单）**多维筛选；
   - **月历网格 ↔ 年度时间轴** 双模式切换：
     - 月历网格：按月浏览，日期格子下方用**红点（报名截止）**、**绿点（比赛进行/开始）**标示；点击具体日期筛选当日赛事，未选日期默认展示当月全部赛事；
     - 年度时间轴：按 `近期即将截止 / 1月..12月` 分组展开，直观查看全年备赛节奏；
   - **白名单常驻备赛年历联动**：
     - 在当月下方展示「当月白名单备赛参考」（支持开关折叠），筛选如 `数学建模` 或 `电子/电赛` 时立即呈现对应常规报名/开赛月份的权威国赛；
     - 若 `matchedCompetitionIds` 非空 → 卡片高亮为**「当年通知已发布」**并附校赛/省赛直达按钮；
     - 若为空 → 虚线卡片清晰标注**「往年惯例月份 · 备赛参考（暂未检测到当年通知）」**并提供官网直达，提前组队不误期。

4. **「我的收藏与自定义网址」**（纯 `localStorage` 持久化）：
   - 收藏任意比赛集中跟进；
   - 支持用户自己添加专业小众赛事官网快捷入口，零后端即可个性化补漏。

---

## 5. 并行开发与联调验收流程

1. **阶段 1（契约冻结，当前已完成）**：前后端共同遵循本文档第 2 节的 4 个静态文件契约。
2. **阶段 2（并行开发）**：
   - **前端（我）**：初始化 `comp-web/web/`，先用基于真实 `school-list.html` 与 `provincial-query-ongoing.json` 样本构造的符合契约的本地演示数据完成全部页面、日历、筛选、双报与 `.ics` 导出功能，并通过 `npm run build` 验收。
   - **后端（GPT）**：按本文档第 3 节完成 `comp-web/data/`、`comp-web/pipeline/`、`pytest` 单元测试与 `.github/workflows/sync-and-deploy.yml`，实测跑出真实 `web/public/data/*` 四件套。
3. **阶段 3（零摩擦联调验收）**：
   - 将 GPT 生成的 `meta.json`、`competitions.json`、`catalog.json`、`calendar.ics` 放入 `comp-web/web/public/data/`；
   - 运行 `pytest` 全通过 + `npm run build` 无报错；
   - 实测：手机/电脑浏览器访问流畅、按「数学建模 / 电赛 / 国内A类(参考)」组合筛选准确、校省双报跳转正常、`.ics` 可被系统日历成功导入或订阅。
