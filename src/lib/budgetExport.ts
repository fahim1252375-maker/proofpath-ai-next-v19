import { summarizeBudget } from './budgetMath.js';

export type BudgetExportItem = {
  category: string;
  label: string;
  amount: string | number;
  currency: string;
  period: 'monthly' | 'annual' | 'one_time';
  is_estimate: boolean;
  source_url: string | null;
  source_notes: string;
};

export type BudgetExportScenario = {
  name: string;
  scenario_type: string;
  tuition_coverage_percent: string | number;
  annual_living_stipend: string | number | null;
  currency: string;
  hypothetical: boolean;
  notes: string;
};

export type BudgetExport = {
  title: string;
  target_country: string | null;
  entry_year: number | null;
  currency: string;
  items: BudgetExportItem[];
  scenarios: BudgetExportScenario[];
};

function cell(value: unknown): string {
  const raw = String(value ?? '');
  const spreadsheetSafe = /^[\u0000-\u0020]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${spreadsheetSafe.replaceAll('"', '""')}"`;
}

export function buildBudgetCsv(budget: BudgetExport): string {
  const summary = summarizeBudget(budget.items);
  const rows: unknown[][] = [
    ['Section', 'Label', 'Category', 'Amount', 'Currency', 'Period', 'Status', 'Source URL', 'Notes'],
    ['Budget', budget.title, 'destination', [budget.target_country, budget.entry_year].filter(Boolean).join(' '), budget.currency, '', 'saved plan', '', 'All values are user-entered or explicitly labelled hypothetical.'],
    ['Summary', 'Estimated first-year costs', '', summary.costs.toFixed(2), budget.currency, 'first year', 'calculated from entered line items', '', 'Monthly costs are annualized; annual and one-time amounts are counted once.'],
    ['Summary', 'Funding entered', '', summary.funding.toFixed(2), budget.currency, 'first year', 'entered funding', '', 'Not an award guarantee.'],
    ['Summary', 'Estimated funding gap', '', summary.gap.toFixed(2), budget.currency, 'first year', 'calculated', '', 'May be negative when entered funding exceeds entered costs.'],
    ...budget.items.map(item => ['Line item', item.label, item.category, item.amount, item.currency, item.period, item.is_estimate ? 'estimate' : 'entered amount', item.source_url, item.source_notes]),
    ...budget.scenarios.map(scenario => ['Scenario', scenario.name, scenario.scenario_type, scenario.annual_living_stipend ?? '', scenario.currency, 'annual stipend', scenario.hypothetical ? `hypothetical · ${scenario.tuition_coverage_percent}% tuition coverage` : 'user-marked non-hypothetical', '', scenario.notes]),
  ];
  return `${rows.map(row => row.map(cell).join(',')).join('\r\n')}\r\n`;
}
