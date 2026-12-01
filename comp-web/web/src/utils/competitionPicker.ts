import { CATEGORY_MAP } from '../constants/taxonomy';
import { MOCK_CATALOG } from '../mock/sampleData';
import type { CatalogItem, CompetitionItem } from '../types/contract';

export interface PickerOption {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'gold' | 'indigo' | 'teal';
  searchText: string;
}

export const POPULAR_NATIONAL_IDS = [
  'innovation',
  'cisc',
  'lanqiao',
  'cumcm',
  'nuedc',
  'challenge_academic',
  'challenge_business',
  'challenge_cup',
] as const;

/** Build picker options for national competitions from catalog items (falling back to bundled catalog). */
export function buildNationalPickerOptions(catalogItems: CatalogItem[]): PickerOption[] {
  const source = catalogItems.length > 0 ? catalogItems : MOCK_CATALOG.items;
  return source.map((item) => {
    const categoryText = item.categories
      .map((c) => `${CATEGORY_MAP[c]?.label ?? ''} ${CATEGORY_MAP[c]?.shortLabel ?? ''}`)
      .join(' ');
    return {
      id: item.id,
      title: item.canonicalName,
      subtitle: item.aliases.length > 0 ? item.aliases.slice(0, 3).join(' / ') : undefined,
      badge: item.referenceTier === 'national_a_ref' ? 'A类参考' : 'B类参考',
      badgeTone: item.referenceTier === 'national_a_ref' ? 'gold' : 'indigo',
      searchText: [item.canonicalName, ...item.aliases, categoryText].join(' ').toLowerCase(),
    };
  });
}

/** Build deduplicated picker options for school competitions sorted newest-first. */
export function buildSchoolPickerOptions(competitions: CompetitionItem[]): PickerOption[] {
  return buildLocalPickerOptions(competitions, 'liaodong_school', '校赛');
}

/** Provincial honors can link to a known competition or keep a custom title. */
export function buildProvincialPickerOptions(competitions: CompetitionItem[]): PickerOption[] {
  return buildLocalPickerOptions(competitions, 'liaoning_provincial', '省赛');
}

function buildLocalPickerOptions(
  competitions: CompetitionItem[],
  sourceId: string,
  fallbackBadge: string,
): PickerOption[] {
  const dedup = new Map<string, CompetitionItem>();
  const sorted = [...competitions]
    .filter((c) => c.sourceId === sourceId)
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0));

  for (const comp of sorted) {
    const title = comp.title.trim();
    if (!title || dedup.has(title)) continue;
    dedup.set(title, comp);
  }

  return Array.from(dedup.values()).map((comp) => {
    const title = comp.title.trim();
    const categoryText = comp.categories
      .map((c) => `${CATEGORY_MAP[c]?.label ?? ''} ${CATEGORY_MAP[c]?.shortLabel ?? ''}`)
      .join(' ');
    return {
      id: comp.id,
      title,
      subtitle: comp.organizer ?? undefined,
      badge: comp.year ? `${comp.year}` : fallbackBadge,
      badgeTone: 'teal',
      searchText: [title, comp.organizer ?? '', categoryText].join(' ').toLowerCase(),
    };
  });
}

/** Filter picker options by space-separated tokens, prioritizing exact and prefix title matches. */
export function filterPickerOptions(options: PickerOption[], query: string): PickerOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  const tokens = q.split(/\s+/).filter(Boolean);
  const matched = options.filter((opt) => tokens.every((t) => opt.searchText.includes(t)));

  return matched.sort((a, b) => {
    const at = a.title.toLowerCase();
    const bt = b.title.toLowerCase();
    const aExact = at === q ? 0 : at.startsWith(q) ? 1 : at.includes(q) ? 2 : 3;
    const bExact = bt === q ? 0 : bt.startsWith(q) ? 1 : bt.includes(q) ? 2 : 3;
    return aExact - bExact;
  });
}
