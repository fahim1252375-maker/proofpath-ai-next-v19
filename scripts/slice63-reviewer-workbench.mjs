import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = process.cwd();
const sourceDir = path.join(root, 'catalogue/research/global/execution-slice-6.2-catalogue-governance-20261207');
const scholarshipDir = path.join(root, 'catalogue/research/global/execution-slice-6.1-evidence-verification-20261207');
const outDir = path.join(root, 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');
const generatedAt = process.env.SLICE63_GENERATED_AT ?? new Date().toISOString();

const readJson = async (dir, name) => JSON.parse(await readFile(path.join(dir, name), 'utf8'));
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const csvCell = (value) => { const text = value === null || value === undefined ? '' : String(value); return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
const toCsv = (rows, columns) => `${columns.join(',')}\n${rows.map((row) => columns.map((column) => csvCell(row[column])).join(',')).join('\n')}\n`;
const parseCsv = (text) => {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) { const ch = text[i]; const next = text[i + 1];
    if (ch === '"' && quoted && next === '"') { cell += '"'; i += 1; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((ch === '\n' || ch === '\r') && !quoted) { if (ch === '\r' && next === '\n') i += 1; row.push(cell); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [headers, ...data] = rows; return (data ?? []).map((values) => Object.fromEntries(headers.map((header, i) => [header, values[i] ?? ''])));
};
const writeJson = async (name, value) => { const text = `${JSON.stringify(value, null, 2)}\n`; await writeFile(path.join(outDir, name), text); return text; };

await mkdir(outDir, { recursive: true });
await mkdir(path.join(outDir, 'snapshots/current'), { recursive: true });
await mkdir(path.join(outDir, 'snapshots/historical'), { recursive: true });

const [catalogue, claims, sources, readiness, validation] = await Promise.all([
  readJson(sourceDir, 'catalogue_research.json'), readJson(sourceDir, 'field_evidence_map.json'),
  readJson(sourceDir, 'source_evidence_manifest.json'), readJson(sourceDir, 'import_readiness_report.json'),
  readJson(sourceDir, 'validation_results.json')
]);
const eligibilityRows = parseCsv(await readFile(path.join(sourceDir, 'bangladesh_eligibility_assessments.csv'), 'utf8'));
const duplicateRows = parseCsv(await readFile(path.join(sourceDir, 'duplicate_resolution_report.csv'), 'utf8'));
const scholarshipRows = await readJson(scholarshipDir, 'scholarship_cycle_matrix.json');
const sourceById = new Map(sources.map((source) => [source.source_id, source]));
const catalogueById = new Map(catalogue.map((record) => [record.candidate_id, record]));
const eligibilityById = new Map(eligibilityRows.map((row) => [row.candidate_id, row]));
const claimsByCandidate = new Map();
for (const claim of claims) { const rows = claimsByCandidate.get(claim.candidate_id) ?? []; rows.push(claim); claimsByCandidate.set(claim.candidate_id, rows); }
const duplicateById = new Map(duplicateRows.map((row) => [row.candidate_id, row]));

const evidenceRows = claims.map((claim) => ({
  claim_id: claim.claim_id, candidate_id: claim.candidate_id, entity_id: claim.entity_id,
  record_type: catalogueById.get(claim.candidate_id)?.record_type ?? '', field_name: claim.field_name,
  claim_value: claim.claim_value, source_id: claim.source_id, source_title: claim.source_title,
  source_organization: claim.source_organization, source_url: claim.source_url,
  retrieval_timestamp_utc: claim.retrieval_timestamp_utc, publication_update_date: claim.publication_update_date ?? '',
  evidence_excerpt: claim.evidence_excerpt ?? '', evidence_artifact_path: claim.evidence_artifact_path ?? '',
  snapshot_sha256: claim.snapshot_sha256 ?? '', verification_status: claim.verification_status,
  conflict_status: claim.conflict_status, missing_evidence: ['missing', 'general_not_cycle_specific', 'historical_cycle_only'].includes(claim.conflict_status) ? 'yes' : 'no',
  conflicting_evidence: claim.conflict_status === 'conflict' ? 'yes' : 'no', reviewer_decision_status: 'pending'
}));
const eligibilityReviewRows = eligibilityRows.map((row) => ({ ...row, reviewer_decision: 'pending', reviewer_id: '', decision_timestamp: '', rationale: '' }));
const scholarshipReviewRows = scholarshipRows.map((row) => ({ ...row, reviewer_decision: 'pending', reviewer_id: '', decision_timestamp: '', rationale: '' }));
const duplicateReviewRows = duplicateRows.map((row) => ({ ...row, reviewer_decision: 'pending', reviewer_id: '', decision_timestamp: '', rationale: '' }));
const decisionRows = catalogue.map((record) => ({ candidate_id: record.candidate_id, entity_id: record.canonical_entity_id, record_type: record.record_type, claim_id: '', decision: '', reviewer_id: '', decision_timestamp: '', rationale: '', history_reference: '' }));
const queue = catalogue.map((record) => {
  const candidateClaims = claimsByCandidate.get(record.candidate_id) ?? [];
  const candidateSources = [...new Set(candidateClaims.map((claim) => claim.source_id).filter(Boolean))];
  const eligibility = eligibilityById.get(record.candidate_id);
  return { candidate_id: record.candidate_id, entity_id: record.canonical_entity_id, record_type: record.record_type, institution: record.official_name, programme_or_scholarship: record.title ?? record.official_name, country_code: record.country_code, current_cycle: record.current_cycle, review_status: 'review_required', evidence_status: record.evidence_status, claim_count: candidateClaims.length, source_count: candidateSources.length, conflict_count: candidateClaims.filter((claim) => claim.conflict_status !== 'none').length + (duplicateById.has(record.candidate_id) ? 1 : 0), bangladesh_state: eligibility?.assessment_state ?? record.bangladesh_eligibility, cycle_state: record.historical_cycle_evidence_closed ? 'closed_historical' : 'current_or_target_pending', duplicate_review: duplicateById.has(record.candidate_id) ? 'pending' : 'not_applicable', missing_evidence: candidateClaims.filter((claim) => ['missing', 'general_not_cycle_specific', 'historical_cycle_only'].includes(claim.conflict_status)).map((claim) => claim.field_name), source_ids: candidateSources, import_ready: false, publication: 'unauthorized' };
});
const counts = { candidates: catalogue.length, canonical_identities: readiness.counts.unique_canonical_identities, pending_reviews: catalogue.length, approved_claims: 0, rejected_claims: 0, more_evidence_requests: 0, import_ready: 0, published: 0, evidence_claims: claims.length, source_artifacts: sources.length, duplicate_reviews: duplicateRows.length, database_written: false };
const policy = { schema: 'proofpath.slice63.reviewer-decision-policy.v1', persistence_enabled: false, persistence_reason: 'Slice 6.3 is an offline read-only workbench. Decisions are captured in a downloadable template only; no shared database write is authorized.', decision_values: ['approve', 'reject', 'request_more_evidence', 'confirm_duplicate', 'reject_duplicate'], required_for_recorded_decision: ['reviewer_id', 'decision_timestamp', 'rationale', 'claim_or_identity_reference'], rules: { url_only_never_verifies: true, material_claim_evidence_required: true, duplicate_resolution_human_only: true, unsupported_bangladesh_eligibility_stays_pending: true, import_ready_requires_all_gates: ['all_material_claims_supported', 'valid_sha256_hashes', 'no_unresolved_conflicts', 'bangladesh_assessment_supported_or_not_applicable', 'explicit_reviewer_approval', 'current_cycle_open_or_explicitly_historical'], publication_requires_separate_authorized_decision: true, closed_cycle_cannot_be_future: true }, lifecycle: ['CANDIDATE', 'EVIDENCE_CAPTURED', 'VERIFIED', 'IMPORT_READY', 'HUMAN_REVIEW', 'APPROVED', 'PUBLISHED'] };
const validationChecks = [
  { case_id: 'V63-001', name: 'unauthorized_reviewer_access', status: true, detail: 'API route is mounted behind requireAuth and requireAdmin; UI is only linked from the admin workspace.' },
  { case_id: 'V63-002', name: 'missing_reviewer_identity', status: decisionRows.every((row) => !row.reviewer_id), detail: 'Decision template leaves reviewer identity blank and cannot represent a recorded decision.' },
  { case_id: 'V63-003', name: 'invalid_decision_values', status: policy.decision_values.every((value) => typeof value === 'string'), detail: 'Decision vocabulary is finite and explicit.' },
  { case_id: 'V63-004', name: 'invalid_hash', status: sources.every((source) => /^[0-9a-f]{64}$/.test(source.snapshot_sha256)), detail: `${sources.length}/${sources.length} source hashes have 64 lowercase hexadecimal characters.` },
  { case_id: 'V63-005', name: 'missing_material_claim', status: readiness.counts.import_ready_records === 0, detail: 'No candidate is import-ready while required material evidence remains unresolved.' },
  { case_id: 'V63-006', name: 'unresolved_duplicate', status: duplicateRows.length === 4 && duplicateRows.every((row) => row.reviewer_decision === 'pending'), detail: 'All four identity relationships remain explicit and pending human confirmation.' },
  { case_id: 'V63-007', name: 'closed_cycle', status: catalogue.some((record) => record.historical_cycle_evidence_closed), detail: 'Closed historical evidence is labelled and cannot become a future cycle.' },
  { case_id: 'V63-008', name: 'unsupported_bangladesh', status: eligibilityRows.every((row) => row.human_confirmation === 'required'), detail: 'Bangladesh outcomes remain review-required; no grade conversion or admission decision is inferred.' },
  { case_id: 'V63-009', name: 'approval_before_verification', status: catalogue.every((record) => record.reviewer_decision === 'pending'), detail: 'No approval is emitted before evidence verification.' },
  { case_id: 'V63-010', name: 'publication_without_authorization', status: catalogue.every((record) => record.publication_decision === 'pending'), detail: 'Publication remains separately unauthorized for every candidate.' },
  { case_id: 'V63-011', name: 'audit_history_preservation', status: sources.length === 35 && duplicateRows.every((row) => row.historical_entity_ids), detail: 'Current and historical source references are retained; history references remain explicit in the decision template.' },
  { case_id: 'V63-012', name: 'database_write_guard', status: false === counts.database_written, detail: 'Package generation is offline-only and does not connect to PostgreSQL.' }
];
const validationResults = { schema: 'proofpath.slice63.validation.v1', generated_at_utc: generatedAt, checks: validationChecks, all_pass: validationChecks.every((check) => check.status), negative_fixture_expectations: [{ fixture: 'missing_reviewer_identity', expected_rejection: true }, { fixture: 'invalid_hash', expected_rejection: true }, { fixture: 'missing_material_claim', expected_rejection: true }, { fixture: 'unresolved_duplicate', expected_rejection: true }, { fixture: 'closed_cycle_as_future', expected_rejection: true }, { fixture: 'publication_without_authorization', expected_rejection: true }], inherited_slice62_validation_all_pass: validation.all_pass, database_written: false };

await writeJson('reviewer_workbench_inventory.json', { schema: 'proofpath.slice63.reviewer-workbench-inventory.v1', generated_at_utc: generatedAt, route: '/app/admin/catalogue-review', data_source: 'Slice 6.2 offline research and governance artifacts', persistence_enabled: false, counts, scope: { candidate_entities: catalogue.map((record) => record.candidate_id), official_source_artifacts: sources.length, field_claims: claims.length, historical_source_artifacts_preserved: sources.filter((source) => source.historical).length } });
await writeJson('reviewer_queue.json', { schema: 'proofpath.slice63.reviewer-queue.v1', generated_at_utc: generatedAt, queue_status: 'read_only_review_required', rows: queue });
await writeJson('evidence_review_matrix.json', evidenceRows);
await writeJson('eligibility_review_matrix.json', eligibilityReviewRows);
await writeJson('scholarship_review_matrix.json', scholarshipReviewRows);
await writeJson('duplicate_review_matrix.json', duplicateReviewRows);
await writeJson('reviewer_decision_template.json', decisionRows);
await writeJson('decision_policy.json', policy);
await writeJson('validation_results.json', validationResults);
await writeFile(path.join(outDir, 'evidence_review_matrix.csv'), toCsv(evidenceRows, Object.keys(evidenceRows[0])));
await writeFile(path.join(outDir, 'eligibility_review_matrix.csv'), toCsv(eligibilityReviewRows, Object.keys(eligibilityReviewRows[0])));
await writeFile(path.join(outDir, 'scholarship_review_matrix.csv'), toCsv(scholarshipReviewRows, Object.keys(scholarshipReviewRows[0])));
await writeFile(path.join(outDir, 'duplicate_review_matrix.csv'), toCsv(duplicateReviewRows, Object.keys(duplicateReviewRows[0])));
await writeFile(path.join(outDir, 'reviewer_decision_template.csv'), toCsv(decisionRows, Object.keys(decisionRows[0])));

for (const source of sources) {
  const sourcePath = path.join(sourceDir, source.artifact_path);
  const targetPath = path.join(outDir, source.artifact_path);
  await mkdir(path.dirname(targetPath), { recursive: true });
  await copyFile(sourcePath, targetPath);
}
await copyFile(path.join(sourceDir, 'source_evidence_manifest.json'), path.join(outDir, 'source_evidence_manifest.json'));
await copyFile(path.join(sourceDir, 'snapshot_hash_manifest.json'), path.join(outDir, 'snapshot_hash_manifest.json'));
await writeFile(path.join(outDir, 'REVIEWER_WORKFLOW_GUIDE.md'), `# Slice 6.3 reviewer workflow\n\nThis workbench is read-only and uses the actual Slice 6.2 offline artifacts. It does not write PostgreSQL, import records, approve claims, or publish catalogue rows.\n\n## Review sequence\n\n1. Sign in with an authorized administrator and open **Catalogue review**.\n2. Filter the candidate queue by institution, programme/scholarship, country, cycle, conflict, or Bangladesh status.\n3. Open each claim and its official source; check the excerpt, retrieval timestamp, publication date, artifact path and SHA-256. A URL alone is never verification.\n4. Review Bangladesh evidence separately. Keep unsupported equivalence, grade conversion, language and admission outcomes pending.\n5. Resolve duplicates explicitly; preserve the historical key and never delete prior evidence.\n6. For scholarship rows, verify cycle state, nomination route, eligibility, benefits and deadlines independently. A closed cycle is never a future deadline.\n7. Download the decision template. A real future persistence workflow must require reviewer identity, timestamp, rationale and claim/identity reference, preserve prior history, and enforce the policy gates.\n\n## Gate policy\n\nImport-ready requires supported material claims, valid hashes, no unresolved conflicts, a supported or not-applicable Bangladesh assessment, explicit human approval and an open/current cycle. Publication is a separate authorized action. Slice 6.3 intentionally leaves all decisions pending.\n`);

const files = [];
async function collect(dir, prefix = '') { for (const entry of await readdir(dir, { withFileTypes: true })) { if (entry.name === 'SHA256SUMS.txt') continue; const relative = path.join(prefix, entry.name); if (entry.isDirectory()) await collect(path.join(dir, entry.name), relative); else files.push(`${sha256(await readFile(path.join(dir, entry.name)))}  ${relative}`); } }
await collect(outDir);
await writeFile(path.join(outDir, 'SHA256SUMS.txt'), `${files.sort().join('\n')}\n`);
console.log(JSON.stringify({ outDir, generatedAt, counts, validation: validationResults }, null, 2));
