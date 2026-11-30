import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  ListTree,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { CatalogItem, CategoryId, CompetitionItem, FilterState } from '../types/contract';
import { CATEGORY_MAP, OFFICIAL_DISCLAIMER, TIER_MAP } from '../constants/taxonomy';
import { openExternalUrl } from '../services/nativeBridge';
import {
  buildMonthGrid,
  competitionAnchorMonths,
  competitionDayMatch,
  competitionMatchesMonth,
  parseIsoParts,
} from '../utils/dates';
import { FilterBar } from './FilterBar';
import { CompetitionCard } from './CompetitionCard';

interface CalendarViewProps {
  competitions: CompetitionItem[];
  allCompetitionsById: Map<string, CompetitionItem>;
  catalogItems: CatalogItem[];
  disclaimer: string;
  filters: FilterState;
  onFiltersChange: (next: FilterState) => void;
  todayIso: string;
  newIds: Set<string>;
  favoriteIds: Set<string>;
  focusCategories: CategoryId[];
  onToggleFavorite: (id: string) => void;
  onOpenDetail?: (item: CompetitionItem) => void;
  onSummarize?: (item: CompetitionItem) => void;
  onShare?: (item: CompetitionItem) => void;
  onNotifyToast?: (msg: string) => void;
  daySheetOpen?: boolean;
  onDaySheetOpenChange?: (open: boolean) => void;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function catalogMatchesFilters(
  item: CatalogItem,
  filters: FilterState,
  focusCategories: CategoryId[],
): boolean {
  if (filters.onlyMyCategories && focusCategories.length > 0) {
    if (!item.categories.some((c) => focusCategories.includes(c))) {
      return false;
    }
  }
  if (filters.category !== 'all' && !item.categories.includes(filters.category)) {
    return false;
  }
  if (filters.tier === 'national_a_ref' && item.referenceTier !== 'national_a_ref') return false;
  if (filters.tier === 'national_b_ref' && item.referenceTier !== 'national_b_ref') return false;
  if (filters.tier === 'provincial' || filters.tier === 'school' || filters.tier === 'unclassified') {
    return false;
  }
  const q = filters.query.trim().toLowerCase();
  if (q) {
    const hay = [
      item.canonicalName,
      ...item.aliases,
      ...item.categories.map((c) => `${CATEGORY_MAP[c]?.label ?? ''} ${CATEGORY_MAP[c]?.shortLabel ?? ''}`),
    ]
      .join(' ')
      .toLowerCase();
    if (!q.split(/\s+/).filter(Boolean).every((t) => hay.includes(t))) return false;
  }
  return true;
}

export function CalendarView({
  competitions,
  allCompetitionsById,
  catalogItems,
  disclaimer,
  filters,
  onFiltersChange,
  todayIso,
  newIds,
  favoriteIds,
  focusCategories,
  onToggleFavorite,
  onOpenDetail,
  onSummarize,
  onShare,
  onNotifyToast,
  daySheetOpen: controlledSheetOpen,
  onDaySheetOpenChange,
}: CalendarViewProps) {
  const todayParts = parseIsoParts(todayIso) ?? { y: 2026, m: 11, d: 29 };
  const [viewMode, setViewMode] = useState<'month' | 'timeline'>('month');
  const [year, setYear] = useState<number>(todayParts.y);
  const [month, setMonth] = useState<number>(todayParts.m);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [internalSheetOpen, setInternalSheetOpen] = useState<boolean>(false);
  const [showPrepReference, setShowPrepReference] = useState<boolean>(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const daySheetOpen = controlledSheetOpen ?? internalSheetOpen;
  const setDaySheetOpen = (open: boolean) => {
    setInternalSheetOpen(open);
    onDaySheetOpenChange?.(open);
  };

  useEffect(() => {
    if (!daySheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDaySheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const activeFilterCount =
    (filters.category !== 'all' ? 1 : 0) +
    (filters.tier !== 'all' ? 1 : 0) +
    (filters.hideEnded ? 1 : 0) +
    (filters.onlyMyCategories ? 1 : 0) +
    (filters.query.trim() ? 1 : 0);

  const filteredCatalog = useMemo(
    () => catalogItems.filter((item) => catalogMatchesFilters(item, filters, focusCategories)),
    [catalogItems, filters, focusCategories],
  );

  const gridCells = useMemo(() => buildMonthGrid(year, month, todayIso), [year, month, todayIso]);

  // Precompute per-day deadline/event markers for the visible month grid
  const dayStats = useMemo(() => {
    const map = new Map<string, { deadlines: number; events: number }>();
    for (const cell of gridCells) {
      let deadlines = 0;
      let events = 0;
      for (const comp of competitions) {
        const hit = competitionDayMatch(comp, cell.iso);
        if (!hit) continue;
        if (hit.isDeadline) deadlines++;
        if (hit.isStart || hit.inRange) events++;
      }
      if (deadlines > 0 || events > 0) {
        map.set(cell.iso, { deadlines, events });
      }
    }
    return map;
  }, [competitions, gridCells]);

  // Real competitions shown in the right-hand / bottom detail panel
  const visibleRealCompetitions = useMemo(() => {
    const matched = selectedDay
      ? competitions.filter((c) => competitionDayMatch(c, selectedDay) !== null)
      : competitions.filter((c) => competitionMatchesMonth(c, year, month));

    return [...matched].sort((a, b) => {
      const aDl = a.registrationDeadline ? 0 : 1;
      const bDl = b.registrationDeadline ? 0 : 1;
      if (aDl !== bDl) return aDl - bDl;
      return (a.registrationDeadline ?? a.startDate ?? '9999').localeCompare(
        b.registrationDeadline ?? b.startDate ?? '9999',
      );
    });
  }, [competitions, selectedDay, year, month]);

  // Whitelist prep items relevant to the selected month
  const monthCatalogRefs = useMemo(() => {
    if (!showPrepReference) return [];
    return filteredCatalog.filter(
      (item) => item.typicalSignupMonths.includes(month) || item.typicalEventMonths.includes(month),
    );
  }, [filteredCatalog, month, showPrepReference]);

  // Annual timeline grouped by month (1..12)
  const timelineByMonth = useMemo(() => {
    return MONTHS.map((m) => {
      const realItems = competitions.filter((c) => competitionAnchorMonths(c, year).includes(m));
      const prepItems = showPrepReference
        ? filteredCatalog.filter(
            (item) => item.typicalSignupMonths.includes(m) || item.typicalEventMonths.includes(m),
          )
        : [];
      return { month: m, realItems, prepItems };
    });
  }, [competitions, filteredCatalog, showPrepReference, year]);

  const urgentActive = useMemo(
    () => competitions.filter((c) => c.status === 'ongoing' || c.status === 'upcoming'),
    [competitions],
  );

  const shiftMonth = (delta: number) => {
    setSelectedDay(null);
    setDaySheetOpen(false);
    let nextMonth = month + delta;
    let nextYear = year;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    } else if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    }
    setYear(nextYear);
    setMonth(nextMonth);
  };

  const jumpToday = () => {
    setYear(todayParts.y);
    setMonth(todayParts.m);
    setSelectedDay(null);
    setDaySheetOpen(false);
  };

  const handleDaySelect = (iso: string) => {
    const isSame = selectedDay === iso;
    if (isSame && daySheetOpen) {
      setSelectedDay(null);
      setDaySheetOpen(false);
      return;
    }
    setSelectedDay(iso);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setDaySheetOpen(true);
    }
  };

  const handleMonthTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleMonthTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      shiftMonth(dx < 0 ? 1 : -1);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Compact single-row mobile toolbar (equal width with calendar card) */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200/80 bg-white px-3 py-2 shadow-card lg:hidden dark:border-stone-800 dark:bg-canvas-darkCard">
        <div className="inline-flex shrink-0 rounded-lg bg-canvas-surface p-0.5 dark:bg-canvas-darkSurface">
          <button
            type="button"
            onClick={() => setViewMode('month')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              viewMode === 'month'
                ? 'bg-white text-brand-700 shadow-sm dark:bg-canvas-darkCard dark:text-brand-300'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            <span>月历</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              viewMode === 'timeline'
                ? 'bg-white text-brand-700 shadow-sm dark:bg-canvas-darkCard dark:text-brand-300'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            <ListTree className="h-3.5 w-3.5" />
            <span>时间轴</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="inline-flex cursor-pointer select-none items-center gap-1 rounded-lg border border-amber-300/80 bg-amber-50/70 px-2 py-1 text-[11px] font-medium text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200">
            <input
              type="checkbox"
              checked={showPrepReference}
              onChange={(e) => setShowPrepReference(e.target.checked)}
              className="h-3 w-3 rounded accent-amber-600"
            />
            <span>备赛</span>
          </label>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
              mobileFiltersOpen || activeFilterCount > 0
                ? 'border-brand-500 bg-brand-50 text-brand-800 dark:border-brand-600 dark:bg-brand-500/20 dark:text-brand-200'
                : 'border-stone-200 bg-white text-stone-700 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>筛选</span>
            {activeFilterCount > 0 && (
              <span className="tabular-nums rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Full FilterBar: collapsible on mobile, always shown on lg+ */}
      <div className={mobileFiltersOpen ? 'block' : 'hidden lg:block'}>
        <FilterBar
          filters={filters}
          onChange={onFiltersChange}
          showSourceAndSort={false}
          focusCategoryCount={focusCategories.length}
          extraRightSlot={
            <div className="hidden flex-wrap items-center gap-2 lg:flex">
              <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg border border-amber-300/80 bg-amber-50/70 px-2.5 py-1 text-xs font-medium text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200">
                <input
                  type="checkbox"
                  checked={showPrepReference}
                  onChange={(e) => setShowPrepReference(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-amber-600"
                />
                <span>显示白名单备赛参考</span>
              </label>

              <div className="inline-flex rounded-lg bg-canvas-surface p-0.5 dark:bg-canvas-darkSurface">
                <button
                  type="button"
                  onClick={() => setViewMode('month')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    viewMode === 'month'
                      ? 'bg-white text-brand-700 shadow-sm dark:bg-canvas-darkCard dark:text-brand-300'
                      : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                  }`}
                >
                  <CalendarIcon className="h-3.5 w-3.5" />
                  月历视图
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('timeline')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    viewMode === 'timeline'
                      ? 'bg-white text-brand-700 shadow-sm dark:bg-canvas-darkCard dark:text-brand-300'
                      : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                  }`}
                >
                  <ListTree className="h-3.5 w-3.5" />
                  年度时间轴
                </button>
              </div>
            </div>
          }
        />
      </div>

      {viewMode === 'month' ? (
        <div className="grid gap-3.5 sm:gap-4 lg:grid-cols-12">
          {/* Month Grid Panel */}
          <div className="min-w-0 rounded-2xl border border-stone-200/80 bg-white p-3 shadow-card sm:p-5 lg:col-span-7 dark:border-stone-800 dark:bg-canvas-darkCard">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 sm:mb-3">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="上一个月"
                  className="rounded-lg border border-stone-200 p-1 text-stone-600 hover:bg-canvas-surface sm:p-1.5 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-canvas-darkSurface"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <h2 className="tabular-nums min-w-[6.5rem] text-center text-sm font-bold text-stone-900 sm:min-w-[7.5rem] sm:text-base dark:text-stone-50">
                  {year} 年 {month} 月
                </h2>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="下一个月"
                  className="rounded-lg border border-stone-200 p-1 text-stone-600 hover:bg-canvas-surface sm:p-1.5 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-canvas-darkSurface"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={jumpToday}
                  className="rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100 sm:px-2.5 sm:text-xs dark:bg-brand-500/20 dark:text-brand-200"
                >
                  本月
                </button>
              </div>

              <div className="flex items-center gap-2.5 text-[10px] text-stone-500 sm:gap-3 sm:text-[11px] dark:text-stone-400">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  报名截止
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-brand-500" />
                  比赛日程
                </span>
              </div>
            </div>

            {/* Quick 12-month bar */}
            <div
              onTouchStart={(e) => e.stopPropagation()}
              className="mb-2.5 flex gap-1 overflow-x-auto pb-1 no-scrollbar sm:mb-3"
            >
              {MONTHS.map((m) => {
                const active = m === month;
                const hasReal = competitions.some((c) => competitionMatchesMonth(c, year, m));
                const hasPrep =
                  showPrepReference &&
                  filteredCatalog.some(
                    (c) => c.typicalSignupMonths.includes(m) || c.typicalEventMonths.includes(m),
                  );
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMonth(m);
                      setSelectedDay(null);
                    }}
                    className={`tabular-nums relative flex shrink-0 flex-col items-center rounded-lg px-2 py-1 text-[11px] font-medium transition-colors sm:px-2.5 sm:text-xs ${
                      active
                        ? 'bg-brand-600 text-white'
                        : 'bg-canvas-surface text-stone-600 hover:bg-brand-100/70 dark:bg-canvas-darkSurface dark:text-stone-300'
                    }`}
                  >
                    <span>{m}月</span>
                    <span className="mt-0.5 flex gap-0.5">
                      {hasReal && (
                        <span
                          className={`h-1 w-1 rounded-full ${active ? 'bg-white' : 'bg-brand-500'}`}
                        />
                      )}
                      {hasPrep && (
                        <span
                          className={`h-1 w-1 rounded-full ${active ? 'bg-amber-200' : 'bg-amber-500'}`}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Weekday header */}
            <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-stone-400 sm:mb-1.5 sm:text-xs dark:text-stone-500">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-0.5 sm:py-1">
                  <span className="sm:hidden">{w}</span>
                  <span className="hidden sm:inline">周{w}</span>
                </div>
              ))}
            </div>

            {/* Calendar Cells (swipe left/right to switch months) */}
            <div
              onTouchStart={handleMonthTouchStart}
              onTouchEnd={handleMonthTouchEnd}
              className="grid grid-cols-7 gap-1 sm:gap-1.5"
            >
              {gridCells.map((cell) => {
                const stats = dayStats.get(cell.iso);
                const selected = selectedDay === cell.iso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleDaySelect(cell.iso)}
                    className={`flex min-h-[2.75rem] flex-col items-center justify-between rounded-lg border p-1 text-center transition-all sm:min-h-[4.2rem] sm:rounded-xl sm:p-2 ${
                      selected
                        ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                        : cell.isToday
                          ? 'border-brand-400 bg-brand-50/70 text-brand-900 dark:border-brand-500 dark:bg-brand-500/15 dark:text-brand-100'
                          : cell.inCurrentMonth
                            ? 'border-stone-100 bg-canvas-light/60 text-stone-800 hover:border-brand-300 hover:bg-white dark:border-stone-800/80 dark:bg-canvas-darkSurface/60 dark:text-stone-100 dark:hover:border-brand-700'
                            : 'border-transparent bg-transparent text-stone-300 dark:text-stone-600'
                    }`}
                  >
                    <span className="tabular-nums text-[11px] font-semibold sm:text-sm">{cell.day}</span>
                    <div className="flex flex-wrap items-center justify-center gap-0.5 sm:gap-1">
                      {stats && stats.deadlines > 0 && (
                        <span
                          title={`${stats.deadlines} 项报名截止`}
                          className={`tabular-nums inline-flex items-center gap-0.5 rounded px-1 text-[9px] font-bold leading-3.5 sm:leading-4 ${
                            selected
                              ? 'bg-white/25 text-white'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-500/25 dark:text-rose-200'
                          }`}
                        >
                          <span className="h-1 w-1 rounded-full bg-rose-500 sm:h-1.5 sm:w-1.5" />
                          {stats.deadlines}
                        </span>
                      )}
                      {stats && stats.events > 0 && (
                        <span
                          title={`${stats.events} 项赛事日程`}
                          className={`tabular-nums inline-flex items-center gap-0.5 rounded px-1 text-[9px] font-semibold leading-3.5 sm:leading-4 ${
                            selected
                              ? 'bg-white/20 text-white'
                              : 'bg-brand-100/90 text-brand-800 dark:bg-brand-500/25 dark:text-brand-200'
                          }`}
                        >
                          <span
                            className={`h-1 w-1 rounded-full sm:h-1.5 sm:w-1.5 ${
                              selected ? 'bg-emerald-200' : 'bg-brand-500'
                            }`}
                          />
                          {stats.events}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Side Detail Panel */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-card sm:p-5 dark:border-stone-800 dark:bg-canvas-darkCard">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="tabular-nums text-sm font-bold text-stone-900 dark:text-stone-50">
                    {selectedDay ? `${selectedDay} 当日赛事` : `${year} 年 ${month} 月正式赛事`}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    共 {visibleRealCompetitions.length} 项已发布日程
                  </p>
                </div>
                {selectedDay && (
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className="rounded-lg bg-canvas-surface px-2.5 py-1 text-xs font-medium text-stone-600 hover:text-brand-700 dark:bg-canvas-darkSurface dark:text-stone-300"
                  >
                    看全月
                  </button>
                )}
              </div>

              {visibleRealCompetitions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-stone-200 bg-canvas-light/60 px-4 py-6 text-center text-xs text-stone-500 dark:border-stone-700 dark:bg-canvas-darkSurface/50 dark:text-stone-400">
                  {selectedDay ? '该日期暂无已抓取的正式赛事日程' : `${month} 月暂无符合筛选条件的已发布赛事`}
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleRealCompetitions.map((item) => (
                    <CompetitionCard
                      key={item.id}
                      item={item}
                      todayIso={todayIso}
                      isNew={newIds.has(item.id)}
                      isFavorite={favoriteIds.has(item.id)}
                      onToggleFavorite={onToggleFavorite}
                      onOpenDetail={onOpenDetail}
                      onSummarize={onSummarize}
                      onShare={onShare}
                      onNotifyToast={onNotifyToast}
                      compact
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Monthly Whitelist Prep Reference */}
            {showPrepReference && (
              <div className="rounded-2xl border border-dashed border-amber-300/80 bg-amber-50/40 p-4 dark:border-amber-500/35 dark:bg-amber-500/5">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                      {month} 月白名单备赛参考
                    </h3>
                  </div>
                  <span className="tabular-nums rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                    {monthCatalogRefs.length} 项
                  </span>
                </div>
                <p className="mb-3 text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">
                  基于高教学会白名单往年惯例月份整理，方便提前组队备赛；不代表当年正式通知。
                </p>

                {monthCatalogRefs.length === 0 ? (
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    当前筛选条件下 {month} 月暂无惯例白名单备赛项。
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {monthCatalogRefs.map((entry) => (
                      <CatalogPrepMiniCard
                        key={entry.id}
                        entry={entry}
                        month={month}
                        allCompetitionsById={allCompetitionsById}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Annual Timeline View */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200/80 bg-white px-4 py-3 shadow-card dark:border-stone-800 dark:bg-canvas-darkCard">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setYear((y) => y - 1)}
                className="rounded-lg border border-stone-200 p-1 text-stone-600 hover:bg-canvas-surface dark:border-stone-700 dark:text-stone-300"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="tabular-nums text-sm font-bold text-stone-900 dark:text-stone-50">
                {year} 全年竞赛时间轴
              </span>
              <button
                type="button"
                onClick={() => setYear((y) => y + 1)}
                className="rounded-lg border border-stone-200 p-1 text-stone-600 hover:bg-canvas-surface dark:border-stone-700 dark:text-stone-300"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {disclaimer || OFFICIAL_DISCLAIMER}
            </p>
          </div>

          {urgentActive.length > 0 && (
            <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/50 p-4 dark:border-emerald-800/70 dark:bg-emerald-950/20">
              <div className="mb-3 flex items-center gap-2">
                <Clock className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                  正在进行 / 即将开始（{urgentActive.length}）
                </h3>
              </div>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {urgentActive.map((item) => (
                  <CompetitionCard
                    key={item.id}
                    item={item}
                    todayIso={todayIso}
                    isNew={newIds.has(item.id)}
                    isFavorite={favoriteIds.has(item.id)}
                    onToggleFavorite={onToggleFavorite}
                    onSummarize={onSummarize}
                    onShare={onShare}
                    onNotifyToast={onNotifyToast}
                    compact
                  />
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            {timelineByMonth.map(({ month: m, realItems, prepItems }) => {
              const isCurrent = year === todayParts.y && m === todayParts.m;
              const empty = realItems.length === 0 && prepItems.length === 0;
              return (
                <div
                  key={m}
                  className={`rounded-2xl border p-4 transition-colors ${
                    isCurrent
                      ? 'border-brand-400 bg-white shadow-card dark:border-brand-600 dark:bg-canvas-darkCard'
                      : 'border-stone-200/80 bg-white dark:border-stone-800 dark:bg-canvas-darkCard'
                  }`}
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`tabular-nums rounded-lg px-2.5 py-1 text-xs font-bold ${
                          isCurrent
                            ? 'bg-brand-600 text-white'
                            : 'bg-canvas-surface text-stone-800 dark:bg-canvas-darkSurface dark:text-stone-200'
                        }`}
                      >
                        {m} 月
                      </span>
                      {isCurrent && (
                        <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">
                          当前月份
                        </span>
                      )}
                    </div>
                    <div className="tabular-nums flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                      <span>正式赛事 {realItems.length}</span>
                      {showPrepReference && <span>· 备赛参考 {prepItems.length}</span>}
                    </div>
                  </div>

                  {empty ? (
                    <p className="text-xs text-stone-400 dark:text-stone-500">本月无匹配项</p>
                  ) : (
                    <div className="space-y-3">
                      {realItems.length > 0 && (
                        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                          {realItems.map((item) => (
                            <CompetitionCard
                              key={item.id}
                              item={item}
                              todayIso={todayIso}
                              isNew={newIds.has(item.id)}
                              isFavorite={favoriteIds.has(item.id)}
                              onToggleFavorite={onToggleFavorite}
                              onSummarize={onSummarize}
                              onShare={onShare}
                              onNotifyToast={onNotifyToast}
                              compact
                            />
                          ))}
                        </div>
                      )}
                      {prepItems.length > 0 && (
                        <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                          {prepItems.map((entry) => (
                            <CatalogPrepMiniCard
                              key={entry.id}
                              entry={entry}
                              month={m}
                              allCompetitionsById={allCompetitionsById}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {/* Mobile Day Detail Bottom Sheet */}
      {viewMode === 'month' && daySheetOpen && selectedDay && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/45 backdrop-blur-[1px] lg:hidden"
          onClick={() => setDaySheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedDay} 当日赛事`}
            onClick={(e) => e.stopPropagation()}
            className="pb-safe flex max-h-[76vh] w-full flex-col rounded-t-2xl border-t border-stone-200 bg-white shadow-2xl dark:border-stone-700 dark:bg-canvas-darkCard"
          >
            <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3 dark:border-stone-800">
              <div>
                <h3 className="tabular-nums text-sm font-bold text-stone-900 dark:text-stone-50">
                  {selectedDay} 当日赛事（{visibleRealCompetitions.length}）
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  左右滑动月历网格可快速切换上/下月
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDaySheetOpen(false)}
                aria-label="关闭当日抽屉"
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
              {visibleRealCompetitions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-stone-200 bg-canvas-light/60 px-4 py-8 text-center text-xs text-stone-500 dark:border-stone-700 dark:bg-canvas-darkSurface/50 dark:text-stone-400">
                  该日期暂无已抓取的正式赛事日程
                </div>
              ) : (
                visibleRealCompetitions.map((item) => (
                  <CompetitionCard
                    key={item.id}
                    item={item}
                    todayIso={todayIso}
                    isNew={newIds.has(item.id)}
                    isFavorite={favoriteIds.has(item.id)}
                    onToggleFavorite={onToggleFavorite}
                    onOpenDetail={onOpenDetail}
                    onSummarize={onSummarize}
                    onShare={onShare}
                    onNotifyToast={onNotifyToast}
                    compact
                  />
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CatalogPrepMiniCard({
  entry,
  month,
  allCompetitionsById,
}: {
  entry: CatalogItem;
  month: number;
  allCompetitionsById: Map<string, CompetitionItem>;
}) {
  const matchedReal = entry.matchedCompetitionIds
    .map((id) => allCompetitionsById.get(id))
    .filter((c): c is CompetitionItem => Boolean(c));
  const isPublished = matchedReal.length > 0;
  const isSignup = entry.typicalSignupMonths.includes(month);
  const isEvent = entry.typicalEventMonths.includes(month);
  const tier = TIER_MAP[entry.referenceTier];

  return (
    <div
      className={`rounded-xl p-3 text-xs transition-colors ${
        isPublished
          ? 'border border-emerald-300 bg-white shadow-sm dark:border-emerald-700/70 dark:bg-canvas-darkSurface'
          : 'border border-dashed border-amber-300/90 bg-white/80 dark:border-amber-500/35 dark:bg-canvas-darkSurface/70'
      }`}
    >
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}>
          {tier.label}
        </span>
        {isSignup && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
            常规报名月
          </span>
        )}
        {isEvent && (
          <span className="rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-medium text-brand-800 dark:bg-brand-500/20 dark:text-brand-200">
            常规比赛月
          </span>
        )}
        {isPublished ? (
          <span className="ml-auto inline-flex items-center gap-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            已发布当年通知
          </span>
        ) : (
          <span className="ml-auto text-[10px] text-stone-400 dark:text-stone-500">
            惯例参考 · 待正式通知
          </span>
        )}
      </div>

      <p className="font-semibold text-stone-900 dark:text-stone-100">{entry.canonicalName}</p>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {entry.categories.map((c) => (
            <span
              key={c}
              className="rounded bg-canvas-surface px-1.5 py-0.5 text-[10px] text-stone-600 dark:bg-canvas-darkCard dark:text-stone-300"
            >
              {CATEGORY_MAP[c]?.shortLabel ?? c}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {matchedReal.slice(0, 2).map((comp) => (
            <button
              key={comp.id}
              type="button"
              onClick={() => void openExternalUrl(comp.url)}
              className="inline-flex items-center gap-0.5 rounded-md bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-brand-700"
            >
              <span>{comp.sourceCategory === 'school' ? '去校赛' : comp.sourceCategory === 'provincial' ? '去省赛' : '去通知'}</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </button>
          ))}
          {entry.officialUrl && (
            <button
              type="button"
              onClick={() => void openExternalUrl(entry.officialUrl!)}
              className="inline-flex items-center gap-0.5 rounded-md border border-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-600 hover:border-brand-400 hover:text-brand-700 dark:border-stone-700 dark:text-stone-300"
            >
              <Award className="h-2.5 w-2.5" />
              <span>官网</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
