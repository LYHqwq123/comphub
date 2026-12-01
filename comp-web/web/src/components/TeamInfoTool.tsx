import { useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  GraduationCap,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { TeamMemberInfo, TeamProfile } from '../types/contract';
import {
  TEAM_COPY_FORMATS,
  copyTextToClipboard,
  formatMemberSingleLine,
  formatTeamCopyText,
  type TeamCopyFormat,
} from '../utils/teamTemplates';

type TeamProfileInput = Omit<TeamProfile, 'id' | 'createdAt' | 'updatedAt'>;

interface TeamInfoToolProps {
  teamProfiles: TeamProfile[];
  onAdd: (entry: TeamProfileInput) => boolean;
  onUpdate: (id: string, patch: TeamProfileInput) => boolean;
  onRemove: (id: string) => boolean;
  onNotifyToast: (msg: string) => void;
}

const ROLE_SUGGESTIONS = ['队长', '算法/核心', '开发/工程', '设计/美工', '文档/答辩', '队员'];

function createEmptyMember(role = '队员'): TeamMemberInfo {
  return {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    role,
    name: '',
    studentId: '',
    majorClass: '',
    phone: '',
    email: '',
  };
}

function createEmptyForm(): TeamProfileInput {
  return {
    teamName: '',
    school: '辽东学院',
    college: '',
    advisorName: '',
    advisorTitle: '',
    advisorPhone: '',
    advisorEmail: '',
    members: [createEmptyMember('队长')],
    note: '',
  };
}

export function TeamInfoTool({
  teamProfiles,
  onAdd,
  onUpdate,
  onRemove,
  onNotifyToast,
}: TeamInfoToolProps) {
  const [editorOpen, setEditorOpen] = useState(() => teamProfiles.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TeamProfileInput>(createEmptyForm);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCopy = async (key: string, text: string, label: string) => {
    if (!text.trim()) return;
    const ok = await copyTextToClipboard(text);
    if (!ok) {
      onNotifyToast('复制失败，请检查浏览器剪贴板权限');
      return;
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
    onNotifyToast(`已复制${label}`);
  };

  const openCreateForm = () => {
    setEditingId(null);
    setForm(createEmptyForm());
    setError(null);
    setEditorOpen(true);
  };

  const openEditForm = (profile: TeamProfile) => {
    setEditingId(profile.id);
    setForm({
      teamName: profile.teamName,
      school: profile.school,
      college: profile.college,
      advisorName: profile.advisorName,
      advisorTitle: profile.advisorTitle,
      advisorPhone: profile.advisorPhone,
      advisorEmail: profile.advisorEmail,
      members:
        profile.members.length > 0
          ? profile.members.map((m) => ({ ...m }))
          : [createEmptyMember('队长')],
      note: profile.note,
    });
    setError(null);
    setEditorOpen(true);
  };

  const updateMemberField = (
    memberId: string,
    field: keyof Omit<TeamMemberInfo, 'id'>,
    value: string,
  ) => {
    setForm((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === memberId ? { ...m, [field]: value } : m)),
    }));
  };

  const addMemberRow = () => {
    if (form.members.length >= 8) {
      onNotifyToast('单支队伍最多支持添加 8 名成员');
      return;
    }
    setForm((prev) => ({
      ...prev,
      members: [...prev.members, createEmptyMember(`队员${prev.members.length}`)],
    }));
  };

  const removeMemberRow = (memberId: string) => {
    if (form.members.length <= 1) return;
    setForm((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== memberId),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.teamName.trim()) {
      setError('请填写队伍名称（或常用信息组名称，如“数模主力队”）');
      return;
    }
    const validMembers = form.members.filter((m) =>
      Boolean(m.name.trim() || m.studentId.trim() || m.phone.trim() || m.email.trim()),
    );
    if (validMembers.length === 0) {
      setError('请至少填写 1 位成员的姓名、学号或联系方式');
      return;
    }

    const saved = editingId ? onUpdate(editingId, form) : onAdd(form);
    if (!saved) {
      setError('保存失败：本地存储空间可能已满');
      return;
    }
    onNotifyToast(editingId ? '已更新队伍信息卡片' : '已保存队伍信息卡片');
    setEditorOpen(false);
    setEditingId(null);
    setForm(createEmptyForm());
    setError(null);
  };

  return (
    <div className="space-y-4">
      {/* Header & Privacy Banner */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-700 dark:text-brand-300">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                队伍常用信息卡片 & 一键复制模板
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                填表报名不用再翻聊天记录：支持点击单个字段复制，或整队按报名表 / 接龙 / Excel 表格 / Markdown 一键导出复制。
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (editorOpen ? setEditorOpen(false) : openCreateForm())}
            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
          >
            {editorOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{editorOpen ? '收起编辑' : '新建队伍信息卡'}</span>
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            隐私提示：队员学号、手机号等敏感信息<strong>仅保存在本机浏览器/App 本地</strong>，绝不上传服务器；可在「我的 → 设置 → 备份恢复」中随备份文件一并导出迁移。
          </span>
        </div>
      </section>

      {/* Create / Edit Form */}
      {editorOpen && (
        <form onSubmit={handleSubmit} className="glass-panel space-y-4 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              {editingId ? '编辑队伍信息卡' : '新建队伍信息卡'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditorOpen(false);
                setEditingId(null);
                setError(null);
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/60 hover:text-slate-700 dark:hover:bg-white/10"
              aria-label="关闭编辑表单"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                队伍名称 *
              </span>
              <input
                type="text"
                value={form.teamName}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, teamName: e.target.value }));
                  setError(null);
                }}
                placeholder="如：辽东数模一队 / 个人常用资料"
                className="glass-input w-full text-xs"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">学校</span>
              <input
                type="text"
                value={form.school}
                onChange={(e) => setForm((prev) => ({ ...prev, school: e.target.value }))}
                placeholder="辽东学院"
                className="glass-input w-full text-xs"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">学院</span>
              <input
                type="text"
                value={form.college}
                onChange={(e) => setForm((prev) => ({ ...prev, college: e.target.value }))}
                placeholder="如：信息工程学院"
                className="glass-input w-full text-xs"
              />
            </label>
          </div>

          {/* Advisor info */}
          <div className="glass-sub space-y-2 rounded-xl p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <GraduationCap className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
              指导教师信息（可选）
            </p>
            <div className="grid gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={form.advisorName}
                onChange={(e) => setForm((prev) => ({ ...prev, advisorName: e.target.value }))}
                placeholder="教师姓名"
                className="glass-input text-xs"
              />
              <input
                type="text"
                value={form.advisorTitle}
                onChange={(e) => setForm((prev) => ({ ...prev, advisorTitle: e.target.value }))}
                placeholder="职称/院系（如 副教授）"
                className="glass-input text-xs"
              />
              <input
                type="text"
                value={form.advisorPhone}
                onChange={(e) => setForm((prev) => ({ ...prev, advisorPhone: e.target.value }))}
                placeholder="教师手机"
                className="glass-input text-xs"
              />
              <input
                type="email"
                value={form.advisorEmail}
                onChange={(e) => setForm((prev) => ({ ...prev, advisorEmail: e.target.value }))}
                placeholder="教师邮箱"
                className="glass-input text-xs"
              />
            </div>
          </div>

          {/* Members */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                队员信息（{form.members.length}/8）
              </p>
              <button
                type="button"
                onClick={addMemberRow}
                className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>添加队员</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {form.members.map((member, index) => (
                <div key={member.id} className="glass-sub space-y-2 rounded-xl p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[11px] font-bold text-brand-700 dark:text-brand-300">
                        #{index + 1}
                      </span>
                      {ROLE_SUGGESTIONS.map((roleOpt) => (
                        <button
                          key={roleOpt}
                          type="button"
                          onClick={() => updateMemberField(member.id, 'role', roleOpt)}
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                            member.role === roleOpt
                              ? 'bg-brand-600 text-white'
                              : 'bg-white/70 text-slate-600 hover:bg-white dark:bg-white/10 dark:text-slate-300'
                          }`}
                        >
                          {roleOpt}
                        </button>
                      ))}
                    </div>

                    {form.members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeMemberRow(member.id)}
                        className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-rose-600 hover:bg-rose-500/10 dark:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>移除</span>
                      </button>
                    )}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    <input
                      type="text"
                      value={member.role}
                      onChange={(e) => updateMemberField(member.id, 'role', e.target.value)}
                      placeholder="分工（如 队长）"
                      className="glass-input text-xs"
                    />
                    <input
                      type="text"
                      value={member.name}
                      onChange={(e) => {
                        updateMemberField(member.id, 'name', e.target.value);
                        setError(null);
                      }}
                      placeholder="姓名 *"
                      className="glass-input text-xs"
                    />
                    <input
                      type="text"
                      value={member.studentId}
                      onChange={(e) => updateMemberField(member.id, 'studentId', e.target.value)}
                      placeholder="学号"
                      className="glass-input text-xs"
                    />
                    <input
                      type="text"
                      value={member.majorClass}
                      onChange={(e) => updateMemberField(member.id, 'majorClass', e.target.value)}
                      placeholder="专业班级（如 软件2301）"
                      className="glass-input text-xs"
                    />
                    <input
                      type="text"
                      value={member.phone}
                      onChange={(e) => updateMemberField(member.id, 'phone', e.target.value)}
                      placeholder="手机号"
                      className="glass-input text-xs"
                    />
                    <input
                      type="email"
                      value={member.email}
                      onChange={(e) => updateMemberField(member.id, 'email', e.target.value)}
                      placeholder="常用邮箱"
                      className="glass-input text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              队伍备注（可选，如 QQ群、比赛账号、项目名称）
            </span>
            <input
              type="text"
              value={form.note}
              onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
              placeholder="例如：国赛官网队长账号 xxx / 课题：智能校园助手"
              className="glass-input w-full text-xs"
            />
          </label>

          {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-300">{error}</p>}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditorOpen(false);
                setEditingId(null);
                setError(null);
              }}
              className="glass-pill-btn rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              取消
            </button>
            <button type="submit" className="glass-btn-primary rounded-xl px-4 py-2 text-xs">
              {editingId ? '保存修改' : '保存队伍信息卡'}
            </button>
          </div>
        </form>
      )}

      {/* Saved Cards */}
      {teamProfiles.length === 0 ? (
        !editorOpen && (
          <div className="glass-panel rounded-2xl px-6 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              还没有创建队伍信息卡
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              把常用队友的姓名、学号、手机号、专业班级和指导教师存成卡片，报名填表时点一下就能复制。
            </p>
            <button
              type="button"
              onClick={openCreateForm}
              className="glass-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>立即创建第一张卡片</span>
            </button>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {teamProfiles.map((profile) => {
            const schoolLine = [profile.school, profile.college].filter(Boolean).join(' · ');
            return (
              <article key={profile.id} className="glass-panel space-y-3 rounded-2xl p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                        {profile.teamName}
                      </h3>
                      <span className="rounded-md bg-brand-500/15 px-2 py-0.5 text-[11px] font-semibold text-brand-800 dark:text-brand-200">
                        {profile.members.length} 人
                      </span>
                    </div>
                    {schoolLine && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {schoolLine}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(profile)}
                      className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>编辑</span>
                    </button>

                    {confirmDeleteId === profile.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onRemove(profile.id);
                            setConfirmDeleteId(null);
                            onNotifyToast('已删除队伍信息卡');
                          }}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          确认删除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="glass-pill-btn rounded-lg px-2 py-1 text-xs"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(profile.id)}
                        aria-label="删除队伍"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Whole-team one-click copy templates */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {TEAM_COPY_FORMATS.map((fmt: { id: TeamCopyFormat; label: string; desc: string }) => {
                    const key = `${profile.id}:fmt:${fmt.id}`;
                    const active = copiedKey === key;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        title={fmt.desc}
                        onClick={() =>
                          void handleCopy(
                            key,
                            formatTeamCopyText(profile, fmt.id),
                            `「${profile.teamName}」${fmt.label.replace(/^复制/, '')}`,
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all ${
                          active ? 'glass-btn-primary' : 'glass-pill-btn'
                        }`}
                      >
                        {active ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{fmt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Advisor Pill Row */}
                {profile.advisorName && (
                  <div className="glass-sub flex flex-wrap items-center gap-1.5 rounded-xl px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                      <GraduationCap className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                      指导教师：
                    </span>
                    {[
                      { label: '姓名', value: profile.advisorName },
                      { label: '职称', value: profile.advisorTitle },
                      { label: '手机', value: profile.advisorPhone },
                      { label: '邮箱', value: profile.advisorEmail },
                    ]
                      .filter((f) => Boolean(f.value))
                      .map((f) => {
                        const fKey = `${profile.id}:adv:${f.label}`;
                        return (
                          <button
                            key={f.label}
                            type="button"
                            title={`点击复制教师${f.label}`}
                            onClick={() => void handleCopy(fKey, f.value, `教师${f.label}`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300/50 bg-white/75 px-2 py-0.5 text-[11px] text-slate-700 hover:border-brand-400 hover:text-brand-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
                          >
                            <span>{f.value}</span>
                            {copiedKey === fKey ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-2.5 w-2.5 opacity-60" />
                            )}
                          </button>
                        );
                      })}
                  </div>
                )}

                {/* Member Cards (Click any field to copy) */}
                <div className="grid gap-2.5 md:grid-cols-2">
                  {profile.members.map((member, idx) => {
                    const memberKey = `${profile.id}:m:${member.id}`;
                    const fieldItems = [
                      { k: 'name', label: '姓名', val: member.name },
                      { k: 'sid', label: '学号', val: member.studentId },
                      { k: 'cls', label: '专业班级', val: member.majorClass },
                      { k: 'tel', label: '手机', val: member.phone },
                      { k: 'mail', label: '邮箱', val: member.email },
                    ].filter((item) => Boolean(item.val));

                    return (
                      <div key={member.id} className="glass-sub rounded-xl p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-md bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-bold text-brand-800 dark:text-brand-200">
                              {member.role || (idx === 0 ? '队长' : `队员${idx}`)}
                            </span>
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-50">
                              {member.name || '未填姓名'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                memberKey,
                                formatMemberSingleLine(member),
                                `${member.name || '成员'}完整信息`,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium text-brand-700 hover:bg-brand-500/10 dark:text-brand-300"
                          >
                            {copiedKey === memberKey ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>复制整行</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {fieldItems.map((item) => {
                            const fKey = `${memberKey}:${item.k}`;
                            return (
                              <button
                                key={item.k}
                                type="button"
                                title={`点击复制${item.label}`}
                                onClick={() =>
                                  void handleCopy(fKey, item.val, `${member.name || ''}${item.label}`)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300/50 bg-white/75 px-2 py-1 text-[11px] text-slate-700 transition-colors hover:border-brand-400 hover:text-brand-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
                              >
                                <span className="text-slate-400 dark:text-slate-400">
                                  {item.label}:
                                </span>
                                <span className="tabular-nums font-medium">{item.val}</span>
                                {copiedKey === fKey ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-2.5 w-2.5 opacity-55" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {profile.note && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">备注：{profile.note}</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
