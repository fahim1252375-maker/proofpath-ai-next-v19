import { describe, expect, it } from 'vitest';
import { acquireSource, SourceAcquisitionError } from '../src/modules/data-lifecycle/acquisition.js';

const allowedHosts = new Set(['official.example']);
const publicLookup = async () => [{ address: '93.184.216.34', family: 4 as const }];

describe('allowlisted source acquisition', () => {
  it('fetches a bounded official response without executing markup', async () => {
    const result = await acquireSource('https://official.example/catalogue', { allowedHosts, lookupImpl: publicLookup, fetchImpl: async () => new Response('<html>synthetic</html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }) });
    expect(result).toMatchObject({ url: 'https://official.example/catalogue', contentType: 'text/html', bytes: 22 });
  });

  it('rejects hosts outside the explicit allowlist', async () => {
    await expect(acquireSource('https://untrusted.example/data', { allowedHosts, lookupImpl: publicLookup, fetchImpl: async () => new Response('{}') })).rejects.toMatchObject({ code: 'HOST_NOT_ALLOWLISTED' });
  });

  it('rejects private address resolution before network access', async () => {
    let called = false;
    await expect(acquireSource('https://official.example/internal', { allowedHosts, lookupImpl: async () => [{ address: '127.0.0.1', family: 4 as const }], fetchImpl: async () => { called = true; return new Response('{}'); } })).rejects.toMatchObject({ code: 'PRIVATE_ADDRESS' });
    expect(called).toBe(false);
  });

  it('rejects unapproved content types and oversized bodies', async () => {
    await expect(acquireSource('https://official.example/image', { allowedHosts, lookupImpl: publicLookup, fetchImpl: async () => new Response('x', { status: 200, headers: { 'content-type': 'image/png' } }) })).rejects.toBeInstanceOf(SourceAcquisitionError);
    await expect(acquireSource('https://official.example/large', { allowedHosts, lookupImpl: publicLookup, maxBytes: 2, fetchImpl: async () => new Response('large', { status: 200, headers: { 'content-type': 'text/csv' } }) })).rejects.toMatchObject({ code: 'SOURCE_TOO_LARGE' });
  });
});
