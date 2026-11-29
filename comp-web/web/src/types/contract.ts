export type CategoryId =
  | 'math_modeling'
  | 'electronics'
  | 'software_algo'
  | 'robotics_mech'
  | 'innovation_startup'
  | 'design_art'
  | 'business_lang'
  | 'other';

export type TierId =
  | 'national_a_ref'
  | 'national_b_ref'
  | 'provincial'
  | 'school'
  | 'unclassified';

export type StatusId = 'upcoming' | 'ongoing' | 'ended' | 'unknown';

export type SourceCategory = 'school' | 'provincial' | 'national' | 'custom';

export type SourceHealthStatus = 'ok' | 'partial' | 'fallback_cached' | 'error';

export interface SourceMeta {
  id: string;
  name: string;
  category: SourceCategory;
  homeUrl: string;
  status: SourceHealthStatus;
  count: number;
  fetchedAt: string;
  degradedFromCache: boolean;
  message: string;
}

export interface MetaDocument {
  schemaVersion: string;
  generatedAt: string;
  timezone: string;
  counts: {
    total: number;
    dualMatches: number;
    active: number;
    whitelistMatched: number;
  };
  sources: SourceMeta[];
}

export interface CompetitionItem {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  sourceName: string;
  sourceCategory: SourceCategory;
  organizer: string | null;
  year: number | null;
  status: StatusId;
  registrationDeadline: string | null;
  registrationDeadlineRaw: string | null;
  startDate: string | null;
  endDate: string | null;
  scheduleText: string | null;
  categories: CategoryId[];
  tier: TierId;
  inNationalWhitelist: boolean;
  catalogId: string | null;
  firstSeenAt: string;
}

export interface DualMatchItem {
  id: string;
  displayTitle: string;
  schoolCompetitionId: string;
  provincialCompetitionId: string;
  score: number;
}

export interface CompetitionsDocument {
  schemaVersion: string;
  generatedAt: string;
  competitions: CompetitionItem[];
  dualMatches: DualMatchItem[];
}

export interface CatalogItem {
  id: string;
  canonicalName: string;
  aliases: string[];
  categories: CategoryId[];
  inNationalWhitelist: boolean;
  referenceTier: 'national_a_ref' | 'national_b_ref';
  typicalSignupMonths: number[];
  typicalEventMonths: number[];
  officialUrl: string | null;
  matchedCompetitionIds: string[];
}

export interface CatalogDocument {
  schemaVersion: string;
  generatedAt: string;
  catalogVersion: string;
  disclaimer: string;
  items: CatalogItem[];
}

export interface CompHubDataset {
  meta: MetaDocument;
  competitions: CompetitionsDocument;
  catalog: CatalogDocument;
  isMockFallback: boolean;
  hasBackendIcs: boolean;
  fallbackReason?: string;
}

export interface CustomBookmark {
  id: string;
  name: string;
  url: string;
  category: CategoryId;
  note?: string;
  createdAt: string;
}

export type ActiveTab = 'overview' | 'calendar' | 'catalog' | 'my';

export type TierFilter = 'all' | 'whitelist' | TierId;

export type SourceFilter = 'all' | SourceCategory;

export type SortMode = 'smart' | 'deadline' | 'start' | 'newest';

export interface FilterState {
  query: string;
  category: 'all' | CategoryId;
  tier: TierFilter;
  source: SourceFilter;
  hideEnded: boolean;
  onlyNew: boolean;
  onlyFavorites: boolean;
  sort: SortMode;
}
