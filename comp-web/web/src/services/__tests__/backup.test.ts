import { describe, expect, it } from 'vitest';
import { buildUserBackupPayload, parseUserBackupPayload } from '../../hooks/useLocalState';
import { DEFAULT_AI_CONFIG } from '../aiSummarizer';
import { DEFAULT_REMINDER_CONFIG } from '../notificationService';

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
});
