import { AWARD_LEVEL_OPTIONS } from '../constants/taxonomy';
import type {
  AwardLevel,
  ManualAwardEntry,
  ManualAwardScope,
  ProvincialAwardRecord,
  ProvincialAwardStatusCode,
  ProvincialAwardStore,
} from '../types/contract';
import {
  maskAccountLabel,
  maskCertificateNo,
  sanitizeDesensitizedText,
} from '../utils/privacy';
import { shanghaiNowIso } from './dateParser';

interface RawSyncItem {
  competitionId?: unknown;
  itemId?: unknown;
  year?: unknown;
  competitionName?: unknown;
  projectName?: unknown;
  trackName?: unknown;
  finishFlag?: unknown;
  winStatus?: unknown;
  legacyAwardName?: unknown;
  legacyAwardDate?: unknown;
  legacyCertMasked?: unknown;
  sourceKind?: unknown;
}

interface RawMyProjectState {
  competitionId?: unknown;
  itemId?: unknown;
  competitionStatus?: unknown;
  status?: unknown;
  canDownload?: unknown;
  awardLevelName?: unknown;
  awardDate?: unknown;
  certificateNo?: unknown;
  publicId?: unknown;
}

interface RawCertRecord {
  competitionId?: unknown;
  itemId?: unknown;
  competitionName?: unknown;
  projectName?: unknown;
  awardLevelName?: unknown;
  awardDate?: unknown;
  certificateNoMasked?: unknown;
  certificateNo?: unknown;
}

interface RawSyncPayload {
  accountLabel?: unknown;
  yearsScanned?: unknown;
  items?: unknown;
  myProjects?: unknown;
  certificates?: unknown;
}

export function normalizeProvincialAwardLevel(rawName: string | null | undefined): AwardLevel | '' {
  const clean = (rawName ?? '').trim();
  if (!clean) return '';

  const isNational = /国家|国赛|全国/.test(clean);
  if (/特等|一等|金奖|第一名|冠军|1等/.test(clean)) {
    return isNational ? 'national_1' : 'provincial_1';
  }
  if (/二等|银奖|第二名|亚军|2等/.test(clean)) {
    return isNational ? 'national_2' : 'provincial_2';
  }
  if (/三等|铜奖|第三名|季军|3等/.test(clean)) {
    return isNational ? 'national_3' : 'provincial_3';
  }
  if (/优秀|优胜|入围|鼓励|最佳|单项/.test(clean)) {
    return 'excellence';
  }
  return 'other';
}

function asCleanStr(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value != null ? String(value).trim() : '';
}

function asNullableStr(value: unknown): string | null {
  const s = asCleanStr(value);
  return s && s !== 'null' && s !== 'undefined' ? s : null;
}

