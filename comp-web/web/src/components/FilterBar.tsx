import { ArrowUpDown, GraduationCap, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { CategoryId, FilterState, SortMode, SourceCategory, TierFilter } from '../types/contract';
import { CATEGORIES, SOURCE_FILTERS, TIER_FILTERS } from '../constants/taxonomy';
import { DEFAULT_FILTERS } from '../utils/filters';

interface FilterBarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  categoryCounts?: Partial<Record<CategoryId, number>>;
  showSourceAndSort?: boolean;
  extraRightSlot?: React.ReactNode;
  newCount?: number;
  favoriteCount?: number;
  focusCategoryCount?: number;
}

export function FilterBar({
  filters,
  onChange,
  categoryCounts,
  showSourceAndSort = true,
  extraRightSlot,
  newCount = 0,
  favoriteCount = 0,
  focusCategoryCount = 0,
}: FilterBarProps) {
  const isModified =
    filters.category !== 'all' ||
    filters.tier !== 'all' ||
    filters.source !== 'all' ||
    filters.hideEnded ||
    filters.onlyNew ||
    filters.onlyFavorites ||
    filters.onlyMyCategories ||
    filters.query.trim().length > 0;

  const setTier = (tier: TierFilter) => onChange({ ...filters, tier });
  const setCategory = (category: 'all' | CategoryId) => onChange({ ...filters, category });
  const setSource = (source: 'all' | SourceCategory) => onChange({ ...filters, source });
  const setSort = (sort: SortMode) => onChange({ ...filters, sort });

  return (
    <section className="rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-card sm:p-4 dark:border-stone-800 dark:bg-canvas-darkCard">
      <div className="space-y-3">
        {/* Tier Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-stone-500 dark:text-stone-400">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            级别
          </span>
          {TIER_FILTERS.map((item) => {
            const active = filters.tier === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTier(item.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-canvas-surface text-stone-700 hover:bg-brand-100/70 hover:text-brand-800 dark:bg-canvas-darkSurface dark:text-stone-300 dark:hover:bg-brand-500/20'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {isModified && (
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_FILTERS, sort: filters.sort })}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100"
            >
              <RotateCcw className="h-3 w-3" />
              重置筛选
            </button>
          )}
        </div>

        {/* Category Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar sm:flex-wrap">
          <span className="mr-1 shrink-0 text-xs font-semibold text-stone-500 dark:text-stone-400">
            类型
          </span>
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
              filters.category === 'all'
                ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                : 'border border-stone-200 bg-white text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-300'
            }`}
          >
            全部学科
          </button>
          {CATEGORIES.map((cat) => {
            const active = filters.category === cat.id;
            const count = categoryCounts?.[cat.id];
            return (
              <button
                key={cat.id}
                type="button"
                title={cat.examples}
                onClick={() => setCategory(cat.id)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                  active
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                    : 'border border-stone-200 bg-white text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-300'
                }`}
              >
                <span>{cat.label}</span>
                {typeof count === 'number' && count > 0 && (
                  <span
                    className={`tabular-nums text-[10px] ${
                      active ? 'text-stone-300 dark:text-stone-600' : 'text-stone-400 dark:text-stone-500'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom toggles & sort */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 dark:border-stone-800/80">
          <div className="flex flex-wrap items-center gap-2">
            {showSourceAndSort && (
              <div className="flex items-center gap-1 rounded-lg bg-canvas-surface p-0.5 dark:bg-canvas-darkSurface">
                {SOURCE_FILTERS.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setSource(src.id)}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      filters.source === src.id
                        ? 'bg-white text-brand-700 shadow-sm dark:bg-canvas-darkCard dark:text-brand-300'
                        : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                    }`}
                  >
                    {src.label}
                  </button>
                ))}
              </div>
            )}

            <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-300">
              <input
                type="checkbox"
                checked={filters.hideEnded}
                onChange={(e) => onChange({ ...filters, hideEnded: e.target.checked })}
                className="h-3.5 w-3.5 rounded accent-brand-600"
              />
              <span>隐藏已结束</span>
            </label>

            {focusCategoryCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onChange({ ...filters, onlyMyCategories: !filters.onlyMyCategories })
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  filters.onlyMyCategories
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-stone-200 text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-300'
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5" />
                <span>我的专业 ({focusCategoryCount})</span>
              </button>
            )}

            {showSourceAndSort && (
              <>
                <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-300">
                  <input
                    type="checkbox"
                    checked={filters.onlyNew}
                    onChange={(e) => onChange({ ...filters, onlyNew: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-brand-600"
                  />
                  <span>仅看新增</span>
                  {newCount > 0 && (
                    <span className="tabular-nums rounded bg-emerald-600 px-1 text-[10px] font-bold text-white">
                      {newCount}
                    </span>
                  )}
                </label>

                <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-300">
                  <input
                    type="checkbox"
                    checked={filters.onlyFavorites}
                    onChange={(e) => onChange({ ...filters, onlyFavorites: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-brand-600"
                  />
                  <span>仅看收藏</span>
                  {favoriteCount > 0 && (
                    <span className="tabular-nums text-[10px] text-stone-400">({favoriteCount})</span>
                  )}
                </label>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {extraRightSlot}
            {showSourceAndSort && (
              <div className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                <ArrowUpDown className="h-3.5 w-3.5" />
                <select
                  aria-label="排序方式"
                  value={filters.sort}
                  onChange={(e) => setSort(e.target.value as SortMode)}
                  className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-700 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
                >
                  <option value="smart">智能排序</option>
                  <option value="deadline">临近报名截止</option>
                  <option value="start">最近开赛时间</option>
                  <option value="newest">最新发现优先</option>
                </select>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
