import { describe, expect, it } from 'vitest';
import { evaluateMatch } from '../src/modules/intelligence/matching.js';

describe('explainable intelligence matching', () => {
  it('scores deterministic matches and exposes the factor breakdown', () => {
    const result = evaluateMatch({ countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science', entryYear: 2027, tuitionAmount: '39700', tuitionCurrency: 'GBP', verificationStatus: 'officially_verified', requirements: [] }, { countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer', entryYear: 2027, annualBudget: 50000, budgetCurrency: 'GBP', studyMode: 'any' });
    expect(result.score).toBe(100);
    expect(result.eligibilityStatus).toBe('eligible');
    expect(result.breakdown.country.status).toBe('matched');
    expect(result.matchingReasons).toContain('Record is officially verified.');
  });

  it('never treats missing requirements as eligible', () => {
    const result = evaluateMatch({ countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science', verificationStatus: 'officially_verified', requirements: [{ label: 'IELTS 6.5', requirement_type: 'required', value_number: 6.5, verification_status: 'officially_verified' }] }, { countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer', englishTest: null, englishScore: null });
    expect(result.eligibilityStatus).toBe('conditionally_eligible');
    expect(result.requirementChecks[0].status).toBe('unknown');
    expect(result.missingRequirements[0]).toContain('IELTS');
  });

  it('marks conflicting preferences as not eligible without claiming admission probability', () => {
    const result = evaluateMatch({ countryCode: 'NL', degreeLevel: 'Master', subject: 'History', verificationStatus: 'officially_verified', requirements: [] }, { countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science' });
    expect(result.eligibilityStatus).toBe('not_eligible');
    expect(result.conflictingEvidence.length).toBeGreaterThan(0);
    expect(result.score).toBeLessThan(100);
  });
});
