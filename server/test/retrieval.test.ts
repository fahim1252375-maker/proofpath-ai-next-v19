import { describe, expect, it } from 'vitest';
import { evaluateRetrieval, retrieveLexical, tokenize } from '../src/modules/data-lifecycle/retrieval.js';
describe('offline lexical retrieval evaluator', () => {
  const records = [{ candidate_id: 'ubc', official_name: 'University of British Columbia', title: 'Computer Science', country_code: 'CA' }, { candidate_id: 'gks', official_name: 'GKS Scholarship', title: 'Korea', country_code: 'KR' }];
  it('normalizes Unicode tokens', () => expect(tokenize('Türkiye — Scholarship')).toEqual(['türkiye', 'scholarship']));
  it('ranks exact identifiers and matching terms', () => expect(retrieveLexical(records, 'ubc computer science')[0].record.candidate_id).toBe('ubc'));
  it('returns measured evaluation metrics', () => { const result = evaluateRetrieval(records, [{ id: 'q', query: 'gks Korea', expectedRecordIds: ['gks'] }]); expect(result.hitRate).toBe(1); });
});
