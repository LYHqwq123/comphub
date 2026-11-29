# CompBrowser · 竞赛浏览器

原生 Android MVP：Kotlin、Jetpack Compose、Android WebView。支持 Android 10（API 29）及以上。

## 已实现

- 首页独立展示「校省双报专区」，按年份、标题清洗、Dice 与编辑距离进行一对一匹配；提供校赛/省赛列表、平台入口、任意 HTTP(S) 网址直达。
- 校赛代理手动开关、HTTP/SOCKS5 节点配置及 TCP 端口检测；只有校赛域名及其子域走代理，省赛、微信和其他网址直连。
- 浏览器地址编辑、网页历史优先返回、桌面 UA、登录 Cookie、第三方 Cookie、认证弹窗、外部 App 链接及文件上传（支持多选、取消回调）。
- 直连附件交给 DownloadManager；校赛代理附件通过 OkHttp 流式写入 Downloads；处理 Cookie、User-Agent、重定向和中文文件名。支持 blob/data 文件分块导出与长按图片保存到相册。
- 真实省赛 JSON 分页接口、校赛 HTML 列表解析、动态页面离屏 WebView 兜底、五分钟缓存及明确的失败/不完整列表提示。没有预置演示赛事。

## 构建

需要 JDK 17、Android SDK Platform 35、Build Tools 35.0.0。Gradle 8.9 Wrapper 已随工程提供，并配置官方分发包的 SHA-256 校验。

1. 用 Android Studio 打开本目录，安装上述 SDK 组件并完成 Gradle 同步。
2. 点击 Run，在 Android 10+ 设备/模拟器运行；或在 PowerShell 执行：

   ```powershell
   .\gradlew.bat :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest
   ```

3. 调试安装包输出：`app/build/outputs/apk/debug/app-debug.apk`。

命令行构建需在 `local.properties` 设置 `sdk.dir=C:/你的路径/Android/Sdk`，或设置 `ANDROID_HOME`。本机临时工具链位于忽略目录 `.tools/`，不属于可分发源码。Gradle 依赖下载所需的电脑代理与 App 内的校赛代理分别配置；不要把电脑的 `127.0.0.1` 当作手机代理地址。

## 使用

首页自动更新赛事；无法读取时可直接打开平台首页登录/查看。比赛时间与报名截止分别显示，缺失的报名截止不会由比赛结束时间推算。匹配结果供核对，两平台的报名资格和实际截止以网页为准。

需要校赛代理时：先在手机开启代理客户端，进入设置选择协议、主机与端口，测试并保存，然后打开「校赛代理」。默认 `socks5://127.0.0.1:10808`。使用电脑节点需填电脑的局域网 IP，且该客户端允许局域网连接。

端口检测只确认 TCP 可连接，不验证代理协议、节点出口和网站可达性。WebView 必须支持 `PROXY_OVERRIDE` 和 `PROXY_OVERRIDE_REVERSE_BYPASS`；不支持时会拒绝开启并提示更新 Android System WebView，避免扩大代理范围。切换代理或桌面 UA 会刷新当前网页，请在填写报名表之前完成设置。

这里的直连指不经过本 App 配置的代理；手机系统 VPN 的底层路由仍由该 VPN 决定。

文件默认保存到系统 Downloads；二维码图片保存到 `Pictures/CompBrowser`。不申请存储、相机或麦克风权限。上传使用系统文件选择器。blob 导出按 32 KB 分块、最大 512 MB，导航取消时清理临时文件。系统 DownloadManager 管理的下载可在通知栏查看；App 内代理下载不具备进程终止后的断点续传能力。

## 数据源与维护

省赛已于 2026-11-15 从电脑网络验证，当前年度全部列表为两页共 90 个唯一赛事：

```text
GET https://cxcy.upln.cn/provincial/match/competition/queryOngoing
    ?year=<当前上海年份>&code=3&pageNo=1&pageSize=50
详情：https://cxcy.upln.cn/match/details?comId=<id>
```

接口来自平台实际发布的 `app.6230d9a3.js` 和 `chunk-0d59db06.473e0bfe.js`，没有猜测私有接口。单元测试 fixture 只保留公开列表字段。`/match` 当时返回 HTTP 404 但正文是可渲染的 Vue 壳；浏览器仅在确认该壳已正常渲染后清除对应提示。

校赛入口：`https://sc.liaodongu.edu.cn/comp/front/comp/list`，真实详情路由为 `/comp/front/comp/info?id=...`。已读取页面声明的 `totalData=303`、`showData=7` 和分页回调 `/comp/front/comp/list?page=N&title=`，核对 44 页共 303 个唯一赛事。App 以最多 4 个并发请求读取分页，并校验页号、数量和唯一链接；无法完整读取时显示缓存/错误，不把首屏当成全部。平台改版时优先更新 `ProvincialCompetitionApi.kt` / `CompetitionPageParser.kt`，离屏渲染用于兜底。

## 验证

- JVM 测试覆盖：年份/相似度/一对一匹配、真实列表解析、代理逐域路由、跨站 Cookie 隔离、代理切换取消回滚、TCP 探测、文件名和地址校验。
- `python scripts/verify-project.py`：离线核对 Manifest、SDK、Wrapper 等工程约束。
- `app/src/androidTest/`：两项无外网 fixture 测试，验证真实 WebView blob 分块字节和导航取消清理。连接设备后运行 `./gradlew connectedDebugAndroidTest`。
- 本次实际构建结果与未完成的设备验收见 [验收记录](docs/acceptance.md)。未连接设备时，编译设备测试不等于运行通过。

## 工程结构

```text
app/src/main/java/com/compbrowser/app/
  MainActivity.kt
  data/model/       # 赛事与匹配结果
  data/network/     # 代理设置、WebView 切换、OkHttp 分流
  data/repo/        # 真实抓取、缓存、DOM 兜底、名称匹配
  ui/home/          # 首页、代理弹窗、状态管理
  ui/browser/       # WebView、上传下载、blob 导出
  ui/theme/         # Material 3 配色
```

原始需求：[规格书](docs/compbrowser_codex_spec.md)。本实现将示例的全局代理+bypass 收紧为校赛域名白名单，其他域名始终直连；最低系统选 API 29，以直接使用 MediaStore 公共下载目录。

Android 官方说明：[ProxyController](https://developer.android.com/reference/androidx/webkit/ProxyController)、[reverse bypass](https://developer.android.com/reference/androidx/webkit/ProxyConfig.Builder#setReverseBypassEnabled(boolean))、[AGP 8.7 与构建工具兼容性](https://developer.android.com/build/releases/agp-8-7-0-release-notes)。
