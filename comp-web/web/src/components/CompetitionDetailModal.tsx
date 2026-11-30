import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bookmark,
  Bot,
  Building2,
  CalendarClock,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  Paperclip,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import type { CompetitionItem } from '../types/contract';
import { STATUS_MAP, TIER_MAP } from '../constants/taxonomy';
import {
  fetchCompetitionDetailReadable,
  type CompetitionDetailContent,
} from '../services/aiSummarizer';
import { openExternalUrl } from '../services/nativeBridge';

const SECTION_HEADING_RE = /^(?:[一二三四五六七八九十]+、|（[一二三四五六七八九十\d]+）|\d+\.|第[一二三四五六七八九十]+部分)/;

export function CompetitionDetailModal({
  item,
  isFavorite,
  onClose,
  onToggleFavorite,
  onSummarize,
  onShare,
}: {
  item: CompetitionItem | null;
  isFavorite: boolean;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onSummarize: (item: CompetitionItem) => void;
  onShare: (item: CompetitionItem) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<CompetitionDetailContent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = async (target: CompetitionItem, force = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCompetitionDetailReadable(target, force);
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载通知正文失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!item) {
      setDetail(null);
      setError(null);
      return;
    }
    void loadDetail(item, false);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const tier = TIER_MAP[item.tier];
  const status = STATUS_MAP[item.status];
  const hasRealUrl = item.url !== 'https://comp.local/custom';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-t-2xl border border-stone-200 bg-white shadow-2xl sm:rounded-2xl dark:border-stone-700 dark:bg-canvas-darkCard"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-stone-100 px-4 py-3.5 sm:px-5 dark:border-stone-800">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${tier.badgeClass}`}>
                {tier.label}
              </span>
              {item.inNationalWhitelist && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300">
                  <Award className="h-3 w-3" />
                  白名单
                </span>
              )}
              <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${status.badgeClass}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
                {status.label}
              </span>
            </div>
            <h2 className="text-sm font-bold leading-snug text-stone-900 sm:text-base dark:text-stone-50">
              {detail?.title || item.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭详情"
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 text-xs sm:px-5">
          {/* Meta summary box */}
          <div className="space-y-1.5 rounded-xl bg-canvas-light/80 p-3 dark:bg-canvas-darkSurface/75">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-stone-600 dark:text-stone-300">
              <span className="font-semibold">{item.sourceName}</span>
              {(detail?.host || item.organizer) && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-stone-400" />
                  主办：{detail?.host || item.organizer}
                </span>
              )}
              {detail?.undertakeName && (
                <span className="text-stone-500 dark:text-stone-400">
                  承办：{detail.undertakeName}
                </span>
              )}
            </div>
            {item.registrationDeadline && (
              <p className="tabular-nums inline-flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                报名截止：{item.registrationDeadlineRaw || item.registrationDeadline}
              </p>
            )}
            {item.scheduleText && (
              <p className="tabular-nums flex items-center gap-1.5 text-stone-600 dark:text-stone-300">
                <Clock className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
                <span>{item.scheduleText}</span>
              </p>
            )}
          </div>

          {/* Body */}
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-stone-500 dark:text-stone-400">
              <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              <p className="font-medium">正在抓取原平台官方通知正文…</p>
            </div>
          ) : error ? (
            <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-rose-900 dark:border-rose-500/35 dark:bg-rose-950/30 dark:text-rose-100">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold">无法直接抓取正文</p>
                  <p className="mt-0.5 opacity-90">{error}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void loadDetail(item, true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>重试抓取</span>
                </button>
                {hasRealUrl && (
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(item.url)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1 font-medium text-rose-800 dark:border-rose-700 dark:bg-canvas-darkSurface dark:text-rose-200"
                  >
                    <span>在浏览器中打开</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ) : detail ? (
            <>
              {detail.status === 'insufficient_text' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3 text-amber-950 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-100">
                  该通知正文文字较少，关键规则可能放在图片或附件文档中，建议查看下方附件或打开原网页核对。
                </div>
              )}

              {detail.paragraphs.length > 0 && (
                <div className="space-y-2.5 rounded-xl border border-stone-200/80 bg-white p-3.5 leading-relaxed text-stone-700 dark:border-stone-800 dark:bg-canvas-darkSurface/50 dark:text-stone-200">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                    <FileText className="h-3.5 w-3.5 text-brand-600" />
                    <span>官方通知正文</span>
                  </div>
                  {detail.paragraphs.map((para, idx) => {
                    const isHeading = para.length <= 42 && SECTION_HEADING_RE.test(para);
                    return (
                      <p
                        key={idx}
                        className={
                          isHeading
                            ? 'pt-1 font-bold text-stone-900 dark:text-stone-50'
                            : 'text-xs leading-relaxed'
                        }
                      >
                        {para}
                      </p>
                    );
                  })}
                </div>
              )}

              {detail.attachments.length > 0 && (
                <div className="space-y-2 rounded-xl border border-stone-200/80 bg-canvas-light/60 p-3 dark:border-stone-700 dark:bg-canvas-darkSurface/70">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-stone-700 dark:text-stone-200">
                    <Paperclip className="h-3.5 w-3.5 text-brand-600" />
                    <span>检测到相关附件 / 下载链接（{detail.attachments.length}）</span>
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {detail.attachments.map((att) => (
                      <button
                        key={att.url}
                        type="button"
                        onClick={() => void openExternalUrl(att.url)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-brand-800 hover:border-brand-400 dark:border-stone-700 dark:bg-canvas-darkCard dark:text-brand-200"
                      >
                        <span className="truncate">{att.label}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="pb-safe flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-4 py-3 sm:px-5 dark:border-stone-800">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isFavorite
                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
                  : 'border-stone-200 text-stone-700 dark:border-stone-700 dark:text-stone-200'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? '已收藏' : '收藏'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSummarize(item);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-800 dark:border-brand-700 dark:bg-brand-500/15 dark:text-brand-200"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>AI 总结</span>
            </button>
            <button
              type="button"
              onClick={() => onShare(item)}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:border-stone-700 dark:text-stone-200"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>分享</span>
            </button>
          </div>

          {hasRealUrl && (
            <button
              type="button"
              onClick={() => void openExternalUrl(item.url)}
              className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              <span>去原网页报名</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
