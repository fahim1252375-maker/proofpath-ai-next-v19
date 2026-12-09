import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export type SnapshotManifestFile = {
  source_id: string;
  artifact_path: string;
  sha256: string;
};

/**
 * Recompute hashes for the retained evidence snapshots. A manifest hash is
 * trusted only when the corresponding artifact exists inside the package and
 * hashes to the same value. Missing artifacts therefore fail closed.
 */
export async function loadVerifiedSnapshotHashes(packageRoot: string): Promise<Set<string>> {
  const raw = JSON.parse(await readFile(path.join(packageRoot, 'snapshot_hash_manifest.json'), 'utf8')) as { files?: SnapshotManifestFile[] };
  const verified = new Set<string>();
  for (const entry of raw.files ?? []) {
    if (!/^[0-9a-f]{64}$/.test(entry.sha256)) continue;
    const artifact = path.resolve(packageRoot, entry.artifact_path);
    if (artifact !== packageRoot && !artifact.startsWith(`${path.resolve(packageRoot)}${path.sep}`)) continue;
    try {
      const actual = createHash('sha256').update(await readFile(artifact)).digest('hex');
      if (actual === entry.sha256) verified.add(entry.sha256);
    } catch {
      // A missing or unreadable artifact is not valid evidence.
    }
  }
  return verified;
}

export function allSourceHashesValid(rows: Array<{ snapshot_sha256?: string | null }>, verifiedHashes: Set<string>) {
  return rows.length > 0 && rows.every((row) => Boolean(row.snapshot_sha256 && verifiedHashes.has(row.snapshot_sha256)));
}
