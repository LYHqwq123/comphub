import type {
  AnnouncementsDocument,
  CatalogDocument,
  CompHubDataset,
  CompetitionItem,
  CompetitionsDocument,
  MetaDocument,
  RemoteSourceConfig,
  SourceMeta,
} from '../types/contract';
import { MOCK_CATALOG, MOCK_COMPETITIONS, MOCK_META } from '../mock/sampleData';
import { todayShanghaiIso } from '../utils/dates';
import { sanitizeHttpUrl } from '../utils/filters';
import { shanghaiNowIso } from './dateParser';
import { mergeCompHubDataset } from './datasetMerger';
import { isNativeApp, nativeGetText } from './nativeBridge';
import {
  PROVINCIAL_SOURCE,
  fetchProvincialLive,
  type ProvincialRawRecord,
} from './provincialFetcher';

export const DEFAULT_REMOTE_DATA_BASE = 'https://lyhqwq123.github.io/comphub/data';
const NATIVE_CACHE_KEY = 'comphub:native-cache:v1';
const FIRST_SEEN_KEY = 'comphub:first-seen:v1';

const EMPTY_ANNOUNCEMENTS: AnnouncementsDocument = {
  schemaVersion: '1.0',
  generatedAt: '2026-11-30T00:00:00+08:00',
  repo: 'LYHqwq123/comphub',
  items: [],
};

interface NativeCacheBundle {
  savedAt: string;
  meta: MetaDocument;
  schoolCompetitions: CompetitionItem[];
  provincialCompetitions: CompetitionItem[];
  catalog: CatalogDocument;
  announcements: AnnouncementsDocument;
}

function readJsonStorage<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function isValidMeta(data: unknown): data is MetaDocument {
  if (!data || typeof data !== 'object') return false;
  const m = data as Partial<MetaDocument>;
  return typeof m.schemaVersion === 'string' && typeof m.generatedAt === 'string' && Array.isArray(m.sources);
}

function isValidCompetitions(data: unknown): data is CompetitionsDocument {
  if (!data || typeof data !== 'object') return false;
  const c = data as Partial<CompetitionsDocument>;
  return (
    typeof c.schemaVersion === 'string' &&
    Array.isArray(c.competitions) &&
    Array.isArray(c.dualMatches)
  );
}

function isValidCatalog(data: unknown): data is CatalogDocument {
  if (!data || typeof data !== 'object') return false;
  const c = data as Partial<CatalogDocument>;
  return typeof c.schemaVersion === 'string' && Array.isArray(c.items);
}

function isValidAnnouncements(data: unknown): data is AnnouncementsDocument {
  if (!data || typeof data !== 'object') return false;
  const a = data as Partial<AnnouncementsDocument>;
  return typeof a.schemaVersion === 'string' && Array.isArray(a.items);
}

function sanitizeCompetitionsDoc(doc: CompetitionsDocument): CompetitionsDocument {
  return {
    ...doc,
    competitions: doc.competitions
      .map((item) => {
        const safeUrl = sanitizeHttpUrl(item.url);
        if (!safeUrl) return null;
        return {
          ...item,
          url: safeUrl,
          categories: item.categories && item.categories.length > 0 ? item.categories : ['other'],
        };
      })
      .filter((item): item is CompetitionsDocument['competitions'][number] => item !== null),
  };
}

function sanitizeCatalogDoc(doc: CatalogDocument): CatalogDocument {
  return {
    ...doc,
    items: doc.items.map((item) => ({
      ...item,
      officialUrl: sanitizeHttpUrl(item.officialUrl),
    })),
  };
}

function sanitizeAnnouncementsDoc(doc: AnnouncementsDocument | null): AnnouncementsDocument {
  if (!doc || !isValidAnnouncements(doc)) return EMPTY_ANNOUNCEMENTS;
  return {
    ...doc,
    items: doc.items.map((item) => ({
      ...item,
      linkUrl: sanitizeHttpUrl(item.linkUrl),
      issueUrl: sanitizeHttpUrl(item.issueUrl),
    })),
  };
}

async function fetchLocalJsonStrict<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') ?? '';
    const text = await response.text();
    if (contentType.includes('text/html') || text.trimStart().startsWith('<')) {
      return null;
    }
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function fetchRemoteJsonStrict<T>(url: string): Promise<T | null> {
  try {
    const res = await nativeGetText(url, { timeoutMs: 12_000 });
    if (res.status < 200 || res.status >= 300) return null;
    if (res.text.trimStart().startsWith('<')) return null;
    return JSON.parse(res.text) as T;
  } catch {
    return null;
  }
}

