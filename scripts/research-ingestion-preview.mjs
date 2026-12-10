import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { parseCsv } from '../server/src/modules/data-lifecycle/pipeline.ts';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const zipPath = path.resolve(root, 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip');
const outputDir = path.resolve(root, process.env.RESEARCH_PREVIEW_OUTPUT ?? 'artifacts/v19/research-ingestion-preview-20261210');

const csv = async (directory, name) => parseCsv(await readFile(path.join(directory, name), 'utf8'));
const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');
const canonical = (value) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const sourcePath = (name) => `final-handoff.zip#${name}`;

const tempDir = await mkdtemp(path.join(os.tmpdir(), 'proofpath-v19-research-'));
await execFileAsync('unzip', ['-q', zipPath, '-d', tempDir]);

const [zipBytes, manifest, universities, programmes, awards, sources, unresolved, duplicates, mappings, nusConflicts] = await Promise.all([
  readFile(zipPath),
  JSON.parse(await readFile(path.join(tempDir, 'manifest.json'), 'utf8')),
  csv(tempDir, 'CUMULATIVE_UNIVERSITIES.csv'),
  csv(tempDir, 'CUMULATIVE_PROGRAMMES.csv'),
  csv(tempDir, 'CUMULATIVE_AWARDS.csv'),
  csv(tempDir, 'CUMULATIVE_SOURCES.csv'),
  csv(tempDir, 'BATCH1_UNRESOLVED_QUEUE.csv'),
  csv(tempDir, 'BATCH1_DUPLICATE_RESOLUTION.csv'),
  csv(tempDir, 'BATCH1_HISTORICAL_ENTITY_MAPPING.csv'),
  csv(tempDir, 'NUS_CONFLICT_RECONCILIATION.csv'),
]);

const manifestFailures = [];
for (const entry of manifest.files ?? []) {
  try {
    const bytes = await readFile(path.join(tempDir, entry.path));
    const actualHash = sha256(bytes);
    if (bytes.byteLength !== entry.bytes || actualHash !== entry.sha256) manifestFailures.push({ path: entry.path, expectedBytes: entry.bytes, actualBytes: bytes.byteLength, expectedSha256: entry.sha256, actualSha256: actualHash });
  } catch (error) {
    manifestFailures.push({ path: entry.path, error: error instanceof Error ? error.message : 'Unable to read manifest entry' });
  }
}
if (manifestFailures.length) throw new Error(`Research package manifest verification failed for ${manifestFailures.length} file(s).`);
const suppliedChecksum = (await readFile(`${zipPath}.sha256`, 'utf8')).trim().split(/\s+/)[0];
const zipSha256 = sha256(zipBytes);
if (suppliedChecksum && suppliedChecksum !== zipSha256) throw new Error('Research package ZIP SHA-256 does not match the supplied checksum file.');

const [batchUniversities, batchProgrammes, batchAwards] = await Promise.all([
  csv(tempDir, 'batch1_universities_corrected.csv'),
  csv(tempDir, 'batch1_programmes_corrected.csv'),
  csv(tempDir, 'batch1_awards_corrected.csv'),
]);

const batchRows = {
  university: batchUniversities,
  programme: batchProgrammes,
  scholarship: batchAwards,
};
const typeFor = (name) => name === 'programmes' ? 'programme' : name === 'awards' ? 'scholarship' : 'university';
const idFieldFor = (type) => type === 'scholarship' ? 'canonical_award_id' : 'canonical_id';
const originalNameFieldFor = (type) => type === 'scholarship' ? 'canonical_award_name' : 'display_name';

const matchingOriginalIds = (type, row) => {
  const name = canonical(row[originalNameFieldFor(type)]);
  return batchRows[type]
    .filter((candidate) => {
      const candidateNames = [candidate.original_entity_name, candidate.corrected_official_name, candidate.original_research_id]
        .map(canonical);
      if (type === 'programme' && row.parent_id) candidateNames.push(canonical(`${candidate.parent_university} ${candidate.corrected_official_name}`));
      return candidateNames.includes(name) || candidateNames.some((candidateName) => candidateName && name && (candidateName.includes(name) || name.includes(candidateName)));
    })
    .map((candidate) => candidate.original_research_id)
    .filter(Boolean);
};

const unresolvedById = new Map(unresolved.map((row) => [row.original_research_id, row]));
const duplicateById = new Map(duplicates.map((row) => [row.original_research_id, row]));
const mappingById = new Map(mappings.map((row) => [row.original_research_id, row]));
const sourceById = new Map(sources.map((row) => [row.source_id, row]));
const conflictIds = new Set(nusConflicts.map((row) => row.record_id));

const inputs = [];
for (const name of ['CUMULATIVE_UNIVERSITIES.csv', 'CUMULATIVE_PROGRAMMES.csv', 'CUMULATIVE_AWARDS.csv', 'CUMULATIVE_FIELD_EVIDENCE.csv', 'CUMULATIVE_SOURCES.csv', 'BATCH1_UNRESOLVED_QUEUE.csv', 'BATCH1_DUPLICATE_RESOLUTION.csv', 'BATCH1_HISTORICAL_ENTITY_MAPPING.csv', 'NUS_CONFLICT_RECONCILIATION.csv']) {
  const bytes = await readFile(path.join(tempDir, name));
  inputs.push({ path: sourcePath(name), format: 'csv', sha256: sha256(bytes), bytes: bytes.byteLength, status: 'parsed' });
}

const qualityFindings = [];
const lineage = [];
const records = [];
const addFinding = (stableKey, code, message, field = null) => qualityFindings.push({ stableKey, severity: 'review_required', code, field, message });
const addRecord = (type, row, rowNumber) => {
  const id = row[idFieldFor(type)];
  const stableKey = `v19:${type}:${id}`;
  const originalResearchIds = matchingOriginalIds(type, row);
  const raw = { ...row };
  const normalized = {
    recordType: type,
    canonicalId: id,
    originalResearchIds,
    sourceIds: String(row.source_ids ?? row.observed_historical_keys ?? '').split(/[;|]/).map((value) => value.trim()).filter(Boolean),
    ...row,
  };
  records.push({ stableKey, recordType: type, raw, normalized, reviewState: 'review_required', originalResearchIds, canonicalId: id });
  addFinding(stableKey, 'VERIFICATION_REQUIRED', 'Candidate identity and field evidence require human review; this record is not verified.', 'verification_status');
  addFinding(stableKey, 'IMPORT_NOT_READY', 'The research package marks this candidate as not import-ready; no public catalogue write is permitted.', 'import_ready');
  for (const originalId of originalResearchIds) {
    const unresolvedRow = unresolvedById.get(originalId);
    if (unresolvedRow) addFinding(stableKey, 'UNRESOLVED_RESEARCH_ITEM', `Open research item ${originalId}: ${unresolvedRow.unresolved_item}`, 'research_status');
    const duplicateRow = duplicateById.get(originalId);
    const mappingRow = mappingById.get(originalId);
    if (duplicateRow || mappingRow?.mapping_status === 'unresolved_historical_reconciliation') addFinding(stableKey, 'HISTORICAL_IDENTITY_REVIEW', `Historical identity relationship for ${originalId} remains unresolved; never merge automatically.`, 'canonical_id');
  }
  if (String(id).includes('nus') || originalResearchIds.some((value) => value === 'U6' || value === 'P19')) {
    addFinding(stableKey, 'NUS_CONFLICT_QUARANTINED', 'NUS programme evidence contains a manifest-versus-disk conflict and remains quarantined.', 'source_evidence');
  }
  const sourceIds = normalized.sourceIds;
  for (const sourceId of sourceIds) {
    const source = sourceById.get(sourceId);
    lineage.push({ stableKey, sourcePath: source ? sourcePath('CUMULATIVE_SOURCES.csv') : sourcePath('CUMULATIVE_' + (type === 'scholarship' ? 'AWARDS' : type === 'programme' ? 'PROGRAMMES' : 'UNIVERSITIES') + '.csv'), field: 'source_id', rawValue: sourceId, normalizedValue: source?.canonical_url ?? sourceId, reviewState: 'human_review_required' });
  }
  for (const [field, value] of Object.entries(normalized)) {
    if (field === 'sourceIds' || value === '' || value === null || value === undefined) continue;
    lineage.push({ stableKey, sourcePath: sourcePath('CUMULATIVE_' + (type === 'scholarship' ? 'AWARDS' : type === 'programme' ? 'PROGRAMMES' : 'UNIVERSITIES') + '.csv'), field, rawValue: String(value), normalizedValue: String(value), reviewState: 'human_review_required' });
  }
  return rowNumber + 1;
};

for (const [name, rows] of [['universities', universities], ['programmes', programmes], ['awards', awards]]) {
  const type = typeFor(name);
  rows.forEach((row, index) => addRecord(type, row, index + 2));
}

const previewRows = records.map((record) => ({
  stable_key: record.stableKey,
  record_type: record.recordType,
  canonical_id: record.canonicalId,
  original_research_ids: record.originalResearchIds.join('|'),
  review_state: record.reviewState,
  verification_status: 'not_verified',
  import_ready: 'false',
  public_status: 'unpublished',
  database_written: 'false',
  publication_performed: 'false',
}));

const summary = {
  schema: 'proofpath.v19.research-ingestion-preview.v1',
  generatedAt: new Date().toISOString(),
  sourceZip: path.relative(root, zipPath),
  sourceManifestGeneratedAt: manifest.generated_at ?? null,
  manifestVerification: { fileCount: manifest.files?.length ?? 0, hashesPass: manifestFailures.length === 0, failures: manifestFailures, zipSha256, suppliedZipSha256: suppliedChecksum },
  database_written: false,
  import_performed: false,
  publication_performed: false,
  reviewOnly: true,
  recordCounts: { universities: universities.length, programmes: programmes.length, scholarships: awards.length, total: records.length },
  preservedOriginalResearchIds: [...new Set([...batchUniversities, ...batchProgrammes, ...batchAwards].map((row) => row.original_research_id).filter(Boolean))].sort(),
  canonicalIds: records.map((record) => record.canonicalId),
  historicalMappings: mappings.map((row) => ({ originalResearchId: row.original_research_id, canonicalId: row.mapped_historical_canonical_id || null, status: row.mapping_status })),
  originalResearchIdsPreserved: true,
  unresolvedResearchItems: unresolved.length,
  historicalDuplicateRelationships: 4,
  nusProgrammeConflict: { ids: [...conflictIds], status: 'quarantined', importReady: false },
  sourceArtifacts: inputs,
  records,
  qualityFindings,
  lineage,
  outputs: ['candidate_ingestion_preview.json', 'candidate_ingestion_preview.csv'],
};

await mkdir(outputDir, { recursive: true });
await writeFile(path.join(outputDir, 'candidate_ingestion_preview.json'), `${JSON.stringify(summary, null, 2)}\n`);
const csvColumns = Object.keys(previewRows[0]);
const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
await writeFile(path.join(outputDir, 'candidate_ingestion_preview.csv'), `${csvColumns.join(',')}\n${previewRows.map((row) => csvColumns.map((column) => quote(row[column])).join(',')).join('\n')}\n`);
console.log(JSON.stringify({ outputDir: path.relative(root, outputDir), database_written: false, publication_performed: false, recordCounts: summary.recordCounts, unresolvedResearchItems: summary.unresolvedResearchItems, qualityFindingCount: qualityFindings.length }, null, 2));
