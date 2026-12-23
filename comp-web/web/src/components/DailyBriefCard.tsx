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
    <section className="glass-panel rounded-2xl px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F2F2F7] text-brand-600 dark:bg-[#2C2C2E] dark:text-brand-400">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">今日备赛简报</span>
            <span className="tabular-nums text-[11px] text-[#8E8E93]">
              {brief.scopedByFocus ? '已按我的专业统计' : todayIso}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? '展开备赛简报' : '收起备赛简报'}
          className="rounded-lg p-1 text-[#8E8E93] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
        >
          {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={onFilterEndingSoon}
            className="glass-sub tabular-nums inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-[#1D1D1F] transition-colors hover:bg-black/[0.08] dark:text-[#F5F5F7] dark:hover:bg-white/[0.12]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                brief.deadline7d > 0 ? 'bg-[#FF3B30]' : 'bg-[#8E8E93]'
              }`}
            />
            <span className="text-[#6E6E73] dark:text-[#98989D]">7天内截止</span>
            <strong
              className={
                brief.deadline7d > 0
                  ? 'font-semibold text-[#D70015] dark:text-[#FF453A]'
                  : 'font-semibold'
              }
            >
              {brief.deadline7d}
            </strong>
          </button>

          <button
            type="button"
            onClick={onFilterActive}
            className="glass-sub tabular-nums inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-[#1D1D1F] transition-colors hover:bg-black/[0.08] dark:text-[#F5F5F7] dark:hover:bg-white/[0.12]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#34C759]" />
            <span className="text-[#6E6E73] dark:text-[#98989D]">进行中</span>
            <strong className="font-semibold">{brief.ongoing}</strong>
          </button>

          {brief.newCount > 0 && (
            <button
              type="button"
              onClick={onFilterNew}
              className="glass-sub tabular-nums inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-brand-600 transition-colors hover:bg-black/[0.08] dark:text-brand-400 dark:hover:bg-white/[0.12]"
            >
              <Sparkles className="h-3 w-3" />
              <span>新增</span>
              <strong className="font-semibold">{brief.newCount}</strong>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMyTracking}
            className="glass-sub tabular-nums inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-[#1D1D1F] transition-colors hover:bg-black/[0.08] dark:text-[#F5F5F7] dark:hover:bg-white/[0.12]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF9500]" />
            <span className="text-[#6E6E73] dark:text-[#98989D]">关注临近</span>
            <strong className="font-semibold">{brief.favUrgent14d}</strong>
          </button>

          <button
            type="button"
            onClick={onOpenCalendar}
            className="glass-sub tabular-nums inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-[#1D1D1F] transition-colors hover:bg-black/[0.08] dark:text-[#F5F5F7] dark:hover:bg-white/[0.12]"
          >
            <span className="text-[#6E6E73] dark:text-[#98989D]">{brief.currentMonth}月惯例报名</span>
            <strong className="font-semibold">{brief.prepThisMonth}</strong>
          </button>
        </div>
      )}
    </section>
  );
}
