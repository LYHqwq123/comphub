import { describe, expect, it } from 'vitest';
import type { ManualAwardEntry } from '../../types/contract';
import {
  formatHonorsShareText,
  normalizeProvincialAwardLevel,
  parseProvincialSyncPayload,
  summarizeHonors,
} from '../provincialAwardSync';

describe('provincial award sync & 3-tier honors summary', () => {
  it('normalizes provincial award level names accurately', () => {
    expect(normalizeProvincialAwardLevel('一等奖')).toBe('provincial_1');
    expect(normalizeProvincialAwardLevel('省级特等奖')).toBe('provincial_1');
    expect(normalizeProvincialAwardLevel('二等奖')).toBe('provincial_2');
    expect(normalizeProvincialAwardLevel('三等奖')).toBe('provincial_3');
    expect(normalizeProvincialAwardLevel('优秀奖')).toBe('excellence');
    expect(normalizeProvincialAwardLevel('国家级一等奖')).toBe('national_1');
  });

  it('parses synced payload, masks certificates, and summarizes national+provincial+school honors', () => {
    const rawPayload = JSON.stringify({
      accountLabel: '王* (23****08)',
      yearsScanned: [2026, 2025],
      items: [
        {
          competitionId: 'c1',
          itemId: 'i1',
          year: 2026,
          competitionName: '2026年辽宁省两岸新锐设计竞赛“华灿奖”',
          projectName: '续物',
          trackName: '创意赛道',
          finishFlag: 1,
          winStatus: 1,
          sourceKind: 'match',
        },
        {
          competitionId: 'c2',
          itemId: 'i2',
          year: 2026,
          competitionName: '2026年辽宁省大学生物理实验竞赛',
          projectName: '动量守恒实验装置',
          trackName: '国际赛道',
          finishFlag: 1,
          winStatus: 0,
          sourceKind: 'match',
        },
      ],
      myProjects: {
        'c1:i1': {
          competitionId: 'c1',
          itemId: 'i1',
          status: 'CERTIFICATE_PENDING',
          competitionStatus: '获奖结果已公示',
          canDownload: false,
          awardLevelName: '三等奖',
          awardDate: '2026-11-22',
          certificateNo: 'LNHC202600012345',
        },
        'c2:i2': {
          competitionId: 'c2',
          itemId: 'i2',
          status: 'NOT_AWARDED',
          competitionStatus: '证书已发布',
          canDownload: false,
        },
      },
      certificates: [],
    });

    const store = parseProvincialSyncPayload(rawPayload);
    expect(store.accountLabel).toBe('王* (23****08)');
    expect(store.records).toHaveLength(2);
    expect(store.records[0].isAwarded).toBe(true);
    expect(store.records[0].awardLevel).toBe('provincial_3');
    expect(store.records[0].certificateNoMasked).toBe('LNHC****345');
    expect(store.records[0].certificateNoMasked).not.toContain('202600012');
    expect(store.records[1].isAwarded).toBe(false);

    const manualAwards: ManualAwardEntry[] = [
      {
        id: 'm1',
        scope: 'national',
        competitionTitle: '第十七届蓝桥杯全国总决赛',
        projectName: '算法个人赛',
        awardLevel: 'national_2',
        awardLevelText: '',
        awardDate: '2026-06-15',
        year: 2026,
        teamRole: '个人赛',
        advisorMasked: '陈*',
        note: 'Java B组',
        linkedCompetitionId: null,
        userUploaded: true,
        createdAt: '2026-11-30T10:00:00+08:00',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
      {
        id: 'm2',
        scope: 'school',
        competitionTitle: '辽东学院数学建模校赛',
        projectName: '校园路径规划',
        awardLevel: 'school_1',
        awardLevelText: '',
        awardDate: '2026-05-10',
        year: 2026,
        teamRole: '队长',
        advisorMasked: '李*',
        note: '',
        linkedCompetitionId: 'school:801',
        userUploaded: true,
        createdAt: '2026-11-30T10:00:00+08:00',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
    ];

    const summary = summarizeHonors(store.records, manualAwards);
    expect(summary).toMatchObject({
      totalAwards: 3,
      nationalCount: 1,
      provincialCount: 1,
      schoolCount: 1,
      provincialTotalEntries: 2,
      firstPrizeCount: 1,
      secondPrizeCount: 1,
      thirdPrizeCount: 1,
      national_2: 1,
      nationalOther: 0,
      provincial_3: 1,
      provincialOther: 0,
      school_1: 1,
      schoolOther: 0,
    });

    const shareAll = formatHonorsShareText({
      scope: 'all',
      displayName: store.accountLabel,
      provincialRecords: store.records,
      manualAwards,
      todayIso: '2026-12-01',
    });
    expect(shareAll).toContain('奖项分布：一等奖 1 · 二等奖 1 · 三等奖 1');
    expect(shareAll).toContain('[国赛] 第十七届蓝桥杯全国总决赛');
    expect(shareAll).toContain('[省赛] 2026年辽宁省两岸新锐设计竞赛“华灿奖”');
    expect(shareAll).toContain('[校赛] 辽东学院数学建模校赛');
    expect(shareAll).toContain('用户自己上传');
  });
});
