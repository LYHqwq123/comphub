import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  AdminSyncConfig,
  AiConfig,
  AiSummaryEntry,
  AppearanceConfig,
  CategoryId,
  CompetitionItem,
  CustomBookmark,
  GlassIntensity,
  ManualAwardEntry,
  ManualAwardScope,
  ParticipationRecord,
  ParticipationStage,
  ProvincialAwardStore,
  ReminderConfig,
  RemoteSourceConfig,
  TeamProfile,
  UiThemePreset,
  UserBackupPayload,
} from '../types/contract';
import { DEFAULT_AI_CONFIG } from '../services/aiSummarizer';
import { DEFAULT_REMOTE_DATA_BASE } from '../services/dataLoader';
import { inferStatus, shanghaiNowIso } from '../services/dateParser';
import { DEFAULT_REMINDER_CONFIG } from '../services/notificationService';
import { sanitizeHttpUrl } from '../utils/filters';
import { maskPersonName, sanitizeDesensitizedText } from '../utils/privacy';
import { recoverStoredUserState, validateUserBackup } from '../services/userStateValidation';

const THEME_KEY = 'comphub:theme:v1';
const FAVORITES_KEY = 'comphub:favorites:v1';
const BOOKMARKS_KEY = 'comphub:bookmarks:v1';
const SEEN_KEY = 'comphub:seen:v1';
const PARTICIPATION_KEY = 'comphub:participation:v1';
const FOCUS_CATS_KEY = 'comphub:focus-categories:v1';
const FOCUS_AUTO_KEY = 'comphub:focus-auto:v1';
const AI_CONFIG_KEY = 'comphub:ai-config:v1';
const AI_CACHE_KEY = 'comphub:ai-cache:v1';
const REMINDER_KEY = 'comphub:reminder-config:v1';
const REMOTE_SOURCE_KEY = 'comphub:remote-source:v1';
const DISMISSED_ANN_KEY = 'comphub:dismissed-announcements:v1';
const PROVINCIAL_AWARDS_KEY = 'comphub:provincial-awards:v1';
const MANUAL_AWARDS_KEY = 'comphub:manual-awards:v1';
const DEV_UNLOCKED_KEY = 'comphub:dev-unlocked:v1';
const ADMIN_SYNC_KEY = 'comphub:admin-sync:v1';
const APPEARANCE_KEY = 'comphub:appearance:v1';
const TEAM_PROFILES_KEY = 'comphub:team-profiles:v1';

export const DEFAULT_APPEARANCE_CONFIG: AppearanceConfig = {
  preset: 'axolotl',
  glass: 'frosted',
};

export const EMPTY_PROVINCIAL_AWARD_STORE: ProvincialAwardStore = {
  syncedAt: null,
  accountLabel: '',
  yearsScanned: [],
  records: [],
};

export const DEFAULT_ADMIN_SYNC_CONFIG: AdminSyncConfig = {
  repo: 'LYHqwq123/comphub',
  branch: 'main',
  githubToken: '',
  apiBaseUrl: 'https://api.github.com',
  lastPushedAt: null,
  lastPushedCount: 0,
  lastCommitUrl: null,
  lastContentHash: null,
};

export const PARTICIPATION_STAGES: { id: ParticipationStage; label: string; badgeClass: string }[] = [
  {
    id: 'interested',
    label: '有意向',
    badgeClass: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200',
  },
  {
    id: 'preparing',
    label: '备赛中',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  },
  {
    id: 'registered',
    label: '已报名',
    badgeClass: 'bg-brand-100 text-brand-800 dark:bg-brand-500/20 dark:text-brand-200',
  },
  {
    id: 'submitted',
    label: '已提交',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200',
  },
  {
    id: 'awarded',
    label: '已获奖',
    badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
  },
];

export const DEFAULT_REMOTE_SOURCE_CONFIG: RemoteSourceConfig = {
  primaryBaseUrl: DEFAULT_REMOTE_DATA_BASE,
  mirrorBaseUrl: '',
};

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return recoverStoredUserState(key, JSON.parse(raw), fallback);
  } catch {
    return fallback;
  }
}

function writeStorageJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function useTheme() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    try {
      window.localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // Ignore private browsing storage errors.
    }
  }, [dark]);

  const toggle = useCallback(() => setDark((prev) => !prev), []);
  return { dark, setDark, toggle };
}

