import type { ManualAwardEntry, ManualAwardScope, ProvincialAwardRecord } from '../types/contract';
import {
  getManualAwardDisplayLabel,
  getUnconvertedLegacyAwards,
  MANUAL_AWARD_SCOPE_LABELS,
  summarizeHonors,
  type HonorShareScope,
} from '../services/provincialAwardSync';
import { tierFromLevel, tierFromText, type AwardTier } from './honorInsights';
import { sanitizeDesensitizedText } from './privacy';

export type PosterTheme = 'paper' | 'crimson' | 'navy' | 'ink';

export const POSTER_THEME_OPTIONS: {
  id: PosterTheme;
  label: string;
  bg: string;
  accent: string;
}[] = [
  { id: 'paper', label: '宣纸', bg: '#F6F1E7', accent: '#8C2F1C' },
  { id: 'crimson', label: '绛金', bg: '#3A1115', accent: '#E4BC6A' },
  { id: 'navy', label: '学院蓝', bg: '#102A43', accent: '#E0B866' },
  { id: 'ink', label: '墨夜', bg: '#14161A', accent: '#C9A45C' },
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
  scope: ManualAwardScope;
  badge: string;
  title: string;
  meta: string;
  awardText: string;
  year: string;
  yearNum: number | null;
  monthDay: string;
  tier: AwardTier;
  userUploaded: boolean;
}

interface PosterPalette {
  bg: string;
  panel: string;
  borderMat: string;
  ink: string;
  muted: string;
  rule: string;
  outerFrame: string;
  accent: string;
  gold: string;
  seal: string;
  scopes: Record<ManualAwardScope, string>;
  tiers: Record<AwardTier, string>;
  tierDiscBg: Record<AwardTier, string>;
  tierText: Record<AwardTier, string>;
  cartoucheFill: string;
  cartoucheStroke: string;
  watermark: string;
  grainRgb: string;
  grainAlphaMin: number;
  grainAlphaMax: number;
  trackBg: string;
}

const POSTER_PALETTES: Record<PosterTheme, PosterPalette> = {
  paper: {
    bg: '#F6F1E7',
    panel: '#EFE7D8',
    borderMat: 'rgba(184, 134, 43, 0.055)',
    ink: '#1F1B16',
    muted: '#7A7064',
    rule: 'rgba(31, 27, 22, 0.22)',
    outerFrame: 'rgba(31, 27, 22, 0.42)',
    accent: '#8C2F1C',
    gold: '#B8862B',
    seal: '#B42318',
    scopes: {
      national: '#B7791F',
      provincial: '#2F7D5B',
      school: '#2B6CB0',
    },
    tiers: {
      1: '#B8862B',
      2: '#6B7280',
      3: '#A85525',
      0: '#7A7064',
    },
    tierDiscBg: {
      1: '#FEF7E0',
      2: '#F1F5F9',
      3: '#FFF0E5',
      0: '#EFECE6',
    },
    tierText: {
      1: '#7C4D0B',
      2: '#475569',
      3: '#7C3210',
      0: '#57534E',
    },
    cartoucheFill: 'rgba(239, 231, 216, 0.85)',
    cartoucheStroke: 'rgba(184, 134, 43, 0.45)',
    watermark: 'rgba(31, 27, 22, 0.032)',
    grainRgb: '31, 27, 22',
    grainAlphaMin: 0.024,
    grainAlphaMax: 0.048,
    trackBg: 'rgba(31, 27, 22, 0.09)',
  },
  crimson: {
    bg: '#3A1115',
    panel: '#48171C',
    borderMat: 'rgba(228, 188, 106, 0.06)',
    ink: '#F7EFE2',
    muted: '#D2B8AD',
    rule: 'rgba(228, 188, 106, 0.28)',
    outerFrame: 'rgba(228, 188, 106, 0.5)',
    accent: '#E4BC6A',
    gold: '#E4BC6A',
    seal: '#E8C170',
    scopes: {
      national: '#F0C978',
      provincial: '#7FD1AE',
      school: '#8EC1ED',
    },
    tiers: {
      1: '#F0C978',
      2: '#DFE4EC',
      3: '#E49B6A',
      0: '#D2B8AD',
    },
    tierDiscBg: {
      1: '#593D16',
      2: '#463C40',
      3: '#5A2E1D',
      0: '#4F2429',
    },
    tierText: {
      1: '#FCE8B2',
      2: '#F1F5F9',
      3: '#FBD5BA',
      0: '#EBD9D0',
    },
    cartoucheFill: 'rgba(228, 188, 106, 0.1)',
    cartoucheStroke: 'rgba(228, 188, 106, 0.42)',
    watermark: 'rgba(228, 188, 106, 0.048)',
    grainRgb: '247, 239, 226',
    grainAlphaMin: 0.014,
    grainAlphaMax: 0.028,
    trackBg: 'rgba(247, 239, 226, 0.12)',
  },
  navy: {
    bg: '#102A43',
    panel: '#153452',
    borderMat: 'rgba(224, 184, 102, 0.055)',
    ink: '#F1ECE1',
    muted: '#A9B4C2',
    rule: 'rgba(241, 236, 225, 0.22)',
    outerFrame: 'rgba(224, 184, 102, 0.44)',
    accent: '#E0B866',
    gold: '#E0B866',
    seal: '#DF5A49',
    scopes: {
      national: '#E0B866',
      provincial: '#6FBF97',
      school: '#7FB2E5',
    },
    tiers: {
      1: '#E0B866',
      2: '#D0D6DE',
      3: '#D89262',
      0: '#A9B4C2',
    },
    tierDiscBg: {
      1: '#3B3420',
      2: '#243B53',
      3: '#3D2C26',
      0: '#1D3956',
    },
    tierText: {
      1: '#FDE8B4',
      2: '#F1F5F9',
      3: '#F9D3B8',
      0: '#D7E0EA',
    },
    cartoucheFill: 'rgba(224, 184, 102, 0.09)',
    cartoucheStroke: 'rgba(224, 184, 102, 0.36)',
    watermark: 'rgba(241, 236, 225, 0.045)',
    grainRgb: '241, 236, 225',
    grainAlphaMin: 0.014,
    grainAlphaMax: 0.028,
    trackBg: 'rgba(241, 236, 225, 0.1)',
  },
  ink: {
    bg: '#14161A',
    panel: '#1C1F26',
    borderMat: 'rgba(201, 164, 92, 0.05)',
    ink: '#EEE8DC',
    muted: '#9A9387',
    rule: 'rgba(238, 232, 220, 0.18)',
    outerFrame: 'rgba(201, 164, 92, 0.42)',
    accent: '#C9A45C',
    gold: '#C9A45C',
    seal: '#C84B37',
    scopes: {
      national: '#E0B866',
      provincial: '#6FBF97',
      school: '#7FB2E5',
    },
    tiers: {
      1: '#E0B866',
      2: '#C9CDD3',
      3: '#D08A5A',
      0: '#9A9387',
    },
    tierDiscBg: {
      1: '#332A18',
      2: '#262A32',
      3: '#332319',
      0: '#24272E',
    },
    tierText: {
      1: '#F7DF9F',
      2: '#E8ECF2',
      3: '#F2C6A6',
      0: '#D4CFC5',
    },
    cartoucheFill: 'rgba(201, 164, 92, 0.09)',
    cartoucheStroke: 'rgba(201, 164, 92, 0.34)',
    watermark: 'rgba(238, 232, 220, 0.045)',
    grainRgb: '238, 232, 220',
    grainAlphaMin: 0.014,
    grainAlphaMax: 0.028,
    trackBg: 'rgba(238, 232, 220, 0.09)',
  },
};

