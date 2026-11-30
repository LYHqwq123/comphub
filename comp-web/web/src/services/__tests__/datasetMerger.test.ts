import { describe, expect, it } from 'vitest';
import { MOCK_CATALOG, MOCK_COMPETITIONS, MOCK_META } from '../../mock/sampleData';
import { mergeCompHubDataset } from '../datasetMerger';

describe('datasetMerger', () => {
  it('merges school competitions and live provincial rows and refreshes dual matches and catalog links', () => {
    const schoolOnly = MOCK_COMPETITIONS.competitions.filter(
      (c) => c.sourceId === 'liaodong_school',
    );
    const merged = mergeCompHubDataset({
      schoolCompetitions: schoolOnly,
      provincialRows: [
        {
          id: 'provincial:live-huacan',
          title: '2026年辽宁省两岸新锐设计竞赛“华灿奖”',
          url: 'https://cxcy.upln.cn/match/details?comId=live-huacan',
          sourceId: 'liaoning_provincial',
          sourceName: '辽宁省大创竞赛平台',
          sourceCategory: 'provincial',
          organizer: '辽宁省教育厅',
          year: 2026,
          status: 'ongoing',
          registrationDeadline: null,
          registrationDeadlineRaw: null,
          startDate: '2026-11-20',
          endDate: '2026-12-10',
          scheduleText: '比赛时间：2026-11-20 至 2026-12-10',
        },
      ],
      schoolSourceMeta: MOCK_META.sources[0],
      provincialSourceMeta: {
        ...MOCK_META.sources[1],
        status: 'ok',
        degradedFromCache: false,
      },
      catalog: MOCK_CATALOG,
      announcements: {
        schemaVersion: '1.0',
        generatedAt: '2026-11-30T12:00:00+08:00',
        repo: 'LYHqwq123/comphub',
        items: [],
      },
      firstSeenMap: { 'provincial:live-huacan': '2026-11-21T08:00:00+08:00' },
      todayIso: '2026-11-30',
      generatedAt: '2026-11-30T22:00:00+08:00',
    });

    const prov = merged.competitions.competitions.find((c) => c.id === 'provincial:live-huacan');
    expect(prov).toBeDefined();
    expect(prov?.firstSeenAt).toBe('2026-11-21T08:00:00+08:00');
    expect(prov?.inNationalWhitelist).toBe(true);
    expect(prov?.catalogId).toBe('huacan');
    const huacanCatalog = merged.catalog.items.find((i) => i.id === 'huacan');
    expect(huacanCatalog?.matchedCompetitionIds).toContain('provincial:live-huacan');
    expect(merged.meta.counts.total).toBe(schoolOnly.length + 1);
  });
});
