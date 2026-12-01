import { useState } from 'react';
import {
  Download,
  ExternalLink,
  Layers,
  Monitor,
  PenTool,
  Smartphone,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import type { TeamProfile } from '../types/contract';
import { openExternalUrl } from '../services/nativeBridge';
import { SignatureTool } from './SignatureTool';
import { TeamInfoTool } from './TeamInfoTool';

type ToolboxSubTab = 'team' | 'signature' | 'media';

interface ToolboxViewProps {
  teamProfiles: TeamProfile[];
  onAddTeamProfile: (entry: Omit<TeamProfile, 'id' | 'createdAt' | 'updatedAt'>) => boolean;
  onUpdateTeamProfile: (
    id: string,
    patch: Omit<TeamProfile, 'id' | 'createdAt' | 'updatedAt'>,
  ) => boolean;
  onRemoveTeamProfile: (id: string) => boolean;
  onNotifyToast: (msg: string) => void;
}

const RUANCANG_URL = 'https://ruancang.net/';
const YUNX_ANDROID_RELEASES_URL = 'https://github.com/CYQawa/YunX/releases';
const YUNX_ANDROID_REPO_URL = 'https://github.com/CYQawa/YunX';
const YUNX_DESKTOP_RELEASES_URL = 'https://github.com/tidain/YunX-Desktop/releases';

const RUANCANG_TAGS = [
  'Adobe 全家桶',
  '3D 建模 / Blender / C4D',
  '影视剪辑 / 达芬奇 / AE',
  'CAD / BIM / 工业设计',
  '数媒交互 / 音频处理',
];

const YUNX_TAGS = [
  'AGPL-3.0 开源免费',
  'Android APK 原生端',
  'Windows 桌面端',
  '网盘/视频分片高速下载',
];

export function ToolboxView({
  teamProfiles,
  onAddTeamProfile,
  onUpdateTeamProfile,
  onRemoveTeamProfile,
  onNotifyToast,
}: ToolboxViewProps) {
  const [subTab, setSubTab] = useState<ToolboxSubTab>('team');

  return (
    <div className="space-y-5">
      {/* Top Toolbox Sub-nav */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-2 sm:p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden items-center gap-1.5 px-2 text-xs font-bold text-slate-700 sm:inline-flex dark:text-slate-200">
            <Wrench className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            <span>备赛工具箱</span>
          </span>

          <button
            type="button"
            onClick={() => setSubTab('team')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
              subTab === 'team'
                ? 'glass-btn-primary'
                : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>队伍信息卡 ({teamProfiles.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('signature')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
              subTab === 'signature'
                ? 'glass-btn-primary'
                : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>图片转电子签名</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('media')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
              subTab === 'media'
                ? 'glass-btn-primary'
                : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>数媒与下载工具</span>
          </button>
        </div>

        {/* Direct 1-click shortcut button to RuanCang.Net */}
        <button
          type="button"
          onClick={() => void openExternalUrl(RUANCANG_URL)}
          className="glass-pill-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
        >
          <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
          <span>软仓 RuanCang.Net</span>
          <ExternalLink className="h-3 w-3 opacity-75" />
        </button>
      </div>

      {subTab === 'team' && (
        <TeamInfoTool
          teamProfiles={teamProfiles}
          onAdd={onAddTeamProfile}
          onUpdate={onUpdateTeamProfile}
          onRemove={onRemoveTeamProfile}
          onNotifyToast={onNotifyToast}
        />
      )}

      {subTab === 'signature' && <SignatureTool onNotifyToast={onNotifyToast} />}

      {subTab === 'media' && (
        <div className="space-y-4">
          <section className="glass-panel rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/15 px-2.5 py-1 text-[11px] font-bold text-brand-800 dark:text-brand-200">
                  <Layers className="h-3.5 w-3.5" />
                  <span>数媒开发工具合集</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  软仓 | RuanCang.Net — 设计与数媒软件聚合入口
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  适合数字媒体艺术、视传设计、计算机设计与工程类竞赛选手快速查找常用创作工具资源，涵盖平面/UI、三维建模、影视后期剪辑、CAD 制图与音频处理等领域。
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {RUANCANG_TAGS.map((tag) => (
                    <span
                      key={tag}
                      className="glass-sub rounded-lg px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void openExternalUrl(RUANCANG_URL)}
                className="glass-btn-primary inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-2.5 text-xs"
              >
                <span>前往 软仓 | RuanCang.Net</span>
                <ExternalLink className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-950 dark:text-amber-200">
              安全与合规提示：第三方软件站仅供个人学习参考；正式参加学科竞赛或商业交付时，请优先使用学校正版授权或开源软件（如 Blender、GIMP、Krita、DaVinci Resolve 免费版），下载安装包时注意核对来源与捆绑选项。
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/15 px-2.5 py-1 text-[11px] font-bold text-brand-800 dark:text-brand-200">
                  <Download className="h-3.5 w-3.5" />
                  <span>开源高速下载工具 · 官方 GitHub Releases</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  云析 (YunX) — 官方开源直达卡片
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  手机或电脑需要从网盘获取大型赛题数据集、软件镜像或参赛素材时，可直接前往云析 GitHub 官方 Releases 下载对应安装包（安卓选择 `.apk`，桌面端选择 Windows 安装/便携包）。
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {YUNX_TAGS.map((tag) => (
                    <span
                      key={tag}
                      className="glass-sub rounded-lg px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openExternalUrl(YUNX_ANDROID_RELEASES_URL)}
                  className="glass-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs"
                >
                  <Smartphone className="h-4 w-4" />
                  <span>下载安卓 APK (Releases)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void openExternalUrl(YUNX_DESKTOP_RELEASES_URL)}
                  className="glass-pill-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Windows 桌面版</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void openExternalUrl(YUNX_ANDROID_REPO_URL)}
                  className="glass-pill-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                >
                  <span>GitHub 源码仓库</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-950 dark:text-amber-200">
              防骗与风控提示：云析官方仓库声明项目永久免费开源（安卓仓库 <code className="rounded bg-amber-500/15 px-1">CYQawa/YunX</code>，桌面仓库 <code className="rounded bg-amber-500/15 px-1">tidain/YunX-Desktop</code>），任何收费/充值版本均为二次打包，请勿轻信；使用第三方网盘解析功能时请自行注意网盘账号风控风险。
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
