import { useMemo, useState } from 'react';
import { Award, Bot, ChevronDown, ChevronUp, ExternalLink, Share2, Trophy } from 'lucide-react';
import type { CompetitionItem, DualMatchItem } from '../types/contract';
import { CATEGORY_MAP, STATUS_MAP, TIER_MAP } from '../constants/taxonomy';
import { openExternalUrl } from '../services/nativeBridge';

interface DualMatchSectionProps {
  matches: DualMatchItem[];
  byId: Map<string, CompetitionItem>;
  totalMatchesCount: number;
  onSummarizeDual?: (match: DualMatchItem, school: CompetitionItem, provincial: CompetitionItem) => void;
  onShareDual?: (match: DualMatchItem, school: CompetitionItem, provincial: CompetitionItem) => void;
}

const DEFAULT_VISIBLE = 4;

export function DualMatchSection({
  matches,
  byId,
  totalMatchesCount,
  onSummarizeDual,
  onShareDual,
}: DualMatchSectionProps) {
  const [expanded, setExpanded] = useState(false);

  const sortedMatches = useMemo(() => {
    const statusRank = (match: DualMatchItem): number => {
      const s = byId.get(match.schoolCompetitionId)?.status;
      const p = byId.get(match.provincialCompetitionId)?.status;
      if (s === 'ongoing' || p === 'ongoing') return 0;
      if (s === 'upcoming' || p === 'upcoming') return 1;
      if (s === 'unknown' || p === 'unknown') return 2;
      return 3;
    };

    const dateKey = (match: DualMatchItem): string => {
      const p = byId.get(match.provincialCompetitionId);
      const s = byId.get(match.schoolCompetitionId);
      return p?.endDate ?? s?.endDate ?? p?.startDate ?? s?.startDate ?? '';
    };

    return [...matches].sort((a, b) => {
      const sr = statusRank(a) - statusRank(b);
      if (sr !== 0) return sr;
      const d = dateKey(b).localeCompare(dateKey(a));
      if (d !== 0) return d;
      return b.score - a.score;
    });
  }, [byId, matches]);

  if (totalMatchesCount === 0) return null;

  const visibleMatches = expanded ? sortedMatches : sortedMatches.slice(0, DEFAULT_VISIBLE);
  const hiddenCount = sortedMatches.length - visibleMatches.length;

  return (
    <section className="rounded-2xl border border-brand-200/80 bg-gradient-to-br from-brand-50/90 via-white to-canvas-light p-4 shadow-card sm:p-5 dark:border-brand-800/70 dark:from-brand-900/25 dark:via-canvas-darkCard dark:to-canvas-darkCard">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Trophy className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">校省双报专区</h2>
              <span className="tabular-nums rounded-md bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">
                {matches.length}
                {matches.length !== totalMatchesCount ? ` / ${totalMatchesCount}` : ''}
              </span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              同一场比赛同时存在校赛与省赛入口，进行中赛事优先置顶，一键双端核对防漏报
            </p>
          </div>
        </div>

        {sortedMatches.length > DEFAULT_VISIBLE && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-brand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-50 dark:border-brand-700 dark:bg-canvas-darkSurface dark:text-brand-200"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>收起双报列表</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>展开全部 {sortedMatches.length} 项</span>
              </>
            )}
          </button>
        )}
      </div>

      {sortedMatches.length === 0 ? (
        <div className="rounded-xl border border-dashed border-brand-200 bg-white/70 px-4 py-5 text-center text-xs text-stone-500 dark:border-brand-800/60 dark:bg-canvas-darkSurface/60 dark:text-stone-400">
          当前筛选条件下暂无匹配的双报比赛，试试放宽筛选条件或关闭「隐藏已结束」。
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {visibleMatches.map((match) => {
              const school = byId.get(match.schoolCompetitionId);
              const provincial = byId.get(match.provincialCompetitionId);
              if (!school || !provincial) return null;

              const highlightTier =
                provincial.inNationalWhitelist || school.inNationalWhitelist
                  ? TIER_MAP[provincial.inNationalWhitelist ? provincial.tier : school.tier]
                  : TIER_MAP.provincial;
              const bestStatus =
                school.status === 'ongoing' || provincial.status === 'ongoing'
                  ? 'ongoing'
                  : school.status === 'upcoming' || provincial.status === 'upcoming'
                    ? 'upcoming'
                    : provincial.status !== 'unknown'
                      ? provincial.status
                      : school.status;
              const status = STATUS_MAP[bestStatus];
              const categories = Array.from(new Set([...provincial.categories, ...school.categories]));

              return (
                <div
                  key={match.id}
                  className="flex min-w-0 flex-col justify-between rounded-xl border border-brand-200/70 bg-white p-4 shadow-sm transition-all hover:border-brand-400 hover:shadow-md dark:border-brand-800/60 dark:bg-canvas-darkSurface/90"
                >
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${highlightTier.badgeClass}`}>
                        {highlightTier.label}
                      </span>
                      {(provincial.inNationalWhitelist || school.inNationalWhitelist) && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/25">
                          <Award className="h-3 w-3" />
                          白名单
                        </span>
                      )}
                      <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${status.badgeClass}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
                        {status.label}
                      </span>
                      <span className="tabular-nums ml-auto text-[11px] text-stone-400">
                        匹配度 {Math.round(match.score * 100)}%
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold leading-snug text-stone-900 dark:text-stone-50">
                      {match.displayTitle}
                    </h3>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {categories.map((cat) => (
                        <span
                          key={cat}
                          className="rounded bg-canvas-surface px-1.5 py-0.5 text-[11px] text-stone-600 dark:bg-canvas-darkCard dark:text-stone-300"
                        >
                          {CATEGORY_MAP[cat]?.label ?? cat}
                        </span>
                      ))}
                    </div>

                    <div className="mt-2.5 space-y-1 text-xs text-stone-600 dark:text-stone-300">
                      <p className="tabular-nums">
                        <span className="font-semibold text-brand-700 dark:text-brand-300">校赛：</span>
                        {school.registrationDeadline
                          ? `报名截止 ${school.registrationDeadline}`
                          : school.scheduleText ?? '时间见校赛页'}
                      </p>
                      <p className="tabular-nums">
                        <span className="font-semibold text-sky-700 dark:text-sky-300">省赛：</span>
                        {provincial.registrationDeadline
                          ? `报名截止 ${provincial.registrationDeadline}`
                          : provincial.scheduleText ?? '时间见省赛页'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(school.url)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
                      >
                        <span>去校赛</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(provincial.url)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-brand-300 bg-white px-3 py-2 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-50 dark:border-brand-700 dark:bg-canvas-darkCard dark:text-brand-200 dark:hover:bg-brand-900/30"
                      >
                        <span>去省赛</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {(onSummarizeDual || onShareDual) && (
                      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-2 dark:border-stone-800">
                        {onSummarizeDual && (
                          <button
                            type="button"
                            onClick={() => onSummarizeDual(match, school, provincial)}
                            className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200"
                          >
                            <Bot className="h-3.5 w-3.5" />
                            <span>AI 对比总结</span>
                          </button>
                        )}
                        {onShareDual && (
                          <button
                            type="button"
                            onClick={() => onShareDual(match, school, provincial)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-stone-600 hover:bg-canvas-surface dark:text-stone-300 dark:hover:bg-canvas-darkCard"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            <span>分享双报</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {hiddenCount > 0 && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-white/90 px-4 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:border-brand-400 hover:bg-white dark:border-brand-800 dark:bg-canvas-darkSurface dark:text-brand-200"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                <span>展开其余 {hiddenCount} 项双报比赛</span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
