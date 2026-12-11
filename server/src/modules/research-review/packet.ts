import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCsv } from '../data-lifecycle/pipeline.js';
import { loadVerifiedSnapshotHashes } from '../catalogue-review/source-integrity.js';

export const researchPreviewRoot = path.resolve(process.cwd(), 'research-preview');
export const researchHandoffRoot = path.resolve(process.cwd(), 'research-handoff');
export const historicalWorkbenchRoot = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');
const originalHandoffArchivePath = path.resolve(process.cwd(), 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip');

const json = async <T>(file: string) => JSON.parse(await readFile(file, 'utf8')) as T;
const csv = async (file: string) => parseCsv(await readFile(file, 'utf8'));

async function readVerifiedResearchPreview() {
  const preview = await json<Preview>(path.join(researchPreviewRoot, 'candidate_ingestion_preview.json'));
  const archiveSha256 = createHash('sha256').update(await readFile(originalHandoffArchivePath)).digest('hex');
  const archiveHashPass = archiveSha256 === preview.manifestVerification.zipSha256.toLowerCase()
    && archiveSha256 === preview.manifestVerification.suppliedZipSha256.toLowerCase();
  return { preview, archiveSha256, archiveHashPass };
}
const text = (value: unknown) => String(value ?? '').trim();
const list = (value: unknown) => Array.isArray(value) ? value.map(text).filter(Boolean) : text(value).split(/[;|]/).map((item) => item.trim()).filter(Boolean);

type PreviewRecord = {
  stableKey: string;
  recordType: 'university' | 'programme' | 'scholarship';
  raw: Record<string, unknown>;
  normalized: Record<string, unknown>;
  reviewState: string;
  originalResearchIds: string[];
  canonicalId: string;
};
type Preview = {
  schema: string;
  generatedAt: string;
  sourceZip: string;
  sourceManifestGeneratedAt: string;
  unresolvedResearchItems: number;
  historicalDuplicateRelationships: number;
  manifestVerification: { fileCount: number; hashesPass: boolean; failures: unknown[]; zipSha256: string; suppliedZipSha256: string };
  database_written: false;
  import_performed: false;
  publication_performed: false;
  reviewOnly: true;
  recordCounts: { universities: number; programmes: number; scholarships: number; total: number };
  records: PreviewRecord[];
  qualityFindings: Array<Record<string, unknown>>;
  lineage: Array<Record<string, unknown>>;
  sourceArtifacts: Array<Record<string, unknown>>;
  nusProgrammeConflict: Record<string, unknown>;
};
type SourceRow = Record<string, string> & { source_id: string };
type EvidenceRow = Record<string, string>;

async function verifySha256Sums() {
  const raw = await readFile(path.join(historicalWorkbenchRoot, 'SHA256SUMS.txt'), 'utf8');
  const failures: string[] = [];
  let listed = 0;
  for (const line of raw.split(/\r?\n/).map((item) => item.trim()).filter(Boolean)) {
    const match = line.match(/^([a-f0-9]{64})\s{2}(.+)$/);
    if (!match) { failures.push(`invalid checksum line: ${line.slice(0, 120)}`); continue; }
    listed += 1;
    const target = path.resolve(historicalWorkbenchRoot, match[2]);
    if (target !== historicalWorkbenchRoot && !target.startsWith(`${historicalWorkbenchRoot}${path.sep}`)) { failures.push(`checksum path escapes packet: ${match[2]}`); continue; }
    try {
      const actual = createHash('sha256').update(await readFile(target)).digest('hex');
      if (actual !== match[1]) failures.push(match[2]);
    } catch { failures.push(match[2]); }
  }
  return { listed, verified: listed - failures.length, failures, allPass: listed > 0 && failures.length === 0 };
}

export async function loadResearchReviewPacket() {
  const { preview, archiveSha256, archiveHashPass } = await readVerifiedResearchPreview();
  const [sources, fieldEvidence, unresolved, duplicates, nusConflicts, snapshotManifest, sha256sums, verifiedSnapshots] = await Promise.all([
    csv(path.join(researchHandoffRoot, 'CUMULATIVE_SOURCES.csv')) as Promise<SourceRow[]>,
    csv(path.join(researchHandoffRoot, 'CUMULATIVE_FIELD_EVIDENCE.csv')) as Promise<EvidenceRow[]>,
    csv(path.join(researchHandoffRoot, 'BATCH1_UNRESOLVED_QUEUE.csv')),
    csv(path.join(researchHandoffRoot, 'BATCH1_DUPLICATE_RESOLUTION.csv')),
    csv(path.join(researchHandoffRoot, 'NUS_CONFLICT_RECONCILIATION.csv')),
    json<{ files?: Array<Record<string, unknown>> }>(path.join(historicalWorkbenchRoot, 'snapshot_hash_manifest.json')),
    verifySha256Sums(),
    loadVerifiedSnapshotHashes(historicalWorkbenchRoot),
  ]);
  const sourceById = new Map(sources.map((row) => [row.source_id, row]));
  const candidates = preview.records.map((record) => {
    const normalized = record.normalized;
    const originalIds = new Set(record.originalResearchIds);
    const directSourceIds = new Set(list(normalized.sourceIds));
    const evidence = fieldEvidence.filter((row) => row.entity_id === record.canonicalId || row.entity_id === text(normalized.canonical_id) || originalIds.has(row.entity_id) || directSourceIds.has(row.source_id));
    const sourceIds = [...new Set([...directSourceIds, ...evidence.map((row) => row.source_id).filter(Boolean)])];
    const sourceRows = sourceIds.map((id) => sourceById.get(id)).filter((row): row is SourceRow => Boolean(row));
    const historicalSourcesNotReopened = sourceRows.some((row) => /not[_ ]reopened|historical_source_not_reopened/i.test(`${row.reconciliation_access_status} ${row.last_v3_access_status} ${row.source_note}`));
    const unresolvedItems = unresolved.filter((row) => originalIds.has(row.original_research_id));
    const duplicateConflicts = duplicates.filter((row) => originalIds.has(row.original_research_id));
    const nus = nusConflicts.filter((row) => row.record_id === record.canonicalId || row.record_id === text(normalized.canonical_id) || originalIds.has(row.record_id));
    return {
      stableKey: record.stableKey,
      recordType: record.recordType,
      canonicalId: record.canonicalId,
      displayName: text(normalized.display_name || normalized.official_title || normalized.title || normalized.canonical_award_name || normalized.canonical_id),
      countryCode: text(normalized.country_code),
      parentId: text(normalized.parent_id),
      originalResearchIds: record.originalResearchIds,
      reviewState: 'review_required',
      verificationStatus: 'not_verified',
      importReady: false,
      publicStatus: 'unpublished',
      historicalSourcesNotReopened,
      sourceIds,
      sources: sourceRows,
      fieldEvidence: evidence,
      lineage: preview.lineage.filter((row) => row.stableKey === record.stableKey),
      qualityFindings: preview.qualityFindings.filter((row) => row.stableKey === record.stableKey),
      unresolvedItems,
      duplicateConflicts,
      nusConflict: nus[0] ?? null,
    };
  });
  const historicalSources = sources.filter((row) => /not[_ ]reopened|historical_source_not_reopened/i.test(`${row.reconciliation_access_status} ${row.last_v3_access_status} ${row.source_note}`)).length;
  return {
    scope: 'v19-research-review',
    title: 'ProofPath V19 research review',
    datasetLabel: 'V19 offline candidate ingestion preview',
    readOnly: true,
    database_written: false as const,
    import_performed: false as const,
    publication_performed: false as const,
    persistence: { enabled: false, reason: 'This surface is read-only; reviewer decisions and catalogue imports are not written.' },
    policy: { allCandidatesReviewRequired: true, automaticVerification: false, automaticImport: false, automaticApproval: false, automaticPublication: false, duplicateMerge: false, nusConflictResolution: false },
    counts: { ...preview.recordCounts, reviewRequired: candidates.length, verified: 0, importReady: 0, approved: 0, published: 0, qualityFindings: preview.qualityFindings.length, lineageRows: preview.lineage.length, sourceRows: sources.length, fieldEvidenceRows: fieldEvidence.length, unresolvedItems: unresolved.length, historicalDuplicateRelationships: duplicates.filter((row) => row.mapping_status === 'unresolved_historical_reconciliation' || row.duplicate_resolution === 'unresolved_historical_reconciliation').length, nusConflicts: nusConflicts.length, historicalSourcesNotReopened: historicalSources },
    provenance: { generatedAt: preview.generatedAt, sourceZip: preview.sourceZip, manifestVerification: { ...preview.manifestVerification, hashesPass: preview.manifestVerification.hashesPass && archiveHashPass, archiveHashPass, archiveSha256 }, sourceArtifacts: preview.sourceArtifacts, previewFiles: ['research-preview/candidate_ingestion_preview.json', 'research-preview/candidate_ingestion_preview.csv'], handoffFiles: ['research-handoff/CUMULATIVE_SOURCES.csv', 'research-handoff/CUMULATIVE_FIELD_EVIDENCE.csv', 'research-handoff/BATCH1_UNRESOLVED_QUEUE.csv', 'research-handoff/BATCH1_DUPLICATE_RESOLUTION.csv', 'research-handoff/NUS_CONFLICT_RECONCILIATION.csv', 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip'] },
    historicalSlice63: { label: 'Historical Slice 6.3 reviewer workbench', candidateCount: 12, packagePath: 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207', sha256sums, snapshotManifestFiles: snapshotManifest.files?.length ?? 0, verifiedSnapshotHashes: verifiedSnapshots.size, integrityPass: sha256sums.allPass && verifiedSnapshots.size === (snapshotManifest.files?.length ?? 0), persistenceEnabled: false },
    unresolved,
    duplicateConflicts: duplicates,
    nusConflicts,
    candidates,
  };
}


/** Build a deterministic, review-only persistence payload from the exact original handoff.
 * This stages candidates, source hashes, field lineage and quality findings; it never
 * creates catalogue rows or advances verification, approval or publication states.
 */
export async function buildResearchPersistencePayload() {
  const { preview, archiveSha256, archiveHashPass } = await readVerifiedResearchPreview();
  if (!preview.reviewOnly || !preview.manifestVerification.hashesPass || !archiveHashPass || preview.manifestVerification.failures.length > 0) {
    throw new Error('The original research handoff failed its integrity checks; no candidates can be staged.');
  }
  if (preview.records.length !== 71 || preview.recordCounts.total !== 71 || preview.records.some((record) => record.reviewState !== 'review_required')) {
    throw new Error('The research packet does not match the expected 71-candidate review-only inventory.');
  }
  const inputs = preview.sourceArtifacts.map((source) => ({
    path: text(source.path),
    format: text(source.format),
    sha256: text(source.sha256),
    bytes: Number(source.bytes),
    status: text(source.status),
    ...(source.error ? { error: text(source.error) } : {}),
  }));
  const records = preview.records.map((record) => ({
    stableKey: record.stableKey,
    raw: record.raw,
    normalized: record.normalized,
    reviewState: 'review_required' as const,
  }));
  const lineageFieldOccurrences = new Map<string, number>();
  const lineage = preview.lineage.map((row) => {
    const stableKey = text(row.stableKey);
    const sourcePath = text(row.sourcePath);
    const baseField = text(row.field);
    const occurrenceKey = `${stableKey}\u0000${sourcePath}\u0000${baseField}`;
    const occurrence = (lineageFieldOccurrences.get(occurrenceKey) ?? 0) + 1;
    lineageFieldOccurrences.set(occurrenceKey, occurrence);
    return {
      stableKey,
      sourcePath,
      // The original field and every historical value are retained. A suffix
      // disambiguates repeated observations because the DB key is unique per
      // record, source artifact and field name.
      field: occurrence === 1 ? baseField : `${baseField}#${occurrence}`,
      rawValue: row.rawValue == null ? null : String(row.rawValue),
      normalizedValue: row.normalizedValue == null ? null : String(row.normalizedValue),
      reviewState: row.reviewState === 'verified' ? 'pending_verification' as const : 'human_review_required' as const,
    };
  });
  const qualityFindings = preview.qualityFindings.map((row) => ({
    ...(row.stableKey ? { stableKey: text(row.stableKey) } : {}),
    severity: ['error', 'warning', 'review_required'].includes(text(row.severity)) ? text(row.severity) as 'error' | 'warning' | 'review_required' : 'review_required' as const,
    code: text(row.code),
    ...(row.field ? { field: text(row.field) } : {}),
    message: text(row.message),
  }));
  return {
    idempotencyKey: `v19-research-preview-${archiveSha256}`,
    metadata: {
      datasetLabel: 'V19 offline candidate ingestion preview',
      sourceZip: preview.sourceZip,
      sourceZipSha256: archiveSha256,
      sourceManifestGeneratedAt: preview.sourceManifestGeneratedAt,
      recordCounts: preview.recordCounts,
      unresolvedResearchItems: preview.unresolvedResearchItems,
      historicalDuplicateRelationships: preview.historicalDuplicateRelationships,
      nusProgrammeConflict: preview.nusProgrammeConflict,
      reviewOnly: true,
      allCandidatesReviewRequired: true,
      automaticVerification: false,
      automaticImport: false,
      automaticApproval: false,
      automaticPublication: false,
    },
    inputs,
    records,
    lineage,
    qualityFindings,
  };
}

/**
 * Build an explicit, non-promoting import plan from the read-only packet.
 * This is intentionally a report artifact: it never calls the persistence
 * layer and every candidate remains blocked until the named review gates pass.
 */
export function buildResearchImportPlan(packet: Awaited<ReturnType<typeof loadResearchReviewPacket>>) {
  const records = packet.candidates.map((candidate) => {
    const blockers = [
      'Named human reviewer decision is required.',
      candidate.sources.length === 0 ? 'No associated source row is available.' : '',
      candidate.fieldEvidence.length === 0 ? 'No field-level evidence is associated.' : '',
      candidate.qualityFindings.length > 0 ? `${candidate.qualityFindings.length} quality finding(s) require resolution.` : '',
      candidate.unresolvedItems.length > 0 ? `${candidate.unresolvedItems.length} unresolved research item(s) remain.` : '',
      candidate.duplicateConflicts.length > 0 ? 'Historical duplicate relationship requires an explicit decision.' : '',
      candidate.nusConflict ? 'NUS conflict remains quarantined.' : '',
      candidate.historicalSourcesNotReopened ? 'At least one historical source has not been reopened.' : '',
    ].filter(Boolean);
    return {
      stableKey: candidate.stableKey,
      recordType: candidate.recordType,
      canonicalId: candidate.canonicalId,
      originalResearchIds: candidate.originalResearchIds,
      currentState: 'CANDIDATE',
      nextTransition: 'VERIFIED',
      importReady: false,
      approved: false,
      published: false,
      blockers,
    };
  });
  return {
    schema: 'proofpath.v19.import-readiness-plan.v1',
    generatedAt: new Date().toISOString(),
    database_written: false as const,
    import_performed: false as const,
    publication_performed: false as const,
    authorization_required: true,
    policy: packet.policy,
    counts: { ...packet.counts, blocked: records.length },
    transitions: ['CANDIDATE', 'VERIFIED', 'IMPORT_READY', 'APPROVED', 'PUBLISHED'],
    records,
  };
}
