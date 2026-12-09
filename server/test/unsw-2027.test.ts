import { describe, expect, it } from 'vitest';
import { evaluateUnsw2027Bangladesh } from '../src/modules/intelligence/unsw.js';

const base = { nationalityCode: 'BD', academicResultsPresent: true, englishEvidencePresent: true } as const;

describe('UNSW 2027 Bangladesh qualification rule', () => {
  it('keeps HSC-only applicants out of confirmed direct entry', () => {
    const result = evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'hsc' });
    expect(['unknown', 'review_required', 'conditional']).toContain(result.result);
    expect(result.checks.find((check) => check.key === 'bangladesh_b4')?.status).toBe('review_required');
  });
  it('does not convert a 5.00 HSC GPA', () => {
    const result = evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'hsc' });
    expect(result.checks.find((check) => check.key === 'bangladesh_b4')?.status).toBe('review_required');
    expect(result.nextActions.join(' ')).toMatch(/convert HSC GPA/i);
  });
  it('recognises a recognised first year as a conditional B4 match', () => {
    const result = evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'bachelors', bachelorYearsCompleted: 1, awardingInstitutionRecognised: true });
    expect(result.checks.find((check) => check.key === 'bangladesh_b4')?.status).toBe('pass');
    expect(result.result).toBe('conditional');
  });
  it('recognises completed two- and three-year degrees as B4 cases', () => {
    for (const years of [2, 3]) expect(evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'bachelors', bachelorYearsCompleted: years, awardingInstitutionRecognised: true }).checks.find((check) => check.key === 'bangladesh_b4')?.status).toBe('pass');
  });
  it('requires review for an unverified institution', () => {
    expect(evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'bachelors', bachelorYearsCompleted: 1, awardingInstitutionRecognised: false }).result).toBe('review_required');
  });
  it('keeps missing results visible', () => {
    const result = evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'bachelors', bachelorYearsCompleted: 1, awardingInstitutionRecognised: true, academicResultsPresent: false });
    expect(result.missingEvidence).toContain('Actual academic results');
  });
  it('keeps missing English evidence visible', () => {
    const result = evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'bachelors', bachelorYearsCompleted: 1, awardingInstitutionRecognised: true, englishEvidencePresent: false });
    expect(result.missingEvidence).toContain('English-language evidence');
  });
  it('requires medicine test evidence', () => {
    const result = evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'bachelors', bachelorYearsCompleted: 1, awardingInstitutionRecognised: true, programme: 'medicine' });
    expect(result.missingEvidence).toContain('ISAT or UCAT ANZ evidence');
  });
  it('accepts either documented medicine test', () => {
    for (const medicineTest of ['ISAT', 'UCAT_ANZ'] as const) expect(evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'bachelors', bachelorYearsCompleted: 1, awardingInstitutionRecognised: true, programme: 'medicine', medicineTest }).checks.find((check) => check.key === 'medicine_test')?.status).toBe('pass');
  });
  it('requires CASA Class 1 for Aviation Flying', () => {
    const result = evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'bachelors', bachelorYearsCompleted: 1, awardingInstitutionRecognised: true, programme: 'aviation_flying' });
    expect(result.missingEvidence).toContain('CASA Class 1 medical certificate');
  });
  it('returns unknown for an uncovered qualification', () => {
    expect(evaluateUnsw2027Bangladesh({ ...base, qualificationType: 'other' }).checks.find((check) => check.key === 'bangladesh_b4')?.status).toBe('unknown');
  });
});
