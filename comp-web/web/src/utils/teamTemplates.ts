import type { TeamMemberInfo, TeamProfile } from '../types/contract';

export type TeamCopyFormat = 'registration' | 'compact' | 'tsv' | 'markdown';

export const TEAM_COPY_FORMATS: { id: TeamCopyFormat; label: string; desc: string }[] = [
  { id: 'registration', label: '复制报名表', desc: '分项对齐，适合申报书与表单' },
  { id: 'compact', label: '复制接龙行', desc: '一行汇总，适合发微信/QQ群接龙' },
  { id: 'tsv', label: '复制表格 (Excel)', desc: '制表符分隔，直接粘贴进 Excel/WPS' },
  { id: 'markdown', label: '复制 Markdown', desc: '结构化表格，适合 Git/文档沉淀' },
];

function cleanCell(value: string): string {
  return value.replace(/[\t\r\n]+/g, ' ').trim();
}

/** Format one team member into a concise readable single-line summary. */
export function formatMemberSingleLine(member: TeamMemberInfo): string {
  const rolePrefix = member.role.trim() ? `【${member.role.trim()}】` : '';
  const name = member.name.trim() || '未填姓名';
  const extras = [
    member.studentId.trim(),
    member.majorClass.trim(),
    member.phone.trim(),
    member.email.trim(),
  ].filter(Boolean);
  return extras.length > 0 ? `${rolePrefix}${name} · ${extras.join(' · ')}` : `${rolePrefix}${name}`;
}

function formatAdvisorLine(profile: TeamProfile): string {
  if (!profile.advisorName.trim()) return '';
  const titlePart = profile.advisorTitle.trim() ? `（${profile.advisorTitle.trim()}）` : '';
  const contactParts = [profile.advisorPhone.trim(), profile.advisorEmail.trim()].filter(Boolean);
  return contactParts.length > 0
    ? `${profile.advisorName.trim()}${titlePart} · ${contactParts.join(' · ')}`
    : `${profile.advisorName.trim()}${titlePart}`;
}

/** Format an entire team profile into one of 4 competition registration templates. */
export function formatTeamCopyText(profile: TeamProfile, format: TeamCopyFormat): string {
  const schoolLine = [profile.school.trim(), profile.college.trim()].filter(Boolean).join(' · ');
  const advisorLine = formatAdvisorLine(profile);

  if (format === 'compact') {
    const memberChips = profile.members.map((m) => {
      const idOrRole = [m.studentId.trim(), m.role.trim()].filter(Boolean).join('·');
      const name = m.name.trim() || '成员';
      return idOrRole ? `${name}(${idOrRole})` : name;
    });
    const parts = [`【${profile.teamName.trim() || '参赛队伍'}】${memberChips.join('、') || '暂无成员'}`];
    if (schoolLine) parts.push(`单位：${schoolLine}`);
    if (advisorLine) parts.push(`指导教师：${advisorLine}`);
    return parts.join(' | ');
  }

  if (format === 'tsv') {
    const header = ['角色', '姓名', '学号', '专业班级', '手机号', '邮箱'].join('\t');
    const rows = profile.members.map((m) =>
      [m.role, m.name, m.studentId, m.majorClass, m.phone, m.email].map(cleanCell).join('\t'),
    );
    return [header, ...rows].join('\n');
  }

  if (format === 'markdown') {
    const lines: string[] = [`### ${profile.teamName.trim() || '参赛队伍'}`];
    if (schoolLine) lines.push(`- 学校/学院：${schoolLine}`);
    if (advisorLine) lines.push(`- 指导教师：${advisorLine}`);
    lines.push('', '| 角色 | 姓名 | 学号 | 专业班级 | 手机号 | 邮箱 |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    for (const m of profile.members) {
      const cells = [m.role, m.name, m.studentId, m.majorClass, m.phone, m.email].map(
        (c) => cleanCell(c).replace(/\|/g, '\\|') || '-',
      );
      lines.push(`| ${cells.join(' | ')} |`);
    }
    if (profile.note.trim()) lines.push('', `> 备注：${profile.note.trim()}`);
    return lines.join('\n');
  }

  // 'registration' (default structured text)
  const lines: string[] = [`队名：${profile.teamName.trim() || '未命名队伍'}`];
  if (schoolLine) lines.push(`单位：${schoolLine}`);
  if (advisorLine) lines.push(`指导教师：${advisorLine}`);
  if (profile.members.length > 0) {
    lines.push('成员信息：');
    profile.members.forEach((m, index) => {
      const role = m.role.trim() || (index === 0 ? '队长' : `队员${index}`);
      const fields = [
        m.name.trim() || '未填姓名',
        m.studentId.trim() ? `学号 ${m.studentId.trim()}` : '',
        m.majorClass.trim(),
        m.phone.trim() ? `手机 ${m.phone.trim()}` : '',
        m.email.trim() ? `邮箱 ${m.email.trim()}` : '',
      ].filter(Boolean);
      lines.push(`${index + 1}. [${role}] ${fields.join(' / ')}`);
    });
  }
  if (profile.note.trim()) lines.push(`备注：${profile.note.trim()}`);
  return lines.join('\n');
}

/** Copy text with fallback textarea command for Android WebViews or non-HTTPS previews. */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
