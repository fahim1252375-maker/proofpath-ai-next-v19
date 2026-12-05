const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
const nonIsoRegionAliases = new Set(['EU', 'EZ', 'UK', 'UN', 'XK']);
const supportedCurrencies = new Set(Intl.supportedValuesOf('currency'));

export function isIsoAlpha2CountryCode(value: string): boolean {
  if (!/^[A-Za-z]{2}$/.test(value)) return false;
  const code = value.toUpperCase();
  if (nonIsoRegionAliases.has(code)) return false;
  return countryNames.of(code) !== code;
}

export function isSupportedCurrencyCode(value: string): boolean {
  return /^[A-Za-z]{3}$/.test(value) && supportedCurrencies.has(value.toUpperCase());
}

export function isIanaTimeZone(value: string): boolean {
  if (!value.trim() || value.length > 80) return false;
  try {
    const resolved = new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone;
    return Boolean(resolved);
  } catch {
    return false;
  }
}

export function validDeadlineInstant(value: string, timezone: string): boolean {
  if (!isIanaTimeZone(timezone)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && value.includes('T');
}
