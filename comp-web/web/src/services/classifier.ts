import type { CatalogItem, CategoryId, SourceCategory, TierId } from '../types/contract';

const CATEGORY_TERMS: Record<Exclude<CategoryId, 'other'>, readonly string[]> = {
  math_modeling: ['数学建模', '数模', '统计建模', '数学竞赛', '美赛', '泰迪杯', 'mcm', 'icm'],
  electronics: [
    '电子设计',
    '电赛',
    '嵌入式',
    '芯片',
    '集成电路',
    '智能汽车',
    '光电',
    '单片机',
    '大唐杯',
    '信息通信',
    '物联网',
  ],
  software_algo: [
    '软件',
    '算法',
    '计算机',
    '程序设计',
    '编程',
    '信息安全',
    '人工智能',
    '智算',
    '大数据',
    '蓝桥杯',
    'icpc',
    'ccpc',
  ],
  robotics_mech: [
    '机器人',
    '机械',
    '工程实践',
    '先进成图',
    '机甲大师',
    '智能制造',
    'robomaster',
    'robocon',
    'robocup',
    'raicom',
  ],
  innovation_startup: [
    '创新创业',
    '大学生创新大赛',
    '互联网+',
    '创业',
    '国创赛',
    '挑战杯',
    '三创赛',
    '学创杯',
    '职业规划',
  ],
  design_art: [
    '广告艺术',
    '工业设计',
    '三维数字化',
    '艺术设计',
    '设计艺术',
    '华灿奖',
    '米兰设计周',
    '未来设计师',
    '微电影',
    '书法',
    '建筑',
    '数字媒体',
  ],
  business_lang: [
    '经管',
    '外语',
    '英语',
    '外研社',
    '市场调查',
    '商业',
    '物流',
    '金融',
    '财会',
    '会计',
    '管理决策',
    '法学',
    '人力资源',
    '跨文化',
  ],
};

const GENERIC_ALIASES = new Set(['数学建模', '电赛', '大学生电子设计', '互联网+', '大挑', '小挑']);
const NOTICE_WORDS =
  /20\d{2}年?|第[零一二三四五六七八九十百千〇两\d]+届|关于组织参加|关于举办|关于开展|辽东学院|辽宁省|全国大学生|校内选拔赛|校内选拔|报名通知|校赛|省赛|通知|竞赛|大赛/g;
const PROVINCIAL_ORGANIZER = /(?:省|自治区)教育厅|省(?:级|赛区)?(?:竞赛|大赛)?组委会|省赛组委会/;

export function normalizeForClassifier(text: string): string {
  let normalized = text.normalize('NFKC').toLowerCase();
  // Preserve boundaries between Latin words/acronyms, including ACM-ICPC.
  normalized = normalized.replace(/(?:[^\p{L}\p{N}+]|_)+/gu, ' ');
  return normalized.replace(/(?<![a-z0-9]) | (?![a-z0-9])/g, '');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function occurs(term: string, title: string): boolean {
  if (/^[a-z0-9]+$/.test(term)) {
    return new RegExp(`(?<![a-z])${escapeRegExp(term)}(?![a-z])`).test(title);
  }
  return title.includes(term);
}

function catalogMatch(title: string, items: CatalogItem[]): CatalogItem | null {
  const shortTitle = title.replace(NOTICE_WORDS, '');
  let bestLength = 0;
  const matches = new Map<string, CatalogItem>();

  for (const item of items) {
    for (const rawName of [item.canonicalName, ...item.aliases]) {
      const name = normalizeForClassifier(rawName);
      if (name.length < bestLength || !name || !occurs(name, title)) {
        continue;
      }
      if (GENERIC_ALIASES.has(name) && name !== shortTitle) {
        continue;
      }
      if (name.length > bestLength) {
        bestLength = name.length;
        matches.clear();
      }
      matches.set(item.id, item);
    }
  }
  if (matches.size === 1) {
    return Array.from(matches.values())[0];
  }
  return null;
}

export function classifyCompetition(
  row: { title: string; sourceCategory: SourceCategory; organizer: string | null },
  catalogItems: CatalogItem[],
): {
  categories: CategoryId[];
  tier: TierId;
  inNationalWhitelist: boolean;
  catalogId: string | null;
} {
  const title = normalizeForClassifier(row.title);
  const item = catalogMatch(title, catalogItems);
  const categories: CategoryId[] = item ? [...item.categories] : [];

  for (const [cat, terms] of Object.entries(CATEGORY_TERMS) as [
    Exclude<CategoryId, 'other'>,
    readonly string[],
  ][]) {
    if (!categories.includes(cat) && terms.some((term) => occurs(term, title))) {
      categories.push(cat);
    }
  }

  const filtered = categories.filter((c) => c !== 'other');
  const finalCategories: CategoryId[] = filtered.length > 0 ? filtered : ['other'];

  let tier: TierId;
  if (item) {
    tier = item.referenceTier;
  } else if (
    row.sourceCategory === 'provincial' ||
    PROVINCIAL_ORGANIZER.test(row.organizer ?? '')
  ) {
    tier = 'provincial';
  } else if (row.sourceCategory === 'school') {
    tier = 'school';
  } else {
    tier = 'unclassified';
  }

  return {
    categories: finalCategories,
    tier,
    inNationalWhitelist: item !== null,
    catalogId: item ? item.id : null,
  };
}