export function parseProvincialSyncPayload(rawJson: string): ProvincialAwardStore {
  let parsed: RawSyncPayload;
  try {
    parsed = JSON.parse(rawJson) as RawSyncPayload;
  } catch {
    throw new Error('省赛同步数据解析失败');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('省赛同步数据格式无效');
  }

  const syncedAt = shanghaiNowIso();
  const accountLabel = sanitizeDesensitizedText(asCleanStr(parsed.accountLabel)) || maskAccountLabel();
  const yearsScanned = Array.isArray(parsed.yearsScanned)
    ? Array.from(
        new Set(
          parsed.yearsScanned
            .map((y) => Number(y))
            .filter((y) => Number.isInteger(y) && y >= 2000 && y <= 2100),
        ),
      ).sort((a, b) => b - a)
    : [];

  const rawItems = Array.isArray(parsed.items) ? (parsed.items as RawSyncItem[]) : [];
  const rawMyProjects =
    parsed.myProjects && typeof parsed.myProjects === 'object'
      ? (parsed.myProjects as Record<string, RawMyProjectState>)
      : {};
  const rawCerts = Array.isArray(parsed.certificates)
    ? (parsed.certificates as RawCertRecord[])
    : [];

  const certByKey = new Map<string, RawCertRecord>();
  for (const c of rawCerts) {
    const cid = asCleanStr(c.competitionId);
    const iid = asCleanStr(c.itemId);
    if (iid) {
      certByKey.set(`${cid}:${iid}`, c);
      if (!certByKey.has(iid)) certByKey.set(iid, c);
    }
  }

  const byId = new Map<string, ProvincialAwardRecord>();

  for (const item of rawItems) {
    const compId = asCleanStr(item.competitionId);
    const itemId = asCleanStr(item.itemId);
    if (!itemId) continue;

    const recordId = `${compId || 'comp'}:${itemId}`;
    const projState = rawMyProjects[`${compId}:${itemId}`] ?? rawMyProjects[itemId];
    const certInfo = certByKey.get(`${compId}:${itemId}`) ?? certByKey.get(itemId);

    const workflowStatus = asNullableStr(projState?.status);
    const competitionStatus = asNullableStr(projState?.competitionStatus);
    const awardLevelName =
      asNullableStr(projState?.awardLevelName) ??
      asNullableStr(certInfo?.awardLevelName) ??
      asNullableStr(item.legacyAwardName);

    const awardDate =
      asNullableStr(projState?.awardDate)?.slice(0, 10) ??
      asNullableStr(certInfo?.awardDate)?.slice(0, 10) ??
      asNullableStr(item.legacyAwardDate)?.slice(0, 10) ??
      null;

    const rawCert =
      asNullableStr(certInfo?.certificateNoMasked) ??
      asNullableStr(certInfo?.certificateNo) ??
      asNullableStr(projState?.certificateNo) ??
      asNullableStr(item.legacyCertMasked);
    const certificateNoMasked = rawCert
      ? rawCert.includes('****')
        ? rawCert
        : maskCertificateNo(rawCert)
      : null;

    const canDownload = Boolean(projState?.canDownload || certInfo);
    const legacyWin = Number(item.winStatus || 0) === 1;

    let statusCode: ProvincialAwardStatusCode = 'REGISTERED';
    let statusText = '已报名参赛';
    let isAwarded = false;

    if (canDownload && (awardLevelName || certInfo)) {
      statusCode = 'CERTIFICATE_PUBLISHED';
      statusText = awardLevelName ? `已获奖（${awardLevelName}·证书可下载）` : '已获奖（证书已发布）';
      isAwarded = true;
    } else if (workflowStatus === 'CERTIFICATE_PENDING' || (awardLevelName && workflowStatus !== 'NOT_AWARDED')) {
      statusCode = 'CERTIFICATE_PENDING';
      statusText = awardLevelName ? `已获奖（${awardLevelName}·证书办理中）` : '已获奖（证书办理中）';
      isAwarded = true;
    } else if (legacyWin && awardLevelName) {
      statusCode = 'AWARDED_LEGACY';
      statusText = `已获奖（${awardLevelName}）`;
      isAwarded = true;
    } else if (workflowStatus === 'NOT_AWARDED') {
      statusCode = 'NOT_AWARDED';
      statusText = '未获奖';
    } else if (workflowStatus === 'WAIT_PUBLICITY') {
      statusCode = 'WAIT_PUBLICITY';
      statusText = competitionStatus || '获奖结果待公布';
    } else if (Number(item.finishFlag || 0) === 1 && legacyWin) {
      statusCode = 'AWARDED_LEGACY';
      statusText = '已获奖';
      isAwarded = true;
    } else if (competitionStatus) {
      statusCode = 'FINALIST';
      statusText = competitionStatus;
    }

    const yearNum = Number(item.year);
    const year = Number.isInteger(yearNum) && yearNum >= 2000 && yearNum <= 2100 ? yearNum : null;

    byId.set(recordId, {
      id: recordId,
      competitionId: compId,
      itemId,
      year,
      competitionName: sanitizeDesensitizedText(asCleanStr(item.competitionName)) || '省级竞赛项目',
      projectName: sanitizeDesensitizedText(asCleanStr(item.projectName)) || '未命名作品',
      trackName: asNullableStr(item.trackName),
      awardLevelName,
      awardLevel: isAwarded ? normalizeProvincialAwardLevel(awardLevelName) : '',
      isAwarded,
      statusCode,
      statusText,
      awardDate,
      certificateNoMasked,
      competitionStatus,
      canDownload,
      sourceKind: item.sourceKind === 'annual' ? 'annual' : 'match',
      syncedAt,
    });
  }

  for (const c of rawCerts) {
    const compId = asCleanStr(c.competitionId);
    const itemId = asCleanStr(c.itemId);
    const key = `${compId || 'cert'}:${itemId}`;
    if (!itemId || byId.has(key)) continue;
    const awardLevelName = asNullableStr(c.awardLevelName);
    const awardDate = asNullableStr(c.awardDate)?.slice(0, 10) ?? null;
    const rawCert = asNullableStr(c.certificateNoMasked) ?? asNullableStr(c.certificateNo);
    const certMasked = rawCert
      ? rawCert.includes('****')
        ? rawCert
        : maskCertificateNo(rawCert)
      : null;
    const parsedYear = awardDate && /^\d{4}/.test(awardDate) ? Number(awardDate.slice(0, 4)) : null;

    byId.set(key, {
      id: key,
      competitionId: compId,
      itemId,
      year: parsedYear,
      competitionName: sanitizeDesensitizedText(asCleanStr(c.competitionName)) || '省级获奖竞赛',
      projectName: sanitizeDesensitizedText(asCleanStr(c.projectName)) || '获奖项目',
      trackName: null,
      awardLevelName,
      awardLevel: normalizeProvincialAwardLevel(awardLevelName),
      isAwarded: true,
      statusCode: 'CERTIFICATE_PUBLISHED',
      statusText: awardLevelName ? `已获奖（${awardLevelName}·证书已发布）` : '已获奖（证书已发布）',
      awardDate,
      certificateNoMasked: certMasked,
      competitionStatus: '证书已发布',
      canDownload: true,
      sourceKind: 'match',
      syncedAt,
    });
  }

  const records = Array.from(byId.values()).sort((a, b) => {
    if (a.isAwarded !== b.isAwarded) return a.isAwarded ? -1 : 1;
    const ya = a.year ?? 0;
    const yb = b.year ?? 0;
    if (ya !== yb) return yb - ya;
    const da = a.awardDate ?? '';
    const db = b.awardDate ?? '';
    return db.localeCompare(da);
  });

  return {
    syncedAt,
    accountLabel,
    yearsScanned,
    records,
  };
}

