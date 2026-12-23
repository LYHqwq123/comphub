export type ResourceCategoryId =
  | 'pdf'
  | 'official'
  | 'modeling'
  | 'design'
  | 'downloads';

export interface ResourceLinkAction {
  label: string;
  url: string;
  variant?: 'primary' | 'secondary';
}

export interface CompetitionResourceItem {
  id: string;
  category: ResourceCategoryId;
  name: string;
  badge: string;
  badgeTone: 'blue' | 'green' | 'orange' | 'neutral';
  description: string;
  tags: string[];
  url: string;
  primaryLabel: string;
  secondaryLinks?: ResourceLinkAction[];
  notice?: string;
}

export const COMPETITION_RESOURCE_GROUPS: {
  id: ResourceCategoryId;
  label: string;
  subtitle: string;
}[] = [
  {
    id: 'pdf',
    label: 'PDF 与材料整理',
    subtitle: '图片转 PDF、多文件合并、拆分压缩，免开会员',
  },
  {
    id: 'official',
    label: '官方报名与查证',
    subtitle: '高频国省赛官方平台与学籍验证直达',
  },
  {
    id: 'modeling',
    label: '数模、论文与画图',
    subtitle: '架构流程图、LaTeX 协作排版与数学可视化',
  },
  {
    id: 'design',
    label: '免费正版设计与数媒',
    subtitle: '开源或个人免费的专业创作工具，参赛合规安心',
  },
  {
    id: 'downloads',
    label: '软件合集与下载工具',
    subtitle: '数媒软件聚合入口与开源高速下载工具',
  },
];

