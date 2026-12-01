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

export type AnnouncementLevel = 'info' | 'important' | 'update';

export interface AnnouncementItem {
  id: string;
  number: number | null;
  title: string;
  summary: string;
  body: string;
  level: AnnouncementLevel;
  pinned: boolean;
  linkUrl: string | null;
  linkLabel: string | null;
  issueUrl: string | null;
  publishedAt: string;
  updatedAt: string;
}

export interface AnnouncementsDocument {
  schemaVersion: string;
  generatedAt: string;
  repo: string;
  items: AnnouncementItem[];
}

export interface CompHubDataset {
  meta: MetaDocument;
  competitions: CompetitionsDocument;
  catalog: CatalogDocument;
  announcements: AnnouncementsDocument;
  dataMode: 'web' | 'native';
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
  registrationDeadline?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  createdAt: string;
}

export type ParticipationStage =
  | 'interested'
  | 'preparing'
  | 'registered'
  | 'submitted'
  | 'awarded';

export type AwardLevel =
  | 'national_1'
  | 'national_2'
  | 'national_3'
  | 'provincial_1'
  | 'provincial_2'
  | 'provincial_3'
  | 'school_1'
  | 'school_2'
  | 'school_3'
  | 'excellence'
  | 'other';

export interface ParticipationRecord {
  stage: ParticipationStage;
  schoolRegistered: boolean;
  provincialRegistered: boolean;
  note: string;
  awardLevel?: AwardLevel | '';
  awardDate?: string;
  teamRole?: string;
  advisor?: string;
  updatedAt: string;
}

export type AiProviderPresetId =
  | 'deepseek'
  | 'siliconflow'
  | 'qwen'
  | 'zhipu'
  | 'kimi'
  | 'openai'
  | 'custom';

export interface AiConfig {
  presetId: AiProviderPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}

export interface AiSummaryEntry {
  key: string;
  title: string;
  summaryMarkdown: string;
  model: string;
  createdAt: string;
  sourceExcerptLength: number;
}

export interface ReminderConfig {
  enabled: boolean;
  leadDays: number[];
  notifyHour: number;
}

export interface RemoteSourceConfig {
  primaryBaseUrl: string;
  mirrorBaseUrl: string;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  notes: string;
  apkDownloadUrl: string | null;
  releasePageUrl: string;
  publishedAt: string | null;
}

export type ProvincialAwardStatusCode =
  | 'CERTIFICATE_PUBLISHED'
  | 'CERTIFICATE_PENDING'
  | 'AWARDED_LEGACY'
  | 'FINALIST'
  | 'WAIT_PUBLICITY'
  | 'NOT_AWARDED'
  | 'REGISTERED';

export interface ProvincialAwardRecord {
  id: string;
  competitionId: string;
  itemId: string;
  year: number | null;
  competitionName: string;
  projectName: string;
  trackName: string | null;
  awardLevelName: string | null;
  awardLevel: AwardLevel | '';
  isAwarded: boolean;
  statusCode: ProvincialAwardStatusCode;
  statusText: string;
  awardDate: string | null;
  certificateNoMasked: string | null;
  competitionStatus: string | null;
  canDownload: boolean;
  sourceKind: 'match' | 'annual';
  syncedAt: string;
}

export interface ProvincialAwardStore {
  syncedAt: string | null;
  accountLabel: string;
  yearsScanned: number[];
  records: ProvincialAwardRecord[];
}

export type ManualAwardScope = 'national' | 'provincial' | 'school';

export interface ManualAwardEntry {
  id: string;
  legacyProvincialRecordId?: string;
  scope: ManualAwardScope;
  competitionTitle: string;
  projectName: string;
  awardLevel: AwardLevel;
  awardLevelText: string;
  awardDate: string;
  year: number | null;
  teamRole: string;
  advisorMasked: string;
  note: string;
  linkedCompetitionId: string | null;
  userUploaded: true;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSyncConfig {
  repo: string;
  branch: string;
  githubToken: string;
  apiBaseUrl: string;
  lastPushedAt: string | null;
  lastPushedCount: number;
  lastCommitUrl: string | null;
  lastContentHash: string | null;
}

export interface TeamMemberInfo {
  id: string;
  role: string;
  name: string;
  studentId: string;
  majorClass: string;
  phone: string;
  email: string;
}

export interface TeamProfile {
  id: string;
  teamName: string;
  school: string;
  college: string;
  advisorName: string;
  advisorTitle: string;
  advisorPhone: string;
  advisorEmail: string;
  members: TeamMemberInfo[];
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserBackupPayload {
  schemaVersion: string;
  exportedAt: string;
  favoriteIds: string[];
  participation: Record<string, ParticipationRecord>;
  bookmarks: CustomBookmark[];
  focusCategories: CategoryId[];
  applyFocusOnStart: boolean;
  reminderConfig: ReminderConfig;
  remoteSourceConfig: RemoteSourceConfig;
  aiConfig?: AiConfig;
  manualAwards?: ManualAwardEntry[];
  provincialAwardStore?: ProvincialAwardStore;
  teamProfiles?: TeamProfile[];
}

export type UiThemePreset = 'axolotl' | 'glacier' | 'obsidian' | 'minimal';

export type GlassIntensity = 'clear' | 'frosted' | 'solid';

export interface AppearanceConfig {
  preset: UiThemePreset;
  glass: GlassIntensity;
}

export type ActiveTab = 'overview' | 'calendar' | 'catalog' | 'tools' | 'my';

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
  onlyMyCategories: boolean;
  sort: SortMode;
}
