import { AWARD_LEVEL_OPTIONS, CATEGORIES } from '../constants/taxonomy';
import type {
  AdminSyncConfig, AiConfig, AiSummaryEntry, AppearanceConfig, AwardLevel, CategoryId,
  CustomBookmark, ManualAwardEntry, ManualAwardScope, ParticipationRecord,
  ProvincialAwardRecord, ProvincialAwardStore, ReminderConfig, RemoteSourceConfig,
  TeamMemberInfo, TeamProfile, UserBackupPayload,
} from '../types/contract';
import { sanitizeHttpUrl } from '../utils/filters';
import { maskPersonName, sanitizeDesensitizedText } from '../utils/privacy';

type Parser<T> = (value: unknown, path: string) => T;
type JsonObject = Record<string, unknown>;
const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
const AWARD_IDS = AWARD_LEVEL_OPTIONS.map((a) => a.id);
const MANUAL_SCOPES = ['national', 'provincial', 'school'] as const;
const PROVINCIAL_STATUSES = [
  'CERTIFICATE_PUBLISHED', 'CERTIFICATE_PENDING', 'AWARDED_LEGACY', 'FINALIST',
  'WAIT_PUBLICITY', 'NOT_AWARDED', 'REGISTERED',
] as const;

function invalid(path: string, reason: string): never {
  // Report the location, never the value: config fields can contain credentials.
  throw new Error(`备份字段 ${path} 无效：${reason}`);
}

function object(value: unknown, path: string): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path, '应为对象');
  return value as JsonObject;
}

function text(value: unknown, path: string, fallback?: string): string {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'string') invalid(path, '应为文字');
  return value;
}

function identifier(value: unknown, path: string): string {
  const result = text(value, path);
  if (!result.trim() || ['__proto__', 'constructor', 'prototype'].includes(result)) {
    invalid(path, '缺少有效标识');
  }
  return result;
}

function boolean(value: unknown, path: string, fallback?: boolean): boolean {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'boolean') invalid(path, '应为布尔值');
  return value;
}

function number(value: unknown, path: string, min: number, max: number, integer = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max ||
      (integer && !Number.isInteger(value))) invalid(path, '数字超出允许范围');
  return value;
}

function choice<T extends string>(value: unknown, path: string, options: readonly T[]): T {
  if (typeof value !== 'string' || !options.includes(value as T)) invalid(path, '未知选项');
  return value as T;
}

function optional<T>(value: unknown, path: string, parse: Parser<T>): T | undefined {
  return value === undefined ? undefined : parse(value, path);
}

function nullableText(value: unknown, path: string): string | null {
  return value === null || value === undefined ? null : text(value, path);
}

function timestamp(value: unknown, path: string): string {
  const result = text(value, path);
  if (!result.trim() || !Number.isFinite(Date.parse(result))) invalid(path, '时间格式无效');
  return result;
}

