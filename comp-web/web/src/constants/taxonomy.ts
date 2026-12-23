import type { AwardLevel, CategoryId, SourceCategory, StatusId, TierFilter, TierId } from '../types/contract';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  examples: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'math_modeling', label: '数学建模', shortLabel: '数模', examples: '高教社杯、美赛 MCM/ICM、统计建模' },
  { id: 'electronics', label: '电子 / 电赛', shortLabel: '电赛', examples: '全国电赛、嵌入式、集成电路、智能车、光电' },
  { id: 'software_algo', label: '软件与算法', shortLabel: '软件算法', examples: '蓝桥杯、ACM-ICPC、计算机设计、信安、AI' },
  { id: 'robotics_mech', label: '机器人 / 机械', shortLabel: '机器人', examples: 'RoboMaster、RoboCon、机械创新、工程实践' },
  { id: 'innovation_startup', label: '创新创业', shortLabel: '双创', examples: '国创赛(互联网+)、挑战杯、三创赛、职规赛' },
  { id: 'design_art', label: '设计艺术', shortLabel: '设计艺术', examples: '华灿奖、大广赛、米兰设计周、NCDA、书法' },
  { id: 'business_lang', label: '经管 / 外语', shortLabel: '经管外语', examples: '外研社英语、市调大赛、物流、商业精英' },
  { id: 'other', label: '其他赛事', shortLabel: '其他', examples: '其他学科与综合类竞赛' },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, CategoryMeta>;

export interface TierMeta {
  id: TierId;
  label: string;
  shortLabel: string;
  badgeClass: string;
}

export const TIER_MAP: Record<TierId, TierMeta> = {
  national_a_ref: {
    id: 'national_a_ref',
    label: '国内A类(参考)',
    shortLabel: 'A类参考',
    badgeClass:
      'bg-[#FF9500]/12 text-[#B25E00] dark:bg-[#FF9F0A]/18 dark:text-[#FFB340]',
  },
  national_b_ref: {
    id: 'national_b_ref',
    label: '国内B类(参考)',
    shortLabel: 'B类参考',
    badgeClass:
      'bg-[#5856D6]/12 text-[#4341B4] dark:bg-[#5E5CE6]/20 dark:text-[#A5A3F7]',
  },
  provincial: {
    id: 'provincial',
    label: '省级赛事',
    shortLabel: '省赛',
    badgeClass:
      'bg-[#007AFF]/10 text-[#005BBF] dark:bg-[#0A84FF]/18 dark:text-[#64B5FF]',
  },
  school: {
    id: 'school',
    label: '校级赛事',
    shortLabel: '校赛',
    badgeClass:
      'bg-brand-500/10 text-brand-700 dark:bg-brand-400/18 dark:text-brand-300',
  },
  unclassified: {
    id: 'unclassified',
    label: '未分级',
    shortLabel: '未分级',
    badgeClass:
      'bg-black/[0.05] text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]',
  },
};

export const TIER_FILTERS: { id: TierFilter; label: string }[] = [
  { id: 'all', label: '全部级别' },
  { id: 'national_a_ref', label: '国内A类(参考)' },
  { id: 'national_b_ref', label: '国内B类(参考)' },
  { id: 'whitelist', label: '高教学会白名单' },
  { id: 'provincial', label: '省级赛事' },
  { id: 'school', label: '校级赛事' },
];

export const SOURCE_FILTERS: { id: 'all' | SourceCategory; label: string }[] = [
  { id: 'all', label: '全部来源' },
  { id: 'school', label: '校赛' },
  { id: 'provincial', label: '省赛' },
  { id: 'national', label: '全国/聚合' },
  { id: 'custom', label: '订阅源' },
];

export const STATUS_MAP: Record<StatusId, { label: string; dotClass: string; badgeClass: string }> = {
  ongoing: {
    label: '进行中',
    dotClass: 'bg-[#34C759] dark:bg-[#30D158]',
    badgeClass:
      'bg-[#34C759]/12 text-[#1D7A38] dark:bg-[#30D158]/16 dark:text-[#6EE78F]',
  },
  upcoming: {
    label: '未开始',
    dotClass: 'bg-[#007AFF] dark:bg-[#0A84FF]',
    badgeClass:
      'bg-[#007AFF]/10 text-[#005BBF] dark:bg-[#0A84FF]/16 dark:text-[#64B5FF]',
  },
  ended: {
    label: '已结束',
    dotClass: 'bg-[#8E8E93]',
    badgeClass:
      'bg-black/[0.05] text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]',
  },
  unknown: {
    label: '待核对',
    dotClass: 'bg-[#FF9500] dark:bg-[#FF9F0A]',
    badgeClass:
      'bg-black/[0.05] text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]',
  },
};

export const OFFICIAL_DISCLAIMER =
  '国内 A/B 类为基于中国高等教育学会全国高校竞赛目录的通用参考分级，具体保研加分与创新学分认定请以本校教务处最新目录为准；备赛月份为往年惯例参考，不代表当年正式通知。';

export interface AwardLevelMeta {
  id: AwardLevel;
  label: string;
  group: 'national' | 'provincial' | 'school' | 'other';
}

export const AWARD_LEVEL_OPTIONS: AwardLevelMeta[] = [
  { id: 'national_1', label: '国家级一等奖', group: 'national' },
  { id: 'national_2', label: '国家级二等奖', group: 'national' },
  { id: 'national_3', label: '国家级三等奖', group: 'national' },
  { id: 'provincial_1', label: '省级一等奖', group: 'provincial' },
  { id: 'provincial_2', label: '省级二等奖', group: 'provincial' },
  { id: 'provincial_3', label: '省级三等奖', group: 'provincial' },
  { id: 'school_1', label: '校级一等奖', group: 'school' },
  { id: 'school_2', label: '校级二等奖', group: 'school' },
  { id: 'school_3', label: '校级三等奖', group: 'school' },
  { id: 'excellence', label: '优秀奖 / 成功参赛奖', group: 'other' },
  { id: 'other', label: '其他奖项', group: 'other' },
];

export interface MajorPreset {
  id: string;
  label: string;
  categories: CategoryId[];
}

export const MAJOR_PRESETS: MajorPreset[] = [
  {
    id: 'cs_software',
    label: '计算机 / 软件工程',
    categories: ['software_algo', 'math_modeling', 'innovation_startup'],
  },
  {
    id: 'ee_auto',
    label: '电子信息 / 自动化',
    categories: ['electronics', 'robotics_mech', 'math_modeling'],
  },
  {
    id: 'mech_robot',
    label: '机械 / 智能制造',
    categories: ['robotics_mech', 'electronics', 'innovation_startup'],
  },
  {
    id: 'business_fin',
    label: '经管 / 财会物流',
    categories: ['business_lang', 'math_modeling', 'innovation_startup'],
  },
  {
    id: 'lang_law',
    label: '外语 / 人文法学',
    categories: ['business_lang', 'innovation_startup'],
  },
  {
    id: 'design_media',
    label: '艺术设计 / 数字媒体',
    categories: ['design_art', 'innovation_startup'],
  },
];
