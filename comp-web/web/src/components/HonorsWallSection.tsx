import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Edit3,
  Image as ImageIcon,
  LogIn,
  Medal,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { AWARD_LEVEL_OPTIONS } from '../constants/taxonomy';
import type {
  AwardLevel,
  CatalogItem,
  CompetitionItem,
  ManualAwardEntry,
  ManualAwardScope,
  ProvincialAwardRecord,
  ProvincialAwardStore,
} from '../types/contract';
import { exportPngDataUrl, isNativeApp, shareContent } from '../services/nativeBridge';
import {
  formatHonorsShareText,
  getManualAwardDisplayLabel,
  summarizeHonors,
  syncProvincialAwardsViaApp,
  type HonorShareScope,
} from '../services/provincialAwardSync';
import { renderHonorPosterDataUrl } from '../utils/awardPoster';
import { formatTimestamp } from '../utils/dates';
import { sanitizeDesensitizedText } from '../utils/privacy';

interface HonorsWallSectionProps {
  allCompetitions: CompetitionItem[];
  catalogItems: CatalogItem[];
  provincialAwardStore: ProvincialAwardStore;
  manualAwards: ManualAwardEntry[];
  todayIso: string;
  onSaveProvincialStore: (next: ProvincialAwardStore) => void;
  onClearProvincialStore: () => void;
  onAddManualAward: (
    entry: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>,
  ) => void;
  onUpdateManualAward: (
    id: string,
    patch: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>,
  ) => void;
  onRemoveManualAward: (id: string) => void;
  onNotifyToast: (msg: string) => void;
}

type HonorTabFilter = 'all' | 'national' | 'provincial' | 'school' | 'participated';

interface EditorFormState {
  editingId: string | null;
  scope: ManualAwardScope;
  competitionTitle: string;
  projectName: string;
  awardLevel: AwardLevel;
  awardLevelText: string;
  awardDate: string;
  teamRole: string;
  advisorMasked: string;
  note: string;
  linkedCompetitionId: string | null;
}

function defaultFormForScope(scope: ManualAwardScope, todayIso: string): EditorFormState {
  return {
    editingId: null,
    scope,
    competitionTitle: '',
    projectName: '',
    awardLevel: scope === 'national' ? 'national_1' : 'school_1',
    awardLevelText: '',
    awardDate: todayIso,
    teamRole: '',
    advisorMasked: '',
    note: '',
    linkedCompetitionId: null,
  };
}

