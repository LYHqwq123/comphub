import type { TeamProfile } from '../types/contract';

export type CompetitionDocTemplateId =
  | 'contact_advisor'
  | 'recruit_teammates'
  | 'leave_request'
  | 'project_summary'
  | 'post_match_thanks';

export interface CompetitionDocTemplateMeta {
  id: CompetitionDocTemplateId;
  title: string;
  shortTitle: string;
  scene: string;
  tip: string;
}

export interface CompetitionDocInputs {
  competitionName: string;
  projectName: string;
  leaveRange: string;
  neededRoles: string;
}

export interface TextMetrics {
  totalChars: number;
  nonWhitespaceChars: number;
  chineseChars: number;
  estimatedSpeakSeconds: number;
}

export const COMPETITION_DOC_TEMPLATES: CompetitionDocTemplateMeta[] = [
  {
    id: 'contact_advisor',
    title: '联系指导老师（微信 / 邮件）',
    shortTitle: '联系老师',
    scene: '邀请专业课老师担任竞赛指导教师',
    tip: '建议附上一页项目思路 PDF 或大纲，诚恳说明已做的前期准备，回复率更高。',
  },
  {
    id: 'recruit_teammates',
    title: '参赛组队招募文案',
    shortTitle: '组队招募',
    scene: '发班级群、学院群、社团或校园墙招队友',
    tip: '明确已有分工与急缺岗位，并标明投入时间预期，减少后续磨合成本。',
  },
  {
    id: 'leave_request',
    title: '学科竞赛请假条（规范版）',
    shortTitle: '竞赛请假条',
    scene: '赛前集中备赛、线下答辩或外出参赛请假',
    tip: '请提前向辅导员和任课老师报备，并附上官方参赛通知或报名截图作佐证。',
  },
  {
    id: 'project_summary',
    title: '项目简介框架（300字填报版）',
    shortTitle: '项目简介',
    scene: '省赛系统、国创赛/挑战杯申报表简介栏',
    tip: '多数系统卡 300 字或 500 字符上限，按「痛点 → 方案 → 创新与成果」写最抓评审眼球。',
  },
  {
    id: 'post_match_thanks',
    title: '交稿汇报与赛后致谢',
    shortTitle: '汇报致谢',
    scene: '作品提交完成或获奖后向指导老师同步进展',
    tip: '及时同步提交结果或成绩并表达感谢，有助于后续长期指导与推荐信沟通。',
  },
];

function pickOrPlaceholder(value: string | undefined, placeholder: string): string {
  const clean = value?.trim();
  return clean ? clean : placeholder;
}

