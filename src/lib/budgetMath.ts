export type BudgetLine = { category: string; amount: string | number; period: 'monthly' | 'annual' | 'one_time' };
export type BudgetScenario = { tuition_coverage_percent: string | number; annual_living_stipend: string | number | null };

const isFunding = (category: string) => category === 'scholarship' || category === 'grant';

export const annualizedBudgetAmount = (item: BudgetLine) => Number(item.amount) * (item.period === 'monthly' ? 12 : 1);

export function summarizeBudget(items: BudgetLine[]) {
  const costsByCategory: Record<string, number> = {};
  let funding = 0;

  for (const item of items) {
    const amount = annualizedBudgetAmount(item);
    if (isFunding(item.category)) funding += amount;
    else costsByCategory[item.category] = (costsByCategory[item.category] ?? 0) + amount;
  }

  const costs = Object.values(costsByCategory).reduce((sum, amount) => sum + amount, 0);
  return { costsByCategory, costs, funding, gap: costs - funding };
}

export function projectBudgetScenario(items: BudgetLine[], scenario: BudgetScenario) {
  const summary = summarizeBudget(items);
  const tuition = summary.costsByCategory.tuition ?? 0;
  const hypotheticalSupport = tuition * Number(scenario.tuition_coverage_percent) / 100 + Number(scenario.annual_living_stipend ?? 0);
  const remaining = summary.costs - summary.funding - hypotheticalSupport;
  return { tuition, existingFunding: summary.funding, hypotheticalSupport, remaining, isSurplus: remaining < 0 };
}