export function HonorsWallSection({
  allCompetitions,
  catalogItems,
  provincialAwardStore,
  manualAwards,
  todayIso,
  onSaveProvincialStore,
  onClearProvincialStore,
  onAddManualAward,
  onUpdateManualAward,
  onRemoveManualAward,
  onNotifyToast,
}: HonorsWallSectionProps) {
  const [filter, setFilter] = useState<HonorTabFilter>('all');
  const [syncingProv, setSyncingProv] = useState(false);

  // Add/Edit Manual Award Modal (supports both 国赛 & 校赛)
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<EditorFormState>(() => defaultFormForScope('school', todayIso));
  const [formError, setFormError] = useState<string | null>(null);

  // Share Poster Modal
  const [shareOpen, setShareOpen] = useState(false);
  const [shareScope, setShareScope] = useState<HonorShareScope>('all');
  const [shareNickname, setShareNickname] = useState('');
  const [singleProvincial, setSingleProvincial] = useState<ProvincialAwardRecord | null>(null);
  const [singleManual, setSingleManual] = useState<ManualAwardEntry | null>(null);
  const [posterUrl, setPosterUrl] = useState<string>('');
  const [sharingPoster, setSharingPoster] = useState(false);

  const summary = useMemo(
    () => summarizeHonors(provincialAwardStore.records, manualAwards),
    [manualAwards, provincialAwardStore.records],
  );

  const provincialAwarded = useMemo(
    () => provincialAwardStore.records.filter((r) => r.isAwarded),
    [provincialAwardStore.records],
  );
  const nationalManualAwards = useMemo(
    () => manualAwards.filter((m) => m.scope === 'national'),
    [manualAwards],
  );
  const schoolManualAwards = useMemo(
    () => manualAwards.filter((m) => m.scope === 'school'),
    [manualAwards],
  );

  const schoolOptions = useMemo(
    () =>
      allCompetitions
        .filter((c) => c.sourceId === 'liaodong_school')
        .map((c) => ({ id: c.id, title: c.title })),
    [allCompetitions],
  );

  const filteredAwardOptions = useMemo(() => {
    if (form.scope === 'national') {
      return AWARD_LEVEL_OPTIONS.filter((o) => o.group === 'national' || o.group === 'other');
    }
    return AWARD_LEVEL_OPTIONS.filter((o) => o.group === 'school' || o.group === 'other');
  }, [form.scope]);

  // Regenerate poster whenever modal state changes
  useEffect(() => {
    if (!shareOpen) return;
    try {
      const url = renderHonorPosterDataUrl({
        scope: shareScope,
        displayName: shareNickname.trim() || provincialAwardStore.accountLabel || '竞赛选手（已脱敏）',
        provincialRecords: provincialAwardStore.records,
        manualAwards,
        singleProvincial,
        singleManual,
        todayIso,
      });
      setPosterUrl(url);
    } catch {
      setPosterUrl('');
    }
  }, [
    manualAwards,
    provincialAwardStore.accountLabel,
    provincialAwardStore.records,
    shareNickname,
    shareOpen,
    shareScope,
    singleManual,
    singleProvincial,
    todayIso,
  ]);

  const handleProvincialSync = async (clearSession = false) => {
    if (!isNativeApp()) {
      onNotifyToast('请安装 Android 手机端后点击「登录省赛同步」抓取个人获奖');
      return;
    }
    setSyncingProv(true);
    try {
      const res = await syncProvincialAwardsViaApp({ clearSession });
      if (res.cancelled) {
        onNotifyToast('已取消省赛同步');
        return;
      }
      onSaveProvincialStore(res.store);
      const wonCount = res.store.records.filter((r) => r.isAwarded).length;
      onNotifyToast(
        `同步成功：共 ${res.store.records.length} 项参赛，其中 ${wonCount} 项获奖（已脱敏）`,
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : '省赛个人获奖同步失败');
    } finally {
      setSyncingProv(false);
    }
  };

  const openNewEditor = (scope: ManualAwardScope) => {
    setForm(defaultFormForScope(scope, todayIso));
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditManual = (entry: ManualAwardEntry) => {
    setForm({
      editingId: entry.id,
      scope: entry.scope,
      competitionTitle: entry.competitionTitle,
      projectName: entry.projectName,
      awardLevel: entry.awardLevel,
      awardLevelText: entry.awardLevelText,
      awardDate: entry.awardDate,
      teamRole: entry.teamRole,
      advisorMasked: entry.advisorMasked,
      note: entry.note,
      linkedCompetitionId: entry.linkedCompetitionId,
    });
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSubmitEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.competitionTitle.trim();
    if (!title) {
      setFormError('请填写竞赛名称');
      return;
    }

    const matchedSchool =
      form.scope === 'school'
        ? schoolOptions.find((opt) => opt.title === title)?.id ?? form.linkedCompetitionId
        : null;

    const payload: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'> = {
      scope: form.scope,
      competitionTitle: title,
      projectName: form.projectName.trim(),
      awardLevel: form.awardLevel,
      awardLevelText: form.awardLevelText.trim(),
      awardDate: form.awardDate.trim(),
      year: /^\d{4}/.test(form.awardDate) ? Number(form.awardDate.slice(0, 4)) : null,
      teamRole: form.teamRole.trim(),
      advisorMasked: form.advisorMasked.trim(),
      note: form.note.trim(),
      linkedCompetitionId: matchedSchool,
    };

    if (form.editingId) {
      onUpdateManualAward(form.editingId, payload);
      onNotifyToast(`已更新${form.scope === 'national' ? '国赛' : '校赛'}获奖记录`);
    } else {
      onAddManualAward(payload);
      onNotifyToast(`已添加${form.scope === 'national' ? '国赛' : '校赛'}获奖记录`);
    }
    setEditorOpen(false);
  };

  const openSummaryShare = (scope: HonorShareScope) => {
    setSingleProvincial(null);
    setSingleManual(null);
    setShareScope(scope);
    if (!shareNickname && provincialAwardStore.accountLabel) {
      setShareNickname(provincialAwardStore.accountLabel);
    }
    setShareOpen(true);
  };

  const openSingleProvincialShare = (rec: ProvincialAwardRecord) => {
    setSingleManual(null);
    setSingleProvincial(rec);
    setShareScope('single');
    if (!shareNickname && provincialAwardStore.accountLabel) {
      setShareNickname(provincialAwardStore.accountLabel);
    }
    setShareOpen(true);
  };

  const openSingleManualShare = (entry: ManualAwardEntry) => {
    setSingleProvincial(null);
    setSingleManual(entry);
    setShareScope('single');
    if (!shareNickname && provincialAwardStore.accountLabel) {
      setShareNickname(provincialAwardStore.accountLabel);
    }
    setShareOpen(true);
  };

  const handleSharePosterPng = async () => {
    if (!posterUrl) {
      onNotifyToast('海报生成失败，请改用复制文本');
      return;
    }
    setSharingPoster(true);
    try {
      const res = await exportPngDataUrl(
        `comphub-honors-${shareScope}-${todayIso}.png`,
        posterUrl,
        '分享 CompHub 竞赛获奖战绩卡',
      );
      if (res === 'exported') {
        onNotifyToast('已生成高清脱敏战绩海报');
      }
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : '海报导出失败');
    } finally {
      setSharingPoster(false);
    }
  };

  const handleShareText = async () => {
    const text = formatHonorsShareText({
      scope: shareScope,
      displayName: shareNickname.trim() || provincialAwardStore.accountLabel || '竞赛选手（已脱敏）',
      provincialRecords: provincialAwardStore.records,
      manualAwards,
      singleProvincial,
      singleManual,
      todayIso,
    });
    const res = await shareContent({
      title: 'CompHub 个人竞赛获奖战绩',
      text,
    });
    if (res === 'copied') {
      onNotifyToast('已复制脱敏战绩文本，可直接发送给好友或导师');
    }
  };

  const showNational = filter === 'all' || filter === 'national';
  const showProvincial = filter === 'all' || filter === 'provincial';
  const showSchool = filter === 'all' || filter === 'school';
  const showParticipated = filter === 'participated';

  const posterHasUserUploaded = useMemo(() => {
    if (shareScope === 'national' || shareScope === 'school') return true;
    if (shareScope === 'single') return Boolean(singleManual);
    if (shareScope === 'all') return manualAwards.length > 0;
    return false;
  }, [manualAwards.length, shareScope, singleManual]);

  return (
    <div className="space-y-4">
      {/* Xiaoheihe-style Luxury Honors Hero Card */}
      <section className="relative overflow-hidden rounded-2xl border border-amber-400/25 bg-gradient-to-br from-[#0D2B22] via-[#12372C] to-[#081A14] p-4 text-white shadow-lg sm:p-5">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-400/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-12 h-44 w-44 rounded-full bg-emerald-400/10 blur-2xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 shadow-md">
              <Trophy className="h-6 w-6" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-tight sm:text-lg">
                  个人竞赛战绩墙
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                  <Shield className="h-3 w-3" />
                  <span>隐私已脱敏</span>
                </span>
              </div>
              <p className="mt-0.5 text-xs text-emerald-100/75">
                {provincialAwardStore.syncedAt
                  ? `已绑定省赛账号：${provincialAwardStore.accountLabel} · 同步于 ${formatTimestamp(provincialAwardStore.syncedAt).slice(5)}`
                  : '省赛登录一键同步；国赛与校赛支持自主录入编辑与海报分享'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={syncingProv}
              onClick={() => void handleProvincialSync(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 shadow-sm transition-colors hover:bg-amber-400 disabled:opacity-60"
            >
              {syncingProv ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogIn className="h-3.5 w-3.5" />
              )}
              <span>{provincialAwardStore.syncedAt ? '更新省赛获奖' : '登录省赛同步'}</span>
            </button>

            {provincialAwardStore.syncedAt && (
              <>
                <button
                  type="button"
                  disabled={syncingProv}
                  onClick={() => void handleProvincialSync(true)}
                  className="rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                >
                  切号重登
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearProvincialStore();
                    onNotifyToast('已清除本地省赛同步记录');
                  }}
                  className="rounded-xl border border-white/15 px-2.5 py-1.5 text-xs text-emerald-100/75 hover:bg-white/10"
                >
                  清空省赛
                </button>
              </>
            )}
          </div>
        </div>

        {/* 4 Summary Tiles */}
        <div className="relative mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 backdrop-blur-sm">
            <p className="text-[11px] text-emerald-100/70">累计获奖总计</p>
            <p className="tabular-nums mt-0.5 text-xl font-extrabold text-amber-300">
              {summary.totalAwards}
            </p>
          </div>
          <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2.5 backdrop-blur-sm">
            <p className="text-[11px] text-amber-200/80">国赛（自填）</p>
            <p className="tabular-nums mt-0.5 text-xl font-extrabold text-amber-300">
              {summary.nationalCount}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-3 py-2.5 backdrop-blur-sm">
            <p className="text-[11px] text-emerald-200/85">省赛（官方同步）</p>
            <p className="tabular-nums mt-0.5 text-xl font-extrabold text-emerald-300">
              {summary.provincialCount}
              <span className="ml-1 text-[11px] font-normal text-emerald-100/70">
                / {summary.provincialTotalEntries} 参赛
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-teal-400/20 bg-teal-500/10 px-3 py-2.5 backdrop-blur-sm">
            <p className="text-[11px] text-teal-200/85">校赛（自填）</p>
            <p className="tabular-nums mt-0.5 text-xl font-extrabold text-teal-200">
              {summary.schoolCount}
            </p>
          </div>
        </div>

        {/* Level Breakdown + Action Row */}
        <div className="relative mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="tabular-nums flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-100/80">
            {summary.totalAwards === 0 ? (
              <span>暂无获奖记录，可同步省赛或手动录入国赛/校赛奖项</span>
            ) : (
              <>
                {summary.national_1 + summary.national_2 + summary.national_3 > 0 && (
                  <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-amber-200">
                    国一 {summary.national_1} · 国二 {summary.national_2} · 国三 {summary.national_3}
                  </span>
                )}
                {summary.provincial_1 + summary.provincial_2 + summary.provincial_3 > 0 && (
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-emerald-200">
                    省一 {summary.provincial_1} · 省二 {summary.provincial_2} · 省三 {summary.provincial_3}
                  </span>
                )}
                {summary.school_1 + summary.school_2 + summary.school_3 > 0 && (
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-stone-100">
                    校一 {summary.school_1} · 校二 {summary.school_2} · 校三 {summary.school_3}
                  </span>
                )}
                {summary.other > 0 && (
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-stone-200">
                    其他/优秀 {summary.other}
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => openNewEditor('national')}
              className="inline-flex items-center gap-1 rounded-xl border border-amber-300/40 bg-amber-400/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/25"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>添加国赛获奖</span>
            </button>
            <button
              type="button"
              onClick={() => openNewEditor('school')}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-400/25"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>添加校赛获奖</span>
            </button>
            <button
              type="button"
              disabled={summary.totalAwards === 0}
              onClick={() => openSummaryShare('all')}
              className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-stone-900 shadow-sm hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>分享战绩海报</span>
            </button>
          </div>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: `全部获奖 (${summary.totalAwards})` },
              { id: 'national', label: `国赛 (${nationalManualAwards.length})` },
              { id: 'provincial', label: `省赛获奖 (${provincialAwarded.length})` },
              { id: 'school', label: `校赛 (${schoolManualAwards.length})` },
              {
                id: 'participated',
                label: `省赛参赛记录 (${provincialAwardStore.records.length})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === t.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'border border-stone-200 bg-white text-stone-600 hover:border-brand-300 dark:border-stone-700 dark:bg-canvas-darkCard dark:text-stone-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(filter === 'national' || filter === 'provincial' || filter === 'school') && (
          <button
            type="button"
            onClick={() => openSummaryShare(filter)}
            className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-100 dark:border-brand-700 dark:bg-brand-500/15 dark:text-brand-200"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>
              生成{filter === 'national' ? '国赛' : filter === 'provincial' ? '省赛' : '校赛'}分享图
            </span>
          </button>
        )}
      </div>

      {/* Empty State */}
      {!showParticipated &&
        ((filter === 'all' && summary.totalAwards === 0) ||
          (filter === 'national' && nationalManualAwards.length === 0) ||
          (filter === 'provincial' && provincialAwarded.length === 0) ||
          (filter === 'school' && schoolManualAwards.length === 0)) && (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-10 text-center dark:border-stone-700 dark:bg-canvas-darkCard">
            <Award className="mx-auto h-8 w-8 text-amber-500/80" />
            <p className="mt-2 text-sm font-bold text-stone-800 dark:text-stone-100">
              {filter === 'provincial'
                ? '暂未同步到省赛获奖记录'
                : filter === 'national'
                  ? '暂无国赛获奖记录'
                  : filter === 'school'
                    ? '暂无校赛获奖记录'
                    : '你的个人荣誉墙还是空的'}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              {filter === 'provincial'
                ? '点击上方「登录省赛同步」即可像小黑盒一样自动抓取历年省赛获奖并脱敏展示。'
                : '国赛与校赛支持手动添加、编辑和生成带「用户自己上传」标识的战绩海报。'}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {filter !== 'national' && filter !== 'school' && (
                <button
                  type="button"
                  onClick={() => void handleProvincialSync(false)}
                  className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>登录省赛同步</span>
                </button>
              )}
              {(filter === 'all' || filter === 'national') && (
                <button
                  type="button"
                  onClick={() => openNewEditor('national')}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:border-amber-600/50 dark:bg-amber-500/15 dark:text-amber-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>添加国赛获奖</span>
                </button>
              )}
              {(filter === 'all' || filter === 'school') && (
                <button
                  type="button"
                  onClick={() => openNewEditor('school')}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>添加校赛获奖</span>
                </button>
              )}
            </div>
          </div>
        )}

      {/* National User-Uploaded Cards */}
      {showNational && nationalManualAwards.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              <Medal className="h-4 w-4" />
              <span>国家级竞赛获奖（{nationalManualAwards.length}）</span>
            </h3>
            <button
              type="button"
              onClick={() => openNewEditor('national')}
              className="text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300"
            >
              + 新增国赛
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {nationalManualAwards.map((entry) => (
              <ManualAwardCard
                key={entry.id}
                entry={entry}
                onEdit={() => openEditManual(entry)}
                onDelete={() => {
                  onRemoveManualAward(entry.id);
                  onNotifyToast('已删除该国赛获奖记录');
                }}
                onShare={() => openSingleManualShare(entry)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Provincial Official Synced Cards */}
      {showProvincial && provincialAwarded.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              <Sparkles className="h-4 w-4" />
              <span>省赛官方同步获奖（{provincialAwarded.length}）</span>
            </h3>
            <span className="text-[11px] text-stone-400">来自辽宁省大创平台 · 脱敏展示</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {provincialAwarded.map((rec) => (
              <ProvincialHonorCard
                key={rec.id}
                record={rec}
                onShare={() => openSingleProvincialShare(rec)}
              />
            ))}
          </div>
        </div>
      )}

      {/* School User-Uploaded Cards */}
      {showSchool && schoolManualAwards.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-800 dark:text-brand-300">
              <Award className="h-4 w-4" />
              <span>校级竞赛获奖（{schoolManualAwards.length}）</span>
            </h3>
            <button
              type="button"
              onClick={() => openNewEditor('school')}
              className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"
            >
              + 新增校赛
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {schoolManualAwards.map((entry) => (
              <ManualAwardCard
                key={entry.id}
                entry={entry}
                onEdit={() => openEditManual(entry)}
                onDelete={() => {
                  onRemoveManualAward(entry.id);
                  onNotifyToast('已删除该校赛获奖记录');
                }}
                onShare={() => openSingleManualShare(entry)}
              />
            ))}
          </div>
        </div>
      )}

      {/* All Provincial Participations (including pending / not awarded) */}
      {showParticipated && (
        <div className="space-y-2.5">
          {provincialAwardStore.records.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-8 text-center text-xs text-stone-500 dark:border-stone-700 dark:bg-canvas-darkCard dark:text-stone-400">
              暂无省赛同步记录，点击「登录省赛同步」即可拉取历年参赛与获奖状态。
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {provincialAwardStore.records.map((rec) => (
                <ProvincialHonorCard
                  key={rec.id}
                  record={rec}
                  onShare={rec.isAwarded ? () => openSingleProvincialShare(rec) : undefined}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit National or School Award Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setEditorOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={form.editingId ? '编辑获奖记录' : '添加获奖记录'}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl border border-stone-200 bg-white shadow-2xl sm:rounded-2xl dark:border-stone-700 dark:bg-canvas-darkCard"
          >
            <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3.5 dark:border-stone-800">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50">
                  {form.editingId
                    ? `编辑${form.scope === 'national' ? '国赛' : '校赛'}获奖记录`
                    : `添加${form.scope === 'national' ? '国赛' : '校赛'}获奖记录`}
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  卡片与分享海报右下角会自动标注「用户自己上传」，姓名会自动脱敏
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEditor} className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              <div>
                <span className="mb-1 block font-semibold text-stone-700 dark:text-stone-200">
                  赛事级别归属
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'national', label: '国家级竞赛（国赛）' },
                      { id: 'school', label: '校级竞赛（校赛）' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          scope: opt.id,
                          awardLevel: opt.id === 'national' ? 'national_1' : 'school_1',
                        }))
                      }
                      className={`rounded-xl border px-3 py-2 font-semibold transition-colors ${
                        form.scope === opt.id
                          ? opt.id === 'national'
                            ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                            : 'border-brand-600 bg-brand-50 text-brand-900 dark:bg-brand-500/20 dark:text-brand-200'
                          : 'border-stone-200 text-stone-600 dark:border-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">
                  竞赛名称 *
                </span>
                <input
                  type="text"
                  list={form.scope === 'national' ? 'comphub-national-list' : 'comphub-school-list'}
                  value={form.competitionTitle}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, competitionTitle: e.target.value }));
                    setFormError(null);
                  }}
                  placeholder={
                    form.scope === 'national'
                      ? '输入或选择白名单国赛（如：蓝桥杯全国总决赛）'
                      : '输入或选择校赛名称（如：辽东学院数学建模校赛）'
                  }
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
                <datalist id="comphub-national-list">
                  {catalogItems.map((item) => (
                    <option key={item.id} value={item.canonicalName} />
                  ))}
                </datalist>
                <datalist id="comphub-school-list">
                  {schoolOptions.map((item) => (
                    <option key={item.id} value={item.title} />
                  ))}
                </datalist>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">
                  参赛作品 / 赛题名称（可选）
                </span>
                <input
                  type="text"
                  value={form.projectName}
                  onChange={(e) => setForm((prev) => ({ ...prev, projectName: e.target.value }))}
                  placeholder="例如：智能校园视觉巡检系统"
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    获奖等级 *
                  </span>
                  <select
                    value={form.awardLevel}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, awardLevel: e.target.value as AwardLevel }))
                    }
                    className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-2.5 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                  >
                    {filteredAwardOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    自定义奖项名（可选）
                  </span>
                  <input
                    type="text"
                    value={form.awardLevelText}
                    onChange={(e) => setForm((prev) => ({ ...prev, awardLevelText: e.target.value }))}
                    placeholder="如：特等奖 / 金奖"
                    className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    获奖日期
                  </span>
                  <input
                    type="date"
                    value={form.awardDate}
                    onChange={(e) => setForm((prev) => ({ ...prev, awardDate: e.target.value }))}
                    className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-2.5 py-2 text-xs text-stone-900 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    团队角色（可选）
                  </span>
                  <input
                    type="text"
                    value={form.teamRole}
                    onChange={(e) => setForm((prev) => ({ ...prev, teamRole: e.target.value }))}
                    placeholder="如：队长 / 个人赛"
                    className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">
                  指导教师（保存自动脱敏）
                </span>
                <input
                  type="text"
                  value={form.advisorMasked}
                  onChange={(e) => setForm((prev) => ({ ...prev, advisorMasked: e.target.value }))}
                  placeholder="可选，例如：王老师（将存为 王**）"
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">
                  补充备注（自动屏蔽手机号/邮箱/身份证）
                </span>
                <input
                  type="text"
                  value={form.note}
                  onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="例如：电子信息赛道 / A类重点赛事"
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
              </label>

              {formError && <p className="font-medium text-rose-600">{formError}</p>}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-xl border border-stone-200 px-3.5 py-2 font-semibold text-stone-600 dark:border-stone-700 dark:text-stone-300"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700"
                >
                  {form.editingId ? '保存修改' : '确认添加'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Poster Preview Modal */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="分享竞赛战绩海报"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-2xl border border-stone-200 bg-white shadow-2xl sm:rounded-2xl dark:border-stone-700 dark:bg-canvas-darkCard"
          >
            <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3 dark:border-stone-800">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50">
                  战绩海报预览与分享
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  {posterHasUserUploaded
                    ? '包含自填经历，海报右下角已自动加注「用户自己上传」'
                    : '仅含省赛官方同步数据，个人标识已脱敏'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              {shareScope !== 'single' && (
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: '全部获奖汇总' },
                      { id: 'national', label: '仅国赛经历' },
                      { id: 'provincial', label: '仅省赛官方' },
                      { id: 'school', label: '仅校赛经历' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setShareScope(opt.id)}
                      className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                        shareScope === opt.id
                          ? 'bg-brand-600 text-white'
                          : 'bg-canvas-surface text-stone-600 dark:bg-canvas-darkSurface dark:text-stone-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-stone-200">
                  海报展示昵称（已脱敏，可自定义）
                </span>
                <input
                  type="text"
                  value={shareNickname}
                  onChange={(e) => setShareNickname(sanitizeDesensitizedText(e.target.value))}
                  placeholder="例如：张* / 辽东某参赛同学"
                  className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-1.5 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
                />
              </label>

              {posterUrl && (
                <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-950 dark:border-stone-700">
                  <img
                    src={posterUrl}
                    alt="竞赛荣誉战绩海报预览"
                    className="h-auto w-full object-contain"
                  />
                </div>
              )}
            </div>

            <div className="pb-safe flex flex-wrap items-center justify-end gap-2 border-t border-stone-100 px-4 py-3 dark:border-stone-800">
              <button
                type="button"
                onClick={() => void handleShareText()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-200"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>分享 / 复制文本</span>
              </button>
              <button
                type="button"
                disabled={!posterUrl || sharingPoster}
                onClick={() => void handleSharePosterPng()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{sharingPoster ? '生成中…' : '分享 / 保存高清海报'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProvincialHonorCard({
  record,
  onShare,
}: {
  record: ProvincialAwardRecord;
  onShare?: () => void;
}) {
  return (
    <article className="relative flex min-w-0 flex-col justify-between rounded-2xl border border-emerald-200/90 bg-white p-3.5 shadow-card transition-shadow hover:shadow-card-hover dark:border-emerald-800/50 dark:bg-canvas-darkCard">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
              <CheckCircle2 className="h-3 w-3" />
              省赛官方同步
            </span>
            {record.year && (
              <span className="tabular-nums rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                {record.year}
              </span>
            )}
          </div>

          <span
            className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
              record.isAwarded
                ? 'bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-300/80 dark:bg-amber-500/20 dark:text-amber-200'
                : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'
            }`}
          >
            {record.awardLevelName || (record.isAwarded ? '已获奖' : record.statusText)}
          </span>
        </div>

        <h4 className="line-clamp-2 text-sm font-bold leading-snug text-stone-900 dark:text-stone-50">
          {record.competitionName}
        </h4>
        <p className="mt-1 text-xs font-medium text-brand-700 dark:text-brand-300">
          作品：{record.projectName}
        </p>

        <div className="mt-2 space-y-0.5 text-[11px] text-stone-500 dark:text-stone-400">
          {record.trackName && <p>赛道：{record.trackName}</p>}
          <p className="tabular-nums">
            状态：{record.statusText}
            {record.awardDate ? ` · ${record.awardDate}` : ''}
          </p>
          {record.certificateNoMasked && (
            <p className="tabular-nums">证书号（脱敏）：{record.certificateNoMasked}</p>
          )}
        </div>
      </div>

      {onShare && (
        <div className="mt-3 flex items-center justify-end border-t border-stone-100 pt-2 dark:border-stone-800">
          <button
            type="button"
            onClick={onShare}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-200"
          >
            <Share2 className="h-3 w-3" />
            <span>分享战绩</span>
          </button>
        </div>
      )}
    </article>
  );
}

function ManualAwardCard({
  entry,
  onEdit,
  onDelete,
  onShare,
}: {
  entry: ManualAwardEntry;
  onEdit: () => void;
  onDelete: () => void;
  onShare: () => void;
}) {
  const isNational = entry.scope === 'national';
  const awardLabel = getManualAwardDisplayLabel(entry);

  return (
    <article
      className={`relative flex min-w-0 flex-col justify-between rounded-2xl border bg-white p-3.5 shadow-card transition-shadow hover:shadow-card-hover dark:bg-canvas-darkCard ${
        isNational
          ? 'border-amber-300/85 dark:border-amber-600/45'
          : 'border-brand-200/90 dark:border-brand-700/50'
      }`}
    >
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                isNational
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                  : 'bg-brand-100 text-brand-900 dark:bg-brand-500/20 dark:text-brand-200'
              }`}
            >
              {isNational ? '国赛' : '校赛'}
            </span>
            {entry.year && (
              <span className="tabular-nums rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                {entry.year}
              </span>
            )}
          </div>

          <span
            className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
              isNational
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'
                : 'bg-brand-600 text-white'
            }`}
          >
            {awardLabel}
          </span>
        </div>

        <h4 className="line-clamp-2 text-sm font-bold leading-snug text-stone-900 dark:text-stone-50">
          {entry.competitionTitle}
        </h4>
        {entry.projectName && (
          <p className="mt-1 text-xs font-medium text-stone-700 dark:text-stone-200">
            作品：{entry.projectName}
          </p>
        )}

        <div className="mt-2 space-y-0.5 text-[11px] text-stone-500 dark:text-stone-400">
          {entry.awardDate && <p className="tabular-nums">获奖日期：{entry.awardDate}</p>}
          {entry.teamRole && <p>担任角色：{entry.teamRole}</p>}
          {entry.advisorMasked && <p>指导教师：{entry.advisorMasked}</p>}
          {entry.note && <p className="line-clamp-2">备注：{entry.note}</p>}
        </div>
      </div>

      {/* Bottom row: actions on left, mandatory 用户自己上传 badge on bottom-right */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 dark:border-stone-800">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onEdit}
            aria-label="编辑"
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-[11px] font-medium text-stone-600 hover:border-brand-400 hover:text-brand-700 dark:border-stone-700 dark:text-stone-300"
          >
            <Edit3 className="h-3 w-3" />
            <span>编辑</span>
          </button>
          <button
            type="button"
            onClick={onShare}
            aria-label="分享"
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-[11px] font-medium text-stone-600 hover:border-brand-400 hover:text-brand-700 dark:border-stone-700 dark:text-stone-300"
          >
            <Share2 className="h-3 w-3" />
            <span>分享</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="删除"
            className="rounded-lg p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/80 bg-amber-50/90 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
          <UserCheck className="h-3 w-3" />
          <span>用户自己上传</span>
        </span>
      </div>
    </article>
  );
}
