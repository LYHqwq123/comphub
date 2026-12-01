import type { CatalogItem, CompetitionItem, DualMatchItem } from '../types/contract';

export interface CompetitionPreviewContext {
  previewItem: CompetitionItem;
  provincialItem: CompetitionItem | null;
  schoolItem: CompetitionItem | null;
  dualMatch: DualMatchItem | null;
  officialUrl: string | null;
  prioritizedHigherTier: boolean;
  displayTitle: string;
}

const STATUS_PRIORITY: Record<CompetitionItem['status'], number> = {
  ongoing: 0,
  upcoming: 1,
  unknown: 2,
  ended: 3,
};

function sortByFreshness(items: CompetitionItem[]): CompetitionItem[] {
  return [...items].sort((a, b) => {
    const sr = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (sr !== 0) return sr;
    const yr = (b.year ?? 0) - (a.year ?? 0);
    if (yr !== 0) return yr;
    return (b.endDate ?? b.startDate ?? '').localeCompare(a.endDate ?? a.startDate ?? '');
  });
}

function findOfficialUrl(
  catalogById: Map<string, CatalogItem>,
  ...items: (CompetitionItem | null | undefined)[]
): string | null {
  for (const item of items) {
    if (!item?.catalogId) continue;
    const cat = catalogById.get(item.catalogId);
    if (cat?.officialUrl) return cat.officialUrl;
  }
  return null;
}

/** Resolve preview context directly from a known DualMatchItem (always previews provincial). */
export function resolveDualMatchPreview(
  match: DualMatchItem,
  school: CompetitionItem,
  provincial: CompetitionItem,
  catalogById: Map<string, CatalogItem>,
): CompetitionPreviewContext {
  return {
    previewItem: provincial,
    provincialItem: provincial,
    schoolItem: school,
    dualMatch: match,
    officialUrl: findOfficialUrl(catalogById, provincial, school),
    prioritizedHigherTier: true,
    displayTitle: match.displayTitle || provincial.title,
  };
}

/**
 * Resolve preview context for any clicked competition card.
 * If a higher-tier provincial counterpart exists (via DualMatchItem or matching catalogId + year),
 * always preview the provincial competition instead of the school competition.
 */
export function resolveCompetitionPreview(
  item: CompetitionItem,
  allCompetitions: CompetitionItem[],
  allDualMatches: DualMatchItem[],
  competitionsById: Map<string, CompetitionItem>,
  catalogById: Map<string, CatalogItem>,
): CompetitionPreviewContext {
  // Priority 1: Paired DualMatch entry
  const directMatch = allDualMatches.find(
    (m) => m.schoolCompetitionId === item.id || m.provincialCompetitionId === item.id,
  );
  if (directMatch) {
    const school = competitionsById.get(directMatch.schoolCompetitionId);
    const provincial = competitionsById.get(directMatch.provincialCompetitionId);
    if (school && provincial) {
      return resolveDualMatchPreview(directMatch, school, provincial, catalogById);
    }
  }

  // Priority 2: Fallback match by catalogId + compatible year
  if (item.catalogId) {
    const sameCatalog = sortByFreshness(
      allCompetitions.filter(
        (c) =>
          c.id !== item.id &&
          c.catalogId === item.catalogId &&
          (!c.year || !item.year || c.year === item.year),
      ),
    );

    if (item.sourceCategory === 'school') {
      const provincial = sameCatalog.find((c) => c.sourceCategory === 'provincial');
      if (provincial) {
        return {
          previewItem: provincial,
          provincialItem: provincial,
          schoolItem: item,
          dualMatch: null,
          officialUrl: findOfficialUrl(catalogById, provincial, item),
          prioritizedHigherTier: true,
          displayTitle: provincial.title,
        };
      }
    } else if (item.sourceCategory === 'provincial') {
      const school = sameCatalog.find((c) => c.sourceCategory === 'school');
      if (school) {
        return {
          previewItem: item,
          provincialItem: item,
          schoolItem: school,
          dualMatch: null,
          officialUrl: findOfficialUrl(catalogById, item, school),
          prioritizedHigherTier: true,
          displayTitle: item.title,
        };
      }
    }
  }

  // Priority 3: Standalone item
  return {
    previewItem: item,
    provincialItem: item.sourceCategory === 'provincial' ? item : null,
    schoolItem: item.sourceCategory === 'school' ? item : null,
    dualMatch: null,
    officialUrl: findOfficialUrl(catalogById, item),
    prioritizedHigherTier: false,
    displayTitle: item.title,
  };
}

/** Resolve preview context for a Whitelist Catalog entry, preferring provincial over school. */
export function resolveCatalogPreview(
  catalogItem: CatalogItem,
  competitionsById: Map<string, CompetitionItem>,
  allDualMatches: DualMatchItem[],
  catalogById: Map<string, CatalogItem>,
): CompetitionPreviewContext | null {
  const matched = catalogItem.matchedCompetitionIds
    .map((id) => competitionsById.get(id))
    .filter((c): c is CompetitionItem => Boolean(c));
  if (matched.length === 0) return null;

  const sorted = sortByFreshness(matched);
  const provincialItem = sorted.find((c) => c.sourceCategory === 'provincial') ?? null;
  const schoolItem = sorted.find((c) => c.sourceCategory === 'school') ?? null;
  const previewItem = provincialItem ?? schoolItem ?? sorted[0];

  const dualMatch =
    provincialItem && schoolItem
      ? allDualMatches.find(
          (m) =>
            m.provincialCompetitionId === provincialItem.id &&
            m.schoolCompetitionId === schoolItem.id,
        ) ?? null
      : null;

  return {
    previewItem,
    provincialItem,
    schoolItem,
    dualMatch,
    officialUrl: catalogItem.officialUrl ?? findOfficialUrl(catalogById, previewItem),
    prioritizedHigherTier: Boolean(provincialItem && schoolItem),
    displayTitle: previewItem.title,
  };
}