export const MANUAL_AWARD_SCOPE_LABELS: Record<ManualAwardScope, string> = {
  national: '国赛',
  provincial: '省赛',
  school: '校赛',
};

/** Keep old awards editable without requiring the discontinued login integration. */
export function legacyProvincialAwardToManualDraft(
  record: ProvincialAwardRecord,
): Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'> {
  if (!record.isAwarded) throw new Error('仅获奖记录可转为手动记录');
  return {
    legacyProvincialRecordId: record.id,
    scope: record.awardLevel.startsWith('national_') ? 'national' : 'provincial',
    competitionTitle: record.competitionName,
    projectName: record.projectName,
    awardLevel: record.awardLevel || 'other',
    awardLevelText: record.awardLevelName || '已获奖',
    awardDate: record.awardDate || '',
    year: record.year,
    teamRole: '',
    advisorMasked: '',
    note: [
      '由历史省赛记录转入',
      record.trackName,
      record.certificateNoMasked ? `证书（脱敏）：${record.certificateNoMasked}` : null,
    ].filter(Boolean).join(' · '),
    linkedCompetitionId: record.competitionId ? `provincial:${record.competitionId}` : null,
  };
}

export function getUnconvertedLegacyAwards(
  records: ProvincialAwardRecord[],
  manualAwards: ManualAwardEntry[],
): ProvincialAwardRecord[] {
  const convertedIds = new Set(manualAwards.map((m) => m.legacyProvincialRecordId).filter(Boolean));
  return records.filter((record) => !convertedIds.has(record.id));
}

/** Persist the replacement first; a failed cleanup must neither lose nor duplicate an award. */
export function convertLegacyProvincialAward(options: {
  record: ProvincialAwardRecord;
  store: ProvincialAwardStore;
  manualAwards: ManualAwardEntry[];
  saveManual: (draft: ReturnType<typeof legacyProvincialAwardToManualDraft>) => boolean;
  saveLegacy: (store: ProvincialAwardStore) => boolean;
}): 'converted' | 'cleanup_pending' | 'failed' {
  const { record, store, manualAwards, saveManual, saveLegacy } = options;
  const existing = manualAwards.some((m) => m.legacyProvincialRecordId === record.id);
  if (!existing && !saveManual(legacyProvincialAwardToManualDraft(record))) return 'failed';
  return saveLegacy({ ...store, records: store.records.filter((r) => r.id !== record.id) })
    ? 'converted'
    : 'cleanup_pending';
}

