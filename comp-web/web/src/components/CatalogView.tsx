import { useMemo, useState } from 'react';
import { Award, CheckCircle2, ExternalLink, Info } from 'lucide-react';
import type { CatalogDocument, CategoryId, CompetitionItem } from '../types/contract';
import { CATEGORIES, CATEGORY_MAP, TIER_MAP } from '../constants/taxonomy';
import { openExternalUrl } from '../services/nativeBridge';
import { parseIsoParts } from '../utils/dates';

interface CatalogViewProps {
  catalog: CatalogDocument;
  competitionsById: Map<string, CompetitionItem>;
  query: string;
  todayIso: string;
}

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function CatalogView({ catalog, competitionsById, query, todayIso }: CatalogViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | CategoryId>('all');
  const [selectedTier, setSelectedTier] = useState<'all' | 'national_a_ref' | 'national_b_ref'>('all');
  const [onlyMatched, setOnlyMatched] = useState(false);

  const currentMonth = parseIsoParts(todayIso)?.m ?? 11;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.items.filter((item) => {
      if (selectedCategory !== 'all' && !item.categories.includes(selectedCategory)) return false;
      if (selectedTier !== 'all' && item.referenceTier !== selectedTier) return false;
      if (onlyMatched && item.matchedCompetitionIds.length === 0) return false;
      if (q) {
        const hay = [
          item.canonicalName,
          ...item.aliases,
          ...item.categories.map((c) => CATEGORY_MAP[c]?.label ?? c),
        ]
          .join(' ')
          .toLowerCase();
        if (!q.split(/\s+/).filter(Boolean).every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }, [catalog.items, onlyMatched, query, selectedCategory, selectedTier]);

  return (
    <div className="space-y-4">
      {/* Authoritative Disclaimer */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
        <div>
          <p className="font-semibold">{catalog.catalogVersion}</p>
          <p className="mt-0.5 text-amber-900/90 dark:text-amber-200/90">{catalog.disclaimer}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-stone-200/80 bg-white p-4 shadow-card dark:border-stone-800 dark:bg-canvas-darkCard">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: '全部参考级别' },
                { id: 'national_a_ref', label: '国内A类(参考)' },
                { id: 'national_b_ref', label: '国内B类(参考)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedTier(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedTier === opt.id
                    ? 'bg-brand-600 text-white'
                    : 'bg-canvas-surface text-stone-700 hover:bg-brand-100/70 dark:bg-canvas-darkSurface dark:text-stone-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 dark:border-stone-700 dark:text-stone-300">
            <input
              type="checkbox"
              checked={onlyMatched}
              onChange={(e) => setOnlyMatched(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-brand-600"
            />
            <span>仅看当年已发通知</span>
          </label>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar sm:flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ${
              selectedCategory === 'all'
                ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                : 'border border-stone-200 bg-white text-stone-700 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-300'
            }`}
          >
            全部学科 ({catalog.items.length})
          </button>
          {CATEGORIES.filter((c) => c.id !== 'other').map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ${
                selectedCategory === cat.id
                  ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                  : 'border border-stone-200 bg-white text-stone-700 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-300'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-stone-100 pt-2 text-[11px] text-stone-500 dark:border-stone-800 dark:text-stone-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded bg-amber-400/90" />
            常规报名月
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded bg-brand-600" />
            常规比赛月
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded border border-brand-600 bg-transparent" />
            当前月（{currentMonth} 月）
          </span>
          <span className="tabular-nums ml-auto">共匹配 {filtered.length} 项目录</span>
        </div>
      </div>

      {/* Catalog Grid */}
      <div className="grid gap-3.5 md:grid-cols-2">
        {filtered.map((item) => {
          const tier = TIER_MAP[item.referenceTier];
          const matchedComps = item.matchedCompetitionIds
            .map((id) => competitionsById.get(id))
            .filter((c): c is CompetitionItem => Boolean(c));

          return (
            <article
              key={item.id}
              className="flex min-w-0 flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-4 shadow-card transition-all hover:border-brand-300 dark:border-stone-800 dark:bg-canvas-darkCard dark:hover:border-brand-700"
            >
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${tier.badgeClass}`}>
                    {tier.label}
                  </span>
                  {item.inNationalWhitelist && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/25">
                      <Award className="h-3 w-3" />
                      高教学会白名单
                    </span>
                  )}
                  {matchedComps.length > 0 && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-md bg-emerald-100/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      当年已发布 ({matchedComps.length})
                    </span>
                  )}
                </div>

                <h3 className="text-[15px] font-semibold text-stone-900 dark:text-stone-50">
                  {item.canonicalName}
                </h3>

                {item.aliases.length > 0 && (
                  <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                    常见简称：{item.aliases.join(' / ')}
                  </p>
                )}

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.categories.map((cat) => (
                    <span
                      key={cat}
                      className="rounded-md bg-canvas-surface px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:bg-canvas-darkSurface dark:text-stone-300"
                    >
                      {CATEGORY_MAP[cat]?.label ?? cat}
                    </span>
                  ))}
                </div>

                {/* 12-Month Heat Strip */}
                <div className="mt-3.5">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                    <span>全年惯例周期（参考）</span>
                    <span className="tabular-nums">
                      报名 {item.typicalSignupMonths.map((m) => `${m}月`).join('·') || '—'} / 比赛{' '}
                      {item.typicalEventMonths.map((m) => `${m}月`).join('·') || '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-1">
                    {MONTHS.map((m) => {
                      const signup = item.typicalSignupMonths.includes(m);
                      const event = item.typicalEventMonths.includes(m);
                      const isNow = m === currentMonth;
                      const bgClass =
                        signup && event
                          ? 'bg-gradient-to-br from-amber-400 to-brand-600 text-white'
                          : event
                            ? 'bg-brand-600 text-white'
                            : signup
                              ? 'bg-amber-400/90 text-amber-950'
                              : 'bg-canvas-surface text-stone-400 dark:bg-canvas-darkSurface dark:text-stone-500';
                      return (
                        <div
                          key={m}
                          title={`${m}月${signup ? ' · 常规报名' : ''}${event ? ' · 常规比赛' : ''}`}
                          className={`tabular-nums flex h-6 items-center justify-center rounded text-[10px] font-semibold ${bgClass} ${
                            isNow ? 'ring-2 ring-stone-900 ring-offset-1 dark:ring-white dark:ring-offset-canvas-darkCard' : ''
                          }`}
                        >
                          {m}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 dark:border-stone-800/80">
                <div className="flex flex-wrap gap-1.5">
                  {matchedComps.map((comp) => (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => void openExternalUrl(comp.url)}
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      <span>{comp.sourceName}</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  ))}
                </div>
                {item.officialUrl && (
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(item.officialUrl!)}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-brand-400 hover:text-brand-700 dark:border-stone-700 dark:text-stone-300"
                  >
                    <span>官方网站</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
