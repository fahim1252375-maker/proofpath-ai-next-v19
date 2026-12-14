import { describe, expect, it } from 'vitest';
import { estimateNetCost } from './offerComparison';

describe('estimateNetCost', () => {
  it('computes a student-entered estimate only for a shared comparison period and currency', () => {
    expect(estimateNetCost({
      tuitionAmount: 15000,
      tuitionCurrency: 'gbp',
      livingCostAmount: 12000,
      livingCostCurrency: 'GBP',
      scholarshipAmount: 5000,
      scholarshipCurrency: 'GBP',
      comparisonPeriod: 'First academic year',
    })).toEqual({ status: 'comparable', amount: 22000, currency: 'GBP', period: 'First academic year' });
  });

  it('does not assume a comparison period or fill missing amounts with zero', () => {
    expect(estimateNetCost({ tuitionAmount: 15000, livingCostAmount: 12000, scholarshipAmount: 0, tuitionCurrency: 'GBP', livingCostCurrency: 'GBP', scholarshipCurrency: 'GBP' }))
      .toEqual({ status: 'unavailable', reason: 'period_missing' });
    expect(estimateNetCost({ tuitionAmount: 15000, tuitionCurrency: 'GBP', comparisonPeriod: 'First year' }))
      .toEqual({ status: 'unavailable', reason: 'amounts_missing' });
  });

  it('does not convert or compare mixed currencies', () => {
    expect(estimateNetCost({ tuitionAmount: 15000, tuitionCurrency: 'GBP', livingCostAmount: 12000, livingCostCurrency: 'GBP', scholarshipAmount: 5000, scholarshipCurrency: 'EUR', comparisonPeriod: 'First year' }))
      .toEqual({ status: 'unavailable', reason: 'currencies_differ' });
  });
});
