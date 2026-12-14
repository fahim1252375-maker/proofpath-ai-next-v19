import { describe, expect, it } from 'vitest';
import { buildBudgetCsv } from './budgetExport';

describe('buildBudgetCsv', () => {
  it('exports saved costs, funding, estimates and hypothetical scenarios', () => {
    const csv = buildBudgetCsv({
      title: 'Study plan', target_country: 'GB', entry_year: 2028, currency: 'GBP',
      items: [
        { label: 'Tuition', category: 'tuition', amount: '10000', currency: 'GBP', period: 'annual', is_estimate: true, source_url: 'https://example.test/fees', source_notes: 'Estimate only' },
        { label: 'Scholarship', category: 'scholarship', amount: 2000, currency: 'GBP', period: 'annual', is_estimate: false, source_url: null, source_notes: 'Student-entered funding' },
      ],
      scenarios: [{ name: 'Half tuition award', scenario_type: 'scholarship', tuition_coverage_percent: '50', annual_living_stipend: '1500', currency: 'GBP', hypothetical: true, notes: 'Not confirmed' }],
    });

    expect(csv).toContain('"Summary","Estimated first-year costs","","10000.00","GBP"');
    expect(csv).toContain('"Summary","Funding entered","","2000.00","GBP"');
    expect(csv).toContain('"Line item","Tuition","tuition","10000","GBP","annual","estimate","https://example.test/fees","Estimate only"');
    expect(csv).toContain('"Scenario","Half tuition award","scholarship","1500","GBP","annual stipend","hypothetical · 50% tuition coverage"');
  });

  it('neutralizes spreadsheet formula prefixes and escapes quotes', () => {
    const csv = buildBudgetCsv({
      title: '=IMPORTDATA("https://invalid.test")', target_country: null, entry_year: null, currency: 'USD', items: [], scenarios: [],
    });
    expect(csv).toContain("\"'=IMPORTDATA(\"\"https://invalid.test\"\")\"");
  });
});
