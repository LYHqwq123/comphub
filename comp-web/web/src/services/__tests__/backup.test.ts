import { describe, expect, it } from 'vitest';
import type { ManualAwardEntry } from '../../types/contract';
import { buildUserBackupPayload, parseUserBackupPayload } from '../../hooks/useLocalState';
import { DEFAULT_AI_CONFIG } from '../aiSummarizer';
import { DEFAULT_REMINDER_CONFIG } from '../notificationService';
import { selectReleaseApkAsset } from '../updateChecker';
import { recoverStoredUserState } from '../userStateValidation';

describe('user backup serialization', () => {
  it('strips API key by default and round-trips user state', () => {
    const payload = buildUserBackupPayload({
      favoriteList: ['school:1008'],
      participation: {
        'school:1008': {
          stage: 'preparing',
          schoolRegistered: true,
          provincialRegistered: false,
          note: '队长张三',
          updatedAt: '2026-11-30T22:00:00+08:00',
        },
      },
      bookmarks: [
        {
          id: 'bm_1',
          name: '院赛通知',
          url: '',
          category: 'software_algo',
          registrationDeadline: '2026-12-10',
          createdAt: '2026-11-30T10:00:00.000Z',
        },
      ],
      focusCategories: ['software_algo', 'math_modeling'],
      applyFocusOnStart: true,
      reminderConfig: DEFAULT_REMINDER_CONFIG,
      remoteConfig: { primaryBaseUrl: 'https://lyhqwq123.github.io/comphub/data', mirrorBaseUrl: '' },
      aiConfig: { ...DEFAULT_AI_CONFIG, apiKey: 'secret-key-123' },
      includeApiKey: false,
    });

    expect(payload.aiConfig?.apiKey).toBe('');
    const restored = parseUserBackupPayload(JSON.stringify(payload));
    expect(restored.favoriteIds).toEqual(['school:1008']);
    expect(restored.participation['school:1008']?.note).toBe('队长张三');
    expect(restored.focusCategories).toEqual(['software_algo', 'math_modeling']);
    expect(restored.bookmarks[0]?.registrationDeadline).toBe('2026-12-10');
  });

  it('round-trips manual provincial awards and legacy provincial store in backups', () => {
    const payload = buildUserBackupPayload({
      favoriteList: ['school:1008'],
      participation: {},
      bookmarks: [],
      focusCategories: [],
      applyFocusOnStart: false,
      reminderConfig: DEFAULT_REMINDER_CONFIG,
      remoteConfig: { primaryBaseUrl: 'https://lyhqwq123.github.io/comphub/data', mirrorBaseUrl: '' },
      aiConfig: DEFAULT_AI_CONFIG,
      includeApiKey: false,
      manualAwards: [
        {
          id: 'manual_prov_1',
          legacyProvincialRecordId: 'c1:i1',
          scope: 'provincial',
          competitionTitle: '2026年辽宁省大学生数学建模竞赛',
          projectName: '电网优化',
          awardLevel: 'provincial_1',
          awardLevelText: '',
          awardDate: '2026-10-20',
          year: 2026,
          teamRole: '队长',
          advisorMasked: '王*',
          note: '由历史省赛记录转入',
          linkedCompetitionId: 'provincial:c1',
          userUploaded: true,
          createdAt: '2026-12-01T10:00:00+08:00',
          updatedAt: '2026-12-01T10:00:00+08:00',
        },
      ],
      provincialAwardStore: {
        syncedAt: '2026-11-28T08:00:00+08:00',
        accountLabel: '王* (23****08)',
        yearsScanned: [2026],
        records: [
          {
            id: 'c2:i2',
            competitionId: 'c2',
            itemId: 'i2',
            year: 2026,
            competitionName: '2026年辽宁省大学生物理实验竞赛',
            projectName: '力学装置',
            trackName: null,
            awardLevelName: '二等奖',
            awardLevel: 'provincial_2',
            isAwarded: true,
            statusCode: 'CERTIFICATE_PENDING',
            statusText: '已获奖（二等奖）',
            awardDate: '2026-11-10',
            certificateNoMasked: 'LN****123',
            competitionStatus: '已公示',
            canDownload: false,
            sourceKind: 'match',
            syncedAt: '2026-11-28T08:00:00+08:00',
          },
        ],
      },
    });

    const restored = parseUserBackupPayload(JSON.stringify(payload));
    expect(restored.manualAwards).toHaveLength(1);
    expect(restored.manualAwards?.[0]).toMatchObject({
      id: 'manual_prov_1',
      scope: 'provincial',
      legacyProvincialRecordId: 'c1:i1',
      awardLevel: 'provincial_1',
    });
    expect(restored.provincialAwardStore?.records).toHaveLength(1);
    expect(restored.provincialAwardStore?.records[0]?.id).toBe('c2:i2');
  });

  it('rejects invalid backup fields without leaking values and recovers valid local manual awards', () => {
    expect(() =>
      parseUserBackupPayload(
        JSON.stringify({
          favoriteIds: ['school:1'],
          bookmarks: [],
          remoteSourceConfig: { primaryBaseUrl: 'javascript:alert(1)', mirrorBaseUrl: '' },
        }),
      ),
    ).toThrow(/remoteSourceConfig\.primaryBaseUrl/);

    expect(() =>
      parseUserBackupPayload(
        JSON.stringify({
          favoriteIds: ['school:1'],
          bookmarks: [
            {
              id: 'dup',
              name: 'A',
              url: '',
              category: 'other',
              registrationDeadline: null,
              startDate: null,
              endDate: null,
              createdAt: '2026-11-30T10:00:00.000Z',
            },
            {
              id: 'dup',
              name: 'B',
              url: '',
              category: 'other',
              registrationDeadline: null,
              startDate: null,
              endDate: null,
              createdAt: '2026-11-30T10:00:00.000Z',
            },
          ],
        }),
      ),
    ).toThrow(/bookmarks/);

    const recovered = recoverStoredUserState<ManualAwardEntry[]>('comphub:manual-awards:v1', [
      {
        id: 'ok_1',
        scope: 'provincial',
        competitionTitle: '省赛测试',
        projectName: '',
        awardLevel: 'provincial_2',
        awardLevelText: '',
        awardDate: '2026-10-01',
        year: 2026,
        teamRole: '',
        advisorMasked: '',
        note: '',
        linkedCompetitionId: null,
        userUploaded: true,
        createdAt: '2026-12-01T10:00:00+08:00',
        updatedAt: '2026-12-01T10:00:00+08:00',
      },
      {
        id: '',
        scope: 'invalid_scope',
      },
    ], []);
    expect(recovered).toHaveLength(1);
    expect(recovered[0]?.id).toBe('ok_1');
  });

  it('selects release APK assets and skips debug APKs in update checker', () => {
    expect(
      selectReleaseApkAsset([
        { name: 'CompHub-v1.2.3-debug.apk', browser_download_url: 'https://example.com/debug.apk' },
        { name: 'CompHub-v1.2.3-release.apk', browser_download_url: 'https://example.com/release.apk' },
      ])?.name,
    ).toBe('CompHub-v1.2.3-release.apk');

    expect(
      selectReleaseApkAsset([
        { name: 'CompHub-v1.2.3-debug.apk', browser_download_url: 'https://example.com/debug.apk' },
        { name: 'app-debug.apk', browser_download_url: 'https://example.com/app-debug.apk' },
      ]),
    ).toBeUndefined();

    expect(
      selectReleaseApkAsset([
        { name: 'CompHub-v1.2.3.apk', browser_download_url: 'https://example.com/generic.apk' },
      ])?.name,
    ).toBe('CompHub-v1.2.3.apk');
  });
});