const FONT_SERIF =
  '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "SimSun", Georgia, serif';
const FONT_SANS =
  '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif';

const TIER_GLYPHS: Record<AwardTier, string> = {
  1: '一',
  2: '二',
  3: '三',
  0: '奖',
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

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
): void {
  let cursor = x;
  for (const ch of Array.from(text)) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + tracking;
  }
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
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

function splitDateParts(
  awardDate: string | null | undefined,
  yearNum: number | null,
): { year: string; yearNum: number | null; monthDay: string } {
  const clean = (awardDate ?? '').trim();
  const full = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean);
  if (full) {
    return { year: full[1], yearNum: Number(full[1]), monthDay: `${full[2]}.${full[3]}` };
  }
  const yearOnly = /^(\d{4})/.exec(clean);
  if (yearOnly) {
    return { year: yearOnly[1], yearNum: Number(yearOnly[1]), monthDay: '' };
  }
  if (yearNum) {
    return { year: String(yearNum), yearNum, monthDay: '' };
  }
  return { year: '—', yearNum: null, monthDay: '' };
}

function formatManualMeta(entry: ManualAwardEntry): string {
  const parts: string[] = [];
  if (entry.projectName) parts.push(entry.projectName);
  if (entry.teamRole) parts.push(entry.teamRole);
  if (entry.advisorMasked) parts.push(`指导 ${entry.advisorMasked}`);
  if (entry.note) parts.push(entry.note);
  return parts.join(' · ');
}

function formatLegacyMeta(record: ProvincialAwardRecord): string {
  const parts: string[] = [];
  if (record.projectName) parts.push(record.projectName);
  if (record.trackName) parts.push(record.trackName);
  if (record.certificateNoMasked) parts.push(`证书 ${record.certificateNoMasked}`);
  return parts.join(' · ') || '历史导入记录';
}

function makeManualRow(entry: ManualAwardEntry): PosterRow {
  const awardText = getManualAwardDisplayLabel(entry);
  const { year, yearNum, monthDay } = splitDateParts(entry.awardDate, entry.year);
  return {
    scope: entry.scope,
    badge: MANUAL_AWARD_SCOPE_LABELS[entry.scope],
    title: entry.competitionTitle,
    meta: formatManualMeta(entry),
    awardText,
    year,
    yearNum,
    monthDay,
    tier: tierFromLevel(entry.awardLevel) || tierFromText(entry.awardLevelText || awardText),
    userUploaded: true,
  };
}

