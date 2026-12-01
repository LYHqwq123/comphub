import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Copy,
  Crown,
  Download,
  Edit3,
  GraduationCap,
  Image as ImageIcon,
  Medal,
  Plus,
  Share2,
  Shield,
  ShieldCheck,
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
  ParticipationRecord,
  ProvincialAwardRecord,
  ProvincialAwardStore,
} from '../types/contract';
import { exportPngDataUrl, shareContent } from '../services/nativeBridge';
import {
  convertLegacyProvincialAward,
  formatHonorsShareText,
  getManualAwardDisplayLabel,
  getUnconvertedLegacyAwards,
  MANUAL_AWARD_SCOPE_LABELS,
  summarizeHonors,
  type HonorShareScope,
} from '../services/provincialAwardSync';
import {
  POSTER_THEME_OPTIONS,
  renderHonorPosterDataUrl,
  type PosterTheme,
} from '../utils/awardPoster';
import { buildImportableTrackingAwards } from '../utils/awards';
import {
  buildNationalPickerOptions,
  buildProvincialPickerOptions,
  buildSchoolPickerOptions,
} from '../utils/competitionPicker';
import { formatTimestamp } from '../utils/dates';
import { sanitizeDesensitizedText } from '../utils/privacy';
import { CompetitionPicker } from './CompetitionPicker';

interface HonorsWallSectionProps {
  allCompetitions: CompetitionItem[];
  catalogItems: CatalogItem[];
  participation?: Record<string, ParticipationRecord>;
  provincialAwardStore: ProvincialAwardStore;
  manualAwards: ManualAwardEntry[];
  todayIso: string;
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
  onNotifyToast: (msg: string) => void;
}

type HonorScopeTab = 'all' | 'national' | 'provincial' | 'school';

interface EditorFormState {
  editingId: string | null;
  legacyProvincialRecordId?: string;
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
    legacyProvincialRecordId: undefined,
    scope,
    competitionTitle: '',
    projectName: '',
    awardLevel: `${scope}_1` as AwardLevel,
    awardLevelText: '',
    awardDate: todayIso,
    teamRole: '',
    advisorMasked: '',
    note: '',
    linkedCompetitionId: null,
  };
}

const SCOPE_TABS: {
  id: HonorScopeTab;
  label: string;
  icon: typeof Trophy;
  surfaceClass: string;
  glowLeft: string;
  glowRight: string;
  accentText: string;
  subtitle: string;
}[] = [
  {
    id: 'all',
    label: '总览',
    icon: Trophy,
    surfaceClass:
      'border-white/25 bg-[#0C192C]/90 bg-gradient-to-br from-[#0B1628]/95 via-[#132944]/90 to-[#0C1F2E]/95',
    glowLeft: 'bg-pink-400/20',
    glowRight: 'bg-teal-400/20',
    accentText: 'text-teal-200',
    subtitle: '国赛 · 省赛 · 校赛个人获奖档案',
  },
  {
    id: 'national',
    label: '国赛',
    icon: Crown,
    surfaceClass:
      'border-amber-300/35 bg-[#2A1A08]/90 bg-gradient-to-br from-[#2E1C07]/95 via-[#43290A]/90 to-[#1E1205]/95',
    glowLeft: 'bg-amber-400/25',
    glowRight: 'bg-orange-400/20',
    accentText: 'text-amber-200',
    subtitle: '高教学会白名单国赛认证 · 一/二/三等奖分布',
  },
  {
    id: 'provincial',
    label: '省赛',
    icon: ShieldCheck,
    surfaceClass:
      'border-emerald-300/35 bg-[#0B2A19]/90 bg-gradient-to-br from-[#0A2C1A]/95 via-[#14472B]/90 to-[#082013]/95',
    glowLeft: 'bg-emerald-400/25',
    glowRight: 'bg-teal-400/20',
    accentText: 'text-emerald-200',
    subtitle: '省级竞赛手动录入 · 隐私已脱敏',
  },
  {
    id: 'school',
    label: '校赛',
    icon: GraduationCap,
    surfaceClass:
      'border-sky-300/35 bg-[#0D2333]/90 bg-gradient-to-br from-[#0C2538]/95 via-[#163454]/90 to-[#1F1C3D]/95',
    glowLeft: 'bg-sky-400/25',
    glowRight: 'bg-pink-400/20',
    accentText: 'text-sky-200',
    subtitle: '辽东学院校级竞赛认证 · 一/二/三等奖分布',
  },
];

