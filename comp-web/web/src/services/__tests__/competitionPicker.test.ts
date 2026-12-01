import { describe, expect, it } from 'vitest';
import { MOCK_CATALOG, MOCK_COMPETITIONS } from '../../mock/sampleData';
import {
  buildNationalPickerOptions,
  buildSchoolPickerOptions,
  filterPickerOptions,
} from '../../utils/competitionPicker';

describe('competitionPicker options and search matching', () => {
  it('builds national options from catalogItems and falls back to MOCK_CATALOG when empty', () => {
    const fromMock = buildNationalPickerOptions(MOCK_CATALOG.items);
    expect(fromMock.length).toBe(MOCK_CATALOG.items.length);
    expect(fromMock.some((o) => o.title.includes('蓝桥杯'))).toBe(true);

    const fallback = buildNationalPickerOptions([]);
    expect(fallback.length).toBe(MOCK_CATALOG.items.length);
    expect(fallback.some((o) => o.title === '全国大学生数学建模竞赛')).toBe(true);
  });

  it('matches national competitions by canonical name, alias, and category', () => {
    const options = buildNationalPickerOptions(MOCK_CATALOG.items);

    const lanqiao = filterPickerOptions(options, '蓝桥杯');
    expect(lanqiao.length).toBeGreaterThanOrEqual(1);
    expect(lanqiao[0].title).toContain('蓝桥杯');

    const internetPlus = filterPickerOptions(options, '互联网+');
    expect(internetPlus.some((o) => o.title.includes('创新大赛'))).toBe(true);

    const bigChallenge = filterPickerOptions(options, '大挑');
    expect(bigChallenge.some((o) => o.title.includes('挑战杯'))).toBe(true);

    const modeling = filterPickerOptions(options, '数模');
    expect(modeling.some((o) => o.id === 'cumcm')).toBe(true);
  });

  it('filters school competitions to liaodong_school, deduplicates titles, and sorts newest first', () => {
    const sample = [
      ...MOCK_COMPETITIONS.competitions,
      {
        ...MOCK_COMPETITIONS.competitions[0],
        id: 'school:old-duplicate',
        title: '第十八届蓝桥杯全国软件和信息技术专业人才大赛',
        year: 2024,
      },
      {
        ...MOCK_COMPETITIONS.competitions[0],
        id: 'school:newer-contest',
        title: '2027年辽东学院校内选拔赛',
        year: 2027,
      },
    ];

    const schoolOpts = buildSchoolPickerOptions(sample);
    const dupCount = schoolOpts.filter(
      (o) => o.title === '第十八届蓝桥杯全国软件和信息技术专业人才大赛',
    ).length;
    expect(dupCount).toBe(1);
    expect(schoolOpts.every((o) => o.id.startsWith('school:'))).toBe(true);
    expect(schoolOpts[0].title).toBe('2027年辽东学院校内选拔赛');
  });
});
