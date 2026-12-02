import { useEffect, useRef } from 'react';
import {
  Award,
  Bookmark,
  CalendarDays,
  CalendarPlus,
  Compass,
  Moon,
  PlayCircle,
  Radio,
  RefreshCw,
  Search,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import type { ActiveTab, MetaDocument } from '../types/contract';

interface HeaderProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  query: string;
  onQueryChange: (value: string) => void;
  meta: MetaDocument;
  isMockFallback: boolean;
  favoriteCount: number;
  newCount: number;
  dark: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onToggleTheme: () => void;
  onOpenSubscribe: () => void;
  onOpenSources: () => void;
  onOpenCover?: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string; mobileLabel: string; icon: typeof Compass }[] = [
  { id: 'overview', label: '赛事总览', mobileLabel: '总览', icon: Compass },
  { id: 'calendar', label: '竞赛日历', mobileLabel: '日历', icon: CalendarDays },
  { id: 'catalog', label: '白名单目录', mobileLabel: '目录', icon: Award },
  { id: 'tools', label: '工具箱', mobileLabel: '工具', icon: Wrench },
  { id: 'my', label: '我的与书签', mobileLabel: '我的', icon: Bookmark },
];

export function Header({
  activeTab,
  onChangeTab,
  query,
  onQueryChange,
  meta,
  isMockFallback,
  favoriteCount,
  newCount,
  dark,
  refreshing,
  onRefresh,
  onToggleTheme,
  onOpenSubscribe,
  onOpenSources,
  onOpenCover,
}: HeaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const hasIssue =
    isMockFallback ||
    meta.sources.some((s) => s.status === 'error' || s.status === 'fallback_cached' || s.status === 'partial');

  return (
    <>
      <header className="pt-safe glass-nav sticky top-0 z-30 border-b">
        <div className="mx-auto max-w-7xl px-3 sm:px-6">
          <div className="flex h-14 min-w-0 items-center justify-between gap-1.5 sm:gap-3 md:h-16">
            {/* Brand */}
            <button
              type="button"
              onClick={() => onChangeTab('overview')}
              className="flex min-w-0 shrink-0 items-center gap-2 text-left focus:outline-none sm:gap-2.5"
            >
              <span className="brand-logo-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white sm:h-9 sm:w-9">
                <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-slate-50">
                    CompHub
                  </span>
                  <span className="hidden rounded-md border border-brand-400/35 bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-brand-800 sm:inline-block dark:text-brand-200">
                    竞赛日历站
                  </span>
                </div>
                <p className="hidden text-[11px] text-slate-500 lg:block dark:text-slate-400">
                  校省双报 · 白名单参考 · 学科防漏赛
                </p>
              </div>
            </button>

            {/* Desktop Nav */}
            <nav className="glass-sub hidden items-center gap-1 rounded-2xl p-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const badge =
                  item.id === 'overview' && newCount > 0
                    ? newCount
                    : item.id === 'my' && favoriteCount > 0
                      ? favoriteCount
                      : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeTab(item.id)}
                    className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2 py-1.5 text-xs font-medium transition-all lg:gap-1.5 lg:px-3 lg:text-sm ${
                      active
                        ? 'bg-white/85 text-brand-700 shadow-sm dark:bg-white/15 dark:text-brand-200'
                        : 'text-slate-600 hover:bg-white/40 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                    {badge > 0 && (
                      <span
                        className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                          item.id === 'overview'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-brand-500/20 text-brand-800 dark:text-brand-200'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right controls */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <div className="relative hidden w-44 lg:block xl:w-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(e) => onQueryChange(e.target.value)}
                  placeholder="搜数模、电赛、蓝桥杯…"
                  className="glass-input w-full py-1.5 pl-9 pr-8 text-sm"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => onQueryChange('')}
                    aria-label="清空搜索"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-300/70 px-1 text-[10px] text-slate-400 dark:border-white/15">
                    ⌘K
                  </kbd>
                )}
              </div>

              {onOpenCover && (
                <button
                  type="button"
                  onClick={onOpenCover}
                  aria-label="查看宣传片封面与 Android 客户端下载"
                  title="查看宣传片封面与 Android 客户端下载"
                  className="glass-pill-btn flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 text-xs font-medium"
                >
                  <PlayCircle className="h-4 w-4 text-[#FF5A36]" />
                  <span className="hidden 2xl:inline">封面</span>
                </button>
              )}

              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="刷新数据源"
                title="立即同步校赛与省赛数据"
                className="glass-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-xl disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={onOpenSources}
                title="查看数据源同步状态"
                className="glass-pill-btn flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-xs font-medium sm:px-2.5"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasIssue ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                />
                <Radio className="h-3.5 w-3.5 sm:hidden" />
                <span className="hidden sm:inline">
                  {isMockFallback ? '示例数据' : '数据状态'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenSubscribe}
                className="glass-btn-primary flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs sm:gap-1.5 sm:px-3"
              >
                <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">订阅</span>
                <span className="hidden sm:inline">订阅日历</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
                title={dark ? '切换到浅色模式' : '切换到深色模式'}
                className="glass-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Mobile / Tablet compact search bar */}
          {(activeTab === 'overview' || activeTab === 'catalog') && (
            <div className="pb-2.5 lg:hidden">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => onQueryChange(e.target.value)}
                  placeholder="搜索赛事名称、主办方、简称（如数模、电赛、互联网+）…"
                  className="glass-input w-full py-1.5 pl-9 pr-9 text-sm"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => onQueryChange('')}
                    aria-label="清空搜索"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Mobile Flush Frosted Bottom Dock */}
      <nav className="pb-safe glass-nav fixed inset-x-0 bottom-0 z-30 rounded-t-2xl border-t md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1 px-1.5 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge =
              item.id === 'overview' && newCount > 0
                ? newCount
                : item.id === 'my' && favoriteCount > 0
                  ? favoriteCount
                  : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition-all ${
                  active
                    ? 'bg-gradient-to-b from-brand-500/20 to-brand-400/10 text-brand-700 shadow-sm dark:from-brand-400/25 dark:to-brand-300/10 dark:text-brand-200'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {badge > 0 && (
                    <span className="tabular-nums absolute -right-2.5 -top-1 rounded-full bg-brand-500 px-1 text-[9px] font-bold leading-4 text-white">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </span>
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