export function useFavorites() {
  const [ids, setIds] = useState<string[]>(() => readStorageJson<string[]>(FAVORITES_KEY, []));

  const favoriteSet = useMemo(() => new Set(ids), [ids]);

  const toggleFavorite = useCallback((id: string) => {
    setIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev];
      writeStorageJson(FAVORITES_KEY, next);
      return next;
    });
  }, []);

  const replaceFavorites = useCallback((next: string[]) => {
    const unique = Array.from(new Set(next.filter((x) => typeof x === 'string')));
    setIds(unique);
    writeStorageJson(FAVORITES_KEY, unique);
  }, []);

  return { favoriteIds: favoriteSet, favoriteList: ids, toggleFavorite, replaceFavorites };
}

export function useCustomBookmarks() {
  const [bookmarks, setBookmarks] = useState<CustomBookmark[]>(() =>
    readStorageJson<CustomBookmark[]>(BOOKMARKS_KEY, []),
  );

  const persist = useCallback((next: CustomBookmark[]) => {
    setBookmarks(next);
    writeStorageJson(BOOKMARKS_KEY, next);
  }, []);

  const addBookmark = useCallback(
    (entry: Omit<CustomBookmark, 'id' | 'createdAt'>) => {
      const next: CustomBookmark = {
        ...entry,
        id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      setBookmarks((prev) => {
        const updated = [next, ...prev];
        writeStorageJson(BOOKMARKS_KEY, updated);
        return updated;
      });
    },
    [],
  );

  const removeBookmark = useCallback((id: string) => {
    setBookmarks((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      writeStorageJson(BOOKMARKS_KEY, updated);
      return updated;
    });
  }, []);

  return { bookmarks, addBookmark, removeBookmark, replaceBookmarks: persist };
}

export function customBookmarksToCompetitions(
  bookmarks: CustomBookmark[],
  todayIso: string,
): CompetitionItem[] {
  const result: CompetitionItem[] = [];
  for (const bm of bookmarks) {
    const hasDates = Boolean(bm.registrationDeadline || bm.startDate || bm.endDate);
    if (!hasDates) continue;
    const safeUrl = sanitizeHttpUrl(bm.url) ?? 'https://comp.local/custom';
    const status = inferStatus(
      todayIso,
      bm.startDate ?? null,
      bm.endDate ?? bm.registrationDeadline ?? null,
      '',
    );
    result.push({
      id: `custom:${bm.id}`,
      title: bm.name,
      url: safeUrl,
      sourceId: 'custom_local',
      sourceName: '个人自建日程',
      sourceCategory: 'custom',
      organizer: bm.note ?? null,
      year: Number((bm.startDate ?? bm.registrationDeadline ?? todayIso).slice(0, 4)),
      status,
      registrationDeadline: bm.registrationDeadline ?? null,
      registrationDeadlineRaw: bm.registrationDeadline ?? null,
      startDate: bm.startDate ?? null,
      endDate: bm.endDate ?? null,
      scheduleText:
        bm.startDate && bm.endDate
          ? `比赛时间：${bm.startDate} 至 ${bm.endDate}`
          : bm.startDate
            ? `比赛时间：${bm.startDate}`
            : null,
      categories: [bm.category],
      tier: 'unclassified',
      inNationalWhitelist: false,
      catalogId: null,
      firstSeenAt: bm.createdAt,
    });
  }
  return result;
}

export function useParticipationMap() {
  const [records, setRecords] = useState<Record<string, ParticipationRecord>>(() =>
    readStorageJson<Record<string, ParticipationRecord>>(PARTICIPATION_KEY, {}),
  );

  const updateRecord = useCallback(
    (id: string, patch: Partial<Omit<ParticipationRecord, 'updatedAt'>>) => {
      setRecords((prev) => {
        const current = prev[id] ?? {
          stage: 'interested' as ParticipationStage,
          schoolRegistered: false,
          provincialRegistered: false,
          note: '',
          updatedAt: shanghaiNowIso(),
        };
        const next = {
          ...prev,
          [id]: {
            ...current,
            ...patch,
            updatedAt: shanghaiNowIso(),
          },
        };
        writeStorageJson(PARTICIPATION_KEY, next);
        return next;
      });
    },
    [],
  );

  const replaceRecords = useCallback((next: Record<string, ParticipationRecord>) => {
    setRecords(next);
    writeStorageJson(PARTICIPATION_KEY, next);
  }, []);

  return { participation: records, updateParticipation: updateRecord, replaceParticipation: replaceRecords };
}

export function useFocusCategories() {
  const [focusCategories, setFocusCategories] = useState<CategoryId[]>(() =>
    readStorageJson<CategoryId[]>(FOCUS_CATS_KEY, []),
  );
  const [applyFocusOnStart, setApplyFocusOnStart] = useState<boolean>(() =>
    readStorageJson<boolean>(FOCUS_AUTO_KEY, false),
  );

  const toggleFocusCategory = useCallback((cat: CategoryId) => {
    setFocusCategories((prev) => {
      const next = prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat];
      writeStorageJson(FOCUS_CATS_KEY, next);
      return next;
    });
  }, []);

  const setFocusList = useCallback((next: CategoryId[]) => {
    setFocusCategories(next);
    writeStorageJson(FOCUS_CATS_KEY, next);
  }, []);

  const updateApplyOnStart = useCallback((val: boolean) => {
    setApplyFocusOnStart(val);
    writeStorageJson(FOCUS_AUTO_KEY, val);
  }, []);

  return {
    focusCategories,
    applyFocusOnStart,
    toggleFocusCategory,
    setFocusList,
    setApplyFocusOnStart: updateApplyOnStart,
  };
}

