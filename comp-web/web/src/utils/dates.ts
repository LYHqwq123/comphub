import type { CompetitionItem } from '../types/contract';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function todayShanghaiIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function parseIsoParts(iso: string | null | undefined): { y: number; m: number; d: number } | null {
  if (!iso) return null;
  const match = ISO_DATE_RE.exec(iso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

export function toUtcDayNumber(iso: string): number | null {
  const parts = parseIsoParts(iso);
  if (!parts) return null;
  return Math.floor(Date.UTC(parts.y, parts.m - 1, parts.d) / 86_400_000);
}

export function addDaysIso(iso: string, delta: number): string | null {
  const parts = parseIsoParts(iso);
  if (!parts) return null;
  const date = new Date(Date.UTC(parts.y, parts.m - 1, parts.d + delta));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntil(targetIso: string | null | undefined, todayIso: string): number | null {
  if (!targetIso) return null;
  const target = toUtcDayNumber(targetIso);
  const today = toUtcDayNumber(todayIso);
  if (target === null || today === null) return null;
  return target - today;
}

export function formatDeadlineCountdown(
  deadlineIso: string | null | undefined,
  todayIso: string,
): { text: string; urgent: boolean; expired: boolean } | null {
  const diff = daysUntil(deadlineIso, todayIso);
  if (diff === null) return null;
  if (diff < 0) return { text: '报名已截止', urgent: false, expired: true };
  if (diff === 0) return { text: '今天截止', urgent: true, expired: false };
  if (diff <= 7) return { text: `距截止 ${diff} 天`, urgent: true, expired: false };
  return { text: `距截止 ${diff} 天`, urgent: false, expired: false };
}

export function formatScheduleCountdown(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  todayIso: string,
): { text: string; urgent: boolean } | null {
  const startDiff = daysUntil(startIso, todayIso);
  const endDiff = daysUntil(endIso, todayIso);
  if (startDiff !== null && startDiff > 0) {
    return { text: `${startDiff} 天后开始`, urgent: startDiff <= 7 };
  }
  if (endDiff !== null && endDiff >= 0 && (startDiff === null || startDiff <= 0)) {
    if (endDiff === 0) return { text: '今日结束', urgent: true };
    return { text: `进行中 · 剩 ${endDiff} 天`, urgent: endDiff <= 7 };
  }
  return null;
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

/** Builds a Monday-first 6-week (or 5-week) month grid. */
export function buildMonthGrid(year: number, month: number, todayIso: string): CalendarCell[] {
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Convert Sun=0..Sat=6 to Mon=0..Sun=6
  const startOffset = (firstDay.getUTCDay() + 6) % 7;
  const totalCells = startOffset + daysInMonth <= 35 ? 35 : 42;

  const cells: CalendarCell[] = [];
  for (let idx = 0; idx < totalCells; idx++) {
    const offsetDay = idx - startOffset + 1;
    const cellDate = new Date(Date.UTC(year, month - 1, offsetDay));
    const cy = cellDate.getUTCFullYear();
    const cm = cellDate.getUTCMonth() + 1;
    const cd = cellDate.getUTCDate();
    const iso = `${cy}-${pad2(cm)}-${pad2(cd)}`;
    cells.push({
      iso,
      day: cd,
      inCurrentMonth: cy === year && cm === month,
      isToday: iso === todayIso,
    });
  }
  return cells;
}

export interface DayMatch {
  isDeadline: boolean;
  isStart: boolean;
  isEnd: boolean;
  inRange: boolean;
}

export function competitionDayMatch(item: CompetitionItem, dayIso: string): DayMatch | null {
  const isDeadline = item.registrationDeadline === dayIso;
  const isStart = item.startDate === dayIso;
  const isEnd = item.endDate === dayIso;
  const inRange = Boolean(
    item.startDate &&
      item.endDate &&
      dayIso >= item.startDate &&
      dayIso <= item.endDate,
  );
  if (!isDeadline && !isStart && !isEnd && !inRange) return null;
  return { isDeadline, isStart, isEnd, inRange };
}

export function competitionMatchesMonth(item: CompetitionItem, year: number, month: number): boolean {
  const monthStart = `${year}-${pad2(month)}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthEnd = `${year}-${pad2(month)}-${pad2(lastDay)}`;

  if (item.registrationDeadline && item.registrationDeadline >= monthStart && item.registrationDeadline <= monthEnd) {
    return true;
  }
  if (item.startDate && item.endDate) {
    return item.startDate <= monthEnd && item.endDate >= monthStart;
  }
  if (item.startDate) {
    return item.startDate >= monthStart && item.startDate <= monthEnd;
  }
  if (item.endDate) {
    return item.endDate >= monthStart && item.endDate <= monthEnd;
  }
  return false;
}

export function competitionAnchorMonths(item: CompetitionItem, targetYear: number): number[] {
  const months = new Set<number>();
  const dl = parseIsoParts(item.registrationDeadline);
  if (dl && dl.y === targetYear) months.add(dl.m);

  const start = parseIsoParts(item.startDate);
  const end = parseIsoParts(item.endDate);
  if (start && end) {
    for (let m = 1; m <= 12; m++) {
      if (competitionMatchesMonth(item, targetYear, m)) months.add(m);
    }
  } else if (start && start.y === targetYear) {
    months.add(start.m);
  } else if (end && end.y === targetYear) {
    months.add(end.m);
  }
  return Array.from(months).sort((a, b) => a - b);
}
