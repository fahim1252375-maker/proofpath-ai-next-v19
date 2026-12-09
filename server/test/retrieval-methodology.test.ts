import { describe, expect, it } from 'vitest';
import { evaluateSeparatedRetrieval, retrieveLexical } from '../src/modules/data-lifecycle/retrieval.js';

const records = [
  { candidate_id: 'alpha', official_name: 'Alpha University', primary_source_url: 'https://alpha.example', primary_snapshot_sha256: 'a'.repeat(64) },
  { candidate_id: 'beta', official_name: 'Beta University', primary_source_url: 'https://beta.example', primary_snapshot_sha256: 'not-a-sha' },
];

describe('separated retrieval methodology', () => {
  it('does not let no-answer abstentions inflate answerable metrics', () => {
    const result = evaluateSeparatedRetrieval(records, [
      { id: 'a', query: 'Alpha', expectedRecordIds: ['alpha'] },
      { id: 'n', query: 'nothing known', expectedRecordIds: [] },
    ], retrieveLexical, { limit: 5 });
    expect(result.answerableQueryCount).toBe(1);
    expect(result.noAnswerQueryCount).toBe(1);
    expect(result.answerable.hitRateAt5).toBe(1);
    expect(result.noAnswer.correctAbstentionRate).toBe(1);
  });

  it('uses k as the precision denominator', () => {
    const result = evaluateSeparatedRetrieval(records, [{ id: 'a', query: 'Alpha', expectedRecordIds: ['alpha'] }], retrieveLexical, { limit: 5 });
    expect(result.answerable.precisionAt5).toBe(0.2);
    expect(result.answerable.precisionDefinition).toContain('divided by k=5');
  });

  it('reports citation syntax checks without claiming byte integrity or semantics', () => {
    const result = evaluateSeparatedRetrieval(records, [{ id: 'a', query: 'Alpha', expectedRecordIds: ['alpha'] }], retrieveLexical, { limit: 5 });
    expect(result.citations.citationIdValidityRate).toBe(1);
    expect(result.citations.sha256SyntaxValidityRate).toBe(1);
    expect(result.citations.sha256IntegrityRecomputed).toBe('NOT_RUN');
    expect(result.citations.claimToSourceSupport).toBe('NOT_RUN');
  });
});
