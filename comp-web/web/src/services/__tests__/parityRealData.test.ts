import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CatalogDocument, CompetitionsDocument } from '../../types/contract';
import { classifyCompetition } from '../classifier';
import { matchDualCompetitions } from '../dualMatcher';

const PUBLIC_DATA = resolve(__dirname, '../../../public/data');
const competitionsDoc = JSON.parse(
  readFileSync(resolve(PUBLIC_DATA, 'competitions.json'), 'utf8'),
) as CompetitionsDocument;
const catalogDoc = JSON.parse(
  readFileSync(resolve(PUBLIC_DATA, 'catalog.json'), 'utf8'),
) as CatalogDocument;

describe('TypeScript vs Python full-dataset parity', () => {
  it('reproduces all dual matches from real public/data/competitions.json', () => {
    const computed = matchDualCompetitions(competitionsDoc.competitions);
    expect(computed.map((m) => m.id)).toEqual(competitionsDoc.dualMatches.map((m) => m.id));
    for (let i = 0; i < computed.length; i++) {
      expect(computed[i].score).toBeCloseTo(competitionsDoc.dualMatches[i].score, 9);
    }
  });

  it('reproduces classification for all 394 real competitions', () => {
    for (const comp of competitionsDoc.competitions) {
      const res = classifyCompetition(
        {
          title: comp.title,
          sourceCategory: comp.sourceCategory,
          organizer: comp.organizer,
        },
        catalogDoc.items,
      );
      expect(res.catalogId, comp.id).toBe(comp.catalogId);
      expect(res.inNationalWhitelist, comp.id).toBe(comp.inNationalWhitelist);
      expect(res.tier, comp.id).toBe(comp.tier);
      expect(res.categories, comp.id).toEqual(comp.categories);
    }
  });
});