export function useAiConfig() {
  const [aiConfig, setAiConfigState] = useState<AiConfig>(() =>
    readStorageJson(AI_CONFIG_KEY, DEFAULT_AI_CONFIG),
  );

  const setAiConfig = useCallback((next: AiConfig) => {
    setAiConfigState(next);
    writeStorageJson(AI_CONFIG_KEY, next);
  }, []);

  return { aiConfig, setAiConfig };
}

export function useAiSummaryCache() {
  const [cache, setCache] = useState<Record<string, AiSummaryEntry>>(() =>
    readStorageJson<Record<string, AiSummaryEntry>>(AI_CACHE_KEY, {}),
  );

  const saveSummary = useCallback((entry: AiSummaryEntry) => {
    setCache((prev) => {
      const next = { ...prev, [entry.key]: entry };
      const entries = Object.entries(next).sort((a, b) =>
        b[1].createdAt.localeCompare(a[1].createdAt),
      );
      const trimmed = Object.fromEntries(entries.slice(0, 60));
      writeStorageJson(AI_CACHE_KEY, trimmed);
      return trimmed;
    });
  }, []);

  const clearSummaries = useCallback(() => {
    setCache({});
    writeStorageJson(AI_CACHE_KEY, {});
  }, []);

  return { summaryCache: cache, saveSummary, clearSummaries };
}

export function useReminderConfig() {
  const [reminderConfig, setReminderState] = useState<ReminderConfig>(() =>
    readStorageJson(REMINDER_KEY, DEFAULT_REMINDER_CONFIG),
  );

  const setReminderConfig = useCallback((next: ReminderConfig) => {
    setReminderState(next);
    writeStorageJson(REMINDER_KEY, next);
  }, []);

  return { reminderConfig, setReminderConfig };
}

export function useRemoteSourceConfig() {
  const [remoteConfig, setRemoteState] = useState<RemoteSourceConfig>(() =>
    readStorageJson(REMOTE_SOURCE_KEY, DEFAULT_REMOTE_SOURCE_CONFIG),
  );

  const setRemoteConfig = useCallback((next: RemoteSourceConfig) => {
    setRemoteState(next);
    writeStorageJson(REMOTE_SOURCE_KEY, next);
  }, []);

  return { remoteConfig, setRemoteConfig };
}

export function useReadAnnouncements() {
  const [dismissedIds, setDismissedIds] = useState<string[]>(() =>
    readStorageJson<string[]>(DISMISSED_ANN_KEY, []),
  );

  const dismissedSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);

  const dismissAnnouncement = useCallback((id: string) => {
    setDismissedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [id, ...prev].slice(0, 50);
      writeStorageJson(DISMISSED_ANN_KEY, next);
      return next;
    });
  }, []);

  return { dismissedAnnouncementIds: dismissedSet, dismissAnnouncement };
}

