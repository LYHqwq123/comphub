import { useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { AdminSyncConfig } from '../types/contract';
import { verifyDevCode } from '../services/devAuth';
import { openExternalUrl } from '../services/nativeBridge';
import { formatTimestamp } from '../utils/dates';

interface DeveloperOptionsSectionProps {
  devUnlocked: boolean;
  adminSyncConfig: AdminSyncConfig;
  localProvincialCount: number;
  provincialFetchedAt: string | null;
  onUnlock: () => void;
  onLock: () => void;
  onChangeAdminSyncConfig: (next: AdminSyncConfig) => void;
  onClearAdminToken: () => void;
  onPushProvincialToWebsite: (options: {
    refreshFirst: boolean;
    force: boolean;
  }) => Promise<void>;
  onNotifyToast: (msg: string) => void;
}

export function DeveloperOptionsSection({
  devUnlocked,
  adminSyncConfig,
  localProvincialCount,
  provincialFetchedAt,
  onUnlock,
  onLock,
  onChangeAdminSyncConfig,
  onClearAdminToken,
  onPushProvincialToWebsite,
  onNotifyToast,
}: DeveloperOptionsSectionProps) {
  const [unlockBoxOpen, setUnlockBoxOpen] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [showToken, setShowToken] = useState(false);
  const [forcePush, setForcePush] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);

  const handleVerifyUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyDevCode(passcodeInput)) {
      setPasscodeInput('');
      setUnlockError(null);
      setUnlockBoxOpen(false);
      onUnlock();
      onNotifyToast('已解锁开发者选项');
      return;
    }
    setUnlockError('开发者代码不正确，请重新核对');
  };

  const handleRunPush = async (refreshFirst: boolean) => {
    setPushing(true);
    setPushError(null);
    try {
      await onPushProvincialToWebsite({ refreshFirst, force: forcePush });
    } catch (err) {
      setPushError(err instanceof Error ? err.message : '回传官网失败');
    } finally {
      setPushing(false);
    }
  };

  if (!devUnlocked) {
    return (
      <section className="min-w-0 rounded-2xl border border-stone-200/80 bg-white p-4 shadow-card sm:p-5 lg:col-span-2 dark:border-stone-800 dark:bg-canvas-darkCard">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-stone-500 dark:text-stone-400" />
            <div>
              <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100">
                开发者选项
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                已锁定 · 仅限管理员输入开发者代码后使用网站省赛数据回传工具
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setUnlockBoxOpen((v) => !v);
              setUnlockError(null);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-brand-400 dark:border-stone-700 dark:text-stone-200"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>{unlockBoxOpen ? '收起' : '输入开发者代码'}</span>
          </button>
        </div>

        {unlockBoxOpen && (
          <form onSubmit={handleVerifyUnlock} className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 text-xs dark:border-stone-800">
            <div className="relative min-w-[200px] flex-1">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="password"
                value={passcodeInput}
                onChange={(e) => {
                  setPasscodeInput(e.target.value);
                  setUnlockError(null);
                }}
                placeholder="请输入开发者代码"
                autoComplete="off"
                className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 py-2 pl-9 pr-3 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-stone-900 px-4 py-2 font-semibold text-white hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-900"
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>验证解锁</span>
            </button>
            {unlockError && <p className="w-full font-medium text-rose-600">{unlockError}</p>}
          </form>
        )}
      </section>
    );
  }

  return (
    <section className="min-w-0 rounded-2xl border border-amber-300/80 bg-white p-4 shadow-card sm:p-5 lg:col-span-2 dark:border-amber-500/40 dark:bg-canvas-darkCard">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
            <CloudUpload className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                开发者选项 · 管理员省赛回传官网
              </h2>
              <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
                已解锁
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              将手机直连抓取的公开省赛列表推送至 GitHub，自动触发网站构建与 GitHub Pages 部署
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onLock();
            onNotifyToast('已锁定开发者选项');
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:border-rose-300 hover:text-rose-600 dark:border-stone-700 dark:text-stone-300"
        >
          <Lock className="h-3.5 w-3.5" />
          <span>锁定隐藏</span>
        </button>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-canvas-light/70 px-3 py-2 text-xs dark:border-stone-700 dark:bg-canvas-darkSurface/60">
        <span className="text-stone-700 dark:text-stone-200">
          当前端侧公开省赛：<strong className="tabular-nums">{localProvincialCount}</strong> 项
          {provincialFetchedAt ? `（抓取于 ${formatTimestamp(provincialFetchedAt).slice(5)}）` : ''}
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 dark:text-amber-300">
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>仅上传公开赛事元数据；Token 仅存本机，不写入备份</span>
        </span>
      </div>

      <div className="grid gap-3 text-xs sm:grid-cols-2">
        <label className="block space-y-1 sm:col-span-2">
          <span className="font-semibold text-stone-700 dark:text-stone-200">
            GitHub Fine-grained PAT（需 Contents: Read &amp; Write 权限）
          </span>
          <div className="relative">
            <input
              type={showToken ? 'text' : 'password'}
              value={adminSyncConfig.githubToken}
              onChange={(e) =>
                onChangeAdminSyncConfig({ ...adminSyncConfig, githubToken: e.target.value })
              }
              placeholder="github_pat_... 或 ghp_..."
              autoComplete="off"
              className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 py-2 pl-3 pr-9 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
            />
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              aria-label={showToken ? '隐藏 Token' : '显示 Token'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
            >
              {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <label className="block space-y-1">
          <span className="font-semibold text-stone-700 dark:text-stone-200">目标仓库</span>
          <input
            type="text"
            value={adminSyncConfig.repo}
            onChange={(e) =>
              onChangeAdminSyncConfig({ ...adminSyncConfig, repo: e.target.value })
            }
            placeholder="LYHqwq123/comphub"
            className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="font-semibold text-stone-700 dark:text-stone-200">分支</span>
            <input
              type="text"
              value={adminSyncConfig.branch}
              onChange={(e) =>
                onChangeAdminSyncConfig({ ...adminSyncConfig, branch: e.target.value })
              }
              placeholder="main"
              className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-stone-700 dark:text-stone-200">API 地址</span>
            <input
              type="url"
              value={adminSyncConfig.apiBaseUrl}
              onChange={(e) =>
                onChangeAdminSyncConfig({ ...adminSyncConfig, apiBaseUrl: e.target.value })
              }
              placeholder="https://api.github.com"
              className="w-full rounded-xl border border-stone-200 bg-canvas-light/60 px-3 py-2 text-xs text-stone-900 focus:border-brand-500 focus:outline-none dark:border-stone-700 dark:bg-canvas-darkSurface dark:text-stone-100"
            />
          </label>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-stone-600 dark:text-stone-300">
          <input
            type="checkbox"
            checked={forcePush}
            onChange={(e) => setForcePush(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-brand-600"
          />
          <span>数据无变化时仍强制覆盖提交</span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {adminSyncConfig.githubToken && (
            <button
              type="button"
              onClick={() => {
                onClearAdminToken();
                onNotifyToast('已清除本地 GitHub Token');
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:border-rose-300 hover:text-rose-600 dark:border-stone-700 dark:text-stone-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>清除 Token</span>
            </button>
          )}
          <button
            type="button"
            disabled={pushing}
            onClick={() => void handleRunPush(false)}
            className="inline-flex items-center gap-1 rounded-xl border border-brand-300 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-100 disabled:opacity-50 dark:border-brand-700 dark:bg-brand-500/15 dark:text-brand-200"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>推送当前省赛到官网</span>
          </button>
          <button
            type="button"
            disabled={pushing}
            onClick={() => void handleRunPush(true)}
            className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${pushing ? 'animate-spin' : ''}`} />
            <span>{pushing ? '同步回传中…' : '刷新省赛并回传官网'}</span>
          </button>
        </div>
      </div>

      {pushError && (
        <p className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-500/15 dark:text-rose-200">
          {pushError}
        </p>
      )}

      {adminSyncConfig.lastPushedAt && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              最近回传：{formatTimestamp(adminSyncConfig.lastPushedAt).slice(5)} · {adminSyncConfig.lastPushedCount} 项省赛
            </span>
          </span>
          {adminSyncConfig.lastCommitUrl && (
            <button
              type="button"
              onClick={() => void openExternalUrl(adminSyncConfig.lastCommitUrl!)}
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              <span>查看提交记录</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
