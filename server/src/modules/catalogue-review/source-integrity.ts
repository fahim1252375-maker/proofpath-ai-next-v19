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
export async function loadVerifiedSnapshotManifest(packageRoot: string): Promise<Map<string, string>> {
  const raw = JSON.parse(await readFile(path.join(packageRoot, 'snapshot_hash_manifest.json'), 'utf8')) as { files?: SnapshotManifestFile[] };
  const verified = new Map<string, string>();
  const ambiguousSources = new Set<string>();
  for (const entry of raw.files ?? []) {
    if (!entry.source_id || !/^[0-9a-f]{64}$/.test(entry.sha256)) continue;
    const artifact = path.resolve(packageRoot, entry.artifact_path);
    if (artifact !== packageRoot && !artifact.startsWith(`${path.resolve(packageRoot)}${path.sep}`)) continue;
    try {
      const actual = createHash('sha256').update(await readFile(artifact)).digest('hex');
      if (actual !== entry.sha256) continue;
      const existing = verified.get(entry.source_id);
      if (existing && existing !== entry.sha256) {
        verified.delete(entry.source_id);
        ambiguousSources.add(entry.source_id);
      } else if (!ambiguousSources.has(entry.source_id)) {
        verified.set(entry.source_id, entry.sha256);
      }
    } catch {
      // A missing or unreadable artifact is not valid evidence.
    }
  }
  return verified;
}

export async function loadVerifiedSnapshotHashes(packageRoot: string): Promise<Set<string>> {
  return new Set((await loadVerifiedSnapshotManifest(packageRoot)).values());
}

export function allSourceHashesValid(
  rows: Array<{ source_id?: string | null; snapshot_sha256?: string | null }>,
  verifiedSnapshots: Map<string, string>,
) {
  return rows.length > 0 && rows.every((row) => Boolean(
    row.source_id
    && row.snapshot_sha256
    && verifiedSnapshots.get(row.source_id) === row.snapshot_sha256,
  ));
}
