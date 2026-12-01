import { describe, expect, it } from 'vitest';
import { MOCK_CATALOG, MOCK_COMPETITIONS } from '../../mock/sampleData';
import type { CatalogItem, CompetitionItem, DualMatchItem } from '../../types/contract';
import {
  resolveCatalogPreview,
  resolveCompetitionPreview,
} from '../../utils/competitionPreview';

describe('competitionPreview higher-tier priority resolution', () => {
  const competitions = MOCK_COMPETITIONS.competitions;
  const dualMatches = MOCK_COMPETITIONS.dualMatches;
  const byId = new Map(competitions.map((c) => [c.id, c]));
  const catalogById = new Map(MOCK_CATALOG.items.map((c) => [c.id, c]));

  it('previews the provincial item when clicking a paired school competition', () => {
    const schoolItem = byId.get('school:957')!;
    const provItem = byId.get('provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1')!;

    const ctx = resolveCompetitionPreview(schoolItem, competitions, dualMatches, byId, catalogById);
    expect(ctx.previewItem.id).toBe(provItem.id);
    expect(ctx.provincialItem?.id).toBe(provItem.id);
    expect(ctx.schoolItem?.id).toBe(schoolItem.id);
    expect(ctx.prioritizedHigherTier).toBe(true);
  });

  it('previews the provincial item and retains both links when clicking a paired provincial competition', () => {
    const schoolItem = byId.get('school:957')!;
    const provItem = byId.get('provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1')!;

    const ctx = resolveCompetitionPreview(provItem, competitions, dualMatches, byId, catalogById);
    expect(ctx.previewItem.id).toBe(provItem.id);
    expect(ctx.provincialItem?.id).toBe(provItem.id);
    expect(ctx.schoolItem?.id).toBe(schoolItem.id);
    expect(ctx.prioritizedHigherTier).toBe(true);
  });

  it('previews standalone school item when no provincial counterpart exists', () => {
    const standaloneSchool: CompetitionItem = {
      ...byId.get('school:956')!,
      id: 'school:standalone-1',
      catalogId: null,
    };
    const localMap = new Map(byId);
    localMap.set(standaloneSchool.id, standaloneSchool);

    const ctx = resolveCompetitionPreview(
      standaloneSchool,
      [...competitions, standaloneSchool],
      dualMatches,
      localMap,
      catalogById,
    );
    expect(ctx.previewItem.id).toBe(standaloneSchool.id);
    expect(ctx.provincialItem).toBeNull();
    expect(ctx.schoolItem?.id).toBe(standaloneSchool.id);
    expect(ctx.prioritizedHigherTier).toBe(false);
  });

  it('prioritizes provincial counterpart via catalogId and year even without DualMatchItem', () => {
    const schoolOnly: CompetitionItem = {
      ...byId.get('school:956')!,
      id: 'school:cumcm-2026',
      title: '全国大学生数学建模竞赛校内选拔',
      catalogId: 'cumcm',
      year: 2026,
      sourceCategory: 'school',
    };
    const provOnly: CompetitionItem = {
      ...byId.get('provincial:178860d2256a6b34d3f2b4b5b9a9b2bd')!,
      id: 'provincial:cumcm-2026',
      title: '2026年辽宁省大学生数学建模竞赛',
      catalogId: 'cumcm',
      year: 2026,
      sourceCategory: 'provincial',
    };
    const allComps = [schoolOnly, provOnly];
    const map = new Map(allComps.map((c) => [c.id, c]));

    const ctx = resolveCompetitionPreview(schoolOnly, allComps, [], map, catalogById);
    expect(ctx.previewItem.id).toBe(provOnly.id);
    expect(ctx.provincialItem?.id).toBe(provOnly.id);
    expect(ctx.schoolItem?.id).toBe(schoolOnly.id);
    expect(ctx.prioritizedHigherTier).toBe(true);
  });

  it('resolves catalog preview to provincial over school, or school when only school is matched', () => {
    const catBoth: CatalogItem = {
      ...MOCK_CATALOG.items[0],
      matchedCompetitionIds: [
        'school:957',
        'provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1',
      ],
    };
    const bothCtx = resolveCatalogPreview(catBoth, byId, dualMatches, catalogById);
    expect(bothCtx?.previewItem.id).toBe('provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1');
    expect(bothCtx?.schoolItem?.id).toBe('school:957');
    expect(bothCtx?.prioritizedHigherTier).toBe(true);

    const catSchoolOnly: CatalogItem = {
      ...MOCK_CATALOG.items[0],
      matchedCompetitionIds: ['school:956'],
    };
    const schoolCtx = resolveCatalogPreview(
      catSchoolOnly,
      byId,
      [] as DualMatchItem[],
      catalogById,
    );
    expect(schoolCtx?.previewItem.id).toBe('school:956');
    expect(schoolCtx?.provincialItem).toBeNull();
    expect(schoolCtx?.schoolItem?.id).toBe('school:956');
    expect(schoolCtx?.prioritizedHigherTier).toBe(false);
  });
});