export function useProvincialAwardStore() {
  const [store, setStoreState] = useState<ProvincialAwardStore>(() =>
    readStorageJson(PROVINCIAL_AWARDS_KEY, EMPTY_PROVINCIAL_AWARD_STORE),
  );

  const setProvincialStore = useCallback((next: ProvincialAwardStore): boolean => {
    if (!writeStorageJson(PROVINCIAL_AWARDS_KEY, next)) return false;
    setStoreState(next);
    return true;
  }, []);

  const clearProvincialStore = useCallback((): boolean => {
    if (!writeStorageJson(PROVINCIAL_AWARDS_KEY, EMPTY_PROVINCIAL_AWARD_STORE)) return false;
    setStoreState(EMPTY_PROVINCIAL_AWARD_STORE);
    return true;
  }, []);

  return { provincialAwardStore: store, setProvincialStore, clearProvincialStore };
}

function normalizeManualAwardInput(
  entry: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>,
): Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'> {
  const scope: ManualAwardScope = ['national', 'provincial', 'school'].includes(entry.scope)
    ? entry.scope
    : 'school';
  const awardDate = entry.awardDate.trim();
  const parsedYear = /^\d{4}/.test(awardDate) ? Number(awardDate.slice(0, 4)) : entry.year;
  return {
    scope,
    competitionTitle: sanitizeDesensitizedText(entry.competitionTitle),
    projectName: sanitizeDesensitizedText(entry.projectName),
    awardLevel: entry.awardLevel,
    awardLevelText: sanitizeDesensitizedText(entry.awardLevelText),
    awardDate,
    year: typeof parsedYear === 'number' && Number.isFinite(parsedYear) ? parsedYear : null,
    teamRole: sanitizeDesensitizedText(entry.teamRole),
    advisorMasked: maskPersonName(entry.advisorMasked),
    note: sanitizeDesensitizedText(entry.note),
    linkedCompetitionId: entry.linkedCompetitionId || null,
    legacyProvincialRecordId: entry.legacyProvincialRecordId,
  };
}