function makeLegacyRow(record: ProvincialAwardRecord): PosterRow {
  const awardText = record.awardLevelName || '已获奖';
  const { year, yearNum, monthDay } = splitDateParts(record.awardDate, record.year);
  return {
    scope: 'provincial',
    badge: '省赛',
    title: record.competitionName,
    meta: formatLegacyMeta(record),
    awardText,
    year,
    yearNum,
    monthDay,
    tier: tierFromLevel(record.awardLevel) || tierFromText(record.awardLevelName),
    userUploaded: false,
  };
}

function buildPosterRows(options: HonorPosterOptions): {
  rows: PosterRow[];
  hasUserUploaded: boolean;
  heading: string;
  subtitle: string;
} {
  const { scope, provincialRecords, manualAwards, singleProvincial, singleManual } = options;

  if (scope === 'single' && singleProvincial) {
    return {
      heading: '竞赛获奖记录',
      subtitle: '省级竞赛 · 历史导入 · 个人信息已脱敏',
      hasUserUploaded: false,
      rows: [makeLegacyRow(singleProvincial)],
    };
  }

  if (scope === 'single' && singleManual) {
    const scopeSubtitleMap: Record<ManualAwardScope, string> = {
      national: '国家级竞赛 · 个人信息已脱敏',
      provincial: '省级竞赛 · 个人信息已脱敏',
      school: '校级竞赛 · 个人信息已脱敏',
    };
    return {
      heading: '竞赛获奖记录',
      subtitle: scopeSubtitleMap[singleManual.scope],
      hasUserUploaded: true,
      rows: [makeManualRow(singleManual)],
    };
  }

  const rows: PosterRow[] = [];
  if (scope === 'all' || scope === 'national') {
    for (const m of manualAwards.filter((x) => x.scope === 'national')) {
      rows.push(makeManualRow(m));
    }
  }
  if (scope === 'all' || scope === 'provincial') {
    const legacyAwarded = getUnconvertedLegacyAwards(provincialRecords, manualAwards).filter(
      (x) => x.isAwarded,
    );
    for (const p of legacyAwarded) {
      rows.push(makeLegacyRow(p));
    }
    for (const m of manualAwards.filter((x) => x.scope === 'provincial')) {
      rows.push(makeManualRow(m));
    }
  }
  if (scope === 'all' || scope === 'school') {
    for (const m of manualAwards.filter((x) => x.scope === 'school')) {
      rows.push(makeManualRow(m));
    }
  }

  const titleMap: Record<HonorShareScope, string> = {
    all: '竞赛荣誉档案',
    national: '国赛荣誉档案',
    provincial: '省赛荣誉档案',
    school: '校赛荣誉档案',
    single: '竞赛获奖记录',
  };

  const subtitleMap: Record<HonorShareScope, string> = {
    all: '国赛 · 省赛 · 校赛 · 个人信息已脱敏',
    national: '国家级竞赛 · 个人信息已脱敏',
    provincial: '省级竞赛 · 个人信息已脱敏',
    school: '校级竞赛 · 个人信息已脱敏',
    single: '竞赛获奖记录 · 个人信息已脱敏',
  };

  return {
    heading: titleMap[scope],
    subtitle: subtitleMap[scope],
    hasUserUploaded: rows.some((r) => r.userUploaded),
    rows,
  };
}

function drawPaperGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: PosterPalette,
  count: number,
): void {
  let seed = 0x5f3759df;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const span = palette.grainAlphaMax - palette.grainAlphaMin;
  for (let i = 0; i < count; i++) {
    const x = Math.floor(nextRand() * width);
    const y = Math.floor(nextRand() * height);
    const alpha = palette.grainAlphaMin + nextRand() * span;
    ctx.fillStyle = `rgba(${palette.grainRgb}, ${alpha.toFixed(4)})`;
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawCertificateFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: PosterPalette,
): void {
  const outer = 32;
  const mid = 40;
  const inner = 48;
  const notch = 16;

  // Subtle archival mat band between outer and inner frames
  ctx.save();
  ctx.fillStyle = palette.borderMat;
  ctx.fillRect(outer, outer, width - outer * 2, inner - outer);
  ctx.fillRect(outer, height - inner, width - outer * 2, inner - outer);
  ctx.fillRect(outer, inner, inner - outer, height - inner * 2);
  ctx.fillRect(width - inner, inner, inner - outer, height - inner * 2);
  ctx.restore();

  // Outer thick frame
  ctx.strokeStyle = palette.outerFrame;
  ctx.lineWidth = 2;
  ctx.strokeRect(outer, outer, width - outer * 2, height - outer * 2);

  // Middle hairline frame
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 0.75;
  ctx.strokeRect(mid, mid, width - mid * 2, height - mid * 2);

  // Inner concave-notched frame
  const x0 = inner;
  const y0 = inner;
  const x1 = width - inner;
  const y1 = height - inner;
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x0 + notch, y0);
  ctx.lineTo(x1 - notch, y0);
  ctx.arc(x1, y0, notch, Math.PI, Math.PI / 2, true);
  ctx.lineTo(x1, y1 - notch);
  ctx.arc(x1, y1, notch, -Math.PI / 2, -Math.PI, true);
  ctx.lineTo(x0 + notch, y1);
  ctx.arc(x0, y1, notch, 0, -Math.PI / 2, true);
  ctx.lineTo(x0, y0 + notch);
  ctx.arc(x0, y0, notch, Math.PI / 2, 0, true);
  ctx.closePath();
  ctx.stroke();

  // Corner diamond rosettes & small dots inside the concave notches
  const cornerCoords: [number, number, number, number][] = [
    [x0, y0, 1, 1],
    [x1, y0, -1, 1],
    [x0, y1, 1, -1],
    [x1, y1, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of cornerCoords) {
    drawDiamond(ctx, cx + dx * 6, cy + dy * 6, 4.2, palette.gold);
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + dx * 22, cy - dy * 4);
    ctx.lineTo(cx - dx * 4, cy - dy * 4);
    ctx.lineTo(cx - dx * 4, cy + dy * 22);
    ctx.stroke();
  }

  // Top & bottom center crest diamonds breaking the inner frame
  for (const cy of [y0, y1]) {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(width / 2 - 34, cy - 6, 68, 12);
    drawDiamond(ctx, width / 2, cy, 5.5, palette.gold);
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.arc(width / 2 - 16, cy, 2, 0, Math.PI * 2);
    ctx.arc(width / 2 + 16, cy, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHeaderLaurelCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  yearText: string,
  palette: PosterPalette,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer 12-petal guilloché rosette curve
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const steps = 200;
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const r = 60 + 4.8 * Math.cos(12 * theta);
    const x = r * Math.cos(theta);
    const y = r * Math.sin(theta);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  // Inner dashed ring
  ctx.setLineDash([3, 3.5]);
  ctx.beginPath();
  ctx.arc(0, 0, 49, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Paired symmetric laurel branches
  const drawHalfBranch = (flip: number) => {
    ctx.save();
    ctx.scale(flip, 1);
    ctx.strokeStyle = palette.gold;
    ctx.fillStyle = palette.gold;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.82;

    // Stem curve
    ctx.beginPath();
    ctx.moveTo(-4, 42);
    ctx.bezierCurveTo(-34, 34, -46, 8, -38, -16);
    ctx.bezierCurveTo(-34, -29, -24, -38, -12, -42);
    ctx.stroke();

    // 7 paired laurel leaves along arc
    const leaves: [number, number, number][] = [
      [-17, 36, -0.95],
      [-29, 27, -0.65],
      [-37, 14, -0.35],
      [-40, -1, -0.05],
      [-38, -16, 0.28],
      [-31, -29, 0.58],
      [-20, -38, 0.88],
    ];
    for (const [lx, ly, rot] of leaves) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);

      // Outer leaf
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-6, -5, -2.5, -13);
      ctx.quadraticCurveTo(3.5, -8, 0, 0);
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.stroke();

      // Inner leaf
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(5.5, -3.5, 4.5, -11.5);
      ctx.quadraticCurveTo(-1, -8, 0, 0);
      ctx.globalAlpha = 0.2;
      ctx.fill();
      ctx.globalAlpha = 0.78;
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();
  };

  drawHalfBranch(1);
  drawHalfBranch(-1);

  // Top 5-point star
  drawFivePointStar(ctx, 0, -19, 12, 5, palette.gold);

  // Center HONOR caption + year
  ctx.fillStyle = palette.muted;
  ctx.font = `600 10.5px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('HONOR', 0, 7);

  ctx.fillStyle = palette.ink;
  ctx.font = `700 18px ${FONT_SERIF}`;
  ctx.fillText(yearText, 0, 27);

  ctx.restore();
}

function drawMiniMedalIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tier: AwardTier,
  palette: PosterPalette,
): void {
  const tierColor = palette.tiers[tier];
  const discBg = palette.tierDiscBg[tier];
  const glyphColor = palette.tierText[tier];

  ctx.save();
  ctx.translate(cx, cy);

  // V-notched ribbon tails below medallion
  ctx.fillStyle = tierColor;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(-5.5, 5);
  ctx.lineTo(-8.5, 16);
  ctx.lineTo(-4, 13.5);
  ctx.lineTo(-0.8, 16.2);
  ctx.lineTo(0, 6);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(5.5, 5);
  ctx.lineTo(8.5, 16);
  ctx.lineTo(4, 13.5);
  ctx.lineTo(0.8, 16.2);
  ctx.lineTo(0, 6);
  ctx.closePath();
  ctx.fill();

  // Medallion disc
  ctx.globalAlpha = 1;
  ctx.fillStyle = discBg;
  ctx.beginPath();
  ctx.arc(0, -1.5, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = tierColor;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner fine embossed ring
  ctx.save();
  ctx.setLineDash([2, 1.5]);
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.arc(0, -1.5, 7.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Center serif glyph
  ctx.fillStyle = glyphColor;
  ctx.font = `700 10.5px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(TIER_GLYPHS[tier], 0, -1);

  ctx.restore();
}

function drawFooterLaurelMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-2, 9);
  ctx.quadraticCurveTo(-10, 5, -7, -6);
  ctx.moveTo(2, 9);
  ctx.quadraticCurveTo(10, 5, 7, -6);
  ctx.stroke();
  drawFivePointStar(ctx, 0, -2, 4.5, 2, color);
  ctx.restore();
}

