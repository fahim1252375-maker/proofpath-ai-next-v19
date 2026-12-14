import { describe, expect, it } from 'vitest';
import { evaluateMatch } from '../src/modules/intelligence/matching.js';

describe('explainable intelligence matching', () => {
  it('scores deterministic matches and exposes the factor breakdown', () => {
    const result = evaluateMatch({ countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science', entryYear: 2027, tuitionAmount: '39700', tuitionCurrency: 'GBP', verificationStatus: 'officially_verified', sourceFreshness: 'officially_verified', requirements: [] }, { countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer', entryYear: 2027, annualBudget: 50000, budgetCurrency: 'GBP', studyMode: 'any' });
    expect(result.score).toBe(100);
    expect(result.eligibilityStatus).toBe('unknown');
    expect(result.preferenceFit).toMatchObject({matched:5,requested:5,gaps:0,unknown:0});
    expect(result.breakdown.country.status).toBe('matched');
    expect(result.matchingReasons).not.toContain('Record is officially verified.');
  });

  it('never treats missing requirements as eligible', () => {
    const result = evaluateMatch({ countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science', verificationStatus: 'officially_verified', sourceFreshness: 'officially_verified', requirements: [{ label: 'IELTS 6.5', requirement_type: 'required', value_number: 6.5, verification_status: 'officially_verified', source_freshness: 'officially_verified' }] }, { countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer', englishTest: null, englishScore: null });
    expect(result.eligibilityStatus).toBe('unknown');
    expect(result.requirementChecks[0].status).toBe('unknown');
    expect(result.missingRequirements.some(item => item.includes('IELTS'))).toBe(true);
  });

  it('keeps preference gaps separate from eligibility', () => {
    const result = evaluateMatch({ countryCode: 'NL', degreeLevel: 'Master', subject: 'History', verificationStatus: 'officially_verified', requirements: [] }, { countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science' });
    expect(result.eligibilityStatus).toBe('unknown');
    expect(result.preferenceGaps.length).toBeGreaterThan(0);
    expect(result.score).toBeLessThan(100);
  });

  it('does not invent a fit score or eligibility result when no student preferences exist', () => {
    const result = evaluateMatch({countryCode:'GB',degreeLevel:'Bachelor',subject:'Computer Science',verificationStatus:'officially_verified',sourceFreshness:'officially_verified',requirements:[]},{});
    expect(result.score).toBeNull();
    expect(result.preferenceFit).toEqual({matched:0,requested:0,gaps:0,unknown:0});
    expect(result.eligibilityStatus).toBe('unknown');
  });

  it('keeps stale source state visible as missing current evidence', () => {
    const result = evaluateMatch({countryCode:'GB',degreeLevel:'Bachelor',subject:'Computer Science',verificationStatus:'officially_verified',sourceFreshness:'official_source_not_recent',requirements:[]},{countryCode:'GB'});
    expect(result.score).toBe(100);
    expect(result.missingRequirements).toContain('Current official source verification');
    expect(result.requiredNextActions[0]).toContain('official source');
    expect(result.eligibilityStatus).toBe('unknown');
  });

  it('does not compare a requirement backed by a stale source', () => {
    const result = evaluateMatch({ countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science', verificationStatus: 'officially_verified', sourceFreshness: 'officially_verified', requirements: [{ label: 'IELTS 6.5', requirement_type: 'required', value_number: 6.5, verification_status: 'officially_verified', source_freshness: 'official_source_not_recent' }] }, { englishTest: 'ielts', englishScore: '8' });
    expect(result.requirementChecks[0].status).toBe('unknown');
    expect(result.requirementChecks[0].reason).toContain('official and current');
    expect(result.requirementGaps).toEqual([]);
  });
});
