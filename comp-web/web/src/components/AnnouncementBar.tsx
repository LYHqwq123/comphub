import { useEffect, useState } from 'react';
import { BellRing, ChevronRight, ExternalLink, Megaphone, Pin, Sparkles, X } from 'lucide-react';
import type { AnnouncementItem, AnnouncementLevel } from '../types/contract';
import { openExternalUrl } from '../services/nativeBridge';
import { formatTimestamp } from '../utils/dates';

const LEVEL_META: Record<AnnouncementLevel, { label: string; badgeClass: string; boxClass: string }> = {
  important: {
    label: '重要通知',
    badgeClass: 'bg-rose-600 text-white',
    boxClass:
      'border-rose-300/90 bg-rose-50/85 text-rose-950 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-100',
  },
  update: {
    label: '版本更新',
    badgeClass: 'bg-brand-600 text-white',
    boxClass:
      'border-brand-300/90 bg-brand-50/85 text-brand-950 dark:border-brand-700/60 dark:bg-brand-950/30 dark:text-brand-100',
  },
  info: {
    label: '平台公告',
    badgeClass: 'bg-stone-700 text-white dark:bg-stone-200 dark:text-stone-900',
    boxClass:
      'border-stone-200/90 bg-white text-stone-900 dark:border-stone-700 dark:bg-canvas-darkCard dark:text-stone-100',
  },
};

export function AnnouncementBar({
  items,
  dismissedIds,
  onDismiss,
  onOpenAll,
}: {
  items: AnnouncementItem[];
  dismissedIds: Set<string>;
  onDismiss: (id: string) => void;
  onOpenAll: (selectedId?: string) => void;
}) {
  const visible = items.filter((item) => item.pinned || !dismissedIds.has(item.id));
  if (visible.length === 0) return null;

  const top = visible[0];
  const style = LEVEL_META[top.level] ?? LEVEL_META.info;

  return (
    <section
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-4 py-2.5 text-xs shadow-card ${style.boxClass}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/80 text-brand-700 shadow-sm sm:mt-0 dark:bg-canvas-darkSurface dark:text-brand-300">
          {top.level === 'important' ? (
            <BellRing className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          ) : top.level === 'update' ? (
            <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-300" />
          ) : (
            <Megaphone className="h-4 w-4" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {top.pinned && (
              <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-500 text-white">
                <Pin className="h-2.5 w-2.5" />
                置顶
              </span>
            )}
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${style.badgeClass}`}>
              {style.label}
            </span>
            <button
              type="button"
              onClick={() => onOpenAll(top.id)}
              className="truncate text-left text-xs font-bold hover:underline sm:text-[13px]"
            >
              {top.title}
            </button>
          </div>
          {top.summary && (
            <p className="mt-0.5 line-clamp-1 text-[11px] opacity-80">{top.summary}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {top.linkUrl && (
          <button
            type="button"
            onClick={() => void openExternalUrl(top.linkUrl!)}
            className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-700"
          >
            <span>{top.linkLabel || '查看原文'}</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpenAll(top.id)}
          className="inline-flex items-center gap-0.5 rounded-lg border border-current/20 bg-white/60 px-2 py-1 text-[11px] font-semibold hover:bg-white dark:bg-canvas-darkSurface/60 dark:hover:bg-canvas-darkSurface"
        >
          <span>{items.length > 1 ? `全部 ${items.length} 条` : '详情'}</span>
          <ChevronRight className="h-3 w-3" />
        </button>

        {!top.pinned && (
          <button
            type="button"
            onClick={() => onDismiss(top.id)}
            aria-label="收起该公告"
            title="暂时收起"
            className="rounded-lg p-1 opacity-60 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </section>
  );
}

export function AnnouncementModal({
  open,
  onClose,
  items,
  selectedId,
}: {
  open: boolean;
  onClose: () => void;
  items: AnnouncementItem[];
  selectedId?: string | null;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(selectedId ?? null);

  useEffect(() => {
    if (!open) return;
    setExpandedId(selectedId ?? null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, selectedId, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="平台公告栏"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-stone-700 dark:bg-canvas-darkCard"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-brand-600 dark:text-brand-400" />
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
              平台公告与推送（{items.length}）
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭公告弹窗"
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-canvas-light/60 px-4 py-8 text-center text-xs text-stone-500 dark:border-stone-700 dark:bg-canvas-darkSurface/50 dark:text-stone-400">
            <p className="font-semibold text-stone-700 dark:text-stone-200">暂无已发布公告</p>
            <p className="mt-1 leading-relaxed">
              管理员在 GitHub Issues 新建带 <code className="rounded bg-stone-200/70 px-1 dark:bg-stone-700">announcement</code> 标签的 Issue 后会自动同步到这里。
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const style = LEVEL_META[item.level] ?? LEVEL_META.info;
              const isOpen = expandedId === item.id || items.length === 1;
              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-stone-200/90 bg-canvas-light/50 p-3.5 dark:border-stone-700 dark:bg-canvas-darkSurface/60"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.pinned && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        <Pin className="h-2.5 w-2.5" />
                        置顶
                      </span>
                    )}
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${style.badgeClass}`}>
                      {style.label}
                    </span>
                    <span className="ml-auto text-[11px] text-stone-400">
                      {formatTimestamp(item.updatedAt)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : item.id)}
                    className="mt-2 block w-full text-left text-sm font-bold text-stone-900 hover:text-brand-700 dark:text-stone-50 dark:hover:text-brand-300"
                  >
                    {item.title}
                  </button>

                  {isOpen ? (
                    <div className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-stone-700 dark:text-stone-200">
                      {item.body || item.summary}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{item.summary}</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {item.linkUrl && (
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(item.linkUrl!)}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-700"
                      >
                        <span>{item.linkLabel || '查看链接'}</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    )}
                    {item.issueUrl && (
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(item.issueUrl!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:border-brand-400 dark:border-stone-700 dark:text-stone-300"
                      >
                        <span>GitHub 原文</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    )}
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : item.id)}
                        className="ml-auto text-[11px] font-medium text-brand-700 dark:text-brand-300"
                      >
                        {isOpen ? '收起正文' : '展开全文'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
