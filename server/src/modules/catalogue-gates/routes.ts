import { Router } from 'express';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';
import { evaluateCatalogueGates, isValidLifecycleTransition, lifecycleStates, type GateInput, type LifecycleState } from './evaluator.js';
import { allSourceHashesValid, loadVerifiedSnapshotHashes } from '../catalogue-review/source-integrity.js';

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
  const sourceReviews = await pool.query(`SELECT s.id AS source_id,r.snapshot_sha256,r.checked_at,r.next_review_at FROM catalogue_source_reviews r JOIN ${type === 'scholarships' ? 'scholarship_sources' : 'university_sources'} s ON ${type === 'scholarships' ? 'r.scholarship_source_id' : 'r.education_source_id'}=s.id WHERE s.${sourceColumn}=$1 ORDER BY r.checked_at DESC`, [id]);
  let rules: any[] = [];
  let cycleStatus: GateInput['cycleStatus'] = 'not_applicable';
  if (type === 'programs') rules = (await pool.query('SELECT value_state,verification_status FROM catalogue_eligibility_rules WHERE program_id=$1', [id])).rows;
  if (type === 'scholarships') {
    rules = (await pool.query('SELECT r.value_state,r.verification_status FROM catalogue_eligibility_rules r JOIN scholarship_tracks t ON t.id=r.scholarship_track_id WHERE t.scholarship_id=$1', [id])).rows;
    const cycles = await pool.query("SELECT cycle_status FROM scholarship_cycles c JOIN scholarship_tracks t ON t.id=c.track_id WHERE t.scholarship_id=$1 ORDER BY c.entry_year DESC NULLS LAST", [id]);
    cycleStatus = cycles.rows.some(row => row.cycle_status === 'open') ? 'open' : cycles.rows.some(row => row.cycle_status === 'upcoming') ? 'upcoming' : cycles.rowCount ? 'closed' : 'unknown';
  }
  let ledger: any[] = [];
  try { ledger = (await pool.query("SELECT decision_type,audit_metadata FROM reviewer_decision_ledger WHERE entity_id=$1 ORDER BY created_at DESC", [id])).rows; } catch (error) { if (!['42P01', '42P07'].includes((error as { code?: string }).code ?? '')) throw error; }
  const currentOfficialEvidence = sources.rows.length > 0 && sources.rows.every(row => row.source_type === 'official' && row.freshness_status === 'officially_verified' && row.checked_at && (!row.next_review_at || new Date(row.next_review_at).getTime() > Date.now()));
  const verifiedSnapshotHashes = await loadVerifiedSnapshotHashes(packageRoot).catch(() => new Set<string>());
  const latestReviewBySource = new Map<string, { snapshot_sha256?: string | null }>();
  for (const review of sourceReviews.rows) if (!latestReviewBySource.has(review.source_id)) latestReviewBySource.set(review.source_id, review);
  const validSourceHashes = allSourceHashesValid(sources.rows.map(source => latestReviewBySource.get(source.id) ?? {}), verifiedSnapshotHashes);
  const requiredFields = type === 'universities' ? ['official_name', 'country_code', 'website_url'] : type === 'programs' ? ['official_title', 'degree_level', 'subject', 'application_url'] : ['title', 'organization', 'degree_level', 'funding_coverage', 'application_url'];
  const fieldNames = new Set(evidence.rows.map(row => row.field_name));
  const approvedFields = new Set(ledger.filter(row => row.decision_type === 'APPROVE_CLAIM').flatMap(row => {
    const metadata = row.audit_metadata && typeof row.audit_metadata === 'object' ? row.audit_metadata as Record<string, unknown> : {};
    const field = metadata.fieldName ?? metadata.field_name;
    return typeof field === 'string' ? [field] : [];
  }));
  const requiredClaimsVerified = requiredFields.every(field => fieldNames.has(field) && evidence.rows.some(row => row.field_name === field && row.verification_status === 'officially_verified' && row.checked_at) && approvedFields.has(field));
  const namedReviewerDecision = approvedFields.size > 0;
  const humanApproval = ledger.some(row => row.audit_metadata?.gate === 'APPROVED');
  const publicationAuthorization = ledger.some(row => row.audit_metadata?.gate === 'PUBLISHED');
  const finalValidationPassed = ledger.some(row => row.audit_metadata?.final_validation === 'passed');
  const bangladeshEvidence: GateInput['bangladeshEvidence'] = type === 'universities' ? 'not_applicable' : rules.length && rules.every(rule => rule.value_state === 'known' && rule.verification_status === 'officially_verified') ? 'supported' : 'unknown';
  const duplicateIssues = await readFile(path.join(packageRoot, 'duplicate_review_matrix.json'), 'utf8').then(raw => JSON.parse(raw) as Array<{ issue_id?: string; canonical_entity_id?: string; candidate_id?: string; reviewer_decision?: string }>).catch(() => []);
  const relatedDuplicates = duplicateIssues.filter(issue => [issue.canonical_entity_id, issue.candidate_id, id, record.rows[0].label].filter(Boolean).some(value => value === id || value === record.rows[0].label));
  const duplicateRelationshipsResolved = relatedDuplicates.length === 0 || relatedDuplicates.every(issue => ['CONFIRM_DUPLICATE', 'REJECT_DUPLICATE', 'resolved'].includes(issue.reviewer_decision ?? ''));
  const input: GateInput = { currentState: record.rows[0].lifecycle_state, officialEvidenceCurrent: currentOfficialEvidence, validSourceHashes, requiredClaimsVerified, namedReviewerDecision, duplicateRelationshipsResolved, materialConflictsResolved: !ledger.some(row => ['REJECT_CLAIM', 'REQUEST_MORE_EVIDENCE'].includes(row.decision_type)), bangladeshEvidence, cycleStatus, requiredFieldsComplete: requiredFields.every(field => record.rows[0][field] != null || (fieldNames.has(field) && evidence.rows.some(row => row.field_name === field && row.field_value))), humanApproval, publicationAuthorization, finalValidationPassed };
  return { label: record.rows[0].label, lifecycleState: record.rows[0].lifecycle_state, input };
}

router.get('/:type/:id', asyncRoute(async (req, res) => {
  const rawType = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
  const type = recordType(rawType); const id = requireUuid(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const snapshot = await loadGateInput(type, id);
  res.json({ record: { type, id, label: snapshot.label, lifecycleState: snapshot.lifecycleState }, evaluation: evaluateCatalogueGates(snapshot.input), persisted: false, policy: 'Gate evaluation is server-derived and read-only. Promotion requires a separately authorized transition endpoint and named human evidence.' });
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
    const updated = await client.query(`UPDATE ${table} SET lifecycle_state=$1,updated_at=now() WHERE id=$2 RETURNING id,lifecycle_state,updated_at`, [target, id]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.lifecycle_transition',$2,$3,$4::jsonb)", [req.user!.id, type, id, JSON.stringify({ from, to: target, requestKey, rationale, gateReasons: gate.reasons })]);
    await client.query('COMMIT');
    return res.status(201).json({ type, id, transition: { from, to: target }, record: updated.rows[0], evaluation, persisted: true, requestKey });
  } catch (error) {
    await client.query('ROLLBACK'); throw error;
  } finally { client.release(); }
}));

export default router;
