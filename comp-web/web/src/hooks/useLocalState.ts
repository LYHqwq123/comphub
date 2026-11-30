import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AiConfig,
  AiSummaryEntry,
  CategoryId,
  CompetitionItem,
  CustomBookmark,
  ParticipationRecord,
  ParticipationStage,
  ReminderConfig,
  RemoteSourceConfig,
  UserBackupPayload,
} from '../types/contract';
import { DEFAULT_AI_CONFIG } from '../services/aiSummarizer';
import { DEFAULT_REMOTE_DATA_BASE } from '../services/dataLoader';
import { inferStatus, shanghaiNowIso } from '../services/dateParser';
import { DEFAULT_REMINDER_CONFIG } from '../services/notificationService';
import { sanitizeHttpUrl } from '../utils/filters';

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
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors.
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

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      window.localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // Ignore private browsing storage errors.
    }
  }, [dark]);

  const toggle = useCallback(() => setDark((prev) => !prev), []);
  return { dark, toggle };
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
  const [aiConfig, setAiConfigState] = useState<AiConfig>(() => ({
    ...DEFAULT_AI_CONFIG,
    ...readStorageJson<Partial<AiConfig>>(AI_CONFIG_KEY, {}),
  }));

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
  const [reminderConfig, setReminderState] = useState<ReminderConfig>(() => ({
    ...DEFAULT_REMINDER_CONFIG,
    ...readStorageJson<Partial<ReminderConfig>>(REMINDER_KEY, {}),
  }));

  const setReminderConfig = useCallback((next: ReminderConfig) => {
    setReminderState(next);
    writeStorageJson(REMINDER_KEY, next);
  }, []);

  return { reminderConfig, setReminderConfig };
}

export function useRemoteSourceConfig() {
  const [remoteConfig, setRemoteState] = useState<RemoteSourceConfig>(() => ({
    ...DEFAULT_REMOTE_SOURCE_CONFIG,
    ...readStorageJson<Partial<RemoteSourceConfig>>(REMOTE_SOURCE_KEY, {}),
  }));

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
}): UserBackupPayload {
  return {
    schemaVersion: '1.0',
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
  };
}

export function parseUserBackupPayload(rawText: string): UserBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('备份文件不是有效的 JSON 格式');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件结构无效');
  }
  const obj = parsed as Partial<UserBackupPayload>;
  if (!Array.isArray(obj.favoriteIds) || !Array.isArray(obj.bookmarks)) {
    throw new Error('备份文件缺少收藏或书签字段');
  }
  return {
    schemaVersion: typeof obj.schemaVersion === 'string' ? obj.schemaVersion : '1.0',
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : shanghaiNowIso(),
    favoriteIds: obj.favoriteIds.filter((x): x is string => typeof x === 'string'),
    participation:
      obj.participation && typeof obj.participation === 'object' ? obj.participation : {},
    bookmarks: obj.bookmarks.filter(
      (b): b is CustomBookmark => Boolean(b && typeof b === 'object' && typeof b.name === 'string'),
    ),
    focusCategories: Array.isArray(obj.focusCategories) ? obj.focusCategories : [],
    applyFocusOnStart: Boolean(obj.applyFocusOnStart),
    reminderConfig: {
      ...DEFAULT_REMINDER_CONFIG,
      ...(obj.reminderConfig ?? {}),
    },
    remoteSourceConfig: {
      ...DEFAULT_REMOTE_SOURCE_CONFIG,
      ...(obj.remoteSourceConfig ?? {}),
    },
    aiConfig: obj.aiConfig ? { ...DEFAULT_AI_CONFIG, ...obj.aiConfig } : undefined,
  };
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