export interface HonorsSummary {
  totalAwards: number;
  nationalCount: number;
  provincialCount: number;
  schoolCount: number;
  provincialTotalEntries: number;
  firstPrizeCount: number;
  secondPrizeCount: number;
  thirdPrizeCount: number;
  national_1: number;
  national_2: number;
  national_3: number;
  nationalOther: number;
  provincial_1: number;
  provincial_2: number;
  provincial_3: number;
  provincialOther: number;
  school_1: number;
  school_2: number;
  school_3: number;
  schoolOther: number;
  other: number;
}

export function summarizeHonors(
  provincialRecords: ProvincialAwardRecord[],
  manualAwards: ManualAwardEntry[],
): HonorsSummary {
  const legacyRecords = getUnconvertedLegacyAwards(provincialRecords, manualAwards);
  const provAwarded = legacyRecords.filter((r) => r.isAwarded);
  const natManual = manualAwards.filter((m) => m.scope === 'national');
  const provManual = manualAwards.filter((m) => m.scope === 'provincial');
  const schManual = manualAwards.filter((m) => m.scope === 'school');

  const summary: HonorsSummary = {
    totalAwards: provAwarded.length + manualAwards.length,
    nationalCount: natManual.length,
    provincialCount: provAwarded.length + provManual.length,
    schoolCount: schManual.length,
    provincialTotalEntries: legacyRecords.length + provManual.length,
    firstPrizeCount: 0,
    secondPrizeCount: 0,
    thirdPrizeCount: 0,
    national_1: 0,
    national_2: 0,
    national_3: 0,
    nationalOther: 0,
    provincial_1: 0,
    provincial_2: 0,
    provincial_3: 0,
    provincialOther: 0,
    school_1: 0,
    school_2: 0,
    school_3: 0,
    schoolOther: 0,
    other: 0,
  };

  for (const item of provAwarded) {
    if (item.awardLevel === 'national_1') summary.national_1++;
    else if (item.awardLevel === 'national_2') summary.national_2++;
    else if (item.awardLevel === 'national_3') summary.national_3++;
    else if (item.awardLevel === 'provincial_1') summary.provincial_1++;
    else if (item.awardLevel === 'provincial_2') summary.provincial_2++;
    else if (item.awardLevel === 'provincial_3') summary.provincial_3++;
    else {
      summary.provincialOther++;
      summary.other++;
    }
  }

  for (const m of manualAwards) {
    if (m.awardLevel === 'national_1') summary.national_1++;
    else if (m.awardLevel === 'national_2') summary.national_2++;
    else if (m.awardLevel === 'national_3') summary.national_3++;
    else if (m.awardLevel === 'provincial_1') summary.provincial_1++;
    else if (m.awardLevel === 'provincial_2') summary.provincial_2++;
    else if (m.awardLevel === 'provincial_3') summary.provincial_3++;
    else if (m.awardLevel === 'school_1') summary.school_1++;
    else if (m.awardLevel === 'school_2') summary.school_2++;
    else if (m.awardLevel === 'school_3') summary.school_3++;
    else {
      if (m.scope === 'national') summary.nationalOther++;
      else if (m.scope === 'provincial') summary.provincialOther++;
      else summary.schoolOther++;
      summary.other++;
    }
  }

  summary.firstPrizeCount = summary.national_1 + summary.provincial_1 + summary.school_1;
  summary.secondPrizeCount = summary.national_2 + summary.provincial_2 + summary.school_2;
  summary.thirdPrizeCount = summary.national_3 + summary.provincial_3 + summary.school_3;

  return summary;
}

export function getManualAwardDisplayLabel(entry: ManualAwardEntry): string {
  if (entry.awardLevelText.trim()) return entry.awardLevelText.trim();
  return (
    AWARD_LEVEL_OPTIONS.find((opt) => opt.id === entry.awardLevel)?.label ?? '获奖'
  );
}

export type HonorShareScope = 'all' | 'national' | 'provincial' | 'school' | 'single';

