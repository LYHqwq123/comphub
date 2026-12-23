import { useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarDays,
  Check,
  CloudDownload,
  Copy,
  Download,
  ExternalLink,
  FolderDown,
  Github,
  Layers,
  Moon,
  Play,
  RotateCcw,
  Smartphone,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActiveTab } from '../types/contract';

const QUARK_URL = 'https://pan.quark.cn/s/a3bead552699';
const QUARK_SHARE_TEXT =
  '我用夸克网盘给你分享了「CompHub-v1.2.4-release .apk」，点击链接或复制整段内容，打开「夸克APP」即可获取。\n链接：https://pan.quark.cn/s/a3bead552699';

const BAIDU_URL = 'https://pan.baidu.com/s/1Bx1NE-nzz-Xx8t9rMr_l_Q?pwd=2xpz';
const BAIDU_PWD = '2xpz';
const BAIDU_SHARE_TEXT =
  '通过网盘分享的文件：CompHub-v1.2.4-release .apk\n链接: https://pan.baidu.com/s/1Bx1NE-nzz-Xx8t9rMr_l_Q?pwd=2xpz 提取码: 2xpz';

const GDRIVE_URL =
  'https://drive.google.com/drive/folders/1rCFEFJsBdbIGdcdB97LsER_RjNoB0JrS?usp=sharing';

const GITHUB_RELEASES_URL = 'https://github.com/LYHqwq123/comphub/releases/latest';
const GITHUB_REPO_URL = 'https://github.com/LYHqwq123/comphub';

const PROMO_VIDEO_SRC = './promo/comphub-promo.mp4';
const PROMO_POSTER_SRC = './promo/comphub-poster.jpg';

export interface LandingCoverProps {
  totalCount: number;
  dualMatchCount: number;
  whitelistCount: number;
  catalogCount: number;
  dark: boolean;
  skipNextTime: boolean;
  onToggleSkipNextTime: (next: boolean) => void;
  onToggleTheme: () => void;
  onEnterApp: (tab?: ActiveTab) => void;
  onNotifyToast: (message: string) => void;
}

