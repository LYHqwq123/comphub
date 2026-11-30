import type { CompetitionItem, DualMatchItem } from '../types/contract';

const YEAR_GLOBAL = /20\d{2}/g;
const EDITION_RE = /第[0-9〇零一二三四五六七八九十百千万两]+届/g;

const SYNONYMS: [string, string][] = [
  ['互联网+', '中国国际大学生创新'],
  ['国创赛', '中国国际大学生创新'],
  ['三创赛', '电子商务创新创意创业'],
  ['数模', '数学建模'],
  ['电赛', '电子设计'],
];

const NOISE = [
  '关于举办',
  '关于开展',
  '普通高等学校',
  '校内选拔赛',
  '校内选拔',
  '辽东学院',
  '辽宁省',
  '实施方案',
  '大学生',
  '全国',
  '高校',
  '校赛',
  '省赛',
  '通知',
  '大赛',
  '竞赛',
];

export function normalizeDualTitle(rawTitle: string): string {
  let title = rawTitle.normalize('NFKC').toLowerCase();
  for (const [alias, canonical] of SYNONYMS) {
    title = title.replaceAll(alias, canonical);
  }
  title = title.replace(/20\d{2}年?/g, '').replace(EDITION_RE, '');
  for (const word of NOISE) {
    title = title.replaceAll(word, '');
  }
  return Array.from(title)
    .filter((ch) => /[\p{L}\p{N}]/u.test(ch))
    .join('');
}

function extractYears(row: CompetitionItem): Set<string> {
  const titleYears = row.title.normalize('NFKC').match(YEAR_GLOBAL);
  if (titleYears && titleYears.length > 0) {
    return new Set(titleYears);
  }
  if (row.year) {
    return new Set([String(row.year)]);
  }
  const years = new Set<string>();
  for (const key of ['startDate', 'endDate', 'registrationDeadline'] as const) {
    const val = row[key];
    if (val && val.length >= 4) years.add(val.slice(0, 4));
  }
  return years;
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) {
    if (!b.has(v)) return false;
  }
  return true;
}

function editSimilarity(a: string, b: string): number {
  const left = Array.from(a);
  const right = Array.from(b);
  let previous = Array.from({ length: right.length + 1 }, (_, i) => i);

  for (let i = 0; i < left.length; i++) {
    const current = [i + 1];
    for (let j = 0; j < right.length; j++) {
      current.push(
        Math.min(
          current[current.length - 1] + 1,
          previous[j + 1] + 1,
          previous[j] + (left[i] !== right[j] ? 1 : 0),
        ),
      );
    }
    previous = current;
  }
  return 1.0 - previous[previous.length - 1] / Math.max(left.length, right.length);
}

function scoreTitles(a: string, b: string): number {
  const charsA = Array.from(a);
  const charsB = Array.from(b);
  const [shorter, longer] =
    charsA.length <= charsB.length
      ? [charsA.length, charsB.length]
      : [charsB.length, charsA.length];
  if (shorter < 3) return 0.0;
  if (a === b) return 1.0;

  const containment = a.includes(b) || b.includes(a) ? 0.5 + (0.5 * shorter) / longer : 0.0;

  const leftBigrams = new Map<string, number>();
  for (let i = 0; i < charsA.length - 1; i++) {
    const bg = charsA[i] + charsA[i + 1];
    leftBigrams.set(bg, (leftBigrams.get(bg) ?? 0) + 1);
  }
  const rightBigrams = new Map<string, number>();
  for (let i = 0; i < charsB.length - 1; i++) {
    const bg = charsB[i] + charsB[i + 1];
    rightBigrams.set(bg, (rightBigrams.get(bg) ?? 0) + 1);
  }
  let overlap = 0;
  for (const [bg, count] of leftBigrams.entries()) {
    const other = rightBigrams.get(bg);
    if (other) overlap += Math.min(count, other);
  }
  const dice = (2 * overlap) / (charsA.length + charsB.length - 2);
  return Math.max(containment, 0.65 * dice + 0.35 * editSimilarity(a, b));
}

interface IndexedEntry {
  id: string;
  rawTitle: string;
  normalized: string;
  years: Set<string>;
}

function indexSource(competitions: CompetitionItem[], sourceId: string): IndexedEntry[] {
  const rows = competitions
    .filter((r) => r.sourceId === sourceId)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();
  const index: IndexedEntry[] = [];
  for (const row of rows) {
    if (!seenUrls.has(row.url) && !seenIds.has(row.id)) {
      seenUrls.add(row.url);
      seenIds.add(row.id);
      index.push({
        id: row.id,
        rawTitle: row.title,
        normalized: normalizeDualTitle(row.title),
        years: extractYears(row),
      });
    }
  }
  return index;
}

export function matchDualCompetitions(competitions: CompetitionItem[]): DualMatchItem[] {
  const schools = indexSource(competitions, 'liaodong_school');
  const provinces = indexSource(competitions, 'liaoning_provincial');
  const candidates: { score: number; schoolId: string; provinceId: string; provinceTitle: string }[] =
    [];

  for (const school of schools) {
    for (const province of provinces) {
      if (school.years.size > 0 && province.years.size > 0 && !sameSet(school.years, province.years)) {
        continue;
      }
      const score = scoreTitles(school.normalized, province.normalized);
      if (score >= 0.65) {
        candidates.push({
          score,
          schoolId: school.id,
          provinceId: province.id,
          provinceTitle: province.rawTitle,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.schoolId !== b.schoolId) return a.schoolId < b.schoolId ? -1 : 1;
    return a.provinceId < b.provinceId ? -1 : a.provinceId > b.provinceId ? 1 : 0;
  });

  const usedSchools = new Set<string>();
  const usedProvinces = new Set<string>();
  const matches: DualMatchItem[] = [];

  for (const cand of candidates) {
    if (usedSchools.has(cand.schoolId) || usedProvinces.has(cand.provinceId)) continue;
    usedSchools.add(cand.schoolId);
    usedProvinces.add(cand.provinceId);
    matches.push({
      id: `${cand.schoolId}__${cand.provinceId}`,
      displayTitle: cand.provinceTitle,
      schoolCompetitionId: cand.schoolId,
      provincialCompetitionId: cand.provinceId,
      score: cand.score,
    });
  }
  return matches;
}