function drawHorizontalRule(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string,
  dashed = false,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  if (dashed) {
    ctx.setLineDash([4, 6]);
  }
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function drawDoubleRule(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  strongColor: string,
  thinColor: string,
  thinOffset = 3.5,
): void {
  ctx.save();
  ctx.strokeStyle = strongColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();

  ctx.strokeStyle = thinColor;
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.moveTo(x1, y + thinOffset);
  ctx.lineTo(x2, y + thinOffset);
  ctx.stroke();
  ctx.restore();
}

export function renderHonorPosterDataUrl(options: HonorPosterOptions): string {
  const theme: PosterTheme =
    options.theme && options.theme in POSTER_PALETTES ? options.theme : 'paper';
  const palette = POSTER_PALETTES[theme];

  const { rows, hasUserUploaded, heading, subtitle } = buildPosterRows(options);
  const displayRows = rows.slice(0, 20);
  const overflowCount = Math.max(0, rows.length - displayRows.length);
  const ownerName = sanitizeDesensitizedText(options.displayName) || '竞赛选手（已脱敏）';
  const summary = summarizeHonors(options.provincialRecords, options.manualAwards);

  const latestRowYear = rows.reduce<number | null>(
    (max, r) => (r.yearNum && (!max || r.yearNum > max) ? r.yearNum : max),
    null,
  );
  const folioYear = String(latestRowYear ?? options.todayIso.slice(0, 4));
  const folioCode = `NO. CH-${folioYear}-${String(summary.totalAwards).padStart(2, '0')}`;

  const width = 1080;
  const M = 88;
  const contentW = width - M * 2; // 904
  const contentX = M + 158; // 246
  const rightAreaW = width - M - contentX; // 746

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前环境不支持生成海报图片');
  }

  // First pass: measure cartouche width, wrapped title lines & dynamic row heights
  interface MeasuredRow {
    row: PosterRow;
    titleLines: string[];
    awardW: number;
    cartoucheW: number;
    rowH: number;
  }

  const measuredRows: MeasuredRow[] = displayRows.map((row) => {
    ctx.font = `700 22px ${FONT_SERIF}`;
    const awardW = ctx.measureText(row.awardText).width;
    // Left pad 14 + medal icon 24 + gap 10 + awardW + right pad 16
    const cartoucheW = Math.ceil(14 + 24 + 10 + awardW + 16);
    const titleMaxW = Math.max(240, rightAreaW - cartoucheW - 24);

    ctx.font = `700 27px ${FONT_SERIF}`;
    const titleLines = wrapTextLines(ctx, row.title, titleMaxW, 2);
    const lineCount = Math.max(1, titleLines.length);
    const metaH = row.meta ? 30 : 0;
    const rowH = 26 + 22 + lineCount * 38 + metaH + 26;
    return {
      row,
      titleLines: titleLines.length > 0 ? titleLines : [row.title],
      awardW,
      cartoucheW,
      rowH,
    };
  });

  const statsTop = 328;
  const statsH = 184;
  const statsBottom = statsTop + statsH; // 512
  const barY = statsBottom + 28; // 540
  const listHeaderY = barY + 86; // 626
  const rowsStartY = listHeaderY + 20; // 646

  const emptyH = 160;
  const rowsTotalH =
    measuredRows.length > 0 ? measuredRows.reduce((acc, item) => acc + item.rowH, 0) : emptyH;
  const overflowH = overflowCount > 0 ? 52 : 0;
  const footerRuleY = rowsStartY + rowsTotalH + overflowH + 24;
  const footerAreaH = 202;
  const height = footerRuleY + footerAreaH;

  // Set final canvas height (resets context state)
  canvas.height = height;

  // 1. Solid archival paper background + deterministic micro-grain
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);
  drawPaperGrain(ctx, width, height, palette, theme === 'paper' ? 1900 : 1000);

  // 2. Subtle "荣" watermark in lower-right backdrop
  ctx.save();
  ctx.fillStyle = palette.watermark;
  ctx.font = `700 520px ${FONT_SERIF}`;
  ctx.textAlign = 'right';
  ctx.fillText('荣', width - 62, Math.max(720, height - 175));
  ctx.restore();

  // 3. Three-layer concave-notched certificate frame + corner ornaments
  drawCertificateFrame(ctx, width, height, palette);

  // 4. Masthead
  ctx.fillStyle = palette.muted;
  ctx.font = `600 14px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  drawSpacedText(ctx, 'COMPHUB  ·  HONORS ARCHIVE', M, 98, 2.5);

  ctx.font = `500 14px ${FONT_SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${folioCode}  ·  ${options.todayIso.replace(/-/g, '.')}`, width - M, 98);
  ctx.textAlign = 'left';
  drawDoubleRule(ctx, M, width - M, 118, palette.outerFrame, palette.rule, 3.5);

  // 5. Title Block (left) + Ceremonial Laurel & Guilloché Crest (right)
  const headerMaxW = contentW - 196;
  ctx.fillStyle = palette.ink;
  ctx.font = `700 64px ${FONT_SERIF}`;
  const headingLine = wrapTextLines(ctx, heading, headerMaxW, 1)[0] ?? heading;
  ctx.fillText(headingLine, M, 200);

  // Short gold accent rule under title
  ctx.fillStyle = palette.gold;
  ctx.fillRect(M, 214, 52, 2.5);

  ctx.fillStyle = palette.ink;
  ctx.font = `500 26px ${FONT_SERIF}`;
  const ownerLine = wrapTextLines(ctx, `持有人  ${ownerName}`, headerMaxW, 1)[0] ?? `持有人  ${ownerName}`;
  ctx.fillText(ownerLine, M, 256);

  ctx.fillStyle = palette.muted;
  ctx.font = `400 16px ${FONT_SANS}`;
  const subLine = wrapTextLines(ctx, subtitle, headerMaxW, 1)[0] ?? subtitle;
  ctx.fillText(subLine, M, 290);

  drawHeaderLaurelCrest(ctx, width - M - 84, 218, folioYear, palette);

  // 6. Tinted Archival Stats Plaque
  ctx.fillStyle = palette.panel;
  ctx.fillRect(M, statsTop, contentW, statsH);
  drawDoubleRule(ctx, M, width - M, statsTop, palette.outerFrame, palette.rule, 3.5);
  drawDoubleRule(ctx, M, width - M, statsBottom, palette.outerFrame, palette.rule, -3.5);

  // Subtle corner ticks inside stats plaque
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.1;
  const tickLen = 10;
  const tickCorners: [number, number, number, number][] = [
    [M + 10, statsTop + 12, 1, 1],
    [width - M - 10, statsTop + 12, -1, 1],
    [M + 10, statsBottom - 12, 1, -1],
    [width - M - 10, statsBottom - 12, -1, -1],
  ];
  for (const [tx, ty, dx, dy] of tickCorners) {
    ctx.beginPath();
    ctx.moveTo(tx + dx * tickLen, ty);
    ctx.lineTo(tx, ty);
    ctx.lineTo(tx, ty + dy * tickLen);
    ctx.stroke();
  }

  // Left total count
  const totalText = String(summary.totalAwards);
  ctx.fillStyle = palette.ink;
  ctx.font = `700 112px ${FONT_SERIF}`;
  ctx.fillText(totalText, M + 28, statsTop + 124);
  const totalTextW = ctx.measureText(totalText).width;

  ctx.fillStyle = palette.gold;
  ctx.fillRect(M + 28, statsTop + 140, 40, 2.5);

  ctx.fillStyle = palette.muted;
  ctx.font = `500 18px ${FONT_SANS}`;
  if (totalTextW <= 155) {
    ctx.fillText('项获奖', M + 28 + totalTextW + 14, statsTop + 118);
  } else {
    ctx.fillText('项获奖', M + 80, statsTop + 147);
  }

  // Right 3 tier columns
  const rightStart = M + 292;
  const colW = (width - M - rightStart) / 3;
  const tierCols: {
    tier: AwardTier;
    val: string;
    label: string;
    sub: string;
  }[] = [
    {
      tier: 1,
      val: String(summary.firstPrizeCount),
      label: '一等奖',
      sub: `国${summary.national_1} · 省${summary.provincial_1} · 校${summary.school_1}`,
    },
    {
      tier: 2,
      val: String(summary.secondPrizeCount),
      label: '二等奖',
      sub: `国${summary.national_2} · 省${summary.provincial_2} · 校${summary.school_2}`,
    },
    {
      tier: 3,
      val: String(summary.thirdPrizeCount),
      label: '三等奖',
      sub: `国${summary.national_3} · 省${summary.provincial_3} · 校${summary.school_3}`,
    },
  ];

  // Vertical hairlines
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const vx = Math.round(rightStart + i * colW) + 0.5;
    ctx.beginPath();
    ctx.moveTo(vx, statsTop + 28);
    ctx.lineTo(vx, statsBottom - 28);
    ctx.stroke();
  }

  tierCols.forEach((col, i) => {
    const cx = rightStart + i * colW + 26;
    const tierColor = palette.tiers[col.tier];

    // Double-ring gold/silver/bronze pip above label
    ctx.fillStyle = tierColor;
    ctx.font = `700 50px ${FONT_SERIF}`;
    ctx.fillText(col.val, cx, statsTop + 82);

    ctx.save();
    ctx.fillStyle = tierColor;
    ctx.beginPath();
    ctx.arc(cx + 6, statsTop + 114, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tierColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx + 6, statsTop + 114, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = palette.ink;
    ctx.font = `500 16px ${FONT_SANS}`;
    ctx.fillText(col.label, cx + 20, statsTop + 120);

    ctx.fillStyle = palette.muted;
    ctx.font = `400 13.5px ${FONT_SANS}`;
    ctx.fillText(col.sub, cx, statsTop + 148);
  });

  // 7. Proportion Bar + Legend with Percentages
  const segItems = (
    [
      { id: 'national' as const, short: '国赛', count: summary.nationalCount },
      { id: 'provincial' as const, short: '省赛', count: summary.provincialCount },
      { id: 'school' as const, short: '校赛', count: summary.schoolCount },
    ] satisfies { id: ManualAwardScope; short: string; count: number }[]
  ).filter((s) => s.count > 0);

  if (segItems.length === 0) {
    ctx.fillStyle = palette.muted;
    ctx.font = `400 15px ${FONT_SANS}`;
    ctx.fillText('暂无获奖记录', M, barY + 16);
  } else {
    const totalCount = segItems.reduce((acc, s) => acc + s.count, 0);
    const segGap = 4;
    const usableW = contentW - segGap * (segItems.length - 1);
    const minSegW = usableW * 0.03;
    const rawW = segItems.map((s) => Math.max(minSegW, (s.count / totalCount) * usableW));
    const rawSum = rawW.reduce((a, b) => a + b, 0);
    const scale = rawSum > usableW ? usableW / rawSum : 1;

    ctx.fillStyle = palette.trackBg;
    drawRoundedRect(ctx, M, barY, contentW, 9, 4.5);
    ctx.fill();

    let sx = M;
    segItems.forEach((seg, idx) => {
      const sw = idx === segItems.length - 1 ? M + contentW - sx : rawW[idx] * scale;
      ctx.fillStyle = palette.scopes[seg.id];
      drawRoundedRect(ctx, sx, barY, sw, 9, 4.5);
      ctx.fill();
      sx += sw + segGap;
    });

    // Legend with counts and percentages
    let lx = M;
    const ly = barY + 36;
    ctx.font = `500 15px ${FONT_SANS}`;
    for (const seg of segItems) {
      ctx.fillStyle = palette.scopes[seg.id];
      ctx.beginPath();
      ctx.arc(lx + 5, ly - 5, 5, 0, Math.PI * 2);
      ctx.fill();

      const pct = Math.round((seg.count / totalCount) * 100);
      const label = `${seg.short} ${seg.count} (${pct}%)`;
      ctx.fillStyle = palette.muted;
      ctx.fillText(label, lx + 17, ly);
      lx += 17 + ctx.measureText(label).width + 26;
    }
  }

  // 8. Decorative List Section Heading
  drawDiamond(ctx, M + 7, listHeaderY - 8, 6, palette.gold);
  ctx.fillStyle = palette.ink;
  ctx.font = `600 24px ${FONT_SERIF}`;
  ctx.fillText('获奖明细', M + 22, listHeaderY);

  ctx.fillStyle = palette.muted;
  ctx.font = `400 14.5px ${FONT_SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText(`共 ${rows.length} 项  ·  ${folioCode}`, width - M, listHeaderY);
  ctx.textAlign = 'left';
  drawHorizontalRule(ctx, M, width - M, rowsStartY, palette.rule);

  // 9. Timeline Rows with Ribboned Medals & Award Cartouches
  const timelineX = M + 128;
  let cursorY = rowsStartY;

  if (measuredRows.length === 0) {
    ctx.fillStyle = palette.muted;
    ctx.font = `400 20px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('暂无符合当前范围的获奖记录', width / 2, cursorY + emptyH / 2 + 6);
    ctx.textAlign = 'left';
    cursorY += emptyH;
  } else {
    // Continuous vertical timeline hairline
    ctx.strokeStyle = palette.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(timelineX, rowsStartY + 16);
    ctx.lineTo(timelineX, rowsStartY + rowsTotalH - 16);
    ctx.stroke();

    measuredRows.forEach((item, idx) => {
      const { row, titleLines, cartoucheW, rowH } = item;
      const rowTop = cursorY;
      const scopeBaselineY = rowTop + 40;
      const titleFirstBaselineY = rowTop + 76;
      const dotY = titleFirstBaselineY - 9;

      // Subtle highlight tint on top featured row
      if (idx === 0) {
        ctx.save();
        ctx.fillStyle = palette.panel;
        ctx.globalAlpha = 0.55;
        drawRoundedRect(ctx, M - 8, rowTop + 8, contentW + 16, rowH - 16, 10);
        ctx.fill();
        ctx.restore();
      }

      // Left column: year + monthDay
      ctx.fillStyle = palette.ink;
      ctx.font = `700 29px ${FONT_SERIF}`;
      ctx.fillText(row.year, M, titleFirstBaselineY);
      if (row.monthDay) {
        ctx.fillStyle = palette.muted;
        ctx.font = `400 14.5px ${FONT_SANS}`;
        ctx.fillText(row.monthDay, M, titleFirstBaselineY + 26);
      }

      // Timeline node circle with crisp outer halo
      ctx.fillStyle = palette.bg;
      ctx.beginPath();
      ctx.arc(timelineX, dotY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.scopes[row.scope];
      ctx.beginPath();
      ctx.arc(timelineX, dotY, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Content: scope micro-label
      ctx.fillStyle = palette.scopes[row.scope];
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillText(row.badge, contentX, scopeBaselineY);
      if (row.userUploaded) {
        const scopeW = ctx.measureText(row.badge).width;
        ctx.fillStyle = palette.muted;
        ctx.font = `400 14px ${FONT_SANS}`;
        ctx.fillText(' · 自行上传', contentX + scopeW + 4, scopeBaselineY);
      }

      // Content: competition title (up to 2 lines)
      ctx.fillStyle = palette.ink;
      ctx.font = `700 27px ${FONT_SERIF}`;
      titleLines.forEach((line, lineIdx) => {
        ctx.fillText(line, contentX, titleFirstBaselineY + lineIdx * 38);
      });

      // Content: meta line
      if (row.meta) {
        const metaY = titleFirstBaselineY + (titleLines.length - 1) * 38 + 31;
        ctx.fillStyle = palette.muted;
        ctx.font = `400 16.5px ${FONT_SANS}`;
        const metaLine = wrapTextLines(ctx, row.meta, rightAreaW, 1)[0] ?? '';
        ctx.fillText(metaLine, contentX, metaY);
      }

      // Right-aligned award cartouche + miniature vector ribboned medal
      const cartoucheX = width - M - cartoucheW;
      const cartoucheH = 44;
      const cartoucheY = dotY - cartoucheH / 2;

      ctx.fillStyle = palette.cartoucheFill;
      drawRoundedRect(ctx, cartoucheX, cartoucheY, cartoucheW, cartoucheH, 9);
      ctx.fill();
      ctx.strokeStyle = palette.cartoucheStroke;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      drawMiniMedalIcon(ctx, cartoucheX + 26, cartoucheY + 21, row.tier, palette);

      ctx.fillStyle = palette.accent;
      ctx.font = `700 22px ${FONT_SERIF}`;
      ctx.textAlign = 'right';
      ctx.fillText(row.awardText, width - M - 16, titleFirstBaselineY - 1);
      ctx.textAlign = 'left';

      cursorY += rowH;

      if (idx < measuredRows.length - 1) {
        drawHorizontalRule(ctx, contentX, width - M, cursorY, palette.rule, true);
      }
    });
  }

  if (overflowCount > 0) {
    ctx.fillStyle = palette.muted;
    ctx.font = `400 15px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `另有 ${overflowCount} 项获奖未在海报中展开，完整记录请见 CompHub 获奖战绩`,
      width / 2,
      cursorY + 34,
    );
    ctx.textAlign = 'left';
  }

  // 10. Footer with letterpress double rule & laurel colophon
  drawDoubleRule(ctx, M, width - M, footerRuleY, palette.outerFrame, palette.rule, 3.5);

  drawFooterLaurelMark(ctx, M + 12, footerRuleY + 55, palette.gold);

  ctx.fillStyle = palette.ink;
  ctx.font = `600 20px ${FONT_SERIF}`;
  ctx.fillText('CompHub 高校竞赛聚合', M + 32, footerRuleY + 62);

  ctx.fillStyle = palette.muted;
  ctx.font = `400 14px ${FONT_SANS}`;
  ctx.fillText(`奖项以官方证书为准 · 个人荣誉存档 · ${folioCode}`, M + 32, footerRuleY + 92);

  // 11. Mandatory bottom-right engraved seal stamp
  if (hasUserUploaded) {
    const stampW = 232;
    const stampH = 84;
    const cx = width - M - 120;
    const cy = footerRuleY + 72;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((-8 * Math.PI) / 180);
    ctx.globalAlpha = 0.92;

    // Outer & inner frames
    ctx.strokeStyle = palette.seal;
    ctx.lineWidth = 2.8;
    drawRoundedRect(ctx, -stampW / 2, -stampH / 2, stampW, stampH, 8);
    ctx.stroke();

    ctx.lineWidth = 1;
    drawRoundedRect(ctx, -stampW / 2 + 6, -stampH / 2 + 6, stampW - 12, stampH - 12, 5);
    ctx.stroke();

    // 4 inner corner micro-dots
    ctx.fillStyle = palette.seal;
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      ctx.beginPath();
      ctx.arc(dx * (stampW / 2 - 14), dy * (stampH / 2 - 14), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle top & bottom micro flourishes
    ctx.font = `500 9.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.72;
    ctx.fillText('—  ✦  —', 0, -25);
    ctx.fillText('—  ✦  —', 0, 26);

    // Bold mandatory stamp text
    ctx.globalAlpha = 0.95;
    ctx.font = `700 26px ${FONT_SERIF}`;
    ctx.fillText('用户自己上传', 0, 1);
    ctx.restore();
  } else {
    ctx.fillStyle = palette.muted;
    ctx.font = `400 15px ${FONT_SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText('历史导入记录 · 已脱敏', width - M, footerRuleY + 70);
    ctx.textAlign = 'left';
  }

  return canvas.toDataURL('image/png');
}
