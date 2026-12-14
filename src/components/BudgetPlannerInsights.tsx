import { Download, Info } from 'lucide-react';
import { buildBudgetCsv } from '../lib/budgetExport.js';
import { projectBudgetScenario, summarizeBudget } from '../lib/budgetMath.js';
import './budget-planner-insights.css';

type BudgetItem = {
  category: string;
  label: string;
  amount: string;
  currency: string;
  period: 'monthly' | 'annual' | 'one_time';
  is_estimate: boolean;
  source_url: string | null;
  source_notes: string;
};

type BudgetScenario = {
  name: string;
  scenario_type: string;
  tuition_coverage_percent: string;
  annual_living_stipend: string | null;
  currency: string;
  hypothetical: boolean;
  notes: string;
};

export type BudgetPlannerInsightsData = {
  title: string;
  target_country: string | null;
  entry_year: number | null;
  currency: string;
  items: BudgetItem[];
  scenarios: BudgetScenario[];
};

function exportBudget(budget: BudgetPlannerInsightsData) {
  const csv = buildBudgetCsv(budget);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `proofpath-budget-${budget.title.normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'plan'}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function BudgetPlannerInsights({ budget }: { budget: BudgetPlannerInsightsData }) {
  const summary = summarizeBudget(budget.items);
  const categories = Object.entries(summary.costsByCategory).sort((left, right) => right[1] - left[1]);
  const coverage = summary.costs > 0 ? Math.min(100, Math.round(summary.funding / summary.costs * 100)) : 0;

  return (
    <section className="budget-insights" aria-label={`First-year estimate details for ${budget.title}`}>
      <div className="budget-insights-heading">
        <div>
          <span>PLANNING VIEW</span>
          <h3>See what shapes your estimate</h3>
        </div>
        <button type="button" className="budget-export-button" onClick={() => exportBudget(budget)}>
          <Download size={14} aria-hidden="true" /> Export CSV
        </button>
      </div>

      <div className="budget-insights-grid">
        <section aria-label="First-year cost composition">
          <h4>First-year cost composition</h4>
          {categories.length ? (
            <ul className="budget-breakdown-list">
              {categories.map(([category, amount]) => (
                <li key={category}>
                  <span>{category.replaceAll('_', ' ')}</span>
                  <meter min={0} max={Math.max(summary.costs, 1)} value={amount} aria-label={`${category} share of entered costs`} />
                  <strong>{budget.currency} {amount.toFixed(2)}</strong>
                </li>
              ))}
            </ul>
          ) : <p className="budget-insights-empty">Add cost items to see how your estimate is distributed.</p>}
        </section>

        <section className="budget-funding-summary" aria-label="Entered funding compared with costs">
          <h4>Funding entered</h4>
          <strong>{budget.currency} {summary.funding.toFixed(2)}</strong>
          <progress max={100} value={coverage} aria-label={`${coverage}% of entered costs covered by entered funding`} />
          <small>{summary.costs ? `${coverage}% of entered costs` : 'Add costs before comparing funding.'}</small>
          {budget.scenarios.map((scenario) => {
            const impact = projectBudgetScenario(budget.items, scenario);
            return (
              <div className="budget-scenario-impact" key={scenario.name}>
                <span>{scenario.name} · Hypothetical</span>
                <b>{impact.isSurplus ? 'Projected surplus' : 'Projected remaining gap'}: {budget.currency} {Math.abs(impact.remaining).toFixed(2)}</b>
                <small>Based on entered costs, entered funding and this scenario. It is not a confirmed award.</small>
              </div>
            );
          })}
        </section>
      </div>

      <p className="budget-insights-caveat"><Info size={13} aria-hidden="true" /> All amounts stay in {budget.currency}. Funding and scholarship scenarios are not guarantees.</p>
    </section>
  );
}