export function useManualAwards() {
  const [awards, setAwards] = useState<ManualAwardEntry[]>(() =>
    readStorageJson(MANUAL_AWARDS_KEY, []),
  );
  // Several tracking awards can be imported in one event before React renders.
  const awardsRef = useRef(awards);
  awardsRef.current = awards;

  const persist = useCallback((next: ManualAwardEntry[]): boolean => {
    if (!writeStorageJson(MANUAL_AWARDS_KEY, next)) return false;
    awardsRef.current = next;
    setAwards(next);
    return true;
  }, []);

  const addManualAward = useCallback(
    (entry: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>): boolean => {
      const now = shanghaiNowIso();
      const normalized = normalizeManualAwardInput(entry);
      const created: ManualAwardEntry = {
        ...normalized,
        id: `manual_${normalized.scope}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        userUploaded: true,
        createdAt: now,
        updatedAt: now,
      };
      return persist([created, ...awardsRef.current]);
    },
    [persist],
  );

  const updateManualAward = useCallback(
    (id: string, patch: Omit<ManualAwardEntry, 'id' | 'userUploaded' | 'createdAt' | 'updatedAt'>): boolean => {
      const normalized = normalizeManualAwardInput(patch);
      return persist(awardsRef.current.map((item) => item.id === id
        ? {
            ...item,
            ...normalized,
            legacyProvincialRecordId: normalized.legacyProvincialRecordId ?? item.legacyProvincialRecordId,
            userUploaded: true as const,
            updatedAt: shanghaiNowIso(),
          }
        : item));
    },
    [persist],
  );

  const removeManualAward = useCallback((id: string): boolean =>
    persist(awardsRef.current.filter((item) => item.id !== id)),
  [persist]);

  return {
    manualAwards: awards,
    addManualAward,
    updateManualAward,
    removeManualAward,
    replaceManualAwards: persist,
  };
}

export function useDeveloperMode() {
  const [devUnlocked, setDevUnlockedState] = useState<boolean>(() =>
    readStorageJson<boolean>(DEV_UNLOCKED_KEY, false),
  );

  const setDevUnlocked = useCallback((unlocked: boolean) => {
    setDevUnlockedState(unlocked);
    writeStorageJson(DEV_UNLOCKED_KEY, unlocked);
  }, []);

  return { devUnlocked, setDevUnlocked };
}

export function useAdminSyncConfig() {
  const [adminSyncConfig, setAdminSyncState] = useState<AdminSyncConfig>(() =>
    readStorageJson(ADMIN_SYNC_KEY, DEFAULT_ADMIN_SYNC_CONFIG),
  );

  const setAdminSyncConfig = useCallback((next: AdminSyncConfig) => {
    setAdminSyncState(next);
    writeStorageJson(ADMIN_SYNC_KEY, next);
  }, []);

  const clearAdminToken = useCallback(() => {
    setAdminSyncState((prev) => {
      const next: AdminSyncConfig = { ...prev, githubToken: '' };
      writeStorageJson(ADMIN_SYNC_KEY, next);
      return next;
    });
  }, []);

  return { adminSyncConfig, setAdminSyncConfig, clearAdminToken };
}

export function buildUserBackupPayload(input: {
  favoriteList: string[];
  participation: Record<string, ParticipationRecord>;
  bookmarks: CustomBookmark[];
  focusCategories: CategoryId[];
  applyFocusOnStart: boolean;
  reminderConfig: ReminderConfig;
  remoteConfig: RemoteSourceConfig;
  aiConfig: AiConfig;
  includeApiKey: boolean;
  manualAwards?: ManualAwardEntry[];
  provincialAwardStore?: ProvincialAwardStore;
  teamProfiles?: TeamProfile[];
}): UserBackupPayload {
  return {
    schemaVersion: '1.1',
    exportedAt: shanghaiNowIso(),
    favoriteIds: input.favoriteList,
    participation: input.participation,
    bookmarks: input.bookmarks,
    focusCategories: input.focusCategories,
    applyFocusOnStart: input.applyFocusOnStart,
    reminderConfig: input.reminderConfig,
    remoteSourceConfig: input.remoteConfig,
    aiConfig: input.includeApiKey
      ? input.aiConfig
      : { ...input.aiConfig, apiKey: '' },
    manualAwards: input.manualAwards,
    provincialAwardStore: input.provincialAwardStore,
    teamProfiles: input.teamProfiles,
  };
}

export function parseUserBackupPayload(rawText: string): UserBackupPayload {
  return validateUserBackup(rawText, {
    aiConfig: DEFAULT_AI_CONFIG,
    reminderConfig: DEFAULT_REMINDER_CONFIG,
    remoteSourceConfig: DEFAULT_REMOTE_SOURCE_CONFIG,
    exportedAt: shanghaiNowIso(),
  });
}

interface SeenRecord {
  ids: string[];
  acknowledgedAt: string;
}

export function useSeenTracker(competitions: CompetitionItem[], generatedAt: string) {
  const [seen, setSeen] = useState<SeenRecord | null>(() =>
    readStorageJson<SeenRecord | null>(SEEN_KEY, null),
  );

  const newIds = useMemo(() => {
    const result = new Set<string>();
    if (competitions.length === 0) return result;
    if (seen) {
      const known = new Set(seen.ids);
      for (const comp of competitions) {
        if (!known.has(comp.id)) result.add(comp.id);
      }
      return result;
    }
    const refMs = Date.parse(generatedAt);
    const windowMs = 72 * 3600 * 1000;
    if (Number.isNaN(refMs)) return result;
    const recent: string[] = [];
    for (const comp of competitions) {
      const seenMs = Date.parse(comp.firstSeenAt);
      if (!Number.isNaN(seenMs) && refMs - seenMs <= windowMs) {
        recent.push(comp.id);
      }
    }
    if (recent.length > 0 && recent.length <= Math.max(15, Math.floor(competitions.length * 0.3))) {
      for (const id of recent) result.add(id);
    }
    return result;
  }, [competitions, generatedAt, seen]);

  useEffect(() => {
    if (seen || competitions.length === 0) return;
    const record: SeenRecord = {
      ids: competitions.map((c) => c.id),
      acknowledgedAt: new Date().toISOString(),
    };
    writeStorageJson(SEEN_KEY, record);
  }, [competitions, seen]);

  const markAllSeen = useCallback(() => {
    const record: SeenRecord = {
      ids: competitions.map((c) => c.id),
      acknowledgedAt: new Date().toISOString(),
    };
    setSeen(record);
    writeStorageJson(SEEN_KEY, record);
  }, [competitions]);

  return { newIds, markAllSeen };
}

const VALID_THEME_PRESETS: UiThemePreset[] = ['axolotl', 'glacier', 'obsidian', 'minimal'];
const VALID_GLASS_INTENSITY: GlassIntensity[] = ['clear', 'frosted', 'solid'];

export function useAppearanceConfig() {
  const [appearance, setAppearanceState] = useState<AppearanceConfig>(() => {
    const raw = readStorageJson<AppearanceConfig>(APPEARANCE_KEY, DEFAULT_APPEARANCE_CONFIG);
    const preset = VALID_THEME_PRESETS.includes(raw.preset as UiThemePreset)
      ? (raw.preset as UiThemePreset)
      : DEFAULT_APPEARANCE_CONFIG.preset;
    const glass = VALID_GLASS_INTENSITY.includes(raw.glass as GlassIntensity)
      ? (raw.glass as GlassIntensity)
      : DEFAULT_APPEARANCE_CONFIG.glass;
    return { preset, glass };
  });

  useLayoutEffect(() => {
    document.documentElement.dataset.themePreset = appearance.preset;
    document.documentElement.dataset.glass = appearance.glass;
    writeStorageJson(APPEARANCE_KEY, appearance);
  }, [appearance]);

  const setAppearance = useCallback((next: AppearanceConfig) => {
    setAppearanceState(next);
  }, []);

  return { appearance, setAppearance };
}

type TeamProfileInput = Omit<TeamProfile, 'id' | 'createdAt' | 'updatedAt'>;

function normalizeTeamProfileInput(input: TeamProfileInput): TeamProfileInput {
  return {
    teamName: input.teamName.trim(),
    school: input.school.trim(),
    college: input.college.trim(),
    advisorName: input.advisorName.trim(),
    advisorTitle: input.advisorTitle.trim(),
    advisorPhone: input.advisorPhone.trim(),
    advisorEmail: input.advisorEmail.trim(),
    note: input.note.trim(),
    members: input.members
      .map((m, idx) => ({
        id: m.id.trim() || `member_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
        role: m.role.trim(),
        name: m.name.trim(),
        studentId: m.studentId.trim(),
        majorClass: m.majorClass.trim(),
        phone: m.phone.trim(),
        email: m.email.trim(),
      }))
      .filter((m) => Boolean(m.name || m.studentId || m.phone || m.email || m.majorClass)),
  };
}

