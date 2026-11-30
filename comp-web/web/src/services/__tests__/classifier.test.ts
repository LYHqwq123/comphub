import { describe, expect, it } from 'vitest';
import { MOCK_CATALOG } from '../../mock/sampleData';
import { classifyCompetition } from '../classifier';

describe('classifier', () => {
  it('matches national whitelist catalog items and avoids generic alias collision', () => {
    const res = classifyCompetition(
      {
        title: '2026年辽宁省两岸新锐设计竞赛“华灿奖”',
        sourceCategory: 'provincial',
        organizer: '辽宁省教育厅',
      },
      MOCK_CATALOG.items,
    );
    expect(res.inNationalWhitelist).toBe(true);
    expect(res.catalogId).toBe('huacan');
    expect(res.tier).toBe('national_b_ref');
    expect(res.categories).toContain('design_art');

    const genericCheck = classifyCompetition(
      {
        title: '2026年华为杯研究生数学建模竞赛',
        sourceCategory: 'provincial',
        organizer: null,
      },
      MOCK_CATALOG.items,
    );
    expect(genericCheck.inNationalWhitelist).toBe(false);
    expect(genericCheck.tier).toBe('provincial');
    expect(genericCheck.categories).toContain('math_modeling');
  });
});
