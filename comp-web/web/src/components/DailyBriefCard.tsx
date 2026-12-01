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
    <section className="glass-panel rounded-2xl px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 text-brand-700 dark:text-brand-300">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-900 dark:text-slate-50">今日备赛简报</span>
            <span className="text-[11px] text-slate-400">
              {brief.scopedByFocus ? '（已按我的专业统计）' : todayIso}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? '展开备赛简报' : '收起备赛简报'}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/60 hover:text-slate-700 dark:hover:bg-white/10"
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
                ? 'bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 dark:text-rose-200'
                : 'glass-sub text-slate-600 dark:text-slate-300'
            }`}
          >
            <span>7天内截止</span>
            <strong>{brief.deadline7d}</strong>
          </button>

          <button
            type="button"
            onClick={onFilterActive}
            className="tabular-nums inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-500/25 dark:text-emerald-200"
          >
            <span>进行中</span>
            <strong>{brief.ongoing}</strong>
          </button>

          {brief.newCount > 0 && (
            <button
              type="button"
              onClick={onFilterNew}
              className="tabular-nums inline-flex items-center gap-1 rounded-lg bg-brand-500/15 px-2.5 py-1 font-semibold text-brand-800 hover:bg-brand-500/25 dark:text-brand-200"
            >
              <Sparkles className="h-3 w-3" />
              <span>新增 {brief.newCount}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMyTracking}
            className="tabular-nums inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-500/25 dark:text-amber-200"
          >
            <span>关注临近</span>
            <strong>{brief.favUrgent14d}</strong>
          </button>

          <button
            type="button"
            onClick={onOpenCalendar}
            className="glass-sub tabular-nums inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium text-slate-700 hover:bg-white/75 dark:text-slate-200"
          >
            <span>{brief.currentMonth}月惯例报名</span>
            <strong>{brief.prepThisMonth}</strong>
          </button>
        </div>
      )}
    </section>
  );
}
