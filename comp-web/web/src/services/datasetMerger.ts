import type {
  AnnouncementsDocument,
  CatalogDocument,
  CompHubDataset,
  CompetitionItem,
  MetaDocument,
  SourceMeta,
} from '../types/contract';
import { classifyCompetition } from './classifier';
import { inferStatus, shanghaiNowIso } from './dateParser';
import { matchDualCompetitions } from './dualMatcher';
import type { ProvincialRawRecord } from './provincialFetcher';
import { PROVINCIAL_SOURCE } from './provincialFetcher';

export interface MergeInput {
  schoolCompetitions: CompetitionItem[];
  provincialRows: ProvincialRawRecord[] | CompetitionItem[];
  provincialSourceMeta: SourceMeta;
  schoolSourceMeta: SourceMeta;
  catalog: CatalogDocument;
  announcements: AnnouncementsDocument;
  firstSeenMap: Record<string, string>;
  todayIso: string;
  generatedAt?: string;
  dataMode?: 'web' | 'native';
}

function finalizeProvincialItem(
  raw: ProvincialRawRecord | CompetitionItem,
  catalogItems: CatalogDocument['items'],
  todayIso: string,
  generatedAt: string,
  firstSeenMap: Record<string, string>,
): CompetitionItem {
  let start = raw.startDate;
  let end = raw.endDate;
  if (start && end && end < start) {
    end = null;
  }
  const inferred = inferStatus(todayIso, start, end);
  const status = inferred !== 'unknown' ? inferred : raw.status;
  const classification = classifyCompetition(
    {
      title: raw.title,
      sourceCategory: 'provincial',
      organizer: raw.organizer,
    },
    catalogItems,
  );
  const existingSeen =
    firstSeenMap[raw.id] ?? ('firstSeenAt' in raw && raw.firstSeenAt ? raw.firstSeenAt : undefined);

  return {
    id: raw.id,
    title: raw.title,
    url: raw.url,
    sourceId: PROVINCIAL_SOURCE.id,
    sourceName: PROVINCIAL_SOURCE.name,
    sourceCategory: 'provincial',
    organizer: raw.organizer ?? null,
    year: raw.year ?? null,
    status,
    registrationDeadline: raw.registrationDeadline ?? null,
    registrationDeadlineRaw: raw.registrationDeadlineRaw ?? null,
    startDate: start,
    endDate: end,
    scheduleText: raw.scheduleText ?? null,
    categories: classification.categories,
    tier: classification.tier,
    inNationalWhitelist: classification.inNationalWhitelist,
    catalogId: classification.catalogId,
    firstSeenAt: existingSeen || generatedAt,
  };
}

export function mergeCompHubDataset(input: MergeInput): CompHubDataset {
  const generatedAt = input.generatedAt ?? shanghaiNowIso();
  const currentYear = Number(input.todayIso.slice(0, 4));
  const byId = new Map<string, CompetitionItem>();

  for (const school of input.schoolCompetitions) {
    if (school.sourceId !== 'liaodong_school') continue;
    const firstSeenAt = input.firstSeenMap[school.id] ?? school.firstSeenAt ?? generatedAt;
    const inferred = inferStatus(input.todayIso, school.startDate, school.endDate);
    byId.set(school.id, {
      ...school,
      status: inferred !== 'unknown' ? inferred : school.status,
      firstSeenAt,
    });
  }

  for (const prov of input.provincialRows) {
    const finalized = finalizeProvincialItem(
      prov,
      input.catalog.items,
      input.todayIso,
      generatedAt,
      input.firstSeenMap,
    );
    byId.set(finalized.id, finalized);
  }

  const competitions = Array.from(byId.values()).sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const provincialCount = competitions.filter((c) => c.sourceId === 'liaoning_provincial').length;
  const dualMatches = matchDualCompetitions(competitions);

  const noticesByCatalog = new Map<string, string[]>();
  for (const comp of competitions) {
    if (comp.year === currentYear && comp.catalogId) {
      const list = noticesByCatalog.get(comp.catalogId);
      if (list) {
        list.push(comp.id);
      } else {
        noticesByCatalog.set(comp.catalogId, [comp.id]);
      }
    }
  }

  const updatedCatalog: CatalogDocument = {
    ...input.catalog,
    generatedAt,
    items: input.catalog.items.map((item) => ({
      ...item,
      matchedCompetitionIds: (noticesByCatalog.get(item.id) ?? []).slice().sort(),
    })),
  };

  const schoolCount = competitions.filter((c) => c.sourceId === 'liaodong_school').length;
  const activeCount = competitions.filter(
    (c) => c.status === 'ongoing' || c.status === 'upcoming',
  ).length;
  const whitelistCount = competitions.filter((c) => c.inNationalWhitelist).length;

  const meta: MetaDocument = {
    schemaVersion: '1.0',
    generatedAt,
    timezone: 'Asia/Shanghai',
    counts: {
      total: competitions.length,
      dualMatches: dualMatches.length,
      active: activeCount,
      whitelistMatched: whitelistCount,
    },
    sources: [
      { ...input.schoolSourceMeta, count: schoolCount },
      { ...input.provincialSourceMeta, count: provincialCount },
    ],
  };

  return {
    meta,
    competitions: {
      schemaVersion: '1.0',
      generatedAt,
      competitions,
      dualMatches,
    },
    catalog: updatedCatalog,
    announcements: input.announcements,
    dataMode: input.dataMode ?? 'native',
    isMockFallback: false,
    hasBackendIcs: true,
  };
}
