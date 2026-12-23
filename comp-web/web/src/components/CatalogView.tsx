import { useMemo, useState } from 'react';
import { Award, CheckCircle2, ExternalLink, Eye, Info } from 'lucide-react';
import type { CatalogDocument, CatalogItem, CategoryId, CompetitionItem } from '../types/contract';
import { CATEGORIES, CATEGORY_MAP, TIER_MAP } from '../constants/taxonomy';
import { openExternalUrl } from '../services/nativeBridge';
import { parseIsoParts } from '../utils/dates';

interface CatalogViewProps {
  catalog: CatalogDocument;
  competitionsById: Map<string, CompetitionItem>;
  query: string;
  todayIso: string;
  onOpenPreview?: (item: CatalogItem) => void;
}

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function CatalogView({
  catalog,
  competitionsById,
  query,
  todayIso,
  onOpenPreview,
}: CatalogViewProps) {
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
      <div className="glass-panel flex items-start gap-3 rounded-2xl p-4 text-xs leading-relaxed text-[#6E6E73] dark:text-[#98989D]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF9500]" />
        <div>
          <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{catalog.catalogVersion}</p>
          <p className="mt-0.5">{catalog.disclaimer}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-panel space-y-3 rounded-2xl p-4">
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
                    ? 'glass-btn-primary'
                    : 'bg-black/[0.045] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-[#D1D1D6] dark:hover:bg-white/[0.14]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="glass-pill-btn inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium">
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
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F]'
                : 'bg-black/[0.045] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-[#D1D1D6]'
            }`}
          >
            全部学科 ({catalog.items.length})
          </button>
          {CATEGORIES.filter((c) => c.id !== 'other').map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F]'
                  : 'bg-black/[0.045] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-[#D1D1D6]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-black/[0.06] pt-2.5 text-[11px] text-[#6E6E73] dark:border-white/[0.08] dark:text-[#98989D]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded bg-[#FF9500]" />
            常规报名月
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded bg-brand-600" />
            常规比赛月
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded border border-[#1D1D1F] bg-transparent dark:border-[#F5F5F7]" />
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
              className="glass-card glass-card-hover flex min-w-0 flex-col justify-between rounded-2xl p-4"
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

                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
                  {matchedComps.length > 0 && onOpenPreview ? (
                    <button
                      type="button"
                      onClick={() => onOpenPreview(item)}
                      className="text-left transition-colors hover:text-brand-700 dark:hover:text-brand-300"
                    >
                      {item.canonicalName}
                    </button>
                  ) : (
                    item.canonicalName
                  )}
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
                      className="glass-sub rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300"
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
                      const bgClass = event
                        ? 'bg-brand-600 text-white'
                        : signup
                          ? 'bg-[#FF9500]/20 text-[#9A4E00] dark:bg-[#FF9F0A]/25 dark:text-[#FFB340]'
                          : 'bg-[#F2F2F7] text-[#8E8E93] dark:bg-[#2C2C2E] dark:text-[#636366]';
                      return (
                        <div
                          key={m}
                          title={`${m}月${signup ? ' · 常规报名' : ''}${event ? ' · 常规比赛' : ''}`}
                          className={`tabular-nums relative flex h-6 items-center justify-center rounded-md text-[10px] font-semibold ${bgClass} ${
                            isNow ? 'ring-2 ring-[#1D1D1F] ring-offset-1 dark:ring-[#F5F5F7] dark:ring-offset-[#1C1C1E]' : ''
                          }`}
                        >
                          {m}
                          {signup && event && (
                            <span
                              aria-hidden="true"
                              className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[#FF9F0A]"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                <div className="flex flex-wrap gap-1.5">
                  {matchedComps.length > 0 && onOpenPreview && (
                    <button
                      type="button"
                      onClick={() => onOpenPreview(item)}
                      className="glass-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs"
                    >
                      <Eye className="h-3 w-3" />
                      <span>预览比赛</span>
                    </button>
                  )}
                  {matchedComps.map((comp) => (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => void openExternalUrl(comp.url)}
                      className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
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
                    className="glass-pill-btn ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium"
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
