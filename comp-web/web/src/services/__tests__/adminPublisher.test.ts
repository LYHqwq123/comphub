import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdminSyncConfig, CompetitionItem } from '../../types/contract';
import {
  buildPublicProvincialSnapshot,
  pushProvincialSnapshotToGitHub,
} from '../adminPublisher';
import { utf8ToBase64 } from '../nativeBridge';

function makeComps(): CompetitionItem[] {
  return [
    {
      id: 'school:956',
      title: '第十八届蓝桥杯校赛',
      url: 'https://sc.liaodongu.edu.cn/comp/front/comp/info?id=956',
      sourceId: 'liaodong_school',
      sourceName: '辽东学院校赛',
      sourceCategory: 'school',
      organizer: '辽东学院',
      year: 2026,
      status: 'ongoing',
      registrationDeadline: null,
      registrationDeadlineRaw: null,
      startDate: '2026-10-28',
      endDate: '2026-12-17',
      scheduleText: null,
      categories: ['software_algo'],
      tier: 'national_b_ref',
      inNationalWhitelist: true,
      catalogId: 'lanqiao',
      firstSeenAt: '2026-11-01T08:00:00+08:00',
    },
    {
      id: 'provincial:abc123',
      title: '2026年辽宁省大学生计算机设计大赛',
      url: 'https://cxcy.upln.cn/match/details?comId=abc123',
      sourceId: 'liaoning_provincial',
      sourceName: '辽宁省大创竞赛平台',
      sourceCategory: 'provincial',
      organizer: '辽宁省教育厅',
      year: 2026,
      status: 'ongoing',
      registrationDeadline: null,
      registrationDeadlineRaw: null,
      startDate: '2026-11-01',
      endDate: '2026-12-20',
      scheduleText: '比赛时间：2026-11-01 至 2026-12-20',
      categories: ['software_algo'],
      tier: 'national_b_ref',
      inNationalWhitelist: true,
      catalogId: 'jsjds',
      firstSeenAt: '2026-11-01T08:00:00+08:00',
    },
  ];
}

const TEST_CFG: AdminSyncConfig = {
  repo: 'LYHqwq123/comphub',
  branch: 'main',
  githubToken: 'ghp_test_token_do_not_leak',
  apiBaseUrl: 'https://api.github.com',
  lastPushedAt: null,
  lastPushedCount: 0,
  lastCommitUrl: null,
  lastContentHash: null,
};

describe('adminPublisher provincial snapshot & GitHub push', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('whitelists strictly public provincial fields and excludes school/PII data', () => {
    const snap = buildPublicProvincialSnapshot(makeComps(), '2026-12-01T10:00:00+08:00');
    expect(snap.count).toBe(1);
    expect(snap.competitions[0].id).toBe('provincial:abc123');
    expect('firstSeenAt' in snap.competitions[0]).toBe(false);
    expect('categories' in snap.competitions[0]).toBe(false);
    expect(snap.contentHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('skips PUT when remote contentHash matches, and pushes UTF-8 JSON when changed', async () => {
    const snap = buildPublicProvincialSnapshot(makeComps(), '2026-12-01T10:00:00+08:00');
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET') {
        return new Response(
          JSON.stringify({
            sha: 'old-sha-1',
            content: utf8ToBase64(JSON.stringify(snap)),
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ commit: { html_url: 'https://github.com/LYHqwq123/comphub/commit/123' } }),
        { status: 200 },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const skipped = await pushProvincialSnapshotToGitHub(TEST_CFG, makeComps());
    expect(skipped.skippedUnchanged).toBe(true);
    expect(skipped.pushed).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const forced = await pushProvincialSnapshotToGitHub(TEST_CFG, makeComps(), { force: true });
    expect(forced.pushed).toBe(true);
    expect(forced.skippedUnchanged).toBe(false);
    expect(forced.commitUrl).toBe('https://github.com/LYHqwq123/comphub/commit/123');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
