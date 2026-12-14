import { describe, expect, it } from 'vitest';
import { projectBudgetScenario, summarizeBudget } from './budgetMath.js';

describe('study budget calculations', () => {
  it('annualizes monthly costs and keeps funding separate', () => {
    expect(summarizeBudget([
      { category: 'tuition', amount: '1200', period: 'monthly' },
      { category: 'travel', amount: 800, period: 'one_time' },
      { category: 'scholarship', amount: 2000, period: 'annual' },
    ])).toEqual({ costsByCategory: { tuition: 14400, travel: 800 }, costs: 15200, funding: 2000, gap: 13200 });
  });

  it('keeps hypothetical support separate from confirmed funding', () => {
    expect(projectBudgetScenario([
      { category: 'tuition', amount: 10000, period: 'annual' },
      { category: 'living', amount: 6000, period: 'annual' },
      { category: 'grant', amount: 1000, period: 'annual' },
    ], { tuition_coverage_percent: '50', annual_living_stipend: '2500' })).toEqual({
      tuition: 10000, existingFunding: 1000, hypotheticalSupport: 7500, remaining: 7500, isSurplus: false,
    });
  });

  it('reports projected surplus explicitly', () => {
    const result = projectBudgetScenario([{ category: 'tuition', amount: 1000, period: 'annual' }], { tuition_coverage_percent: 100, annual_living_stipend: 50 });
    expect(result.remaining).toBe(-50);
    expect(result.isSurplus).toBe(true);
  });
});
