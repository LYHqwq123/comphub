import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Loader2,
  RefreshCw,
  Settings,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import type { AiConfig, AiSummaryEntry } from '../types/contract';
import { formatTimestamp } from '../utils/dates';

export interface AiModalState {
  open: boolean;
  cacheKey: string;
  title: string;
  loading: boolean;
  stageLabel: string;
  entry: AiSummaryEntry | null;
  error: string | null;
  insufficientText: boolean;
  rawExcerpt: string;
  mode: 'single' | 'dual';
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-stone-900 dark:text-stone-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function SafeMarkdownBlock({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-stone-700 dark:text-stone-200">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (/^#{1,4}\s+/.test(line)) {
          return (
            <h4
              key={idx}
              className="pt-2 text-[13px] font-bold text-brand-800 dark:text-brand-300"
            >
              {line.replace(/^#{1,4}\s+/, '')}
            </h4>
          );
        }
        if (/^[-*+]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
          const content = line.replace(/^([-*+]|\d+\.)\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
              <p className="flex-1">{renderInlineBold(content)}</p>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export function AiSummaryModal({
  state,
  aiConfig,
  onClose,
  onRegenerate,
  onManualSummarize,
  onShareSummary,
  onOpenSettings,
}: {
  state: AiModalState;
  aiConfig: AiConfig;
  onClose: () => void;
  onRegenerate: () => void;
  onManualSummarize: (manualText: string) => void;
  onShareSummary: (entry: AiSummaryEntry) => void;
  onOpenSettings: () => void;
}) {
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    if (!state.open) {
      setManualText('');
    }
  }, [state.open]);

  if (!state.open) return null;

  const hasApiKey = Boolean(aiConfig.apiKey.trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI 赛事内容总结"
        onClick={(e) => e.stopPropagation()}
        className="glass-modal max-h-[86vh] w-full max-w-xl overflow-y-auto rounded-2xl p-5"
      >
        <div className="mb-3.5 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold leading-snug tracking-tight text-[#1D1D1F] sm:text-base dark:text-[#F5F5F7]">
                AI 参赛指南总结
              </h2>
              <p className="mt-0.5 line-clamp-2 text-xs text-[#6E6E73] dark:text-[#98989D]">
                {state.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭总结弹窗"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition-colors hover:bg-black/[0.1] hover:text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#98989D] dark:hover:bg-white/[0.16] dark:hover:text-[#F5F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!hasApiKey ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-100">
            <p className="font-semibold">尚未配置 AI API Key</p>
            <p className="mt-1 leading-relaxed">
              请前往「我的 → App 设置」选择 DeepSeek / 硅基流动 / 通义千问等预设并填入你的 API Key（仅保存在本地手机）。
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>去配置 API</span>
            </button>
          </div>
        ) : state.loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-10 text-xs text-stone-500 dark:text-stone-400">
            <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
            <p className="font-medium text-stone-700 dark:text-stone-200">{state.stageLabel}</p>
            <p className="text-[11px] text-stone-400">模型：{aiConfig.model || '未指定'}</p>
          </div>
        ) : state.error ? (
          <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-xs text-rose-900 dark:border-rose-500/35 dark:bg-rose-950/30 dark:text-rose-100">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold">生成总结失败</p>
                <p className="mt-1 leading-relaxed">{state.error}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>重试</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-medium text-rose-800 dark:border-rose-700 dark:bg-canvas-darkSurface dark:text-rose-200"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>检查 API 设置</span>
              </button>
            </div>
          </div>
        ) : state.insufficientText ? (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-amber-300 bg-amber-50/85 p-3.5 text-amber-950 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-100">
              <p className="font-semibold">原通知正文文字过少（可能以图片或附件 PDF 为主）</p>
              <p className="mt-1 leading-relaxed">
                为防止 AI 凭空编造规则，已阻止直接总结。你可以先打开原网页复制通知或 PDF 文本粘贴到下方让 AI 总结。
              </p>
            </div>
            <textarea
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              rows={5}
              placeholder="在此粘贴从通知页或附件里复制的规则正文…"
              className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 p-3 text-xs text-stone-800 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
            />
            <button
              type="button"
              disabled={manualText.trim().length < 20}
              onClick={() => onManualSummarize(manualText.trim())}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>使用粘贴文本生成总结</span>
            </button>
          </div>
        ) : state.entry ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E]">
              <SafeMarkdownBlock markdown={state.entry.summaryMarkdown} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
              <span>
                由 {state.entry.model} 总结 · {formatTimestamp(state.entry.createdAt)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRegenerate}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>重新生成</span>
                </button>
                <button
                  type="button"
                  onClick={() => onShareSummary(state.entry!)}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  <Share2 className="h-3 w-3" />
                  <span>分享给队友</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
