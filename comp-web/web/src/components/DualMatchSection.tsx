import { useMemo, useState } from 'react';
import { Award, Bot, ChevronDown, ChevronUp, ExternalLink, Eye, Share2, Trophy } from 'lucide-react';
import type { CompetitionItem, DualMatchItem } from '../types/contract';
import { CATEGORY_MAP, STATUS_MAP, TIER_MAP } from '../constants/taxonomy';
import { openExternalUrl } from '../services/nativeBridge';

interface DualMatchSectionProps {
  matches: DualMatchItem[];
  byId: Map<string, CompetitionItem>;
  totalMatchesCount: number;
  onOpenPreview?: (match: DualMatchItem, school: CompetitionItem, provincial: CompetitionItem) => void;
  onSummarizeDual?: (match: DualMatchItem, school: CompetitionItem, provincial: CompetitionItem) => void;
  onShareDual?: (match: DualMatchItem, school: CompetitionItem, provincial: CompetitionItem) => void;
}

const DEFAULT_VISIBLE = 4;

export function DualMatchSection({
  matches,
  byId,
  totalMatchesCount,
  onOpenPreview,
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
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-white">
            <Trophy className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                校省双报专区
              </h2>
              <span className="tabular-nums rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                {matches.length}
                {matches.length !== totalMatchesCount ? ` / ${totalMatchesCount}` : ''}
              </span>
            </div>
            <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
              同一场比赛同时存在校赛与省赛入口，进行中优先置顶，一键双端核对防漏报
            </p>
          </div>
        </div>

        {sortedMatches.length > DEFAULT_VISIBLE && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="glass-pill-btn inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold"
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
        <div className="glass-panel rounded-2xl px-4 py-6 text-center text-xs text-[#6E6E73] dark:text-[#98989D]">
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
                  className="glass-card glass-card-hover flex min-w-0 flex-col justify-between rounded-2xl p-4"
                >
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${highlightTier.badgeClass}`}>
                        {highlightTier.label}
                      </span>
                      {(provincial.inNationalWhitelist || school.inNationalWhitelist) && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[#FF9500]/15 px-1.5 py-0.5 text-[11px] font-medium text-[#9A4E00] dark:bg-[#FF9F0A]/20 dark:text-[#FFB340]">
                          <Award className="h-3 w-3" />
                          白名单
                        </span>
                      )}
                      <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${status.badgeClass}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
                        {status.label}
                      </span>
                      <span className="tabular-nums ml-auto text-[11px] text-[#8E8E93]">
                        匹配度 {Math.round(match.score * 100)}%
                      </span>
                    </div>

                    <h3 className="text-[15px] font-semibold leading-snug tracking-[-0.01em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {onOpenPreview ? (
                        <button
                          type="button"
                          onClick={() => onOpenPreview(match, school, provincial)}
                          className="text-left transition-colors hover:text-brand-600 dark:hover:text-brand-400"
                        >
                          {match.displayTitle}
                        </button>
                      ) : (
                        match.displayTitle
                      )}
                    </h3>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {categories.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-md bg-black/[0.045] px-2 py-0.5 text-[11px] font-medium text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]"
                        >
                          {CATEGORY_MAP[cat]?.label ?? cat}
                        </span>
                      ))}
                    </div>

                    <div className="glass-sub mt-3 space-y-1 rounded-xl p-2.5 text-xs text-[#3A3A3C] dark:text-[#D1D1D6]">
                      <p className="tabular-nums">
                        <span className="font-semibold text-brand-700 dark:text-brand-400">校赛：</span>
                        {school.registrationDeadline
                          ? `报名截止 ${school.registrationDeadline}`
                          : school.scheduleText ?? '时间见校赛页'}
                      </p>
                      <p className="tabular-nums">
                        <span className="font-semibold text-[#005BBF] dark:text-[#64B5FF]">省赛：</span>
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
                        onClick={() => void openExternalUrl(provincial.url)}
                        className="glass-btn-primary inline-flex items-center justify-center gap-1 rounded-[10px] px-3 py-2 text-xs"
                      >
                        <span>去省赛</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(school.url)}
                        className="glass-pill-btn inline-flex items-center justify-center gap-1 rounded-[10px] px-3 py-2 text-xs font-semibold"
                      >
                        <span>去校赛</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {(onOpenPreview || onSummarizeDual || onShareDual) && (
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
                        {onOpenPreview && (
                          <button
                            type="button"
                            onClick={() => onOpenPreview(match, school, provincial)}
                            className="mr-auto inline-flex items-center gap-1 rounded-lg bg-[#34C759]/15 px-2.5 py-1 text-[11px] font-semibold text-[#1D7A38] transition-colors hover:bg-[#34C759]/20 dark:bg-[#30D158]/15 dark:text-[#6EE78F]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>预览省赛信息</span>
                          </button>
                        )}
                        {onSummarizeDual && (
                          <button
                            type="button"
                            onClick={() => onSummarizeDual(match, school, provincial)}
                            className="inline-flex items-center gap-1 rounded-lg bg-brand-600/10 px-2.5 py-1 text-[11px] font-semibold text-brand-700 transition-colors hover:bg-brand-600/20 dark:bg-brand-400/15 dark:text-brand-300"
                          >
                            <Bot className="h-3.5 w-3.5" />
                            <span>AI 对比总结</span>
                          </button>
                        )}
                        {onShareDual && (
                          <button
                            type="button"
                            onClick={() => onShareDual(match, school, provincial)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#98989D] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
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
                className="glass-pill-btn inline-flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-semibold"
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