function date(value: unknown, path: string): string {
  const result = text(value, path);
  if (result === '') return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result)) invalid(path, '日期应为 YYYY-MM-DD');
  const parsed = new Date(`${result}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== result) {
    invalid(path, '日期不存在');
  }
  return result;
}

function nullableDate(value: unknown, path: string): string | null {
  return value === null || value === undefined ? null : date(value, path) || null;
}

function nullableYear(value: unknown, path: string): number | null {
  return value === null || value === undefined ? null : number(value, path, 1000, 9999, true);
}

function url(value: unknown, path: string): string {
  const result = text(value, path);
  if (!result) return '';
  const safe = sanitizeHttpUrl(result);
  if (!safe) invalid(path, '网址应使用 http:// 或 https://');
  return safe;
}

function list<T>(value: unknown, path: string, parse: Parser<T>): T[] {
  if (!Array.isArray(value)) invalid(path, '应为数组');
  return value.map((item, i) => parse(item, `${path}[${i}]`));
}

function entries<T>(value: unknown, path: string, parse: Parser<T>): Record<string, T> {
  return Object.fromEntries(Object.entries(object(value, path)).map(([key, item]) => [
    identifier(key, `${path}.id`), parse(item, `${path}.${key}`),
  ]));
}

function identifiedList<T extends { id: string }>(value: unknown, path: string, parse: Parser<T>): T[] {
  const parsed = list(value, path, parse);
  if (new Set(parsed.map((item) => item.id)).size !== parsed.length) invalid(path, '记录标识重复');
  return parsed;
}

export function parseBookmark(value: unknown, path: string): CustomBookmark {
  const v = object(value, path);
  const result: CustomBookmark = {
    id: identifier(v.id, `${path}.id`),
    name: identifier(v.name, `${path}.name`),
    url: url(v.url, `${path}.url`),
    category: choice<CategoryId>(v.category, `${path}.category`, CATEGORY_IDS),
    note: optional(v.note, `${path}.note`, text),
    registrationDeadline: nullableDate(v.registrationDeadline, `${path}.registrationDeadline`),
    startDate: nullableDate(v.startDate, `${path}.startDate`),
    endDate: nullableDate(v.endDate, `${path}.endDate`),
    createdAt: timestamp(v.createdAt, `${path}.createdAt`),
  };
  if (result.startDate && result.endDate && result.endDate < result.startDate) {
    invalid(`${path}.endDate`, '结束日期早于开始日期');
  }
  return result;
}

function parseParticipation(value: unknown, path: string): ParticipationRecord {
  const v = object(value, path);
  return {
    stage: choice(v.stage, `${path}.stage`, ['interested', 'preparing', 'registered', 'submitted', 'awarded']),
    schoolRegistered: boolean(v.schoolRegistered, `${path}.schoolRegistered`, false),
    provincialRegistered: boolean(v.provincialRegistered, `${path}.provincialRegistered`, false),
    note: text(v.note, `${path}.note`, ''),
    awardLevel: optional(v.awardLevel, `${path}.awardLevel`, (x, p) => choice(x, p, [...AWARD_IDS, ''])),
    awardDate: optional(v.awardDate, `${path}.awardDate`, date),
    teamRole: optional(v.teamRole, `${path}.teamRole`, text),
    advisor: optional(v.advisor, `${path}.advisor`, text),
    updatedAt: timestamp(v.updatedAt, `${path}.updatedAt`),
  };
}

export function parseManualAward(value: unknown, path: string): ManualAwardEntry {
  const v = object(value, path);
  if (v.userUploaded !== undefined && v.userUploaded !== true) invalid(`${path}.userUploaded`, '应为手动记录');
  return {
    id: identifier(v.id, `${path}.id`),
    scope: choice(v.scope, `${path}.scope`, MANUAL_SCOPES) as ManualAwardScope,
    competitionTitle: sanitizeDesensitizedText(identifier(v.competitionTitle, `${path}.competitionTitle`)),
    projectName: sanitizeDesensitizedText(text(v.projectName, `${path}.projectName`, '')),
    awardLevel: choice<AwardLevel>(v.awardLevel, `${path}.awardLevel`, AWARD_IDS),
    awardLevelText: sanitizeDesensitizedText(text(v.awardLevelText, `${path}.awardLevelText`, '')),
    awardDate: date(v.awardDate ?? '', `${path}.awardDate`),
    year: nullableYear(v.year, `${path}.year`),
    teamRole: sanitizeDesensitizedText(text(v.teamRole, `${path}.teamRole`, '')),
    advisorMasked: maskPersonName(text(v.advisorMasked, `${path}.advisorMasked`, '')),
    note: sanitizeDesensitizedText(text(v.note, `${path}.note`, '')),
    linkedCompetitionId: nullableText(v.linkedCompetitionId, `${path}.linkedCompetitionId`),
    legacyProvincialRecordId: optional(v.legacyProvincialRecordId, `${path}.legacyProvincialRecordId`, identifier),
    userUploaded: true,
    createdAt: timestamp(v.createdAt, `${path}.createdAt`),
    updatedAt: timestamp(v.updatedAt, `${path}.updatedAt`),
  };
}

function parseProvincialRecord(value: unknown, path: string): ProvincialAwardRecord {
  const v = object(value, path);
  return {
    id: identifier(v.id, `${path}.id`),
    competitionId: text(v.competitionId, `${path}.competitionId`),
    itemId: identifier(v.itemId, `${path}.itemId`),
    year: nullableYear(v.year, `${path}.year`),
    competitionName: text(v.competitionName, `${path}.competitionName`),
    projectName: text(v.projectName, `${path}.projectName`),
    trackName: nullableText(v.trackName, `${path}.trackName`),
    awardLevelName: nullableText(v.awardLevelName, `${path}.awardLevelName`),
    awardLevel: choice(v.awardLevel, `${path}.awardLevel`, [...AWARD_IDS, '']),
    isAwarded: boolean(v.isAwarded, `${path}.isAwarded`),
    statusCode: choice(v.statusCode, `${path}.statusCode`, PROVINCIAL_STATUSES),
    statusText: text(v.statusText, `${path}.statusText`),
    awardDate: nullableDate(v.awardDate, `${path}.awardDate`),
    certificateNoMasked: nullableText(v.certificateNoMasked, `${path}.certificateNoMasked`),
    competitionStatus: nullableText(v.competitionStatus, `${path}.competitionStatus`),
    canDownload: boolean(v.canDownload, `${path}.canDownload`),
    sourceKind: choice(v.sourceKind, `${path}.sourceKind`, ['match', 'annual']),
    syncedAt: timestamp(v.syncedAt, `${path}.syncedAt`),
  };
}

function parseProvincialStore(value: unknown, path: string): ProvincialAwardStore {
  const v = object(value, path);
  return {
    syncedAt: v.syncedAt == null ? null : timestamp(v.syncedAt, `${path}.syncedAt`),
    accountLabel: text(v.accountLabel, `${path}.accountLabel`, ''),
    yearsScanned: list(v.yearsScanned ?? [], `${path}.yearsScanned`, (x, p) => number(x, p, 1000, 9999, true)),
    records: identifiedList(v.records, `${path}.records`, parseProvincialRecord),
  };
}

function parseReminder(value: unknown, path: string): ReminderConfig {
  const v = object(value, path);
  return {
    enabled: boolean(v.enabled, `${path}.enabled`),
    leadDays: Array.from(new Set(list(v.leadDays, `${path}.leadDays`, (x, p) => number(x, p, 0, 30, true)))),
    notifyHour: number(v.notifyHour, `${path}.notifyHour`, 0, 23, true),
  };
}

function parseRemote(value: unknown, path: string): RemoteSourceConfig {
  const v = object(value, path);
  return { primaryBaseUrl: url(v.primaryBaseUrl, `${path}.primaryBaseUrl`), mirrorBaseUrl: url(v.mirrorBaseUrl, `${path}.mirrorBaseUrl`) };
}

function parseAi(value: unknown, path: string): AiConfig {
  const v = object(value, path);
  return {
    presetId: choice(v.presetId, `${path}.presetId`, ['deepseek', 'siliconflow', 'qwen', 'zhipu', 'kimi', 'openai', 'custom']),
    baseUrl: url(v.baseUrl, `${path}.baseUrl`),
    apiKey: text(v.apiKey, `${path}.apiKey`),
    model: text(v.model, `${path}.model`),
    temperature: number(v.temperature, `${path}.temperature`, 0, 2),
  };
}

function parseSummary(value: unknown, path: string): AiSummaryEntry {
  const v = object(value, path);
  return {
    key: identifier(v.key, `${path}.key`), title: text(v.title, `${path}.title`),
    summaryMarkdown: text(v.summaryMarkdown, `${path}.summaryMarkdown`), model: text(v.model, `${path}.model`),
    createdAt: timestamp(v.createdAt, `${path}.createdAt`),
    sourceExcerptLength: number(v.sourceExcerptLength, `${path}.sourceExcerptLength`, 0, Number.MAX_SAFE_INTEGER, true),
  };
}

function parseAppearance(value: unknown, path: string): AppearanceConfig {
  const v = object(value, path);
  return {
    preset: choice(v.preset, `${path}.preset`, ['axolotl', 'glacier', 'obsidian', 'minimal']),
    glass: choice(v.glass, `${path}.glass`, ['clear', 'frosted', 'solid']),
  };
}

function parseTeamMember(value: unknown, path: string): TeamMemberInfo {
  const v = object(value, path);
  return {
    id: identifier(v.id, `${path}.id`),
    role: text(v.role, `${path}.role`, ''),
    name: text(v.name, `${path}.name`, ''),
    studentId: text(v.studentId, `${path}.studentId`, ''),
    majorClass: text(v.majorClass, `${path}.majorClass`, ''),
    phone: text(v.phone, `${path}.phone`, ''),
    email: text(v.email, `${path}.email`, ''),
  };
}

export function parseTeamProfile(value: unknown, path: string): TeamProfile {
  const v = object(value, path);
  return {
    id: identifier(v.id, `${path}.id`),
    teamName: identifier(v.teamName, `${path}.teamName`),
    school: text(v.school, `${path}.school`, ''),
    college: text(v.college, `${path}.college`, ''),
    advisorName: text(v.advisorName, `${path}.advisorName`, ''),
    advisorTitle: text(v.advisorTitle, `${path}.advisorTitle`, ''),
    advisorPhone: text(v.advisorPhone, `${path}.advisorPhone`, ''),
    advisorEmail: text(v.advisorEmail, `${path}.advisorEmail`, ''),
    members: identifiedList(v.members ?? [], `${path}.members`, parseTeamMember),
    note: text(v.note, `${path}.note`, ''),
    createdAt: timestamp(v.createdAt, `${path}.createdAt`),
    updatedAt: timestamp(v.updatedAt, `${path}.updatedAt`),
  };
}

function parseAdmin(value: unknown, path: string): AdminSyncConfig {
  const v = object(value, path);
  return {
    repo: text(v.repo, `${path}.repo`), branch: text(v.branch, `${path}.branch`),
    githubToken: text(v.githubToken, `${path}.githubToken`), apiBaseUrl: url(v.apiBaseUrl, `${path}.apiBaseUrl`),
    lastPushedAt: v.lastPushedAt == null ? null : timestamp(v.lastPushedAt, `${path}.lastPushedAt`),
    lastPushedCount: number(v.lastPushedCount, `${path}.lastPushedCount`, 0, Number.MAX_SAFE_INTEGER, true),
    lastCommitUrl: v.lastCommitUrl == null ? null : url(v.lastCommitUrl, `${path}.lastCommitUrl`),
    lastContentHash: nullableText(v.lastContentHash, `${path}.lastContentHash`),
  };
}

interface BackupDefaults {
  aiConfig: AiConfig;
  reminderConfig: ReminderConfig;
  remoteSourceConfig: RemoteSourceConfig;
  exportedAt: string;
}

/** Parse the entire file before any restore callback can replace persisted state. */
export function validateUserBackup(rawText: string, defaults: BackupDefaults): UserBackupPayload {
  let parsed: unknown;
  try { parsed = JSON.parse(rawText); } catch { throw new Error('备份文件不是有效的 JSON 格式'); }
  const v = object(parsed, 'root');
  const schemaVersion = text(v.schemaVersion, 'schemaVersion', '1.0');
  if (!/^1\.\d+$/.test(schemaVersion)) invalid('schemaVersion', '不支持的备份版本');
  return {
    schemaVersion,
    exportedAt: v.exportedAt === undefined ? defaults.exportedAt : timestamp(v.exportedAt, 'exportedAt'),
    favoriteIds: Array.from(new Set(list(v.favoriteIds, 'favoriteIds', identifier))),
    participation: entries(v.participation ?? {}, 'participation', parseParticipation),
    bookmarks: identifiedList(v.bookmarks, 'bookmarks', parseBookmark),
    focusCategories: list(v.focusCategories ?? [], 'focusCategories', (x, p) => choice<CategoryId>(x, p, CATEGORY_IDS)),
    applyFocusOnStart: boolean(v.applyFocusOnStart, 'applyFocusOnStart', false),
    reminderConfig: parseReminder({ ...defaults.reminderConfig, ...optionalObject(v.reminderConfig, 'reminderConfig') }, 'reminderConfig'),
    remoteSourceConfig: parseRemote({ ...defaults.remoteSourceConfig, ...optionalObject(v.remoteSourceConfig, 'remoteSourceConfig') }, 'remoteSourceConfig'),
    aiConfig: optional(v.aiConfig, 'aiConfig', (x, p) => parseAi({ ...defaults.aiConfig, ...object(x, p) }, p)),
    manualAwards: optional(v.manualAwards, 'manualAwards', (x, p) => identifiedList(x, p, parseManualAward)),
    provincialAwardStore: optional(v.provincialAwardStore, 'provincialAwardStore', parseProvincialStore),
    teamProfiles: optional(v.teamProfiles, 'teamProfiles', (x, p) => identifiedList(x, p, parseTeamProfile)),
  };
}

function optionalObject(value: unknown, path: string): JsonObject {
  return value === undefined ? {} : object(value, path);
}

function recoverList<T>(value: unknown, parse: Parser<T>): T[] {
  if (!Array.isArray(value)) return [];
  const result: T[] = [];
  for (const item of value) {
    try { result.push(parse(item, 'local')); } catch { /* Keep the other valid records. */ }
  }
  return result;
}

function recoverIdentifiedList<T extends { id: string }>(value: unknown, parse: Parser<T>): T[] {
  const seen = new Set<string>();
  return recoverList(value, parse).filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function recoverEntries<T>(value: unknown, parse: Parser<T>): Record<string, T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
    try { return [[identifier(key, 'local.id'), parse(item, 'local')]]; } catch { return []; }
  }));
}

function recoverConfig<T extends object>(value: unknown, fallback: T, parse: Parser<T>): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
  let result = fallback;
  for (const key of Object.keys(fallback)) {
    if (!Object.hasOwn(value, key)) continue;
    try { result = parse({ ...result, [key]: (value as JsonObject)[key] }, 'local'); } catch { /* Keep this field's default. */ }
  }
  return result;
}

/** Existing local data is untrusted too; discard bad records, not the whole usable collection. */
export function recoverStoredUserState<T>(key: string, value: unknown, fallback: T): T {
  let recovered: unknown;
  switch (key) {
    case 'comphub:favorites:v1':
    case 'comphub:dismissed-announcements:v1': recovered = recoverList(value, identifier); break;
    case 'comphub:bookmarks:v1': recovered = recoverIdentifiedList(value, parseBookmark); break;
    case 'comphub:participation:v1': recovered = recoverEntries(value, parseParticipation); break;
    case 'comphub:manual-awards:v1': recovered = recoverIdentifiedList(value, parseManualAward); break;
    case 'comphub:focus-categories:v1': recovered = recoverList(value, (x, p) => choice(x, p, CATEGORY_IDS)); break;
    case 'comphub:focus-auto:v1':
    case 'comphub:dev-unlocked:v1': recovered = typeof value === 'boolean' ? value : fallback; break;
    case 'comphub:ai-cache:v1': recovered = recoverEntries(value, parseSummary); break;
    case 'comphub:ai-config:v1': recovered = recoverConfig(value, fallback as AiConfig, parseAi); break;
    case 'comphub:reminder-config:v1': recovered = recoverConfig(value, fallback as ReminderConfig, parseReminder); break;
    case 'comphub:remote-source:v1': recovered = recoverConfig(value, fallback as RemoteSourceConfig, parseRemote); break;
    case 'comphub:admin-sync:v1': recovered = recoverConfig(value, fallback as AdminSyncConfig, parseAdmin); break;
    case 'comphub:appearance:v1': recovered = recoverConfig(value, fallback as AppearanceConfig, parseAppearance); break;
    case 'comphub:team-profiles:v1': recovered = recoverIdentifiedList(value, parseTeamProfile); break;
    case 'comphub:seen:v1': {
      try {
        const v = object(value, 'local');
        recovered = { ids: recoverList(v.ids, identifier), acknowledgedAt: timestamp(v.acknowledgedAt, 'local.acknowledgedAt') };
      } catch { recovered = fallback; }
      break;
    }
    case 'comphub:provincial-awards:v1': {
      try {
        const v = object(value, 'local');
        recovered = {
          syncedAt: typeof v.syncedAt === 'string' && Number.isFinite(Date.parse(v.syncedAt)) ? v.syncedAt : null,
          accountLabel: typeof v.accountLabel === 'string' ? v.accountLabel : '',
          yearsScanned: recoverList(v.yearsScanned, (x, p) => number(x, p, 1000, 9999, true)),
          records: recoverIdentifiedList(v.records, parseProvincialRecord),
        };
      } catch { recovered = fallback; }
      break;
    }
    default: recovered = value;
  }
  return recovered as T;
}
