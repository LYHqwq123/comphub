import { AWARD_LEVEL_OPTIONS, CATEGORY_MAP } from '../constants/taxonomy';
import type { CompetitionItem, ParticipationRecord } from '../types/contract';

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