export function LandingCover({
  totalCount,
  dualMatchCount,
  whitelistCount,
  catalogCount,
  dark,
  skipNextTime,
  onToggleSkipNextTime,
  onToggleTheme,
  onEnterApp,
  onNotifyToast,
}: LandingCoverProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const downloadRef = useRef<HTMLElement>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.2.6';

  const copyText = async (key: string, text: string, toastText: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopiedKey(key);
      onNotifyToast(toastText);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      onNotifyToast('复制失败，请长按链接手动复制');
    }
  };

  const handleWatchWithSound = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.currentTime = 0;
    setSoundEnabled(true);
    setIsPlaying(true);
    void v.play().catch(() => {
      // Fallback if browser blocks unmuted replay
      v.muted = true;
      setSoundEnabled(false);
    });
  };

  const handleToggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    const nextMuted = !v.muted;
    v.muted = nextMuted;
    setSoundEnabled(!nextMuted);
    if (!nextMuted && v.paused) {
      void v.play().catch(() => {});
    }
  };

  const handleReplay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    void v.play().catch(() => {});
    setIsPlaying(true);
  };

  const scrollToDownloads = () => {
    downloadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="relative isolate min-h-screen overflow-x-clip text-[#1D1D1F] dark:text-[#F5F5F7]">
      {/* Flat Apple Grouped Canvas */}
      <div className="axolotl-bg" />

      {/* Top Cover Navigation */}
      <header className="pt-safe glass-nav sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="brand-logo-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-white sm:h-9 sm:w-9">
              <CalendarDays className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
            </span>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#1D1D1F] sm:text-base dark:text-[#F5F5F7]">
                  CompHub
                </span>
                <span className="rounded-md bg-black/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6E73] dark:bg-white/[0.1] dark:text-[#98989D]">
                  v{appVersion}
                </span>
              </div>
              <p className="hidden text-[11px] text-[#8E8E93] sm:block">
                高校竞赛日历与聚合站 · Web / Android
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={scrollToDownloads}
              className="glass-pill-btn hidden items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium sm:inline-flex"
            >
              <Download className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
              <span>下载 Android</span>
            </button>

            <button
              type="button"
              onClick={() => onEnterApp('overview')}
              className="glass-btn-primary inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-1.5 text-xs sm:px-4"
            >
              <span>进入竞赛站</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
              title={dark ? '切换到浅色模式' : '切换到深色模式'}
              className="glass-pill-btn flex h-8 w-8 items-center justify-center rounded-[10px]"
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-12 px-4 pb-16 pt-8 sm:space-y-16 sm:px-6 sm:pt-12">
        {/* HERO COVER SECTION */}
        <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Copy & Entry */}
          <div className="space-y-5 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-xs font-medium text-[#6E6E73] dark:border-white/[0.1] dark:bg-[#1C1C1E] dark:text-[#98989D]">
              <span className="h-2 w-2 rounded-full bg-[#34C759]" />
              <span>高校竞赛聚合 · 每日 08:00 自动同步</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl dark:text-[#F5F5F7]">
                <span className="tabular-nums text-brand-600 dark:text-brand-400">{totalCount}</span> 场比赛，
                <br />
                一部手机全装下。
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[#6E6E73] sm:text-[15px] dark:text-[#98989D]">
                聚合辽东学院校赛、辽宁省大创竞赛平台与高教学会{' '}
                <strong className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {catalogCount} 项白名单参考目录
                </strong>
                。校省双报自动核对、AI 规则总结、截止提醒与{' '}
                <code className="rounded bg-black/[0.06] px-1.5 py-0.5 text-xs font-medium text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#F5F5F7]">
                  .ics
                </code>{' '}
                日历订阅，打开网页即用，也可安装 Android 端直连省赛。
              </p>
            </div>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onEnterApp('overview')}
                className="glass-btn-primary group inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm sm:text-[15px]"
              >
                <span>进入在线竞赛站</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={scrollToDownloads}
                className="glass-pill-btn inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium sm:text-[15px]"
              >
                <Smartphone className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                <span>下载 Android App</span>
              </button>
            </div>

            {/* Quick Tab Jump + Remember Skip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-[#6E6E73] dark:text-[#98989D]">
              <div className="flex flex-wrap items-center gap-2">
                <span>直达模块：</span>
                <button
                  type="button"
                  onClick={() => onEnterApp('calendar')}
                  className="font-medium text-brand-600 underline-offset-4 hover:underline dark:text-brand-400"
                >
                  竞赛日历
                </button>
                <span className="text-[#C7C7CC] dark:text-[#48484A]">·</span>
                <button
                  type="button"
                  onClick={() => onEnterApp('catalog')}
                  className="font-medium text-brand-600 underline-offset-4 hover:underline dark:text-brand-400"
                >
                  84项白名单
                </button>
                <span className="text-[#C7C7CC] dark:text-[#48484A]">·</span>
                <button
                  type="button"
                  onClick={() => onEnterApp('tools')}
                  className="font-medium text-brand-600 underline-offset-4 hover:underline dark:text-brand-400"
                >
                  参赛工具箱
                </button>
              </div>

              <label className="inline-flex cursor-pointer select-none items-center gap-1.5 text-[11px] text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#98989D] dark:hover:text-[#F5F5F7]">
                <input
                  type="checkbox"
                  checked={skipNextTime}
                  onChange={(e) => onToggleSkipNextTime(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-brand-600"
                />
                <span>下次直接进主站</span>
              </label>
            </div>

            {/* Live Stats Row */}
            <div className="grid grid-cols-3 gap-2.5 pt-2">
              <div className="glass-card rounded-2xl px-3.5 py-3">
                <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">已同步赛事</p>
                <p className="tabular-nums mt-0.5 text-xl font-bold tracking-tight text-[#1D1D1F] sm:text-2xl dark:text-[#F5F5F7]">
                  {totalCount}
                </p>
              </div>
              <div className="glass-card rounded-2xl px-3.5 py-3">
                <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">校省双报配对</p>
                <p className="tabular-nums mt-0.5 text-xl font-bold tracking-tight text-brand-600 sm:text-2xl dark:text-brand-400">
                  {dualMatchCount}
                </p>
              </div>
              <div className="glass-card rounded-2xl px-3.5 py-3">
                <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">白名单命中</p>
                <p className="tabular-nums mt-0.5 text-xl font-bold tracking-tight text-[#1D1D1F] sm:text-2xl dark:text-[#F5F5F7]">
                  {whitelistCount}
                </p>
              </div>
            </div>
          </div>

          {/* Right 16:9 Clean Apple Video Showcase */}
          <div className="lg:col-span-7">
            <div className="glass-panel relative overflow-hidden rounded-2xl p-2.5 sm:p-3">
              {/* Top minimal window bar */}
              <div className="mb-2 flex items-center justify-between px-1.5 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-2 w-2 rounded-full bg-brand-600 dark:bg-brand-400" />
                  <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    CompHub 20 秒官方宣传片
                  </span>
                  <span className="hidden rounded bg-black/[0.05] px-1.5 py-0.5 text-[10px] text-[#6E6E73] sm:inline dark:bg-white/[0.08] dark:text-[#98989D]">
                    1080P · 30FPS
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#98989D] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
                    title="从头重播"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span className="hidden sm:inline">重播</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#98989D] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
                    title={soundEnabled ? '静音' : '开启声音'}
                  >
                    {soundEnabled ? (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                        <span>有声</span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="h-3.5 w-3.5" />
                        <span>静音预览</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Video viewport */}
              <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#E5E5EA] ring-1 ring-black/[0.08] dark:bg-[#2C2C2E] dark:ring-white/[0.08]">
                <video
                  ref={videoRef}
                  src={PROMO_VIDEO_SRC}
                  poster={PROMO_POSTER_SRC}
                  autoPlay
                  muted={!soundEnabled}
                  loop={!soundEnabled}
                  playsInline
                  controls={soundEnabled}
                  preload="metadata"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  className="h-full w-full object-cover"
                />

                {/* Unmute & Watch CTA overlay while muted autoplay is running */}
                {!soundEnabled && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/50 via-black/15 to-transparent p-3.5 sm:p-5">
                    <div className="hidden text-xs font-medium text-white/90 sm:block">
                      静音循环预览中 · 点击开启配乐从头观看
                    </div>
                    <button
                      type="button"
                      onClick={handleWatchWithSound}
                      className="pointer-events-auto ml-auto inline-flex items-center gap-2 rounded-full bg-[#1D1D1F]/85 px-4 py-2 text-xs font-semibold text-white shadow-md ring-1 ring-white/20 backdrop-blur-md transition hover:bg-brand-600 sm:px-5 sm:py-2.5 sm:text-sm"
                    >
                      <Play className="h-3.5 w-3.5 fill-current sm:h-4 sm:w-4" />
                      <span>{isPlaying ? '开启声音 · 从头播放' : '有声播放宣传片'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* FEATURE HIGHLIGHTS */}
        <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <FeatureCard
            icon={Trophy}
            badge="01"
            title="校省双报自动配对"
            desc="同一场比赛同时存在校赛与省赛入口时自动配对置顶，一键双端核对彻底防漏报。"
          />
          <FeatureCard
            icon={Award}
            badge="02"
            title="84 项白名单目录"
            desc="内置高教学会参考目录、A/B 类参考分级与历年备赛月份，提前规划全年参赛节奏。"
          />
          <FeatureCard
            icon={Sparkles}
            badge="03"
            title="AI 赛事规则总结"
            desc="按需抓取官网正文，一键生成参赛对象、时间节点与评审要点，双报支持对比总结。"
          />
          <FeatureCard
            icon={Layers}
            badge="04"
            title="Web + Android 双端协同"
            desc="网页端免安装即开即用并支持 .ics 日历订阅；Android 端直连省赛接口并带本地截止提醒。"
          />
        </section>

        {/* ANDROID APK DOWNLOAD CHANNELS (Unboxed on Tier 0 canvas) */}
        <section ref={downloadRef} id="download-apk" className="scroll-mt-20 space-y-5">
          <div className="flex flex-col justify-between gap-4 border-b border-black/[0.08] pb-4 md:flex-row md:items-end dark:border-white/[0.1]">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-600/10 px-3 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-400/15 dark:text-brand-300">
                <Smartphone className="h-3.5 w-3.5" />
                <span>Android 正式版 · CompHub-v{appVersion}-release.apk</span>
              </div>
              <h2 className="text-xl font-bold tracking-[-0.02em] text-[#1D1D1F] sm:text-2xl dark:text-[#F5F5F7]">
                下载 Android 客户端
              </h2>
              <p className="text-xs leading-relaxed text-[#6E6E73] sm:text-sm dark:text-[#98989D]">
                本站不托管安装包文件，请选择以下任一高速网盘或 GitHub 官方渠道获取最新正式签名 APK；电脑或 iOS 用户可直接点击上方进入 Web 端使用。
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#34C759]/15 px-2.5 py-1 font-medium text-[#1D7A38] dark:bg-[#30D158]/15 dark:text-[#6EE78F]">
                固定发布签名 · 支持覆盖升级
              </span>
            </div>
          </div>

          <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
            {/* 1. Quark Pan */}
            <div className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#64B5FF]">
                    <CloudDownload className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-brand-600/10 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-400/15 dark:text-brand-300">
                    国内高速推荐
                  </span>
                </div>
                <h3 className="mt-3 text-[15px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  夸克网盘
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] dark:text-[#98989D]">
                  直达 <code className="text-[11px]">CompHub-v1.2.4-release.apk</code>，无需提取码，手机端复制口令后打开夸克 App 即可获取。
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={QUARK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs"
                >
                  <span>打开夸克网盘下载</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void copyText('quark', QUARK_SHARE_TEXT, '已复制夸克分享口令，打开夸克 App 即可保存')
                  }
                  className="glass-pill-btn inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium"
                >
                  {copiedKey === 'quark' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#34C759]" />
                      <span>已复制夸克口令</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>复制分享口令</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 2. Baidu Netdisk */}
            <div className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#64B5FF]">
                    <FolderDown className="h-5 w-5" />
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('baidu-pwd', BAIDU_PWD, `已复制百度网盘提取码：${BAIDU_PWD}`)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#005BBF] transition-colors hover:bg-[#007AFF]/20 dark:bg-[#0A84FF]/20 dark:text-[#64B5FF]"
                    title="点击复制提取码"
                  >
                    <span>提取码：{BAIDU_PWD}</span>
                    {copiedKey === 'baidu-pwd' ? (
                      <Check className="h-3 w-3 text-[#34C759]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
                <h3 className="mt-3 text-[15px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  百度网盘
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] dark:text-[#98989D]">
                  链接已附带提取码 <strong className="font-mono text-[#1D1D1F] dark:text-[#F5F5F7]">{BAIDU_PWD}</strong>，点击直达或复制整段后打开百度网盘手机 App。
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={BAIDU_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#0071E3] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#005BBF]"
                >
                  <span>打开百度网盘</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void copyText('baidu', BAIDU_SHARE_TEXT, '已复制百度网盘链接与提取码 2xpz')
                  }
                  className="glass-pill-btn inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium"
                >
                  {copiedKey === 'baidu' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#34C759]" />
                      <span>已复制链接与提取码</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>复制链接 + 提取码</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 3. Google Drive */}
            <div className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34C759]/15 text-[#1D7A38] dark:bg-[#30D158]/15 dark:text-[#6EE78F]">
                    <Download className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-[#34C759]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#1D7A38] dark:bg-[#30D158]/15 dark:text-[#6EE78F]">
                    海外 / 备用直链
                  </span>
                </div>
                <h3 className="mt-3 text-[15px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Google Drive
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] dark:text-[#98989D]">
                  Google 云端硬盘公开共享目录，免客户端限速，适合校园国际出口或海外网络直接下载。
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={GDRIVE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#1E7E34] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#176529]"
                >
                  <span>前往 Google Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => void copyText('gdrive', GDRIVE_URL, '已复制 Google Drive 目录链接')}
                  className="glass-pill-btn inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium"
                >
                  {copiedKey === 'gdrive' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#34C759]" />
                      <span>已复制目录链接</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>复制分享链接</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 4. GitHub Releases */}
            <div className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/[0.06] text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#F5F5F7]">
                    <Github className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-black/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#6E6E73] dark:bg-white/[0.1] dark:text-[#98989D]">
                    开源官方构建
                  </span>
                </div>
                <h3 className="mt-3 text-[15px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  GitHub Releases
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] dark:text-[#98989D]">
                  由 GitHub Actions 云端自动构建并校验签名，同步支持 App 内「检查 APK 更新」与源码查阅。
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#1D1D1F] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3A3A3C] dark:bg-[#F5F5F7] dark:text-[#1D1D1F] dark:hover:bg-white"
                >
                  <span>前往 GitHub Releases</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-pill-btn inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium"
                >
                  <Github className="h-3.5 w-3.5" />
                  <span>查看开源仓库</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom quick enter footer */}
        <footer className="flex flex-col items-center justify-between gap-4 border-t border-black/[0.08] pt-6 text-center text-xs text-[#8E8E93] sm:flex-row sm:text-left dark:border-white/[0.1]">
          <div>
            <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              CompHub · 高校竞赛日历与聚合站（Web + Android）
            </p>
            <p className="mt-0.5 text-[11px]">
              数据来源均为公开教务与省赛页面，报名资格与截止时间请以各主办方官网为准。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onEnterApp('overview')}
            className="glass-pill-btn inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
          >
            <span>跳过封面，直接进入 Web 竞赛站</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </footer>
      </main>
    </div>
  );
}

function FeatureCard({
  icon: Icon,
  badge,
  title,
  desc,
}: {
  icon: typeof Trophy;
  badge: string;
  title: string;
  desc: string;
}) {
  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600/10 text-brand-600 dark:bg-brand-400/15 dark:text-brand-400">
          <Icon className="h-4 w-4" />
        </span>
        <span className="tabular-nums font-mono text-[11px] font-semibold text-[#8E8E93]">
          {badge}
        </span>
      </div>
      <h3 className="mt-3 text-sm font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-[#F5F5F7]">
        {title}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] dark:text-[#98989D]">{desc}</p>
    </div>
  );
}
