import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { allSourceHashesValid, loadVerifiedSnapshotHashes, loadVerifiedSnapshotManifest } from '../src/modules/catalogue-review/source-integrity.js';

describe('retained source artifact integrity', () => {
  it('recomputes all retained Slice 6.3 snapshot hashes', async () => {
    const root = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');
    const hashes = await loadVerifiedSnapshotHashes(root);
    expect(hashes.size).toBe(35);
  });

  it('binds each accepted snapshot hash to its exact source ID', async () => {
    const root = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');
    const snapshots = await loadVerifiedSnapshotManifest(root);
    const [sourceId, hash] = snapshots.entries().next().value as [string, string];

    expect(allSourceHashesValid([{ source_id: sourceId, snapshot_sha256: hash }], snapshots)).toBe(true);
    expect(allSourceHashesValid([{ source_id: 'unrelated-source', snapshot_sha256: hash }], snapshots)).toBe(false);
    expect(allSourceHashesValid([{ source_id: sourceId, snapshot_sha256: '0'.repeat(64) }], snapshots)).toBe(false);
  });
});
