import { useRef, useState } from 'react';
import {
  Award,
  Bell,
  Bookmark,
  Bot,
  CalendarPlus,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  Link2,
  Megaphone,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AdminSyncConfig,
  AiConfig,
  AnnouncementItem,
  AppearanceConfig,
  AwardLevel,
  CatalogItem,
  CategoryId,
  CompetitionItem,
  CustomBookmark,
  GlassIntensity,
  ManualAwardEntry,
  ParticipationRecord,
  ParticipationStage,
  ProvincialAwardStore,
  ReminderConfig,
  RemoteSourceConfig,
  SourceMeta,
  TeamProfile,
  UiThemePreset,
  UpdateCheckResult,
} from '../types/contract';
import {
  AWARD_LEVEL_OPTIONS,
  CATEGORIES,
  CATEGORY_MAP,
  MAJOR_PRESETS,
} from '../constants/taxonomy';
import {
  DEFAULT_REMOTE_SOURCE_CONFIG,
  PARTICIPATION_STAGES,
  buildUserBackupPayload,
  parseUserBackupPayload,
} from '../hooks/useLocalState';
import { AI_PRESETS, testAiConnection } from '../services/aiSummarizer';
import { exportTextFile, isNativeApp, openExternalUrl } from '../services/nativeBridge';
import { ensureNotificationPermission, sendTestNotification } from '../services/notificationService';
import { summarizeHonors } from '../services/provincialAwardSync';
import { checkAppUpdate, getAppVersion } from '../services/updateChecker';
import { formatAwardsResumeMarkdown, summarizeAwardCounts } from '../utils/awards';
import { sanitizeHttpUrl } from '../utils/filters';
import { downloadIcsFile } from '../utils/ics';
import { CompetitionCard } from './CompetitionCard';
import { DeveloperOptionsSection } from './DeveloperOptionsSection';
import { HonorsWallSection } from './HonorsWallSection';

export type MyHubSection = 'awards' | 'tracking' | 'bookmarks' | 'settings';

interface MyHubViewProps {
  section: MyHubSection;
  onChangeSection: (section: MyHubSection) => void;
  allCompetitions: CompetitionItem[];
  catalogItems: CatalogItem[];
  favoriteCompetitions: CompetitionItem[];
  favoriteList: string[];
  sources: SourceMeta[];
  bookmarks: CustomBookmark[];
  announcements: AnnouncementItem[];
  todayIso: string;
  newIds: Set<string>;
  favoriteIds: Set<string>;
  participation: Record<string, ParticipationRecord>;
  provincialAwardStore: ProvincialAwardStore;
  manualAwards: ManualAwardEntry[];
  teamProfiles: TeamProfile[];
  devUnlocked: boolean;
  adminSyncConfig: AdminSyncConfig;
  dark: boolean;
  appearance: AppearanceConfig;
  focusCategories: CategoryId[];
  applyFocusOnStart: boolean;
  aiConfig: AiConfig;
  aiCacheCount: number;
  reminderConfig: ReminderConfig;
  remoteConfig: RemoteSourceConfig;
  onToggleFavorite: (id: string) => void;
  onUpdateParticipation: (
    id: string,
    patch: Partial<Omit<ParticipationRecord, 'updatedAt'>>,
  ) => void;
  onSaveProvincialStore: (next: ProvincialAwardStore) => boolean;
  onClearProvincialStore: () => boolean;
  onAddManualAward: (
    entry: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>,
  ) => boolean;
  onUpdateManualAward: (
    id: string,
    patch: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>,
  ) => boolean;
  onRemoveManualAward: (id: string) => boolean;
  onUnlockDev: () => void;
  onLockDev: () => void;
  onChangeAdminSyncConfig: (next: AdminSyncConfig) => void;
  onClearAdminToken: () => void;
  onPushProvincialToWebsite: (options: {
    refreshFirst: boolean;
    force: boolean;
  }) => Promise<void>;
  onAddBookmark: (entry: Omit<CustomBookmark, 'id' | 'createdAt'>) => void;
  onRemoveBookmark: (id: string) => void;
  onToggleFocusCategory: (cat: CategoryId) => void;
  onSetFocusCategories: (cats: CategoryId[]) => void;
  onChangeApplyFocusOnStart: (val: boolean) => void;
  onChangeAiConfig: (next: AiConfig) => void;
  onClearAiCache: () => void;
  onChangeReminderConfig: (next: ReminderConfig) => void;
  onChangeRemoteConfig: (next: RemoteSourceConfig) => void;
  onSetDark: (dark: boolean) => void;
  onChangeAppearance: (next: AppearanceConfig) => void;
  onRestoreBackup: (payload: ReturnType<typeof parseUserBackupPayload>) => void;
  onOpenDetail?: (item: CompetitionItem) => void;
  onSummarize: (item: CompetitionItem) => void;
  onShare: (item: CompetitionItem) => void;
  onOpenAnnouncements: () => void;
  onRefreshData: () => void;
  onNotifyToast: (msg: string) => void;
}

