export type SourceListedCategory = 'university' | 'programme' | 'scholarship';

export function sourceListedDiscoveryHref(
  category: SourceListedCategory,
  filters: { q?: string; country?: string } = {},
): string {
  const params = new URLSearchParams({ type: category });
  const query = filters.q?.trim();
  const country = filters.country?.trim().toUpperCase().slice(0, 2);
  if (query) params.set('q', query);
  if (country) params.set('country', country);
  return `/app/source-listed-discovery?${params.toString()}`;
}
