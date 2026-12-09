import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { TrustedManifest } from './ledger.js';

const packageRoot = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');

export async function loadTrustedManifest(): Promise<TrustedManifest> {
  const [claims, duplicates, sources] = await Promise.all([
    readFile(path.join(packageRoot, 'evidence_review_matrix.json'), 'utf8'),
    readFile(path.join(packageRoot, 'duplicate_review_matrix.json'), 'utf8'),
    readFile(path.join(packageRoot, 'source_evidence_manifest.json'), 'utf8'),
  ]);
  return {
    claims: JSON.parse(claims) as TrustedManifest['claims'],
    duplicates: JSON.parse(duplicates) as TrustedManifest['duplicates'],
    sources: JSON.parse(sources) as TrustedManifest['sources'],
  };
}