export function formatHonorsShareText(options: {
  scope: HonorShareScope;
  displayName?: string;
  provincialRecords: ProvincialAwardRecord[];
  manualAwards: ManualAwardEntry[];
  singleProvincial?: ProvincialAwardRecord | null;
  singleManual?: ManualAwardEntry | null;
  todayIso: string;
}): string {
  const { scope, displayName, provincialRecords, manualAwards, singleProvincial, singleManual, todayIso } =
    options;
  const owner = sanitizeDesensitizedText(displayName) || '竞赛选手（已脱敏）';

  if (scope === 'single' && singleProvincial) {
    const level = singleProvincial.awardLevelName || '已获奖';
    return [
      `【CompHub 省赛获奖战绩】`,
      `参赛人：${owner}`,
      `赛事：${singleProvincial.competitionName}`,
      `项目：${singleProvincial.projectName}`,
      `奖项：${level}${singleProvincial.awardDate ? `（${singleProvincial.awardDate}）` : ''}`,
      singleProvincial.certificateNoMasked ? `证书号：${singleProvincial.certificateNoMasked}` : null,
      `数据来源：历史省赛导入记录（已脱敏）`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (scope === 'single' && singleManual) {
    const kindLabel = MANUAL_AWARD_SCOPE_LABELS[singleManual.scope];
    const level = getManualAwardDisplayLabel(singleManual);
    return [
      `【CompHub ${kindLabel}获奖战绩】`,
      `参赛人：${owner}`,
      `赛事：${singleManual.competitionTitle}`,
      singleManual.projectName ? `项目：${singleManual.projectName}` : null,
      `奖项：${level}${singleManual.awardDate ? `（${singleManual.awardDate}）` : ''}`,
      singleManual.teamRole ? `角色：${singleManual.teamRole}` : null,
      `标注：用户自己上传`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  const includeNat = scope === 'all' || scope === 'national';
  const includeProv = scope === 'all' || scope === 'provincial';
  const includeSch = scope === 'all' || scope === 'school';

  const natList = includeNat ? manualAwards.filter((m) => m.scope === 'national') : [];
  const provList = includeProv ? getUnconvertedLegacyAwards(provincialRecords, manualAwards).filter((r) => r.isAwarded) : [];
  const provManualList = includeProv ? manualAwards.filter((m) => m.scope === 'provincial') : [];
  const schList = includeSch ? manualAwards.filter((m) => m.scope === 'school') : [];

  const titleMap: Record<HonorShareScope, string> = {
    all: '个人学科竞赛战绩汇总',
    national: '个人国赛获奖经历',
    provincial: '个人省赛获奖战绩',
    school: '个人校赛获奖经历',
    single: '个人竞赛获奖战绩',
  };

  const summary = summarizeHonors(provList, [...natList, ...provManualList, ...schList]);
  const tierParts = [
    `一等奖 ${summary.firstPrizeCount}`,
    `二等奖 ${summary.secondPrizeCount}`,
    `三等奖 ${summary.thirdPrizeCount}`,
    ...(summary.other > 0 ? [`其他/优秀 ${summary.other}`] : []),
  ];

  const lines: string[] = [
    `【${titleMap[scope]}】`,
    `参赛人：${owner} · 统计日期：${todayIso}`,
    `共 ${summary.totalAwards} 项获奖（国赛 ${natList.length} · 省赛 ${provList.length + provManualList.length} · 校赛 ${schList.length}）`,
    `奖项分布：${tierParts.join(' · ')}`,
    '',
  ];

  let idx = 1;
  for (const m of natList) {
    lines.push(
      `${idx++}. [国赛] ${m.competitionTitle} — ${getManualAwardDisplayLabel(m)}${m.awardDate ? `（${m.awardDate}）` : ''} [用户自己上传]`,
    );
  }
  for (const p of provList) {
    lines.push(
      `${idx++}. [省赛] ${p.competitionName}（${p.projectName}）— ${p.awardLevelName || '已获奖'}${p.awardDate ? `（${p.awardDate}）` : ''} [历史导入]`,
    );
  }
  for (const m of provManualList) {
    lines.push(
      `${idx++}. [省赛] ${m.competitionTitle} — ${getManualAwardDisplayLabel(m)}${m.awardDate ? `（${m.awardDate}）` : ''} [用户自己上传]`,
    );
  }
  for (const m of schList) {
    lines.push(
      `${idx++}. [校赛] ${m.competitionTitle} — ${getManualAwardDisplayLabel(m)}${m.awardDate ? `（${m.awardDate}）` : ''} [用户自己上传]`,
    );
  }

  if (natList.length > 0 || provManualList.length > 0 || schList.length > 0) {
    lines.push('', '注：手动录入的国赛、省赛与校赛均标注「用户自己上传」；旧省赛记录标注「历史导入」。');
  }

  return lines.join('\n');
}
