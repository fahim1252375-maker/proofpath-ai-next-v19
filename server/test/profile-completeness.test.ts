import { describe, expect, it } from 'vitest';
import { evaluateProfileCompleteness } from '../src/modules/profiles/completeness.js';

describe('student profile completeness', () => {
  it('starts empty and provides optional next steps', () => {
    const result = evaluateProfileCompleteness({});
    expect(result).toMatchObject({ completed: 0, total: 12, percentage: 0 });
    expect(result.items.every(item => !item.complete && item.nextStep.length > 0)).toBe(true);
    expect(result.policy).toMatch(/not an admission/);
  });

  it('counts only supported account context and handles PostgreSQL or JSON country arrays', () => {
    const base = evaluateProfileCompleteness({
      displayName: 'Student', countryCode: 'BD', nationalityCode: 'BD',
      educationLevel: 'Undergraduate', institution: 'Example college',
      gpa: 3.7, gpaScale: 4, degreeLevel: 'Master', subject: 'Public health',
      preferredCountries: '["CA", "ca", "XX"]', entryYear: 2028,
      fundingNeeded: true, englishTest: 'IELTS', englishScore: '7.0',
      researchInterests: 'Community health', careerObjectives: 'Health policy',
    });
    expect(base).toMatchObject({ completed: 12, total: 12, percentage: 100 });

    const countryArray = evaluateProfileCompleteness({ preferredCountries: ['CA', 'CA', 'invalid'] });
    expect(countryArray.items.find(item => item.key === 'destinations')?.complete).toBe(true);
    expect(countryArray.completed).toBe(1);
  });

  it('keeps incomplete fields unknown and does not treat zero budget or empty grades as provided', () => {
    const result = evaluateProfileCompleteness({
      displayName: '  ', gpa: '', gpaScale: 4, annualBudget: 0,
      budgetCurrency: 'CAD', preferredCountries: 'invalid json',
    });
    expect(result.items.find(item => item.key === 'name')?.complete).toBe(false);
    expect(result.items.find(item => item.key === 'academic-results')?.complete).toBe(false);
    expect(result.items.find(item => item.key === 'funding')?.complete).toBe(true);
    expect(result.items.find(item => item.key === 'destinations')?.complete).toBe(false);
  });
});
