import type { ManualAwardEntry, ProvincialAwardRecord } from '../types/contract';
import {
  getManualAwardDisplayLabel,
  summarizeHonors,
  type HonorShareScope,
} from '../services/provincialAwardSync';
import { sanitizeDesensitizedText } from './privacy';

export interface HonorPosterOptions {
  scope: HonorShareScope;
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

function buildPosterRows(options: HonorPosterOptions): {
  rows: PosterRow[];
  hasUserUploaded: boolean;
  heading: string;
  subtitle: string;
} {
  const { scope, provincialRecords, manualAwards, singleProvincial, singleManual } = options;

  if (scope === 'single' && singleProvincial) {
    return {
      heading: '省赛获奖战绩卡',
      subtitle: '辽宁省大学生创新创业管理共享平台 · 已脱敏',
      hasUserUploaded: false,
      rows: [
        {
          badge: '省赛官方同步',
          badgeColor: '#10B981',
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
    const isNat = singleManual.scope === 'national';
    return {
      heading: isNat ? '国赛获奖战绩卡' : '校赛获奖战绩卡',
      subtitle: isNat ? '国家级竞赛个人荣誉记录' : '校级竞赛个人荣誉记录',
      hasUserUploaded: true,
      rows: [
        {
          badge: isNat ? '国赛 · 用户自己上传' : '校赛 · 用户自己上传',
          badgeColor: isNat ? '#F59E0B' : '#34D399',
          title: singleManual.competitionTitle,
          sub: [singleManual.projectName, singleManual.teamRole].filter(Boolean).join(' · ') || '个人参赛记录',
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
        badgeColor: '#F59E0B',
        title: m.competitionTitle,
        sub: [m.projectName, m.teamRole].filter(Boolean).join(' · ') || '国家级竞赛记录',
        awardText: getManualAwardDisplayLabel(m),
        dateText: m.awardDate || (m.year ? `${m.year}年` : ''),
        userUploaded: true,
      });
    }
  }
  if (scope === 'all' || scope === 'provincial') {
    for (const p of provincialRecords.filter((x) => x.isAwarded)) {
      rows.push({
        badge: '省赛官方同步',
        badgeColor: '#10B981',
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
  }
  if (scope === 'all' || scope === 'school') {
    for (const m of manualAwards.filter((x) => x.scope === 'school')) {
      rows.push({
        badge: '校赛 · 用户自己上传',
        badgeColor: '#34D399',
        title: m.competitionTitle,
        sub: [m.projectName, m.teamRole].filter(Boolean).join(' · ') || '校级竞赛记录',
        awardText: getManualAwardDisplayLabel(m),
        dateText: m.awardDate || (m.year ? `${m.year}年` : ''),
        userUploaded: true,
      });
    }
  }

  const titleMap: Record<HonorShareScope, string> = {
    all: '学科竞赛荣誉战绩墙',
    national: '国赛获奖战绩卡',
    provincial: '省赛官方战绩卡',
    school: '校赛获奖战绩卡',
    single: '竞赛获奖战绩卡',
  };

  return {
    heading: titleMap[scope],
    subtitle: 'CompHub 个人竞赛荣誉档案 · 隐私已脱敏',
    hasUserUploaded: rows.some((r) => r.userUploaded),
    rows,
  };
}

export function renderHonorPosterDataUrl(options: HonorPosterOptions): string {
  const { rows, hasUserUploaded, heading, subtitle } = buildPosterRows(options);
  const displayRows = rows.slice(0, 12);
  const overflowCount = Math.max(0, rows.length - displayRows.length);
  const ownerName = sanitizeDesensitizedText(options.displayName) || '竞赛选手（已脱敏）';
  const summary = summarizeHonors(options.provincialRecords, options.manualAwards);

  const width = 960;
  const headerH = 290;
  const rowH = 128;
  const rowGap = 16;
  const emptyH = 180;
  const overflowH = overflowCount > 0 ? 48 : 0;
  const footerH = 110;
  const bodyH = displayRows.length > 0 ? displayRows.length * (rowH + rowGap) - rowGap : emptyH;
  const height = headerH + bodyH + overflowH + footerH + 40;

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
  bgGrad.addColorStop(0, '#071B14');
  bgGrad.addColorStop(0.5, '#0C261D');
  bgGrad.addColorStop(1, '#071410');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative glow orbs
  const orb1 = ctx.createRadialGradient(width - 120, 90, 10, width - 120, 90, 280);
  orb1.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
  orb1.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, width, 400);

  const orb2 = ctx.createRadialGradient(140, 220, 10, 140, 220, 300);
  orb2.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
  orb2.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, width, 480);

  // Outer card frame border
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.22)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 20, 20, width - 40, height - 40, 28);
  ctx.stroke();

  // Top Pill & Date
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  drawRoundedRect(ctx, 48, 48, 220, 34, 17);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#FCD34D';
  ctx.font = `600 16px ${fontSans}`;
  ctx.fillText('COMPHUB · 荣誉档案', 68, 71);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = `500 16px ${fontSans}`;
  ctx.textAlign = 'right';
  ctx.fillText(`生成于 ${options.todayIso}`, width - 52, 71);
  ctx.textAlign = 'left';

  // Main Heading & Owner
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 38px ${fontSans}`;
  ctx.fillText(heading, 48, 128);

  ctx.fillStyle = '#A7F3D0';
  ctx.font = `500 19px ${fontSans}`;
  ctx.fillText(`${ownerName}  |  ${subtitle}`, 48, 162);

  // 4 Stat KPI Pills
  const stats = [
    { label: '累计获奖', val: String(summary.totalAwards), accent: '#FBBF24' },
    { label: '国赛 (自填)', val: String(summary.nationalCount), accent: '#F59E0B' },
    { label: '省赛 (官方)', val: String(summary.provincialCount), accent: '#34D399' },
    { label: '校赛 (自填)', val: String(summary.schoolCount), accent: '#6EE7B7' },
  ];
  const statW = (width - 96 - 36) / 4;
  stats.forEach((st, idx) => {
    const sx = 48 + idx * (statW + 12);
    const sy = 190;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    drawRoundedRect(ctx, sx, sy, statW, 76, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#9CA3AF';
    ctx.font = `500 15px ${fontSans}`;
    ctx.fillText(st.label, sx + 16, sy + 27);

    ctx.fillStyle = st.accent;
    ctx.font = `700 28px ${fontSans}`;
    ctx.fillText(st.val, sx + 16, sy + 60);
  });

  // Rows
  let cursorY = headerH;
  if (displayRows.length === 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    drawRoundedRect(ctx, 48, cursorY, width - 96, emptyH, 20);
    ctx.fill();
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `500 20px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText('暂无符合当前范围的获奖记录', width / 2, cursorY + emptyH / 2 + 6);
    ctx.textAlign = 'left';
    cursorY += emptyH;
  } else {
    displayRows.forEach((row) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
      drawRoundedRect(ctx, 48, cursorY, width - 96, rowH, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Left accent bar
      ctx.fillStyle = row.badgeColor;
      drawRoundedRect(ctx, 48, cursorY + 18, 6, rowH - 36, 3);
      ctx.fill();

      // Top badge
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      const badgeW = Math.max(120, ctx.measureText(row.badge).width + 26);
      drawRoundedRect(ctx, 72, cursorY + 14, badgeW, 26, 8);
      ctx.fill();
      ctx.fillStyle = row.badgeColor;
      ctx.font = `600 13px ${fontSans}`;
      ctx.fillText(row.badge, 84, cursorY + 32);

      // Right-aligned award level pill
      ctx.font = `700 20px ${fontSans}`;
      const awardW = Math.max(98, ctx.measureText(row.awardText).width + 30);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
      drawRoundedRect(ctx, width - 68 - awardW, cursorY + 16, awardW, 38, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#FCD34D';
      ctx.textAlign = 'center';
      ctx.fillText(row.awardText, width - 68 - awardW / 2, cursorY + 42);
      ctx.textAlign = 'left';

      // Competition title
      ctx.fillStyle = '#F9FAFB';
      ctx.font = `700 21px ${fontSans}`;
      const titleLines = wrapTextLines(ctx, row.title, width - 190 - awardW, 1);
      ctx.fillText(titleLines[0] ?? row.title, 72, cursorY + 72);

      // Project & Date line
      ctx.fillStyle = '#9CA3AF';
      ctx.font = `400 16px ${fontSans}`;
      const subText = [row.sub, row.dateText].filter(Boolean).join('  ·  ');
      const subLines = wrapTextLines(ctx, subText, width - 140, 1);
      ctx.fillText(subLines[0] ?? '', 72, cursorY + 104);

      cursorY += rowH + rowGap;
    });
    cursorY -= rowGap;
  }

  if (overflowCount > 0) {
    cursorY += 20;
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `500 16px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText(`另有 ${overflowCount} 项获奖未在海报中展开，完整记录请见 App 荣誉墙`, width / 2, cursorY + 16);
    ctx.textAlign = 'left';
    cursorY += 28;
  }

  // Footer
  const footerY = height - 72;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(48, footerY - 18);
  ctx.lineTo(width - 48, footerY - 18);
  ctx.stroke();

  ctx.fillStyle = '#6EE7B7';
  ctx.font = `600 16px ${fontSans}`;
  ctx.fillText('CompHub 高校竞赛聚合 · 个人战绩卡', 48, footerY + 14);

  // Mandatory bottom-right badge
  if (hasUserUploaded) {
    const tagText = '用户自己上传';
    ctx.font = `700 17px ${fontSans}`;
    const tagW = ctx.measureText(tagText).width + 36;
    const tagX = width - 48 - tagW;
    const tagY = footerY - 8;

    ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
    drawRoundedRect(ctx, tagX, tagY, tagW, 34, 10);
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'center';
    ctx.fillText(tagText, tagX + tagW / 2, tagY + 23);
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `500 15px ${fontSans}`;
    ctx.textAlign = 'right';
    ctx.fillText('辽宁省大创平台同步 · 隐私已脱敏', width - 48, footerY + 14);
    ctx.textAlign = 'left';
  }

  return canvas.toDataURL('image/png');
}
