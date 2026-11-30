import {
  Award,
  Bookmark,
  Bot,
  Building2,
  CalendarClock,
  CalendarPlus,
  Clock,
  ExternalLink,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { CompetitionItem, ParticipationRecord } from '../types/contract';
import { CATEGORY_MAP, STATUS_MAP, TIER_MAP } from '../constants/taxonomy';
import { PARTICIPATION_STAGES } from '../hooks/useLocalState';
import { openExternalUrl } from '../services/nativeBridge';
import { formatDeadlineCountdown, formatScheduleCountdown } from '../utils/dates';
import { downloadIcsFile } from '../utils/ics';

interface CompetitionCardProps {
  item: CompetitionItem;
  todayIso: string;
  isNew: boolean;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  participationRecord?: ParticipationRecord;
  hasAiSummary?: boolean;
  onOpenDetail?: (item: CompetitionItem) => void;
  onSummarize?: (item: CompetitionItem) => void;
  onShare?: (item: CompetitionItem) => void;
  onNotifyToast?: (msg: string) => void;
  compact?: boolean;
}

export function CompetitionCard({
  item,
  todayIso,
  isNew,
  isFavorite,
  onToggleFavorite,
  participationRecord,
  hasAiSummary = false,
  onOpenDetail,
  onSummarize,
  onShare,
  onNotifyToast,
  compact = false,
}: CompetitionCardProps) {
  const tier = TIER_MAP[item.tier];
  const status = STATUS_MAP[item.status];
  const deadlineBadge = formatDeadlineCountdown(item.registrationDeadline, todayIso);
  const scheduleBadge = formatScheduleCountdown(item.startDate, item.endDate, todayIso);
  const canExportIcs = Boolean(item.registrationDeadline || item.startDate);
  const hasRealUrl = item.url !== 'https://comp.local/custom';

  const stageMeta = participationRecord
    ? PARTICIPATION_STAGES.find((s) => s.id === participationRecord.stage)
    : undefined;

  const scheduleDisplay =
    item.scheduleText ??
    (item.startDate && item.endDate
      ? `比赛时间：${item.startDate} 至 ${item.endDate}`
      : item.startDate
        ? `比赛开始：${item.startDate}`
        : item.endDate
          ? `比赛结束：${item.endDate}`
          : null);

  const handleExportSingle = async () => {
    const safeSlug = item.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    try {
      const ok = await downloadIcsFile([item], `comphub-${safeSlug}.ics`, item.title);
      if (ok && onNotifyToast) onNotifyToast('已生成日历文件，可导入系统日历');
    } catch {
      if (onNotifyToast) onNotifyToast('导出日历失败，请稍后重试');
    }
  };

  return (
    <article
      className={`group flex min-w-0 flex-col justify-between rounded-2xl border bg-white transition-all hover:shadow-card-hover dark:bg-canvas-darkCard ${
        item.status === 'ended'
          ? 'border-stone-200/70 opacity-85 hover:opacity-100 dark:border-stone-800/80'
          : 'border-stone-200/90 hover:border-brand-300 dark:border-stone-800 dark:hover:border-brand-700'
      } ${compact ? 'p-3.5' : 'p-4 sm:p-5'}`}
    >
      <div>
        {/* Badges Row */}
        <div className="mb-2.5 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${tier.badgeClass}`}>
              {tier.label}
            </span>
            {item.inNationalWhitelist && (
              <span
                title="命中中国高等教育学会全国普通高校大学生竞赛白名单"
                className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/25"
              >
                <Award className="h-3 w-3" />
                白名单
              </span>
            )}
            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${status.badgeClass}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
              {status.label}
            </span>
            {isNew && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                <Sparkles className="h-2.5 w-2.5" />
                NEW
              </span>
            )}
            {stageMeta && (
              <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${stageMeta.badgeClass}`}>
                {stageMeta.label}
                {participationRecord?.schoolRegistered ? '·校✓' : ''}
                {participationRecord?.provincialRegistered ? '·省✓' : ''}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onToggleFavorite(item.id)}
            aria-label={isFavorite ? '取消收藏' : '收藏比赛'}
            title={isFavorite ? '已收藏，点击取消' : '收藏比赛'}
            className={`shrink-0 rounded-lg p-1.5 transition-colors ${
              isFavorite
                ? 'bg-amber-100/80 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300'
                : 'text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Title */}
        <h3 className={`${compact ? 'text-sm' : 'text-[15px]'} font-semibold leading-snug text-stone-900 dark:text-stone-50`}>
          {onOpenDetail && item.sourceCategory !== 'custom' ? (
            <button
              type="button"
              onClick={() => onOpenDetail(item)}
              className="text-left transition-colors hover:text-brand-700 dark:hover:text-brand-300"
            >
              {item.title}
            </button>
          ) : hasRealUrl ? (
            <button
              type="button"
              onClick={() => void openExternalUrl(item.url)}
              className="text-left transition-colors hover:text-brand-700 dark:hover:text-brand-300"
            >
              {item.title}
            </button>
          ) : (
            <span>{item.title}</span>
          )}
        </h3>

        {/* Organizer & Source */}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
          <span className="inline-flex items-center gap-1 font-medium text-stone-600 dark:text-stone-300">
            {item.sourceName}
          </span>
          {item.organizer && (
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-stone-400" />
              <span className="line-clamp-1">{item.organizer}</span>
            </span>
          )}
        </div>

        {/* Categories */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {item.categories.map((cat) => (
            <span
              key={cat}
              className="rounded-md bg-canvas-surface px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:bg-canvas-darkSurface dark:text-stone-300"
            >
              {CATEGORY_MAP[cat]?.label ?? cat}
            </span>
          ))}
        </div>

        {/* Dates */}
        <div className="mt-3 space-y-1.5 rounded-xl bg-canvas-light/80 p-2.5 text-xs dark:bg-canvas-darkSurface/75">
          {item.registrationDeadline ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                <span className="tabular-nums">
                  报名截止：{item.registrationDeadlineRaw || item.registrationDeadline}
                </span>
              </span>
              {deadlineBadge && (
                <span
                  className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    deadlineBadge.urgent
                      ? 'bg-rose-600 text-white'
                      : deadlineBadge.expired
                        ? 'bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                  }`}
                >
                  {deadlineBadge.text}
                </span>
              )}
            </div>
          ) : null}

          {scheduleDisplay ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-300">
                <Clock className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
                <span className="tabular-nums">{scheduleDisplay}</span>
              </span>
              {scheduleBadge && (
                <span
                  className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                    scheduleBadge.urgent
                      ? 'bg-brand-600 text-white'
                      : 'bg-brand-100/90 text-brand-800 dark:bg-brand-500/20 dark:text-brand-200'
                  }`}
                >
                  {scheduleBadge.text}
                </span>
              )}
            </div>
          ) : !item.registrationDeadline ? (
            <div className="text-stone-400 dark:text-stone-500">时间待平台公布，请打开详情页核对</div>
          ) : null}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-stone-100 pt-3 dark:border-stone-800/80">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => void handleExportSingle()}
            disabled={!canExportIcs}
            title={canExportIcs ? '导出 .ics 到系统日历' : '该赛事暂无明确日期'}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-canvas-surface hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-stone-300 dark:hover:bg-canvas-darkSurface dark:hover:text-brand-300"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>日历</span>
          </button>

          {onSummarize && item.sourceCategory !== 'custom' && (
            <button
              type="button"
              onClick={() => onSummarize(item)}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                hasAiSummary
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'text-stone-600 hover:bg-canvas-surface hover:text-brand-700 dark:text-stone-300 dark:hover:bg-canvas-darkSurface'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>{hasAiSummary ? '已总结' : 'AI总结'}</span>
            </button>
          )}

          {onShare && (
            <button
              type="button"
              onClick={() => onShare(item)}
              title="转发给队友"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-canvas-surface hover:text-brand-700 dark:text-stone-300 dark:hover:bg-canvas-darkSurface"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>分享</span>
            </button>
          )}
        </div>

        {hasRealUrl && (
          <div className="flex items-center gap-1.5">
            {onOpenDetail && item.sourceCategory !== 'custom' && (
              <button
                type="button"
                onClick={() => onOpenDetail(item)}
                className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-brand-400 hover:text-brand-700 dark:border-stone-700 dark:text-stone-200"
              >
                正文
              </button>
            )}
            <button
              type="button"
              onClick={() => void openExternalUrl(item.url)}
              className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-600 hover:text-white dark:bg-brand-500/20 dark:text-brand-200 dark:hover:bg-brand-500 dark:hover:text-white"
            >
              <span>报名</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
