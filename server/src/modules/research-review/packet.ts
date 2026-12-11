import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { parseCsv } from '../data-lifecycle/pipeline.js';
import { loadVerifiedSnapshotHashes } from '../catalogue-review/source-integrity.js';

export const researchPreviewRoot = path.resolve(process.cwd(), 'research-preview');
export const researchHandoffRoot = path.resolve(process.cwd(), 'research-handoff');
export const historicalWorkbenchRoot = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');
const originalHandoffArchivePath = path.resolve(process.cwd(), 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip');
const expectedHandoffChecksumPath = `${originalHandoffArchivePath}.sha256`;
const expectedHandoffSha256 = '1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec';
const expectedPreviewSha256 = '55bb3d0621ef09cc078c5a3d9dc20598c7fd43dbadaf7d77dc94a427594a2f64';
const expectedHandoffFileCount = 44;
const maxHandoffArchiveBytes = 1_000_000;
const handoffMirrorFiles = [
  'CUMULATIVE_SOURCES.csv',
  'CUMULATIVE_FIELD_EVIDENCE.csv',
  'BATCH1_UNRESOLVED_QUEUE.csv',
  'BATCH1_DUPLICATE_RESOLUTION.csv',
  'NUS_CONFLICT_RECONCILIATION.csv',
];

const json = async <T>(file: string) => JSON.parse(await readFile(file, 'utf8')) as T;
const csvFromArchive = <T>(files: Record<string, Uint8Array>, name: string) => {
  const data = files[name];
  if (!data) throw new Error(`The verified research ZIP is missing ${name}.`);
  return parseCsv(Buffer.from(data).toString('utf8')) as T;
};

type EmbeddedManifestFile = { path: string; bytes: number; sha256: string };
type EmbeddedManifest = { files?: EmbeddedManifestFile[] };
type EmbeddedArchiveVerification = {
  fileCount: number;
  verifiedCount: number;
  failures: string[];
  hashesPass: boolean;
  files: Record<string, Uint8Array>;
};

function safeArchivePath(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.trim() !== value || value.includes('\\') || value.includes('\0')) return false;
  if (value.startsWith('/') || path.posix.normalize(value) !== value) return false;
  return value.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

/** Verify every file listed in the original ZIP's own manifest before staging. */
export function verifyEmbeddedArchiveManifest(archiveBytes: Uint8Array): EmbeddedArchiveVerification {
  const failures: string[] = [];
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(archiveBytes);
  } catch {
    return { fileCount: 0, verifiedCount: 0, failures: ['invalid_zip'], hashesPass: false, files: {} };
  }

  const manifestBytes = Object.hasOwn(files, 'manifest.json') ? files['manifest.json'] : undefined;
  if (!manifestBytes) return { fileCount: 0, verifiedCount: 0, failures: ['missing_manifest'], hashesPass: false, files };
  let manifest: EmbeddedManifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as EmbeddedManifest;
  } catch {
    return { fileCount: 0, verifiedCount: 0, failures: ['invalid_manifest_json'], hashesPass: false, files };
  }
  if (!Array.isArray(manifest.files)) return { fileCount: 0, verifiedCount: 0, failures: ['invalid_manifest_files'], hashesPass: false, files };

  const listedPaths = new Set<string>();
  let verifiedCount = 0;
  for (const entry of manifest.files) {
    if (!entry || !safeArchivePath(entry.path) || entry.path === 'manifest.json') {
      failures.push('unsafe_manifest_path');
      continue;
    }
    if (listedPaths.has(entry.path)) {
      failures.push('duplicate_manifest_path');
      continue;
    }
    listedPaths.add(entry.path);
    const data = Object.hasOwn(files, entry.path) ? files[entry.path] : undefined;
    if (!data) {
      failures.push(`missing_file:${entry.path}`);
      continue;
    }
    if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || entry.bytes !== data.byteLength) {
      failures.push(`byte_count:${entry.path}`);
      continue;
    }
    if (typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(entry.sha256)) {
      failures.push(`invalid_sha256:${entry.path}`);
      continue;
    }
    const actual = createHash('sha256').update(data).digest('hex');
    if (actual !== entry.sha256.toLowerCase()) {
      failures.push(`sha256:${entry.path}`);
      continue;
    }
    verifiedCount += 1;
  }

  const archivePaths = Object.keys(files);
  for (const archivePath of archivePaths) {
    if (!safeArchivePath(archivePath)) failures.push('unsafe_archive_path');
    if (archivePath !== 'manifest.json' && !listedPaths.has(archivePath)) failures.push(`unmanifested_file:${archivePath}`);
  }
  if (manifest.files.length !== expectedHandoffFileCount) failures.push('manifest_file_count');
  if (archivePaths.length !== manifest.files.length + 1) failures.push('archive_file_count');

  return {
    fileCount: manifest.files.length,
    verifiedCount,
    failures,
    hashesPass: failures.length === 0 && verifiedCount === expectedHandoffFileCount,
    files,
  };
}

