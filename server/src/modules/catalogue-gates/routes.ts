import { Router } from 'express';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';
import { evaluateCatalogueGates, isValidLifecycleTransition, lifecycleStates, type GateInput, type LifecycleState } from './evaluator.js';
import { recordDuplicateIssuesResolved } from './duplicates.js';
import { requiredFieldEvidenceIsBound } from './evidence-bindings.js';

const router = Router();
router.use(requireAuth, requireAdmin);
const tables = { universities: 'universities', programs: 'academic_programs', scholarships: 'scholarships' } as const;
const sourceColumns = { universities: 'university_id', programs: 'program_id', scholarships: 'scholarship_id' } as const;
const labels = { universities: 'official_name', programs: 'official_title', scholarships: 'title' } as const;
type GateRecordType = keyof typeof tables;
const packageRoot = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');

function recordType(value: string): GateRecordType {
  if (value === 'universities' || value === 'programs' || value === 'scholarships') return value;
  throw Object.assign(new Error('Unsupported catalogue record type.'), { status: 400, code: 'CATALOGUE_RECORD_TYPE_INVALID' });
}

async function loadGateInput(type: GateRecordType, id: string): Promise<{ label: string; lifecycleState: string; input: GateInput }> {
  const table = tables[type];
  const label = labels[type];
  const sourceColumn = sourceColumns[type];
  let record;
  try {
    record = await pool.query(`SELECT *,${label} AS label FROM ${table} WHERE id=$1`, [id]);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === '42703' || code === '42P01') throw Object.assign(new Error('Catalogue lifecycle schema is unavailable; apply migration 0034 only in an authorized disposable rehearsal.'), { status: 503, code: 'CATALOGUE_LIFECYCLE_SCHEMA_UNAVAILABLE' });
    throw error;
  }
  if (!record.rowCount) throw notFound('Catalogue record not found.');
  const sources = await pool.query(`SELECT id,source_type,freshness_status,checked_at,next_review_at FROM ${type === 'scholarships' ? 'scholarship_sources' : 'university_sources'} WHERE ${sourceColumn}=$1`, [id]);
  const evidence = await pool.query(`SELECT field_name,verification_status,checked_at,source_id FROM ${type === 'scholarships' ? 'scholarship_field_evidence' : 'education_field_evidence'} WHERE ${sourceColumn}=$1`, [id]);
  const sourceReviews = await pool.query(`SELECT DISTINCT ON (s.id) s.id AS source_id,s.source_type,s.freshness_status,r.id AS review_id,r.snapshot_sha256,r.checked_at,r.next_review_at,srs.sha256 AS artifact_sha256,srs.snapshot_bytes FROM catalogue_source_reviews r JOIN ${type === 'scholarships' ? 'scholarship_sources' : 'university_sources'} s ON ${type === 'scholarships' ? 'r.scholarship_source_id' : 'r.education_source_id'}=s.id LEFT JOIN catalogue_source_review_snapshots srs ON srs.source_review_id=r.id WHERE s.${sourceColumn}=$1 ORDER BY s.id,r.checked_at DESC,r.id DESC`, [id]);
  let rules: any[] = [];
  let cycleStatus: GateInput['cycleStatus'] = 'not_applicable';
  if (type === 'programs') rules = (await pool.query('SELECT value_state,verification_status FROM catalogue_eligibility_rules WHERE program_id=$1', [id])).rows;
  if (type === 'scholarships') {
    rules = (await pool.query('SELECT r.value_state,r.verification_status FROM catalogue_eligibility_rules r JOIN scholarship_tracks t ON t.id=r.scholarship_track_id WHERE t.scholarship_id=$1', [id])).rows;
    const cycles = await pool.query("SELECT cycle_status FROM scholarship_cycles c JOIN scholarship_tracks t ON t.id=c.track_id WHERE t.scholarship_id=$1 ORDER BY c.entry_year DESC NULLS LAST", [id]);
    cycleStatus = cycles.rows.some(row => row.cycle_status === 'open') ? 'open' : cycles.rows.some(row => row.cycle_status === 'upcoming') ? 'upcoming' : cycles.rowCount ? 'closed' : 'unknown';
  }
  let ledger: any[] = [];
  try { ledger = (await pool.query("SELECT DISTINCT ON (reference_type,reference_id) reference_type,reference_id,entity_id,decision_type,evidence_sha256,audit_metadata FROM reviewer_decision_ledger WHERE entity_id=$1 ORDER BY reference_type,reference_id,created_at DESC,id DESC", [id])).rows; } catch (error) { if (!['42P01', '42P07'].includes((error as { code?: string }).code ?? '')) throw error; }
  const currentOfficialEvidence = sources.rows.length > 0 && sources.rows.every(row => row.source_type === 'official' && row.freshness_status === 'officially_verified' && row.checked_at && (!row.next_review_at || new Date(row.next_review_at).getTime() > Date.now()));
  const latestReviewBySource = new Map<string, any>(sourceReviews.rows.map((review: any) => [String(review.source_id), review]));
  const validSourceHashes = sources.rows.length > 0 && sources.rows.every((source: any) => {
    const review = latestReviewBySource.get(String(source.id));
    if (!review?.snapshot_sha256 || !review?.artifact_sha256 || !review?.snapshot_bytes) return false;
    const bytes = Buffer.isBuffer(review.snapshot_bytes) ? review.snapshot_bytes : Buffer.from(review.snapshot_bytes);
    const actual = createHash('sha256').update(bytes).digest('hex');
    return review.snapshot_sha256 === review.artifact_sha256 && actual === review.snapshot_sha256;
  });
  const requiredFields = type === 'universities' ? ['official_name', 'country_code', 'website_url'] : type === 'programs' ? ['official_title', 'degree_level', 'subject', 'application_url'] : ['title', 'organization', 'degree_level', 'funding_coverage', 'application_url'];
  const fieldNames = new Set(evidence.rows.map(row => row.field_name));
  const recordSourceIds = new Set<string>(sources.rows.map(source => String(source.id)));
  const approvedFields = new Set(ledger.flatMap(row => {
    if (row.reference_type !== 'claim' || row.decision_type !== 'APPROVE_CLAIM') return [];
    const metadata = row.audit_metadata && typeof row.audit_metadata === 'object' ? row.audit_metadata as Record<string, unknown> : {};
    const field = metadata.fieldName ?? metadata.field_name;
    const sourceId = String(metadata.sourceId ?? '');
    const review = latestReviewBySource.get(sourceId);
    const exactReview = review && String(metadata.sourceReviewId ?? '') === String(review.review_id)
      && review.snapshot_sha256 === row.evidence_sha256;
    return typeof field === 'string' && recordSourceIds.has(sourceId) && exactReview ? [field] : [];
  }));
  const requiredClaimsVerified = requiredFields.every(field => fieldNames.has(field))
    && requiredFieldEvidenceIsBound(requiredFields, evidence.rows, recordSourceIds, approvedFields);
  const namedReviewerDecision = approvedFields.size > 0;
  const lifecycleDecisionBound = (referenceType: string, decisionType: string, needsFinalValidation = false) => ledger.some(row => {
    if (row.reference_type !== referenceType || row.decision_type !== decisionType) return false;
    const metadata = row.audit_metadata && typeof row.audit_metadata === 'object' ? row.audit_metadata as Record<string, unknown> : {};
    const sourceId = String(metadata.sourceId ?? '');
    const review = latestReviewBySource.get(sourceId);
    return Boolean(review && recordSourceIds.has(sourceId)
      && String(metadata.sourceReviewId ?? '') === String(review.review_id)
      && review.snapshot_sha256 === row.evidence_sha256
      && (!needsFinalValidation || metadata.final_validation === 'passed'));
  });
  const humanApproval = lifecycleDecisionBound('record_approval','APPROVE_RECORD');
  const publicationAuthorization = lifecycleDecisionBound('publication_authorization','AUTHORIZE_PUBLICATION');
  const finalValidationPassed = lifecycleDecisionBound('final_validation','FINAL_VALIDATION_PASSED',true);
  const materialConflictsResolved = !ledger.some(row => row.reference_type === 'claim' && ['REJECT_CLAIM', 'REQUEST_MORE_EVIDENCE'].includes(row.decision_type));
  const bangladeshEvidence: GateInput['bangladeshEvidence'] = type === 'universities' ? 'not_applicable' : rules.length && rules.every(rule => rule.value_state === 'known' && rule.verification_status === 'officially_verified') ? 'supported' : 'unknown';
  const duplicateIssues = await readFile(path.join(packageRoot, 'duplicate_review_matrix.json'), 'utf8').then(raw => JSON.parse(raw) as Array<{ issue_id?: string; canonical_entity_id?: string; candidate_id?: string; reviewer_decision?: string }>).catch(() => []);
  const duplicateRelationshipsResolved = recordDuplicateIssuesResolved(duplicateIssues, id, record.rows[0].label);
  const input: GateInput = { currentState: record.rows[0].lifecycle_state, officialEvidenceCurrent: currentOfficialEvidence, validSourceHashes, requiredClaimsVerified, namedReviewerDecision, duplicateRelationshipsResolved, materialConflictsResolved, bangladeshEvidence, cycleStatus, requiredFieldsComplete: requiredFields.every(field => record.rows[0][field] != null || (fieldNames.has(field) && evidence.rows.some(row => row.field_name === field && row.field_value))), humanApproval, publicationAuthorization, finalValidationPassed };
  return { label: record.rows[0].label, lifecycleState: record.rows[0].lifecycle_state, input };
}

