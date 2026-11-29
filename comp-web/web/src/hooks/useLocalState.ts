import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CompetitionItem, CustomBookmark } from '../types/contract';

const THEME_KEY = 'comphub:theme:v1';
const FAVORITES_KEY = 'comphub:favorites:v1';
const BOOKMARKS_KEY = 'comphub:bookmarks:v1';
const SEEN_KEY = 'comphub:seen:v1';

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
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
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  }, []);

  return { favoriteIds: favoriteSet, favoriteList: ids, toggleFavorite };
}

export function useCustomBookmarks() {
  const [bookmarks, setBookmarks] = useState<CustomBookmark[]>(() =>
    readStorageJson<CustomBookmark[]>(BOOKMARKS_KEY, []),
  );

  const persist = useCallback((next: CustomBookmark[]) => {
    setBookmarks(next);
    try {
      window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors.
    }
  }, []);

  const addBookmark = useCallback(
    (entry: Omit<CustomBookmark, 'id' | 'createdAt'>) => {
      const next: CustomBookmark = {
        ...entry,
        id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      persist([next, ...bookmarks]);
    },
    [bookmarks, persist],
  );

  const removeBookmark = useCallback(
    (id: string) => {
      persist(bookmarks.filter((item) => item.id !== id));
    },
    [bookmarks, persist],
  );

  return { bookmarks, addBookmark, removeBookmark };
}

interface SeenRecord {
  ids: string[];
  acknowledgedAt: string;
}

export function useSeenTracker(competitions: CompetitionItem[], generatedAt: string) {
  const [seen, setSeen] = useState<SeenRecord | null>(() =>
    readStorageJson<SeenRecord | null>(SEEN_KEY, null),
  );

  // Compute newly discovered competition IDs:
  // - If user has a previous seen snapshot: any ID not in seen.ids is NEW.
  // - On first-ever visit: treat bulk initial import as baseline (do not flood all 394 items
  //   as NEW); only mark genuine incremental additions (<30% of list within 72h).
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

  // Persist initial baseline automatically on first visit so subsequent visits detect real new items.
  useEffect(() => {
    if (seen || competitions.length === 0) return;
    const record: SeenRecord = {
      ids: competitions.map((c) => c.id),
      acknowledgedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage write errors.
    }
  }, [competitions, seen]);

  const markAllSeen = useCallback(() => {
    const record: SeenRecord = {
      ids: competitions.map((c) => c.id),
      acknowledgedAt: new Date().toISOString(),
    };
    setSeen(record);
    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage write errors.
    }
  }, [competitions]);

  return { newIds, markAllSeen };
}
