import { useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  ExternalLink,
  Globe,
  Link2,
  Plus,
  Trash2,
} from 'lucide-react';
import type { CategoryId, CompetitionItem, CustomBookmark, SourceMeta } from '../types/contract';
import { CATEGORIES, CATEGORY_MAP } from '../constants/taxonomy';
import { sanitizeHttpUrl } from '../utils/filters';
import { downloadIcsFile } from '../utils/ics';
import { CompetitionCard } from './CompetitionCard';

interface MyHubViewProps {
  favoriteCompetitions: CompetitionItem[];
  sources: SourceMeta[];
  bookmarks: CustomBookmark[];
  todayIso: string;
  newIds: Set<string>;
  favoriteIds: Set<string>;
  onToggleFavorite: (id: string) => void;
  onAddBookmark: (entry: Omit<CustomBookmark, 'id' | 'createdAt'>) => void;
  onRemoveBookmark: (id: string) => void;
}

export function MyHubView({
  favoriteCompetitions,
  sources,
  bookmarks,
  todayIso,
  newIds,
  favoriteIds,
  onToggleFavorite,
  onAddBookmark,
  onRemoveBookmark,
}: MyHubViewProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<CategoryId>('other');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const exportableFavorites = favoriteCompetitions.filter((c) =>
    Boolean(c.registrationDeadline || c.startDate),
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    const safeUrl = sanitizeHttpUrl(url);
    if (!cleanName) {
      setError('请输入网站名称');
      return;
    }
    if (!safeUrl) {
      setError('请输入有效的 http:// 或 https:// 网址');
      return;
    }
    onAddBookmark({
      name: cleanName,
      url: safeUrl,
      category,
      note: note.trim() || undefined,
    });
    setName('');
    setUrl('');
    setNote('');
    setError(null);
  };

  return (
    <div className="space-y-6">
      {/* Saved Favorites */}
      <section className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-card sm:p-5 dark:border-stone-800 dark:bg-canvas-darkCard">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-amber-500" />
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                我收藏的比赛（{favoriteCompetitions.length}）
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                仅保存在当前浏览器本地，无需注册登录
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={exportableFavorites.length === 0}
            onClick={() =>
              downloadIcsFile(
                exportableFavorites,
                'comphub-favorites.ics',
                'CompHub 我收藏的竞赛日程',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>导出收藏到日历 (.ics)</span>
          </button>
        </div>

        {favoriteCompetitions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-canvas-light/60 px-4 py-8 text-center text-xs text-stone-500 dark:border-stone-700 dark:bg-canvas-darkSurface/50 dark:text-stone-400">
            还没有收藏任何比赛。点击任意赛事卡片右上角的书签图标即可加入这里集中跟进。
          </div>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {favoriteCompetitions.map((item) => (
              <CompetitionCard
                key={item.id}
                item={item}
                todayIso={todayIso}
                isNew={newIds.has(item.id)}
                isFavorite={favoriteIds.has(item.id)}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        )}
      </section>

      {/* Official Quick Portals */}
      <section className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-card sm:p-5 dark:border-stone-800 dark:bg-canvas-darkCard">
        <div className="mb-3 flex items-center gap-2">
          <Globe className="h-5 w-5 text-brand-600 dark:text-brand-400" />
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">核心平台直达入口</h2>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {sources.map((src) => (
            <a
              key={src.id}
              href={src.homeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-canvas-light/60 p-3 transition-colors hover:border-brand-400 hover:bg-white dark:border-stone-700 dark:bg-canvas-darkSurface/60 dark:hover:border-brand-600"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {src.name}
                </p>
                <p className="truncate text-xs text-stone-500 dark:text-stone-400">{src.homeUrl}</p>
              </div>
              <ExternalLink className="h-4 w-4 shrink-0 text-stone-400" />
            </a>
          ))}
        </div>
      </section>

      {/* User Custom Competition Links */}
      <section className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-card sm:p-5 dark:border-stone-800 dark:bg-canvas-darkCard">
        <div className="mb-4 flex items-center gap-2">
          <Link2 className="h-5 w-5 text-brand-600 dark:text-brand-400" />
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
              自定义专业赛事官网书签
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              把学院通知页、小众学会官网或网盘报名链接存在这里，防止长尾比赛遗漏
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mb-4 grid gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="名称（如：教务处竞赛通知 / 数学建模官网）"
            className="rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-sm text-stone-900 focus:border-brand-500 focus:bg-white focus:outline-none sm:col-span-4 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
          />
          <input
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
            }}
            placeholder="https://..."
            className="rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-sm text-stone-900 focus:border-brand-500 focus:bg-white focus:outline-none sm:col-span-4 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
          />
          <select
            aria-label="选择学科分类"
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryId)}
            className="rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-sm text-stone-800 focus:border-brand-500 focus:outline-none sm:col-span-2 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 sm:col-span-2"
          >
            <Plus className="h-4 w-4" />
            <span>添加</span>
          </button>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="备注（可选，例如：每年 5 月留意省赛报名通知）"
            className="rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-1.5 text-xs text-stone-800 focus:border-brand-500 focus:bg-white focus:outline-none sm:col-span-12 dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-200"
          />
          {error && <p className="text-xs font-medium text-rose-600 sm:col-span-12">{error}</p>}
        </form>

        {bookmarks.length === 0 ? (
          <p className="text-xs text-stone-400 dark:text-stone-500">
            暂未添加自定义书签，你可以在上方录入任意 HTTP/HTTPS 赛事平台网址。
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-stone-200/80 bg-canvas-light/60 p-3 dark:border-stone-700 dark:bg-canvas-darkSurface/60"
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-1.5">
                    <span className="rounded bg-brand-100/80 px-1.5 py-0.5 text-[10px] font-medium text-brand-800 dark:bg-brand-500/20 dark:text-brand-200">
                      {CATEGORY_MAP[bm.category]?.shortLabel ?? bm.category}
                    </span>
                  </div>
                  <a
                    href={bm.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-stone-900 hover:text-brand-700 dark:text-stone-100 dark:hover:text-brand-300"
                  >
                    <span className="truncate">{bm.name}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                  {bm.note && (
                    <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">{bm.note}</p>
                  )}
                  <p className="mt-1 truncate text-[11px] text-stone-400">{bm.url}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveBookmark(bm.id)}
                  aria-label="删除书签"
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
