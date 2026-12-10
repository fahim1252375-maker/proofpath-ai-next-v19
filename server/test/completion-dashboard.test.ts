import { describe, expect, it } from 'vitest';
import { buildCompletionSnapshot, type CompletionSummary } from '../src/modules/completion/snapshot.js';
import { offlineSummary } from '../src/modules/completion/summary.js';

describe('project completion dashboard snapshot', () => {
  it('uses the verified repository baseline without inventing lifecycle outcomes', async () => {
    const summary = offlineSummary as CompletionSummary;
    const snapshot = buildCompletionSnapshot(summary);
    expect(summary.migration.files).toBe(35);
    expect(summary.migration.latest).toBe('0035_persistent_ingestion_staging.sql');
    expect(summary.migration.applied).toBe(false);
    expect(summary.migration.shared_database_written).toBe(false);
    expect(snapshot.catalogue.find((entry) => entry.label === 'University candidates')?.value).toBe(30);
    expect(snapshot.catalogue.find((entry) => entry.label === 'Scholarship identities')?.value).toBe(16);
    expect(snapshot.catalogue.find((entry) => entry.label === 'Unresolved review queue')?.value).toBe(52);
    expect(snapshot.lifecycle).toEqual({ candidate: 12, verified: 0, import_ready: 0, approved: 0, published: 0 });
    expect(snapshot.overall.status).toBe('REVIEW_READY');
    expect(snapshot.technical.find((entry) => entry.key === 'browser-tests')?.status).toBe('BLOCKED');
    expect(snapshot.technical.find((entry) => entry.key === 'migration')?.label).toBe('Migration set through 0035');
    expect(snapshot.technical.find((entry) => entry.key === 'migration')?.evidence).toContain('0035_persistent_ingestion_staging.sql');
    expect(snapshot.providers.every((entry) => entry.status === 'NOT_CONFIGURED')).toBe(true);
  });
});
