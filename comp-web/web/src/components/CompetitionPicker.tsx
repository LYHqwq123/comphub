import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-react';
import type { ManualAwardScope } from '../types/contract';
import {
  POPULAR_NATIONAL_IDS,
  filterPickerOptions,
  type PickerOption,
} from '../utils/competitionPicker';

interface CompetitionPickerProps {
  scope: ManualAwardScope;
  value: string;
  options: PickerOption[];
  placeholder: string;
  onChange: (title: string, matchedId: string | null) => void;
}

const SCOPE_PICKER_LABEL: Record<ManualAwardScope, { linked: string; noun: string }> = {
  national: { linked: '已选中白名单国赛', noun: '白名单国赛' },
  provincial: { linked: '已关联省赛', noun: '省赛' },
  school: { linked: '已关联校赛', noun: '校赛' },
};

const BADGE_STYLE: Record<NonNullable<PickerOption['badgeTone']>, string> = {
  gold: 'bg-amber-500/20 text-amber-800 border-amber-400/40 dark:text-amber-200',
  indigo: 'bg-indigo-500/15 text-indigo-800 border-indigo-400/35 dark:text-indigo-200',
  teal: 'bg-brand-500/15 text-brand-800 border-brand-400/35 dark:text-brand-200',
};

export function CompetitionPicker({
  scope,
  value,
  options,
  placeholder,
  onChange,
}: CompetitionPickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const filtered = useMemo(() => filterPickerOptions(options, value), [options, value]);

  const exactMatch = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    return options.find((opt) => opt.title === trimmed) ?? null;
  }, [options, value]);

  const popularNational = useMemo(() => {
    if (scope !== 'national') return [];
    const byId = new Map(options.map((opt) => [opt.id, opt]));
    return POPULAR_NATIONAL_IDS.map((id) => byId.get(id)).filter((x): x is PickerOption =>
      Boolean(x),
    );
  }, [options, scope]);

  const handleSelectOption = (opt: PickerOption) => {
    onChange(opt.title, opt.id);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-800 dark:text-slate-100">竞赛名称 *</span>
        {exactMatch ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-200">
            <Check className="h-3 w-3" />
            <span>{SCOPE_PICKER_LABEL[scope].linked}</span>
          </span>
        ) : (
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            可点击下方列表选择，也可直接输入
          </span>
        )}
      </div>

      <div className="flex items-stretch gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={value}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(e) => {
              const nextVal = e.target.value;
              const match = options.find((o) => o.title === nextVal.trim());
              onChange(nextVal, match ? match.id : null);
              if (!open) setOpen(true);
            }}
            placeholder={placeholder}
            className="glass-input w-full py-2 pl-8 pr-8 text-xs"
          />
          {value && (
            <button
              type="button"
              aria-label="清空比赛名称"
              onClick={() => {
                onChange('', null);
                setOpen(true);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="glass-pill-btn inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-brand-700 dark:text-brand-200"
        >
          <span>{open ? '收起' : '选比赛'}</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {scope === 'national' && !value.trim() && popularNational.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3 w-3 text-amber-500" />
            热门直选：
          </span>
          {popularNational.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectOption(opt)}
              className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-200"
            >
              {opt.title.replace(/全国大学生|中国国际大学生|“|”/g, '').slice(0, 10)}
            </button>
          ))}
        </div>
      )}

      {open && (
        <div className="glass-sub overflow-hidden rounded-xl border border-brand-400/30 shadow-lg">
          <div className="flex items-center justify-between border-b border-white/40 bg-white/40 px-3 py-1.5 text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <span>
              {value.trim()
                ? `找到 ${filtered.length} 项匹配${SCOPE_PICKER_LABEL[scope].noun}`
                : `可选 ${options.length} 项${SCOPE_PICKER_LABEL[scope].noun}，点击直接填入`}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="font-semibold text-brand-700 hover:underline dark:text-brand-300"
            >
              完成
            </button>
          </div>

          {value.trim() && !exactMatch && (
            <button
              type="button"
              onClick={() => {
                onChange(value.trim(), null);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2 border-b border-white/30 bg-brand-500/10 px-3 py-2 text-left text-xs font-semibold text-brand-800 hover:bg-brand-500/20 dark:border-white/10 dark:text-brand-200"
            >
              <span className="truncate">使用自定义名称：「{value.trim()}」</span>
              <span className="shrink-0 rounded-md bg-brand-600 px-1.5 py-0.5 text-[10px] text-white">
                确认
              </span>
            </button>
          )}

          <div className="max-h-52 divide-y divide-white/35 overflow-y-auto dark:divide-white/10">
            {filtered.length === 0 ? (
              <div className="px-3 py-5 text-center text-[11px] text-slate-500 dark:text-slate-400">
                未匹配到预设赛事，可直接点击上方「使用自定义名称」保存
              </div>
            ) : (
              filtered.map((opt) => {
                const selected = exactMatch?.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                      selected
                        ? 'bg-brand-500/20 text-brand-900 dark:text-brand-100'
                        : 'hover:bg-white/60 dark:hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {opt.title}
                        </span>
                        {opt.badge && (
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              BADGE_STYLE[opt.badgeTone ?? 'teal']
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.subtitle && (
                        <p className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {opt.subtitle}
                        </p>
                      )}
                    </div>
                    {selected && <Check className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