export function renderCompetitionDocTemplate(
  templateId: CompetitionDocTemplateId,
  team: TeamProfile | null,
  inputs: CompetitionDocInputs,
): string {
  const leader = team?.members[0];
  const school = pickOrPlaceholder(team?.school, '[学校名称]');
  const college = pickOrPlaceholder(team?.college, '[学院名称]');
  const teamName = pickOrPlaceholder(team?.teamName, '[队名]');
  const advisorRaw = team?.advisorName?.trim() || '';
  const advisorGreeting = advisorRaw
    ? advisorRaw.endsWith('老师') || advisorRaw.endsWith('教授')
      ? advisorRaw
      : `${advisorRaw}老师`
    : '[XX老师]';

  const leaderName = pickOrPlaceholder(leader?.name, '[你的姓名]');
  const leaderId = pickOrPlaceholder(leader?.studentId, '[学号]');
  const leaderClass = pickOrPlaceholder(leader?.majorClass, '[专业班级]');
  const leaderPhone = pickOrPlaceholder(leader?.phone, '[手机号 / 微信号]');
  const leaderEmail = pickOrPlaceholder(leader?.email, '[电子邮箱]');

  const memberCount = team?.members.length ? `${team.members.length} 人` : '[X] 人';
  const existingRoles =
    team && team.members.length > 0
      ? team.members
          .map((m) => [m.role.trim(), m.majorClass.trim()].filter(Boolean).join('·') || m.name.trim())
          .filter(Boolean)
          .join('、')
      : '[现有成员方向，如：算法建模、前端开发]';

  const comp = pickOrPlaceholder(inputs.competitionName, '[赛事名称]');
  const project = pickOrPlaceholder(inputs.projectName, '[项目/选题名称]');
  const leaveRange = pickOrPlaceholder(inputs.leaveRange, '[X月X日 第X-X节 / 起止时间]');
  const neededRoles = pickOrPlaceholder(inputs.neededRoles, '[急缺岗位，如：PPT路演/视觉设计/后端开发]');

  switch (templateId) {
    case 'contact_advisor':
      return [
        `邮件主题：${comp}参赛指导邀请 — ${college} ${leaderClass} ${leaderName}`,
        '',
        `尊敬的${advisorGreeting}：`,
        `您好！我是${school}${college}${leaderClass}的${leaderName}（学号：${leaderId}）。`,
        '',
        `我们团队「${teamName}」（目前共 ${memberCount}，分工涵盖：${existingRoles}）计划报名参加「${comp}」，初步拟定选题为《${project}》。目前已整理好前期调研与方案初稿，非常希望能邀请您担任我们的指导教师，在方向把控与申报材料上给予指导。`,
        '',
        `如果您方便的话，我可以将项目简介文档发您过目，或预约您空闲的时间线下/线上简短汇报 10 分钟。打扰之处敬请谅解，期待您的回复！`,
        '',
        `此致`,
        `敬礼！`,
        `${leaderName}（${leaderClass}）`,
        `联系方式：${leaderPhone} / ${leaderEmail}`,
      ].join('\n');

    case 'recruit_teammates':
      return [
        `【组队招募｜${comp}】`,
        `项目方向：《${project}》（队名：${teamName}）`,
        `已有配置：目前 ${memberCount}（${existingRoles}），推进节奏稳定，已有指导老师/前期方案基础。`,
        `急缺队友：${neededRoles}`,
        `希望你：对竞赛有热情、沟通响应及时、能按节点一起打磨作品（有相关作品/竞赛经验更佳，大一至大三均可）。`,
        `联系队长：${leaderName}（${college} ${leaderClass}）`,
        `微信/电话：${leaderPhone}（备注「${comp}+方向」）`,
      ].join('\n');

    case 'leave_request':
      return [
        '请假条',
        '',
        '尊敬的辅导员 / 任课老师：',
        `您好！本人${leaderName}，系${school}${college}${leaderClass}学生（学号：${leaderId}）。`,
        `因代表学校参加「${comp}」（项目：《${project}》）的赛前集中备赛 / 现场答辩环节，需请假离开课堂。`,
        `请假时间：${leaveRange}`,
        '请假期间，本人将严格遵守校纪校规、注意出行安全，并在赛后第一时间补齐所缺课程笔记与作业，绝不耽误正常学业。随附参赛通知/报名证明供审核，恳请批准！',
        '',
        `请假人：${leaderName}`,
        `学号：${leaderId}`,
        `联系电话：${leaderPhone}`,
        '日期：____年__月__日',
      ].join('\n');

    case 'project_summary':
      return [
        `【项目名称】${project}`,
        `【痛点背景】针对当前[目标行业/校园场景]中普遍存在的[核心痛点，如效率低、成本高、信息分散]问题，本项目面向[核心用户群体]提出一体化解决方案。`,
        `【核心方案】依托[核心技术/方法，如多源数据融合、算法建模或软硬件协同]，构建了[核心功能模块 1/2/3]，实现[可量化指标，如响应速度提升 XX%、准确率达 XX%]。`,
        `【创新与应用】相比传统方案，项目具备[差异化创新点 1]与[差异化创新点 2]；目前已完成[原型开发/实验验证/试点应用]，具备良好的落地推广价值与社会效益。`,
      ].join('\n');

    case 'post_match_thanks':
      return [
        `${advisorGreeting}，您好！`,
        `向您汇报一下最新进展：我们团队「${teamName}」参加「${comp}」的项目《${project}》已完成全部材料提交（/ 已收到评审结果：[填写结果]）。`,
        `非常感谢您这段时间对我们在选题方向、方案细节和文稿修改上的耐心指导，让我们收获很大。接下来我们会把本次参赛材料与复盘记录整理归档，如有后续推进安排再及时向您汇报。再次感谢老师！`,
        `—— ${leaderName} 及「${teamName}」全体成员`,
      ].join('\n');
  }
}

export function analyzeTextMetrics(text: string): TextMetrics {
  const totalChars = text.length;
  const nonWhitespaceChars = text.replace(/\s+/g, '').length;
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  // Standard pitch speaking pace ~220 Chinese chars/min (~3.67 chars/sec)
  const effectiveUnits = nonWhitespaceChars;
  const estimatedSpeakSeconds = effectiveUnits > 0 ? Math.max(1, Math.round((effectiveUnits / 220) * 60)) : 0;
  return {
    totalChars,
    nonWhitespaceChars,
    chineseChars,
    estimatedSpeakSeconds,
  };
}
