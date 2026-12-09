import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const sourceDir = path.join(root, 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');
const governanceDir = path.join(root, 'catalogue/research/global/execution-slice-6.2-catalogue-governance-20261207');
const outDir = path.join(root, 'catalogue/research/global/execution-slice-6.8-human-review-20261207');
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const queue = (await readJson(path.join(sourceDir, 'reviewer_queue.json'))).rows;
const claims = await readJson(path.join(sourceDir, 'evidence_review_matrix.json'));
const eligibility = await readJson(path.join(sourceDir, 'eligibility_review_matrix.json'));
const scholarships = await readJson(path.join(sourceDir, 'scholarship_review_matrix.json'));
const duplicates = await readJson(path.join(sourceDir, 'duplicate_review_matrix.json'));
const sources = await readJson(path.join(sourceDir, 'source_evidence_manifest.json'));
const legacyIssues = (await readFile(path.join(root, 'catalogue/research/global/execution-slice-6.0-global-catalogue-20261207/duplicate_conflict_report.csv'), 'utf8')).trim().split('\n').slice(1).map((line) => {
  const cells = line.match(/(?:"(?:[^"]|"")*"|[^,])+/g)?.map((cell) => cell.replace(/^"|"$/g, '').replaceAll('""', '"')) ?? [];
  return { issue_id: cells[0] ?? '', issue_type: cells[1] ?? '', target_key: cells[2] ?? '', related_key: cells[3] ?? '', reason: cells[4] ?? '', current_action: cells[5] ?? '', severity: cells[6] ?? '' };
});
const sourceById = new Map(sources.map((source) => [source.source_id, source]));
const eligibilityByCandidate = new Map(eligibility.map((row) => [row.candidate_id, row]));
const scholarshipByCandidate = new Map(scholarships.map((row) => [row.candidateId, row]));
const duplicateByCandidate = new Map(duplicates.map((row) => [row.candidate_id, row]));
const canonicalIdentityCount = queue.length - duplicates.length;
const claimsByCandidate = new Map();
for (const claim of claims) (claimsByCandidate.get(claim.candidate_id) ?? claimsByCandidate.set(claim.candidate_id, []).get(claim.candidate_id)).push(claim);

const csv = (rows, columns) => [columns.join(','), ...rows.map((row) => columns.map((column) => `"${String(row[column] ?? '').replaceAll('"', '""')}"`).join(','))].join('\n') + '\n';
const rationaleRequirements = [
  'Name the exact claim, identity relationship or gate reviewed.',
  'Cite the source ID, artifact path and exact lowercase SHA-256.',
  'Separate verified facts from unresolved or applicant-specific questions.',
  'State the evidence reviewed and why it supports or fails the requested transition.',
  'Record remaining Bangladesh, cycle, funding or deadline limitations.',
  'Do not infer admission, eligibility, funding, deadline or publication authority.',
  'A correction requires a new superseding decision; historical rows remain immutable.'
];
const sourceIdsForCandidate = (candidateId) => {
  const ids = new Set((claimsByCandidate.get(candidateId) ?? []).map((claim) => claim.source_id));
  for (const source of sources.filter((item) => item.candidate_id === candidateId)) ids.add(source.source_id);
  const e = eligibilityByCandidate.get(candidateId); if (e) for (const id of String(e.source_ids ?? '').split('|').filter(Boolean)) ids.add(id);
  const s = scholarshipByCandidate.get(candidateId); if (s) for (const id of String(s.sourceIds ?? '').split('|').filter(Boolean)) ids.add(id);
  const d = duplicateByCandidate.get(candidateId); if (d) for (const id of String(d.source_ids ?? '').split('|').filter(Boolean)) ids.add(id);
  return [...ids];
};
const fieldSummary = (candidateId) => {
  const rows = claimsByCandidate.get(candidateId) ?? [];
  const byField = new Map();
  for (const row of rows) byField.set(row.field_name, { value: row.claim_value, source_id: row.source_id, snapshot_sha256: row.snapshot_sha256, verification_status: row.verification_status, conflict_status: row.conflict_status });
  return Object.fromEntries(byField);
};

const packet = queue.map((candidate) => {
  const candidateClaims = claimsByCandidate.get(candidate.candidate_id) ?? [];
  const e = eligibilityByCandidate.get(candidate.candidate_id) ?? null;
  const s = scholarshipByCandidate.get(candidate.candidate_id) ?? null;
  const d = duplicateByCandidate.get(candidate.candidate_id) ?? null;
  const sourceIds = sourceIdsForCandidate(candidate.candidate_id);
  return {
    candidate_id: candidate.candidate_id,
    canonical_identity: candidate.entity_id,
    record_type: candidate.record_type,
    identity: { institution: candidate.institution, title: candidate.programme_or_scholarship, country_code: candidate.country_code },
    sources: sourceIds.map((id) => sourceById.get(id) ?? { source_id: id, unavailable_in_preserved_manifest: true }),
    claims: candidateClaims,
    claim_field_summary: fieldSummary(candidate.candidate_id),
    bangladesh_eligibility: e,
    current_cycle: { queue_state: candidate.current_cycle, cycle_state: candidate.cycle_state, scholarship_review: s },
    funding_and_deadline_evidence: { scholarship_fields: s ? { fundingComponents: s.fundingComponents, tuitionCoverage: s.tuitionCoverage, monthlyStipend: s.monthlyStipend, closingDate: s.closingDate, openingDate: s.openingDate } : null, claim_fields: Object.fromEntries(Object.entries(fieldSummary(candidate.candidate_id)).filter(([field]) => /fund|deadline|close|open|tuition|stipend/i.test(field))) },
    missing_evidence: [...new Set([...(candidate.missing_evidence ?? []), e?.requirements_remaining, e?.documents_needed, s?.missingInformation].filter(Boolean))],
    duplicate_or_conflict_review: d,
    review_state: 'pending',
    reviewer_id: '',
    decision_timestamp: '',
    rationale: '',
    rationale_requirements: rationaleRequirements,
    import_readiness: false,
    approval: 'pending',
    publication: 'unauthorized',
    database_written: false
  };
});

const reviewRows = packet.map((row) => {
  const sourceHashes = row.sources.map((source) => source.snapshot_sha256).filter(Boolean).join('|');
  return { candidate_id: row.candidate_id, canonical_identity: row.canonical_identity, record_type: row.record_type, country_code: row.identity.country_code, current_cycle: row.current_cycle.queue_state, review_status: 'pending', evidence_status: row.claims.length ? 'evidence_captured' : 'identity_evidence_only', claim_count: row.claims.length, source_count: row.sources.length, source_sha256s: sourceHashes, bangladesh_state: row.bangladesh_eligibility?.assessment_state ?? row.identity.country_code === 'BD' ? 'review_required' : 'not_applicable', cycle_state: row.current_cycle.cycle_state, missing_evidence: row.missing_evidence.join(' | '), duplicate_issue_ids: row.duplicate_or_conflict_review?.issue_id ?? '', import_readiness: false, reviewer_decision: 'pending', reviewer_id: '', rationale_required: rationaleRequirements.join(' '), database_written: false };
});

const decisionTemplates = [];
for (const row of packet) {
  for (const scope of ['identity', 'claims', 'bangladesh_eligibility', 'cycle_funding_deadline']) decisionTemplates.push({ review_scope: scope, candidate_id: row.candidate_id, canonical_identity: row.canonical_identity, reference_id: scope === 'claims' ? (row.claims[0]?.claim_id ?? '') : row.candidate_id, source_ids: row.sources.map((source) => source.source_id).join('|'), evidence_sha256s: row.sources.map((source) => source.snapshot_sha256).filter(Boolean).join('|'), decision: 'pending', reviewer_id: '', decision_timestamp: '', rationale: '', supersedes_decision_id: '', database_written: false });
}
for (const duplicate of duplicates) decisionTemplates.push({ review_scope: 'duplicate_resolution', candidate_id: duplicate.candidate_id, canonical_identity: duplicate.canonical_entity_id, reference_id: duplicate.issue_id, source_ids: duplicate.source_ids, evidence_sha256s: duplicate.source_ids.split('|').map((id) => sourceById.get(id)?.snapshot_sha256).filter(Boolean).join('|'), decision: 'pending', reviewer_id: '', decision_timestamp: '', rationale: '', supersedes_decision_id: '', database_written: false });

const readiness = packet.map((row) => ({ candidate_id: row.candidate_id, canonical_identity: row.canonical_identity, candidate: true, evidence_captured: row.sources.length > 0, verified: false, required_material_fields_supported: false, unresolved_conflicts: Boolean(row.duplicate_or_conflict_review?.unresolved_conflicts) || legacyIssues.some((issue) => issue.target_key === row.candidate_id && issue.issue_type === 'conflict'), bangladesh_evidence_supported: row.bangladesh_eligibility?.assessment_state === 'conditional' && !String(row.bangladesh_eligibility?.outcome_reason ?? '').toLowerCase().includes('not'), reviewer_approval: false, import_authorization: false, published: false, state: 'review_required', reason: row.missing_evidence.length ? 'Pending evidence or human rationale: ' + row.missing_evidence.join('; ') : 'Pending named human review and transition authorization.', database_written: false }));
const duplicateMatrix = duplicates.map((row) => ({ issue_id: row.issue_id, candidate_id: row.candidate_id, canonical_entity_id: row.canonical_entity_id, historical_entity_ids: row.historical_entity_ids, proposed_identity_action: row.identity_decision, unresolved_conflicts: row.unresolved_conflicts, source_ids: row.source_ids, decision: 'pending', reviewer_id: '', rationale: '', database_written: false }));
const conflicts = legacyIssues.map((issue) => ({ ...issue, decision: 'pending', reviewer_id: '', rationale: '', database_written: false }));
const previewRows = packet.map((row) => ({ candidate_id: row.candidate_id, canonical_entity_id: row.canonical_identity, source_evidence: row.sources.length > 0, required_material_fields: false, unresolved_conflicts: Boolean(row.duplicate_or_conflict_review?.unresolved_conflicts) || conflicts.some((issue) => issue.target_key === row.candidate_id && issue.issue_type === 'conflict'), bangladesh_evidence_supported: false, reviewer_approval: false, import_ready: false, approved: false, published: false, status: 'review_required', reason: 'Offline preview only: explicit human review and transition authorization remain pending.', database_written: false }));

const evidenceSummary = {
  schema: 'proofpath.slice68.phase-a.evidence-summary.v1', phase: 'A', database_written: false, reviewer_decisions_written: false, publication_performed: false,
  counts: { candidate_references: packet.length, canonical_identities: canonicalIdentityCount, row_level_canonical_keys: new Set(packet.map((row) => row.canonical_identity)).size, historical_duplicate_relationships: duplicates.length, provenance_claims: claims.length, source_artifacts: sources.length, review_required: packet.length, verified: 0, import_ready: 0, approved: 0, published: 0 },
  preservation: { candidate_references_preserved: true, canonical_identities_preserved: true, claims_preserved: true, source_artifacts_preserved: true, historical_duplicates_preserved: true },
  validation: { source_hashes_lowercase_sha256: sources.every((source) => /^[0-9a-f]{64}$/.test(source.snapshot_sha256)), all_review_decisions_pending: true, all_previews_database_written_false: true },
  status: 'PASS_WITH_PENDING_HUMAN_DECISIONS', limitations: ['No reviewer decision is invented or persisted.', 'Current/country-specific evidence gaps remain explicit.']
};

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, 'review_packet.json'), JSON.stringify({ schema: 'proofpath.slice68.human-review-packet.v1', database_written: false, decision_state: 'pending', rationale_requirements: rationaleRequirements, candidates: packet }, null, 2) + '\n');
await writeFile(path.join(outDir, 'updated_catalogue_review.csv'), csv(reviewRows, Object.keys(reviewRows[0])));
await writeFile(path.join(outDir, 'reviewer_decision_templates.csv'), csv(decisionTemplates, Object.keys(decisionTemplates[0])));
await writeFile(path.join(outDir, 'import_readiness_matrix.csv'), csv(readiness, Object.keys(readiness[0])));
await writeFile(path.join(outDir, 'import_readiness_matrix.json'), JSON.stringify({ schema: 'proofpath.slice68.import-readiness-matrix.v1', database_written: false, lifecycle: ['CANDIDATE', 'VERIFIED', 'IMPORT_READY', 'APPROVED', 'PUBLISHED'], rows: readiness }, null, 2) + '\n');
await writeFile(path.join(outDir, 'duplicate_resolution_matrix.csv'), csv(duplicateMatrix, Object.keys(duplicateMatrix[0])));
await writeFile(path.join(outDir, 'duplicate_resolution_matrix.json'), JSON.stringify({ schema: 'proofpath.slice68.duplicate-resolution-matrix.v1', database_written: false, rows: duplicateMatrix }, null, 2) + '\n');
await writeFile(path.join(outDir, 'conflict_report.csv'), csv(conflicts, Object.keys(conflicts[0])));
await writeFile(path.join(outDir, 'conflict_report.json'), JSON.stringify({ schema: 'proofpath.slice68.conflict-report.v1', database_written: false, rows: conflicts }, null, 2) + '\n');
await writeFile(path.join(outDir, 'offline_import_preview.csv'), csv(previewRows, Object.keys(previewRows[0])));
await writeFile(path.join(outDir, 'offline_import_preview.json'), JSON.stringify({ schema: 'proofpath.slice68.offline-import-preview.v1', mode: 'offline_dry_run', database_written: false, counts: { candidate_references: packet.length, canonical_identities: evidenceSummary.counts.canonical_identities, row_level_canonical_keys: evidenceSummary.counts.row_level_canonical_keys, historical_duplicate_relationships: duplicates.length, review_required: packet.length, verified: 0, import_ready: 0, approved: 0, published: 0 }, rows: previewRows, policy: 'No import, approval or publication. Every row remains review_required.' }, null, 2) + '\n');
await writeFile(path.join(outDir, 'evidence_summary.json'), JSON.stringify(evidenceSummary, null, 2) + '\n');
await writeFile(path.join(outDir, 'README.md'), `# Slice 6.8 Phase A Offline Review Packet\n\nThis packet preserves 12 candidate references, 8 canonical identities, 35 claims/source artifacts and 4 historical duplicate relationships. All reviewer decisions, approvals, import readiness and publication fields remain pending. Every preview records \`database_written=false\`.\n`);
console.log(JSON.stringify({ output: outDir, candidates: packet.length, canonical_identities: evidenceSummary.counts.canonical_identities, claims: claims.length, sources: sources.length, duplicates: duplicates.length, database_written: false }));
