import { useMemo } from 'react';
import { Clock, ExternalLink, Flame, Sparkles } from 'lucide-react';
import type { CompetitionItem } from '../types/contract';
import { openExternalUrl } from '../services/nativeBridge';
import { daysUntil } from '../utils/dates';

export function UrgentStrip({
  competitions,
  todayIso,
  onOpenDetail,
  onSummarize,
  onFilterActive,
}: {
  competitions: CompetitionItem[];
  todayIso: string;
  onOpenDetail?: (item: CompetitionItem) => void;
  onSummarize: (item: CompetitionItem) => void;
  onFilterActive: () => void;
}) {
  const urgentItems = useMemo(() => {
    const scored: { item: CompetitionItem; rank: number; badge: string; urgent: boolean }[] = [];
    for (const item of competitions) {
      if (item.status === 'ended') continue;
      const dlDays = daysUntil(item.registrationDeadline, todayIso);
      if (dlDays !== null && dlDays >= 0 && dlDays <= 14) {
        scored.push({
          item,
          rank: dlDays,
          badge: dlDays === 0 ? '今天截止' : `距截止 ${dlDays} 天`,
          urgent: true,
        });
        continue;
      }
      if (item.status === 'ongoing') {
        const endDays = daysUntil(item.endDate, todayIso);
        scored.push({
          item,
          rank: 20 + (endDays !== null && endDays >= 0 ? endDays : 30),
          badge: endDays !== null && endDays >= 0 ? `进行中 · 剩 ${endDays} 天` : '进行中',
          urgent: endDays !== null && endDays <= 7,
        });
        continue;
      }
      const startDays = daysUntil(item.startDate, todayIso);
      if (startDays !== null && startDays > 0 && startDays <= 14) {
        scored.push({
          item,
          rank: 15 + startDays,
          badge: `${startDays} 天后开始`,
          urgent: startDays <= 5,
        });
      }
    }
    scored.sort((a, b) => a.rank - b.rank);
    return scored.slice(0, 10);
  }, [competitions, todayIso]);

  if (urgentItems.length === 0) return null;

  return (
    <section className="rounded-2xl border border-rose-200/80 bg-gradient-to-r from-rose-50/75 via-amber-50/40 to-white p-3.5 shadow-card dark:border-rose-800/45 dark:from-rose-950/25 dark:via-canvas-darkCard dark:to-canvas-darkCard">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Flame className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          <h2 className="text-xs font-bold text-stone-900 sm:text-sm dark:text-stone-50">
            近期紧急截止 / 进行中速览
          </h2>
          <span className="tabular-nums rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {urgentItems.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onFilterActive}
          className="text-[11px] font-semibold text-brand-700 hover:underline dark:text-brand-300"
        >
          仅看未结束 →
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
        {urgentItems.map(({ item, badge, urgent }) => (
          <div
            key={item.id}
            className="flex w-64 shrink-0 flex-col justify-between rounded-xl border border-stone-200/90 bg-white p-3 shadow-sm dark:border-stone-700 dark:bg-canvas-darkSurface"
          >
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-1.5">
                <span
                  className={`tabular-nums inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    urgent
                      ? 'bg-rose-600 text-white'
                      : 'bg-brand-100 text-brand-800 dark:bg-brand-500/20 dark:text-brand-200'
                  }`}
                >
                  <Clock className="h-2.5 w-2.5" />
                  {badge}
                </span>
                <span className="truncate text-[10px] text-stone-400">{item.sourceName}</span>
              </div>
              <button
                type="button"
                onClick={() => (onOpenDetail ? onOpenDetail(item) : void openExternalUrl(item.url))}
                className="line-clamp-2 text-left text-xs font-semibold leading-snug text-stone-900 hover:text-brand-700 dark:text-stone-100 dark:hover:text-brand-300"
              >
                {item.title}
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-stone-100 pt-2 dark:border-stone-800">
              <button
                type="button"
                onClick={() => onSummarize(item)}
                className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-500/20 dark:text-brand-200"
              >
                <Sparkles className="h-3 w-3" />
                <span>AI 总结</span>
              </button>
              <button
                type="button"
                onClick={() => void openExternalUrl(item.url)}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-stone-500 hover:text-brand-700 dark:text-stone-400"
              >
                <span>去报名</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
