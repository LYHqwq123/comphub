import { AWARD_LEVEL_OPTIONS, CATEGORY_MAP } from '../constants/taxonomy';
import type {
  AwardLevel,
  CompetitionItem,
  ManualAwardEntry,
  ManualAwardScope,
  ParticipationRecord,
} from '../types/contract';

export function getAwardLabel(level: ParticipationRecord['awardLevel']): string {
  if (!level) return '未填写奖项';
  return AWARD_LEVEL_OPTIONS.find((opt) => opt.id === level)?.label ?? level;
}

export function summarizeAwardCounts(
  awardedItems: CompetitionItem[],
  participation: Record<string, ParticipationRecord>,
): { total: number; national: number; provincial: number; school: number; whitelist: number } {
  let national = 0;
  let provincial = 0;
  let school = 0;
  let whitelist = 0;
  for (const item of awardedItems) {
    if (item.inNationalWhitelist) whitelist++;
    const rec = participation[item.id];
    const group = AWARD_LEVEL_OPTIONS.find((opt) => opt.id === rec?.awardLevel)?.group;
    if (group === 'national') national++;
    else if (group === 'provincial') provincial++;
    else if (group === 'school') school++;
  }
  return {
    total: awardedItems.length,
    national,
    provincial,
    school,
    whitelist,
  };
}

export function formatAwardsResumeMarkdown(
  awardedItems: CompetitionItem[],
  participation: Record<string, ParticipationRecord>,
  todayIso: string,
): string {
  const counts = summarizeAwardCounts(awardedItems, participation);
  const lines: string[] = [
    '# 个人学科竞赛获奖履历',
    `> 导出日期：${todayIso} · 共 ${counts.total} 项获奖（国家级 ${counts.national} · 省级 ${counts.provincial} · 校级 ${counts.school} · 白名单命中 ${counts.whitelist}）`,
    '',
  ];

  const sorted = [...awardedItems].sort((a, b) => {
    const da = participation[a.id]?.awardDate || a.endDate || a.startDate || '';
    const db = participation[b.id]?.awardDate || b.endDate || b.startDate || '';
    return db.localeCompare(da);
  });

  sorted.forEach((item, idx) => {
    const rec = participation[item.id];
    const dateText = rec?.awardDate || item.endDate || item.startDate || `${item.year ?? ''}年`;
    const awardText = getAwardLabel(rec?.awardLevel);
    const categories = item.categories.map((c) => CATEGORY_MAP[c]?.shortLabel ?? c).join('/');
    const extra: string[] = [];
    if (item.inNationalWhitelist) extra.push('高教学会白名单');
    if (rec?.teamRole?.trim()) extra.push(`角色：${rec.teamRole.trim()}`);
    if (rec?.advisor?.trim()) extra.push(`指导教师：${rec.advisor.trim()}`);
    if (rec?.note?.trim()) extra.push(`备注：${rec.note.trim()}`);

    lines.push(
      `${idx + 1}. **${item.title}** — **${awardText}**（${dateText || '日期未填'}，${categories}）`,
    );
    if (extra.length > 0) {
      lines.push(`   - ${extra.join(' ｜ ')}`);
    }
  });

  return lines.join('\n') + '\n';
}

/**
 * Convert awarded items from Favorites/Participation tracking into importable
 * ManualAwardEntry drafts, skipping items already present on the Honors Wall.
 */
export function buildImportableTrackingAwards(
  competitions: CompetitionItem[],
  participation: Record<string, ParticipationRecord>,
  existingManualAwards: ManualAwardEntry[],
): Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>[] {
  const existingIds = new Set(
    existingManualAwards.map((m) => m.linkedCompetitionId).filter((x): x is string => Boolean(x)),
  );
  const existingTitles = new Set(existingManualAwards.map((m) => m.competitionTitle.trim()));

  const drafts: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>[] = [];

  for (const item of competitions) {
    const rec = participation[item.id];
    if (!rec || rec.stage !== 'awarded') continue;
    if (existingIds.has(item.id) || existingTitles.has(item.title.trim())) continue;

    const rawLevel = rec.awardLevel ?? '';
    let scope: ManualAwardScope;
    if (rawLevel.startsWith('national_')) {
      scope = 'national';
    } else if (rawLevel.startsWith('provincial_')) {
      scope = 'provincial';
    } else if (rawLevel.startsWith('school_')) {
      scope = 'school';
    } else if (item.sourceCategory === 'provincial' || item.tier === 'provincial') {
      scope = 'provincial';
    } else if (
      item.inNationalWhitelist ||
      item.tier === 'national_a_ref' ||
      item.tier === 'national_b_ref'
    ) {
      scope = 'national';
    } else {
      scope = 'school';
    }

    let awardLevel: AwardLevel;
    let awardLevelText = '';
    if (rawLevel === 'excellence' || rawLevel === 'other') {
      awardLevel = rawLevel;
    } else if (
      (rawLevel === 'national_1' || rawLevel === 'national_2' || rawLevel === 'national_3') &&
      scope === 'national'
    ) {
      awardLevel = rawLevel;
    } else if (
      (rawLevel === 'school_1' || rawLevel === 'school_2' || rawLevel === 'school_3') &&
      scope === 'school'
    ) {
      awardLevel = rawLevel;
    } else if (rawLevel === 'provincial_1' || rawLevel === 'provincial_2' || rawLevel === 'provincial_3') {
      awardLevel = rawLevel;
    } else {
      awardLevel = 'other';
      awardLevelText = '已获奖';
    }

    const awardDate = (rec.awardDate || item.endDate || item.startDate || '').trim();
    const year = /^\d{4}/.test(awardDate) ? Number(awardDate.slice(0, 4)) : item.year ?? null;

    drafts.push({
      scope,
      competitionTitle: item.title,
      projectName: '',
      awardLevel,
      awardLevelText,
      awardDate,
      year,
      teamRole: rec.teamRole?.trim() ?? '',
      advisorMasked: rec.advisor?.trim() ?? '',
      note: rec.note?.trim() ?? '',
      linkedCompetitionId: item.id,
    });
  }

  return drafts;
}
