import { describe, expect, it, vi } from 'vitest';
import { searchUniversityLeads, universityDiscoveryEnabled, universitySearchQueries, UniversitySearchProviderError } from '../src/modules/discovery/university-search.js';

describe('university web discovery', () => {
  it('builds three to six focused searches from study preferences only', () => {
    const singleCountry = universitySearchQueries({ subject: '  Computer   Science ', degreeLevel: 'Bachelor', countries: ['gb'] });
    expect(singleCountry).toHaveLength(4);
    expect(singleCountry[0]).toContain('Computer Science');
    expect(singleCountry[0]).toContain('GB');
    expect(singleCountry.every(query => !/@|\b\d{5,}\b/.test(query))).toBe(true);
    expect(universitySearchQueries({ subject: 'Architecture', degreeLevel: '', countries: [] })).toHaveLength(3);
    expect(universitySearchQueries({ subject: 'Medicine', degreeLevel: 'Bachelor', countries: ['GB','CA','AU','NZ'] })).toHaveLength(6);
  });

  it('stays disabled unless the owner enables it and a server key exists', () => {
    expect(universityDiscoveryEnabled({})).toBe(false);
    expect(universityDiscoveryEnabled({ TAVILY_API_KEY: 'present' })).toBe(false);
    expect(universityDiscoveryEnabled({ UNIVERSITY_DISCOVERY_ENABLED: 'true' })).toBe(false);
    expect(universityDiscoveryEnabled({ UNIVERSITY_DISCOVERY_ENABLED: 'true', TAVILY_API_KEY: 'present' })).toBe(true);
  });

  it('calls Tavily with bounded search settings and returns only safe URL results', async () => {
    const fetchImpl = vi.fn(async (_input: string | URL, init?: RequestInit) => new Response(JSON.stringify({
      answer: 'This generated answer must be ignored.',
      results: [
        { title: 'University page', url: 'https://example.edu/programmes#top', content: 'Official page excerpt.', score: 0.9 },
        { title: 'Unsafe', url: 'javascript:alert(1)', content: 'Unsafe URL.' },
        { title: 'Credential URL', url: 'https://user:pass@example.edu/', content: 'Unsafe URL.' },
      ],
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const results = await searchUniversityLeads('Bachelor Computer Science official admissions', { apiKey: 'synthetic-test-key', fetchImpl });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const init = fetchImpl.mock.calls[0][1] as RequestInit;
    expect(init.headers).toMatchObject({ authorization: 'Bearer synthetic-test-key' });
    expect(JSON.parse(String(init.body))).toMatchObject({ search_depth: 'basic', max_results: 5, include_answer: false, include_raw_content: false });
    expect(results).toEqual([{ title: 'University page', url: 'https://example.edu/programmes', snippet: 'Official page excerpt.', score: 0.9 }]);
  });

  it('returns generic timeout and rate-limit errors without provider response contents', async () => {
    const timeoutFetch = vi.fn(async () => { throw new DOMException('synthetic timeout', 'AbortError'); });
    await expect(searchUniversityLeads('Computer Science universities', { apiKey: 'synthetic', fetchImpl: timeoutFetch })).rejects.toMatchObject({ code: 'SEARCH_TIMEOUT' });
    const limitedFetch = vi.fn(async () => new Response('private provider response', { status: 429 }));
    await expect(searchUniversityLeads('Computer Science universities', { apiKey: 'synthetic', fetchImpl: limitedFetch })).rejects.toMatchObject({ code: 'SEARCH_RATE_LIMITED' });
  });
});
