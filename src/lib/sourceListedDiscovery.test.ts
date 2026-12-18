import { describe, expect, it } from 'vitest';
import { sourceListedDiscoveryHref } from './sourceListedDiscovery';

describe('source-listed discovery entry links', () => {
  it.each([
    ['university', 'university'],
    ['programme', 'programme'],
    ['scholarship', 'scholarship'],
  ] as const)('sets the %s category filter', (category, expected) => {
    const url = new URL(sourceListedDiscoveryHref(category), 'https://proofpath.invalid');
    expect(url.pathname).toBe('/app/source-listed-discovery');
    expect(url.searchParams.get('type')).toBe(expected);
  });

  it('preserves search and normalizes country filters', () => {
    const url = new URL(sourceListedDiscoveryHref('programme', { q: '  Computer Science ', country: ' ca ' }), 'https://proofpath.invalid');
    expect(url.searchParams.get('type')).toBe('programme');
    expect(url.searchParams.get('q')).toBe('Computer Science');
    expect(url.searchParams.get('country')).toBe('CA');
  });

  it('omits empty filters', () => {
    const url = new URL(sourceListedDiscoveryHref('scholarship', { q: ' ', country: '' }), 'https://proofpath.invalid');
    expect([...url.searchParams.entries()]).toEqual([['type', 'scholarship']]);
  });
});