const THEME_PRESET_OPTIONS: {
  id: UiThemePreset;
  label: string;
  desc: string;
  swatchHex: string;
}[] = [
  { id: 'axolotl', label: '系统蓝', desc: '经典默认', swatchHex: '#007AFF' },
  { id: 'glacier', label: '青瓷绿', desc: '冷静学术', swatchHex: '#0D8A82' },
  { id: 'obsidian', label: '星际靛', desc: '深邃专注', swatchHex: '#5856D6' },
  { id: 'minimal', label: '石墨灰', desc: '极简克制', swatchHex: '#555558' },
];

const GLASS_INTENSITY_OPTIONS: { id: GlassIntensity; label: string }[] = [
  { id: 'solid', label: '经典实感' },
  { id: 'frosted', label: '标准通透' },
  { id: 'clear', label: '轻盈通透' },
];

const LEAD_DAY_OPTIONS = [
  { day: 7, label: '提前 7 天' },
  { day: 3, label: '提前 3 天' },
  { day: 1, label: '提前 1 天' },
  { day: 0, label: '当天早上' },
];

export function MyHubView({
  section,
  onChangeSection,
  allCompetitions,
  catalogItems,
  favoriteCompetitions,
  favoriteList,
  sources,
  bookmarks,
  announcements,
  todayIso,
  newIds,
  favoriteIds,
  participation,
  provincialAwardStore,
  manualAwards,
  teamProfiles,
  devUnlocked,
  adminSyncConfig,
  dark,
  appearance,
  focusCategories,
  applyFocusOnStart,
  aiConfig,
  aiCacheCount,
  reminderConfig,
  remoteConfig,
  onToggleFavorite,
  onUpdateParticipation,
  onSaveProvincialStore,
  onClearProvincialStore,
  onAddManualAward,
  onUpdateManualAward,
  onRemoveManualAward,
  onUnlockDev,
  onLockDev,
  onChangeAdminSyncConfig,
  onClearAdminToken,
  onPushProvincialToWebsite,
  onAddBookmark,
  onRemoveBookmark,
  onToggleFocusCategory,
  onSetFocusCategories,
  onChangeApplyFocusOnStart,
  onChangeAiConfig,
  onClearAiCache,
  onChangeReminderConfig,
  onChangeRemoteConfig,
  onSetDark,
  onChangeAppearance,
  onRestoreBackup,
  onOpenDetail,
  onSummarize,
  onShare,
  onOpenAnnouncements,
  onRefreshData,
  onNotifyToast,
}: MyHubViewProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<CategoryId>('other');
  const [note, setNote] = useState('');
  const [dlDate, setDlDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [showKey, setShowKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [includeApiKeyInBackup, setIncludeApiKeyInBackup] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const exportableFavorites = favoriteCompetitions.filter((c) =>
    Boolean(c.registrationDeadline || c.startDate),
  );
  const awardedItems = favoriteCompetitions.filter(
    (c) => participation[c.id]?.stage === 'awarded',
  );
  const awardCounts = summarizeAwardCounts(awardedItems, participation);

  const handleCopyAwardsResume = async () => {
    if (awardedItems.length === 0) return;
    const md = formatAwardsResumeMarkdown(awardedItems, participation, todayIso);
    try {
      await navigator.clipboard.writeText(md);
      onNotifyToast('已复制获奖履历，可直接粘贴到综测或简历');
    } catch {
      onNotifyToast('复制失败，请使用右侧导出文件');
    }
  };

  const handleExportAwardsResume = async () => {
    if (awardedItems.length === 0) return;
    const md = formatAwardsResumeMarkdown(awardedItems, participation, todayIso);
    await exportTextFile(
      `comphub-awards-${todayIso}.md`,
      md,
      'text/markdown;charset=utf-8',
      '导出个人竞赛获奖履历',
    );
    onNotifyToast('已生成获奖履历文件 (.md)');
  };

  const handleBookmarkSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    const trimmedUrl = url.trim();
    const safeUrl = trimmedUrl ? sanitizeHttpUrl(trimmedUrl) : '';
    if (!cleanName) {
      setError('请输入赛事或网站名称');
      return;
    }
    if (trimmedUrl && !safeUrl) {
      setError('网址格式无效（需为 http:// 或 https://），不填可留空');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError('比赛结束日期不能早于开始日期');
      return;
    }
    onAddBookmark({
      name: cleanName,
      url: safeUrl || '',
      category,
      note: note.trim() || undefined,
      registrationDeadline: dlDate || null,
      startDate: startDate || null,
      endDate: endDate || null,
    });
    setName('');
    setUrl('');
    setNote('');
    setDlDate('');
    setStartDate('');
    setEndDate('');
    setError(null);
    onNotifyToast(dlDate || startDate ? '已添加并同步到竞赛月历' : '已保存自定义书签');
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const reply = await testAiConnection(aiConfig);
      setAiTestResult({ ok: true, msg: `连接成功：${reply}` });
    } catch (err) {
      setAiTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : '连接失败',
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleToggleReminderEnabled = async (enabled: boolean) => {
    if (enabled && isNativeApp()) {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        onNotifyToast('请先在系统设置中授予通知权限');
      }
    }
    onChangeReminderConfig({ ...reminderConfig, enabled });
  };

  const handleToggleLeadDay = (day: number) => {
    const exists = reminderConfig.leadDays.includes(day);
    const next = exists
      ? reminderConfig.leadDays.filter((d) => d !== day)
      : [...reminderConfig.leadDays, day].sort((a, b) => b - a);
    onChangeReminderConfig({ ...reminderConfig, leadDays: next });
  };

  const handleExportBackup = async () => {
    const payload = buildUserBackupPayload({
      favoriteList,
      participation,
      bookmarks,
      focusCategories,
      applyFocusOnStart,
      reminderConfig,
      remoteConfig,
      aiConfig,
      includeApiKey: includeApiKeyInBackup,
      manualAwards,
      provincialAwardStore,
      teamProfiles,
    });
    const filename = `comphub-backup-${todayIso}.json`;
    await exportTextFile(
      filename,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
      '导出 CompHub 个人数据备份',
    );
    onNotifyToast('已生成个人数据备份文件');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseUserBackupPayload(text);
      onRestoreBackup(parsed);
      const restoredHonors = summarizeHonors(
        parsed.provincialAwardStore?.records ?? [],
        parsed.manualAwards ?? [],
      ).totalAwards;
      const honorsSuffix =
        parsed.manualAwards || parsed.provincialAwardStore ? `、${restoredHonors} 项获奖记录` : '';
      const teamSuffix =
        parsed.teamProfiles && parsed.teamProfiles.length > 0
          ? `、${parsed.teamProfiles.length} 张队伍卡片`
          : '';
      onNotifyToast(
        `已恢复 ${parsed.favoriteIds.length} 项收藏、${parsed.bookmarks.length} 条自建日程${honorsSuffix}${teamSuffix}`,
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : '备份恢复失败');
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const info = await checkAppUpdate();
      setUpdateInfo(info);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : '检查更新失败');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const totalAwardsCount = summarizeHonors(
    provincialAwardStore.records,
    manualAwards,
  ).totalAwards;
  const provSourceMeta = sources.find((s) => s.id === 'liaoning_provincial');

  return (
    <div className="space-y-5">
      {/* Compact 1-row Apple Segmented Sub-navigation */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-2">
        <div className="apple-segmented grid w-full grid-cols-4 sm:inline-flex sm:w-auto">
          {(
            [
              { id: 'awards', label: `获奖战绩 (${totalAwardsCount})`, mobile: `战绩 ${totalAwardsCount}` },
              { id: 'tracking', label: `参赛跟进 (${favoriteCompetitions.length})`, mobile: `跟进 ${favoriteCompetitions.length}` },
              { id: 'bookmarks', label: `自建与平台 (${bookmarks.length})`, mobile: `书签 ${bookmarks.length}` },
              { id: 'settings', label: 'AI 与 App 设置', mobile: '设置' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-active={section === tab.id ? 'true' : 'false'}
              onClick={() => onChangeSection(tab.id)}
              className="apple-segmented-item px-1.5 py-1.5 text-[11px] sm:px-3 sm:text-xs"
            >
              <span className="sm:hidden">{tab.mobile}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>

        {announcements.length > 0 && (
          <button
            type="button"
            onClick={onOpenAnnouncements}
            className="glass-pill-btn inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium"
          >
            <Megaphone className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
            <span>公告栏 ({announcements.length})</span>
          </button>
        )}
      </div>

      {/* Section 0: Honors Wall (manual awards with legacy provincial records) */}
      {section === 'awards' && (
        <HonorsWallSection
          allCompetitions={allCompetitions}
          catalogItems={catalogItems}
          participation={participation}
          provincialAwardStore={provincialAwardStore}
          manualAwards={manualAwards}
          todayIso={todayIso}
          onSaveProvincialStore={onSaveProvincialStore}
          onClearProvincialStore={onClearProvincialStore}
          onAddManualAward={onAddManualAward}
          onUpdateManualAward={onUpdateManualAward}
          onRemoveManualAward={onRemoveManualAward}
          onNotifyToast={onNotifyToast}
        />
      )}

      {/* Section 1: Favorites & Participation Tracking */}
      {section === 'tracking' && (
        <div className="space-y-5">
          {awardCounts.total > 0 && (
            <section className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FF9500] text-white">
                  <Award className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    我的获奖档案（{awardCounts.total} 项）
                  </h2>
                  <p className="tabular-nums text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                    国家级 {awardCounts.national} · 省级 {awardCounts.provincial} · 校级 {awardCounts.school} · 白名单命中 {awardCounts.whitelist}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyAwardsResume()}
                  className="glass-pill-btn inline-flex items-center gap-1 rounded-[10px] px-3 py-1.5 text-xs font-medium"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>复制简历文本</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportAwardsResume()}
                  className="glass-btn-primary inline-flex items-center gap-1 rounded-[10px] px-3 py-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>导出履历 (.md)</span>
                </button>
              </div>
            </section>
          )}

          {/* Unboxed Favorites & Tracking Section directly on Tier 0 canvas */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FF9500] text-white">
                  <Bookmark className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-[16px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                    我收藏的比赛与参赛进度（{favoriteCompetitions.length}）
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                    可标记备赛状态、单独勾选校/省双报进度并写队友备注，标为「已获奖」可记录奖项并导出简历清单
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={exportableFavorites.length === 0}
                onClick={() =>
                  void downloadIcsFile(
                    exportableFavorites,
                    'comphub-favorites.ics',
                    'CompHub 我收藏的竞赛日程',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>导出收藏到日历 (.ics)</span>
              </button>
            </div>

            {favoriteCompetitions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-200 bg-canvas-light/60 px-4 py-8 text-center text-xs text-stone-500 dark:border-stone-700 dark:bg-canvas-darkSurface/50 dark:text-stone-400">
                还没有收藏任何比赛。点击任意赛事卡片右上角的书签图标即可加入这里跟进进度与接收截止提醒。
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {favoriteCompetitions.map((item) => {
                  const rec = participation[item.id] ?? {
                    stage: 'interested' as ParticipationStage,
                    schoolRegistered: false,
                    provincialRegistered: false,
                    note: '',
                    updatedAt: '',
                  };
                  return (
                    <div key={item.id} className="flex min-w-0 flex-col gap-2">
                      <CompetitionCard
                        item={item}
                        todayIso={todayIso}
                        isNew={newIds.has(item.id)}
                        isFavorite={favoriteIds.has(item.id)}
                        participationRecord={participation[item.id]}
                        onToggleFavorite={onToggleFavorite}
                        onOpenDetail={onOpenDetail}
                        onSummarize={onSummarize}
                        onShare={onShare}
                        onNotifyToast={onNotifyToast}
                      />
                      <div className="glass-card rounded-2xl p-3 text-xs">
                        <div className="flex flex-wrap items-center gap-1">
                          {PARTICIPATION_STAGES.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() =>
                                onUpdateParticipation(item.id, { stage: st.id })
                              }
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                rec.stage === st.id
                                  ? 'bg-brand-600 text-white'
                                  : 'bg-[#F2F2F7] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-[#2C2C2E] dark:text-[#D1D1D6]'
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-stone-700 dark:text-stone-300">
                          <label className="inline-flex cursor-pointer items-center gap-1">
                            <input
                              type="checkbox"
                              checked={rec.schoolRegistered}
                              onChange={(e) =>
                                onUpdateParticipation(item.id, {
                                  schoolRegistered: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 rounded accent-brand-600"
                            />
                            <span>校赛已报</span>
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-1">
                            <input
                              type="checkbox"
                              checked={rec.provincialRegistered}
                              onChange={(e) =>
                                onUpdateParticipation(item.id, {
                                  provincialRegistered: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 rounded accent-brand-600"
                            />
                            <span>省赛已报</span>
                          </label>
                        </div>

                        {rec.stage === 'awarded' && (
                          <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/70 p-2 dark:border-amber-500/30 dark:bg-amber-950/20">
                            <select
                              aria-label="获奖等级"
                              value={rec.awardLevel ?? ''}
                              onChange={(e) =>
                                onUpdateParticipation(item.id, {
                                  awardLevel: e.target.value as AwardLevel | '',
                                })
                              }
                              className="col-span-1 rounded-md border border-amber-200 bg-white px-2 py-1 text-[11px] text-stone-800 dark:border-amber-700 dark:bg-canvas-darkCard dark:text-stone-100"
                            >
                              <option value="">选择获奖等级</option>
                              {AWARD_LEVEL_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="date"
                              aria-label="获奖日期"
                              value={rec.awardDate ?? ''}
                              onChange={(e) =>
                                onUpdateParticipation(item.id, { awardDate: e.target.value })
                              }
                              className="col-span-1 rounded-md border border-amber-200 bg-white px-2 py-1 text-[11px] text-stone-800 dark:border-amber-700 dark:bg-canvas-darkCard dark:text-stone-100"
                            />
                            <input
                              type="text"
                              value={rec.teamRole ?? ''}
                              onChange={(e) =>
                                onUpdateParticipation(item.id, { teamRole: e.target.value })
                              }
                              placeholder="角色（如队长/算法）"
                              className="col-span-1 rounded-md border border-amber-200 bg-white px-2 py-1 text-[11px] text-stone-800 placeholder:text-stone-400 dark:border-amber-700 dark:bg-canvas-darkCard dark:text-stone-100"
                            />
                            <input
                              type="text"
                              value={rec.advisor ?? ''}
                              onChange={(e) =>
                                onUpdateParticipation(item.id, { advisor: e.target.value })
                              }
                              placeholder="指导教师"
                              className="col-span-1 rounded-md border border-amber-200 bg-white px-2 py-1 text-[11px] text-stone-800 placeholder:text-stone-400 dark:border-amber-700 dark:bg-canvas-darkCard dark:text-stone-100"
                            />
                          </div>
                        )}

                        <input
                          type="text"
                          value={rec.note}
                          onChange={(e) =>
                            onUpdateParticipation(item.id, { note: e.target.value })
                          }
                          placeholder="私人备忘（队友、指导教师、QQ群号…）"
                          className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] text-stone-800 placeholder:text-stone-400 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkCard dark:text-stone-100"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Section 2: Quick Portals & Custom Scheduled Bookmarks */}
      {section === 'bookmarks' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex items-center gap-2 px-0.5">
              <Globe className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              <h2 className="text-[16px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                核心平台直达入口
              </h2>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {sources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => void openExternalUrl(src.homeUrl)}
                  className="glass-card glass-card-hover flex items-center justify-between gap-2 rounded-2xl p-3.5 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {src.name}
                    </p>
                    <p className="truncate text-xs text-[#6E6E73] dark:text-[#98989D]">{src.homeUrl}</p>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-[#8E8E93]" />
                </button>
              ))}
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <Link2 className="h-5 w-5 text-brand-600 dark:text-brand-400" />
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                  自建赛事日程与网站书签
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  可把辅导员 QQ 群通知、学院内部赛或小众官网记在这里；填写日期后会自动加入月历和截止提醒
                </p>
              </div>
            </div>

            <form onSubmit={handleBookmarkSubmit} className="mb-5 grid gap-2.5 sm:grid-cols-12">
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder="赛事或网站名称（如：学院蓝桥杯院赛通知）"
                className="rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-sm text-stone-900 focus:border-brand-500 focus:bg-white focus:outline-none sm:col-span-4 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
              />
              <input
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setError(null);
                }}
                placeholder="官网链接（可选，https://...）"
                className="rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-sm text-stone-900 focus:border-brand-500 focus:bg-white focus:outline-none sm:col-span-4 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
              />
              <select
                aria-label="选择学科分类"
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-sm text-stone-800 focus:border-brand-500 focus:outline-none sm:col-span-2 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 sm:col-span-2"
              >
                <Plus className="h-4 w-4" />
                <span>添加</span>
              </button>

              <div className="grid gap-2 sm:col-span-12 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-[11px] text-stone-500 dark:text-stone-400">
                  <span>报名截止日期（可选，用于提醒）</span>
                  <input
                    type="date"
                    value={dlDate}
                    onChange={(e) => setDlDate(e.target.value)}
                    className="rounded-xl border border-stone-200 bg-canvas-light/60 px-2.5 py-1.5 text-xs text-stone-800 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-stone-500 dark:text-stone-400">
                  <span>比赛开始日期（可选）</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="rounded-xl border border-stone-200 bg-canvas-light/60 px-2.5 py-1.5 text-xs text-stone-800 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-stone-500 dark:text-stone-400">
                  <span>比赛结束日期（可选）</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="rounded-xl border border-stone-200 bg-canvas-light/60 px-2.5 py-1.5 text-xs text-stone-800 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
                  />
                </label>
              </div>

              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="备注（可选，例如：QQ群 123456、交到教务办 302）"
                className="rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-1.5 text-xs text-stone-800 focus:border-brand-500 focus:bg-white focus:outline-none sm:col-span-12 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
              />
              {error && <p className="text-xs font-medium text-rose-600 sm:col-span-12">{error}</p>}
            </form>

            {bookmarks.length === 0 ? (
              <p className="text-xs text-stone-400 dark:text-stone-500">
                暂未添加自建赛事或书签。
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="glass-sub flex min-w-0 items-start justify-between gap-2 rounded-xl p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-brand-100/80 px-1.5 py-0.5 text-[10px] font-medium text-brand-800 dark:bg-brand-500/20 dark:text-brand-200">
                          {CATEGORY_MAP[bm.category]?.shortLabel ?? bm.category}
                        </span>
                        {bm.registrationDeadline && (
                          <span className="tabular-nums rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-500/20 dark:text-rose-200">
                            截止 {bm.registrationDeadline}
                          </span>
                        )}
                      </div>
                      {bm.url ? (
                        <button
                          type="button"
                          onClick={() => void openExternalUrl(bm.url)}
                          className="inline-flex items-center gap-1 text-left text-sm font-semibold text-stone-900 hover:text-brand-700 dark:text-stone-100 dark:hover:text-brand-300"
                        >
                          <span className="truncate">{bm.name}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </button>
                      ) : (
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                          {bm.name}
                        </p>
                      )}
                      {bm.startDate && (
                        <p className="tabular-nums mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                          比赛：{bm.startDate}
                          {bm.endDate ? ` 至 ${bm.endDate}` : ''}
                        </p>
                      )}
                      {bm.note && (
                        <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">{bm.note}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(bm.id)}
                      aria-label="删除书签"
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Section 3: Appearance, AI API, Reminders, Focus Discipline, Backup & Updates */}
      {section === 'settings' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* macOS-style Appearance & Accent Color Settings */}
          <section className="glass-panel min-w-0 rounded-2xl p-4 sm:p-5 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3.5 dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-white">
                  <Palette className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                    外观与系统强调色
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                    自由切换浅深色、系统强调色与导航栏通透度，正文卡片始终保持高对比清晰实感
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenAnnouncements}
                className="glass-pill-btn inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium"
              >
                <Megaphone className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                <span>平台公告栏 ({announcements.length})</span>
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              {/* 1. Light / Dark Mode */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  明暗外观
                </p>
                <div className="apple-segmented grid w-full grid-cols-2">
                  <button
                    type="button"
                    data-active={!dark ? 'true' : 'false'}
                    onClick={() => {
                      onSetDark(false);
                      onNotifyToast('已切换为浅色模式');
                    }}
                    className="apple-segmented-item flex items-center justify-center gap-1.5 py-2 text-xs"
                  >
                    <Sun className="h-3.5 w-3.5" />
                    <span>浅色</span>
                  </button>
                  <button
                    type="button"
                    data-active={dark ? 'true' : 'false'}
                    onClick={() => {
                      onSetDark(true);
                      onNotifyToast('已切换为深色模式');
                    }}
                    className="apple-segmented-item flex items-center justify-center gap-1.5 py-2 text-xs"
                  >
                    <Moon className="h-3.5 w-3.5" />
                    <span>深色</span>
                  </button>
                </div>
              </div>

              {/* 2. macOS System Accent Colors */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  系统强调色
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {THEME_PRESET_OPTIONS.map((opt) => {
                    const active = appearance.preset === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeAppearance({ ...appearance, preset: opt.id });
                          onNotifyToast(`已切换为「${opt.label}」强调色`);
                        }}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'border-brand-600 bg-brand-600/[0.08] text-[#1D1D1F] dark:border-brand-400 dark:bg-brand-400/15 dark:text-[#F5F5F7]'
                            : 'border-black/[0.06] bg-[#F2F2F7] text-[#3A3A3C] hover:bg-black/[0.07] dark:border-white/[0.08] dark:bg-[#2C2C2E] dark:text-[#D1D1D6]'
                        }`}
                      >
                        <span
                          className={`h-4 w-4 shrink-0 rounded-full ${
                            active ? 'ring-2 ring-brand-600 ring-offset-2 dark:ring-brand-400 dark:ring-offset-[#1C1C1E]' : ''
                          }`}
                          style={{ backgroundColor: opt.swatchHex }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">{opt.label}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Navigation Bar Vibrancy */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  导航栏通透度
                </p>
                <div className="apple-segmented grid w-full grid-cols-3">
                  {GLASS_INTENSITY_OPTIONS.map((opt) => {
                    const active = appearance.glass === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-active={active ? 'true' : 'false'}
                        onClick={() => {
                          onChangeAppearance({ ...appearance, glass: opt.id });
                          onNotifyToast(`导航栏已切换为「${opt.label}」`);
                        }}
                        className="apple-segmented-item py-2 text-xs"
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#8E8E93]">
                  仅影响顶栏与底栏材质，正文卡片始终保持纯白/深灰实感。
                </p>
              </div>
            </div>
          </section>

          {/* AI API Config */}
          <section className="glass-panel min-w-0 rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Bot className="h-5 w-5 text-brand-600 dark:text-brand-400" />
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                  AI 赛事总结 API 配置
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  兼容 OpenAI 格式接口，Key 仅保存在手机本地，按需点击总结绝不后台耗费额度
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <p className="mb-1.5 font-semibold text-stone-700 dark:text-stone-200">快捷平台预设</p>
                <div className="flex flex-wrap gap-1.5">
                  {AI_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setAiTestResult(null);
                        onChangeAiConfig({
                          ...aiConfig,
                          presetId: preset.id,
                          baseUrl: preset.baseUrl || aiConfig.baseUrl,
                          model: preset.defaultModel || aiConfig.model,
                        });
                      }}
                      className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                        aiConfig.presetId === preset.id
                          ? 'bg-brand-600 text-white'
                          : 'bg-canvas-surface text-stone-700 hover:bg-brand-100/70 dark:bg-canvas-darkSurface dark:text-stone-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-stone-400">
                  {AI_PRESETS.find((p) => p.id === aiConfig.presetId)?.hint}
                </p>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">API Base URL</span>
                <input
                  type="url"
                  value={aiConfig.baseUrl}
                  onChange={(e) => onChangeAiConfig({ ...aiConfig, baseUrl: e.target.value })}
                  placeholder="https://api.deepseek.com/v1"
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">API Key</span>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={aiConfig.apiKey}
                    onChange={(e) => onChangeAiConfig({ ...aiConfig, apiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 py-2 pl-3 pr-9 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? '隐藏 Key' : '显示 Key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">模型名称</span>
                <input
                  type="text"
                  value={aiConfig.model}
                  onChange={(e) => onChangeAiConfig({ ...aiConfig, model: e.target.value })}
                  placeholder="deepseek-chat"
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={testingAi}
                  onClick={() => void handleTestAi()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{testingAi ? '测试中…' : '测试连接'}</span>
                </button>
                {aiCacheCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearAiCache();
                      onNotifyToast('已清空本地 AI 总结缓存');
                    }}
                    className="rounded-xl border border-stone-200 px-3 py-2 font-medium text-stone-600 hover:border-rose-300 hover:text-rose-600 dark:border-stone-700 dark:text-stone-300"
                  >
                    清空缓存 ({aiCacheCount})
                  </button>
                )}
              </div>

              {aiTestResult && (
                <p
                  className={`rounded-lg px-3 py-2 font-medium ${
                    aiTestResult.ok
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200'
                      : 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200'
                  }`}
                >
                  {aiTestResult.msg}
                </p>
              )}
            </div>
          </section>

          {/* Local Notifications & Focus Categories */}
          <div className="min-w-0 space-y-5">
            <section className="glass-panel rounded-2xl p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                  <div>
                    <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                      本地截止提醒通知
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      对收藏赛事与自建日程自动下发系统通知（Android App 生效）
                    </p>
                  </div>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={reminderConfig.enabled}
                    onChange={(e) => void handleToggleReminderEnabled(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-600"
                  />
                  <span>开启</span>
                </label>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {LEAD_DAY_OPTIONS.map((opt) => {
                    const active = reminderConfig.leadDays.includes(opt.day);
                    return (
                      <button
                        key={opt.day}
                        type="button"
                        onClick={() => handleToggleLeadDay(opt.day)}
                        className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                          active
                            ? 'bg-brand-600 text-white'
                            : 'bg-canvas-surface text-stone-600 dark:bg-canvas-darkSurface dark:text-stone-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-stone-600 dark:text-stone-300">
                    <span>提醒时间</span>
                    <select
                      value={reminderConfig.notifyHour}
                      onChange={(e) =>
                        onChangeReminderConfig({
                          ...reminderConfig,
                          notifyHour: Number(e.target.value),
                        })
                      }
                      className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs dark:border-stone-700 dark:bg-canvas-darkSurface"
                    >
                      {[8, 9, 10, 12, 18, 20].map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={async () => {
                      const res = await sendTestNotification();
                      onNotifyToast(res.message);
                    }}
                    className="rounded-lg border border-stone-200 px-3 py-1.5 font-medium text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-200"
                  >
                    发送测试通知
                  </button>
                </div>
              </div>
            </section>

            {/* Focus Discipline View */}
            <section className="glass-panel rounded-2xl p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                <div>
                  <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                    我的专业视角
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    勾选常参加的学科，总览与日历可一键仅看相关赛事
                  </p>
                </div>
              </div>

              <div className="mb-3">
                <p className="mb-1.5 text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                  院系 / 专业一键配置模板
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {MAJOR_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onSetFocusCategories(preset.categories);
                        onNotifyToast(`已应用「${preset.label}」学科关注模板`);
                      }}
                      className="rounded-lg border border-brand-200 bg-brand-50/70 px-2.5 py-1 text-[11px] font-semibold text-brand-800 hover:bg-brand-100 dark:border-brand-700/60 dark:bg-brand-500/15 dark:text-brand-200"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.filter((c) => c.id !== 'other').map((cat) => {
                  const active = focusCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onToggleFocusCategory(cat.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                          : 'border border-stone-200 text-stone-700 dark:border-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-stone-600 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={applyFocusOnStart}
                  onChange={(e) => onChangeApplyFocusOnStart(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-brand-600"
                />
                <span>每次打开软件自动开启「我的专业」过滤</span>
              </label>
            </section>
          </div>

          {/* Backup & Restore */}
          <section className="glass-panel min-w-0 rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-600 dark:text-brand-400" />
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                  个人数据备份与恢复
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  换手机或重装新签名 APK 前，可一键导出获奖战绩、收藏、参赛进度与自建日程（JSON）
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 text-stone-600 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={includeApiKeyInBackup}
                  onChange={(e) => setIncludeApiKeyInBackup(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-brand-600"
                />
                <span>备份时同时包含 AI API Key（默认不导出以防泄露）</span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportBackup()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 font-semibold text-white hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-900"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>导出备份 JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3.5 py-2 font-semibold text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>导入备份恢复</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleImportBackup(e)}
                  className="hidden"
                />
              </div>
            </div>
          </section>

          {/* Remote School Source & App Update */}
          <section className="glass-panel min-w-0 rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Server className="h-5 w-5 text-brand-600 dark:text-brand-400" />
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                  云端数据源与版本更新（v{getAppVersion()}）
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  App 启动时省赛走手机直连，校赛与公告从以下静态地址同步
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">校赛数据主地址</span>
                <input
                  type="url"
                  value={remoteConfig.primaryBaseUrl}
                  onChange={(e) =>
                    onChangeRemoteConfig({ ...remoteConfig, primaryBaseUrl: e.target.value })
                  }
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-1.5 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">
                  备用镜像地址（可选，如国内 Pages）
                </span>
                <input
                  type="url"
                  value={remoteConfig.mirrorBaseUrl}
                  onChange={(e) =>
                    onChangeRemoteConfig({ ...remoteConfig, mirrorBaseUrl: e.target.value })
                  }
                  placeholder="https://your-mirror.example.com/data"
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-1.5 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onRefreshData}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-3 py-1.5 font-medium text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>立即同步全部数据</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeRemoteConfig(DEFAULT_REMOTE_SOURCE_CONFIG)}
                  className="rounded-xl px-2.5 py-1.5 font-medium text-stone-500 hover:text-stone-800 dark:text-stone-400"
                >
                  恢复默认地址
                </button>
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={() => void handleCheckUpdate()}
                  className="ml-auto inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{checkingUpdate ? '检查中…' : '检查 APK 更新'}</span>
                </button>
              </div>

              {updateError && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200">
                  {updateError}
                </p>
              )}

              {updateInfo && (
                <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-3 dark:border-brand-700/60 dark:bg-brand-900/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-stone-900 dark:text-stone-50">
                      {updateInfo.hasUpdate
                        ? `发现新版本 v${updateInfo.latestVersion}`
                        : `当前已是最新版（v${updateInfo.currentVersion}）`}
                    </span>
                    {updateInfo.apkDownloadUrl ? (
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(updateInfo.apkDownloadUrl!)}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1 font-semibold text-white"
                      >
                        <Download className="h-3 w-3" />
                        <span>下载 APK</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(updateInfo.releasePageUrl)}
                        className="inline-flex items-center gap-1 font-semibold text-brand-700 dark:text-brand-300"
                      >
                        <span>打开发布页</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {updateInfo.notes && (
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[11px] text-stone-600 dark:text-stone-300">
                      {updateInfo.notes}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Developer Options (Passcode-Gated Admin Website Sync) */}
          <DeveloperOptionsSection
            devUnlocked={devUnlocked}
            adminSyncConfig={adminSyncConfig}
            localProvincialCount={
              allCompetitions.filter((c) => c.sourceId === 'liaoning_provincial').length
            }
            provincialFetchedAt={provSourceMeta?.fetchedAt ?? null}
            onUnlock={onUnlockDev}
            onLock={onLockDev}
            onChangeAdminSyncConfig={onChangeAdminSyncConfig}
            onClearAdminToken={onClearAdminToken}
            onPushProvincialToWebsite={onPushProvincialToWebsite}
            onNotifyToast={onNotifyToast}
          />
        </div>
      )}
    </div>
  );
}