export const COMPETITION_RESOURCES: CompetitionResourceItem[] = [
  // 1. PDF & Document Utilities
  {
    id: 'bentopdf',
    category: 'pdf',
    name: 'BentoPDF',
    badge: 'GitHub 开源 · 纯本地隐私',
    badgeTone: 'green',
    description:
      '开源纯前端浏览器本地处理的 PDF 工具箱，图片转 PDF、多 PDF 合并、拆分、压缩与重排均在本机浏览器内完成，文件不上传服务器，含证件/签字扫描件首选。',
    tags: ['不上传服务器', '图片转 PDF', '多 PDF 合并', '无水印不限次'],
    url: 'https://www.bentopdf.com/',
    primaryLabel: '打开 BentoPDF',
    secondaryLinks: [
      { label: 'GitHub 源码', url: 'https://github.com/alam00000/bentopdf' },
    ],
  },
  {
    id: 'ilovepdf',
    category: 'pdf',
    name: 'iLovePDF 中文版',
    badge: '上手极简',
    badgeTone: 'blue',
    description:
      '老牌中文在线 PDF 工具站，手机与电脑浏览器即开即用，支持图片转 PDF、合并、压缩及转 Word/PPT。适合非敏感的公开申报材料快速整理。',
    tags: ['全中文界面', '合并与压缩', '手机友好', '图片转 PDF'],
    url: 'https://www.ilovepdf.com/zh-cn',
    primaryLabel: '打开 iLovePDF',
    notice: '提示：iLovePDF 会将文件上传至云端服务器且免费版有单次任务限额；涉及身份证、学生证或签字原件建议优先使用左侧纯本地运行的 BentoPDF。',
  },
  {
    id: 'pdf24',
    category: 'pdf',
    name: 'PDF24 Tools',
    badge: '永久免费不限次',
    badgeTone: 'green',
    description:
      '德国老牌全中文免费 PDF 工具箱，网页版无次数与水印限制，提供图片转 PDF、合并重排、深度压缩与页面提取，并附带免费 Windows 离线桌面版。',
    tags: ['全中文免费', '无次数限制', '深度压缩', '提供离线桌面版'],
    url: 'https://tools.pdf24.org/zh/',
    primaryLabel: '打开 PDF24 Tools',
  },
  {
    id: 'pdfarranger',
    category: 'pdf',
    name: 'PDF Arranger',
    badge: 'GitHub 开源桌面端',
    badgeTone: 'neutral',
    description:
      'GitHub 高星开源轻量桌面软件（支持 Windows / Linux），完全离线可视化拖拽合并多个 PDF、直接拖入图片成页、旋转或删页，适合电脑整理大体积申报书。',
    tags: ['完全离线', '可视化拖拽', '开源免费', '支持插图成页'],
    url: 'https://github.com/pdfarranger/pdfarranger/releases',
    primaryLabel: '下载桌面版 (Releases)',
    secondaryLinks: [
      { label: 'GitHub 仓库', url: 'https://github.com/pdfarranger/pdfarranger' },
    ],
  },

  // 2. Official Portals
  {
    id: 'ln_cxcy',
    category: 'official',
    name: '辽宁省大学生创新创业平台',
    badge: '省赛官方',
    badgeTone: 'blue',
    description:
      '辽宁省普通高等学校本科大学生创新创业竞赛官方报名、作品提交、成绩与证书查询平台。',
    tags: ['辽宁省赛', '报名与交稿', '获奖证书查询'],
    url: 'https://cxcy.upln.cn/',
    primaryLabel: '前往省赛平台',
  },
  {
    id: 'ncss',
    category: 'official',
    name: '全国大学生创业服务网（国创赛）',
    badge: '教育部官网',
    badgeTone: 'blue',
    description:
      '中国国际大学生创新大赛（原“互联网+”）唯一官方报名与项目管理平台，含主赛道、红旅、产业赛道入口。',
    tags: ['中国国际大学生创新大赛', '官方报名', '商业计划书提交'],
    url: 'https://cy.ncss.cn/',
    primaryLabel: '前往国创赛官网',
  },
  {
    id: 'tiaozhanbei',
    category: 'official',
    name: '“挑战杯”官方网站',
    badge: '国赛官网',
    badgeTone: 'blue',
    description:
      '发布大挑（学术科技作品）与小挑（创业计划竞赛）最新章程、官方通知与历届获奖优秀作品参考。',
    tags: ['大挑 / 小挑', '官方章程', '往届参考'],
    url: 'https://www.tiaozhanbei.net/',
    primaryLabel: '前往挑战杯官网',
  },
  {
    id: 'chsi',
    category: 'official',
    name: '学信网（学籍验证报告）',
    badge: '必备查证',
    badgeTone: 'orange',
    description:
      '各类国省赛报名审核、获奖公示复核时高频需要的《教育部学籍在线验证报告》官方开具入口。',
    tags: ['学籍在线验证', '参赛资格证明', '教育部指定'],
    url: 'https://www.chsi.com.cn/',
    primaryLabel: '前往学信网',
  },

  // 3. Modeling, Papers & Diagrams
  {
    id: 'excalidraw',
    category: 'modeling',
    name: 'Excalidraw',
    badge: '开源免费 · 免登录',
    badgeTone: 'green',
    description:
      '极简清爽的手绘风白板，5 分钟画出高质量技术架构图、系统流程图与答辩草图，支持高清透明 PNG/SVG 导出。',
    tags: ['架构图 / 流程图', '免注册即用', '透明 PNG/SVG'],
    url: 'https://excalidraw.com/',
    primaryLabel: '打开 Excalidraw',
  },
  {
    id: 'diagrams',
    category: 'modeling',
    name: 'draw.io (diagrams.net)',
    badge: '免费专业绘图',
    badgeTone: 'blue',
    description:
      '免费专业流程图、UML、ER 图与电路/工程框图绘制工具，数模论文配图与软件杯系统架构图必备。',
    tags: ['UML / ER 图', '论文标准框图', '支持本地保存'],
    url: 'https://app.diagrams.net/',
    primaryLabel: '打开 draw.io',
  },
  {
    id: 'overleaf',
    category: 'modeling',
    name: 'Overleaf (LaTeX)',
    badge: '数模排版',
    badgeTone: 'blue',
    description:
      '在线多人协作 LaTeX 编辑器，内置美赛 MCM/ICM 与国赛数模模板，告别 Word 公式错位与目录乱码。',
    tags: ['LaTeX 协作', '数模论文模板', '实时 PDF 编译'],
    url: 'https://www.overleaf.com/',
    primaryLabel: '打开 Overleaf',
  },
  {
    id: 'geogebra',
    category: 'modeling',
    name: 'GeoGebra',
    badge: '数学可视化',
    badgeTone: 'neutral',
    description:
      '免费交互式函数绘图、几何与 3D 数学建模可视化工具，方便快速验算模型和生成清晰论文插图。',
    tags: ['3D 图像', '函数与微积分', '免费网页版'],
    url: 'https://www.geogebra.org/',
    primaryLabel: '打开 GeoGebra',
  },

  // 4. Free & Open-Source Design / Media
  {
    id: 'figma',
    category: 'design',
    name: 'Figma',
    badge: '个人免费',
    badgeTone: 'blue',
    description:
      '行业标准 UI/交互原型与海报排版工具，学生认证可享免费教育版，适合计算机设计、软创与大广赛协作。',
    tags: ['UI / 原型设计', '团队实时协作', '支持教育免费版'],
    url: 'https://www.figma.com/',
    primaryLabel: '打开 Figma',
  },
  {
    id: 'blender',
    category: 'design',
    name: 'Blender',
    badge: '开源免费 3D',
    badgeTone: 'green',
    description:
      '全能开源免费 3D 建模、动画与渲染套件，工业设计、数媒动画、机械展示渲染的合规零成本利器。',
    tags: ['3D 建模渲染', '动画制作', '永久开源免费'],
    url: 'https://www.blender.org/',
    primaryLabel: '前往 Blender 官网',
  },
  {
    id: 'davinci',
    category: 'design',
    name: 'DaVinci Resolve',
    badge: '免费专业剪辑',
    badgeTone: 'neutral',
    description:
      '专业级影视剪辑、调色与音频后期软件，免费版功能足够应付各类竞赛路演宣传片、微电影与演示视频制作。',
    tags: ['影视剪辑', '专业调色', '免费版无水印'],
    url: 'https://www.blackmagicdesign.com/products/davinciresolve',
    primaryLabel: '前往官网下载',
  },
  {
    id: 'krita',
    category: 'design',
    name: 'Krita',
    badge: '开源免费绘画',
    badgeTone: 'green',
    description:
      '专业开源数字绘画与插画软件，画笔生态丰富，适合艺术设计、动漫插画与文创类竞赛创作。',
    tags: ['板绘插画', 'PSD 兼容', '开源免费'],
    url: 'https://krita.org/',
    primaryLabel: '前往 Krita 官网',
  },

  // 5. Legacy Curated Software & Download Tools (Preserved)
  {
    id: 'ruancang',
    category: 'downloads',
    name: '软仓 | RuanCang.Net',
    badge: '数媒软件合集',
    badgeTone: 'neutral',
    description:
      '适合数字媒体艺术、视传设计、计算机设计与工程类竞赛选手快速查找常用创作工具资源，涵盖平面/UI、三维建模、影视后期剪辑、CAD 制图与音频处理等领域。',
    tags: [
      'Adobe 全家桶',
      '3D 建模 / Blender / C4D',
      '影视剪辑 / 达芬奇 / AE',
      'CAD / BIM / 工业设计',
      '数媒交互 / 音频处理',
    ],
    url: 'https://ruancang.net/',
    primaryLabel: '前往 软仓 | RuanCang.Net',
    notice:
      '安全与合规提示：第三方软件站仅供个人学习参考；正式参加学科竞赛或商业交付时，请优先使用学校正版授权或开源软件（如 Blender、Krita、DaVinci Resolve 免费版），下载安装包时注意核对来源与捆绑选项。',
  },
  {
    id: 'yunx',
    category: 'downloads',
    name: '云析 (YunX)',
    badge: '开源高速下载 · GitHub Releases',
    badgeTone: 'blue',
    description:
      '手机或电脑需要从网盘获取大型赛题数据集、软件镜像或参赛素材时，可直接前往云析 GitHub 官方 Releases 下载对应安装包（安卓选择 .apk，桌面端选择 Windows 安装/便携包）。',
    tags: ['AGPL-3.0 开源免费', 'Android APK 原生端', 'Windows 桌面端', '网盘/视频分片高速下载'],
    url: 'https://github.com/CYQawa/YunX/releases',
    primaryLabel: '下载安卓 APK (Releases)',
    secondaryLinks: [
      { label: 'Windows 桌面版', url: 'https://github.com/tidain/YunX-Desktop/releases' },
      { label: 'GitHub 源码仓库', url: 'https://github.com/CYQawa/YunX' },
    ],
    notice:
      '防骗与风控提示：云析官方仓库声明项目永久免费开源（安卓仓库 CYQawa/YunX，桌面仓库 tidain/YunX-Desktop），任何收费/充值版本均为二次打包，请勿轻信；使用第三方网盘解析功能时请自行注意网盘账号风控风险。',
  },
];
