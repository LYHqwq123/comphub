import { useMemo, useState } from 'react';
import {
  Compass,
  ExternalLink,
  FileText,
  PenTool,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import type { TeamProfile } from '../types/contract';
import {
  COMPETITION_RESOURCE_GROUPS,
  COMPETITION_RESOURCES,
  type CompetitionResourceItem,
  type ResourceCategoryId,
} from '../constants/competitionResources';
import { openExternalUrl } from '../services/nativeBridge';
import { CopyTemplatesTool } from './CopyTemplatesTool';
import { SignatureTool } from './SignatureTool';
import { TeamInfoTool } from './TeamInfoTool';

type ToolboxSubTab = 'team' | 'signature' | 'templates' | 'resources';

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

const BADGE_TONE_CLASS: Record<CompetitionResourceItem['badgeTone'], string> = {
  blue: 'bg-brand-600/10 text-brand-700 dark:bg-brand-400/20 dark:text-brand-300',
  green: 'bg-[#34C759]/15 text-[#1D7A38] dark:bg-[#30D158]/15 dark:text-[#6EE78F]',
  orange: 'bg-[#FF9500]/15 text-[#9A4E00] dark:bg-[#FF9F0A]/20 dark:text-[#FFB340]',
  neutral: 'bg-black/[0.05] text-[#6E6E73] dark:bg-white/[0.1] dark:text-[#98989D]',
};

const BENTOPDF_URL = 'https://www.bentopdf.com/';

export function ToolboxView({
  teamProfiles,
  onAddTeamProfile,
  onUpdateTeamProfile,
  onRemoveTeamProfile,
  onNotifyToast,
}: ToolboxViewProps) {
  const [subTab, setSubTab] = useState<ToolboxSubTab>('team');
  const [resourceFilter, setResourceFilter] = useState<'all' | ResourceCategoryId>('all');

  const visibleGroups = useMemo(() => {
    const groups =
      resourceFilter === 'all'
        ? COMPETITION_RESOURCE_GROUPS
        : COMPETITION_RESOURCE_GROUPS.filter((g) => g.id === resourceFilter);
    return groups.map((group) => ({
      ...group,
      items: COMPETITION_RESOURCES.filter((item) => item.category === group.id),
    }));
  }, [resourceFilter]);

  return (
    <div className="space-y-5">
      {/* Top Toolbox Sub-nav */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-2 sm:p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-1.5 px-2 text-xs font-semibold text-[#1D1D1F] sm:inline-flex dark:text-[#F5F5F7]">
            <Wrench className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            <span>备赛工具箱</span>
          </span>

          <div className="apple-segmented flex-wrap">
            <button
              type="button"
              data-active={subTab === 'team' ? 'true' : 'false'}
              onClick={() => setSubTab('team')}
              className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs sm:px-3"
            >
              <Users className="h-3.5 w-3.5" />
              <span>队伍信息卡 ({teamProfiles.length})</span>
            </button>

            <button
              type="button"
              data-active={subTab === 'signature' ? 'true' : 'false'}
              onClick={() => setSubTab('signature')}
              className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs sm:px-3"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>电子签名</span>
            </button>

            <button
              type="button"
              data-active={subTab === 'templates' ? 'true' : 'false'}
              onClick={() => setSubTab('templates')}
              className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs sm:px-3"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>文书模板</span>
            </button>

            <button
              type="button"
              data-active={subTab === 'resources' ? 'true' : 'false'}
              onClick={() => setSubTab('resources')}
              className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs sm:px-3"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>资源导航</span>
            </button>
          </div>
        </div>

        {/* Direct 1-click shortcut to privacy-first PDF tool */}
        <button
          type="button"
          onClick={() => void openExternalUrl(BENTOPDF_URL)}
          className="glass-pill-btn inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium"
        >
          <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
          <span>免费 PDF 合并 (BentoPDF)</span>
          <ExternalLink className="h-3 w-3 opacity-70" />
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

      {subTab === 'templates' && (
        <CopyTemplatesTool teamProfiles={teamProfiles} onNotifyToast={onNotifyToast} />
      )}

      {subTab === 'resources' && (
        <div className="space-y-6">
          {/* Filter Bar for Resource Categories */}
          <div className="glass-panel flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setResourceFilter('all')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  resourceFilter === 'all'
                    ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F]'
                    : 'bg-black/[0.045] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-[#D1D1D6]'
                }`}
              >
                全部资源 ({COMPETITION_RESOURCES.length})
              </button>
              {COMPETITION_RESOURCE_GROUPS.map((group) => {
                const active = resourceFilter === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setResourceFilter(group.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'glass-btn-primary'
                        : 'bg-black/[0.045] text-[#3A3A3C] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-[#D1D1D6]'
                    }`}
                  >
                    {group.label}
                  </button>
                );
              })}
            </div>

            <span className="inline-flex items-center gap-1 text-[11px] text-[#6E6E73] dark:text-[#98989D]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#34C759]" />
              <span>优先收录开源、免会员与官方入口</span>
            </span>
          </div>

          {/* Unboxed Apple Grouped Resource Sections directly on Tier 0 canvas */}
          {visibleGroups.map((group) => (
            <section key={group.id} className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                <div>
                  <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {group.label}
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">{group.subtitle}</p>
                </div>
                <span className="tabular-nums text-xs text-[#8E8E93]">{group.items.length} 项</span>
              </div>

              <div className="grid gap-3.5 md:grid-cols-2">
                {group.items.map((item) => (
                  <article
                    key={item.id}
                    className="glass-card glass-card-hover flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {item.name}
                        </h3>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${BADGE_TONE_CLASS[item.badgeTone]}`}
                        >
                          {item.badge}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-[#6E6E73] dark:text-[#98989D]">
                        {item.description}
                      </p>

                      <div className="flex flex-wrap gap-1.5">
                        {item.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-black/[0.045] px-2 py-0.5 text-[11px] font-medium text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {item.notice && (
                        <div className="rounded-xl bg-[#F2F2F7] px-3 py-2 text-[11px] leading-relaxed text-[#6E6E73] dark:bg-[#2C2C2E] dark:text-[#98989D]">
                          {item.notice}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(item.url)}
                        className="glass-btn-primary inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs"
                      >
                        <span>{item.primaryLabel}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>

                      {item.secondaryLinks?.map((sec) => (
                        <button
                          key={sec.url}
                          type="button"
                          onClick={() => void openExternalUrl(sec.url)}
                          className="glass-pill-btn inline-flex items-center gap-1 rounded-[10px] px-3 py-2 text-xs font-medium"
                        >
                          <span>{sec.label}</span>
                          <ExternalLink className="h-3 w-3 opacity-70" />
                        </button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
