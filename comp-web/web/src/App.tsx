import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  AiSummaryEntry,
  CatalogItem,
  CategoryId,
  CompHubDataset,
  CompetitionItem,
  DualMatchItem,
  FilterState,
  UiThemePreset,
} from './types/contract';
import { OFFICIAL_DISCLAIMER, TIER_MAP } from './constants/taxonomy';
import {
  fetchCompetitionDetailText,
  summarizeWithAi,
} from './services/aiSummarizer';
import { pushProvincialSnapshotToGitHub } from './services/adminPublisher';
import {
  loadCompHubDataset,
  readCachedNativeDataset,
} from './services/dataLoader';
import { shanghaiNowIso } from './services/dateParser';
import {
  isNativeApp,
  registerAndroidBackHandler,
  shareContent,
  syncSystemBars,
} from './services/nativeBridge';
import { syncCompetitionReminders } from './services/notificationService';
import { formatTimestamp, todayShanghaiIso } from './utils/dates';
import {
  resolveCatalogPreview,
  resolveCompetitionPreview,
  resolveDualMatchPreview,
  type CompetitionPreviewContext,
} from './utils/competitionPreview';
import {
  DEFAULT_FILTERS,
  matchesCompetitionFilters,
  sortCompetitions,
} from './utils/filters';
import {
  customBookmarksToCompetitions,
  useAdminSyncConfig,
  useAiConfig,
  useAiSummaryCache,
  useAppearanceConfig,
  useCustomBookmarks,
  useDeveloperMode,
  useFavorites,
  useFocusCategories,
  useManualAwards,
  useParticipationMap,
  useProvincialAwardStore,
  useReadAnnouncements,
  useReminderConfig,
  useRemoteSourceConfig,
  useSeenTracker,
  useTeamProfiles,
  useTheme,
} from './hooks/useLocalState';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { DualMatchSection } from './components/DualMatchSection';
import { CompetitionCard } from './components/CompetitionCard';
import { CalendarView } from './components/CalendarView';
import { CatalogView } from './components/CatalogView';
import { MyHubView, type MyHubSection } from './components/MyHubView';
import { IcsSubscribeModal, SourceStatusModal } from './components/Modals';
import { AnnouncementBar, AnnouncementModal } from './components/AnnouncementBar';
import { UrgentStrip } from './components/UrgentStrip';
import { AiSummaryModal, type AiModalState } from './components/AiSummaryModal';
import { CompetitionDetailModal } from './components/CompetitionDetailModal';
import { DailyBriefCard } from './components/DailyBriefCard';
import { PullToRefresh } from './components/PullToRefresh';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { Toast } from './components/Toast';
import { ToolboxView } from './components/ToolboxView';
import { LandingCover } from './components/LandingCover';

const COVER_SKIP_KEY = 'comphub.skipWebCover.v1';
const COVER_ENTERED_SESSION_KEY = 'comphub.enteredWebApp.v1';