async function checkIcsExists(path: string): Promise<boolean> {
  try {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) return false;
    const text = await response.text();
    return text.includes('BEGIN:VCALENDAR');
  } catch {
    return false;
  }
}

function normalizeBaseUrl(raw: string | undefined): string | null {
  const safe = sanitizeHttpUrl(raw);
  if (!safe) return null;
  return safe.replace(/\/+$/, '');
}

function buildSchoolFallbackMeta(
  prevMeta: SourceMeta | undefined,
  count: number,
  reason: string,
  fetchedAt: string,
): SourceMeta {
  return {
    id: 'liaodong_school',
    name: '辽东学院校赛',
    category: 'school',
    homeUrl: 'https://sc.liaodongu.edu.cn/comp/front/comp/list',
    status: 'fallback_cached',
    count,
    fetchedAt: prevMeta?.fetchedAt ?? fetchedAt,
    degradedFromCache: true,
    message: `云端校赛拉取失败（${reason}），已使用本地缓存/内置快照 ${count} 项`,
  };
}

export function readCachedNativeDataset(): CompHubDataset | null {
  const cached = readJsonStorage<NativeCacheBundle>(NATIVE_CACHE_KEY);
  if (!cached || !isValidMeta(cached.meta) || !isValidCatalog(cached.catalog)) return null;
  const firstSeenMap = readJsonStorage<Record<string, string>>(FIRST_SEEN_KEY) ?? {};
  const schoolMeta =
    cached.meta.sources.find((s) => s.id === 'liaodong_school') ??
    buildSchoolFallbackMeta(undefined, cached.schoolCompetitions.length, '缓存启动', cached.savedAt);
  const provMeta = cached.meta.sources.find((s) => s.id === 'liaoning_provincial') ?? {
    ...PROVINCIAL_SOURCE,
    status: 'fallback_cached' as const,
    count: cached.provincialCompetitions.length,
    fetchedAt: cached.savedAt,
    degradedFromCache: true,
    message: `使用本地缓存省赛 ${cached.provincialCompetitions.length} 项`,
  };

  return mergeCompHubDataset({
    schoolCompetitions: cached.schoolCompetitions,
    provincialRows: cached.provincialCompetitions,
    schoolSourceMeta: schoolMeta,
    provincialSourceMeta: provMeta,
    catalog: cached.catalog,
    announcements: sanitizeAnnouncementsDoc(cached.announcements),
    firstSeenMap,
    todayIso: todayShanghaiIso(),
    generatedAt: cached.meta.generatedAt,
    dataMode: 'native',
  });
}

async function fetchRemoteBaseFromUrls(bases: string[]): Promise<{
  meta: MetaDocument;
  competitions: CompetitionsDocument;
  catalog: CatalogDocument;
  announcements: AnnouncementsDocument;
  sourceUrl: string;
} | null> {
  for (const base of bases) {
    const [metaRaw, compsRaw, catalogRaw, annRaw] = await Promise.all([
      fetchRemoteJsonStrict<MetaDocument>(`${base}/meta.json`),
      fetchRemoteJsonStrict<CompetitionsDocument>(`${base}/competitions.json`),
      fetchRemoteJsonStrict<CatalogDocument>(`${base}/catalog.json`),
      fetchRemoteJsonStrict<AnnouncementsDocument>(`${base}/announcements.json`),
    ]);
    if (isValidMeta(metaRaw) && isValidCompetitions(compsRaw) && isValidCatalog(catalogRaw)) {
      return {
        meta: metaRaw,
        competitions: sanitizeCompetitionsDoc(compsRaw),
        catalog: sanitizeCatalogDoc(catalogRaw),
        announcements: sanitizeAnnouncementsDoc(annRaw),
        sourceUrl: base,
      };
    }
  }
  return null;
}

async function loadBundledSeed(): Promise<{
  meta: MetaDocument;
  competitions: CompetitionsDocument;
  catalog: CatalogDocument;
  announcements: AnnouncementsDocument;
} | null> {
  const [metaRaw, compsRaw, catalogRaw, annRaw] = await Promise.all([
    fetchLocalJsonStrict<MetaDocument>('./data/meta.json'),
    fetchLocalJsonStrict<CompetitionsDocument>('./data/competitions.json'),
    fetchLocalJsonStrict<CatalogDocument>('./data/catalog.json'),
    fetchLocalJsonStrict<AnnouncementsDocument>('./data/announcements.json'),
  ]);
  if (isValidMeta(metaRaw) && isValidCompetitions(compsRaw) && isValidCatalog(catalogRaw)) {
    return {
      meta: metaRaw,
      competitions: sanitizeCompetitionsDoc(compsRaw),
      catalog: sanitizeCatalogDoc(catalogRaw),
      announcements: sanitizeAnnouncementsDoc(annRaw),
    };
  }
  return null;
}

