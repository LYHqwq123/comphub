import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Compass, Sparkles } from 'lucide-react';
import type { CatalogItem, CategoryId, CompetitionItem } from '../types/contract';
import { daysUntil, parseIsoParts } from '../utils/dates';

interface DailyBriefCardProps {
  competitions: CompetitionItem[];
  favoriteCompetitions: CompetitionItem[];
  catalogItems: CatalogItem[];
  newIds: Set<string>;
  focusCategories: CategoryId[];
  todayIso: string;
  onFilterEndingSoon: () => void;
  onFilterActive: () => void;
  onFilterNew: () => void;
  onOpenMyTracking: () => void;
  onOpenCalendar: () => void;
}

export function DailyBriefCard({
  competitions,
  favoriteCompetitions,
  catalogItems,
  newIds,
  focusCategories,
  todayIso,
  onFilterEndingSoon,
  onFilterActive,
  onFilterNew,
  onOpenMyTracking,
  onOpenCalendar,
}: DailyBriefCardProps) {
  const [collapsed, setCollapsed] = useState(false);

  const brief = useMemo(() => {
    const scope =
      focusCategories.length > 0
        ? competitions.filter((c) => c.categories.some((cat) => focusCategories.includes(cat)))
        : competitions;
    const deadline7d = scope.filter((c) => {
      if (c.status === 'ended') return false;
      const d = daysUntil(c.registrationDeadline, todayIso);
      return d !== null && d >= 0 && d <= 7;
    }).length;
    const ongoing = scope.filter((c) => c.status === 'ongoing').length;
    const favUrgent14d = favoriteCompetitions.filter((c) => {
      if (c.status === 'ended') return false;
      const d = daysUntil(c.registrationDeadline ?? c.startDate, todayIso);
      return d !== null && d >= 0 && d <= 14;
    }).length;
    const currentMonth = parseIsoParts(todayIso)?.m ?? 11;
    const prepThisMonth = catalogItems.filter((item) => {
      const matchCat =
        focusCategories.length === 0 ||
        item.categories.some((c) => focusCategories.includes(c));
      return matchCat && item.typicalSignupMonths.includes(currentMonth);
    }).length;

    return {
      deadline7d,
      ongoing,
      newCount: newIds.size,
      favUrgent14d,
      prepThisMonth,
      currentMonth,
      scopedByFocus: focusCategories.length > 0,
    };
  }, [catalogItems, competitions, favoriteCompetitions, focusCategories, newIds.size, todayIso]);

  return (
    <section className="rounded-2xl border border-brand-200/80 bg-white/95 px-3.5 py-2.5 shadow-card dark:border-brand-800/60 dark:bg-canvas-darkCard">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-stone-900 dark:text-stone-50">今日备赛简报</span>
            <span className="text-[11px] text-stone-400">
              {brief.scopedByFocus ? '（已按我的专业统计）' : todayIso}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? '展开备赛简报' : '收起备赛简报'}
          className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800"
        >
          {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={onFilterEndingSoon}
            className={`tabular-nums inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
              brief.deadline7d > 0
                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-200'
                : 'bg-canvas-surface text-stone-600 dark:bg-canvas-darkSurface dark:text-stone-300'
            }`}
          >
            <span>7天内截止</span>
            <strong>{brief.deadline7d}</strong>
          </button>

          <button
            type="button"
            onClick={onFilterActive}
            className="tabular-nums inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-200"
          >
            <span>进行中</span>
            <strong>{brief.ongoing}</strong>
          </button>

          {brief.newCount > 0 && (
            <button
              type="button"
              onClick={onFilterNew}
              className="tabular-nums inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 font-semibold text-brand-800 hover:bg-brand-100 dark:bg-brand-500/20 dark:text-brand-200"
            >
              <Sparkles className="h-3 w-3" />
              <span>新增 {brief.newCount}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMyTracking}
            className="tabular-nums inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-200"
          >
            <span>关注临近</span>
            <strong>{brief.favUrgent14d}</strong>
          </button>

          <button
            type="button"
            onClick={onOpenCalendar}
            className="tabular-nums inline-flex items-center gap-1 rounded-lg bg-canvas-surface px-2.5 py-1 font-medium text-stone-700 hover:bg-stone-200/70 dark:bg-canvas-darkSurface dark:text-stone-300"
          >
            <span>{brief.currentMonth}月惯例报名</span>
            <strong>{brief.prepThisMonth}</strong>
          </button>
        </div>
      )}
    </section>
  );
}
