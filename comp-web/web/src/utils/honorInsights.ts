import type {
  AwardLevel,
  ManualAwardEntry,
  ManualAwardScope,
  ProvincialAwardRecord,
} from '../types/contract';

export type AwardTier = 1 | 2 | 3 | 0;

export function tierFromLevel(level: AwardLevel | '' | null | undefined): AwardTier {
  if (!level) return 0;
  const match = /_(1|2|3)$/.exec(level);
  if (!match) return 0;
  return Number(match[1]) as AwardTier;
}

export function tierFromText(text: string | null | undefined): AwardTier {
  if (!text) return 0;
  const clean = text.trim();
  if (!clean) return 0;
  if (/一等|特等|金奖/.test(clean)) return 1;
  if (/二等|银奖/.test(clean)) return 2;
  if (/三等|铜奖/.test(clean)) return 3;
  return 0;
}

export interface HonorItem {
  id: string;
  scope: ManualAwardScope;
  title: string;
  awardLabel: string;
  tier: AwardTier;
  year: number | null;
  date: string;
}

function parseYearFromDate(date: string | null | undefined): number | null {
  if (!date) return null;
  const match = /^(\d{4})/.exec(date.trim());
  return match ? Number(match[1]) : null;
}

export function collectHonorItems(
  manual: ManualAwardEntry[],
  legacyAwarded: ProvincialAwardRecord[],
  getLabel: (e: ManualAwardEntry) => string,
): HonorItem[] {
  const items: HonorItem[] = [];

  for (const entry of manual) {
    const tier = tierFromLevel(entry.awardLevel) || tierFromText(entry.awardLevelText);
    const year = entry.year ?? parseYearFromDate(entry.awardDate);
    items.push({
      id: entry.id,
      scope: entry.scope,
      title: entry.competitionTitle,
      awardLabel: getLabel(entry),
      tier,
      year,
      date: entry.awardDate || '',
    });
  }

  for (const record of legacyAwarded) {
    const tier = tierFromLevel(record.awardLevel) || tierFromText(record.awardLevelName);
    const year = record.year ?? parseYearFromDate(record.awardDate);
    items.push({
      id: record.id,
      scope: 'provincial',
      title: record.competitionName,
      awardLabel: record.awardLevelName || '已获奖',
      tier,
      year,
      date: record.awardDate || '',
    });
  }

  return items;
}

const SCOPE_WEIGHTS: Record<ManualAwardScope, number> = {
  national: 3,
  provincial: 2,
  school: 1,
};

function tierScore(tier: AwardTier): number {
  if (tier === 1) return 3;
  if (tier === 2) return 2;
  if (tier === 3) return 1;
  return 0;
}

function honorRankScore(item: HonorItem): number {
  return SCOPE_WEIGHTS[item.scope] * 10 + tierScore(item.tier);
}

function honorDateSortKey(item: HonorItem): string {
  if (item.date) return item.date;
  if (item.year !== null) return `${item.year}-00-00`;
  return '';
}

export function pickTopHonor(items: HonorItem[]): HonorItem | null {
  if (items.length === 0) return null;
  let best = items[0];
  let bestScore = honorRankScore(best);
  let bestDate = honorDateSortKey(best);

  for (let i = 1; i < items.length; i++) {
    const candidate = items[i];
    const score = honorRankScore(candidate);
    const dateKey = honorDateSortKey(candidate);
    if (score > bestScore || (score === bestScore && dateKey > bestDate)) {
      best = candidate;
      bestScore = score;
      bestDate = dateKey;
    }
  }

  return best;
}

export function countByYear(
  items: HonorItem[],
  maxYears = 6,
): { year: number; count: number }[] {
  if (maxYears <= 0) return [];
  const map = new Map<number, number>();
  for (const item of items) {
    if (item.year === null || !Number.isFinite(item.year)) continue;
    map.set(item.year, (map.get(item.year) ?? 0) + 1);
  }
  const sorted = Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, count]) => ({ year, count }));
  return sorted.slice(-maxYears);
}