export function useTeamProfiles() {
  const [profiles, setProfiles] = useState<TeamProfile[]>(() =>
    readStorageJson<TeamProfile[]>(TEAM_PROFILES_KEY, []),
  );
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  const persist = useCallback((next: TeamProfile[]): boolean => {
    if (!writeStorageJson(TEAM_PROFILES_KEY, next)) return false;
    profilesRef.current = next;
    setProfiles(next);
    return true;
  }, []);

  const addTeamProfile = useCallback(
    (entry: TeamProfileInput): boolean => {
      const now = shanghaiNowIso();
      const normalized = normalizeTeamProfileInput(entry);
      const created: TeamProfile = {
        ...normalized,
        id: `team_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
      };
      return persist([created, ...profilesRef.current]);
    },
    [persist],
  );

  const updateTeamProfile = useCallback(
    (id: string, patch: TeamProfileInput): boolean => {
      const normalized = normalizeTeamProfileInput(patch);
      return persist(
        profilesRef.current.map((item) =>
          item.id === id
            ? {
                ...item,
                ...normalized,
                updatedAt: shanghaiNowIso(),
              }
            : item,
        ),
      );
    },
    [persist],
  );

  const removeTeamProfile = useCallback(
    (id: string): boolean => persist(profilesRef.current.filter((item) => item.id !== id)),
    [persist],
  );

  return {
    teamProfiles: profiles,
    addTeamProfile,
    updateTeamProfile,
    removeTeamProfile,
    replaceTeamProfiles: persist,
  };
}
