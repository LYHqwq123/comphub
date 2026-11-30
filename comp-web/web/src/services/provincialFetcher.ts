import type { CompetitionItem, SourceMeta } from '../types/contract';
import { YEAR_RE, competitionYear, inferStatus, isoDate } from './dateParser';
import { nativeGetText } from './nativeBridge';

export const PROVINCIAL_HOME = 'https://cxcy.upln.cn/match';
export const PROVINCIAL_ENDPOINT = 'https://cxcy.upln.cn/provincial/match/competition/queryOngoing';
export const PROVINCIAL_DETAIL_ENDPOINT = 'https://cxcy.upln.cn/provincial/match/competition/detail';

export const PROVINCIAL_SOURCE: Omit<
  SourceMeta,
  'status' | 'count' | 'fetchedAt' | 'degradedFromCache' | 'message'
> = {
  id: 'liaoning_provincial',
  name: '辽宁省大创竞赛平台',
  category: 'provincial',
  homeUrl: PROVINCIAL_HOME,
};

export class ProvincialSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProvincialSourceError';
  }
}

export function queryYears(todayIso: string): number[] {
  const year = Number(todayIso.slice(0, 4));
  const month = Number(todayIso.slice(5, 7));
  if (month <= 2) return [year - 1, year];
  if (month >= 11) return [year, year + 1];
  return [year];
}

function optionalText(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed && trimmed !== 'null') return trimmed;
  }
  return null;
}

export interface ProvincialRawRecord {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  sourceName: string;
  sourceCategory: 'provincial';
  organizer: string | null;
  year: number | null;
  status: CompetitionItem['status'];
  registrationDeadline: null;
  registrationDeadlineRaw: null;
  startDate: string | null;
  endDate: string | null;
  scheduleText: string | null;
}

export function parseProvincialPage(
  body: string,
  todayIso: string,
  pageNo?: number,
  queryYear?: number,
): { rows: ProvincialRawRecord[]; total: number } {
  let root: unknown;
  try {
    root = JSON.parse(body);
  } catch {
    throw new ProvincialSourceError('省赛接口返回非 JSON 内容');
  }
  if (!root || typeof root !== 'object' || (root as { success?: unknown }).success !== true) {
    throw new ProvincialSourceError('省赛接口返回失败');
  }
  const codeStr = String((root as { code?: unknown }).code ?? '');
  if (codeStr.startsWith('4') || codeStr.startsWith('5')) {
    throw new ProvincialSourceError('省赛接口返回错误码');
  }
  const result = (root as { result?: unknown }).result;
  if (
    !result ||
    typeof result !== 'object' ||
    !Array.isArray((result as { records?: unknown }).records)
  ) {
    throw new ProvincialSourceError('省赛接口缺少 records');
  }

  const typedResult = result as { records: unknown[]; total?: unknown; current?: unknown };
  const records = typedResult.records;
  const total = typedResult.total;
  if (typeof total !== 'number' || !Number.isInteger(total) || total < records.length) {
    throw new ProvincialSourceError('省赛接口分页总数异常');
  }
  if (
    pageNo !== undefined &&
    'current' in typedResult &&
    String(typedResult.current) !== String(pageNo)
  ) {
    throw new ProvincialSourceError('省赛接口返回了错误页码');
  }

  const rows: ProvincialRawRecord[] = [];
  for (const record of records) {
    if (!record || typeof record !== 'object') {
      throw new ProvincialSourceError('省赛接口记录格式异常');
    }
    const rec = record as Record<string, unknown>;
    const rawId = rec.id;
    const key = typeof rawId === 'number' && Number.isInteger(rawId) ? String(rawId) : optionalText(rawId);
    let title = optionalText(rec.name);
    if (!key || !title) {
      throw new ProvincialSourceError('省赛记录缺少 id 或赛事名称');
    }
    const yearValue = String(rec.year ?? '');
    const year = /^\d{4}$/.test(yearValue) && YEAR_RE.test(yearValue) ? Number(yearValue) : null;
    if (year && !YEAR_RE.test(title)) {
      title = `${year}年${title}`;
    }
    const start = optionalText(rec.startTime);
    const end = optionalText(rec.endTime);
    const schedule = [start, end].filter((v): v is string => Boolean(v)).join(' 至 ');
    const startDate = isoDate(start);
    const endDate = isoDate(end);

    rows.push({
      id: `provincial:${key}`,
      title,
      url: `${PROVINCIAL_HOME}/details?${new URLSearchParams({ comId: key }).toString()}`,
      sourceId: PROVINCIAL_SOURCE.id,
      sourceName: PROVINCIAL_SOURCE.name,
      sourceCategory: 'provincial',
      organizer: optionalText(rec.organizer),
      year: year ?? competitionYear(title, { startDate, endDate }) ?? queryYear ?? null,
      status: inferStatus(todayIso, startDate, endDate),
      registrationDeadline: null,
      registrationDeadlineRaw: null,
      startDate,
      endDate,
      scheduleText: schedule ? `比赛时间：${schedule}` : null,
    });
  }
  return { rows, total };
}

