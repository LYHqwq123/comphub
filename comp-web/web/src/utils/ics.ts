import type { CompetitionItem } from '../types/contract';
import { CATEGORY_MAP, TIER_MAP } from '../constants/taxonomy';
import { addDaysIso, parseIsoParts } from './dates';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** RFC 5545 75-octet UTF-8 line folding using CRLF + single space continuation. */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const segments: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      segments.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      limit = 75;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) segments.push(current);
  return segments.join('\r\n');
}

function toIcsDate(iso: string): string | null {
  const parts = parseIsoParts(iso);
  if (!parts) return null;
  return `${parts.y}${String(parts.m).padStart(2, '0')}${String(parts.d).padStart(2, '0')}`;
}

function formatUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function sanitizeUidToken(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]/g, '-');
}

/**
 * Generates an RFC 5545 compliant .ics calendar strictly from real scheduled competitions
 * (never emits catalog typical-month estimates).
 */
export function buildIcsContent(
  competitions: CompetitionItem[],
  calendarName = 'CompHub 高校竞赛日历',
): string {
  const stamp = formatUtcStamp(new Date());
  const rawLines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CompHub//Competition Calendar//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:Asia/Shanghai',
  ];

  for (const item of competitions) {
    const categoryText = item.categories.map((c) => CATEGORY_MAP[c]?.label ?? c).join(' / ');
    const tierText = TIER_MAP[item.tier]?.label ?? item.tier;
    const descParts = [
      `来源：${item.sourceName}`,
      item.organizer ? `主办方：${item.organizer}` : null,
      `参考级别：${tierText}${item.inNationalWhitelist ? '（高教学会白名单）' : ''}`,
      `学科类型：${categoryText}`,
      item.scheduleText,
      `详情链接：${item.url}`,
    ].filter(Boolean);
    const description = escapeIcsText(descParts.join('\n'));
    const uidBase = sanitizeUidToken(item.id);

    if (item.registrationDeadline) {
      const dlStart = toIcsDate(item.registrationDeadline);
      const dlEndIso = addDaysIso(item.registrationDeadline, 1);
      const dlEnd = dlEndIso ? toIcsDate(dlEndIso) : null;
      if (dlStart && dlEnd) {
        rawLines.push(
          'BEGIN:VEVENT',
          `UID:${uidBase}-deadline@comphub`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${dlStart}`,
          `DTEND;VALUE=DATE:${dlEnd}`,
          `SUMMARY:${escapeIcsText(`[报名截止] ${item.title}`)}`,
          `DESCRIPTION:${description}`,
          `URL:${item.url}`,
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${escapeIcsText(`3 天后报名截止：${item.title}`)}`,
          'TRIGGER:-P3D',
          'END:VALARM',
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${escapeIcsText(`明天报名截止：${item.title}`)}`,
          'TRIGGER:-P1D',
          'END:VALARM',
          'END:VEVENT',
        );
      }
    }

    if (item.startDate) {
      const evStart = toIcsDate(item.startDate);
      const inclusiveEnd = item.endDate && item.endDate >= item.startDate ? item.endDate : item.startDate;
      const exclusiveEndIso = addDaysIso(inclusiveEnd, 1);
      const evEnd = exclusiveEndIso ? toIcsDate(exclusiveEndIso) : null;
      if (evStart && evEnd) {
        rawLines.push(
          'BEGIN:VEVENT',
          `UID:${uidBase}-event@comphub`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${evStart}`,
          `DTEND;VALUE=DATE:${evEnd}`,
          `SUMMARY:${escapeIcsText(`[比赛] ${item.title}`)}`,
          `DESCRIPTION:${description}`,
          `URL:${item.url}`,
          'END:VEVENT',
        );
      }
    }
  }

  rawLines.push('END:VCALENDAR');
  return rawLines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function downloadIcsFile(
  competitions: CompetitionItem[],
  filename = 'comphub-calendar.ics',
  calendarName = 'CompHub 高校竞赛日历',
): boolean {
  const scheduled = competitions.filter((c) => Boolean(c.registrationDeadline || c.startDate));
  if (scheduled.length === 0) return false;
  const content = buildIcsContent(scheduled, calendarName);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return true;
}
