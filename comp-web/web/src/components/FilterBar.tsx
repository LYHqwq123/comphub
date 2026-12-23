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
    <section className="glass-panel rounded-2xl p-3.5 sm:p-4">
      <div className="space-y-3">
        {/* Tier Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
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
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'glass-btn-primary'
                    : 'bg-black/[0.045] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-[#D1D1D6] dark:hover:bg-white/[0.14]'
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
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#98989D] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
            >
              <RotateCcw className="h-3 w-3" />
              重置筛选
            </button>
          )}
        </div>

        {/* Category Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar sm:flex-wrap">
          <span className="mr-1 shrink-0 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
            类型
          </span>
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              filters.category === 'all'
                ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F]'
                : 'bg-black/[0.045] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-[#D1D1D6] dark:hover:bg-white/[0.14]'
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
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F]'
                    : 'bg-black/[0.045] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-[#D1D1D6] dark:hover:bg-white/[0.14]'
                }`}
              >
                <span>{cat.label}</span>
                {typeof count === 'number' && count > 0 && (
                  <span
                    className={`tabular-nums text-[10px] ${
                      active ? 'opacity-75' : 'text-[#8E8E93]'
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2">
            {showSourceAndSort && (
              <div className="apple-segmented">
                {SOURCE_FILTERS.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    data-active={filters.source === src.id ? 'true' : 'false'}
                    onClick={() => setSource(src.id)}
                    className="apple-segmented-item px-2.5 py-1 text-xs"
                  >
                    {src.label}
                  </button>
                ))}
              </div>
            )}

            <label className="glass-pill-btn inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium">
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
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  filters.onlyMyCategories
                    ? 'glass-btn-primary'
                    : 'glass-pill-btn'
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5" />
                <span>我的专业 ({focusCategoryCount})</span>
              </button>
            )}

            {showSourceAndSort && (
              <>
                <label className="glass-pill-btn inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={filters.onlyNew}
                    onChange={(e) => onChange({ ...filters, onlyNew: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-brand-600"
                  />
                  <span>仅看新增</span>
                  {newCount > 0 && (
                    <span className="tabular-nums rounded-full bg-[#1E7E34] px-1.5 text-[10px] font-semibold text-white">
                      {newCount}
                    </span>
                  )}
                </label>

                <label className="glass-pill-btn inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={filters.onlyFavorites}
                    onChange={(e) => onChange({ ...filters, onlyFavorites: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-brand-600"
                  />
                  <span>仅看收藏</span>
                  {favoriteCount > 0 && (
                    <span className="tabular-nums text-[10px] text-[#8E8E93]">({favoriteCount})</span>
                  )}
                </label>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {extraRightSlot}
            {showSourceAndSort && (
              <div className="inline-flex items-center gap-1.5 text-xs text-[#6E6E73] dark:text-[#98989D]">
                <ArrowUpDown className="h-3.5 w-3.5" />
                <select
                  aria-label="排序方式"
                  value={filters.sort}
                  onChange={(e) => setSort(e.target.value as SortMode)}
                  className="glass-input rounded-lg px-2 py-1 text-xs font-medium"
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