router.get('/:type/:id', asyncRoute(async (req, res) => {
  const rawType = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
  const type = recordType(rawType); const id = requireUuid(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const snapshot = await loadGateInput(type, id);
  res.json({ record: { type, id, label: snapshot.label, lifecycleState: snapshot.lifecycleState }, evaluation: evaluateCatalogueGates(snapshot.input), persisted: false, policy: 'Gate evaluation is server-derived and read-only. Promotion requires a separately authorized transition endpoint and named human evidence.' });
}));

const lifecycleDecisionSchema = z.object({
  decisionType: z.enum(['APPROVE_RECORD','AUTHORIZE_PUBLICATION','FINAL_VALIDATION_PASSED']),
  rationale: z.string().trim().min(5).max(2000),
  requestKey: z.string().trim().min(8).max(180),
});

router.post('/:type/:id/decision', requireCsrf, asyncRoute(async (req,res) => {
  const rawType = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
  const type = recordType(rawType);
  const id = requireUuid(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const parsed = lifecycleDecisionSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a lifecycle decision, request key, and reviewer rationale.');
  const action = parsed.data.decisionType;
  const snapshot = await loadGateInput(type,id);
  const current = snapshot.lifecycleState as LifecycleState;
  const targetGate = action === 'APPROVE_RECORD' ? 'APPROVED' : 'PUBLISHED';
  if (action === 'APPROVE_RECORD' && current !== 'IMPORT_READY') throw Object.assign(new Error('Record approval is available only after import readiness.'),{status:409,code:'CATALOGUE_APPROVAL_STATE_INVALID'});
  if (action !== 'APPROVE_RECORD' && current !== 'APPROVED') throw Object.assign(new Error('Publication authorization and final validation require an approved record.'),{status:409,code:'CATALOGUE_PUBLICATION_STATE_INVALID'});
  const candidateInput: GateInput = action === 'APPROVE_RECORD'
    ? { ...snapshot.input, humanApproval: true }
    : action === 'AUTHORIZE_PUBLICATION'
      ? { ...snapshot.input, publicationAuthorization: true, finalValidationPassed: true }
      : { ...snapshot.input, finalValidationPassed: true };
  const prerequisite = evaluateCatalogueGates(candidateInput).gates[targetGate];
  if (!prerequisite.allowed) throw Object.assign(new Error('Lifecycle decision is blocked by catalogue requirements.'),{status:409,code:'CATALOGUE_LIFECYCLE_GATE_BLOCKED',reasons:prerequisite.reasons});

  const sourceTable = type === 'scholarships' ? 'scholarship_sources' : 'university_sources';
  const sourceColumn = type === 'scholarships' ? 'scholarship_id' : type === 'programs' ? 'program_id' : 'university_id';
  const reviewColumn = type === 'scholarships' ? 'scholarship_source_id' : 'education_source_id';
  const official = await pool.query(
    "SELECT s.id AS source_id,r.id AS review_id,r.snapshot_sha256,srs.sha256 AS artifact_sha256 FROM "+sourceTable+" s JOIN catalogue_source_reviews r ON r."+reviewColumn+"=s.id JOIN catalogue_source_review_snapshots srs ON srs.source_review_id=r.id WHERE s."+sourceColumn+"=$1 AND s.source_type='official' AND s.freshness_status='officially_verified' AND r.outcome='verified' ORDER BY r.checked_at DESC,r.id DESC LIMIT 1",
    [id],
  );
  const evidenceSource = official.rows[0];
  if (!evidenceSource || evidenceSource.snapshot_sha256 !== evidenceSource.artifact_sha256) throw Object.assign(new Error('A current official source snapshot is required for a record-level decision.'),{status:409,code:'SOURCE_SNAPSHOT_REQUIRED'});

  if (action === 'FINAL_VALIDATION_PASSED') {
    const duplicates = type === 'universities'
      ? await pool.query('SELECT count(*)::int AS count FROM universities WHERE id<>$1 AND lower(official_name)=lower((SELECT official_name FROM universities WHERE id=$1)) AND country_code=(SELECT country_code FROM universities WHERE id=$1)',[id])
      : type === 'programs'
        ? await pool.query('SELECT count(*)::int AS count FROM academic_programs p WHERE p.id<>$1 AND p.university_id=(SELECT university_id FROM academic_programs WHERE id=$1) AND lower(p.official_title)=lower((SELECT official_title FROM academic_programs WHERE id=$1)) AND lower(p.degree_level)=lower((SELECT degree_level FROM academic_programs WHERE id=$1))',[id])
        : await pool.query("SELECT count(*)::int AS count FROM scholarships s WHERE s.id<>$1 AND lower(s.title)=lower((SELECT title FROM scholarships WHERE id=$1)) AND lower(s.organization)=lower((SELECT organization FROM scholarships WHERE id=$1)) AND coalesce(s.country_code,'')=coalesce((SELECT country_code FROM scholarships WHERE id=$1),'')",[id]);
    if (Number(duplicates.rows[0]?.count ?? 0) > 0) throw Object.assign(new Error('Final validation found a duplicate catalogue identity.'),{status:409,code:'CATALOGUE_FINAL_VALIDATION_DUPLICATE'});
    if (type === 'programs') {
      const parent = await pool.query('SELECT u.status FROM academic_programs p JOIN universities u ON u.id=p.university_id WHERE p.id=$1',[id]);
      if (parent.rows[0]?.status !== 'published') throw Object.assign(new Error('Final validation requires a published parent university.'),{status:409,code:'CATALOGUE_PARENT_NOT_PUBLISHED'});
    }
    const snapshotRows = await pool.query('SELECT snapshot_bytes,sha256 FROM catalogue_source_review_snapshots WHERE source_review_id=$1',[evidenceSource.review_id]);
    const bytes = snapshotRows.rows[0]?.snapshot_bytes;
    const actualHash = bytes ? createHash('sha256').update(Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes)).digest('hex') : '';
    if (!actualHash || actualHash !== evidenceSource.snapshot_sha256) throw Object.assign(new Error('Final validation could not reverify the retained source snapshot.'),{status:409,code:'CATALOGUE_FINAL_VALIDATION_SNAPSHOT_INVALID'});
  }

  const referenceType = action === 'APPROVE_RECORD' ? 'record_approval' : action === 'AUTHORIZE_PUBLICATION' ? 'publication_authorization' : 'final_validation';
  const referenceId = type+':'+id;
  const audit = {surface:'catalogue-lifecycle-review',recordType:type,recordId:id,gate:action === 'APPROVE_RECORD' ? 'APPROVED' : action === 'AUTHORIZE_PUBLICATION' ? 'PUBLISHED' : null,final_validation:action === 'FINAL_VALIDATION_PASSED' ? 'passed' : null,sourceId:String(evidenceSource.source_id),sourceReviewId:String(evidenceSource.review_id),sourceSnapshotSha256:String(evidenceSource.snapshot_sha256),requestKey:parsed.data.requestKey};
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[referenceType+':'+referenceId]);
    const priorRequest = await client.query("SELECT id,decision_type,created_at FROM reviewer_decision_ledger WHERE reference_type=$1 AND reference_id=$2 AND audit_metadata->>'requestKey'=$3 ORDER BY created_at DESC,id DESC LIMIT 1",[referenceType,referenceId,parsed.data.requestKey]);
    if (priorRequest.rows[0]) { await client.query('COMMIT'); return res.json({decision:priorRequest.rows[0],duplicate:true,persisted:true}); }
    const latest = await client.query('SELECT id FROM reviewer_decision_ledger WHERE reference_type=$1 AND reference_id=$2 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE',[referenceType,referenceId]);
    const decision = await client.query('INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,supersedes_decision_id,audit_metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) RETURNING id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata',[referenceType,referenceId,id,req.user!.id,action,parsed.data.rationale,evidenceSource.snapshot_sha256,latest.rows[0]?.id ?? null,JSON.stringify(audit)]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.lifecycle.authorization',$2,$3,$4::jsonb)",[req.user!.id,type,id,JSON.stringify({...audit,decisionType:action,rationale:parsed.data.rationale})]);
    await client.query('COMMIT');
    res.status(201).json({decision:decision.rows[0],persisted:true});
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}));

router.post('/:type/:id/transition', requireCsrf, asyncRoute(async (req, res) => {
  const rawType = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
  const type = recordType(rawType); const id = requireUuid(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const target = req.body?.targetState as LifecycleState;
  const requestKey = typeof req.body?.requestKey === 'string' ? req.body.requestKey.trim() : '';
  const rationale = typeof req.body?.rationale === 'string' ? req.body.rationale.trim() : '';
  if (!lifecycleStates.includes(target) || target === 'CANDIDATE' || requestKey.length < 8 || rationale.length < 5) throw badRequest('Provide an adjacent target state, request key and evidence-based rationale.');
  const table = tables[type];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let current;
    try { current = (await client.query(`SELECT id,lifecycle_state FROM ${table} WHERE id=$1 FOR UPDATE`, [id])).rows[0]; } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === '42703' || code === '42P01') throw Object.assign(new Error('Catalogue lifecycle schema is unavailable; no transition was recorded.'), { status: 503, code: 'CATALOGUE_LIFECYCLE_SCHEMA_UNAVAILABLE' });
      throw error;
    }
    if (!current) throw notFound('Catalogue record not found.');
    const priorAudit = await client.query("SELECT target_id,metadata,created_at FROM audit_events WHERE action='catalogue.lifecycle_transition' AND target_type=$1 AND target_id=$2 AND metadata->>'requestKey'=$3 ORDER BY created_at DESC LIMIT 1", [type, id, requestKey]);
    if (priorAudit.rowCount) { await client.query('COMMIT'); return res.status(200).json({ type, id, state: current.lifecycle_state, duplicate: true, persisted: true, requestKey, auditEvent: priorAudit.rows[0] }); }
    const from = current.lifecycle_state as LifecycleState;
    if (!lifecycleStates.includes(from) || !isValidLifecycleTransition(from, target)) throw Object.assign(new Error('Only adjacent lifecycle transitions are allowed.'), { status: 409, code: 'CATALOGUE_LIFECYCLE_TRANSITION_INVALID' });
    const snapshot = await loadGateInput(type, id);
    const evaluation = evaluateCatalogueGates(snapshot.input);
    const gate = evaluation.gates[target as Exclude<LifecycleState, 'CANDIDATE'>];
    if (!gate?.allowed) throw Object.assign(new Error(`Lifecycle gate ${target} is blocked.`), { status: 409, code: 'CATALOGUE_LIFECYCLE_GATE_BLOCKED', reasons: gate?.reasons ?? [] });
    const updated = target === 'PUBLISHED'
      ? await client.query(`UPDATE ${table} SET lifecycle_state=$1,status='published',verification_status='officially_verified',published_at=now(),updated_at=now() WHERE id=$2 RETURNING id,lifecycle_state,status,verification_status,published_at,updated_at`, [target, id])
      : await client.query(`UPDATE ${table} SET lifecycle_state=$1,updated_at=now() WHERE id=$2 RETURNING id,lifecycle_state,status,verification_status,updated_at`, [target, id]);
    if (target === 'PUBLISHED') {
      await client.query("UPDATE catalogue_record_revisions SET state='published',reviewed_by=$1,reviewed_at=now() WHERE record_type=$2 AND record_id=$3 AND state='in_review'", [req.user!.id, type, id]);
    }
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.lifecycle_transition',$2,$3,$4::jsonb)", [req.user!.id, type, id, JSON.stringify({ from, to: target, requestKey, rationale, gateReasons: gate.reasons })]);
    await client.query('COMMIT');
    return res.status(201).json({ type, id, transition: { from, to: target }, record: updated.rows[0], evaluation, persisted: true, requestKey });
  } catch (error) {
    await client.query('ROLLBACK'); throw error;
  } finally { client.release(); }
}));

export default router;