function readInitialSkipCover(): boolean {
  try {
    return window.localStorage.getItem(COVER_SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

function shouldShowInitialCover(): boolean {
  if (isNativeApp()) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('cover') === '1') return true;
    if (params.get('app') === '1') return false;
    if (window.sessionStorage.getItem(COVER_ENTERED_SESSION_KEY) === '1') return false;
    if (readInitialSkipCover()) return false;
  } catch {
    return true;
  }
  return true;
}

const PAGE_SIZE = 36;

const THEME_META_COLOR: Record<UiThemePreset, { light: string; dark: string }> = {
  axolotl: { light: '#fdf2f8', dark: '#0d0812' },
  glacier: { light: '#ebf8f7', dark: '#051116' },
  obsidian: { light: '#f3f0ff', dark: '#090814' },
  minimal: { light: '#f4f6f9', dark: '#090d14' },
};

const INITIAL_AI_MODAL: AiModalState = {
  open: false,
  cacheKey: '',
  title: '',
  loading: false,
  stageLabel: '',
  entry: null,
  error: null,
  insufficientText: false,
  rawExcerpt: '',
  mode: 'single',
};

export default function App() {
  const { dark, setDark, toggle: toggleTheme } = useTheme();
  const { appearance, setAppearance } = useAppearanceConfig();
  const { favoriteIds, favoriteList, toggleFavorite, replaceFavorites } = useFavorites();
  const { bookmarks, addBookmark, removeBookmark, replaceBookmarks } = useCustomBookmarks();
  const { participation, updateParticipation, replaceParticipation } = useParticipationMap();
  const {
    provincialAwardStore,
    setProvincialStore,
    clearProvincialStore,
  } = useProvincialAwardStore();
  const {
    manualAwards,
    addManualAward,
    updateManualAward,
    removeManualAward,
    replaceManualAwards,
  } = useManualAwards();
  const {
    teamProfiles,
    addTeamProfile,
    updateTeamProfile,
    removeTeamProfile,
    replaceTeamProfiles,
  } = useTeamProfiles();
  const { devUnlocked, setDevUnlocked } = useDeveloperMode();
  const { adminSyncConfig, setAdminSyncConfig, clearAdminToken } = useAdminSyncConfig();
  const {
    focusCategories,
    applyFocusOnStart,
    toggleFocusCategory,
    setFocusList,
    setApplyFocusOnStart,
  } = useFocusCategories();
  const { aiConfig, setAiConfig } = useAiConfig();
  const { summaryCache, saveSummary, clearSummaries } = useAiSummaryCache();
  const { reminderConfig, setReminderConfig } = useReminderConfig();
  const { remoteConfig, setRemoteConfig } = useRemoteSourceConfig();
  const { dismissedAnnouncementIds, dismissAnnouncement } = useReadAnnouncements();

  const [dataset, setDataset] = useState<CompHubDataset | null>(() =>
    isNativeApp() ? readCachedNativeDataset() : null,
  );
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [myHubSection, setMyHubSection] = useState<MyHubSection>('awards');
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...DEFAULT_FILTERS,
    onlyMyCategories: applyFocusOnStart && focusCategories.length > 0,
  }));
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [showSubscribe, setShowSubscribe] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [showAnnouncements, setShowAnnouncements] = useState(false);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [detailPreview, setDetailPreview] = useState<CompetitionPreviewContext | null>(null);
  const [calendarDaySheetOpen, setCalendarDaySheetOpen] = useState(false);
  const [aiModal, setAiModal] = useState<AiModalState>(INITIAL_AI_MODAL);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [skipCoverNextTime, setSkipCoverNextTime] = useState<boolean>(() => readInitialSkipCover());
  const [showCover, setShowCover] = useState<boolean>(() => shouldShowInitialCover());

  const aiTargetRef = useRef<{
    mode: 'single' | 'dual';
    items: CompetitionItem[];
    title: string;
    cacheKey: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const remoteConfigRef = useRef(remoteConfig);
  remoteConfigRef.current = remoteConfig;

  const todayIso = useMemo(() => todayShanghaiIso(), []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const refreshData = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await loadCompHubDataset(remoteConfigRef.current);
      setDataset(next);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  useEffect(() => {
    void syncSystemBars(dark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const palette = THEME_META_COLOR[appearance.preset] ?? THEME_META_COLOR.axolotl;
      metaTheme.setAttribute('content', dark ? palette.dark : palette.light);
    }
  }, [appearance.preset, dark]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [filters]);

  // Android hardware back button handling
  useEffect(() => {
    return registerAndroidBackHandler(
      () => {
        if (aiModal.open) {
          setAiModal((prev) => ({ ...prev, open: false }));
          return true;
        }
        if (detailPreview) {
          setDetailPreview(null);
          return true;
        }
        if (calendarDaySheetOpen && activeTab === 'calendar') {
          setCalendarDaySheetOpen(false);
          return true;
        }
        if (showAnnouncements) {
          setShowAnnouncements(false);
          return true;
        }
        if (showSubscribe) {
          setShowSubscribe(false);
          return true;
        }
        if (showSources) {
          setShowSources(false);
          return true;
        }
        if (activeTab !== 'overview') {
          setActiveTab('overview');
          return true;
        }
        return false;
      },
      () => showToast('再按一次返回键退出应用'),
    );
  }, [
    activeTab,
    aiModal.open,
    calendarDaySheetOpen,
    detailPreview,
    showAnnouncements,
    showSources,
    showSubscribe,
    showToast,
  ]);

  const allCompetitions = dataset?.competitions.competitions ?? [];
  const allDualMatches = dataset?.competitions.dualMatches ?? [];
  const catalogItems = dataset?.catalog.items ?? [];
  const announcements = dataset?.announcements.items ?? [];

  const customCompetitions = useMemo(
    () => customBookmarksToCompetitions(bookmarks, todayIso),
    [bookmarks, todayIso],
  );

  const allWithCustomCompetitions = useMemo(
    () => [...allCompetitions, ...customCompetitions],
    [allCompetitions, customCompetitions],
  );

  const { newIds, markAllSeen } = useSeenTracker(
    allCompetitions,
    dataset?.meta.generatedAt ?? '',
  );

  const competitionsById = useMemo(
    () => new Map(allWithCustomCompetitions.map((item) => [item.id, item])),
    [allWithCustomCompetitions],
  );

  const catalogById = useMemo(
    () => new Map(catalogItems.map((item) => [item.id, item])),
    [catalogItems],
  );

  const favoriteCompetitions = useMemo<CompetitionItem[]>(() => {
    const items = allCompetitions.filter((c) => favoriteIds.has(c.id));
    return sortCompetitions(items, 'smart', todayIso);
  }, [allCompetitions, favoriteIds, todayIso]);

  // Keep native deadline reminders synced with favorited competitions + custom scheduled events
  useEffect(() => {
    const tracked = [...favoriteCompetitions, ...customCompetitions];
    void syncCompetitionReminders(tracked, reminderConfig);
  }, [customCompetitions, favoriteCompetitions, reminderConfig]);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<CategoryId, number>> = {};
    const relaxed: FilterState = { ...filters, category: 'all' };
    for (const item of allCompetitions) {
      if (
        !matchesCompetitionFilters(
          item,
          relaxed,
          newIds,
          favoriteIds,
          catalogById,
          focusCategories,
        )
      ) {
        continue;
      }
      for (const cat of item.categories) {
        counts[cat] = (counts[cat] ?? 0) + 1;
      }
    }
    return counts;
  }, [allCompetitions, catalogById, favoriteIds, filters, focusCategories, newIds]);

  const filteredCompetitions = useMemo(() => {
    const matched = allCompetitions.filter((item) =>
      matchesCompetitionFilters(
        item,
        filters,
        newIds,
        favoriteIds,
        catalogById,
        focusCategories,
      ),
    );
    return sortCompetitions(matched, filters.sort, todayIso);
  }, [allCompetitions, catalogById, favoriteIds, filters, focusCategories, newIds, todayIso]);

  const filteredCalendarCompetitions = useMemo(() => {
    const matched = allWithCustomCompetitions.filter((item) =>
      matchesCompetitionFilters(
        item,
        filters,
        newIds,
        favoriteIds,
        catalogById,
        focusCategories,
      ),
    );
    return sortCompetitions(matched, filters.sort, todayIso);
  }, [allWithCustomCompetitions, catalogById, favoriteIds, filters, focusCategories, newIds, todayIso]);

  const filteredDualMatches = useMemo(() => {
    return allDualMatches.filter((match) => {
      const school = competitionsById.get(match.schoolCompetitionId);
      const provincial = competitionsById.get(match.provincialCompetitionId);
      if (!school || !provincial) return false;
      const dualFilters: FilterState = { ...filters, source: 'all' };
      return (
        matchesCompetitionFilters(
          school,
          dualFilters,
          newIds,
          favoriteIds,
          catalogById,
          focusCategories,
        ) ||
        matchesCompetitionFilters(
          provincial,
          dualFilters,
          newIds,
          favoriteIds,
          catalogById,
          focusCategories,
        )
      );
    });
  }, [allDualMatches, catalogById, competitionsById, favoriteIds, filters, focusCategories, newIds]);

  const activeCount = useMemo(
    () => allCompetitions.filter((c) => c.status === 'ongoing' || c.status === 'upcoming').length,
    [allCompetitions],
  );

  const whitelistCount = useMemo(
    () => allCompetitions.filter((c) => c.inNationalWhitelist).length,
    [allCompetitions],
  );

  const runAiSummary = useCallback(
    async (
      target: { mode: 'single' | 'dual'; items: CompetitionItem[]; title: string; cacheKey: string },
      forceRegenerate: boolean,
      manualSourceText?: string,
    ) => {
      aiTargetRef.current = target;
      const cached = !forceRegenerate && !manualSourceText ? summaryCache[target.cacheKey] : undefined;
      if (cached) {
        setAiModal({
          open: true,
          cacheKey: target.cacheKey,
          title: target.title,
          loading: false,
          stageLabel: '',
          entry: cached,
          error: null,
          insufficientText: false,
          rawExcerpt: '',
          mode: target.mode,
        });
        return;
      }

      if (!aiConfig.apiKey.trim()) {
        setAiModal({
          open: true,
          cacheKey: target.cacheKey,
          title: target.title,
          loading: false,
          stageLabel: '',
          entry: null,
          error: null,
          insufficientText: false,
          rawExcerpt: '',
          mode: target.mode,
        });
        return;
      }

      setAiModal({
        open: true,
        cacheKey: target.cacheKey,
        title: target.title,
        loading: true,
        stageLabel: manualSourceText ? '正在调用 AI 生成参赛指南…' : '正在抓取官方通知正文…',
        entry: null,
        error: null,
        insufficientText: false,
        rawExcerpt: '',
        mode: target.mode,
      });

      try {
        let combinedText = manualSourceText ?? '';
        if (!manualSourceText) {
          const details = await Promise.all(target.items.map((it) => fetchCompetitionDetailText(it)));
          const usable = details.filter((d) => d.status === 'ok');
          if (usable.length === 0) {
            setAiModal((prev) => ({
              ...prev,
              loading: false,
              insufficientText: true,
              rawExcerpt: details.map((d) => d.text).join('\n\n'),
            }));
            return;
          }
          combinedText = details.map((d) => d.text).join('\n\n---\n\n');
        }

        setAiModal((prev) => ({ ...prev, stageLabel: '正在调用 AI提炼核心规则与时间点…' }));
        const markdown = await summarizeWithAi(aiConfig, combinedText, target.title, target.mode);
        const entry: AiSummaryEntry = {
          key: target.cacheKey,
          title: target.title,
          summaryMarkdown: markdown,
          model: aiConfig.model,
          createdAt: shanghaiNowIso(),
          sourceExcerptLength: combinedText.length,
        };
        saveSummary(entry);
        setAiModal((prev) => ({
          ...prev,
          loading: false,
          entry,
          insufficientText: false,
        }));
      } catch (err) {
        setAiModal((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : '生成失败',
        }));
      }
    },
    [aiConfig, saveSummary, summaryCache],
  );

  const handleOpenCompetitionPreview = useCallback(
    (item: CompetitionItem) => {
      if (item.sourceCategory === 'custom') return;
      setDetailPreview(
        resolveCompetitionPreview(
          item,
          allCompetitions,
          allDualMatches,
          competitionsById,
          catalogById,
        ),
      );
    },
    [allCompetitions, allDualMatches, catalogById, competitionsById],
  );

  const handleOpenDualPreview = useCallback(
    (match: DualMatchItem, school: CompetitionItem, provincial: CompetitionItem) => {
      setDetailPreview(resolveDualMatchPreview(match, school, provincial, catalogById));
    },
    [catalogById],
  );

  const handleOpenCatalogPreview = useCallback(
    (catalogItem: CatalogItem) => {
      const ctx = resolveCatalogPreview(catalogItem, competitionsById, allDualMatches, catalogById);
      if (ctx) {
        setDetailPreview(ctx);
      }
    },
    [allDualMatches, catalogById, competitionsById],
  );

  const handleSummarizeSingle = useCallback(
    (item: CompetitionItem) => {
      void runAiSummary(
        { mode: 'single', items: [item], title: item.title, cacheKey: item.id },
        false,
      );
    },
    [runAiSummary],
  );

  const handleSummarizeDual = useCallback(
    (match: DualMatchItem, school: CompetitionItem, provincial: CompetitionItem) => {
      void runAiSummary(
        {
          mode: 'dual',
          items: [school, provincial],
          title: match.displayTitle,
          cacheKey: `dual:${match.id}`,
        },
        false,
      );
    },
    [runAiSummary],
  );

  const handleShareCompetition = useCallback(
    async (item: CompetitionItem) => {
      const tier = TIER_MAP[item.tier]?.label ?? item.tier;
      const dl = item.registrationDeadline
        ? `报名截止：${item.registrationDeadlineRaw || item.registrationDeadline}`
        : null;
      const lines = [
        `【${tier}】${item.title}`,
        dl,
        item.scheduleText,
        `官方页面：${item.url}`,
      ].filter(Boolean);
      const res = await shareContent({
        title: item.title,
        text: lines.join('\n'),
        url: item.url,
      });
      if (res === 'copied') showToast('已复制竞赛信息，可直接粘贴发给队友');
    },
    [showToast],
  );

  const handleShareDual = useCallback(
    async (match: DualMatchItem, school: CompetitionItem, provincial: CompetitionItem) => {
      const lines = [
        `【校省双报】${match.displayTitle}`,
        `校赛入口：${school.url}`,
        `省赛入口：${provincial.url}`,
      ];
      const res = await shareContent({
        title: match.displayTitle,
        text: lines.join('\n'),
        url: provincial.url,
      });
      if (res === 'copied') showToast('已复制双报链接，可直接粘贴发给队友');
    },
    [showToast],
  );

  const handlePushProvincialToWebsite = useCallback(
    async ({ refreshFirst, force }: { refreshFirst: boolean; force: boolean }) => {
      let targetDataset = dataset;
      if (refreshFirst) {
        setRefreshing(true);
        try {
          targetDataset = await loadCompHubDataset(remoteConfigRef.current);
          setDataset(targetDataset);
        } finally {
          setRefreshing(false);
        }
      }
      const comps = targetDataset?.competitions.competitions ?? [];
      const provSource = targetDataset?.meta.sources.find((s) => s.id === 'liaoning_provincial');
      const res = await pushProvincialSnapshotToGitHub(adminSyncConfig, comps, {
        force,
        fetchedAt: provSource?.fetchedAt,
      });

      setAdminSyncConfig({
        ...adminSyncConfig,
        lastPushedAt: res.fetchedAt,
        lastPushedCount: res.count,
        lastCommitUrl: res.commitUrl,
        lastContentHash: res.contentHash,
      });

      if (res.skippedUnchanged) {
        showToast(`官网省赛数据已是最新（${res.count} 项），无需重复提交`);
      } else {
        showToast(`已回传 ${res.count} 项省赛到官网，GitHub Actions 正在自动部署`);
      }
    },
    [adminSyncConfig, dataset, setAdminSyncConfig, showToast],
  );

  const handleToggleSkipCover = useCallback((next: boolean) => {
    setSkipCoverNextTime(next);
    try {
      window.localStorage.setItem(COVER_SKIP_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleEnterFromCover = useCallback((tab: ActiveTab = 'overview') => {
    setActiveTab(tab);
    setShowCover(false);
    try {
      window.sessionStorage.setItem(COVER_ENTERED_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenCover = useCallback(() => {
    setShowCover(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (showCover && !isNativeApp()) {
    return (
      <>
        <LandingCover
          totalCount={dataset ? allCompetitions.length : 394}
          dualMatchCount={dataset ? allDualMatches.length : 33}
          whitelistCount={dataset ? whitelistCount : 93}
          catalogCount={dataset ? catalogItems.length : 84}
          dark={dark}
          skipNextTime={skipCoverNextTime}
          onToggleSkipNextTime={handleToggleSkipCover}
          onToggleTheme={toggleTheme}
          onEnterApp={handleEnterFromCover}
          onNotifyToast={showToast}
        />
        <Toast message={toastMsg} />
      </>
    );
  }

  if (!dataset) {
    return (
      <div className="relative isolate flex min-h-screen items-center justify-center">
        <div className="axolotl-bg" />
        <div className="glass-panel flex flex-col items-center gap-3 rounded-3xl px-8 py-6 text-slate-600 dark:text-slate-300">
          <RefreshCw className="h-6 w-6 animate-spin text-brand-500" />
          <p className="text-sm font-medium">正在同步校赛与省赛数据…</p>
        </div>
      </div>
    );
  }

  const pagedCompetitions = filteredCompetitions.slice(0, visibleLimit);
  const remainingCount = filteredCompetitions.length - pagedCompetitions.length;

  return (
    <div className="relative isolate min-h-screen pb-24 text-slate-900 md:pb-10 dark:text-slate-100">
      <div className="axolotl-bg" />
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
        refreshing={refreshing}
        onRefresh={() => void refreshData()}
        onToggleTheme={toggleTheme}
        onOpenSubscribe={() => setShowSubscribe(true)}
        onOpenSources={() => setShowSources(true)}
        onOpenCover={isNativeApp() ? undefined : handleOpenCover}
      />

      <PullToRefresh onRefresh={refreshData} refreshing={refreshing}>
        <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5 sm:px-6">
          {/* Announcements Banner */}
          <AnnouncementBar
            items={announcements}
            dismissedIds={dismissedAnnouncementIds}
            onDismiss={dismissAnnouncement}
            onOpenAll={(id) => {
              setSelectedAnnId(id ?? null);
              setShowAnnouncements(true);
            }}
          />

          {/* Fallback Mode Notice */}
          {dataset.isMockFallback && (
            <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl border-amber-300/60 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-400/30 dark:text-amber-100">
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
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
                <span>检测真实数据</span>
              </button>
            </div>
          )}

          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <>
              <DailyBriefCard
                competitions={allCompetitions}
                favoriteCompetitions={favoriteCompetitions}
                catalogItems={catalogItems}
                newIds={newIds}
                focusCategories={focusCategories}
                todayIso={todayIso}
                onFilterEndingSoon={() =>
                  setFilters({ ...DEFAULT_FILTERS, hideEnded: true, sort: 'deadline' })
                }
                onFilterActive={() =>
                  setFilters({ ...DEFAULT_FILTERS, hideEnded: true })
                }
                onFilterNew={() =>
                  setFilters({ ...DEFAULT_FILTERS, onlyNew: true })
                }
                onOpenMyTracking={() => {
                  setActiveTab('my');
                  setMyHubSection('tracking');
                }}
                onOpenCalendar={() => setActiveTab('calendar')}
              />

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
                  onClick={() => setFilters(DEFAULT_FILTERS)}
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

              <UrgentStrip
                competitions={allCompetitions}
                todayIso={todayIso}
                onOpenDetail={handleOpenCompetitionPreview}
                onSummarize={handleSummarizeSingle}
                onFilterActive={() => setFilters((prev) => ({ ...prev, hideEnded: true }))}
              />

              {newIds.size > 0 && (
                <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl border-emerald-400/45 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-950 dark:border-emerald-400/30 dark:text-emerald-100">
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
                      className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>全部标为已阅</span>
                    </button>
                  </div>
                </div>
              )}

              <DualMatchSection
                matches={filteredDualMatches}
                byId={competitionsById}
                totalMatchesCount={allDualMatches.length}
                onOpenPreview={handleOpenDualPreview}
                onSummarizeDual={handleSummarizeDual}
                onShareDual={(m, s, p) => void handleShareDual(m, s, p)}
              />

              <FilterBar
                filters={filters}
                onChange={setFilters}
                categoryCounts={categoryCounts}
                newCount={newIds.size}
                favoriteCount={favoriteCompetitions.length}
                focusCategoryCount={focusCategories.length}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="tabular-nums">
                  共找到 <strong className="text-slate-900 dark:text-slate-50">{filteredCompetitions.length}</strong> 项赛事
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

              {filteredCompetitions.length === 0 ? (
                <div className="glass-panel rounded-3xl px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    没有符合当前筛选条件的比赛
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    可以尝试重置筛选条件，或前往「白名单目录」查看往年惯例赛程与官方网站。
                  </p>
                  <div className="mt-4 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFilters(DEFAULT_FILTERS)}
                      className="glass-btn-primary rounded-xl px-4 py-2 text-xs"
                    >
                      重置全部筛选
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="glass-pill-btn rounded-xl px-4 py-2 text-xs font-semibold"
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
                        participationRecord={participation[item.id]}
                        hasAiSummary={Boolean(summaryCache[item.id])}
                        onToggleFavorite={toggleFavorite}
                        onOpenDetail={handleOpenCompetitionPreview}
                        onSummarize={handleSummarizeSingle}
                        onShare={(comp) => void handleShareCompetition(comp)}
                        onNotifyToast={showToast}
                      />
                    ))}
                  </div>

                  {remainingCount > 0 && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                        className="glass-pill-btn rounded-xl px-5 py-2 text-xs font-semibold shadow-sm"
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
              competitions={filteredCalendarCompetitions}
              allCompetitionsById={competitionsById}
              catalogItems={catalogItems}
              disclaimer={dataset.catalog.disclaimer}
              filters={filters}
              onFiltersChange={setFilters}
              todayIso={todayIso}
              newIds={newIds}
              favoriteIds={favoriteIds}
              focusCategories={focusCategories}
              onToggleFavorite={toggleFavorite}
              onOpenDetail={handleOpenCompetitionPreview}
              onSummarize={handleSummarizeSingle}
              onShare={(comp) => void handleShareCompetition(comp)}
              onNotifyToast={showToast}
              daySheetOpen={calendarDaySheetOpen}
              onDaySheetOpenChange={setCalendarDaySheetOpen}
            />
          )}

          {/* Whitelist Catalog Tab */}
          {activeTab === 'catalog' && (
            <CatalogView
              catalog={dataset.catalog}
              competitionsById={competitionsById}
              query={filters.query}
              todayIso={todayIso}
              onOpenPreview={handleOpenCatalogPreview}
            />
          )}

          {/* Toolbox Tab */}
          {activeTab === 'tools' && (
            <ToolboxView
              teamProfiles={teamProfiles}
              onAddTeamProfile={addTeamProfile}
              onUpdateTeamProfile={updateTeamProfile}
              onRemoveTeamProfile={removeTeamProfile}
              onNotifyToast={showToast}
            />
          )}

          {/* My Hub Tab */}
          {activeTab === 'my' && (
            <MyHubView
              section={myHubSection}
              onChangeSection={setMyHubSection}
              allCompetitions={allCompetitions}
              catalogItems={catalogItems}
              favoriteCompetitions={favoriteCompetitions}
              favoriteList={favoriteList}
              sources={dataset.meta.sources}
              bookmarks={bookmarks}
              announcements={announcements}
              todayIso={todayIso}
              newIds={newIds}
              favoriteIds={favoriteIds}
              participation={participation}
              provincialAwardStore={provincialAwardStore}
              manualAwards={manualAwards}
              teamProfiles={teamProfiles}
              devUnlocked={devUnlocked}
              adminSyncConfig={adminSyncConfig}
              dark={dark}
              appearance={appearance}
              focusCategories={focusCategories}
              applyFocusOnStart={applyFocusOnStart}
              aiConfig={aiConfig}
              aiCacheCount={Object.keys(summaryCache).length}
              reminderConfig={reminderConfig}
              remoteConfig={remoteConfig}
              onToggleFavorite={toggleFavorite}
              onUpdateParticipation={updateParticipation}
              onSaveProvincialStore={setProvincialStore}
              onClearProvincialStore={clearProvincialStore}
              onAddManualAward={addManualAward}
              onUpdateManualAward={updateManualAward}
              onRemoveManualAward={removeManualAward}
              onUnlockDev={() => setDevUnlocked(true)}
              onLockDev={() => setDevUnlocked(false)}
              onChangeAdminSyncConfig={setAdminSyncConfig}
              onClearAdminToken={clearAdminToken}
              onPushProvincialToWebsite={handlePushProvincialToWebsite}
              onAddBookmark={addBookmark}
              onRemoveBookmark={removeBookmark}
              onToggleFocusCategory={toggleFocusCategory}
              onSetFocusCategories={setFocusList}
              onChangeApplyFocusOnStart={setApplyFocusOnStart}
              onChangeAiConfig={setAiConfig}
              onClearAiCache={clearSummaries}
              onChangeReminderConfig={setReminderConfig}
              onChangeRemoteConfig={setRemoteConfig}
              onSetDark={setDark}
              onChangeAppearance={setAppearance}
              onRestoreBackup={(payload) => {
                replaceFavorites(payload.favoriteIds);
                replaceParticipation(payload.participation);
                replaceBookmarks(payload.bookmarks);
                if (payload.manualAwards) replaceManualAwards(payload.manualAwards);
                if (payload.provincialAwardStore) setProvincialStore(payload.provincialAwardStore);
                if (payload.teamProfiles) replaceTeamProfiles(payload.teamProfiles);
                setFocusList(payload.focusCategories);
                setApplyFocusOnStart(payload.applyFocusOnStart);
                setReminderConfig(payload.reminderConfig);
                setRemoteConfig(payload.remoteSourceConfig);
                if (payload.aiConfig) setAiConfig(payload.aiConfig);
              }}
              onOpenDetail={handleOpenCompetitionPreview}
              onSummarize={handleSummarizeSingle}
              onShare={(comp) => void handleShareCompetition(comp)}
              onOpenAnnouncements={() => {
                setSelectedAnnId(null);
                setShowAnnouncements(true);
              }}
              onRefreshData={() => void refreshData()}
              onNotifyToast={showToast}
            />
          )}

          {/* Footer Disclaimer */}
          <footer className="border-t border-white/50 pt-5 text-center text-[11px] leading-relaxed text-slate-500 dark:border-white/10 dark:text-slate-400">
            <p>{dataset.catalog.disclaimer || OFFICIAL_DISCLAIMER}</p>
            <p className="mt-1">
              报名资格、实际截止时间与附件材料请以各主办平台网页为准 · CompHub{' '}
              {dataset.dataMode === 'native' ? 'Android 混合直连版' : 'Web 静态契约'} v
              {dataset.meta.schemaVersion}
            </p>
          </footer>
        </main>
      </PullToRefresh>

      <IcsSubscribeModal
        open={showSubscribe}
        onClose={() => setShowSubscribe(false)}
        allCompetitions={allWithCustomCompetitions}
        filteredCompetitions={filteredCalendarCompetitions}
        hasBackendIcs={dataset.hasBackendIcs}
        remoteBaseUrl={remoteConfig.primaryBaseUrl}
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

      <AnnouncementModal
        open={showAnnouncements}
        onClose={() => setShowAnnouncements(false)}
        items={announcements}
        selectedId={selectedAnnId}
      />

      <CompetitionDetailModal
        preview={detailPreview}
        isFavorite={detailPreview ? favoriteIds.has(detailPreview.previewItem.id) : false}
        onClose={() => setDetailPreview(null)}
        onToggleFavorite={toggleFavorite}
        onSummarize={handleSummarizeSingle}
        onSummarizeDual={handleSummarizeDual}
        onShare={(comp) => void handleShareCompetition(comp)}
      />

      <AiSummaryModal
        state={aiModal}
        aiConfig={aiConfig}
        onClose={() => setAiModal((prev) => ({ ...prev, open: false }))}
        onRegenerate={() => {
          if (aiTargetRef.current) {
            void runAiSummary(aiTargetRef.current, true);
          }
        }}
        onManualSummarize={(manualText) => {
          if (aiTargetRef.current) {
            void runAiSummary(aiTargetRef.current, true, manualText);
          }
        }}
        onShareSummary={async (entry) => {
          const res = await shareContent({
            title: `${entry.title} - AI 总结`,
            text: `【CompHub AI 参赛指南】${entry.title}\n\n${entry.summaryMarkdown}`,
          });
          if (res === 'copied') showToast('已复制 AI 总结内容');
        }}
        onOpenSettings={() => {
          setActiveTab('my');
          setMyHubSection('settings');
        }}
      />

      <ScrollToTopButton />

      <Toast message={toastMsg} />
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
    neutral: 'bg-white/75 text-slate-700 border border-white/80 dark:bg-white/10 dark:text-slate-100 dark:border-white/15',
    brand: 'bg-brand-500/15 text-brand-700 border border-brand-400/30 dark:text-brand-200',
    emerald: 'bg-emerald-500/15 text-emerald-700 border border-emerald-400/30 dark:text-emerald-200',
    amber: 'bg-amber-500/15 text-amber-800 border border-amber-400/35 dark:text-amber-200',
  }[accent];

  return (
    <button
      type="button"
      onClick={onClick}
      className="glass-card glass-card-hover flex items-center gap-3 rounded-2xl p-3.5 text-left"
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl backdrop-blur-md ${iconTone}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
        <p className="tabular-nums text-xl font-bold leading-tight text-slate-900 dark:text-slate-50">
          {value}
        </p>
        <p className="truncate text-[10px] text-slate-400 dark:text-slate-500">{sub}</p>
      </div>
    </button>
  );
}
