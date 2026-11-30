import { describe, expect, it } from 'vitest';
import type { CompetitionItem } from '../../types/contract';
import { matchDualCompetitions } from '../dualMatcher';

function makeComp(overrides: Partial<CompetitionItem>): CompetitionItem {
  return {
    id: 'school:1',
    title: '2026年示例竞赛',
    url: 'https://sc.liaodongu.edu.cn/comp/front/comp/info?id=1',
    sourceId: 'liaodong_school',
    sourceName: '辽东学院校赛',
    sourceCategory: 'school',
    organizer: null,
    year: 2026,
    status: 'ongoing',
    registrationDeadline: null,
    registrationDeadlineRaw: null,
    startDate: null,
    endDate: null,
    scheduleText: null,
    categories: ['other'],
    tier: 'school',
    inNationalWhitelist: false,
    catalogId: null,
    firstSeenAt: '2026-11-15T08:00:00+08:00',
    ...overrides,
  };
}

describe('dualMatcher', () => {
  it('pairs matching school and provincial notices one-to-one with same year', () => {
    const items: CompetitionItem[] = [
      makeComp({
        id: 'school:957',
        title: '关于组织参加第十一届两岸新锐设计竞赛“华灿奖”校内选拔赛的通知',
        url: 'https://sc.liaodongu.edu.cn/comp/front/comp/info?id=957',
        year: 2026,
      }),
      makeComp({
        id: 'provincial:fa8ad',
        title: '2026年辽宁省两岸新锐设计竞赛“华灿奖”',
        url: 'https://cxcy.upln.cn/match/details?comId=fa8ad',
        sourceId: 'liaoning_provincial',
        sourceName: '辽宁省大创竞赛平台',
        sourceCategory: 'provincial',
        year: 2026,
      }),
      makeComp({
        id: 'provincial:old-2025',
        title: '2025年辽宁省两岸新锐设计竞赛“华灿奖”',
        url: 'https://cxcy.upln.cn/match/details?comId=old2025',
        sourceId: 'liaoning_provincial',
        sourceName: '辽宁省大创竞赛平台',
        sourceCategory: 'provincial',
        year: 2025,
      }),
    ];

    const matches = matchDualCompetitions(items);
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe('school:957__provincial:fa8ad');
    expect(matches[0].score).toBeGreaterThanOrEqual(0.65);
  });
});