export function verifyHandoffChecksum(archiveSha256: string, checksumContents: string) {
  const match = checksumContents.trim().match(/^([a-f0-9]{64})\s+final-handoff\.zip$/i);
  return archiveSha256 === expectedHandoffSha256
    && match?.[1].toLowerCase() === expectedHandoffSha256;
}

export function verifyPreviewFingerprint(previewBytes: Uint8Array) {
  return createHash('sha256').update(previewBytes).digest('hex') === expectedPreviewSha256;
}

export function verifySourceArtifactsAgainstArchive(sourceArtifacts: Array<Record<string, unknown>>, archiveFiles: Record<string, Uint8Array>) {
  const failures: string[] = [];
  let verifiedCount = 0;
  for (const artifact of sourceArtifacts) {
    const artifactPath = text(artifact.path);
    const archivePath = artifactPath.startsWith('final-handoff.zip#') ? artifactPath.slice('final-handoff.zip#'.length) : '';
    if (!safeArchivePath(archivePath)) {
      failures.push('unsafe_source_artifact_path');
      continue;
    }
    const data = Object.hasOwn(archiveFiles, archivePath) ? archiveFiles[archivePath] : undefined;
    const bytes = Number(artifact.bytes);
    const hash = text(artifact.sha256).toLowerCase();
    if (!data || !Number.isSafeInteger(bytes) || data.byteLength !== bytes || !/^[a-f0-9]{64}$/.test(hash)
      || createHash('sha256').update(data).digest('hex') !== hash || artifact.status !== 'parsed') {
      failures.push(`source_artifact:${archivePath || 'invalid_path'}`);
      continue;
    }
    verifiedCount += 1;
  }
  return { fileCount: sourceArtifacts.length, verifiedCount, failures, hashesPass: sourceArtifacts.length === 9 && verifiedCount === 9 && failures.length === 0 };
}

export function verifyResearchStagingInventory(preview: Preview) {
  const typeCounts = preview.records.reduce((counts, record) => {
    if (record.recordType in counts) counts[record.recordType as keyof typeof counts] += 1;
    return counts;
  }, { university: 0, programme: 0, scholarship: 0 });
  const failures: string[] = [];
  if (!preview.reviewOnly || preview.database_written !== false || preview.import_performed !== false || preview.publication_performed !== false) failures.push('governance_flags');
  if (typeCounts.university !== 30 || typeCounts.programme !== 25 || typeCounts.scholarship !== 16
    || preview.recordCounts.universities !== 30 || preview.recordCounts.programmes !== 25 || preview.recordCounts.scholarships !== 16
    || preview.records.length !== 71 || preview.recordCounts.total !== 71) failures.push('candidate_counts');
  if (new Set(preview.records.map((record) => record.stableKey)).size !== 71 || preview.records.some((record) => record.reviewState !== 'review_required')) failures.push('candidate_states_or_keys');
  if (preview.sourceArtifacts.length !== 9 || preview.lineage.length !== 813 || preview.qualityFindings.length !== 161) failures.push('evidence_counts');
  return { valid: failures.length === 0, failures, counts: { ...typeCounts, total: preview.records.length, sourceArtifacts: preview.sourceArtifacts.length, lineage: preview.lineage.length, qualityFindings: preview.qualityFindings.length } };
}

