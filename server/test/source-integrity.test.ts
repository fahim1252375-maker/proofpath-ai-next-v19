import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { loadVerifiedSnapshotHashes } from '../src/modules/catalogue-review/source-integrity.js';

describe('retained source artifact integrity', () => {
  it('recomputes all retained Slice 6.3 snapshot hashes', async () => {
    const root = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');
    const hashes = await loadVerifiedSnapshotHashes(root);
    expect(hashes.size).toBe(35);
  });
});