async function loadNativeCompHubDataset(remoteConfig?: RemoteSourceConfig): Promise<CompHubDataset> {
  const todayIso = todayShanghaiIso();
  const nowIso = shanghaiNowIso();
  const cached = readJsonStorage<NativeCacheBundle>(NATIVE_CACHE_KEY);
  const firstSeenMap = readJsonStorage<Record<string, string>>(FIRST_SEEN_KEY) ?? {};

  const candidateBases = [
    normalizeBaseUrl(remoteConfig?.primaryBaseUrl),
    normalizeBaseUrl(remoteConfig?.mirrorBaseUrl),
    DEFAULT_REMOTE_DATA_BASE,
  ].filter((v, idx, arr): v is string => Boolean(v) && arr.indexOf(v) === idx);

  const [remoteResult, bundledSeed] = await Promise.all([
    fetchRemoteBaseFromUrls(candidateBases),
    loadBundledSeed(),
  ]);

  let schoolCompetitions: CompetitionItem[];
  let schoolSourceMeta: SourceMeta;
  let catalog: CatalogDocument;
  let announcements: AnnouncementsDocument;
  let fallbackProvFromBase: CompetitionItem[] = [];

  if (remoteResult) {
    schoolCompetitions = remoteResult.competitions.competitions.filter(
      (c) => c.sourceId === 'liaodong_school',
    );
    fallbackProvFromBase = remoteResult.competitions.competitions.filter(
      (c) => c.sourceId === 'liaoning_provincial',
    );
    const remoteSchoolMeta = remoteResult.meta.sources.find((s) => s.id === 'liaodong_school');
    schoolSourceMeta = remoteSchoolMeta
      ? {
          ...remoteSchoolMeta,
          message: `${remoteSchoolMeta.message}（云端同步）`,
        }
      : {
          id: 'liaodong_school',
          name: '辽东学院校赛',
          category: 'school',
          homeUrl: 'https://sc.liaodongu.edu.cn/comp/front/comp/list',
          status: 'ok',
          count: schoolCompetitions.length,
          fetchedAt: remoteResult.meta.generatedAt,
          degradedFromCache: false,
          message: `已同步云端校赛 ${schoolCompetitions.length} 项`,
        };
    catalog = remoteResult.catalog;
    announcements = remoteResult.announcements;
  } else if (cached && cached.schoolCompetitions.length > 0 && isValidCatalog(cached.catalog)) {
    schoolCompetitions = cached.schoolCompetitions;
    fallbackProvFromBase = cached.provincialCompetitions;
    schoolSourceMeta = buildSchoolFallbackMeta(
      cached.meta.sources.find((s) => s.id === 'liaodong_school'),
      schoolCompetitions.length,
      '远程节点不可达',
      nowIso,
    );
    catalog = cached.catalog;
    announcements = sanitizeAnnouncementsDoc(cached.announcements);
  } else if (bundledSeed) {
    schoolCompetitions = bundledSeed.competitions.competitions.filter(
      (c) => c.sourceId === 'liaodong_school',
    );
    fallbackProvFromBase = bundledSeed.competitions.competitions.filter(
      (c) => c.sourceId === 'liaoning_provincial',
    );
    schoolSourceMeta = buildSchoolFallbackMeta(
      bundledSeed.meta.sources.find((s) => s.id === 'liaodong_school'),
      schoolCompetitions.length,
      '首次离线启动，使用安装包内置快照',
      bundledSeed.meta.generatedAt,
    );
    catalog = bundledSeed.catalog;
    announcements = bundledSeed.announcements;
  } else {
    schoolCompetitions = MOCK_COMPETITIONS.competitions.filter(
      (c) => c.sourceId === 'liaodong_school',
    );
    fallbackProvFromBase = MOCK_COMPETITIONS.competitions.filter(
      (c) => c.sourceId === 'liaoning_provincial',
    );
    schoolSourceMeta = buildSchoolFallbackMeta(undefined, schoolCompetitions.length, '无缓存', nowIso);
    catalog = MOCK_CATALOG;
    announcements = EMPTY_ANNOUNCEMENTS;
  }

  let provincialRows: ProvincialRawRecord[] | CompetitionItem[];
  let provincialSourceMeta: SourceMeta;

  try {
    const live = await fetchProvincialLive(todayIso);
    provincialRows = live.rows;
    provincialSourceMeta = {
      ...PROVINCIAL_SOURCE,
      status: 'ok',
      count: live.rows.length,
      fetchedAt: nowIso,
      degradedFromCache: false,
      message: live.message,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : '网络请求失败';
    const cachedProv = cached?.provincialCompetitions ?? [];
    const fallbackRows = cachedProv.length > 0 ? cachedProv : fallbackProvFromBase;
    const prevProvMeta = cached?.meta.sources.find((s) => s.id === 'liaoning_provincial');

    if (fallbackRows.length > 0) {
      provincialRows = fallbackRows;
      provincialSourceMeta = {
        ...PROVINCIAL_SOURCE,
        status: 'fallback_cached',
        count: fallbackRows.length,
        fetchedAt: prevProvMeta?.fetchedAt ?? nowIso,
        degradedFromCache: true,
        message: `手机直连省赛失败（${reason}），已保留缓存 ${fallbackRows.length} 项`,
      };
    } else {
      provincialRows = [];
      provincialSourceMeta = {
        ...PROVINCIAL_SOURCE,
        status: 'error',
        count: 0,
        fetchedAt: nowIso,
        degradedFromCache: false,
        message: `手机直连省赛失败且无可用缓存：${reason}`,
      };
    }
  }

  const merged = mergeCompHubDataset({
    schoolCompetitions,
    provincialRows,
    schoolSourceMeta,
    provincialSourceMeta,
    catalog,
    announcements,
    firstSeenMap,
    todayIso,
    generatedAt: nowIso,
    dataMode: 'native',
  });

  // Update firstSeenAt memory so NEW highlights work accurately across refreshes
  const nextFirstSeen: Record<string, string> = { ...firstSeenMap };
  for (const comp of merged.competitions.competitions) {
    if (!nextFirstSeen[comp.id]) {
      nextFirstSeen[comp.id] = comp.firstSeenAt;
    }
  }
  writeJsonStorage(FIRST_SEEN_KEY, nextFirstSeen);

  const bundle: NativeCacheBundle = {
    savedAt: nowIso,
    meta: merged.meta,
    schoolCompetitions: merged.competitions.competitions.filter(
      (c) => c.sourceId === 'liaodong_school',
    ),
    provincialCompetitions: merged.competitions.competitions.filter(
      (c) => c.sourceId === 'liaoning_provincial',
    ),
    catalog: merged.catalog,
    announcements: merged.announcements,
  };
  writeJsonStorage(NATIVE_CACHE_KEY, bundle);

  return merged;
}

export async function loadCompHubDataset(remoteConfig?: RemoteSourceConfig): Promise<CompHubDataset> {
  if (isNativeApp()) {
    return loadNativeCompHubDataset(remoteConfig);
  }

  const [metaRaw, compsRaw, catalogRaw, annRaw, hasBackendIcs] = await Promise.all([
    fetchLocalJsonStrict<MetaDocument>('./data/meta.json'),
    fetchLocalJsonStrict<CompetitionsDocument>('./data/competitions.json'),
    fetchLocalJsonStrict<CatalogDocument>('./data/catalog.json'),
    fetchLocalJsonStrict<AnnouncementsDocument>('./data/announcements.json'),
    checkIcsExists('./data/calendar.ics'),
  ]);

  if (isValidMeta(metaRaw) && isValidCompetitions(compsRaw) && isValidCatalog(catalogRaw)) {
    return {
      meta: metaRaw,
      competitions: sanitizeCompetitionsDoc(compsRaw),
      catalog: sanitizeCatalogDoc(catalogRaw),
      announcements: sanitizeAnnouncementsDoc(annRaw),
      dataMode: 'web',
      isMockFallback: false,
      hasBackendIcs,
    };
  }

  return {
    meta: MOCK_META,
    competitions: MOCK_COMPETITIONS,
    catalog: MOCK_CATALOG,
    announcements: EMPTY_ANNOUNCEMENTS,
    dataMode: 'web',
    isMockFallback: true,
    hasBackendIcs: false,
    fallbackReason: '尚未检测到 public/data/ 后端管线产物，当前展示基于真实样本构建的契约演示数据',
  };
}
