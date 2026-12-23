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
    <section className="glass-panel rounded-2xl p-3.5 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FF3B30]/15 text-[#D70015] dark:bg-[#FF453A]/20 dark:text-[#FF6961]">
            <Flame className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[#1D1D1F] sm:text-sm dark:text-[#F5F5F7]">
            近期紧急截止 / 进行中速览
          </h2>
          <span className="tabular-nums rounded-full bg-[#FF3B30]/15 px-2 py-0.5 text-[11px] font-semibold text-[#D70015] dark:bg-[#FF453A]/20 dark:text-[#FF6961]">
            {urgentItems.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onFilterActive}
          className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
        >
          仅看未结束 →
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
        {urgentItems.map(({ item, badge, urgent }) => (
          <div
            key={item.id}
            className="glass-sub flex w-64 shrink-0 flex-col justify-between rounded-xl p-3 transition-colors hover:bg-[#EAEAEF] dark:hover:bg-[#353538]"
          >
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-1.5">
                <span
                  className={`tabular-nums inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    urgent
                      ? 'bg-[#D70015] text-white'
                      : 'bg-brand-600/15 text-brand-700 dark:bg-brand-400/20 dark:text-brand-300'
                  }`}
                >
                  <Clock className="h-2.5 w-2.5" />
                  {badge}
                </span>
                <span className="truncate text-[10px] text-[#8E8E93]">{item.sourceName}</span>
              </div>
              <button
                type="button"
                onClick={() => (onOpenDetail ? onOpenDetail(item) : void openExternalUrl(item.url))}
                className="line-clamp-2 text-left text-xs font-semibold leading-snug text-[#1D1D1F] transition-colors hover:text-brand-600 dark:text-[#F5F5F7] dark:hover:text-brand-400"
              >
                {item.title}
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => onSummarize(item)}
                className="inline-flex items-center gap-1 rounded-md bg-brand-600/10 px-2 py-0.5 text-[11px] font-semibold text-brand-700 transition-colors hover:bg-brand-600/20 dark:bg-brand-400/15 dark:text-brand-300"
              >
                <Sparkles className="h-3 w-3" />
                <span>AI 总结</span>
              </button>
              <button
                type="button"
                onClick={() => void openExternalUrl(item.url)}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#6E6E73] transition-colors hover:text-brand-600 dark:text-[#98989D] dark:hover:text-brand-400"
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
