export type ComparableOfferCosts = {
  tuitionAmount?: number | null;
  tuitionCurrency?: string | null;
  livingCostAmount?: number | null;
  livingCostCurrency?: string | null;
  scholarshipAmount?: number | null;
  scholarshipCurrency?: string | null;
  comparisonPeriod?: string | null;
};

export type NetCostEstimate =
  | { status: 'comparable'; amount: number; currency: string; period: string }
  | { status: 'unavailable'; reason: 'period_missing' | 'amounts_missing' | 'currencies_differ' };

export function estimateNetCost(offer: ComparableOfferCosts): NetCostEstimate {
  const period = offer.comparisonPeriod?.trim();
  if (!period) return { status: 'unavailable', reason: 'period_missing' };

  const amounts = [offer.tuitionAmount, offer.livingCostAmount, offer.scholarshipAmount];
  const currencies = [offer.tuitionCurrency, offer.livingCostCurrency, offer.scholarshipCurrency]
    .map(currency => currency?.trim().toUpperCase());
  if (amounts.some(amount => amount == null || !Number.isFinite(amount) || amount < 0) || currencies.some(currency => !currency)) {
    return { status: 'unavailable', reason: 'amounts_missing' };
  }

  const [tuition, living, scholarship] = amounts as [number, number, number];
  const [tuitionCurrency, livingCurrency, scholarshipCurrency] = currencies as [string, string, string];
  if (tuitionCurrency !== livingCurrency || tuitionCurrency !== scholarshipCurrency) {
    return { status: 'unavailable', reason: 'currencies_differ' };
  }

  return { status: 'comparable', amount: tuition + living - scholarship, currency: tuitionCurrency, period };
}
