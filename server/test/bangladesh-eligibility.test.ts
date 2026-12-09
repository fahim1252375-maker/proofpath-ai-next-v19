import { describe, expect, it } from 'vitest';
import { evaluateEligibility, type EligibilityRule } from '../src/modules/intelligence/eligibility.js';

const source = { sourceId: 'synthetic-source-1', sourceSha256: 'a'.repeat(64), checkedAt: '2026-12-07T00:00:00.000Z', verificationStatus: 'officially_verified' };

describe('Bangladesh eligibility intelligence', () => {
  it('supports a sourced HSC route without inventing a grade conversion', () => {
    const rules: EligibilityRule[] = [{ ...source, ruleType: 'citizenship', operator: 'one_of', valueState: 'known', value: ['BD'] }, { ...source, ruleType: 'qualification', operator: 'one_of', valueState: 'known', value: ['hsc'] }];
    const result = evaluateEligibility({ nationalityCode: 'BD', qualificationType: 'hsc' }, rules);
    expect(result.result).toBe('eligible');
    expect(result.checks.every(check => check.status === 'pass')).toBe(true);
  });

  it('returns conditional when English evidence is missing', () => {
    const result = evaluateEligibility({ nationalityCode: 'BD', qualificationType: 'hsc' }, [{ ...source, ruleType: 'language', operator: 'at_least', valueState: 'known', value: { test: 'IELTS', minimum: 6.5 } }]);
    expect(result.result).toBe('conditional');
    expect(result.missingEvidence.join(' ')).toContain('English');
  });

  it('prefers unknown over a positive result when qualification equivalence is unavailable', () => {
    const result = evaluateEligibility({ nationalityCode: 'BD', qualificationType: 'diploma' }, [{ ...source, ruleType: 'qualification', operator: 'one_of', valueState: 'unknown', value: null }]);
    expect(result.result).toBe('conditional');
    expect(result.checks[0].status).toBe('unknown');
  });

  it('rejects a sourced nationality mismatch without claiming admission probability', () => {
    const result = evaluateEligibility({ nationalityCode: 'BD', qualificationType: 'hsc' }, [{ ...source, ruleType: 'citizenship', operator: 'one_of', valueState: 'known', value: ['IN'] }]);
    expect(result.result).toBe('not_eligible');
    expect(result.policy).toContain('not an admission');
  });

  it('requires human review for non-official evidence', () => {
    const result = evaluateEligibility({ nationalityCode: 'BD' }, [{ ...source, verificationStatus: 'unverified', ruleType: 'citizenship', operator: 'one_of', valueState: 'known', value: ['BD'] }]);
    expect(result.result).toBe('review_required');
    expect(result.nextActions.join(' ')).toContain('human review');
  });
});
