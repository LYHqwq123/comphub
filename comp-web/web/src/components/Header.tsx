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
          <div className="flex h-14 min-w-0 items-center justify-between gap-1.5 sm:gap-3">
            {/* Brand */}
            <button
              type="button"
              onClick={() => onChangeTab('overview')}
              className="flex min-w-0 shrink-0 items-center gap-2 text-left focus:outline-none sm:gap-2.5"
            >
              <span className="brand-logo-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-white sm:h-9 sm:w-9">
                <CalendarDays className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#1D1D1F] sm:text-base dark:text-[#F5F5F7]">
                    CompHub
                  </span>
                </div>
                <p className="hidden text-[11px] text-[#8E8E93] lg:block">
                  高校竞赛日历 · 校省双报
                </p>
              </div>
            </button>

            {/* Desktop Apple Segmented Nav */}
            <nav className="apple-segmented hidden md:inline-flex" aria-label="主导航">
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
                    data-active={active ? 'true' : 'false'}
                    onClick={() => onChangeTab(item.id)}
                    className="apple-segmented-item flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs lg:gap-1.5 lg:px-3 lg:text-[13px]"
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        active ? 'text-brand-600 dark:text-brand-400' : 'opacity-75'
                      }`}
                    />
                    <span>{item.label}</span>
                    {badge > 0 && (
                      <span
                        className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                          item.id === 'overview'
                            ? 'bg-[#34C759] text-white'
                            : 'bg-brand-600/12 text-brand-700 dark:bg-brand-400/20 dark:text-brand-300'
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
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <div className="relative hidden w-44 lg:block xl:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93]" />
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(e) => onQueryChange(e.target.value)}
                  placeholder="搜索竞赛…"
                  className="glass-input w-full py-1.5 pl-8 pr-8 text-[13px]"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => onQueryChange('')}
                    aria-label="清空搜索"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded bg-black/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-[#8E8E93] dark:bg-white/[0.1]">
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
                  className="glass-pill-btn flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[10px] px-2 text-xs font-medium"
                >
                  <PlayCircle className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  <span className="hidden 2xl:inline">封面</span>
                </button>
              )}

              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="刷新数据源"
                title="立即同步校赛与省赛数据"
                className="glass-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={onOpenSources}
                title="查看数据源同步状态"
                className="glass-pill-btn flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-2 text-xs font-medium sm:px-2.5"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasIssue ? 'bg-[#FF9500]' : 'bg-[#34C759]'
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
                className="glass-btn-primary flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-[10px] px-2.5 text-xs sm:gap-1.5 sm:px-3"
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
                className="glass-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
              >
                {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Mobile / Tablet compact search bar */}
          {(activeTab === 'overview' || activeTab === 'catalog') && (
            <div className="pb-2.5 lg:hidden">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8E93]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => onQueryChange(e.target.value)}
                  placeholder="搜索赛事名称、主办方、简称…"
                  className="glass-input w-full py-2 pl-9 pr-9 text-sm"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => onQueryChange('')}
                    aria-label="清空搜索"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Native iOS Flush Translucent Bottom Tab Bar */}
      <nav
        aria-label="底部导航"
        className="pb-safe glass-nav fixed inset-x-0 bottom-0 z-30 border-t md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 px-1 pt-1">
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
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium transition-colors ${
                  active
                    ? 'text-brand-600 dark:text-brand-400'
                    : 'text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                }`}
              >
                <span className="relative">
                  <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.1 : 1.75} />
                  {badge > 0 && (
                    <span className="tabular-nums absolute -right-2.5 -top-1 rounded-full bg-brand-600 px-1 text-[9px] font-semibold leading-4 text-white">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </span>
                <span className={active ? 'font-semibold' : ''}>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