async function readVerifiedResearchPreview() {
  const [previewBytes, archiveBytes, checksumContents] = await Promise.all([
    readFile(path.join(researchPreviewRoot, 'candidate_ingestion_preview.json')),
    readFile(originalHandoffArchivePath),
    readFile(expectedHandoffChecksumPath, 'utf8'),
  ]);
  if (archiveBytes.byteLength > maxHandoffArchiveBytes) throw new Error('The preserved research ZIP exceeds its verified size limit.');
  if (!verifyPreviewFingerprint(previewBytes)) throw new Error('The preserved research preview does not match its reviewed fingerprint.');
  const archiveSha256 = createHash('sha256').update(archiveBytes).digest('hex');
  if (!verifyHandoffChecksum(archiveSha256, checksumContents)) throw new Error('The preserved research ZIP does not match its reviewed checksum.');
  const archiveVerification = verifyEmbeddedArchiveManifest(archiveBytes);
  if (!archiveVerification.hashesPass) throw new Error('The preserved research ZIP failed its embedded manifest checks.');

  const preview = JSON.parse(previewBytes.toString('utf8')) as Preview;
  if (preview.manifestVerification.fileCount !== expectedHandoffFileCount
    || preview.manifestVerification.zipSha256.toLowerCase() !== expectedHandoffSha256
    || preview.manifestVerification.suppliedZipSha256.toLowerCase() !== expectedHandoffSha256
    || !preview.manifestVerification.hashesPass
    || preview.manifestVerification.failures.length > 0) {
    throw new Error('The preserved research preview metadata does not match its reviewed archive.');
  }

  const artifactVerification = verifySourceArtifactsAgainstArchive(preview.sourceArtifacts, archiveVerification.files);
  if (!artifactVerification.hashesPass) throw new Error('The research preview source-artifact list does not match the original ZIP.');

  const mirrorChecks = await Promise.all(handoffMirrorFiles.map(async (name) => {
    const archived = archiveVerification.files[name];
    if (!archived) return name;
    try {
      const mirror = await readFile(path.join(researchHandoffRoot, name));
      return mirror.byteLength === archived.byteLength
        && createHash('sha256').update(mirror).digest('hex') === createHash('sha256').update(archived).digest('hex') ? null : name;
    } catch {
      return name;
    }
  }));
  const mirrorMismatches = mirrorChecks.filter((name): name is string => Boolean(name));

  return {
    preview,
    archiveSha256,
    archiveHashPass: true,
    archiveFiles: archiveVerification.files,
    mirrorMismatches,
    archiveVerification: {
      fileCount: archiveVerification.fileCount,
      verifiedCount: archiveVerification.verifiedCount,
      failures: archiveVerification.failures,
      hashesPass: archiveVerification.hashesPass,
    },
  };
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
  const { preview, archiveSha256, archiveHashPass, archiveVerification, archiveFiles, mirrorMismatches } = await readVerifiedResearchPreview();
  const [snapshotManifest, sha256sums, verifiedSnapshots] = await Promise.all([
    json<{ files?: Array<Record<string, unknown>> }>(path.join(historicalWorkbenchRoot, 'snapshot_hash_manifest.json')),
    verifySha256Sums(),
    loadVerifiedSnapshotHashes(historicalWorkbenchRoot),
  ]);
  const sources = csvFromArchive<SourceRow[]>(archiveFiles, 'CUMULATIVE_SOURCES.csv');
  const fieldEvidence = csvFromArchive<EvidenceRow[]>(archiveFiles, 'CUMULATIVE_FIELD_EVIDENCE.csv');
  const unresolved = csvFromArchive<Array<Record<string, string>>>(archiveFiles, 'BATCH1_UNRESOLVED_QUEUE.csv');
  const duplicates = csvFromArchive<Array<Record<string, string>>>(archiveFiles, 'BATCH1_DUPLICATE_RESOLUTION.csv');
  const nusConflicts = csvFromArchive<Array<Record<string, string>>>(archiveFiles, 'NUS_CONFLICT_RECONCILIATION.csv');
  const sourceById = new Map(sources.map((row) => [row.source_id, row]));
  const sourceArtifactByPath = new Map(preview.sourceArtifacts.map((artifact) => [text(artifact.path), artifact] as const));
  const candidates = preview.records.map((record) => {
    const normalized = record.normalized;
    const originalIds = new Set(record.originalResearchIds);
    const directSourceIds = new Set(list(normalized.sourceIds));
    const candidateEntityIds = new Set([record.canonicalId, text(normalized.canonicalId), ...originalIds].map(text).filter(Boolean));
    const evidence = fieldEvidence.filter((row) => {
      const entityId = text(row.entity_id);
      return entityId && candidateEntityIds.has(entityId) && text(row.field_key).toLowerCase() !== 'audit_disposition_only';
    });
    const sourceIds = [...new Set(evidence.map((row) => text(row.source_id)).filter(Boolean))];
    const unlinkedSourceIds = [...directSourceIds].filter((id) => !sourceIds.includes(id));
    const sourceRows = sourceIds.map((id) => sourceById.get(id)).filter((row): row is SourceRow => Boolean(row));
    const unlinkedSourceRows = unlinkedSourceIds.map((id) => sourceById.get(id)).filter((row): row is SourceRow => Boolean(row));
    const historicalSourcesNotReopened = sourceRows.some((row) => /not[_ ]reopened|historical_source_not_reopened/i.test(`${row.reconciliation_access_status} ${row.last_v3_access_status} ${row.source_note}`));
    const unresolvedItems = unresolved.filter((row) => originalIds.has(row.original_research_id));
    const duplicateConflicts = duplicates.filter((row) => originalIds.has(row.original_research_id));
    const nus = nusConflicts.filter((row) => row.record_id === record.canonicalId || row.record_id === text(normalized.canonical_id) || originalIds.has(row.record_id));
    const lineage = preview.lineage.filter((row) => row.stableKey === record.stableKey);
    const reviewSourcePath = lineage.map((row) => text(row.sourcePath)).find((sourcePath) => sourceArtifactByPath.has(sourcePath)) ?? '';
    const reviewSourceArtifact = reviewSourcePath ? sourceArtifactByPath.get(reviewSourcePath) : undefined;
    const reviewReference = reviewSourceArtifact
      ? {
          referenceType: 'claim' as const,
          referenceId: record.stableKey,
          entityId: record.canonicalId,
          sourceId: reviewSourcePath,
          evidenceSha256: text(reviewSourceArtifact.sha256).toLowerCase(),
          approvalBlocked: true as const,
          approvalBlockReason: 'The handoff manifest verifies file integrity only. This candidate is still review-required; approval needs current, field-level source evidence.',
          duplicateReferenceIds: duplicateConflicts.map((_issue, index) => `${record.stableKey}:duplicate:${index + 1}`),
        }
      : null;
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
      unlinkedSourceIds,
      unlinkedSources: unlinkedSourceRows,
      fieldEvidence: evidence,
      lineage,
      qualityFindings: preview.qualityFindings.filter((row) => row.stableKey === record.stableKey),
      unresolvedItems,
      duplicateConflicts,
      nusConflict: nus[0] ?? null,
      reviewReference,
    };
  });
  const isHistoricalSource = (row: SourceRow) => /not[_ ]reopened|historical_source_not_reopened/i.test(`${row.reconciliation_access_status} ${row.last_v3_access_status} ${row.source_note}`);
  const historicalSources = sources.filter(isHistoricalSource).length;
  const unresolvedDuplicateRows = duplicates.filter((row) => row.mapping_status === 'unresolved_historical_reconciliation' || row.duplicate_resolution === 'unresolved_historical_reconciliation');
  const reconciliation = {
    unresolvedResearch: {
      sourceRows: unresolved.length,
      candidateRows: candidates.filter((candidate) => candidate.unresolvedItems.length > 0).length,
      candidateCountsByType: {
        university: candidates.filter((candidate) => candidate.recordType === 'university' && candidate.unresolvedItems.length > 0).length,
        programme: candidates.filter((candidate) => candidate.recordType === 'programme' && candidate.unresolvedItems.length > 0).length,
        scholarship: candidates.filter((candidate) => candidate.recordType === 'scholarship' && candidate.unresolvedItems.length > 0).length,
      },
    },
    duplicateMappings: {
      previewDeclaredCount: preview.historicalDuplicateRelationships,
      sourceCsvRows: duplicates.length,
      unresolvedSourceRows: unresolvedDuplicateRows.length,
      candidateConflictRows: candidates.reduce((total, candidate) => total + candidate.duplicateConflicts.length, 0),
      unresolvedOriginalResearchIds: [...new Set(unresolvedDuplicateRows.map((row) => text(row.original_research_id)).filter(Boolean))].sort(),
    },
    sourceReopen: {
      sourceRows: sources.length,
      notReopenedRows: historicalSources,
      otherReferenceIds: sources.filter((row) => !isHistoricalSource(row)).map((row) => text(row.source_id)).filter(Boolean).sort(),
    },
  };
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
    reconciliation,
    provenance: { generatedAt: preview.generatedAt, sourceZip: preview.sourceZip, manifestVerification: { ...preview.manifestVerification, hashesPass: preview.manifestVerification.hashesPass && archiveHashPass && archiveVerification.hashesPass, archiveHashPass, archiveSha256 }, archiveManifestVerification: archiveVerification, archiveMirrorMismatches: mirrorMismatches, sourceArtifacts: preview.sourceArtifacts, previewFiles: ['research-preview/candidate_ingestion_preview.json', 'research-preview/candidate_ingestion_preview.csv'], handoffFiles: ['catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip#CUMULATIVE_SOURCES.csv', 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip#CUMULATIVE_FIELD_EVIDENCE.csv', 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip#BATCH1_UNRESOLVED_QUEUE.csv', 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip#BATCH1_DUPLICATE_RESOLUTION.csv', 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip#NUS_CONFLICT_RECONCILIATION.csv'] },
    historicalSlice63: { label: 'Historical Slice 6.3 reviewer workbench', candidateCount: 12, packagePath: 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207', sha256sums, snapshotManifestFiles: snapshotManifest.files?.length ?? 0, verifiedSnapshotHashes: verifiedSnapshots.size, integrityPass: sha256sums.allPass && verifiedSnapshots.size === (snapshotManifest.files?.length ?? 0), persistenceEnabled: false },
    unresolved,
    duplicateConflicts: duplicates,
    nusConflicts,
    candidates,
  };
}

/** Trusted references for the existing append-only ledger, derived only from archive members
 * whose bytes passed the original ZIP manifest and SHA-256 verification above. */
export function buildResearchDecisionManifest(packet: Awaited<ReturnType<typeof loadResearchReviewPacket>>) {
  const claims = packet.candidates.flatMap((candidate) => candidate.reviewReference ? [{
    claim_id: candidate.reviewReference.referenceId,
    entity_id: candidate.reviewReference.entityId,
    source_id: candidate.reviewReference.sourceId,
    snapshot_sha256: candidate.reviewReference.evidenceSha256,
    // Archive integrity does not verify the university/programme fact itself.
    conflict_status: 'research_review_required',
  }] : []);
  const duplicates = packet.candidates.flatMap((candidate) => candidate.reviewReference
    ? candidate.duplicateConflicts.map((issue, index) => ({
        issue_id: `${candidate.stableKey}:duplicate:${index + 1}`,
        canonical_entity_id: candidate.canonicalId,
        source_ids: candidate.reviewReference!.sourceId,
        unresolved_conflicts: candidate.nusConflict
          ? `NUS_CONFLICT_QUARANTINED: ${text(candidate.nusConflict.reason) || 'preserve pending owner review'}`
          : text(issue.duplicate_resolution || issue.identity_reason || 'unresolved_historical_reconciliation'),
      }))
    : []);
  const sources = [...new Map(claims.map((claim) => [claim.source_id, { source_id: claim.source_id, snapshot_sha256: claim.snapshot_sha256 }])).values()];
  return { claims, duplicates, sources };
}


/** Build a deterministic, review-only persistence payload from the exact original handoff.
 * This stages candidates, source hashes, field lineage and quality findings; it never
 * creates catalogue rows or advances verification, approval or publication states.
 */
export async function buildResearchPersistencePayload() {
  const { preview, archiveSha256, archiveHashPass, archiveVerification } = await readVerifiedResearchPreview();
  if (!preview.reviewOnly || !preview.manifestVerification.hashesPass || !archiveHashPass || !archiveVerification.hashesPass || preview.manifestVerification.failures.length > 0) {
    throw new Error('The original research handoff failed its integrity checks; no candidates can be staged.');
  }
  if (!verifyResearchStagingInventory(preview).valid) {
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
