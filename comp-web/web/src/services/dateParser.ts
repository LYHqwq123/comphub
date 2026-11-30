import type { StatusId } from '../types/contract';

const DATE_TOKEN_FULL =
  /^(20\d{2})[-./年](\d{1,2})[-./月](\d{1,2})日?(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/;
export const YEAR_RE = /20\d{2}/;

export function isoDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = DATE_TOKEN_FULL.exec(raw.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== m - 1 ||
    probe.getUTCDate() !== d
  ) {
    return null;
  }
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function inferStatus(
  todayIso: string,
  start: string | null,
  end: string | null,
  text = '',
): StatusId {
  if (end && end < todayIso) return 'ended';
  if (/报名结束|已截止|已结束/.test(text)) return 'ended';
  if (/报名进行中|正在报名|报名中|进行中/.test(text)) return 'ongoing';
  if (start && start > todayIso) return 'upcoming';
  if (start && end) return 'ongoing';
  if (/未开始|即将开始/.test(text)) return 'upcoming';
  return 'unknown';
}

export function competitionYear(
  title: string,
  dates: { startDate?: string | null; endDate?: string | null; registrationDeadline?: string | null },
): number | null {
  const titleMatch = YEAR_RE.exec(title);
  if (titleMatch) return Number(titleMatch[0]);
  for (const key of ['startDate', 'endDate', 'registrationDeadline'] as const) {
    const value = dates[key];
    if (value) return Number(value.slice(0, 4));
  }
  return null;
}

export function shanghaiNowIso(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const pick = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hh = pick('hour') === '24' ? '00' : pick('hour');
  return `${pick('year')}-${pick('month')}-${pick('day')}T${hh}:${pick('minute')}:${pick('second')}+08:00`;
}
