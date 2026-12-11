import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { zipSync, strToU8 } from 'fflate';
import { buildResearchDecisionManifest, buildResearchImportPlan, buildResearchPersistencePayload, loadResearchReviewPacket, researchPreviewRoot, verifyEmbeddedArchiveManifest, verifyHandoffChecksum, verifyPreviewFingerprint, verifyResearchStagingInventory, verifySourceArtifactsAgainstArchive } from '../src/modules/research-review/packet.js';
import { recordDecision, type DecisionRepository } from '../src/modules/catalogue-review/ledger.js';

describe('V19 administrator research review packet', () => {
  it('loads all 71 candidates with separate governance states and no writes', async () => {
    const packet = await loadResearchReviewPacket();
    expect(packet.counts).toMatchObject({ universities: 30, programmes: 25, scholarships: 16, total: 71, reviewRequired: 71, verified: 0, importReady: 0, approved: 0, published: 0 });
    expect(packet.database_written).toBe(false);
    expect(packet.import_performed).toBe(false);
    expect(packet.publication_performed).toBe(false);
    expect(packet.candidates).toHaveLength(71);
    expect(packet.candidates.every((candidate) => candidate.reviewState === 'review_required' && candidate.verificationStatus === 'not_verified' && candidate.importReady === false && candidate.publicStatus === 'unpublished')).toBe(true);
    expect(packet.reconciliation).toMatchObject({
      unresolvedResearch: { sourceRows: 52, candidateRows: 8, candidateCountsByType: { university: 7, programme: 0, scholarship: 1 } },
      duplicateMappings: { previewDeclaredCount: 4, sourceCsvRows: 60, unresolvedSourceRows: 12, candidateConflictRows: 8 },
      sourceReopen: { sourceRows: 206, notReopenedRows: 204, otherReferenceIds: ['NUS-OBS-005', 'NUS-OBS-006'] },
    });
    expect(packet.candidates.every((candidate) => candidate.fieldEvidence.every((row) => Boolean(String(row.entity_id ?? '').trim())))).toBe(true);
    const mext = packet.candidates.find((candidate) => candidate.canonicalId === 'mext-undergraduate');
    expect(mext?.fieldEvidence).toHaveLength(1);
    expect(mext?.fieldEvidence[0]).toMatchObject({ entity_id: 'mext-undergraduate', field_key: 'scholarship_identity' });
    expect(mext?.sourceIds).toEqual(['src-af449bbd8d51badf']);
    expect(mext?.unlinkedSourceIds).toEqual(['mext-2027-bd', 'mext-2027-bd (T1)']);
  });

  it('preserves evidence integrity and labels the older Slice 6.3 packet', async () => {
    const packet = await loadResearchReviewPacket();
    expect(packet.provenance.manifestVerification.hashesPass).toBe(true);
    expect(packet.provenance.archiveManifestVerification).toMatchObject({ fileCount: 44, verifiedCount: 44, hashesPass: true, failures: [] });
    expect(packet.provenance.archiveMirrorMismatches).toEqual(['BATCH1_UNRESOLVED_QUEUE.csv']);
    expect(packet.historicalSlice63.label).toContain('Historical Slice 6.3');
    expect(packet.historicalSlice63.candidateCount).toBe(12);
    expect(packet.historicalSlice63.integrityPass).toBe(true);
    expect(packet.historicalSlice63.sha256sums.failures).toEqual([]);
    expect(packet.counts.nusConflicts).toBeGreaterThan(0);
    expect(packet.nusConflicts.every((row) => row.import_ready === 'no')).toBe(true);
  });

  it('binds reviewer decisions to exact verified ZIP members without treating archive integrity as fact verification', async () => {
    const packet = await loadResearchReviewPacket();
    const manifest = buildResearchDecisionManifest(packet);
    expect(manifest.claims).toHaveLength(71);
    expect(manifest.claims.every((claim) => claim.conflict_status === 'research_review_required')).toBe(true);
    expect(manifest.claims.every((claim) => /^final-handoff\.zip#/.test(claim.source_id) && /^[a-f0-9]{64}$/.test(claim.snapshot_sha256))).toBe(true);
    const candidate = packet.candidates[0];
    const reference = candidate.reviewReference!;
    expect(manifest.claims.find((claim) => claim.claim_id === candidate.stableKey)).toMatchObject({
      entity_id: candidate.canonicalId,
      source_id: reference.sourceId,
      snapshot_sha256: reference.evidenceSha256,
    });
    const repository: DecisionRepository = {
      latest: async () => null,
      find: async () => null,
      list: async () => [],
      append: async (input) => ({ ...input, decision_id: 'decision-fixture', created_at: new Date().toISOString() }),
    };
    await expect(recordDecision(repository, manifest, {
      referenceType: 'claim', referenceId: candidate.stableKey, entityId: candidate.canonicalId,
      sourceId: reference.sourceId, decisionType: 'APPROVE_CLAIM',
      rationale: 'Attempting approval without current field evidence', evidenceSha256: reference.evidenceSha256,
      auditMetadata: {},
    }, 'reviewer-fixture')).rejects.toThrow('cannot be approved');
  });

  it('emits a non-promoting import-readiness plan for every candidate', async () => {
    const plan = buildResearchImportPlan(await loadResearchReviewPacket());
    expect(plan.transitions).toEqual(['CANDIDATE', 'VERIFIED', 'IMPORT_READY', 'APPROVED', 'PUBLISHED']);
    expect(plan.records).toHaveLength(71);
    expect(plan.records.every((record) => record.currentState === 'CANDIDATE' && record.nextTransition === 'VERIFIED' && !record.importReady && !record.approved && !record.published && record.blockers.length > 0)).toBe(true);
    expect(plan.database_written).toBe(false);
    expect(plan.import_performed).toBe(false);
    expect(plan.publication_performed).toBe(false);
  });

  it('builds an integrity-checked, idempotent payload for review-queue staging only', async () => {
    process.env.DATABASE_URL ??= 'postgresql://synthetic:synthetic@127.0.0.1:1/synthetic';
    const { persistencePayloadSchema } = await import('../src/modules/data-lifecycle/persistence.js');
    const payload = await buildResearchPersistencePayload();
    const validated = persistencePayloadSchema.safeParse(payload);
    expect(validated.success).toBe(true);
    expect(payload.idempotencyKey).toBe('v19-research-preview-1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec');
    expect(payload.inputs).toHaveLength(9);
    expect(payload.records).toHaveLength(71);
    expect(payload.records.every((record) => record.reviewState === 'review_required')).toBe(true);
    expect(payload.lineage).toHaveLength(813);
    expect(payload.lineage.every((row) => row.reviewState === 'human_review_required')).toBe(true);
    expect(new Set(payload.lineage.map((row) => `${row.stableKey}\u0000${row.sourcePath}\u0000${row.field}`)).size).toBe(payload.lineage.length);
    expect(payload.lineage.filter((row) => row.field.startsWith('source_id#')).length).toBe(3);
    expect(payload.qualityFindings).toHaveLength(161);
    expect(payload.metadata).toMatchObject({ sourceZipSha256: '1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec', reviewOnly: true, allCandidatesReviewRequired: true, automaticVerification: false, automaticImport: false, automaticApproval: false, automaticPublication: false });
  });

  it('fails closed when the embedded archive manifest is absent or invalid', () => {
    const missing = verifyEmbeddedArchiveManifest(zipSync({ 'evidence.txt': strToU8('evidence') }));
    expect(missing.hashesPass).toBe(false);
    expect(missing.failures).toContain('missing_manifest');

    const content = strToU8('evidence');
    const mismatchedManifest = strToU8(JSON.stringify({ files: [{ path: 'evidence.txt', bytes: content.byteLength, sha256: '0'.repeat(64) }] }));
    const mismatched = verifyEmbeddedArchiveManifest(zipSync({ 'manifest.json': mismatchedManifest, 'evidence.txt': content }));
    expect(mismatched.hashesPass).toBe(false);
    expect(mismatched.failures).toContain('sha256:evidence.txt');
  });

  it('rejects path traversal and unmanifested archive files', () => {
    const content = strToU8('evidence');
    const manifest = strToU8(JSON.stringify({ files: [{ path: '../outside.txt', bytes: content.byteLength, sha256: '0'.repeat(64) }] }));
    const traversal = verifyEmbeddedArchiveManifest(zipSync({ 'manifest.json': manifest, '../outside.txt': content }));
    expect(traversal.hashesPass).toBe(false);
    expect(traversal.failures).toContain('unsafe_manifest_path');
    expect(traversal.failures).toContain('unsafe_archive_path');

    const unmanifestedManifest = strToU8(JSON.stringify({ files: [] }));
    const unmanifested = verifyEmbeddedArchiveManifest(zipSync({ 'manifest.json': unmanifestedManifest, 'extra.txt': content }));
    expect(unmanifested.hashesPass).toBe(false);
    expect(unmanifested.failures).toContain('unmanifested_file:extra.txt');
  });

  it('binds the staging inventory and all source artifacts to the reviewed archive', async () => {
    const previewBytes = await readFile(`${researchPreviewRoot}/candidate_ingestion_preview.json`);
    const preview = JSON.parse(previewBytes.toString('utf8'));
    expect(verifyPreviewFingerprint(previewBytes)).toBe(true);
    expect(verifyPreviewFingerprint(Buffer.concat([previewBytes, Buffer.from(' ')]))).toBe(false);
    expect(verifyResearchStagingInventory(preview)).toMatchObject({ valid: true, failures: [] });
    expect(verifyResearchStagingInventory({ ...preview, records: preview.records.slice(1) }).valid).toBe(false);

    const archivePath = 'catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip';
    const archiveBytes = await readFile(archivePath);
    const archive = verifyEmbeddedArchiveManifest(archiveBytes);
    expect(verifySourceArtifactsAgainstArchive(preview.sourceArtifacts, archive.files)).toMatchObject({ fileCount: 9, verifiedCount: 9, failures: [], hashesPass: true });
    expect(verifySourceArtifactsAgainstArchive([{ ...preview.sourceArtifacts[0], path: 'final-handoff.zip#missing.csv' }], archive.files).hashesPass).toBe(false);
    expect(verifyHandoffChecksum('0'.repeat(64), '0'.repeat(64) + '  final-handoff.zip')).toBe(false);
    expect(verifyEmbeddedArchiveManifest(new Uint8Array()).failures).toContain('invalid_zip');
  });

  it('rejects malformed promotion states in the persistence payload schema', async () => {
    process.env.DATABASE_URL ??= 'postgresql://synthetic:synthetic@127.0.0.1:1/synthetic';
    const { persistencePayloadSchema } = await import('../src/modules/data-lifecycle/persistence.js');
    const payload = await buildResearchPersistencePayload();
    const promoted = { ...payload, records: payload.records.map((record, index) => index === 0 ? { ...record, reviewState: 'approved' } : record) };
    expect(persistencePayloadSchema.safeParse(promoted).success).toBe(false);
    const duplicatedLineage = { ...payload, lineage: [payload.lineage[0], { ...payload.lineage[0] }, ...payload.lineage.slice(2)] };
    expect(persistencePayloadSchema.safeParse(duplicatedLineage).success).toBe(false);
  });
});
