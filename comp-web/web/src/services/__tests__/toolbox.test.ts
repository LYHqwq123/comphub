import { describe, expect, it } from 'vitest';
import type { TeamProfile } from '../../types/contract';
import { buildUserBackupPayload, parseUserBackupPayload } from '../../hooks/useLocalState';
import { DEFAULT_AI_CONFIG } from '../aiSummarizer';
import { DEFAULT_REMINDER_CONFIG } from '../notificationService';
import { recoverStoredUserState } from '../userStateValidation';
import { processSignaturePixels } from '../../utils/signatureProcessor';
import { formatTeamCopyText } from '../../utils/teamTemplates';

const SAMPLE_TEAM: TeamProfile = {
  id: 'team_1',
  teamName: '辽东数模先锋队',
  school: '辽东学院',
  college: '信息工程学院',
  advisorName: '王老师',
  advisorTitle: '副教授',
  advisorPhone: '13800138000',
  advisorEmail: 'wang@example.edu.cn',
  members: [
    {
      id: 'm1',
      role: '队长',
      name: '张三',
      studentId: '20230001',
      majorClass: '软件2301',
      phone: '13900001111',
      email: 'zs@example.com',
    },
    {
      id: 'm2',
      role: '算法',
      name: '李四\t核心',
      studentId: '20230002',
      majorClass: '计科2302\n一班',
      phone: '13900002222',
      email: 'ls@example.com',
    },
  ],
  note: '备战国赛',
  createdAt: '2026-12-01T10:00:00+08:00',
  updatedAt: '2026-12-01T10:00:00+08:00',
};

describe('toolbox utilities and persistence', () => {
  it('formats team profiles across all four copy templates and sanitizes TSV', () => {
    const reg = formatTeamCopyText(SAMPLE_TEAM, 'registration');
    expect(reg).toContain('队名：辽东数模先锋队');
    expect(reg).toContain('单位：辽东学院 · 信息工程学院');
    expect(reg).toContain('指导教师：王老师（副教授）');
    expect(reg).toContain('1. [队长] 张三 / 学号 20230001 / 软件2301');

    const compact = formatTeamCopyText(SAMPLE_TEAM, 'compact');
    expect(compact).toContain('【辽东数模先锋队】张三(20230001·队长)');
    expect(compact).toContain('指导教师：王老师');

    const tsv = formatTeamCopyText(SAMPLE_TEAM, 'tsv');
    const tsvLines = tsv.split('\n');
    expect(tsvLines).toHaveLength(3);
    expect(tsvLines[0]).toBe('角色\t姓名\t学号\t专业班级\t手机号\t邮箱');
    // Embedded tab/newline inside member 2 fields should be collapsed to spaces, keeping 6 columns.
    expect(tsvLines[2]?.split('\t')).toHaveLength(6);
    expect(tsvLines[2]).toContain('李四 核心');
    expect(tsvLines[2]).toContain('计科2302 一班');

    const md = formatTeamCopyText(SAMPLE_TEAM, 'markdown');
    expect(md).toContain('### 辽东数模先锋队');
    expect(md).toContain('| 队长 | 张三 | 20230001 | 软件2301 | 13900001111 | zs@example.com |');
  });

  it('removes uneven shaded paper background, recolors ink, and crops tightly', () => {
    const w = 120;
    const h = 80;
    const rgba = new Uint8ClampedArray(w * h * 4);

    // Paint uneven paper gradient from 240 (top-left) down to 180 (bottom-right)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const bg = Math.round(240 - (x / w) * 35 - (y / h) * 25);
        const p = (y * w + x) * 4;
        rgba[p] = bg;
        rgba[p + 1] = bg;
        rgba[p + 2] = bg;
        rgba[p + 3] = 255;
      }
    }

    // Draw a dark ink cross centered at (60, 40) from x=40..80, y=30..50
    for (let y = 38; y <= 42; y++) {
      for (let x = 40; x <= 80; x++) {
        const p = (y * w + x) * 4;
        rgba[p] = 25;
        rgba[p + 1] = 30;
        rgba[p + 2] = 35;
      }
    }
    for (let y = 30; y <= 50; y++) {
      for (let x = 58; x <= 62; x++) {
        const p = (y * w + x) * 4;
        rgba[p] = 25;
        rgba[p + 1] = 30;
        rgba[p + 2] = 35;
      }
    }

    const res = processSignaturePixels(rgba, w, h, {
      threshold: 34,
      contrast: 1.8,
      bolden: false,
      inkColor: 'red',
      autoCrop: true,
      padding: 6,
    });

    expect(res.hasInk).toBe(true);
    // Cropped box: x in [40..80] => 41 + 12 = 53; y in [30..50] => 21 + 12 = 33
    expect(res.width).toBe(53);
    expect(res.height).toBe(33);

    // Top-left corner (padding area) must be transparent paper
    expect(res.data[3]).toBe(0);

    // Center pixel of cropped cross (x=26, y=16) must be opaque red ink (185, 28, 28)
    const centerIdx = (16 * res.width + 26) * 4;
    expect(res.data[centerIdx]).toBe(185);
    expect(res.data[centerIdx + 1]).toBe(28);
    expect(res.data[centerIdx + 2]).toBe(28);
    expect(res.data[centerIdx + 3]).toBeGreaterThanOrEqual(220);
  });

  it('round-trips teamProfiles in backups and recovers valid local records', () => {
    const payload = buildUserBackupPayload({
      favoriteList: [],
      participation: {},
      bookmarks: [],
      focusCategories: [],
      applyFocusOnStart: false,
      reminderConfig: DEFAULT_REMINDER_CONFIG,
      remoteConfig: { primaryBaseUrl: 'https://lyhqwq123.github.io/comphub/data', mirrorBaseUrl: '' },
      aiConfig: DEFAULT_AI_CONFIG,
      includeApiKey: false,
      teamProfiles: [SAMPLE_TEAM],
    });

    const restored = parseUserBackupPayload(JSON.stringify(payload));
    expect(restored.teamProfiles).toHaveLength(1);
    expect(restored.teamProfiles?.[0]?.teamName).toBe('辽东数模先锋队');
    expect(restored.teamProfiles?.[0]?.members).toHaveLength(2);

    const recovered = recoverStoredUserState<TeamProfile[]>(
      'comphub:team-profiles:v1',
      [
        SAMPLE_TEAM,
        { id: '', teamName: '' },
      ],
      [],
    );
    expect(recovered).toHaveLength(1);
    expect(recovered[0]?.id).toBe('team_1');
  });
});
