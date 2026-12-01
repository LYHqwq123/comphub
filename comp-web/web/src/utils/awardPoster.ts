import type { ManualAwardEntry, ManualAwardScope, ProvincialAwardRecord } from '../types/contract';
import {
  getManualAwardDisplayLabel,
  getUnconvertedLegacyAwards,
  MANUAL_AWARD_SCOPE_LABELS,
  summarizeHonors,
  type HonorShareScope,
} from '../services/provincialAwardSync';
import { sanitizeDesensitizedText } from './privacy';

export type PosterTheme = 'obsidian_gold' | 'axolotl_glass' | 'frost_light';

export const POSTER_THEME_OPTIONS: { id: PosterTheme; label: string; swatch: string }[] = [
  { id: 'axolotl_glass', label: '粉青美西螈', swatch: 'from-pink-400 to-teal-400' },
  { id: 'obsidian_gold', label: '黑金荣誉', swatch: 'from-amber-400 to-stone-900' },
  { id: 'frost_light', label: '极简白玻璃', swatch: 'from-sky-200 to-white' },
];

export interface HonorPosterOptions {
  scope: HonorShareScope;
  theme?: PosterTheme;
  displayName?: string;
  provincialRecords: ProvincialAwardRecord[];
  manualAwards: ManualAwardEntry[];
  singleProvincial?: ProvincialAwardRecord | null;
  singleManual?: ManualAwardEntry | null;
  todayIso: string;
}

interface PosterRow {
  badge: string;
  badgeColor: string;
  title: string;
  sub: string;
  awardText: string;
  dateText: string;
  userUploaded: boolean;
}

interface PosterPalette {
  bgStops: [string, string, string];
  orbA: [string, string];
  orbB: [string, string];
  orbC: [string, string];
  frameFill: string;
  frameStroke: string;
  tabActiveFill: string;
  tabActiveStroke: string;
  tabActiveText: string;
  tabInactiveFill: string;
  tabInactiveStroke: string;
  tabInactiveText: string;
  headingText: string;
  subtitleText: string;
  mutedText: string;
  cardFill: string;
  cardStroke: string;
  kpiLabelText: string;
  kpiAccents: [string, string, string, string];
  awardPillFill: string;
  awardPillStroke: string;
  awardPillText: string;
  rowBadgeFill: string;
  footerDivider: string;
  footerBrandText: string;
  stampFill: string;
  stampStroke: string;
  stampText: string;
}

