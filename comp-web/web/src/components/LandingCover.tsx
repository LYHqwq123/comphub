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
  'https://drive.google.com/drive/folders/1SwZRHoP3gjyvTZpSAzdQrZZ5sHcgotHW?usp=sharing';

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

  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.2.4';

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
    <div className="relative isolate min-h-screen overflow-x-clip text-slate-900 dark:text-slate-100">
      {/* Ambient background matching main app + subtle editorial dot grid */}
      <div className="axolotl-bg" />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 opacity-45 dark:opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(31, 42, 54, 0.2) 1px, transparent 1.6px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Top Cover Navigation */}
      <header className="pt-safe glass-nav sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="brand-logo-badge flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
                  CompHub
                </span>
                <span className="rounded-md border border-brand-400/35 bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-brand-800 dark:text-brand-200">
                  v{appVersion}
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                高校竞赛日历与聚合站 · Web / Android
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={scrollToDownloads}
              className="glass-pill-btn hidden items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold sm:inline-flex"
            >
              <Download className="h-3.5 w-3.5 text-brand-600 dark:text-brand-300" />
              <span>下载 Android</span>
            </button>

            <button
              type="button"
              onClick={() => onEnterApp('overview')}
              className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold sm:px-4"
            >
              <span>进入竞赛站</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
              title={dark ? '切换到浅色模式' : '切换到深色模式'}
              className="glass-pill-btn flex h-8 w-8 items-center justify-center rounded-xl"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 px-4 pb-16 pt-7 sm:space-y-14 sm:px-6 sm:pt-11">
        {/* HERO COVER SECTION */}
        <section className="grid items-center gap-7 lg:grid-cols-12 lg:gap-10">
          {/* Left Copy & Entry */}
          <div className="space-y-5 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/75 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/10 dark:text-slate-200">
              <span className="h-2 w-2 rounded-full bg-[#FF5A36]" />
              <span>高校竞赛聚合 · 每日 08:00 自动同步</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-black leading-[1.12] tracking-tight text-slate-900 sm:text-5xl dark:text-white">
                <span className="tabular-nums text-[#FF5A36]">{totalCount}</span> 场比赛，
                <br />
                一部手机全装下。
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                聚合辽东学院校赛、辽宁省大创竞赛平台与高教学会{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {catalogCount} 项白名单参考目录
                </strong>
                。校省双报自动核对、AI 规则总结、截止提醒与{' '}
                <code className="rounded bg-slate-900/5 px-1.5 py-0.5 text-xs font-semibold dark:bg-white/10">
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
                className="glass-btn-primary group inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-bold shadow-lg transition-transform active:scale-[0.98] sm:text-base"
              >
                <span>进入在线竞赛站</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={scrollToDownloads}
                className="glass-pill-btn inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold sm:text-base"
              >
                <Smartphone className="h-4 w-4 text-brand-600 dark:text-brand-300" />
                <span>下载 Android App</span>
              </button>
            </div>

            {/* Quick Tab Jump + Remember Skip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span>直达模块：</span>
                <button
                  type="button"
                  onClick={() => onEnterApp('calendar')}
                  className="font-semibold text-slate-700 underline-offset-4 hover:text-brand-600 hover:underline dark:text-slate-200 dark:hover:text-brand-300"
                >
                  竞赛日历
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => onEnterApp('catalog')}
                  className="font-semibold text-slate-700 underline-offset-4 hover:text-brand-600 hover:underline dark:text-slate-200 dark:hover:text-brand-300"
                >
                  84项白名单
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => onEnterApp('tools')}
                  className="font-semibold text-slate-700 underline-offset-4 hover:text-brand-600 hover:underline dark:text-slate-200 dark:hover:text-brand-300"
                >
                  参赛工具箱
                </button>
              </div>

              <label className="inline-flex cursor-pointer select-none items-center gap-1.5 text-[11px] text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
                <input
                  type="checkbox"
                  checked={skipNextTime}
                  onChange={(e) => onToggleSkipNextTime(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-brand-500"
                />
                <span>下次直接进主站</span>
              </label>
            </div>

            {/* Live Stats Row */}
            <div className="grid grid-cols-3 gap-2.5 pt-2">
              <div className="glass-card rounded-2xl px-3.5 py-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">已同步赛事</p>
                <p className="tabular-nums mt-0.5 text-xl font-black text-slate-900 sm:text-2xl dark:text-white">
                  {totalCount}
                </p>
              </div>
              <div className="glass-card rounded-2xl px-3.5 py-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">校省双报配对</p>
                <p className="tabular-nums mt-0.5 text-xl font-black text-brand-600 sm:text-2xl dark:text-brand-300">
                  {dualMatchCount}
                </p>
              </div>
              <div className="glass-card rounded-2xl px-3.5 py-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">白名单命中</p>
                <p className="tabular-nums mt-0.5 text-xl font-black text-slate-900 sm:text-2xl dark:text-white">
                  {whitelistCount}
                </p>
              </div>
            </div>
          </div>

          {/* Right 16:9 Cinema Video Showcase */}
          <div className="lg:col-span-7">
            <div className="glass-panel relative overflow-hidden rounded-[26px] p-2.5 shadow-2xl sm:p-3.5">
              {/* Top cinema chrome bar */}
              <div className="mb-2.5 flex items-center justify-between px-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-2 w-2 rounded-full bg-[#FF5A36]" />
                  <span>CompHub 20 秒官方宣传片</span>
                  <span className="hidden rounded bg-slate-900/5 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 sm:inline dark:bg-white/10 dark:text-slate-300">
                    1080P · 30FPS
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10"
                    title="从头重播"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span className="hidden sm:inline">重播</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10"
                    title={soundEnabled ? '静音' : '开启声音'}
                  >
                    {soundEnabled ? (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-[#FF5A36]" />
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
              <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#E9EEF2] ring-1 ring-slate-900/10 dark:ring-white/10">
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
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-slate-900/55 via-slate-900/15 to-transparent p-3.5 sm:p-5">
                    <div className="hidden text-xs font-medium text-white/90 drop-shadow sm:block">
                      静音循环预览中 · 点击开启配乐从头观看
                    </div>
                    <button
                      type="button"
                      onClick={handleWatchWithSound}
                      className="pointer-events-auto ml-auto inline-flex items-center gap-2 rounded-full bg-slate-900/85 px-4 py-2 text-xs font-bold text-white shadow-lg ring-1 ring-white/25 backdrop-blur-md transition hover:scale-[1.03] hover:bg-[#FF5A36] sm:px-5 sm:py-2.5 sm:text-sm"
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

        {/* ANDROID APK DOWNLOAD CHANNELS */}
        <section
          ref={downloadRef}
          id="download-apk"
          className="glass-panel scroll-mt-20 rounded-[28px] p-5 sm:p-8"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200/70 pb-5 md:flex-row md:items-end dark:border-white/10">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-400/35 bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-700 dark:text-brand-200">
                <Smartphone className="h-3.5 w-3.5" />
                <span>Android 正式版 · CompHub-v{appVersion}-release.apk</span>
              </div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                下载 Android 客户端
              </h2>
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
                本站不托管安装包文件，请选择以下任一高速网盘或 GitHub 官方渠道获取最新正式签名 APK；电脑或 iOS 用户可直接点击上方进入 Web 端使用。
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300">
                固定发布签名 · 支持覆盖升级
              </span>
            </div>
          </div>

          <div className="mt-5 grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
            {/* 1. Quark Pan */}
            <div className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
                    <CloudDownload className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-[#FF5A36]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#FF5A36]">
                    国内高速推荐
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  夸克网盘
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  直达 <code className="text-[11px]">CompHub-v1.2.4-release.apk</code>，无需提取码，手机端复制口令后打开夸克 App 即可获取。
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={QUARK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  <span>打开夸克网盘下载</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void copyText('quark', QUARK_SHARE_TEXT, '已复制夸克分享口令，打开夸克 App 即可保存')
                  }
                  className="glass-pill-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  {copiedKey === 'quark' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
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
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-300">
                    <FolderDown className="h-5 w-5" />
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('baidu-pwd', BAIDU_PWD, `已复制百度网盘提取码：${BAIDU_PWD}`)}
                    className="inline-flex items-center gap-1 rounded-full border border-blue-400/35 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 hover:bg-blue-500/20 dark:text-blue-200"
                    title="点击复制提取码"
                  >
                    <span>提取码：{BAIDU_PWD}</span>
                    {copiedKey === 'baidu-pwd' ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  百度网盘
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  链接已附带提取码 <strong className="font-mono text-slate-800 dark:text-slate-200">{BAIDU_PWD}</strong>，点击直达或复制整段后打开百度网盘手机 App。
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={BAIDU_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
                >
                  <span>打开百度网盘</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void copyText('baidu', BAIDU_SHARE_TEXT, '已复制百度网盘链接与提取码 2xpz')
                  }
                  className="glass-pill-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  {copiedKey === 'baidu' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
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
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    <Download className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    海外 / 备用直链
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  Google Drive
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Google 云端硬盘公开共享目录，免客户端限速，适合校园国际出口或海外网络直接下载。
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={GDRIVE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <span>前往 Google Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => void copyText('gdrive', GDRIVE_URL, '已复制 Google Drive 目录链接')}
                  className="glass-pill-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  {copiedKey === 'gdrive' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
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
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/10 text-slate-800 dark:bg-white/15 dark:text-white">
                    <Github className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-slate-900/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-white/15 dark:text-slate-200">
                    开源官方构建
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  GitHub Releases
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  由 GitHub Actions 云端自动构建并校验签名，同步支持 App 内「检查 APK 更新」与源码查阅。
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                >
                  <span>前往 GitHub Releases</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-pill-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  <Github className="h-3.5 w-3.5" />
                  <span>查看开源仓库</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom quick enter footer */}
        <footer className="flex flex-col items-center justify-between gap-4 border-t border-white/50 pt-6 text-center text-xs text-slate-500 sm:flex-row sm:text-left dark:border-white/10 dark:text-slate-400">
          <div>
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              CompHub · 高校竞赛日历与聚合站（Web + Android）
            </p>
            <p className="mt-0.5 text-[11px]">
              数据来源均为公开教务与省赛页面，报名资格与截止时间请以各主办方官网为准。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onEnterApp('overview')}
            className="glass-pill-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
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
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/15 text-brand-700 dark:text-brand-200">
          <Icon className="h-4 w-4" />
        </span>
        <span className="font-mono text-xs font-bold text-[#FF5A36]">{badge}</span>
      </div>
      <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{desc}</p>
    </div>
  );
}
