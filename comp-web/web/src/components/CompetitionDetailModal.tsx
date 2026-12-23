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
  Globe,
  Loader2,
  Paperclip,
  RefreshCw,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CompetitionItem, DualMatchItem } from '../types/contract';
import { STATUS_MAP, TIER_MAP } from '../constants/taxonomy';
import {
  fetchCompetitionDetailReadable,
  type CompetitionDetailContent,
} from '../services/aiSummarizer';
import { openExternalUrl } from '../services/nativeBridge';
import type { CompetitionPreviewContext } from '../utils/competitionPreview';

const SECTION_HEADING_RE = /^(?:[一二三四五六七八九十]+、|（[一二三四五六七八九十\d]+）|\d+\.|第[一二三四五六七八九十]+部分)/;

export function CompetitionDetailModal({
  preview,
  isFavorite,
  onClose,
  onToggleFavorite,
  onSummarize,
  onSummarizeDual,
  onShare,
}: {
  preview: CompetitionPreviewContext | null;
  isFavorite: boolean;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onSummarize: (item: CompetitionItem) => void;
  onSummarizeDual?: (
    match: DualMatchItem,
    school: CompetitionItem,
    provincial: CompetitionItem,
  ) => void;
  onShare: (item: CompetitionItem) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<CompetitionDetailContent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const item = preview?.previewItem ?? null;

  const loadDetail = async (target: CompetitionItem, force = false) => {
    setLoading(true);
    setError(null);
    setDetail(null);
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
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!preview || !item) return null;

  const tier = TIER_MAP[item.tier];
  const status = STATUS_MAP[item.status];
  const hasRealUrl = item.url !== 'https://comp.local/custom';
  const provincial = preview.provincialItem;
  const school = preview.schoolItem;
  const officialUrl =
    preview.officialUrl &&
    preview.officialUrl !== provincial?.url &&
    preview.officialUrl !== school?.url &&
    preview.officialUrl !== item.url
      ? preview.officialUrl
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={preview.displayTitle}
        onClick={(e) => e.stopPropagation()}
        className="glass-modal flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[20px] sm:rounded-2xl"
      >
        {/* Mobile sheet grabber */}
        <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
          <span className="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-black/[0.08] px-4 py-3.5 sm:px-5 dark:border-white/[0.1]">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${tier.badgeClass}`}>
                {tier.label}
              </span>
              {item.inNationalWhitelist && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-[#FF9500]/15 px-1.5 py-0.5 text-[11px] font-medium text-[#9A4E00] dark:bg-[#FF9F0A]/20 dark:text-[#FFB340]">
                  <Award className="h-3 w-3" />
                  白名单
                </span>
              )}
              <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${status.badgeClass}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
                {status.label}
              </span>
              {preview.prioritizedHigherTier ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#34C759]/15 px-2 py-0.5 text-[11px] font-medium text-[#1D7A38] dark:bg-[#30D158]/15 dark:text-[#6EE78F]">
                  <ShieldCheck className="h-3 w-3" />
                  已按高层优先预览省赛
                </span>
              ) : provincial ? (
                <span className="rounded-md bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-medium text-[#005BBF] dark:bg-[#0A84FF]/20 dark:text-[#64B5FF]">
                  省赛正文预览
                </span>
              ) : school ? (
                <span className="rounded-md bg-brand-500/15 px-2 py-0.5 text-[11px] font-medium text-brand-700 dark:bg-brand-400/20 dark:text-brand-300">
                  校赛正文预览
                </span>
              ) : null}
            </div>
            <h2 className="text-[15px] font-semibold leading-snug tracking-[-0.015em] text-[#1D1D1F] sm:text-base dark:text-[#F5F5F7]">
              {detail?.title || preview.displayTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭详情"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition-colors hover:bg-black/[0.1] hover:text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#98989D] dark:hover:bg-white/[0.16] dark:hover:text-[#F5F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Grouped Content (Tier 0 canvas hosting Tier 1 cards) */}
        <div className="apple-sheet-body flex-1 space-y-3 overflow-y-auto px-4 py-3.5 text-xs sm:px-5">
          {/* Meta summary card */}
          <div className="glass-card space-y-2 rounded-2xl p-3.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-200">
              <span className="font-semibold">{item.sourceName}</span>
              {(detail?.host || item.organizer) && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  主办：{detail?.host || item.organizer}
                </span>
              )}
              {detail?.undertakeName && (
                <span className="text-slate-500 dark:text-slate-400">
                  承办：{detail.undertakeName}
                </span>
              )}
            </div>

            {provincial && school ? (
              <div className="grid gap-2 rounded-xl bg-[#F2F2F7] p-2.5 text-[11px] sm:grid-cols-2 dark:bg-[#2C2C2E]">
                <div className="space-y-0.5">
                  <span className="inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-200">
                    省赛（当前预览）
                  </span>
                  <p className="tabular-nums text-slate-700 dark:text-slate-200">
                    {provincial.registrationDeadline
                      ? `报名截止：${provincial.registrationDeadlineRaw || provincial.registrationDeadline}`
                      : provincial.scheduleText ?? '时间见省赛平台'}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <span className="inline-block rounded bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-bold text-brand-800 dark:text-brand-200">
                    校赛（同步关联）
                  </span>
                  <p className="tabular-nums text-slate-700 dark:text-slate-200">
                    {school.registrationDeadline
                      ? `报名截止：${school.registrationDeadlineRaw || school.registrationDeadline}`
                      : school.scheduleText ?? '时间见校赛通知'}
                  </p>
                </div>
              </div>
            ) : (
              <>
                {item.registrationDeadline && (
                  <p className="tabular-nums inline-flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
                    <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                    报名截止：{item.registrationDeadlineRaw || item.registrationDeadline}
                  </p>
                )}
                {item.scheduleText && (
                  <p className="tabular-nums flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
                    <span>{item.scheduleText}</span>
                  </p>
                )}
              </>
            )}
          </div>

          {/* Body */}
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-slate-500 dark:text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
              <p className="font-medium">
                {provincial ? '正在拉取省赛官方比赛信息…' : '正在抓取官方通知正文…'}
              </p>
            </div>
          ) : error ? (
            <div className="space-y-2.5 rounded-2xl border border-rose-300/60 bg-rose-500/10 p-3.5 text-rose-900 dark:border-rose-400/30 dark:text-rose-100">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div>
                  <p className="font-semibold">无法直接加载详情正文</p>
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
                  <span>重试加载</span>
                </button>
                {hasRealUrl && (
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(item.url)}
                    className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-3 py-1 font-medium"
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
                <div className="rounded-xl border border-amber-400/45 bg-amber-500/15 p-3 text-amber-950 dark:text-amber-100">
                  该通知正文文字较少，关键规则可能放在图片或附件文档中，建议查看下方附件或点击底部「去省赛 / 去校赛」打开原网页核对。
                </div>
              )}

              {detail.paragraphs.length > 0 && (
                <div className="glass-card space-y-2.5 rounded-2xl p-3.5 leading-relaxed text-slate-700 dark:text-slate-200">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                      <span>{provincial ? '省赛官方比赛信息' : '官方通知正文'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadDetail(item, true)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-700 hover:underline dark:text-brand-300"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>刷新</span>
                    </button>
                  </div>
                  {detail.paragraphs.map((para, idx) => {
                    const isHeading = para.length <= 42 && SECTION_HEADING_RE.test(para);
                    return (
                      <p
                        key={idx}
                        className={
                          isHeading
                            ? 'pt-1 font-bold text-slate-900 dark:text-slate-50'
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
                <div className="glass-card space-y-2 rounded-2xl p-3.5">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    <Paperclip className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                    <span>检测到相关附件 / 下载链接（{detail.attachments.length}）</span>
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {detail.attachments.map((att) => (
                      <button
                        key={att.url}
                        type="button"
                        onClick={() => void openExternalUrl(att.url)}
                        className="glass-pill-btn flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium"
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

        {/* Sticky Bottom Interactive Action Bar */}
        <div className="pb-safe flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.08] px-4 py-3 sm:px-5 dark:border-white/[0.1]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isFavorite
                  ? 'border border-amber-400/50 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                  : 'glass-pill-btn'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? '已收藏' : '收藏'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                if (preview.dualMatch && school && provincial && onSummarizeDual) {
                  onSummarizeDual(preview.dualMatch, school, provincial);
                } else {
                  onSummarize(item);
                }
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-brand-400/40 bg-brand-500/15 px-2.5 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-500/25 dark:text-brand-200"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>AI 总结</span>
            </button>
            <button
              type="button"
              onClick={() => onShare(item)}
              className="glass-pill-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>分享</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {officialUrl && (
              <button
                type="button"
                onClick={() => void openExternalUrl(officialUrl)}
                className="glass-pill-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>官网</span>
              </button>
            )}
            {school && (
              <button
                type="button"
                onClick={() => void openExternalUrl(school.url)}
                className={
                  provincial
                    ? 'inline-flex items-center gap-1 rounded-xl border border-brand-400/50 bg-brand-500/15 px-3 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-500/25 dark:text-brand-200'
                    : 'glass-btn-primary inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs'
                }
              >
                <span>去校赛</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
            {provincial && (
              <button
                type="button"
                onClick={() => void openExternalUrl(provincial.url)}
                className="glass-btn-primary inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs"
              >
                <span>去省赛</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
            {!provincial && !school && hasRealUrl && (
              <button
                type="button"
                onClick={() => void openExternalUrl(item.url)}
                className="glass-btn-primary inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs"
              >
                <span>去原网页报名</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