export function HonorsWallSection({
  allCompetitions,
  catalogItems,
  participation,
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
  const [activeScope, setActiveScope] = useState<HonorScopeTab>('all');
  const [showAllProvincialEntries, setShowAllProvincialEntries] = useState(false);

  // Shared editor for national, provincial and school honors.
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<EditorFormState>(() => defaultFormForScope('national', todayIso));
  const [formError, setFormError] = useState<string | null>(null);

  // Share Poster Modal (defaults to combined 'all' so awards are shared together)
  const [shareOpen, setShareOpen] = useState(false);
  const [shareScope, setShareScope] = useState<HonorShareScope>('all');
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('axolotl_glass');
  const [shareNickname, setShareNickname] = useState('');
  const [singleProvincial, setSingleProvincial] = useState<ProvincialAwardRecord | null>(null);
  const [singleManual, setSingleManual] = useState<ManualAwardEntry | null>(null);
  const [posterUrl, setPosterUrl] = useState<string>('');
  const [sharingPoster, setSharingPoster] = useState(false);

  const summary = useMemo(
    () => summarizeHonors(provincialAwardStore.records, manualAwards),
    [manualAwards, provincialAwardStore.records],
  );

  const legacyProvincialRecords = useMemo(
    () => getUnconvertedLegacyAwards(provincialAwardStore.records, manualAwards),
    [manualAwards, provincialAwardStore.records],
  );
  const provincialAwarded = useMemo(
    () => legacyProvincialRecords.filter((r) => r.isAwarded),
    [legacyProvincialRecords],
  );
  const nationalManualAwards = useMemo(
    () => manualAwards.filter((m) => m.scope === 'national'),
    [manualAwards],
  );
  const provincialManualAwards = useMemo(
    () => manualAwards.filter((m) => m.scope === 'provincial'),
    [manualAwards],
  );
  const schoolManualAwards = useMemo(
    () => manualAwards.filter((m) => m.scope === 'school'),
    [manualAwards],
  );

  const nationalPickerOptions = useMemo(
    () => buildNationalPickerOptions(catalogItems),
    [catalogItems],
  );
  const provincialPickerOptions = useMemo(
    () => buildProvincialPickerOptions(allCompetitions),
    [allCompetitions],
  );
  const schoolPickerOptions = useMemo(
    () => buildSchoolPickerOptions(allCompetitions),
    [allCompetitions],
  );
  const importableAwards = useMemo(
    () => buildImportableTrackingAwards(allCompetitions, participation ?? {}, manualAwards),
    [allCompetitions, manualAwards, participation],
  );

  const handleImportFromTracking = () => {
    if (importableAwards.length === 0) return;
    let imported = 0;
    for (const draft of importableAwards) {
      if (onAddManualAward(draft)) {
        imported++;
      }
    }
    if (imported > 0) {
      onNotifyToast(`已从「参赛跟进」导入 ${imported} 项获奖记录（已自动脱敏）`);
    } else {
      onNotifyToast('导入失败，请检查本地存储空间');
    }
  };

  const handleConvertLegacyAward = (record: ProvincialAwardRecord) => {
    const res = convertLegacyProvincialAward({
      record,
      store: provincialAwardStore,
      manualAwards,
      saveManual: onAddManualAward,
      saveLegacy: onSaveProvincialStore,
    });
    if (res === 'failed') {
      onNotifyToast('转换保存失败，请检查本地存储空间');
      return;
    }
    onNotifyToast('已转为手动获奖记录，可自由编辑或补充信息');
  };

  const pickerOptionsByScope = {
    national: nationalPickerOptions,
    provincial: provincialPickerOptions,
    school: schoolPickerOptions,
  };
  const filteredAwardOptions = useMemo(
    () => AWARD_LEVEL_OPTIONS.filter((o) => o.group === form.scope || o.group === 'other'),
    [form.scope],
  );

  // Regenerate poster whenever modal state changes
  useEffect(() => {
    if (!shareOpen) return;
    try {
      const url = renderHonorPosterDataUrl({
        scope: shareScope,
        theme: posterTheme,
        displayName:
          shareNickname.trim() || provincialAwardStore.accountLabel || '竞赛认证选手（已脱敏）',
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
    posterTheme,
    provincialAwardStore.accountLabel,
    provincialAwardStore.records,
    shareNickname,
    shareOpen,
    shareScope,
    singleManual,
    singleProvincial,
    todayIso,
  ]);

  const openNewEditor = (scope: ManualAwardScope) => {
    setForm(defaultFormForScope(scope, todayIso));
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditManual = (entry: ManualAwardEntry) => {
    setForm({
      editingId: entry.id,
      legacyProvincialRecordId: entry.legacyProvincialRecordId,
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
      setFormError('请选择或填写竞赛名称');
      return;
    }

    const activeOptions = pickerOptionsByScope[form.scope];
    const matchedOpt = activeOptions.find((opt) => opt.title === title);

    const payload: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'> = {
      scope: form.scope,
      legacyProvincialRecordId: form.legacyProvincialRecordId,
      competitionTitle: title,
      projectName: form.projectName.trim(),
      awardLevel: form.awardLevel,
      awardLevelText: form.awardLevelText.trim(),
      awardDate: form.awardDate.trim(),
      year: /^\d{4}/.test(form.awardDate) ? Number(form.awardDate.slice(0, 4)) : null,
      teamRole: form.teamRole.trim(),
      advisorMasked: form.advisorMasked.trim(),
      note: form.note.trim(),
      linkedCompetitionId: matchedOpt?.id ?? form.linkedCompetitionId,
    };

    const saved = form.editingId
      ? onUpdateManualAward(form.editingId, payload)
      : onAddManualAward(payload);
    if (!saved) {
      setFormError('保存失败，请检查浏览器本地存储空间');
      return;
    }
    onNotifyToast(
      form.editingId
        ? `已更新${MANUAL_AWARD_SCOPE_LABELS[form.scope]}认证记录`
        : `已添加${MANUAL_AWARD_SCOPE_LABELS[form.scope]}认证记录`,
    );
    setEditorOpen(false);
  };

  const openSummaryShare = (scope: HonorShareScope = 'all') => {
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
      displayName:
        shareNickname.trim() || provincialAwardStore.accountLabel || '竞赛认证选手（已脱敏）',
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

  const currentTabMeta = SCOPE_TABS.find((t) => t.id === activeScope) ?? SCOPE_TABS[0];
  const ScopeIcon = currentTabMeta.icon;

  // Big 4 metrics per active scope tab (Xiaoheihe style)
  const heroMetrics = useMemo(() => {
    if (activeScope === 'national') {
      return [
        { label: '国赛总计', value: summary.nationalCount, sub: summary.nationalOther > 0 ? `含其他 ${summary.nationalOther}` : '白名单自主认证' },
        { label: '一等奖', value: summary.national_1, sub: '国一' },
        { label: '二等奖', value: summary.national_2, sub: '国二' },
        { label: '三等奖', value: summary.national_3, sub: '国三' },
      ];
    }
    if (activeScope === 'provincial') {
      return [
        { label: '省赛获奖', value: summary.provincialCount, sub: `参赛 ${summary.provincialTotalEntries} 项` },
        { label: '一等奖', value: summary.provincial_1, sub: '省一' },
        { label: '二等奖', value: summary.provincial_2, sub: '省二' },
        { label: '三等奖', value: summary.provincial_3, sub: '省三' },
      ];
    }
    if (activeScope === 'school') {
      return [
        { label: '校赛总计', value: summary.schoolCount, sub: summary.schoolOther > 0 ? `含其他 ${summary.schoolOther}` : '校赛自主认证' },
        { label: '一等奖', value: summary.school_1, sub: '校一' },
        { label: '二等奖', value: summary.school_2, sub: '校二' },
        { label: '三等奖', value: summary.school_3, sub: '校三' },
      ];
    }
    return [
      { label: '累计获奖', value: summary.totalAwards, sub: summary.other > 0 ? `含其他/优秀 ${summary.other}` : '全级别总计' },
      { label: '一等奖', value: summary.firstPrizeCount, sub: `国${summary.national_1} · 省${summary.provincial_1} · 校${summary.school_1}` },
      { label: '二等奖', value: summary.secondPrizeCount, sub: `国${summary.national_2} · 省${summary.provincial_2} · 校${summary.school_2}` },
      { label: '三等奖', value: summary.thirdPrizeCount, sub: `国${summary.national_3} · 省${summary.provincial_3} · 校${summary.school_3}` },
    ];
  }, [activeScope, summary]);

  const showNational = activeScope === 'all' || activeScope === 'national';
  const showProvincial = activeScope === 'all' || activeScope === 'provincial';
  const showSchool = activeScope === 'all' || activeScope === 'school';

  const provincialDisplayedRecords =
    activeScope === 'provincial' && showAllProvincialEntries
      ? legacyProvincialRecords
      : provincialAwarded;

  const isCurrentScopeEmpty =
    (activeScope === 'all' && summary.totalAwards === 0) ||
    (activeScope === 'national' && nationalManualAwards.length === 0) ||
    (activeScope === 'provincial' && provincialDisplayedRecords.length === 0 && provincialManualAwards.length === 0) ||
    (activeScope === 'school' && schoolManualAwards.length === 0);

  const posterHasUserUploaded = useMemo(() => {
    if (shareScope === 'national' || shareScope === 'school') return true;
    if (shareScope === 'provincial') return provincialManualAwards.length > 0;
    if (shareScope === 'single') return Boolean(singleManual);
    if (shareScope === 'all') return manualAwards.length > 0;
    return false;
  }, [manualAwards.length, provincialManualAwards.length, shareScope, singleManual]);

  const proportionTotal = summary.nationalCount + summary.provincialCount + summary.schoolCount;
  const proportionSegments = [
    {
      id: 'national' as const,
      label: `国赛 ${summary.nationalCount} 项`,
      count: summary.nationalCount,
      barClass: 'bg-gradient-to-r from-amber-500/90 to-orange-500/90 text-amber-50',
    },
    {
      id: 'provincial' as const,
      label: `省赛 ${summary.provincialCount} 项`,
      count: summary.provincialCount,
      barClass: 'bg-gradient-to-r from-emerald-500/90 to-teal-500/90 text-emerald-50',
    },
    {
      id: 'school' as const,
      label: `校赛 ${summary.schoolCount} 项`,
      count: summary.schoolCount,
      barClass: 'bg-gradient-to-r from-sky-500/90 to-indigo-500/90 text-sky-50',
    },
  ].filter((s) => s.count > 0);

  return (
    <div className="space-y-4">
      {/* Xiaoheihe-Style Frosted Acrylic Hero Certification Card */}
      <section
        className={`relative overflow-hidden rounded-3xl border p-4 text-white shadow-glass backdrop-blur-2xl transition-all duration-300 sm:p-5 ${currentTabMeta.surfaceClass}`}
      >
        {/* Ambient Axolotl Frosted Glow Orbs */}
        <div
          className={`pointer-events-none absolute -left-14 -top-14 h-48 w-48 rounded-full blur-3xl ${currentTabMeta.glowLeft}`}
        />
        <div
          className={`pointer-events-none absolute -bottom-16 -right-14 h-52 w-52 rounded-full blur-3xl ${currentTabMeta.glowRight}`}
        />

        {/* Integrated Top Bar: 总览 / 国赛 / 省赛 / 校赛 Switcher */}
        <div className="relative border-b border-white/15 pb-3">
          <div className="grid w-full grid-cols-4 gap-1 sm:inline-flex sm:w-auto sm:gap-1.5">
            {SCOPE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeScope === tab.id;
              const tabCount =
                tab.id === 'all'
                  ? summary.totalAwards
                  : tab.id === 'national'
                    ? summary.nationalCount
                    : tab.id === 'provincial'
                      ? summary.provincialCount
                      : summary.schoolCount;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveScope(tab.id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[11px] font-semibold transition-all sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                    isActive
                      ? 'border border-white/35 bg-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                      : 'border border-transparent text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  <span
                    className={`tabular-nums rounded-md px-1 py-0.5 text-[10px] leading-none sm:px-1.5 ${
                      isActive ? 'bg-white/25 text-white' : 'bg-white/15 text-white/85'
                    }`}
                  >
                    {tabCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Identity Row */}
        <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] backdrop-blur-md">
              <ScopeIcon className="h-6 w-6 text-white" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-tight sm:text-lg">
                  {provincialAwardStore.accountLabel || '竞赛认证选手'}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-medium text-emerald-100">
                  <Shield className="h-3 w-3" />
                  <span>隐私已脱敏</span>
                </span>
              </div>
              <p className={`mt-0.5 text-xs ${currentTabMeta.accentText}`}>
                {currentTabMeta.subtitle}
                {provincialAwardStore.syncedAt
                  ? ` · 历史导入于 ${formatTimestamp(provincialAwardStore.syncedAt).slice(5)}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => openNewEditor(activeScope === 'all' ? 'provincial' : activeScope)}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm hover:bg-emerald-300"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>添加{MANUAL_AWARD_SCOPE_LABELS[activeScope === 'all' ? 'provincial' : activeScope]}获奖</span>
            </button>
          </div>
        </div>

        {/* Compact 1-Row 4-Column Xiaoheihe-Style Stat Strip: Total + 一等奖 / 二等奖 / 三等奖 */}
        <div className="relative mt-3.5 grid grid-cols-4 gap-1.5 sm:gap-2.5">
          {heroMetrics.map((m) => (
            <div
              key={m.label}
              className="rounded-2xl border border-white/15 bg-white/10 px-2 py-2 text-center backdrop-blur-md sm:px-3.5 sm:py-2.5 sm:text-left"
            >
              <p className="tabular-nums text-xl font-extrabold leading-tight tracking-tight text-white sm:text-[26px]">
                {m.value}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-white/95 sm:text-xs">{m.label}</p>
              <p className="tabular-nums mt-0.5 hidden truncate text-[10px] text-white/75 sm:block">
                {m.sub}
              </p>
            </div>
          ))}
        </div>

        {/* Bottom Proportion Bar (Overview) or Scope Footer Controls */}
        <div className="relative mt-4 border-t border-white/15 pt-3">
          {activeScope === 'all' ? (
            proportionTotal === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/80">
                <span>暂无获奖记录，点击下方按钮手动添加国赛、省赛或校赛获奖</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex h-7 w-full overflow-hidden rounded-xl border border-white/15 bg-white/5 p-0.5 gap-1">
                  {proportionSegments.map((seg) => (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => setActiveScope(seg.id)}
                      style={{
                        width: `${Math.max(18, (seg.count / proportionTotal) * 100)}%`,
                      }}
                      title={`点击切换查看${seg.label}`}
                      className={`tabular-nums flex items-center justify-center rounded-lg px-2 text-[11px] font-bold transition-transform hover:brightness-110 ${seg.barClass}`}
                    >
                      <span className="truncate">{seg.label}</span>
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-white/75">
                  点击上方彩色条或顶栏可切换国赛 / 省赛 / 校赛单独查看与统计；点击「一块分享全部获奖」可合成一张总战绩海报
                </p>
              </div>
            )
          ) : activeScope === 'provincial' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {legacyProvincialRecords.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllProvincialEntries((v) => !v)}
                    className="rounded-xl border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
                  >
                    {showAllProvincialEntries
                      ? `仅看已获奖 (${provincialAwarded.length})`
                      : `查看全部参赛记录 (${legacyProvincialRecords.length})`}
                  </button>
                ) : (
                  !provincialAwardStore.syncedAt && (
                    <span className="text-white/80">
                      支持从已同步省赛列表中直接点选关联，也可手动输入省级赛事名称
                    </span>
                  )
                )}
                {provincialAwardStore.syncedAt && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (!onClearProvincialStore()) {
                          onNotifyToast('清除失败，请检查本地存储空间');
                          return;
                        }
                        onNotifyToast('已清除省赛历史导入记录');
                      }}
                      className="rounded-xl border border-white/15 px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/10"
                    >
                      清空历史导入
                    </button>
                  </>
                )}
              </div>
              {summary.provincialCount > 0 && (
                <button
                  type="button"
                  onClick={() => openSummaryShare('provincial')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-200 hover:underline"
                >
                  <span>仅分享省赛图</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/80">
              <span>
                {activeScope === 'national'
                  ? '支持从 84 项高教学会白名单国赛中直接点选，也可手动输入自定义国赛名称'
                  : '支持从已收录校赛列表中直接点选关联，也可手动输入院系/校级比赛'}
              </span>
              {((activeScope === 'national' && nationalManualAwards.length > 0) ||
                (activeScope === 'school' && schoolManualAwards.length > 0)) && (
                <button
                  type="button"
                  onClick={() => openSummaryShare(activeScope)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-white hover:underline"
                >
                  <span>仅分享{activeScope === 'national' ? '国赛' : '校赛'}图</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Glass Quick Certification, Tracking Import & Combined Share Strip */}
      <section className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openNewEditor('national')}
            className="inline-flex items-center gap-1 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-500/25 dark:text-amber-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>国赛认证</span>
          </button>
          <button
            type="button"
            onClick={() => openNewEditor('provincial')}
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-500/25 dark:text-emerald-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>省赛获奖</span>
          </button>
          <button
            type="button"
            onClick={() => openNewEditor('school')}
            className="inline-flex items-center gap-1 rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-500/25 dark:text-sky-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>校赛认证</span>
          </button>
          {importableAwards.length > 0 && (
            <button
              type="button"
              onClick={handleImportFromTracking}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-500/25 dark:text-emerald-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>从跟进导入 ({importableAwards.length})</span>
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={summary.totalAwards === 0}
          onClick={() => openSummaryShare('all')}
          className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ImageIcon className="h-3.5 w-3.5" />
          <span>一块分享全部获奖</span>
        </button>
      </section>

      {/* Empty State */}
      {isCurrentScopeEmpty && (
        <div className="glass-panel rounded-3xl px-5 py-10 text-center">
          <Award className="mx-auto h-9 w-9 text-amber-500/90" />
          <p className="mt-2.5 text-sm font-bold text-slate-900 dark:text-slate-50">
            {activeScope === 'provincial'
              ? '暂无省赛获奖记录'
              : activeScope === 'national'
                ? '暂无国赛认证记录'
                : activeScope === 'school'
                  ? '暂无校赛认证记录'
                  : '你的荣誉战绩墙还是空的'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activeScope === 'provincial'
              ? '点击「添加省赛获奖」选择竞赛并填写奖项，与国赛、校赛使用相同录入方式。'
              : '支持直接从内置赛事目录搜索点选国赛/省赛/校赛奖项，并合并生成透明玻璃战绩海报一块分享。'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {(activeScope === 'all' || activeScope === 'national') && (
              <button
                type="button"
                onClick={() => openNewEditor('national')}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-500/25 dark:text-amber-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>添加国赛认证</span>
              </button>
            )}
            {(activeScope === 'all' || activeScope === 'provincial') && (
              <button
                type="button"
                onClick={() => openNewEditor('provincial')}
                className="glass-btn-primary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>添加省赛获奖</span>
              </button>
            )}
            {(activeScope === 'all' || activeScope === 'school') && (
              <button
                type="button"
                onClick={() => openNewEditor('school')}
                className="glass-pill-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>添加校赛认证</span>
              </button>
            )}
            {importableAwards.length > 0 && (
              <button
                type="button"
                onClick={handleImportFromTracking}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-500/25 dark:text-emerald-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>从「参赛跟进」导入 ({importableAwards.length})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* National Stacked Showcase Cards */}
      {showNational && nationalManualAwards.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-amber-800 dark:text-amber-300">
              <Crown className="h-4 w-4" />
              <span>国家级竞赛认证（{nationalManualAwards.length}）</span>
            </h3>
            <button
              type="button"
              onClick={() => openNewEditor('national')}
              className="text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300"
            >
              + 新增国赛
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {nationalManualAwards.map((entry) => (
              <ManualShowcaseCard
                key={entry.id}
                entry={entry}
                onEdit={() => openEditManual(entry)}
                onDelete={() => {
                  onNotifyToast(
                    onRemoveManualAward(entry.id)
                      ? '已删除该国赛认证记录'
                      : '删除失败，请检查本地存储空间',
                  );
                }}
                onShare={() => openSingleManualShare(entry)}
              />
            ))}
          </div>
        </div>
      )}

      {showProvincial && provincialManualAwards.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-emerald-800 dark:text-emerald-300">
              <Medal className="h-4 w-4" />
              <span>省级竞赛获奖（{provincialManualAwards.length}）</span>
            </h3>
            <button type="button" onClick={() => openNewEditor('provincial')} className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">
              + 新增省赛
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {provincialManualAwards.map((entry) => (
              <ManualShowcaseCard
                key={entry.id}
                entry={entry}
                onEdit={() => openEditManual(entry)}
                onDelete={() => {
                  onNotifyToast(
                    onRemoveManualAward(entry.id)
                      ? '已删除该省赛获奖记录'
                      : '删除失败，请检查本地存储空间',
                  );
                }}
                onShare={() => openSingleManualShare(entry)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Compatibility view for awards saved by previous app versions. */}
      {showProvincial && provincialDisplayedRecords.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-emerald-800 dark:text-emerald-300">
              <Sparkles className="h-4 w-4" />
              <span>
                {activeScope === 'provincial' && showAllProvincialEntries
                  ? `省赛历史参赛记录（${provincialDisplayedRecords.length}）`
                  : `省赛历史获奖（${provincialDisplayedRecords.length}）`}
              </span>
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              历史导入 · 可转为手动记录
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {provincialDisplayedRecords.map((rec) => (
              <ProvincialShowcaseCard
                key={rec.id}
                record={rec}
                onConvertToManual={rec.isAwarded ? () => handleConvertLegacyAward(rec) : undefined}
                onShare={rec.isAwarded ? () => openSingleProvincialShare(rec) : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {/* School Stacked Showcase Cards */}
      {showSchool && schoolManualAwards.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-sky-800 dark:text-sky-300">
              <GraduationCap className="h-4 w-4" />
              <span>校级竞赛认证（{schoolManualAwards.length}）</span>
            </h3>
            <button
              type="button"
              onClick={() => openNewEditor('school')}
              className="text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
            >
              + 新增校赛
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {schoolManualAwards.map((entry) => (
              <ManualShowcaseCard
                key={entry.id}
                entry={entry}
                onEdit={() => openEditManual(entry)}
                onDelete={() => {
                  onNotifyToast(
                    onRemoveManualAward(entry.id)
                      ? '已删除该校赛认证记录'
                      : '删除失败，请检查本地存储空间',
                  );
                }}
                onShare={() => openSingleManualShare(entry)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Add/Edit National or School Award Modal (with Searchable CompetitionPicker) */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setEditorOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={form.editingId ? '编辑获奖认证' : '添加获奖认证'}
            onClick={(e) => e.stopPropagation()}
            className="glass-modal flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-white/50 px-4 py-3.5 dark:border-white/10">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {form.editingId
                    ? `编辑${MANUAL_AWARD_SCOPE_LABELS[form.scope]}获奖认证`
                    : `添加${MANUAL_AWARD_SCOPE_LABELS[form.scope]}获奖认证`}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  卡片与分享海报右下角会自动标注「用户自己上传」，姓名会自动脱敏
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitEditor}
              className="flex-1 space-y-3 overflow-y-auto p-4 text-xs"
            >
              {!form.editingId && importableAwards.length > 0 && (
                <div className="glass-sub flex flex-wrap items-center justify-between gap-2 rounded-xl border-emerald-400/35 bg-emerald-500/10 px-3 py-2">
                  <span className="text-[11px] font-medium text-emerald-900 dark:text-emerald-200">
                    检测到你在「参赛跟进」中有 {importableAwards.length} 项已获奖赛事
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      handleImportFromTracking();
                      setEditorOpen(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                  >
                    <Download className="h-3 w-3" />
                    <span>一键导入战绩墙</span>
                  </button>
                </div>
              )}

              <div>
                <span className="mb-1 block font-semibold text-slate-800 dark:text-slate-100">
                  赛事级别归属
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'national',
                        label: '国家级（国赛）',
                        activeClass: 'border-amber-400 bg-amber-500/20 text-amber-900 dark:text-amber-100',
                      },
                      {
                        id: 'provincial',
                        label: '省级（省赛）',
                        activeClass: 'border-emerald-400 bg-emerald-500/20 text-emerald-900 dark:text-emerald-100',
                      },
                      {
                        id: 'school',
                        label: '校级（校赛）',
                        activeClass: 'border-sky-400 bg-sky-500/20 text-sky-900 dark:text-sky-100',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          scope: opt.id,
                          linkedCompetitionId: null,
                          awardLevel: `${opt.id}_1` as AwardLevel,
                        }))
                      }
                      className={`rounded-xl border px-2 py-2 text-[11px] font-semibold transition-all sm:px-3 sm:text-xs ${
                        form.scope === opt.id
                          ? opt.activeClass
                          : 'border-white/65 bg-white/40 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <CompetitionPicker
                scope={form.scope}
                value={form.competitionTitle}
                options={pickerOptionsByScope[form.scope]}
                placeholder={
                  form.scope === 'national'
                    ? '搜关键词或点右侧选白名单国赛（如：蓝桥杯）'
                    : form.scope === 'provincial'
                      ? '搜关键词或点右侧选省赛（如：数学建模）'
                      : '搜关键词或点右侧选校赛（如：数学建模）'
                }
                onChange={(title, matchedId) => {
                  setForm((prev) => ({
                    ...prev,
                    competitionTitle: title,
                    linkedCompetitionId: matchedId,
                  }));
                  setFormError(null);
                }}
              />

              <label className="block space-y-1">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  参赛作品 / 赛题名称（可选）
                </span>
                <input
                  type="text"
                  value={form.projectName}
                  onChange={(e) => setForm((prev) => ({ ...prev, projectName: e.target.value }))}
                  placeholder="例如：智能校园视觉巡检系统"
                  className="glass-input w-full text-xs"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    获奖等级 *
                  </span>
                  <select
                    value={form.awardLevel}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, awardLevel: e.target.value as AwardLevel }))
                    }
                    className="glass-input w-full text-xs"
                  >
                    {filteredAwardOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    自定义奖项名（可选）
                  </span>
                  <input
                    type="text"
                    value={form.awardLevelText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, awardLevelText: e.target.value }))
                    }
                    placeholder="如：特等奖 / 金奖"
                    className="glass-input w-full text-xs"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">获奖日期</span>
                  <input
                    type="date"
                    value={form.awardDate}
                    onChange={(e) => setForm((prev) => ({ ...prev, awardDate: e.target.value }))}
                    className="glass-input w-full text-xs"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    团队角色（可选）
                  </span>
                  <input
                    type="text"
                    value={form.teamRole}
                    onChange={(e) => setForm((prev) => ({ ...prev, teamRole: e.target.value }))}
                    placeholder="如：队长 / 个人赛"
                    className="glass-input w-full text-xs"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  指导教师（保存自动脱敏）
                </span>
                <input
                  type="text"
                  value={form.advisorMasked}
                  onChange={(e) => setForm((prev) => ({ ...prev, advisorMasked: e.target.value }))}
                  placeholder="可选，例如：王老师（将存为 王**）"
                  className="glass-input w-full text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  补充备注（自动屏蔽手机号/邮箱/身份证）
                </span>
                <input
                  type="text"
                  value={form.note}
                  onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="例如：电子信息赛道 / A类重点赛事"
                  className="glass-input w-full text-xs"
                />
              </label>

              {formError && <p className="font-medium text-rose-600 dark:text-rose-400">{formError}</p>}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="glass-pill-btn rounded-xl px-3.5 py-2 font-semibold"
                >
                  取消
                </button>
                <button type="submit" className="glass-btn-primary rounded-xl px-4 py-2">
                  {form.editingId ? '保存修改' : '确认添加'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Poster Preview Modal (Unified All-Awards-Together First) */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="分享竞赛战绩海报"
            onClick={(e) => e.stopPropagation()}
            className="glass-modal flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-3xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-white/50 px-4 py-3 dark:border-white/10">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  战绩海报预览与一块分享
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {posterHasUserUploaded
                    ? '将国赛、省赛、校赛获奖合并展示，右下角已自动加注「用户自己上传」'
                    : '历史省赛战绩卡，个人标识已脱敏'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              {shareScope !== 'single' && (
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: '全部获奖一块分享' },
                      { id: 'national', label: '仅国赛经历' },
                      { id: 'provincial', label: '仅省赛经历' },
                      { id: 'school', label: '仅校赛经历' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setShareScope(opt.id)}
                      className={`rounded-xl px-3 py-1.5 font-semibold transition-all ${
                        shareScope === opt.id
                          ? 'glass-btn-primary'
                          : 'glass-pill-btn'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  海报风格：
                </span>
                {POSTER_THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPosterTheme(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      posterTheme === t.id
                        ? 'border border-brand-500 bg-brand-500/15 text-brand-800 dark:text-brand-200'
                        : 'glass-pill-btn'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${t.swatch} ring-1 ring-black/15`} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  海报展示昵称（已脱敏，可自定义）
                </span>
                <input
                  type="text"
                  value={shareNickname}
                  onChange={(e) => setShareNickname(sanitizeDesensitizedText(e.target.value))}
                  placeholder="例如：张* / 辽东某参赛同学"
                  className="glass-input w-full py-1.5 text-xs"
                />
              </label>

              {posterUrl && (
                <div className="overflow-hidden rounded-2xl border border-white/25 bg-slate-950 shadow-lg">
                  <img
                    src={posterUrl}
                    alt="竞赛荣誉战绩海报预览"
                    className="h-auto w-full object-contain"
                  />
                </div>
              )}
            </div>

            <div className="pb-safe flex flex-wrap items-center justify-end gap-2 border-t border-white/50 px-4 py-3 dark:border-white/10">
              <button
                type="button"
                onClick={() => void handleShareText()}
                className="glass-pill-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>分享 / 复制文本</span>
              </button>
              <button
                type="button"
                disabled={!posterUrl || sharingPoster}
                onClick={() => void handleSharePosterPng()}
                className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-50"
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

function ProvincialShowcaseCard({
  record,
  onConvertToManual,
  onShare,
}: {
  record: ProvincialAwardRecord;
  onConvertToManual?: () => void;
  onShare?: () => void;
}) {
  return (
    <article className="glass-card glass-card-hover relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border-emerald-300/60 p-4 dark:border-emerald-400/25">
      <div className="pointer-events-none absolute -right-4 -top-4 text-emerald-500/10">
        <ShieldCheck className="h-24 w-24" />
      </div>

      <div className="relative">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="h-3 w-3" />
              省赛历史导入
            </span>
            {record.year && (
              <span className="tabular-nums rounded-lg bg-white/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                {record.year}
              </span>
            )}
          </div>
          {(onConvertToManual || onShare) && (
            <div className="flex items-center gap-1.5">
              {onConvertToManual && (
                <button
                  type="button"
                  onClick={onConvertToManual}
                  aria-label="转为手动记录"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-500/25 dark:text-emerald-200"
                >
                  <Edit3 className="h-3 w-3" />
                  <span>转为手动</span>
                </button>
              )}
              {onShare && (
                <button
                  type="button"
                  onClick={onShare}
                  aria-label="单独分享该省赛记录"
                  className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold"
                >
                  <Share2 className="h-3 w-3" />
                  <span>分享</span>
                </button>
              )}
            </div>
          )}
        </div>

        <h4 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-slate-50">
          {record.competitionName}
        </h4>
        <p className="mt-1 truncate text-xs font-medium text-brand-700 dark:text-brand-300">
          作品：{record.projectName}
        </p>

        {/* Xiaoheihe-style 3-column stat bar */}
        <div className="glass-sub mt-3 grid grid-cols-3 gap-2 rounded-xl px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">获奖等级</p>
            <p className="truncate text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
              {record.awardLevelName || (record.isAwarded ? '已获奖' : record.statusText)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">日期 / 年份</p>
            <p className="tabular-nums truncate text-xs font-bold text-slate-800 dark:text-slate-100">
              {record.awardDate || (record.year ? `${record.year}年` : '—')}
            </p>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">赛道 / 状态</p>
            <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
              {record.trackName || record.statusText}
            </p>
          </div>
        </div>
      </div>

      <div className="relative mt-2.5 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
        <span className="tabular-nums truncate">
          {record.certificateNoMasked ? `证书（脱敏）：${record.certificateNoMasked}` : record.statusText}
        </span>
        <span className="shrink-0 rounded-md border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-200">
          历史导入（已脱敏）
        </span>
      </div>
    </article>
  );
}

const MANUAL_CARD_STYLES: Record<
  ManualAwardScope,
  {
    cardBorder: string;
    watermark: string;
    scopeBadge: string;
    awardPill: string;
    awardText: string;
  }
> = {
  national: {
    cardBorder: 'border-amber-300/65 dark:border-amber-400/30',
    watermark: 'text-amber-500/10',
    scopeBadge: 'border-amber-400/45 bg-amber-500/15 text-amber-800 dark:text-amber-200',
    awardPill: 'bg-gradient-to-r from-amber-500 to-orange-500',
    awardText: 'text-amber-700 dark:text-amber-300',
  },
  provincial: {
    cardBorder: 'border-emerald-300/65 dark:border-emerald-400/30',
    watermark: 'text-emerald-500/10',
    scopeBadge: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
    awardPill: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    awardText: 'text-emerald-700 dark:text-emerald-300',
  },
  school: {
    cardBorder: 'border-sky-300/65 dark:border-sky-400/30',
    watermark: 'text-sky-500/10',
    scopeBadge: 'border-sky-400/45 bg-sky-500/15 text-sky-800 dark:text-sky-200',
    awardPill: 'bg-gradient-to-r from-brand-500 to-sky-500',
    awardText: 'text-sky-700 dark:text-sky-300',
  },
};

function ManualShowcaseCard({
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
  const tone = MANUAL_CARD_STYLES[entry.scope];
  const awardLabel = getManualAwardDisplayLabel(entry);

  return (
    <article
      className={`glass-card glass-card-hover relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-4 ${tone.cardBorder}`}
    >
      <div className={`pointer-events-none absolute -right-4 -top-4 ${tone.watermark}`}>
        <Medal className="h-24 w-24" />
      </div>

      <div className="relative">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${tone.scopeBadge}`}>
              {MANUAL_AWARD_SCOPE_LABELS[entry.scope]}获奖
            </span>
            {entry.year && (
              <span className="tabular-nums rounded-lg bg-white/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                {entry.year}
              </span>
            )}
          </div>

          <span className={`rounded-lg px-2 py-0.5 text-[11px] font-bold text-white shadow-sm ${tone.awardPill}`}>
            {awardLabel}
          </span>
        </div>

        <h4 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-slate-50">
          {entry.competitionTitle}
        </h4>
        {entry.projectName && (
          <p className="mt-1 truncate text-xs font-medium text-slate-700 dark:text-slate-200">
            作品：{entry.projectName}
          </p>
        )}

        {/* Xiaoheihe-style 3-column stat bar */}
        <div className="glass-sub mt-3 grid grid-cols-3 gap-2 rounded-xl px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">获奖等级</p>
            <p className={`truncate text-xs font-extrabold ${tone.awardText}`}>
              {awardLabel}
            </p>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">获奖日期</p>
            <p className="tabular-nums truncate text-xs font-bold text-slate-800 dark:text-slate-100">
              {entry.awardDate || (entry.year ? `${entry.year}年` : '—')}
            </p>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">团队 / 指导</p>
            <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
              {entry.teamRole || entry.advisorMasked || '参赛记录'}
            </p>
          </div>
        </div>

        {entry.note && (
          <p className="mt-2 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
            备注：{entry.note}
          </p>
        )}
      </div>

      {/* Bottom row: actions on left, mandatory 用户自己上传 badge on bottom-right */}
      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/45 pt-2.5 dark:border-white/10">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onEdit}
            aria-label="编辑"
            className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
          >
            <Edit3 className="h-3 w-3" />
            <span>编辑</span>
          </button>
          <button
            type="button"
            onClick={onShare}
            aria-label="分享"
            className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
          >
            <Share2 className="h-3 w-3" />
            <span>分享</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="删除"
            className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
          <UserCheck className="h-3 w-3" />
          <span>用户自己上传</span>
        </span>
      </div>
    </article>
  );
}
