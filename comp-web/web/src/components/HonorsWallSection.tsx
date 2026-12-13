import { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Image as ImageIcon,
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
import {
  collectHonorItems,
  countByYear,
  pickTopHonor,
  tierFromLevel,
  tierFromText,
} from '../utils/honorInsights';
import { sanitizeDesensitizedText } from '../utils/privacy';
import { CompetitionPicker } from './CompetitionPicker';
import {
  CornerFiligree,
  LaurelCrestWatermark,
  LaurelMiniMark,
  MedalBadge,
  OrnamentalDivider,
} from './HonorOrnaments';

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
  subtitle: string;
  dot: string;
  underline: string;
}[] = [
  {
    id: 'all',
    label: '总览',
    subtitle: '国赛 · 省赛 · 校赛',
    dot: 'bg-slate-400',
    underline: 'border-slate-900 dark:border-slate-100',
  },
  {
    id: 'national',
    label: '国赛',
    subtitle: '全国大学生竞赛排行榜白名单赛事',
    dot: 'bg-amber-500',
    underline: 'border-amber-500',
  },
  {
    id: 'provincial',
    label: '省赛',
    subtitle: '省级竞赛',
    dot: 'bg-emerald-500',
    underline: 'border-emerald-500',
  },
  {
    id: 'school',
    label: '校赛',
    subtitle: '辽东学院校级竞赛',
    dot: 'bg-sky-500',
    underline: 'border-sky-500',
  },
];

const SCOPE_CORNER_COLORS: Record<HonorScopeTab, string> = {
  all: 'text-amber-700/35 dark:text-amber-300/25',
  national: 'text-amber-600/45 dark:text-amber-400/30',
  provincial: 'text-emerald-600/45 dark:text-emerald-400/30',
  school: 'text-sky-600/45 dark:text-sky-400/30',
};

const TIER_METRIC_STYLES = [
  {
    numClass: 'text-amber-600 dark:text-amber-400',
    dotClass: 'bg-amber-400 ring-2 ring-amber-400/25',
  },
  {
    numClass: 'text-slate-500 dark:text-slate-300',
    dotClass: 'bg-slate-300 ring-2 ring-slate-300/45 dark:bg-slate-400 dark:ring-slate-400/25',
  },
  {
    numClass: 'text-orange-700 dark:text-orange-400',
    dotClass: 'bg-orange-400 ring-2 ring-orange-400/25',
  },
] as const;

const TOP_HONOR_BAR_STYLE: Record<
  ManualAwardScope,
  { box: string; corner: string; mark: string; badge: string }
> = {
  national: {
    box: 'border-amber-300/70 bg-amber-50/70 ring-1 ring-inset ring-amber-200/60 dark:border-amber-400/25 dark:bg-amber-500/[0.07] dark:ring-amber-400/10',
    corner: 'text-amber-600/40 dark:text-amber-400/30',
    mark: 'text-amber-600 dark:text-amber-400',
    badge:
      'border-amber-300/75 bg-white/80 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200',
  },
  provincial: {
    box: 'border-emerald-300/70 bg-emerald-50/70 ring-1 ring-inset ring-emerald-200/60 dark:border-emerald-400/25 dark:bg-emerald-500/[0.07] dark:ring-emerald-400/10',
    corner: 'text-emerald-600/40 dark:text-emerald-400/30',
    mark: 'text-emerald-600 dark:text-emerald-400',
    badge:
      'border-emerald-300/75 bg-white/80 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200',
  },
  school: {
    box: 'border-sky-300/70 bg-sky-50/70 ring-1 ring-inset ring-sky-200/60 dark:border-sky-400/25 dark:bg-sky-500/[0.07] dark:ring-sky-400/10',
    corner: 'text-sky-600/40 dark:text-sky-400/30',
    mark: 'text-sky-600 dark:text-sky-400',
    badge:
      'border-sky-300/75 bg-white/80 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200',
  },
};

