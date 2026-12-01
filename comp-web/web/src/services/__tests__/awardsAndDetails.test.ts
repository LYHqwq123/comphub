import { describe, expect, it } from 'vitest';
import { AWARD_LEVEL_OPTIONS, MAJOR_PRESETS } from '../../constants/taxonomy';
import type { CompetitionItem, ManualAwardEntry, ParticipationRecord } from '../../types/contract';
import {
  buildImportableTrackingAwards,
  formatAwardsResumeMarkdown,
  summarizeAwardCounts,
} from '../../utils/awards';
import { extractParagraphsFromHtml } from '../aiSummarizer';

function makeItem(id: string, title: string, inNationalWhitelist: boolean): CompetitionItem {
  return {
    id,
    title,
    url: 'https://sc.liaodongu.edu.cn/comp/front/comp/info?id=1',
    sourceId: 'liaodong_school',
    sourceName: '辽东学院校赛',
    sourceCategory: 'school',
    organizer: '辽东学院',
    year: 2026,
    status: 'ended',
    registrationDeadline: null,
    registrationDeadlineRaw: null,
    startDate: '2026-05-01',
    endDate: '2026-06-01',
    scheduleText: null,
    categories: ['software_algo'],
    tier: inNationalWhitelist ? 'national_b_ref' : 'school',
    inNationalWhitelist,
    catalogId: inNationalWhitelist ? 'lanqiao' : null,
    firstSeenAt: '2026-05-01T08:00:00+08:00',
  };
}

describe('awards resume, detail extractor, and major presets', () => {
  it('summarizes awarded counts and formats Markdown resume cleanly', () => {
    const items = [
      makeItem('school:1', '第十七届蓝桥杯软件赛', true),
      makeItem('school:2', '校内程序设计竞赛', false),
    ];
    const participation: Record<string, ParticipationRecord> = {
      'school:1': {
        stage: 'awarded',
        schoolRegistered: true,
        provincialRegistered: true,
        note: 'Java B组',
        awardLevel: 'provincial_1',
        awardDate: '2026-05-20',
        teamRole: '个人赛',
        advisor: '王老师',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
      'school:2': {
        stage: 'awarded',
        schoolRegistered: true,
        provincialRegistered: false,
        note: '',
        awardLevel: 'school_2',
        awardDate: '2026-04-10',
        teamRole: '队长',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
    };

    const counts = summarizeAwardCounts(items, participation);
    expect(counts).toEqual({ total: 2, national: 0, provincial: 1, school: 1, whitelist: 1 });

    const md = formatAwardsResumeMarkdown(items, participation, '2026-11-30');
    expect(md).toContain('第十七届蓝桥杯软件赛');
    expect(md).toContain('省级一等奖');
    expect(md).toContain('高教学会白名单');
    expect(md).toContain('指导教师：王老师');
  });

  it('provides valid major presets and award options', () => {
    expect(MAJOR_PRESETS.length).toBeGreaterThanOrEqual(5);
    for (const preset of MAJOR_PRESETS) {
      expect(preset.categories.length).toBeGreaterThan(0);
    }
    expect(AWARD_LEVEL_OPTIONS.some((a) => a.id === 'national_1')).toBe(true);
  });

  it('extracts paragraphs without crashing in non-DOM environment', () => {
    const paragraphs = extractParagraphsFromHtml('<p>一、报名时间</p><script>x()</script><p>即日起至12月5日。</p>');
    expect(paragraphs.join(' ')).toContain('报名时间');
    expect(paragraphs.join(' ')).not.toContain('x()');
  });

  it('builds importable honors drafts from awarded tracking items and skips duplicates', () => {
    const items = [
      makeItem('school:1', '第十七届蓝桥杯软件赛', true),
      makeItem('school:2', '校内程序设计竞赛', false),
      makeItem('school:3', '未获奖竞赛', false),
      makeItem('school:4', '全国大学生数学建模竞赛', true),
    ];
    const participation: Record<string, ParticipationRecord> = {
      'school:1': {
        stage: 'awarded',
        schoolRegistered: true,
        provincialRegistered: true,
        note: 'Java B组',
        awardLevel: 'provincial_1',
        awardDate: '2026-05-20',
        teamRole: '个人赛',
        advisor: '王老师',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
      'school:2': {
        stage: 'awarded',
        schoolRegistered: true,
        provincialRegistered: false,
        note: '',
        awardLevel: 'school_2',
        awardDate: '2026-04-10',
        teamRole: '队长',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
      'school:3': {
        stage: 'registered',
        schoolRegistered: true,
        provincialRegistered: false,
        note: '',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
      'school:4': {
        stage: 'awarded',
        schoolRegistered: true,
        provincialRegistered: false,
        note: '',
        awardLevel: 'national_2',
        awardDate: '2026-11-01',
        teamRole: '队员',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
    };
    const existing: ManualAwardEntry[] = [
      {
        id: 'manual_school_1',
        scope: 'school',
        competitionTitle: '校内程序设计竞赛',
        projectName: '',
        awardLevel: 'school_2',
        awardLevelText: '',
        awardDate: '2026-04-10',
        year: 2026,
        teamRole: '队长',
        advisorMasked: '',
        note: '',
        linkedCompetitionId: 'school:2',
        userUploaded: true,
        createdAt: '2026-11-30T10:00:00+08:00',
        updatedAt: '2026-11-30T10:00:00+08:00',
      },
    ];

    const drafts = buildImportableTrackingAwards(items, participation, existing);
    expect(drafts).toHaveLength(2);
    expect(drafts[0]).toMatchObject({
      scope: 'provincial',
      competitionTitle: '第十七届蓝桥杯软件赛',
      awardLevel: 'provincial_1',
      awardLevelText: '',
      awardDate: '2026-05-20',
      year: 2026,
      linkedCompetitionId: 'school:1',
    });
    expect(drafts[1]).toMatchObject({
      scope: 'national',
      competitionTitle: '全国大学生数学建模竞赛',
      awardLevel: 'national_2',
      awardLevelText: '',
      awardDate: '2026-11-01',
      year: 2026,
      linkedCompetitionId: 'school:4',
    });
  });
});
