import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseProvincialPage, queryYears } from '../provincialFetcher';

const FIXTURE_PATH = resolve(__dirname, '../../../../pipeline/tests/fixtures/provincial-query-ongoing.json');
const PROVINCIAL_JSON = readFileSync(FIXTURE_PATH, 'utf8');

describe('provincialFetcher', () => {
  it('computes query year window symmetrically with Python source', () => {
    expect(queryYears('2026-01-15')).toEqual([2025, 2026]);
    expect(queryYears('2026-06-15')).toEqual([2026]);
    expect(queryYears('2026-11-30')).toEqual([2026, 2027]);
  });

  it('parses the real provincial fixture identically to Python pipeline', () => {
    const { rows, total } = parseProvincialPage(PROVINCIAL_JSON, '2026-11-10', 1, 2026);
    expect(total).toBe(90);
    expect(rows).toHaveLength(3);

    expect(rows[0]).toMatchObject({
      id: 'provincial:178860d2256a6b34d3f2b4b5b9a9b2bd',
      title: '2026年第一届辽宁省大学生外语综合技能创新挑战赛',
      status: 'ongoing',
      startDate: '2026-11-08',
      endDate: '2026-11-14',
      year: 2026,
    });
    expect(rows[1]).toMatchObject({
      id: 'provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1',
      status: 'ended',
    });
  });

  it('rejects malformed or failed responses', () => {
    expect(() => parseProvincialPage('{"success":false}', '2026-11-10')).toThrow();
    expect(() =>
      parseProvincialPage('{"success":true,"code":200,"result":{"records":[],"total":-1}}', '2026-11-10'),
    ).toThrow();
  });
});