async function fetchTextWithRetry(url: string): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await nativeGetText(url, { timeoutMs: 15_000, disableRedirects: true });
      if (res.status >= 300 && res.status < 400) {
        throw new ProvincialSourceError('公开列表发生重定向');
      }
      if (res.status >= 400 && res.status < 500) {
        throw new ProvincialSourceError(`HTTP ${res.status}`);
      }
      if (res.status >= 500 || res.status === 0) {
        throw new ProvincialSourceError(`HTTP ${res.status}`);
      }
      return res.text;
    } catch (err) {
      lastError = err;
      if (err instanceof ProvincialSourceError && err.message.startsWith('HTTP 4')) {
        throw err;
      }
      if (err instanceof ProvincialSourceError && err.message === '公开列表发生重定向') {
        throw err;
      }
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
    }
  }
  const msg = lastError instanceof Error ? lastError.message : '网络请求失败';
  throw new ProvincialSourceError(msg);
}

async function fetchProvincialYear(year: number, todayIso: string): Promise<ProvincialRawRecord[]> {
  const rows = new Map<string, ProvincialRawRecord>();
  let expectedTotal: number | null = null;

  for (let pageNo = 1; pageNo <= 100; pageNo++) {
    const params = new URLSearchParams({
      year: String(year),
      code: '3',
      pageNo: String(pageNo),
      pageSize: '50',
      column: 'createTime',
      order: 'desc',
    });
    const body = await fetchTextWithRetry(`${PROVINCIAL_ENDPOINT}?${params.toString()}`);
    const { rows: batch, total } = parseProvincialPage(body, todayIso, pageNo, year);
    if (total > 5000 || (expectedTotal !== null && total !== expectedTotal)) {
      throw new ProvincialSourceError(`${year} 年省赛分页总数异常`);
    }
    expectedTotal = total;
    const prevSize = rows.size;
    for (const row of batch) {
      rows.set(row.id, row);
    }
    if (rows.size === total) {
      return Array.from(rows.values());
    }
    if (rows.size <= prevSize || rows.size > total) {
      throw new ProvincialSourceError(`${year} 年省赛分页未前进或记录数超过声明总数`);
    }
  }
  throw new ProvincialSourceError(`${year} 年省赛超过 100 页，列表不完整`);
}

export async function fetchProvincialLive(todayIso: string): Promise<{
  rows: ProvincialRawRecord[];
  message: string;
}> {
  const years = queryYears(todayIso);
  const currentYear = Number(todayIso.slice(0, 4));
  const merged = new Map<string, ProvincialRawRecord>();

  for (const year of years) {
    const yearRows = await fetchProvincialYear(year, todayIso);
    for (const row of yearRows) {
      if (!merged.has(row.id) || year === currentYear) {
        merged.set(row.id, row);
      }
    }
  }

  return {
    rows: Array.from(merged.values()),
    message: `手机端直连已同步 ${years.join('–')} 年公开省赛 ${merged.size} 项`,
  };
}