function formatYearRange(items: { year: number | null; awardDate?: string | null }[]): string {
  const years: number[] = [];
  for (const item of items) {
    const y =
      item.year ??
      (item.awardDate && /^\d{4}/.test(item.awardDate) ? Number(item.awardDate.slice(0, 4)) : null);
    if (y !== null && Number.isFinite(y)) {
      years.push(y);
    }
  }
  if (years.length === 0) return '';
  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? String(min) : `${min}–${max}`;
}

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
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('paper');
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

  // Summary metrics per active scope tab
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
      short: '国赛' as const,
      label: `国赛 ${summary.nationalCount} 项`,
      count: summary.nationalCount,
      barClass: 'bg-amber-500',
    },
    {
      id: 'provincial' as const,
      short: '省赛' as const,
      label: `省赛 ${summary.provincialCount} 项`,
      count: summary.provincialCount,
      barClass: 'bg-emerald-500',
    },
    {
      id: 'school' as const,
      short: '校赛' as const,
      label: `校赛 ${summary.schoolCount} 项`,
      count: summary.schoolCount,
      barClass: 'bg-sky-500',
    },
  ].filter((s) => s.count > 0);

  const honorItems = useMemo(
    () => collectHonorItems(manualAwards, provincialAwarded, getManualAwardDisplayLabel),
    [manualAwards, provincialAwarded],
  );
  const scopedItems = useMemo(
    () =>
      activeScope === 'all' ? honorItems : honorItems.filter((item) => item.scope === activeScope),
    [activeScope, honorItems],
  );
  const topHonor = useMemo(() => pickTopHonor(scopedItems), [scopedItems]);
  const yearBars = useMemo(() => countByYear(scopedItems), [scopedItems]);
  const maxYearBarCount = useMemo(
    () => yearBars.reduce((max, b) => Math.max(max, b.count), 1),
    [yearBars],
  );

  const nationalYearRange = useMemo(
    () => formatYearRange(nationalManualAwards),
    [nationalManualAwards],
  );
  const provincialManualYearRange = useMemo(
    () => formatYearRange(provincialManualAwards),
    [provincialManualAwards],
  );
  const provincialLegacyYearRange = useMemo(
    () => formatYearRange(provincialDisplayedRecords),
    [provincialDisplayedRecords],
  );
  const schoolYearRange = useMemo(() => formatYearRange(schoolManualAwards), [schoolManualAwards]);
  const latestHonorYear = useMemo(() => {
    let max: number | null = null;
    for (const item of honorItems) {
      if (item.year && (!max || item.year > max)) {
        max = item.year;
      }
    }
    return String(max ?? todayIso.slice(0, 4));
  }, [honorItems, todayIso]);
  const folioCode = `NO. CH-${latestHonorYear}-${String(summary.totalAwards).padStart(2, '0')}`;
  const cornerColor = SCOPE_CORNER_COLORS[activeScope];

  return (
    <div className="space-y-4">
      {/* Honors Archive Summary */}
      <section className="glass-panel relative overflow-hidden rounded-2xl bg-[radial-gradient(rgba(100,116,139,0.13)_1px,transparent_1px)] px-4 pb-4 pt-3 [background-size:16px_16px] dark:bg-[radial-gradient(rgba(255,255,255,0.055)_1px,transparent_1px)] sm:px-5">
        {/* Archival Corner Filigrees */}
        <CornerFiligree position="tl" className={`absolute left-1.5 top-1.5 ${cornerColor}`} />
        <CornerFiligree position="tr" className={`absolute right-1.5 top-1.5 ${cornerColor}`} />
        <CornerFiligree position="bl" className={`absolute bottom-1.5 left-1.5 ${cornerColor}`} />
        <CornerFiligree position="br" className={`absolute bottom-1.5 right-1.5 ${cornerColor}`} />

        {/* Subtle Laurel Crest Watermark */}
        <LaurelCrestWatermark className="absolute -right-5 top-8 h-36 w-36 text-amber-800 opacity-[0.07] dark:text-amber-300 dark:opacity-[0.1] sm:right-2 sm:top-6 sm:h-40 sm:w-40" />

        <div className="relative">
          {/* Top Scope Tabs */}
          <div className="border-b border-slate-200/70 dark:border-white/10">
            <div className="-mx-1 -mb-px flex gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {SCOPE_TABS.map((tab) => {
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
                    className={`relative shrink-0 border-b-2 px-1 pb-2.5 pt-1 text-sm transition-colors ${
                      isActive
                        ? `font-semibold text-slate-900 dark:text-slate-50 ${tab.underline}`
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="ml-1 tabular-nums text-xs text-slate-400">{tabCount}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Identity Row + Archival Folio Code */}
          <div className="mt-4 flex flex-wrap items-start justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <LaurelMiniMark className="text-amber-600/80 dark:text-amber-400/80" />
                <h2 className="font-serif text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  {provincialAwardStore.accountLabel || '竞赛选手'}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {currentTabMeta.subtitle} · 已脱敏
                {provincialAwardStore.syncedAt
                  ? ` · 历史导入于 ${formatTimestamp(provincialAwardStore.syncedAt).slice(5)}`
                  : ''}
              </p>
            </div>
            <span className="shrink-0 rounded-md border border-slate-200/85 bg-white/75 px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
              {folioCode}
            </span>
          </div>

          {/* Typographic Metrics + Annual Distribution Mini-Chart */}
          <div className="mt-4 flex flex-col gap-5 sm:grid sm:grid-cols-[1fr_auto] sm:items-end sm:gap-6">
            <div className="flex flex-wrap items-end gap-6 sm:gap-10">
              <div>
                <p className="font-serif tabular-nums text-5xl font-semibold leading-none tracking-tight text-slate-900 dark:text-slate-50">
                  {heroMetrics[0].value}
                </p>
                <div className="mt-1.5 h-0.5 w-8 rounded-full bg-amber-500/75 dark:bg-amber-400/70" />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {heroMetrics[0].label}
                </p>
              </div>
              <div className="flex divide-x divide-slate-200/90 dark:divide-white/10">
                {heroMetrics.slice(1).map((m, idx) => {
                  const tierStyle = TIER_METRIC_STYLES[idx] ?? TIER_METRIC_STYLES[0];
                  return (
                    <div key={m.label} className="px-4 first:pl-0">
                      <p
                        className={`font-serif tabular-nums text-xl font-semibold leading-tight ${tierStyle.numClass}`}
                      >
                        {m.value}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${tierStyle.dotClass}`} />
                        <span>{m.label}</span>
                      </p>
                      <p className="mt-0.5 hidden tabular-nums text-[11px] text-slate-400 sm:block">
                        {m.sub}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {yearBars.length > 0 && (
              <div className="sm:border-l sm:border-slate-200/80 sm:pl-6 dark:sm:border-white/10">
                <p className="mb-1.5 text-[11px] tracking-wide text-slate-400">年度分布</p>
                <div className="relative flex items-end gap-2.5 border-b border-slate-200/80 pb-1 dark:border-white/10">
                  {/* Subtle dashed mid-gridline */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-[26px] border-t border-dashed border-slate-200/70 dark:border-white/10"
                  />
                  {yearBars.map((bar) => {
                    const isPeak = bar.count === maxYearBarCount;
                    return (
                      <div key={bar.year} className="relative flex flex-col items-center">
                        <div className="flex h-16 flex-col items-center justify-end gap-1">
                          <span
                            className={`tabular-nums text-[10px] leading-none ${
                              isPeak
                                ? 'font-semibold text-amber-700 dark:text-amber-300'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {bar.count}
                          </span>
                          <div className="flex h-11 w-5 items-end">
                            <div
                              style={{
                                height: `${Math.max(10, Math.round((bar.count / maxYearBarCount) * 100))}%`,
                              }}
                              className={`w-5 rounded-t-sm transition-all ${
                                isPeak
                                  ? 'bg-amber-600/85 dark:bg-amber-400/85'
                                  : 'bg-slate-700/75 dark:bg-slate-300/65'
                              }`}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1 flex items-center gap-2.5">
                  {yearBars.map((bar) => (
                    <span
                      key={bar.year}
                      className="w-5 text-center tabular-nums text-[10px] leading-none text-slate-400"
                    >
                      &apos;{String(bar.year).slice(-2)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Top Honor Featured Plaque */}
          {topHonor && (
            <div
              className={`relative mt-4 flex items-center gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 ${TOP_HONOR_BAR_STYLE[topHonor.scope].box}`}
            >
              <CornerFiligree
                position="tl"
                className={`absolute left-1 top-1 h-3.5 w-3.5 ${TOP_HONOR_BAR_STYLE[topHonor.scope].corner}`}
              />
              <CornerFiligree
                position="br"
                className={`absolute bottom-1 right-1 h-3.5 w-3.5 ${TOP_HONOR_BAR_STYLE[topHonor.scope].corner}`}
              />
              <LaurelCrestWatermark
                className={`absolute -right-5 -top-4 h-24 w-24 opacity-[0.09] dark:opacity-[0.12] ${TOP_HONOR_BAR_STYLE[topHonor.scope].mark}`}
              />

              <MedalBadge tier={topHonor.tier} size="sm" className="relative" />
              <div className="relative min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <LaurelMiniMark
                    className={`h-3.5 w-3.5 ${TOP_HONOR_BAR_STYLE[topHonor.scope].mark}`}
                  />
                  <span className="font-medium">最高荣誉</span>
                  <span className="hidden font-mono text-[9px] tracking-[0.14em] text-slate-400 sm:inline">
                    · TOP HONOR
                  </span>
                </p>
                <p className="mt-0.5 truncate font-serif text-sm font-semibold text-slate-900 dark:text-slate-50">
                  {topHonor.title}
                </p>
              </div>
              <div className="relative shrink-0 text-right">
                <span
                  className={`inline-block rounded-md border px-2 py-0.5 font-serif text-xs font-semibold ${TOP_HONOR_BAR_STYLE[topHonor.scope].badge}`}
                >
                  {topHonor.awardLabel}
                </span>
                {topHonor.year && (
                  <p className="mt-0.5 tabular-nums text-[11px] text-slate-400">{topHonor.year}</p>
                )}
              </div>
            </div>
          )}

          {/* Overview Proportion Bar & Legend */}
          {activeScope === 'all' && proportionTotal > 0 && (
            <div className="mt-4">
              <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/5">
                {proportionSegments.map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setActiveScope(seg.id)}
                    style={{
                      width: `${Math.max(4, (seg.count / proportionTotal) * 100)}%`,
                    }}
                    title={`查看${seg.short}`}
                    aria-label={`查看${seg.short}`}
                    className={`h-full transition-opacity hover:opacity-80 ${seg.barClass}`}
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {proportionSegments.map((seg) => {
                  const pct = Math.round((seg.count / proportionTotal) * 100);
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => setActiveScope(seg.id)}
                      className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-slate-100"
                    >
                      <span className={`h-2 w-2 rounded-full ${seg.barClass}`} />
                      <span>{seg.short}</span>
                      <span className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
                        {seg.count}
                      </span>
                      <span className="tabular-nums text-[11px] text-slate-400">· {pct}%</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Provincial Scope Footer Controls */}
          {activeScope === 'provincial' &&
            (legacyProvincialRecords.length > 0 ||
              Boolean(provincialAwardStore.syncedAt) ||
              summary.provincialCount > 0) && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-xs dark:border-white/10">
                <div className="flex flex-wrap items-center gap-3">
                  {legacyProvincialRecords.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllProvincialEntries((v) => !v)}
                      className="text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    >
                      {showAllProvincialEntries
                        ? `仅看已获奖 (${provincialAwarded.length})`
                        : `查看全部参赛记录 (${legacyProvincialRecords.length})`}
                    </button>
                  )}
                  {provincialAwardStore.syncedAt && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!onClearProvincialStore()) {
                          onNotifyToast('清除失败，请检查本地存储空间');
                          return;
                        }
                        onNotifyToast('已清除省赛历史导入记录');
                      }}
                      className="text-slate-500 transition-colors hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                    >
                      清空历史导入
                    </button>
                  )}
                </div>
                {summary.provincialCount > 0 && (
                  <button
                    type="button"
                    onClick={() => openSummaryShare('provincial')}
                    className="ml-auto text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    仅分享省赛图
                  </button>
                )}
              </div>
            )}

          {/* National / School Scope Footer Share Control */}
          {((activeScope === 'national' && nationalManualAwards.length > 0) ||
            (activeScope === 'school' && schoolManualAwards.length > 0)) && (
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 pt-3 text-xs dark:border-white/10">
              <button
                type="button"
                onClick={() => openSummaryShare(activeScope)}
                className="text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                仅分享{activeScope === 'national' ? '国赛' : '校赛'}图
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Toolbar: Quick Add, Import & Share */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/65 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-xs text-slate-500 dark:text-slate-400">添加</span>
          <button
            type="button"
            onClick={() => openNewEditor('national')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50/40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <span className="h-2 w-2 rounded-full bg-amber-500 ring-2 ring-amber-500/20" />
            <span>国赛</span>
          </button>
          <button
            type="button"
            onClick={() => openNewEditor('provincial')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20" />
            <span>省赛</span>
          </button>
          <button
            type="button"
            onClick={() => openNewEditor('school')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50/40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <span className="h-2 w-2 rounded-full bg-sky-500 ring-2 ring-sky-500/20" />
            <span>校赛</span>
          </button>
          {importableAwards.length > 0 && (
            <button
              type="button"
              onClick={handleImportFromTracking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
              <span>从参赛跟进导入 ({importableAwards.length})</span>
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={summary.totalAwards === 0}
          onClick={() => openSummaryShare('all')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-amber-400/35 transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-900 dark:ring-amber-300/40 dark:hover:bg-slate-200"
        >
          <ImageIcon className="h-3.5 w-3.5" />
          <span>生成分享图</span>
        </button>
      </div>

      {/* Empty State */}
      {isCurrentScopeEmpty && (
        <div className="relative overflow-hidden rounded-2xl border border-dashed border-slate-300/90 bg-white/45 px-5 py-10 text-center dark:border-white/15 dark:bg-white/[0.02]">
          <CornerFiligree position="tl" className="absolute left-2 top-2 text-amber-700/30 dark:text-amber-300/20" />
          <CornerFiligree position="tr" className="absolute right-2 top-2 text-amber-700/30 dark:text-amber-300/20" />
          <CornerFiligree position="bl" className="absolute bottom-2 left-2 text-amber-700/30 dark:text-amber-300/20" />
          <CornerFiligree position="br" className="absolute bottom-2 right-2 text-amber-700/30 dark:text-amber-300/20" />

          <div
            className="mb-3 flex items-end justify-center gap-1 opacity-90"
            aria-hidden="true"
          >
            <MedalBadge tier={2} size="md" className="-mr-2 -rotate-6" />
            <MedalBadge tier={1} size="lg" className="z-10" />
            <MedalBadge tier={3} size="md" className="-ml-2 rotate-6" />
          </div>
          <p className="font-serif text-sm font-semibold text-slate-900 dark:text-slate-50">
            {activeScope === 'provincial'
              ? '还没有省赛获奖记录'
              : activeScope === 'national'
                ? '还没有国赛获奖记录'
                : activeScope === 'school'
                  ? '还没有校赛获奖记录'
                  : '还没有获奖记录'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            添加之后可以在这里查看，也能生成一张典藏分享图。
          </p>
          <OrnamentalDivider className="mx-auto my-4 max-w-[200px]" />
          <div className="flex flex-wrap justify-center gap-2">
            {(activeScope === 'all' || activeScope === 'national') && (
              <button
                type="button"
                onClick={() => openNewEditor('national')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50/40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span>添加国赛</span>
              </button>
            )}
            {(activeScope === 'all' || activeScope === 'provincial') && (
              <button
                type="button"
                onClick={() => openNewEditor('provincial')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>添加省赛</span>
              </button>
            )}
            {(activeScope === 'all' || activeScope === 'school') && (
              <button
                type="button"
                onClick={() => openNewEditor('school')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50/40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                <span>添加校赛</span>
              </button>
            )}
            {importableAwards.length > 0 && (
              <button
                type="button"
                onClick={handleImportFromTracking}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                <span>从参赛跟进导入 ({importableAwards.length})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* National Awards List */}
      {showNational && nationalManualAwards.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 px-1">
            <h3 className="flex shrink-0 items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <span className="h-3.5 w-1 rounded-full bg-amber-500" />
              <span className="font-serif">国赛</span>
              <span className="tabular-nums text-xs font-normal text-slate-400">
                {nationalManualAwards.length}
              </span>
            </h3>
            <span
              aria-hidden="true"
              className="h-px flex-1 border-b border-dashed border-slate-200/90 dark:border-white/10"
            />
            <div className="flex shrink-0 items-baseline gap-3">
              {nationalYearRange && (
                <span className="tabular-nums text-xs text-slate-400">{nationalYearRange}</span>
              )}
              <button
                type="button"
                onClick={() => openNewEditor('national')}
                className="text-xs text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                添加
              </button>
            </div>
          </div>
          <ul className="divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-slate-200/75 border-t-2 border-t-amber-500/75 bg-white/75 dark:divide-white/5 dark:border-white/10 dark:border-t-amber-400/70 dark:bg-white/[0.03]">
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
          </ul>
        </div>
      )}

      {/* Provincial Manual Awards List */}
      {showProvincial && provincialManualAwards.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 px-1">
            <h3 className="flex shrink-0 items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <span className="h-3.5 w-1 rounded-full bg-emerald-500" />
              <span className="font-serif">省赛</span>
              <span className="tabular-nums text-xs font-normal text-slate-400">
                {provincialManualAwards.length}
              </span>
            </h3>
            <span
              aria-hidden="true"
              className="h-px flex-1 border-b border-dashed border-slate-200/90 dark:border-white/10"
            />
            <div className="flex shrink-0 items-baseline gap-3">
              {provincialManualYearRange && (
                <span className="tabular-nums text-xs text-slate-400">
                  {provincialManualYearRange}
                </span>
              )}
              <button
                type="button"
                onClick={() => openNewEditor('provincial')}
                className="text-xs text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                添加
              </button>
            </div>
          </div>
          <ul className="divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-slate-200/75 border-t-2 border-t-emerald-500/75 bg-white/75 dark:divide-white/5 dark:border-white/10 dark:border-t-emerald-400/70 dark:bg-white/[0.03]">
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
          </ul>
        </div>
      )}

      {/* Compatibility view for awards saved by previous app versions. */}
      {showProvincial && provincialDisplayedRecords.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 px-1">
            <h3 className="flex shrink-0 items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <span className="h-3.5 w-1 rounded-full bg-emerald-500" />
              <span className="font-serif">
                {activeScope === 'provincial' && showAllProvincialEntries
                  ? '省赛 · 全部参赛记录'
                  : '省赛 · 历史导入'}
              </span>
              <span className="tabular-nums text-xs font-normal text-slate-400">
                {provincialDisplayedRecords.length}
              </span>
            </h3>
            <span
              aria-hidden="true"
              className="h-px flex-1 border-b border-dashed border-slate-200/90 dark:border-white/10"
            />
            <div className="flex shrink-0 items-baseline gap-3">
              {provincialLegacyYearRange && (
                <span className="tabular-nums text-xs text-slate-400">
                  {provincialLegacyYearRange}
                </span>
              )}
              <span className="text-xs text-slate-400">可转为手动记录</span>
            </div>
          </div>
          <ul className="divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-slate-200/75 border-t-2 border-t-emerald-500/75 bg-white/75 dark:divide-white/5 dark:border-white/10 dark:border-t-emerald-400/70 dark:bg-white/[0.03]">
            {provincialDisplayedRecords.map((rec) => (
              <ProvincialShowcaseCard
                key={rec.id}
                record={rec}
                onConvertToManual={rec.isAwarded ? () => handleConvertLegacyAward(rec) : undefined}
                onShare={rec.isAwarded ? () => openSingleProvincialShare(rec) : undefined}
              />
            ))}
          </ul>
        </div>
      )}

      {/* School Awards List */}
      {showSchool && schoolManualAwards.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 px-1">
            <h3 className="flex shrink-0 items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <span className="h-3.5 w-1 rounded-full bg-sky-500" />
              <span className="font-serif">校赛</span>
              <span className="tabular-nums text-xs font-normal text-slate-400">
                {schoolManualAwards.length}
              </span>
            </h3>
            <span
              aria-hidden="true"
              className="h-px flex-1 border-b border-dashed border-slate-200/90 dark:border-white/10"
            />
            <div className="flex shrink-0 items-baseline gap-3">
              {schoolYearRange && (
                <span className="tabular-nums text-xs text-slate-400">{schoolYearRange}</span>
              )}
              <button
                type="button"
                onClick={() => openNewEditor('school')}
                className="text-xs text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                添加
              </button>
            </div>
          </div>
          <ul className="divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-slate-200/75 border-t-2 border-t-sky-500/75 bg-white/75 dark:divide-white/5 dark:border-white/10 dark:border-t-sky-400/70 dark:bg-white/[0.03]">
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
          </ul>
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
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="生成分享图"
            onClick={(e) => e.stopPropagation()}
            className="glass-modal flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-3xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-3 dark:border-white/10">
              <div>
                <h3 className="flex items-center gap-1.5 font-serif text-sm font-semibold text-slate-900 dark:text-slate-50">
                  <LaurelMiniMark className="text-amber-600 dark:text-amber-400" />
                  <span>生成分享图</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {posterHasUserUploaded
                    ? '自行上传的记录会在右下角盖「用户自己上传」章'
                    : '历史导入记录，个人信息已脱敏'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              {shareScope !== 'single' && (
                <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5 dark:bg-white/5">
                  {(
                    [
                      { id: 'all', label: '全部' },
                      { id: 'national', label: '仅国赛' },
                      { id: 'provincial', label: '仅省赛' },
                      { id: 'school', label: '仅校赛' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setShareScope(opt.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                        shareScope === opt.id
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 text-xs text-slate-500 dark:text-slate-400">纸张</span>
                {POSTER_THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPosterTheme(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      posterTheme === t.id
                        ? 'border-slate-900 bg-white text-slate-900 dark:border-white dark:bg-white/10 dark:text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                    }`}
                  >
                    <span
                      style={{
                        background: t.bg,
                        boxShadow: `inset -6px 0 0 ${t.accent}`,
                      }}
                      className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
                    />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  展示昵称（自动脱敏）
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
                <div className="relative rounded-xl border border-slate-200/80 bg-slate-100/90 p-3.5 shadow-inner dark:border-white/10 dark:bg-black/35">
                  <CornerFiligree
                    position="tl"
                    className="absolute left-1.5 top-1.5 h-3.5 w-3.5 text-slate-400/55 dark:text-white/20"
                  />
                  <CornerFiligree
                    position="tr"
                    className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-slate-400/55 dark:text-white/20"
                  />
                  <CornerFiligree
                    position="bl"
                    className="absolute bottom-1.5 left-1.5 h-3.5 w-3.5 text-slate-400/55 dark:text-white/20"
                  />
                  <CornerFiligree
                    position="br"
                    className="absolute bottom-1.5 right-1.5 h-3.5 w-3.5 text-slate-400/55 dark:text-white/20"
                  />
                  <img
                    src={posterUrl}
                    alt="竞赛荣誉档案分享图预览"
                    className="relative h-auto w-full rounded-md object-contain shadow-md"
                  />
                </div>
              )}
            </div>

            <div className="pb-safe flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 px-4 py-3 dark:border-white/10">
              <button
                type="button"
                onClick={() => void handleShareText()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>复制文字</span>
              </button>
              <button
                type="button"
                disabled={!posterUrl || sharingPoster}
                onClick={() => void handleSharePosterPng()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{sharingPoster ? '生成中…' : '保存图片'}</span>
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
  const year =
    record.year ??
    (record.awardDate && /^\d{4}/.test(record.awardDate) ? record.awardDate.slice(0, 4) : null);
  const monthDay =
    record.awardDate && /^\d{4}-\d{2}-\d{2}/.test(record.awardDate)
      ? record.awardDate.slice(5, 10)
      : '';
  const awardLabel = record.awardLevelName || (record.isAwarded ? '已获奖' : record.statusText);
  const tier = tierFromLevel(record.awardLevel) || tierFromText(record.awardLevelName);
  const awardBadge = record.isAwarded
    ? 'border-emerald-200/90 bg-emerald-50/75 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300'
    : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400';

  const metaParts: string[] = [];
  if (record.projectName) metaParts.push(`作品：${record.projectName}`);
  if (record.trackName) metaParts.push(record.trackName);
  if (record.certificateNoMasked) metaParts.push(`证书 ${record.certificateNoMasked}`);
  metaParts.push('历史导入');

  return (
    <li className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.04]">
      <div className="w-12 shrink-0 border-r border-slate-200/70 pr-2.5 pt-0.5 tabular-nums dark:border-white/10">
        <p className="font-serif text-sm font-semibold text-slate-900 dark:text-slate-100">
          {year ?? '—'}
        </p>
        {monthDay && <p className="text-[11px] text-slate-400">{monthDay}</p>}
      </div>
      <MedalBadge tier={tier} size="md" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <span className="inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
          省赛 · 历史导入
        </span>
        <div className="mt-1 flex items-start justify-between gap-3">
          <h4 className="line-clamp-2 font-serif text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-50">
            {record.competitionName}
          </h4>
          <span
            className={`shrink-0 rounded-md border px-2 py-0.5 font-serif text-xs font-semibold ${awardBadge}`}
          >
            {awardLabel}
          </span>
        </div>
        <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
          {metaParts.join(' · ')}
        </p>
        {(onConvertToManual || onShare) && (
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
            {onConvertToManual && (
              <button
                type="button"
                onClick={onConvertToManual}
                aria-label="转为手动记录"
                className="transition-colors hover:text-slate-900 dark:hover:text-slate-100"
              >
                转为手动记录
              </button>
            )}
            {onShare && (
              <button
                type="button"
                onClick={onShare}
                aria-label="单独分享该省赛记录"
                className="transition-colors hover:text-slate-900 dark:hover:text-slate-100"
              >
                分享
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

const MANUAL_CARD_STYLES: Record<ManualAwardScope, { awardBadge: string; tagClass: string }> = {
  national: {
    awardBadge:
      'border-amber-200/90 bg-amber-50/75 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300',
    tagClass: 'bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300',
  },
  provincial: {
    awardBadge:
      'border-emerald-200/90 bg-emerald-50/75 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300',
    tagClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300',
  },
  school: {
    awardBadge:
      'border-sky-200/90 bg-sky-50/75 text-sky-800 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-300',
    tagClass: 'bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300',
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
  const tier = tierFromLevel(entry.awardLevel) || tierFromText(awardLabel);
  const year =
    entry.year ??
    (entry.awardDate && /^\d{4}/.test(entry.awardDate) ? entry.awardDate.slice(0, 4) : null);
  const monthDay =
    entry.awardDate && /^\d{4}-\d{2}-\d{2}/.test(entry.awardDate)
      ? entry.awardDate.slice(5, 10)
      : '';

  const metaParts: string[] = [];
  if (entry.projectName) metaParts.push(`作品：${entry.projectName}`);
  if (entry.teamRole) metaParts.push(entry.teamRole);
  if (entry.advisorMasked) metaParts.push(`指导 ${entry.advisorMasked}`);
  if (entry.note) metaParts.push(`备注：${entry.note}`);
  metaParts.push('用户自己上传');

  return (
    <li className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.04]">
      <div className="w-12 shrink-0 border-r border-slate-200/70 pr-2.5 pt-0.5 tabular-nums dark:border-white/10">
        <p className="font-serif text-sm font-semibold text-slate-900 dark:text-slate-100">
          {year ?? '—'}
        </p>
        {monthDay && <p className="text-[11px] text-slate-400">{monthDay}</p>}
      </div>
      <MedalBadge tier={tier} size="md" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <span
          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${tone.tagClass}`}
        >
          {MANUAL_AWARD_SCOPE_LABELS[entry.scope]}
        </span>
        <div className="mt-1 flex items-start justify-between gap-3">
          <h4 className="line-clamp-2 font-serif text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-50">
            {entry.competitionTitle}
          </h4>
          <span
            className={`shrink-0 rounded-md border px-2 py-0.5 font-serif text-xs font-semibold ${tone.awardBadge}`}
          >
            {awardLabel}
          </span>
        </div>
        <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
          {metaParts.join(' · ')}
        </p>
        <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          <button
            type="button"
            onClick={onEdit}
            aria-label="编辑"
            className="transition-colors hover:text-slate-900 dark:hover:text-slate-100"
          >
            编辑
          </button>
          <button
            type="button"
            onClick={onShare}
            aria-label="分享"
            className="transition-colors hover:text-slate-900 dark:hover:text-slate-100"
          >
            分享
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="删除"
            className="transition-colors hover:text-rose-600 dark:hover:text-rose-400"
          >
            删除
          </button>
        </div>
      </div>
    </li>
  );
}
