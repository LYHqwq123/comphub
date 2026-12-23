import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  X,
} from 'lucide-react';
import type { CompetitionItem, MetaDocument, SourceHealthStatus } from '../types/contract';
import { DEFAULT_REMOTE_DATA_BASE } from '../services/dataLoader';
import { isNativeApp, openExternalUrl } from '../services/nativeBridge';
import { formatTimestamp } from '../utils/dates';
import { downloadIcsFile } from '../utils/ics';

function ModalShell({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="glass-modal max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition-colors hover:bg-black/[0.1] hover:text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#98989D] dark:hover:bg-white/[0.16] dark:hover:text-[#F5F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function IcsSubscribeModal({
  open,
  onClose,
  allCompetitions,
  filteredCompetitions,
  hasBackendIcs,
  remoteBaseUrl,
}: {
  open: boolean;
  onClose: () => void;
  allCompetitions: CompetitionItem[];
  filteredCompetitions: CompetitionItem[];
  hasBackendIcs: boolean;
  remoteBaseUrl?: string;
}) {
  const [copied, setCopied] = useState(false);

  const icsUrl = isNativeApp()
    ? `${(remoteBaseUrl?.trim() || DEFAULT_REMOTE_DATA_BASE).replace(/\/+$/, '')}/calendar.ics`
    : typeof window !== 'undefined'
      ? new URL('./data/calendar.ics', window.location.href).href
      : './data/calendar.ics';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(icsUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const schedulableFiltered = filteredCompetitions.filter((c) =>
    Boolean(c.registrationDeadline || c.startDate),
  );
  const schedulableAll = allCompetitions.filter((c) =>
    Boolean(c.registrationDeadline || c.startDate),
  );

  return (
    <ModalShell open={open} title="订阅或导出竞赛日历 (.ics)" onClose={onClose}>
      <div className="space-y-4 text-xs text-stone-600 dark:text-stone-300">
        <p className="leading-relaxed">
          支持标准 RFC 5545 日历格式：包含真实报名截止（附提前 3 天 / 1 天提醒）与比赛起止日程，绝不包含无依据的惯例猜测日期。
        </p>

        {/* Subscription URL */}
        <div className="rounded-xl border border-stone-200 bg-canvas-light/80 p-3 dark:border-stone-700 dark:bg-canvas-darkSurface">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-semibold text-stone-800 dark:text-stone-100">
              在线订阅链接（云端校赛自动更新）
            </span>
            {!hasBackendIcs && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                等待后端生成 public/data/calendar.ics
              </span>
            )}
          </div>
          {isNativeApp() && (
            <p className="mb-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
              提示：省赛由手机端实时抓取，在线订阅链接仅含云端校赛；如需把校赛+省赛一起导入手机日历，请直接使用下方「导出全部已发布」。
            </p>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={icsUrl}
              className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-stone-700 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkCard dark:text-stone-200"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? '已复制' : '复制'}</span>
            </button>
          </div>
        </div>

        {/* Direct Download Options */}
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={schedulableFiltered.length === 0}
            onClick={() =>
              void downloadIcsFile(
                schedulableFiltered,
                'comphub-filtered.ics',
                'CompHub 筛选竞赛日历',
              )
            }
            className="flex items-center justify-center gap-1.5 rounded-xl border border-brand-300 bg-brand-50 px-3 py-2.5 text-xs font-semibold text-brand-800 hover:bg-brand-100 disabled:opacity-45 dark:border-brand-700 dark:bg-brand-500/15 dark:text-brand-200"
          >
            <Download className="h-4 w-4" />
            <span>导出当前筛选 ({schedulableFiltered.length})</span>
          </button>

          <button
            type="button"
            disabled={schedulableAll.length === 0}
            onClick={() =>
              void downloadIcsFile(schedulableAll, 'comphub-all.ics', 'CompHub 全部高校竞赛日历')
            }
            className="flex items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3 py-2.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-45 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-white"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>导出全部已发布 ({schedulableAll.length})</span>
          </button>
        </div>

        {/* Guide */}
        <div className="space-y-1.5 rounded-xl bg-canvas-surface/70 p-3 leading-relaxed dark:bg-canvas-darkSurface/70">
          <p className="font-semibold text-stone-800 dark:text-stone-100">手机 / 电脑订阅方法</p>
          <p>
            <strong>iPhone / Mac 日历</strong>：打开系统「日历」→ 底部「日历」→「添加订阅日历」→ 粘贴上方链接。
          </p>
          <p>
            <strong>Android / 华为 / 小米日历</strong>：系统日历支持导入下载后的 `.ics` 文件，或通过 Outlook / 飞书 / 钉钉日历 URL 订阅同步到手机。
          </p>
          <p>
            <strong>Windows / Outlook / 飞书</strong>：日历 → 添加日历 → 从互联网/URL 订阅 → 粘贴链接即可随站点每日自动同步。
          </p>
        </div>
      </div>
    </ModalShell>
  );
}

const SOURCE_STATUS_STYLE: Record<
  SourceHealthStatus,
  { label: string; badgeClass: string; icon: typeof CheckCircle2 }
> = {
  ok: {
    label: '同步正常',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  partial: {
    label: '部分同步',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
    icon: AlertTriangle,
  },
  fallback_cached: {
    label: '已回退缓存',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
    icon: AlertTriangle,
  },
  error: {
    label: '采集异常',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
    icon: AlertTriangle,
  },
};

export function SourceStatusModal({
  open,
  onClose,
  meta,
  isMockFallback,
  fallbackReason,
  refreshing,
  onRefresh,
}: {
  open: boolean;
  onClose: () => void;
  meta: MetaDocument;
  isMockFallback: boolean;
  fallbackReason?: string;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <ModalShell open={open} title="数据源同步状态" onClose={onClose}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas-surface/80 p-3 dark:bg-canvas-darkSurface">
          <div>
            <p className="font-semibold text-stone-800 dark:text-stone-100">
              最近生成：{formatTimestamp(meta.generatedAt)}
            </p>
            <p className="tabular-nums mt-0.5 text-stone-500 dark:text-stone-400">
              总赛事 {meta.counts.total} · 双报 {meta.counts.dualMatches} · 白名单命中{' '}
              {meta.counts.whitelistMatched} · 契约 v{meta.schemaVersion}
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? '拉取中…' : '重新拉取'}</span>
          </button>
        </div>

        {isMockFallback && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-100">
            <p className="font-semibold">当前处于本地契约演示模式</p>
            <p className="mt-0.5 leading-relaxed">
              {fallbackReason ?? '待后端数据管线写入 web/public/data/*.json 后，点击「重新拉取」即可切换真实全量数据。'}
            </p>
          </div>
        )}

        <div className="space-y-2.5">
          {meta.sources.map((src) => {
            const style = SOURCE_STATUS_STYLE[src.status];
            const Icon = style.icon;
            return (
              <div
                key={src.id}
                className="rounded-xl bg-[#F2F2F7] p-3 dark:bg-[#2C2C2E]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-stone-900 dark:text-stone-50">
                      {src.name}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${style.badgeClass}`}>
                      <Icon className="h-3 w-3" />
                      {style.label}
                    </span>
                  </div>
                  <span className="tabular-nums font-semibold text-stone-700 dark:text-stone-200">
                    {src.count} 项
                  </span>
                </div>
                <p className="mt-1.5 text-stone-600 dark:text-stone-300">{src.message}</p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-stone-400">
                  <span>同步于 {formatTimestamp(src.fetchedAt)}</span>
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(src.homeUrl)}
                    className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-300"
                  >
                    <span>打开原平台</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
}
