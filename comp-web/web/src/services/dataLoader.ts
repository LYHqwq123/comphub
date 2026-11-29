import type {
  CatalogDocument,
  CompHubDataset,
  CompetitionsDocument,
  MetaDocument,
} from '../types/contract';
import { MOCK_CATALOG, MOCK_COMPETITIONS, MOCK_META } from '../mock/sampleData';
import { sanitizeHttpUrl } from '../utils/filters';

async function fetchJsonStrict<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') ?? '';
    const text = await response.text();
    // Vite dev server may return index.html (200 OK) for missing files; reject HTML immediately.
    if (contentType.includes('text/html') || text.trimStart().startsWith('<')) {
      return null;
    }
    return JSON.parse(text) as T;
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

export async function loadCompHubDataset(): Promise<CompHubDataset> {
  const [metaRaw, compsRaw, catalogRaw, hasBackendIcs] = await Promise.all([
    fetchJsonStrict<MetaDocument>('./data/meta.json'),
    fetchJsonStrict<CompetitionsDocument>('./data/competitions.json'),
    fetchJsonStrict<CatalogDocument>('./data/catalog.json'),
    checkIcsExists('./data/calendar.ics'),
  ]);

  if (isValidMeta(metaRaw) && isValidCompetitions(compsRaw) && isValidCatalog(catalogRaw)) {
    return {
      meta: metaRaw,
      competitions: sanitizeCompetitionsDoc(compsRaw),
      catalog: sanitizeCatalogDoc(catalogRaw),
      isMockFallback: false,
      hasBackendIcs,
    };
  }

  return {
    meta: MOCK_META,
    competitions: MOCK_COMPETITIONS,
    catalog: MOCK_CATALOG,
    isMockFallback: true,
    hasBackendIcs: false,
    fallbackReason: '尚未检测到 public/data/ 后端管线产物，当前展示基于真实样本构建的契约演示数据',
  };
}
