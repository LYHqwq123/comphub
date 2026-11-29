import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCheck,
  Clock,
  Layers,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type {
  ActiveTab,
  CategoryId,
  CompHubDataset,
  CompetitionItem,
  FilterState,
} from './types/contract';
import { OFFICIAL_DISCLAIMER } from './constants/taxonomy';
import { loadCompHubDataset } from './services/dataLoader';
import { formatTimestamp, todayShanghaiIso } from './utils/dates';
import {
  DEFAULT_FILTERS,
  matchesCompetitionFilters,
  sortCompetitions,
} from './utils/filters';
import {
  useCustomBookmarks,
  useFavorites,
  useSeenTracker,
  useTheme,
} from './hooks/useLocalState';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { DualMatchSection } from './components/DualMatchSection';
import { CompetitionCard } from './components/CompetitionCard';
import { CalendarView } from './components/CalendarView';
import { CatalogView } from './components/CatalogView';
import { MyHubView } from './components/MyHubView';
import { IcsSubscribeModal, SourceStatusModal } from './components/Modals';

const PAGE_SIZE = 36;

export default function App() {
  const { dark, toggle: toggleTheme } = useTheme();
  const { favoriteIds, toggleFavorite } = useFavorites();
  const { bookmarks, addBookmark, removeBookmark } = useCustomBookmarks();

  const [dataset, setDataset] = useState<CompHubDataset | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [showSubscribe, setShowSubscribe] = useState(false);
  const [showSources, setShowSources] = useState(false);

  const todayIso = useMemo(() => todayShanghaiIso(), []);

  const refreshData = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await loadCompHubDataset();
      setDataset(next);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [filters]);

  const allCompetitions = dataset?.competitions.competitions ?? [];
  const allDualMatches = dataset?.competitions.dualMatches ?? [];
  const catalogItems = dataset?.catalog.items ?? [];

  const { newIds, markAllSeen } = useSeenTracker(
    allCompetitions,
    dataset?.meta.generatedAt ?? '',
  );

  const competitionsById = useMemo(
    () => new Map(allCompetitions.map((item) => [item.id, item])),
    [allCompetitions],
  );

  const catalogById = useMemo(
    () => new Map(catalogItems.map((item) => [item.id, item])),
    [catalogItems],
  );

  // Category counts computed before category filter (but respecting tier/source/query/hideEnded)
  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<CategoryId, number>> = {};
    const relaxed: FilterState = { ...filters, category: 'all' };
    for (const item of allCompetitions) {
      if (!matchesCompetitionFilters(item, relaxed, newIds, favoriteIds, catalogById)) continue;
      for (const cat of item.categories) {
        counts[cat] = (counts[cat] ?? 0) + 1;
      }
    }
    return counts;
  }, [allCompetitions, catalogById, favoriteIds, filters, newIds]);

  const filteredCompetitions = useMemo(() => {
    const matched = allCompetitions.filter((item) =>
      matchesCompetitionFilters(item, filters, newIds, favoriteIds, catalogById),
    );
    return sortCompetitions(matched, filters.sort, todayIso);
  }, [allCompetitions, catalogById, favoriteIds, filters, newIds, todayIso]);

  // Filter dual matches consistently with active filters
  const filteredDualMatches = useMemo(() => {
    return allDualMatches.filter((match) => {
      const school = competitionsById.get(match.schoolCompetitionId);
      const provincial = competitionsById.get(match.provincialCompetitionId);
      if (!school || !provincial) return false;
      const dualFilters: FilterState = { ...filters, source: 'all' };
      return (
        matchesCompetitionFilters(school, dualFilters, newIds, favoriteIds, catalogById) ||
        matchesCompetitionFilters(provincial, dualFilters, newIds, favoriteIds, catalogById)
      );
    });
  }, [allDualMatches, catalogById, competitionsById, favoriteIds, filters, newIds]);

  const favoriteCompetitions = useMemo<CompetitionItem[]>(() => {
    const items = allCompetitions.filter((c) => favoriteIds.has(c.id));
    return sortCompetitions(items, 'smart', todayIso);
  }, [allCompetitions, favoriteIds, todayIso]);

  const activeCount = useMemo(
    () => allCompetitions.filter((c) => c.status === 'ongoing' || c.status === 'upcoming').length,
    [allCompetitions],
  );

  const whitelistCount = useMemo(
    () => allCompetitions.filter((c) => c.inNationalWhitelist).length,
    [allCompetitions],
  );

  if (!dataset) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas-light dark:bg-canvas-dark">
        <div className="flex flex-col items-center gap-3 text-stone-500 dark:text-stone-400">
          <RefreshCw className="h-6 w-6 animate-spin text-brand-600" />
          <p className="text-sm font-medium">正在加载竞赛日历数据…</p>
        </div>
      </div>
    );
  }

  const pagedCompetitions = filteredCompetitions.slice(0, visibleLimit);
  const remainingCount = filteredCompetitions.length - pagedCompetitions.length;

  return (
    <div className="min-h-screen bg-canvas-light pb-20 text-[#16211B] md:pb-10 dark:bg-canvas-dark dark:text-[#EAF1EC]">
      <Header
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        query={filters.query}
        onQueryChange={(query) => setFilters((prev) => ({ ...prev, query }))}
        meta={dataset.meta}
        isMockFallback={dataset.isMockFallback}
        favoriteCount={favoriteCompetitions.length}
        newCount={newIds.size}
        dark={dark}
        onToggleTheme={toggleTheme}
        onOpenSubscribe={() => setShowSubscribe(true)}
        onOpenSources={() => setShowSources(true)}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5 sm:px-6">
        {/* Fallback Mode Notice */}
        {dataset.isMockFallback && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/90 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-100">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <span>
                <strong>开发联调模式：</strong>
                尚未检测到后端管线写入 <code className="rounded bg-amber-200/60 px-1 dark:bg-amber-500/20">public/data/</code>，当前展示基于真实样本构建的契约数据。
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={refreshing}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span>检测真实数据</span>
            </button>
          </div>
        )}

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <>
            {/* Compact KPI Strip */}
            <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3.5">
              <KpiTile
                icon={Layers}
                label="已同步赛事"
                value={allCompetitions.length}
                sub={`更新于 ${formatTimestamp(dataset.meta.generatedAt).slice(5)}`}
                onClick={() => setFilters(DEFAULT_FILTERS)}
              />
              <KpiTile
                icon={Trophy}
                label="校省双报"
                value={allDualMatches.length}
                sub="同赛双入口核对"
                accent="brand"
                onClick={() => {
                  setFilters(DEFAULT_FILTERS);
                }}
              />
              <KpiTile
                icon={Clock}
                label="进行中 / 未开始"
                value={activeCount}
                sub="点击快速过滤"
                accent="emerald"
                onClick={() => setFilters((prev) => ({ ...prev, hideEnded: true }))}
              />
              <KpiTile
                icon={Award}
                label="白名单命中"
                value={whitelistCount}
                sub="高教学会参考目录"
                accent="amber"
                onClick={() => setFilters((prev) => ({ ...prev, tier: 'whitelist' }))}
              />
            </section>

            {/* New Discoveries Banner */}
            {newIds.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300/80 bg-emerald-50/85 px-4 py-2.5 text-xs text-emerald-950 dark:border-emerald-700/60 dark:bg-emerald-950/35 dark:text-emerald-100">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    本次发现 <strong className="tabular-nums">{newIds.size}</strong> 项近期新增赛事，点击可单独查看防漏赛。
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, onlyNew: !prev.onlyNew }))}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                  >
                    {filters.onlyNew ? '显示全部' : '仅看新增'}
                  </button>
                  <button
                    type="button"
                    onClick={markAllSeen}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-canvas-darkSurface dark:text-emerald-200"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>全部标为已阅</span>
                  </button>
                </div>
              </div>
            )}

            {/* Dual Registration Highlight */}
            <DualMatchSection
              matches={filteredDualMatches}
              byId={competitionsById}
              totalMatchesCount={allDualMatches.length}
            />

            {/* Multi-dimensional Filter Bar */}
            <FilterBar
              filters={filters}
              onChange={setFilters}
              categoryCounts={categoryCounts}
              newCount={newIds.size}
              favoriteCount={favoriteCompetitions.length}
            />

            {/* Result Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-stone-500 dark:text-stone-400">
              <span className="tabular-nums">
                共找到 <strong className="text-stone-900 dark:text-stone-100">{filteredCompetitions.length}</strong> 项赛事
                {filters.category !== 'all' || filters.tier !== 'all' || filters.query.trim()
                  ? '（已按条件筛选）'
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className="font-semibold text-brand-700 hover:underline dark:text-brand-300"
              >
                切换到竞赛日历视图 →
              </button>
            </div>

            {/* Competition Cards Grid */}
            {filteredCompetitions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center dark:border-stone-700 dark:bg-canvas-darkCard">
                <p className="text-sm font-semibold text-stone-700 dark:text-stone-200">
                  没有符合当前筛选条件的比赛
                </p>
                <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                  可以尝试重置筛选条件，或前往「白名单目录」查看往年惯例赛程与官方网站。
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFilters(DEFAULT_FILTERS)}
                    className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    重置全部筛选
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('catalog')}
                    className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-canvas-surface dark:border-stone-700 dark:text-stone-200"
                  >
                    查看白名单目录
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                  {pagedCompetitions.map((item) => (
                    <CompetitionCard
                      key={item.id}
                      item={item}
                      todayIso={todayIso}
                      isNew={newIds.has(item.id)}
                      isFavorite={favoriteIds.has(item.id)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>

                {remainingCount > 0 && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                      className="rounded-xl border border-stone-300 bg-white px-5 py-2 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:border-brand-400 hover:text-brand-700 dark:border-stone-700 dark:bg-canvas-darkCard dark:text-stone-200"
                    >
                      加载更多（剩余 {remainingCount} 项）
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* Calendar Tab */}
        {activeTab === 'calendar' && (
          <CalendarView
            competitions={filteredCompetitions}
            allCompetitionsById={competitionsById}
            catalogItems={catalogItems}
            disclaimer={dataset.catalog.disclaimer}
            filters={filters}
            onFiltersChange={setFilters}
            todayIso={todayIso}
            newIds={newIds}
            favoriteIds={favoriteIds}
            onToggleFavorite={toggleFavorite}
          />
        )}

        {/* Whitelist Catalog Tab */}
        {activeTab === 'catalog' && (
          <CatalogView
            catalog={dataset.catalog}
            competitionsById={competitionsById}
            query={filters.query}
            todayIso={todayIso}
          />
        )}

        {/* My Favorites & Custom Bookmarks Tab */}
        {activeTab === 'my' && (
          <MyHubView
            favoriteCompetitions={favoriteCompetitions}
            sources={dataset.meta.sources}
            bookmarks={bookmarks}
            todayIso={todayIso}
            newIds={newIds}
            favoriteIds={favoriteIds}
            onToggleFavorite={toggleFavorite}
            onAddBookmark={addBookmark}
            onRemoveBookmark={removeBookmark}
          />
        )}

        {/* Footer Disclaimer */}
        <footer className="border-t border-stone-200/80 pt-5 text-center text-[11px] leading-relaxed text-stone-500 dark:border-stone-800 dark:text-stone-400">
          <p>{dataset.catalog.disclaimer || OFFICIAL_DISCLAIMER}</p>
          <p className="mt-1">
            报名资格、实际截止时间与附件材料请以各主办平台网页为准 · CompHub 静态契约 v
            {dataset.meta.schemaVersion}
          </p>
        </footer>
      </main>

      <IcsSubscribeModal
        open={showSubscribe}
        onClose={() => setShowSubscribe(false)}
        allCompetitions={allCompetitions}
        filteredCompetitions={filteredCompetitions}
        hasBackendIcs={dataset.hasBackendIcs}
      />

      <SourceStatusModal
        open={showSources}
        onClose={() => setShowSources(false)}
        meta={dataset.meta}
        isMockFallback={dataset.isMockFallback}
        fallbackReason={dataset.fallbackReason}
        refreshing={refreshing}
        onRefresh={() => void refreshData()}
      />
    </div>
  );
}

function KpiTile({
  icon: Icon,
  label,
  value,
  sub,
  accent = 'neutral',
  onClick,
}: {
  icon: typeof Layers;
  label: string;
  value: number;
  sub: string;
  accent?: 'neutral' | 'brand' | 'emerald' | 'amber';
  onClick: () => void;
}) {
  const iconTone = {
    neutral: 'bg-canvas-surface text-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200',
    brand: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300',
    emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  }[accent];

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-2xl border border-stone-200/80 bg-white p-3.5 text-left shadow-card transition-all hover:border-brand-300 hover:shadow-card-hover dark:border-stone-800 dark:bg-canvas-darkCard dark:hover:border-brand-700"
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconTone}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">{label}</p>
        <p className="tabular-nums text-xl font-bold leading-tight text-stone-900 dark:text-stone-50">
          {value}
        </p>
        <p className="truncate text-[10px] text-stone-400 dark:text-stone-500">{sub}</p>
      </div>
    </button>
  );
}
