import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { buildCompletionSnapshot, type CompletionSummary } from '../src/modules/completion/snapshot.js';

describe('project completion dashboard snapshot', () => {
  it('uses the verified repository baseline without inventing lifecycle outcomes', async () => {
    const summary = JSON.parse(await readFile('docs/SLICE_6_15_MASTER_SUMMARY.json', 'utf8')) as CompletionSummary;
    const snapshot = buildCompletionSnapshot(summary);
    expect(snapshot.catalogue.find((entry) => entry.label === 'University candidates')?.value).toBe(30);
    expect(snapshot.catalogue.find((entry) => entry.label === 'Scholarship identities')?.value).toBe(16);
    expect(snapshot.catalogue.find((entry) => entry.label === 'Unresolved review queue')?.value).toBe(52);
    expect(snapshot.lifecycle).toEqual({ candidate: 12, verified: 0, import_ready: 0, approved: 0, published: 0 });
    expect(snapshot.overall.status).toBe('REVIEW_READY');
    expect(snapshot.technical.find((entry) => entry.key === 'browser-tests')?.status).toBe('BLOCKED');
    expect(snapshot.providers.every((entry) => entry.status === 'NOT_CONFIGURED')).toBe(true);
  });
});
