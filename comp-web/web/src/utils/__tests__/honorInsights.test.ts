import { describe, expect, it } from 'vitest';
import type { ManualAwardEntry, ProvincialAwardRecord } from '../../types/contract';
import {
  collectHonorItems,
  countByYear,
  pickTopHonor,
  tierFromLevel,
  tierFromText,
  type HonorItem,
} from '../honorInsights';

describe('honorInsights', () => {
  it('derives award tiers from AwardLevel codes', () => {
    expect(tierFromLevel('national_1')).toBe(1);
    expect(tierFromLevel('national_2')).toBe(2);
    expect(tierFromLevel('school_3')).toBe(3);
    expect(tierFromLevel('other')).toBe(0);
    expect(tierFromLevel('excellence')).toBe(0);
    expect(tierFromLevel('')).toBe(0);
    expect(tierFromLevel(null)).toBe(0);
  });

  it('derives award tiers from Chinese award labels', () => {
    expect(tierFromText('省级一等奖')).toBe(1);
    expect(tierFromText('全国特等奖')).toBe(1);
    expect(tierFromText('国赛金奖')).toBe(1);
    expect(tierFromText('省级二等奖')).toBe(2);
    expect(tierFromText('银奖')).toBe(2);
    expect(tierFromText('三等奖')).toBe(3);
    expect(tierFromText('铜奖')).toBe(3);
    expect(tierFromText('优秀奖')).toBe(0);
    expect(tierFromText('')).toBe(0);
  });

  it('picks top honor by scope weight first, then tier, then latest date', () => {
    expect(pickTopHonor([])).toBeNull();

    const items: HonorItem[] = [
      {
        id: 'p1',
        scope: 'provincial',
        title: '省级数学建模',
        awardLabel: '省级一等奖',
        tier: 1,
        year: 2026,
        date: '2026-10-01',
      },
      {
        id: 'n3',
        scope: 'national',
        title: '蓝桥杯全国总决赛',
        awardLabel: '国家级三等奖',
        tier: 3,
        year: 2025,
        date: '2025-06-10',
      },
    ];
    expect(pickTopHonor(items)?.id).toBe('n3');

    const tied: HonorItem[] = [
      {
        id: 'old',
        scope: 'national',
        title: '旧国一',
        awardLabel: '国家级一等奖',
        tier: 1,
        year: 2024,
        date: '2024-08-01',
      },
      {
        id: 'new',
        scope: 'national',
        title: '新国一',
        awardLabel: '国家级一等奖',
        tier: 1,
        year: 2026,
        date: '2026-06-15',
      },
    ];
    expect(pickTopHonor(tied)?.id).toBe('new');
  });

  it('counts honors by year ascending, ignoring null years and truncating to latest maxYears', () => {
    const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2026, null];
    const items: HonorItem[] = years.map((year, idx) => ({
      id: `i-${idx}`,
      scope: 'school',
      title: `竞赛 ${idx}`,
      awardLabel: '校级一等奖',
      tier: 1,
      year,
      date: year ? `${year}-05-01` : '',
    }));

    expect(countByYear(items, 6)).toEqual([
      { year: 2021, count: 1 },
      { year: 2022, count: 1 },
      { year: 2023, count: 1 },
      { year: 2024, count: 1 },
      { year: 2025, count: 1 },
      { year: 2026, count: 2 },
    ]);
  });

  it('collects both manual and legacy provincial honors', () => {
    const manual: ManualAwardEntry[] = [
      {
        id: 'm1',
        scope: 'national',
        competitionTitle: '蓝桥杯',
        projectName: '',
        awardLevel: 'other',
        awardLevelText: '国赛金奖',
        awardDate: '2026-06-01',
        year: null,
        teamRole: '',
        advisorMasked: '',
        note: '',
        linkedCompetitionId: null,
        userUploaded: true,
        createdAt: '2026-06-01T00:00:00Z',
        updatedAt: '2026-06-01T00:00:00Z',
      },
    ];
    const legacy: ProvincialAwardRecord[] = [
      {
        id: 'l1',
        competitionId: 'c1',
        itemId: 'i1',
        year: 2025,
        competitionName: '辽宁省挑战杯',
        projectName: '示例项目',
        trackName: null,
        awardLevelName: '二等奖',
        awardLevel: '',
        awardDate: '2025-11-12',
        certificateNoMasked: null,
        isAwarded: true,
        statusCode: 'CERTIFICATE_PUBLISHED',
        statusText: '已获奖',
        competitionStatus: null,
        canDownload: false,
        sourceKind: 'match',
        syncedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const collected = collectHonorItems(manual, legacy, (e) => e.awardLevelText || '获奖');
    expect(collected).toHaveLength(2);
    expect(collected[0]).toMatchObject({ id: 'm1', scope: 'national', tier: 1, year: 2026 });
    expect(collected[1]).toMatchObject({ id: 'l1', scope: 'provincial', tier: 2, year: 2025 });
  });
});