const POSTER_PALETTES: Record<PosterTheme, PosterPalette> = {
  axolotl_glass: {
    bgStops: ['#070E1A', '#0D1E2E', '#08121E'],
    orbA: ['rgba(244, 114, 182, 0.25)', 'rgba(244, 114, 182, 0)'],
    orbB: ['rgba(45, 212, 191, 0.25)', 'rgba(45, 212, 191, 0)'],
    orbC: ['rgba(251, 191, 36, 0.14)', 'rgba(251, 191, 36, 0)'],
    frameFill: 'rgba(255, 255, 255, 0.04)',
    frameStroke: 'rgba(255, 255, 255, 0.22)',
    tabActiveFill: 'rgba(45, 212, 191, 0.25)',
    tabActiveStroke: 'rgba(94, 234, 212, 0.65)',
    tabActiveText: '#99F6E4',
    tabInactiveFill: 'rgba(255, 255, 255, 0.08)',
    tabInactiveStroke: 'rgba(255, 255, 255, 0.14)',
    tabInactiveText: '#CBD5E1',
    headingText: '#FFFFFF',
    subtitleText: '#A5F3FC',
    mutedText: '#94A3B8',
    cardFill: 'rgba(255, 255, 255, 0.075)',
    cardStroke: 'rgba(255, 255, 255, 0.16)',
    kpiLabelText: '#CBD5E1',
    kpiAccents: ['#F8FAFC', '#FBBF24', '#5EEAD4', '#F9A8D4'],
    awardPillFill: 'rgba(245, 158, 11, 0.2)',
    awardPillStroke: 'rgba(251, 191, 36, 0.45)',
    awardPillText: '#FDE68A',
    rowBadgeFill: 'rgba(255, 255, 255, 0.1)',
    footerDivider: 'rgba(255, 255, 255, 0.12)',
    footerBrandText: '#5EEAD4',
    stampFill: 'rgba(245, 158, 11, 0.22)',
    stampStroke: '#F59E0B',
    stampText: '#FDE68A',
  },
  obsidian_gold: {
    bgStops: ['#0A090D', '#19140E', '#0D0B09'],
    orbA: ['rgba(245, 158, 11, 0.28)', 'rgba(245, 158, 11, 0)'],
    orbB: ['rgba(217, 119, 6, 0.2)', 'rgba(217, 119, 6, 0)'],
    orbC: ['rgba(253, 224, 71, 0.12)', 'rgba(253, 224, 71, 0)'],
    frameFill: 'rgba(255, 248, 235, 0.035)',
    frameStroke: 'rgba(251, 191, 36, 0.35)',
    tabActiveFill: 'rgba(245, 158, 11, 0.28)',
    tabActiveStroke: 'rgba(251, 191, 36, 0.7)',
    tabActiveText: '#FDE68A',
    tabInactiveFill: 'rgba(255, 255, 255, 0.07)',
    tabInactiveStroke: 'rgba(255, 255, 255, 0.14)',
    tabInactiveText: '#D6D3D1',
    headingText: '#FFFBEB',
    subtitleText: '#FCD34D',
    mutedText: '#A8A29E',
    cardFill: 'rgba(255, 255, 255, 0.065)',
    cardStroke: 'rgba(251, 191, 36, 0.22)',
    kpiLabelText: '#E7E5E4',
    kpiAccents: ['#FFFBEB', '#FBBF24', '#FDBA74', '#E7E5E4'],
    awardPillFill: 'rgba(245, 158, 11, 0.25)',
    awardPillStroke: 'rgba(251, 191, 36, 0.6)',
    awardPillText: '#FEF3C7',
    rowBadgeFill: 'rgba(255, 255, 255, 0.09)',
    footerDivider: 'rgba(251, 191, 36, 0.2)',
    footerBrandText: '#FCD34D',
    stampFill: 'rgba(245, 158, 11, 0.25)',
    stampStroke: '#F59E0B',
    stampText: '#FEF3C7',
  },
  frost_light: {
    bgStops: ['#F2F7FC', '#EAF3FB', '#F4F1FA'],
    orbA: ['rgba(244, 114, 182, 0.22)', 'rgba(244, 114, 182, 0)'],
    orbB: ['rgba(56, 189, 248, 0.24)', 'rgba(56, 189, 248, 0)'],
    orbC: ['rgba(20, 184, 166, 0.18)', 'rgba(20, 184, 166, 0)'],
    frameFill: 'rgba(255, 255, 255, 0.62)',
    frameStroke: 'rgba(148, 163, 184, 0.35)',
    tabActiveFill: 'rgba(13, 138, 128, 0.16)',
    tabActiveStroke: 'rgba(13, 138, 128, 0.45)',
    tabActiveText: '#0F6E68',
    tabInactiveFill: 'rgba(255, 255, 255, 0.72)',
    tabInactiveStroke: 'rgba(148, 163, 184, 0.3)',
    tabInactiveText: '#475569',
    headingText: '#0F172A',
    subtitleText: '#0F6E68',
    mutedText: '#64748B',
    cardFill: 'rgba(255, 255, 255, 0.85)',
    cardStroke: 'rgba(148, 163, 184, 0.3)',
    kpiLabelText: '#334155',
    kpiAccents: ['#0F172A', '#B45309', '#0D8A80', '#BE185D'],
    awardPillFill: 'rgba(245, 158, 11, 0.15)',
    awardPillStroke: 'rgba(217, 119, 6, 0.45)',
    awardPillText: '#92400E',
    rowBadgeFill: 'rgba(241, 245, 249, 0.95)',
    footerDivider: 'rgba(148, 163, 184, 0.28)',
    footerBrandText: '#0F6E68',
    stampFill: 'rgba(245, 158, 11, 0.15)',
    stampStroke: '#D97706',
    stampText: '#92400E',
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const chars = Array.from(clean);
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < chars.length; i++) {
    const candidate = current + chars[i];
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = chars[i];
      if (lines.length === maxLines - 1) {
        const rest = chars.slice(i).join('');
        let trimmed = rest;
        while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed.length < rest.length ? `${trimmed}…` : trimmed);
        return lines;
      }
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildPosterRows(
  options: HonorPosterOptions,
  isLight: boolean,
): {
  rows: PosterRow[];
  hasUserUploaded: boolean;
  heading: string;
  subtitle: string;
} {
  const { scope, provincialRecords, manualAwards, singleProvincial, singleManual } = options;
  const natColor = isLight ? '#B45309' : '#FBBF24';
  const provColor = isLight ? '#047857' : '#34D399';
  const schColor = isLight ? '#0369A1' : '#38BDF8';

  if (scope === 'single' && singleProvincial) {
    return {
      heading: '省赛获奖战绩卡',
      subtitle: '省级竞赛历史导入记录 · 已脱敏',
      hasUserUploaded: false,
      rows: [
        {
          badge: '省赛历史导入',
          badgeColor: provColor,
          title: singleProvincial.competitionName,
          sub: [singleProvincial.projectName, singleProvincial.trackName].filter(Boolean).join(' · '),
          awardText: singleProvincial.awardLevelName || '已获奖',
          dateText: [
            singleProvincial.awardDate || (singleProvincial.year ? `${singleProvincial.year}年` : ''),
            singleProvincial.certificateNoMasked ? `证书 ${singleProvincial.certificateNoMasked}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
          userUploaded: false,
        },
      ],
    };
  }

  if (scope === 'single' && singleManual) {
    const scopeMeta: Record<
      ManualAwardScope,
      { subtitle: string; badgeColor: string; fallbackSub: string }
    > = {
      national: { subtitle: '国家级竞赛个人荣誉记录', badgeColor: natColor, fallbackSub: '个人参赛记录' },
      provincial: { subtitle: '省级竞赛个人荣誉记录', badgeColor: provColor, fallbackSub: '个人参赛记录' },
      school: { subtitle: '校级竞赛个人荣誉记录', badgeColor: schColor, fallbackSub: '个人参赛记录' },
    };
    const meta = scopeMeta[singleManual.scope];
    const scopeLabel = MANUAL_AWARD_SCOPE_LABELS[singleManual.scope];
    return {
      heading: `${scopeLabel}获奖战绩卡`,
      subtitle: meta.subtitle,
      hasUserUploaded: true,
      rows: [
        {
          badge: `${scopeLabel} · 用户自己上传`,
          badgeColor: meta.badgeColor,
          title: singleManual.competitionTitle,
          sub:
            [singleManual.projectName, singleManual.teamRole].filter(Boolean).join(' · ') ||
            meta.fallbackSub,
          awardText: getManualAwardDisplayLabel(singleManual),
          dateText: [
            singleManual.awardDate || (singleManual.year ? `${singleManual.year}年` : ''),
            singleManual.advisorMasked ? `指导：${singleManual.advisorMasked}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
          userUploaded: true,
        },
      ],
    };
  }

  const rows: PosterRow[] = [];
  if (scope === 'all' || scope === 'national') {
    for (const m of manualAwards.filter((x) => x.scope === 'national')) {
      rows.push({
        badge: '国赛 · 用户自己上传',
        badgeColor: natColor,
        title: m.competitionTitle,
        sub: [m.projectName, m.teamRole].filter(Boolean).join(' · ') || '国家级竞赛记录',
        awardText: getManualAwardDisplayLabel(m),
        dateText: m.awardDate || (m.year ? `${m.year}年` : ''),
        userUploaded: true,
      });
    }
  }
  if (scope === 'all' || scope === 'provincial') {
    const legacyAwarded = getUnconvertedLegacyAwards(provincialRecords, manualAwards).filter(
      (x) => x.isAwarded,
    );
    for (const p of legacyAwarded) {
      rows.push({
        badge: '省赛历史导入',
        badgeColor: provColor,
        title: p.competitionName,
        sub: [p.projectName, p.trackName].filter(Boolean).join(' · '),
        awardText: p.awardLevelName || '已获奖',
        dateText: [
          p.awardDate || (p.year ? `${p.year}年` : ''),
          p.certificateNoMasked ? `证书 ${p.certificateNoMasked}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        userUploaded: false,
      });
    }
    for (const m of manualAwards.filter((x) => x.scope === 'provincial')) {
      rows.push({
        badge: '省赛 · 用户自己上传',
        badgeColor: provColor,
        title: m.competitionTitle,
        sub: [m.projectName, m.teamRole].filter(Boolean).join(' · ') || '省级竞赛记录',
        awardText: getManualAwardDisplayLabel(m),
        dateText: m.awardDate || (m.year ? `${m.year}年` : ''),
        userUploaded: true,
      });
    }
  }
  if (scope === 'all' || scope === 'school') {
    for (const m of manualAwards.filter((x) => x.scope === 'school')) {
      rows.push({
        badge: '校赛 · 用户自己上传',
        badgeColor: schColor,
        title: m.competitionTitle,
        sub: [m.projectName, m.teamRole].filter(Boolean).join(' · ') || '校级竞赛记录',
        awardText: getManualAwardDisplayLabel(m),
        dateText: m.awardDate || (m.year ? `${m.year}年` : ''),
        userUploaded: true,
      });
    }
  }

  const titleMap: Record<HonorShareScope, string> = {
    all: '学科竞赛全维度荣誉档案',
    national: '国赛认证战绩卡',
    provincial: '省赛荣誉战绩卡',
    school: '校赛认证战绩卡',
    single: '竞赛获奖战绩卡',
  };

  return {
    heading: titleMap[scope],
    subtitle: '国赛 · 省赛 · 校赛联合战绩墙 · 隐私已脱敏',
    hasUserUploaded: rows.some((r) => r.userUploaded),
    rows,
  };
}

export function renderHonorPosterDataUrl(options: HonorPosterOptions): string {
  const theme: PosterTheme = options.theme ?? 'axolotl_glass';
  const palette = POSTER_PALETTES[theme];
  const isLight = theme === 'frost_light';

  const { rows, hasUserUploaded, heading, subtitle } = buildPosterRows(options, isLight);
  const displayRows = rows.slice(0, 20);
  const overflowCount = Math.max(0, rows.length - displayRows.length);
  const ownerName = sanitizeDesensitizedText(options.displayName) || '竞赛认证选手（已脱敏）';
  const summary = summarizeHonors(options.provincialRecords, options.manualAwards);

  const width = 960;
  const headerH = 392;
  const rowH = 128;
  const rowGap = 14;
  const emptyH = 180;
  const overflowH = overflowCount > 0 ? 48 : 0;
  const footerH = 110;
  const bodyH = displayRows.length > 0 ? displayRows.length * (rowH + rowGap) - rowGap : emptyH;
  const height = headerH + bodyH + overflowH + footerH + 36;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前环境不支持生成海报图片');
  }

  const fontSans =
    '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif';

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, palette.bgStops[0]);
  bgGrad.addColorStop(0.45, palette.bgStops[1]);
  bgGrad.addColorStop(1, palette.bgStops[2]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Ambient glowing orbs
  const orb1 = ctx.createRadialGradient(140, 80, 10, 140, 80, 320);
  orb1.addColorStop(0, palette.orbA[0]);
  orb1.addColorStop(1, palette.orbA[1]);
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, width, 440);

  const orb2 = ctx.createRadialGradient(width - 130, 110, 10, width - 130, 110, 320);
  orb2.addColorStop(0, palette.orbB[0]);
  orb2.addColorStop(1, palette.orbB[1]);
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, width, 460);

  const orb3 = ctx.createRadialGradient(width / 2, 260, 10, width / 2, 260, 260);
  orb3.addColorStop(0, palette.orbC[0]);
  orb3.addColorStop(1, palette.orbC[1]);
  ctx.fillStyle = orb3;
  ctx.fillRect(0, 0, width, 520);

  // Outer specular frosted frame
  ctx.fillStyle = palette.frameFill;
  drawRoundedRect(ctx, 20, 20, width - 40, height - 40, 28);
  ctx.fill();
  ctx.strokeStyle = palette.frameStroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top scope strip (总览 / 国赛 / 省赛 / 校赛)
  const scopeTabs: { key: HonorShareScope; label: string }[] = [
    { key: 'all', label: '总览' },
    { key: 'national', label: '国赛' },
    { key: 'provincial', label: '省赛' },
    { key: 'school', label: '校赛' },
  ];
  let tabX = 48;
  scopeTabs.forEach((tab) => {
    const active = options.scope === tab.key || (options.scope === 'single' && tab.key === 'all');
    const pillW = 74;
    ctx.fillStyle = active ? palette.tabActiveFill : palette.tabInactiveFill;
    drawRoundedRect(ctx, tabX, 46, pillW, 30, 15);
    ctx.fill();
    ctx.strokeStyle = active ? palette.tabActiveStroke : palette.tabInactiveStroke;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = active ? palette.tabActiveText : palette.tabInactiveText;
    ctx.font = `600 14px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText(tab.label, tabX + pillW / 2, 66);
    ctx.textAlign = 'left';
    tabX += pillW + 8;
  });

  ctx.fillStyle = palette.mutedText;
  ctx.font = `500 15px ${fontSans}`;
  ctx.textAlign = 'right';
  ctx.fillText(`CompHub · ${options.todayIso}`, width - 52, 67);
  ctx.textAlign = 'left';

  // Heading & Owner
  ctx.fillStyle = palette.headingText;
  ctx.font = `700 36px ${fontSans}`;
  ctx.fillText(heading, 48, 124);

  ctx.fillStyle = palette.subtitleText;
  ctx.font = `500 18px ${fontSans}`;
  ctx.fillText(`${ownerName}  ·  ${subtitle}`, 48, 156);

  // 4 Xiaoheihe-style Big Stat Tiles
  const stats = [
    { label: '累计获奖', val: String(summary.totalAwards), accent: palette.kpiAccents[0], sub: `其他/优秀 ${summary.other}` },
    { label: '一等奖', val: String(summary.firstPrizeCount), accent: palette.kpiAccents[1], sub: `国${summary.national_1} 省${summary.provincial_1} 校${summary.school_1}` },
    { label: '二等奖', val: String(summary.secondPrizeCount), accent: palette.kpiAccents[2], sub: `国${summary.national_2} 省${summary.provincial_2} 校${summary.school_2}` },
    { label: '三等奖', val: String(summary.thirdPrizeCount), accent: palette.kpiAccents[3], sub: `国${summary.national_3} 省${summary.provincial_3} 校${summary.school_3}` },
  ];
  const statW = (width - 96 - 36) / 4;
  stats.forEach((st, idx) => {
    const sx = 48 + idx * (statW + 12);
    const sy = 182;
    ctx.fillStyle = palette.cardFill;
    drawRoundedRect(ctx, sx, sy, statW, 96, 16);
    ctx.fill();
    ctx.strokeStyle = palette.cardStroke;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = palette.kpiLabelText;
    ctx.font = `500 14px ${fontSans}`;
    ctx.fillText(st.label, sx + 16, sy + 26);

    ctx.fillStyle = st.accent;
    ctx.font = `700 32px ${fontSans}`;
    ctx.fillText(st.val, sx + 16, sy + 64);

    ctx.fillStyle = palette.mutedText;
    ctx.font = `400 12px ${fontSans}`;
    ctx.fillText(st.sub, sx + 16, sy + 84);
  });

  // Xiaoheihe-style segmented tier proportion bar
  const barX = 48;
  const barY = 296;
  const barW = width - 96;
  const barH = 38;
  ctx.fillStyle = palette.cardFill;
  drawRoundedRect(ctx, barX, barY, barW, barH, 12);
  ctx.fill();
  ctx.strokeStyle = palette.cardStroke;
  ctx.lineWidth = 1;
  ctx.stroke();

  const segItems = [
    { label: `国赛 ${summary.nationalCount}项`, count: summary.nationalCount, color: 'rgba(245, 158, 11, 0.88)', text: '#FFFBEB' },
    { label: `省赛 ${summary.provincialCount}项`, count: summary.provincialCount, color: 'rgba(16, 185, 129, 0.88)', text: '#ECFDF5' },
    { label: `校赛 ${summary.schoolCount}项`, count: summary.schoolCount, color: 'rgba(14, 165, 233, 0.88)', text: '#F0F9FF' },
  ].filter((s) => s.count > 0);

  if (segItems.length === 0) {
    ctx.fillStyle = palette.mutedText;
    ctx.font = `500 14px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText('暂无认证获奖分布', barX + barW / 2, barY + 24);
    ctx.textAlign = 'left';
  } else {
    const totalCount = segItems.reduce((acc, s) => acc + s.count, 0);
    const gap = 4;
    const innerPad = 4;
    const usableW = barW - innerPad * 2 - gap * (segItems.length - 1);
    const minSegW = 128;
    const rawWidths = segItems.map((s) => Math.max(minSegW, (s.count / totalCount) * usableW));
    const sumWidths = rawWidths.reduce((a, b) => a + b, 0);
    const scale = sumWidths > usableW ? usableW / sumWidths : 1;

    let cx = barX + innerPad;
    segItems.forEach((seg, idx) => {
      const sw = idx === segItems.length - 1 ? barX + barW - innerPad - cx : rawWidths[idx] * scale;
      ctx.fillStyle = seg.color;
      drawRoundedRect(ctx, cx, barY + innerPad, sw, barH - innerPad * 2, 9);
      ctx.fill();

      ctx.fillStyle = seg.text;
      ctx.font = `700 13px ${fontSans}`;
      ctx.textAlign = 'center';
      ctx.fillText(seg.label, cx + sw / 2, barY + 24);
      ctx.textAlign = 'left';
      cx += sw + gap;
    });
  }

  // Section label above rows
  ctx.fillStyle = palette.mutedText;
  ctx.font = `600 14px ${fontSans}`;
  ctx.fillText(`认证荣誉明细（共 ${rows.length} 项）`, 48, 366);

  // Stacked Showcase Rows
  let cursorY = headerH;
  if (displayRows.length === 0) {
    ctx.fillStyle = palette.cardFill;
    drawRoundedRect(ctx, 48, cursorY, width - 96, emptyH, 20);
    ctx.fill();
    ctx.fillStyle = palette.mutedText;
    ctx.font = `500 20px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText('暂无符合当前范围的获奖记录', width / 2, cursorY + emptyH / 2 + 6);
    ctx.textAlign = 'left';
    cursorY += emptyH;
  } else {
    displayRows.forEach((row) => {
      ctx.fillStyle = palette.cardFill;
      drawRoundedRect(ctx, 48, cursorY, width - 96, rowH, 18);
      ctx.fill();
      ctx.strokeStyle = palette.cardStroke;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Left accent bar
      ctx.fillStyle = row.badgeColor;
      drawRoundedRect(ctx, 48, cursorY + 18, 6, rowH - 36, 3);
      ctx.fill();

      // Top badge
      ctx.font = `600 13px ${fontSans}`;
      const badgeW = Math.max(120, ctx.measureText(row.badge).width + 26);
      ctx.fillStyle = palette.rowBadgeFill;
      drawRoundedRect(ctx, 72, cursorY + 14, badgeW, 26, 8);
      ctx.fill();
      ctx.fillStyle = row.badgeColor;
      ctx.fillText(row.badge, 84, cursorY + 32);

      // Right-aligned award level pill
      ctx.font = `700 19px ${fontSans}`;
      const awardW = Math.max(106, ctx.measureText(row.awardText).width + 32);
      ctx.fillStyle = palette.awardPillFill;
      drawRoundedRect(ctx, width - 68 - awardW, cursorY + 16, awardW, 38, 11);
      ctx.fill();
      ctx.strokeStyle = palette.awardPillStroke;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = palette.awardPillText;
      ctx.textAlign = 'center';
      ctx.fillText(row.awardText, width - 68 - awardW / 2, cursorY + 42);
      ctx.textAlign = 'left';

      // Competition title
      ctx.fillStyle = palette.headingText;
      ctx.font = `700 20px ${fontSans}`;
      const titleLines = wrapTextLines(ctx, row.title, width - 190 - awardW, 1);
      ctx.fillText(titleLines[0] ?? row.title, 72, cursorY + 72);

      // Project & Date line
      ctx.fillStyle = palette.mutedText;
      ctx.font = `400 15px ${fontSans}`;
      const subText = [row.sub, row.dateText].filter(Boolean).join('  ·  ');
      const subLines = wrapTextLines(ctx, subText, width - 140, 1);
      ctx.fillText(subLines[0] ?? '', 72, cursorY + 103);

      cursorY += rowH + rowGap;
    });
    cursorY -= rowGap;
  }

  if (overflowCount > 0) {
    cursorY += 20;
    ctx.fillStyle = palette.mutedText;
    ctx.font = `500 15px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `另有 ${overflowCount} 项获奖未在海报中展开，完整记录请见 App 荣誉墙`,
      width / 2,
      cursorY + 16,
    );
    ctx.textAlign = 'left';
    cursorY += 28;
  }

  // Footer
  const footerY = height - 70;
  ctx.strokeStyle = palette.footerDivider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(48, footerY - 18);
  ctx.lineTo(width - 48, footerY - 18);
  ctx.stroke();

  ctx.fillStyle = palette.footerBrandText;
  ctx.font = `600 16px ${fontSans}`;
  ctx.fillText('CompHub 高校竞赛聚合 · 透明玻璃荣誉战绩卡', 48, footerY + 14);

  // Mandatory bottom-right badge
  if (hasUserUploaded) {
    const tagText = '用户自己上传';
    ctx.font = `700 16px ${fontSans}`;
    const tagW = ctx.measureText(tagText).width + 36;
    const tagX = width - 48 - tagW;
    const tagY = footerY - 8;

    ctx.fillStyle = palette.stampFill;
    drawRoundedRect(ctx, tagX, tagY, tagW, 34, 10);
    ctx.fill();
    ctx.strokeStyle = palette.stampStroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = palette.stampText;
    ctx.textAlign = 'center';
    ctx.fillText(tagText, tagX + tagW / 2, tagY + 23);
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = palette.mutedText;
    ctx.font = `500 15px ${fontSans}`;
    ctx.textAlign = 'right';
    ctx.fillText('历史省赛导入记录 · 隐私已脱敏', width - 48, footerY + 14);
    ctx.textAlign = 'left';
  }

  return canvas.toDataURL('image/png');
}
