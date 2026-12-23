import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileText, RotateCcw, Users } from 'lucide-react';
import type { TeamProfile } from '../types/contract';
import {
  analyzeTextMetrics,
  COMPETITION_DOC_TEMPLATES,
  renderCompetitionDocTemplate,
  type CompetitionDocInputs,
  type CompetitionDocTemplateId,
} from '../utils/competitionDocTemplates';
import { copyTextToClipboard } from '../utils/teamTemplates';

interface CopyTemplatesToolProps {
  teamProfiles: TeamProfile[];
  onNotifyToast: (msg: string) => void;
}

const DEFAULT_INPUTS: CompetitionDocInputs = {
  competitionName: '',
  projectName: '',
  leaveRange: '',
  neededRoles: '',
};

export function CopyTemplatesTool({ teamProfiles, onNotifyToast }: CopyTemplatesToolProps) {
  const [selectedId, setSelectedId] = useState<CompetitionDocTemplateId>('contact_advisor');
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teamProfiles[0]?.id ?? '');
  const [inputs, setInputs] = useState<CompetitionDocInputs>(DEFAULT_INPUTS);
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (selectedTeamId && !teamProfiles.some((t) => t.id === selectedTeamId)) {
      setSelectedTeamId(teamProfiles[0]?.id ?? '');
    } else if (!selectedTeamId && teamProfiles.length > 0) {
      setSelectedTeamId(teamProfiles[0].id);
    }
  }, [selectedTeamId, teamProfiles]);

  const activeTeam = useMemo(
    () => teamProfiles.find((t) => t.id === selectedTeamId) ?? null,
    [selectedTeamId, teamProfiles],
  );

  const activeMeta = useMemo(
    () => COMPETITION_DOC_TEMPLATES.find((t) => t.id === selectedId) ?? COMPETITION_DOC_TEMPLATES[0],
    [selectedId],
  );

  const generatedText = useMemo(
    () => renderCompetitionDocTemplate(selectedId, activeTeam, inputs),
    [selectedId, activeTeam, inputs],
  );

  const displayText = customDraft ?? generatedText;
  const metrics = useMemo(() => analyzeTextMetrics(displayText), [displayText]);

  const handleSelectTemplate = (id: CompetitionDocTemplateId) => {
    setSelectedId(id);
    setCustomDraft(null);
    setCopied(false);
  };

  const handleFieldChange = (patch: Partial<CompetitionDocInputs>) => {
    setInputs((prev) => ({ ...prev, ...patch }));
    setCustomDraft(null);
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(displayText);
    if (ok) {
      setCopied(true);
      onNotifyToast(`已复制「${activeMeta.shortTitle}」文书内容`);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onNotifyToast('复制失败，请手动全选文本框复制');
    }
  };

  const speakTimeText =
    metrics.estimatedSpeakSeconds >= 60
      ? `${Math.floor(metrics.estimatedSpeakSeconds / 60)}分${metrics.estimatedSpeakSeconds % 60}秒`
      : `${metrics.estimatedSpeakSeconds}秒`;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Left: Template Picker & Auto-Fill Controls */}
      <div className="space-y-4 lg:col-span-5">
        <section className="glass-panel rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600/10 text-brand-600 dark:bg-brand-400/15 dark:text-brand-400">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  常用参赛文书模板
                </h2>
                <p className="text-[11px] text-[#8E8E93]">
                  自动带入队伍信息卡，改完一键复制
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            {COMPETITION_DOC_TEMPLATES.map((tpl) => {
              const active = tpl.id === selectedId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id)}
                  className={`flex w-full flex-col rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-brand-600 bg-brand-600/[0.08] text-[#1D1D1F] dark:border-brand-400 dark:bg-brand-400/15 dark:text-[#F5F5F7]'
                      : 'border-transparent bg-[#F2F2F7] text-[#3A3A3C] hover:bg-black/[0.07] dark:bg-[#2C2C2E] dark:text-[#D1D1D6] dark:hover:bg-white/[0.12]'
                  }`}
                >
                  <span className="text-xs font-semibold">{tpl.title}</span>
                  <span className="mt-0.5 text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                    {tpl.scene}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bind Team Profile & Quick Variables */}
        <section className="glass-panel space-y-3 rounded-2xl p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              <Users className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
              <span>联动队伍信息与快捷填空</span>
            </span>
            {teamProfiles.length === 0 && (
              <span className="text-[11px] text-[#8E8E93]">未建队伍，使用占位符</span>
            )}
          </div>

          {teamProfiles.length > 0 && (
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                自动带入队伍信息卡
              </span>
              <select
                value={selectedTeamId}
                onChange={(e) => {
                  setSelectedTeamId(e.target.value);
                  setCustomDraft(null);
                }}
                className="glass-input w-full text-xs font-medium"
              >
                <option value="">不绑定队伍（使用通用占位符）</option>
                {teamProfiles.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.teamName}（{team.members.length} 人）
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                目标赛事名称（可选）
              </span>
              <input
                type="text"
                value={inputs.competitionName}
                onChange={(e) => handleFieldChange({ competitionName: e.target.value })}
                placeholder="如：2026 全国大学生数学建模竞赛"
                className="glass-input w-full text-xs"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                项目 / 选题名称（可选）
              </span>
              <input
                type="text"
                value={inputs.projectName}
                onChange={(e) => handleFieldChange({ projectName: e.target.value })}
                placeholder="如：高校竞赛智能聚合与双报核对平台"
                className="glass-input w-full text-xs"
              />
            </label>

            {selectedId === 'leave_request' && (
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                  请假时间 / 缺课节次
                </span>
                <input
                  type="text"
                  value={inputs.leaveRange}
                  onChange={(e) => handleFieldChange({ leaveRange: e.target.value })}
                  placeholder="如：5月15日 第3-4节至5月16日"
                  className="glass-input w-full text-xs"
                />
              </label>
            )}

            {selectedId === 'recruit_teammates' && (
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                  急缺岗位 / 方向
                </span>
                <input
                  type="text"
                  value={inputs.neededRoles}
                  onChange={(e) => handleFieldChange({ neededRoles: e.target.value })}
                  placeholder="如：PPT路演设计、前端开发、论文写作"
                  className="glass-input w-full text-xs"
                />
              </label>
            )}
          </div>
        </section>
      </div>

      {/* Right: Editable Preview + Word Count + Copy */}
      <section className="glass-panel flex flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-7">
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-black/[0.06] pb-3 dark:border-white/[0.08]">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                {activeMeta.title}
              </h3>
              <p className="mt-0.5 text-xs text-[#6E6E73] dark:text-[#98989D]">{activeMeta.tip}</p>
            </div>

            <div className="flex items-center gap-1.5">
              {customDraft !== null && (
                <button
                  type="button"
                  onClick={() => setCustomDraft(null)}
                  className="glass-pill-btn inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1.5 text-xs font-medium"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>恢复模板</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="glass-btn-primary inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-1.5 text-xs"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? '已复制' : '一键复制全文'}</span>
              </button>
            </div>
          </div>

          <textarea
            aria-label="文书正文编辑区"
            value={displayText}
            onChange={(e) => setCustomDraft(e.target.value)}
            rows={13}
            className="glass-input w-full resize-y font-sans text-[13px] leading-relaxed"
          />
        </div>

        {/* Live Text Metrics Strip (useful for 300-word / 500-char signup limits & pitch duration) */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3 text-[11px] text-[#6E6E73] dark:border-white/[0.08] dark:text-[#98989D]">
          <div className="tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              非空字数 <strong className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{metrics.nonWhitespaceChars}</strong>
            </span>
            <span>
              汉字 <strong className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{metrics.chineseChars}</strong>
            </span>
            <span>
              含空白字符 <strong className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{metrics.totalChars}</strong>
            </span>
            <span>
              预计朗读 <strong className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{speakTimeText}</strong>
            </span>
          </div>
          <span className="text-[#8E8E93]">可直接修改正文，复制后即发</span>
        </div>
      </section>
    </div>
  );
}
