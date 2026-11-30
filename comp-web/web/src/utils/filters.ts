import type { CatalogItem, CategoryId, CompetitionItem, FilterState } from '../types/contract';
import { CATEGORY_MAP, TIER_MAP } from '../constants/taxonomy';
import { daysUntil } from './dates';

export const DEFAULT_FILTERS: FilterState = {
  query: '',
  category: 'all',
  tier: 'all',
  source: 'all',
  hideEnded: false,
  onlyNew: false,
  onlyFavorites: false,
  onlyMyCategories: false,
  sort: 'smart',
};

export function sanitizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\s\u0000-\u001f]/.test(trimmed)) return null;
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function matchesCompetitionFilters(
  item: CompetitionItem,
  filters: FilterState,
  newIds: Set<string>,
  favoriteIds: Set<string>,
  catalogById: Map<string, CatalogItem>,
  focusCategories: CategoryId[] = [],
): boolean {
  if (filters.onlyMyCategories && focusCategories.length > 0) {
    if (!item.categories.some((c) => focusCategories.includes(c))) {
      return false;
    }
  }

  if (filters.category !== 'all' && !item.categories.includes(filters.category)) {
    return false;
  }

  if (filters.tier === 'whitelist') {
    if (!item.inNationalWhitelist) return false;
  } else if (filters.tier !== 'all' && item.tier !== filters.tier) {
    return false;
  }

  if (filters.source !== 'all' && item.sourceCategory !== filters.source) {
    return false;
  }

  if (filters.hideEnded && item.status === 'ended') {
    return false;
  }

  if (filters.onlyNew && !newIds.has(item.id)) {
    return false;
  }

  if (filters.onlyFavorites && !favoriteIds.has(item.id)) {
    return false;
  }

  const q = filters.query.trim().toLowerCase();
  if (q) {
    const catalog = item.catalogId ? catalogById.get(item.catalogId) : undefined;
    const haystack = [
      item.title,
      item.organizer ?? '',
      item.sourceName,
      TIER_MAP[item.tier]?.label ?? '',
      ...item.categories.map((c) => `${CATEGORY_MAP[c]?.label ?? ''} ${CATEGORY_MAP[c]?.shortLabel ?? ''}`),
      ...(catalog ? [catalog.canonicalName, ...catalog.aliases] : []),
    ]
      .join(' ')
      .toLowerCase();

    const tokens = q.split(/\s+/).filter(Boolean);
    if (!tokens.every((token) => haystack.includes(token))) {
      return false;
    }
  }

  return true;
}

export function sortCompetitions(
  items: CompetitionItem[],
  sortMode: FilterState['sort'],
  todayIso: string,
): CompetitionItem[] {
  const copy = [...items];

  const statusRank = (status: CompetitionItem['status']): number => {
    switch (status) {
      case 'ongoing':
        return 0;
      case 'upcoming':
        return 1;
      case 'unknown':
        return 2;
      case 'ended':
        return 3;
    }
  };

  const deadlineScore = (item: CompetitionItem): number => {
    const d = daysUntil(item.registrationDeadline, todayIso);
    if (d !== null && d >= 0) return d;
    return 10_000;
  };

  const startScore = (item: CompetitionItem): number => {
    const d = daysUntil(item.startDate ?? item.endDate, todayIso);
    if (d !== null && d >= 0) return d;
    if (d !== null) return 20_000 - d;
    return 50_000;
  };

  copy.sort((a, b) => {
    if (sortMode === 'newest') {
      const seenCmp = b.firstSeenAt.localeCompare(a.firstSeenAt);
      if (seenCmp !== 0) return seenCmp;
    }

    if (sortMode === 'deadline') {
      const dlCmp = deadlineScore(a) - deadlineScore(b);
      if (dlCmp !== 0) return dlCmp;
    }

    if (sortMode === 'start') {
      const stCmp = startScore(a) - startScore(b);
      if (stCmp !== 0) return stCmp;
    }

    const sr = statusRank(a.status) - statusRank(b.status);
    if (sr !== 0) return sr;

    if (a.status !== 'ended') {
      const dlCmp = deadlineScore(a) - deadlineScore(b);
      if (dlCmp !== 0) return dlCmp;
      const stCmp = startScore(a) - startScore(b);
      if (stCmp !== 0) return stCmp;
    } else {
      const endA = a.endDate ?? a.startDate ?? '';
      const endB = b.endDate ?? b.startDate ?? '';
      const endCmp = endB.localeCompare(endA);
      if (endCmp !== 0) return endCmp;
    }

    if (a.inNationalWhitelist !== b.inNationalWhitelist) {
      return a.inNationalWhitelist ? -1 : 1;
    }
    return b.firstSeenAt.localeCompare(a.firstSeenAt);
  });

  return copy;
}
