import { Router } from 'express';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';
import { evaluateCatalogueGates, isValidLifecycleTransition, lifecycleStates, type GateInput, type LifecycleState } from './evaluator.js';
import { duplicateIssueHash, loadDuplicateIssues } from './duplicate-issues.js';
import { requiredFieldEvidenceIsBound, type ApprovedFieldBinding } from './evidence-bindings.js';
import { catalogueFields, catalogueFieldValue, cataloguePublicFields } from './fields.js';
import { factIsReviewed, loadSupportingFacts, supportingFactHash, supportingGateState, type Queryable } from './supporting-facts.js';

const router = Router();
router.use(requireAuth, requireAdmin);
const tables = { universities: 'universities', programs: 'academic_programs', scholarships: 'scholarships' } as const;
const sourceColumns = { universities: 'university_id', programs: 'program_id', scholarships: 'scholarship_id' } as const;
const labels = { universities: 'official_name', programs: 'official_title', scholarships: 'title' } as const;
type GateRecordType = keyof typeof tables;

function recordType(value: string): GateRecordType {
  if (value === 'universities' || value === 'programs' || value === 'scholarships') return value;
  throw Object.assign(new Error('Unsupported catalogue record type.'), { status: 400, code: 'CATALOGUE_RECORD_TYPE_INVALID' });
}

async function loadGateInput(type: GateRecordType, id: string, db: Queryable = pool) {
  const table = tables[type];
  const label = labels[type];
  const sourceColumn = sourceColumns[type];
  let record;
  try {
    record = await db.query(`SELECT *,${label} AS label FROM ${table} WHERE id=$1`, [id]);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === '42703' || code === '42P01') throw Object.assign(new Error('Catalogue lifecycle schema is unavailable; apply migration 0034 only in an authorized disposable rehearsal.'), { status: 503, code: 'CATALOGUE_LIFECYCLE_SCHEMA_UNAVAILABLE' });
    throw error;
  }
  if (!record.rowCount) throw notFound('Catalogue record not found.');
  const sources = await db.query(`SELECT id,url,title,source_type,source_use_classification,freshness_status,checked_at,next_review_at FROM ${type === 'scholarships' ? 'scholarship_sources' : 'university_sources'} WHERE ${sourceColumn}=$1`, [id]);
  const evidence = await db.query(`SELECT field_name,field_value,verification_status,checked_at,source_id FROM ${type === 'scholarships' ? 'scholarship_field_evidence' : 'education_field_evidence'} WHERE ${sourceColumn}=$1`, [id]);
  const sourceReviews = await db.query(`SELECT DISTINCT ON (s.id) s.id AS source_id,s.source_type,s.freshness_status,r.id AS review_id,r.outcome,r.snapshot_sha256,r.checked_at,r.next_review_at,srs.sha256 AS artifact_sha256,srs.snapshot_bytes FROM catalogue_source_reviews r JOIN ${type === 'scholarships' ? 'scholarship_sources' : 'university_sources'} s ON ${type === 'scholarships' ? 'r.scholarship_source_id' : 'r.education_source_id'}=s.id LEFT JOIN catalogue_source_review_snapshots srs ON srs.source_review_id=r.id WHERE s.${sourceColumn}=$1 ORDER BY s.id,r.checked_at DESC,r.id DESC`, [id]);
  const facts = await loadSupportingFacts(db,type,id);
  let ledger: any[] = [];
  try { ledger = (await db.query("SELECT DISTINCT ON (reference_type,reference_id) id,reference_type,reference_id,entity_id,decision_type,evidence_sha256,audit_metadata FROM reviewer_decision_ledger WHERE entity_id=$1 ORDER BY reference_type,reference_id,created_at DESC,id DESC", [id])).rows; } catch (error) { if (!['42P01', '42P07'].includes((error as { code?: string }).code ?? '')) throw error; }
  const latestReviewBySource = new Map<string, any>(sourceReviews.rows.map((review: any) => [String(review.source_id), review]));
  const currentOfficialSources = new Set<string>(sources.rows.filter(source => source.source_type === 'official'
    && source.source_use_classification !== 'prohibited'
    && source.freshness_status === 'officially_verified' && source.checked_at
    && new Date(source.checked_at).getTime() <= Date.now()
    && new Date(source.checked_at).getTime() >= Date.now() - 365 * 86400000
    && (!source.next_review_at || new Date(source.next_review_at).getTime() > Date.now())).map(source => String(source.id)));
  const validSnapshotSources = new Set<string>([...currentOfficialSources].filter(sourceId => {
    const review = latestReviewBySource.get(sourceId);
    if (review?.outcome !== 'verified') return false;
    if (!review?.snapshot_sha256 || !review?.artifact_sha256 || !review?.snapshot_bytes) return false;
    const bytes = Buffer.isBuffer(review.snapshot_bytes) ? review.snapshot_bytes : Buffer.from(review.snapshot_bytes);
    const actual = createHash('sha256').update(bytes).digest('hex');
    return review.snapshot_sha256 === review.artifact_sha256 && actual === review.snapshot_sha256;
  }));
  const currentOfficialEvidence = currentOfficialSources.size > 0;
  const validSourceHashes = validSnapshotSources.size > 0;
  const requiredFields = catalogueFields[type].required;
  const publicFields = cataloguePublicFields(type, record.rows[0]);
  const recordSourceIds = new Set<string>(sources.rows.map(source => String(source.id)));
  const approvedFields = new Map<string, ApprovedFieldBinding>();
  for (const row of ledger) {
    if (row.reference_type !== 'claim' || row.decision_type !== 'APPROVE_CLAIM') continue;
    const metadata = row.audit_metadata && typeof row.audit_metadata === 'object' ? row.audit_metadata as Record<string, unknown> : {};
    const field = metadata.fieldName ?? metadata.field_name;
    const sourceId = String(metadata.sourceId ?? '');
    const review = latestReviewBySource.get(sourceId);
    const exactReview = review && validSnapshotSources.has(sourceId)
      && String(metadata.sourceReviewId ?? '') === String(review.review_id)
      && review.snapshot_sha256 === row.evidence_sha256;
    if (typeof field === 'string' && typeof metadata.fieldValue === 'string' && exactReview) {
      approvedFields.set(field, { sourceId, fieldValue: metadata.fieldValue });
    }
  }
  // Supplemental claims are entered by a reviewer from the source and retained
  // in the ledger and field evidence. They have no column on the catalogue row.
  const supplemental = catalogueFields[type].supplemental.flatMap(fieldName => {
    const approval = approvedFields.get(fieldName);
    return approval ? [{fieldName,fieldValue:approval.fieldValue}] : [];
  });
  const boundFields = [...publicFields, ...supplemental];
  const requiredFieldsComplete = requiredFields.every(field => boundFields.some(item => item.fieldName === field && catalogueFieldValue(item.fieldValue) !== null));
  const requiredClaimsVerified = requiredFieldsComplete
    && requiredFieldEvidenceIsBound(boundFields, evidence.rows, recordSourceIds, approvedFields);
  const namedReviewerDecision = approvedFields.size > 0;
  const duplicates=await loadDuplicateIssues(db,type,id,record.rows[0].label);
  const duplicateReviews=duplicates.linked.map(issue=>{
    const decision=duplicates.decisions.find(d=>d.audit_metadata?.issueId===issue.issue_id);
    const metadata=decision?.audit_metadata??{};
    const review=latestReviewBySource.get(String(metadata.sourceId??''));
    const resolved=Boolean(!/NUS_CONFLICT_QUARANTINED/i.test(issue.unresolved_conflicts)
      && decision?.decision_type==='REJECT_DUPLICATE' && metadata.issueHash===duplicateIssueHash(issue)
      && validSnapshotSources.has(String(metadata.sourceId??'')) && review
      && metadata.sourceReviewId===review.review_id && decision.evidence_sha256===review.snapshot_sha256);
    return {issue,issueHash:duplicateIssueHash(issue),decision:decision?.decision_type??null,resolved};
  });
  const reviewedFact = (kind: 'rule' | 'track' | 'cycle', fact: any) =>
    factIsReviewed(kind,fact,ledger,validSnapshotSources,latestReviewBySource);
  // A record approval covers the exact reviewed content. Changing a source,
  // field or supporting fact requires fresh record and publication decisions.
  const fingerprint = createHash('sha256').update(JSON.stringify({
    fields: boundFields,
    approvals: [...approvedFields.entries()].sort(([a],[b])=>a.localeCompare(b)),
    claimDecisions: ledger.filter(row=>row.reference_type==='claim').map(row=>[row.reference_id,row.id]),
    sources: [...latestReviewBySource.entries()].sort(([a],[b])=>a.localeCompare(b))
      .map(([sourceId, review])=>[sourceId,review.review_id,review.snapshot_sha256]),
    facts: (['rule','track','cycle'] as const).flatMap(kind =>
      facts[`${kind}s` as keyof typeof facts].map(fact =>
        [kind,fact.id,reviewedFact(kind,fact),supportingFactHash(kind,fact)])),
    duplicates: duplicateReviews.map(d=>[d.issueHash,d.decision,d.resolved]),
    duplicateDecisions: duplicates.decisions.map(d=>[d.reference_id,d.id]),
  })).digest('hex');
  const lifecycleDecisionBound = (referenceType: string, decisionType: string, needsFinalValidation = false) => ledger.some(row => {
    if (row.reference_type !== referenceType || row.decision_type !== decisionType) return false;
    const metadata = row.audit_metadata && typeof row.audit_metadata === 'object' ? row.audit_metadata as Record<string, unknown> : {};
    const sourceId = String(metadata.sourceId ?? '');
    const review = latestReviewBySource.get(sourceId);
    return Boolean(review && validSnapshotSources.has(sourceId) && recordSourceIds.has(sourceId)
      && metadata.recordFingerprint === fingerprint
      && String(metadata.sourceReviewId ?? '') === String(review.review_id)
      && review.snapshot_sha256 === row.evidence_sha256
      && (!needsFinalValidation || metadata.final_validation === 'passed'));
  });
  const humanApproval = lifecycleDecisionBound('record_approval','APPROVE_RECORD');
  const publicationAuthorization = lifecycleDecisionBound('publication_authorization','AUTHORIZE_PUBLICATION');
  const finalValidationPassed = lifecycleDecisionBound('final_validation','FINAL_VALIDATION_PASSED',true);
  const materialConflictsResolved = !ledger.some(row => row.reference_type === 'claim' && ['REJECT_CLAIM', 'REQUEST_MORE_EVIDENCE'].includes(row.decision_type));
  const {bangladeshEvidence,cycleStatus} = supportingGateState(type,facts,record.rows[0],
    (kind,fact) => factIsReviewed(kind,fact,ledger,validSnapshotSources,latestReviewBySource));
  const duplicateRelationshipsResolved = duplicateReviews.every(d=>d.resolved);
  const input: GateInput = { currentState: record.rows[0].lifecycle_state, officialEvidenceCurrent: currentOfficialEvidence, validSourceHashes, requiredClaimsVerified, namedReviewerDecision, duplicateRelationshipsResolved, materialConflictsResolved, bangladeshEvidence, cycleStatus, requiredFieldsComplete, humanApproval, publicationAuthorization, finalValidationPassed };
  return { label: record.rows[0].label as string, lifecycleState: record.rows[0].lifecycle_state as string, input, fingerprint,
    duplicateReviews,allDuplicateIssues:duplicates.all,
    reviewSources:[...validSnapshotSources].map(sourceId=>({id:sourceId,title:sources.rows.find(s=>s.id===sourceId)?.title,url:sources.rows.find(s=>s.id===sourceId)?.url,reviewId:latestReviewBySource.get(sourceId).review_id,sha256:latestReviewBySource.get(sourceId).snapshot_sha256})) };
}

router.get('/:type/:id', asyncRoute(async (req, res) => {
  const rawType = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
  const type = recordType(rawType); const id = requireUuid(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const snapshot = await loadGateInput(type, id);
  res.json({ record: { type, id, label: snapshot.label, lifecycleState: snapshot.lifecycleState }, evaluation: evaluateCatalogueGates(snapshot.input), duplicateReviews:snapshot.duplicateReviews,allDuplicateIssues:snapshot.allDuplicateIssues.map(issue=>({...issue,issueHash:duplicateIssueHash(issue)})),reviewSources:snapshot.reviewSources, persisted: false, policy: 'Gate evaluation is server-derived and read-only. Promotion requires a separately authorized transition endpoint and named human evidence.' });
}));

const lifecycleDecisionSchema = z.object({
  decisionType: z.enum(['APPROVE_RECORD','AUTHORIZE_PUBLICATION','FINAL_VALIDATION_PASSED']),
  rationale: z.string().trim().min(5).max(2000),
  requestKey: z.string().trim().min(8).max(180),
});

router.post('/:type/:id/duplicate-decision', requireCsrf, asyncRoute(async(req,res)=>{
  const type=recordType(Array.isArray(req.params.type)?req.params.type[0]:req.params.type);
  const id=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);
  const parsed=z.object({issueId:z.string().min(1).max(100),issueHash:z.string().regex(/^[a-f0-9]{64}$/),
    sourceId:z.string().uuid(),snapshotSha256:z.string().regex(/^[a-f0-9]{64}$/),
    decision:z.enum(['CONFIRM_DUPLICATE','REJECT_DUPLICATE','REQUEST_MORE_EVIDENCE']),rationale:z.string().trim().min(5).max(2000)}).safeParse(req.body);
  if(!parsed.success)throw badRequest('Provide the historical issue, current source snapshot, decision and rationale.');
  const x=parsed.data,client=await pool.connect();
  try{
    await client.query('BEGIN');
    const record=(await client.query(`SELECT status FROM ${tables[type]} WHERE id=$1 FOR UPDATE`,[id])).rows[0];
    if(!record)throw notFound('Catalogue record not found.');
    if(!['in_review','draft'].includes(record.status))throw Object.assign(new Error('Return the record to review before resolving duplicates.'),{status:409});
    const snapshot=await loadGateInput(type,id,client);
    const issue=snapshot.allDuplicateIssues.find(i=>i.issue_id===x.issueId);
    const source=snapshot.reviewSources.find(s=>s.id===x.sourceId&&s.sha256===x.snapshotSha256);
    if(!issue||duplicateIssueHash(issue)!==x.issueHash||!source)throw Object.assign(new Error('The issue or source snapshot changed; reload before reviewing.'),{status:409});
    if(/NUS_CONFLICT_QUARANTINED/i.test(issue.unresolved_conflicts)&&x.decision!=='REQUEST_MORE_EVIDENCE')
      throw Object.assign(new Error('The historical NUS conflict remains quarantined.'),{status:409,code:'NUS_CONFLICT_QUARANTINED'});
    const referenceId=`catalogue:${type}:${id}:${issue.issue_id}`;
    const prior=(await client.query("SELECT id FROM reviewer_decision_ledger WHERE reference_type='duplicate' AND reference_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1",[referenceId])).rows[0];
    const metadata={surface:'catalogue-duplicate-review',issueId:issue.issue_id,issueHash:x.issueHash,sourceId:source.id,sourceReviewId:source.reviewId};
    const decision=(await client.query("INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,supersedes_decision_id,audit_metadata) VALUES('duplicate',$1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING id",[referenceId,id,req.user!.id,x.decision,x.rationale,x.snapshotSha256,prior?.id??null,JSON.stringify(metadata)])).rows[0];
    await client.query(`UPDATE ${tables[type]} SET lifecycle_state='CANDIDATE',verification_status='unverified',updated_at=now() WHERE id=$1`,[id]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.duplicate.reviewed',$2,$3,$4::jsonb)",[req.user!.id,type,id,JSON.stringify({...metadata,decision:x.decision,decisionId:decision.id,rationale:x.rationale})]);
    await client.query('COMMIT');res.status(201).json({decisionId:decision.id});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));

async function duplicateCount(db: Queryable,type:GateRecordType,id:string):Promise<number> {
  const sql = type === 'universities'
    ? "SELECT count(*)::int AS count FROM universities a JOIN universities b ON lower(a.official_name)=lower(b.official_name) AND a.country_code=b.country_code WHERE a.id=$1 AND b.id<>a.id AND b.status NOT IN ('rejected','archived')"
    : type === 'programs'
      ? "SELECT count(*)::int AS count FROM academic_programs a JOIN academic_programs b ON a.university_id=b.university_id AND lower(a.official_title)=lower(b.official_title) AND lower(a.degree_level)=lower(b.degree_level) WHERE a.id=$1 AND b.id<>a.id AND b.status NOT IN ('rejected','archived')"
      : "SELECT count(*)::int AS count FROM scholarships a JOIN scholarships b ON lower(a.title)=lower(b.title) AND lower(a.organization)=lower(b.organization) AND coalesce(a.country_code,'')=coalesce(b.country_code,'') WHERE a.id=$1 AND b.id<>a.id AND b.status NOT IN ('rejected','archived')";
  return Number((await db.query(sql,[id])).rows[0]?.count ?? 0);
}

router.post('/:type/:id/decision', requireCsrf, asyncRoute(async (req,res) => {
  const type=recordType(Array.isArray(req.params.type)?req.params.type[0]:req.params.type);
  const id=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);
  const parsed=lifecycleDecisionSchema.safeParse(req.body);
  if(!parsed.success)throw badRequest('Provide a lifecycle decision, request key, and reviewer rationale.');
  const action=parsed.data.decisionType;
  const referenceType=action==='APPROVE_RECORD'?'record_approval':action==='AUTHORIZE_PUBLICATION'?'publication_authorization':'final_validation';
  const referenceId=type+':'+id;
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const locked=(await client.query('SELECT lifecycle_state FROM '+tables[type]+' WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if(!locked)throw notFound('Catalogue record not found.');
    const prior=await client.query("SELECT id,decision_type,created_at FROM reviewer_decision_ledger WHERE reference_type=$1 AND reference_id=$2 AND audit_metadata->>'requestKey'=$3 ORDER BY created_at DESC,id DESC LIMIT 1",[referenceType,referenceId,parsed.data.requestKey]);
    if(prior.rows[0]){await client.query('COMMIT');return res.json({decision:prior.rows[0],duplicate:true,persisted:true});}
    const snapshot=await loadGateInput(type,id,client);
    const current=locked.lifecycle_state as LifecycleState;
    if(action==='APPROVE_RECORD'&&current!=='IMPORT_READY')throw Object.assign(new Error('Record approval requires import readiness.'),{status:409,code:'CATALOGUE_APPROVAL_STATE_INVALID'});
    if(action!=='APPROVE_RECORD'&&current!=='APPROVED')throw Object.assign(new Error('Publication decisions require an approved record.'),{status:409,code:'CATALOGUE_PUBLICATION_STATE_INVALID'});
    const candidateInput:GateInput=action==='APPROVE_RECORD'?{...snapshot.input,humanApproval:true}
      :action==='AUTHORIZE_PUBLICATION'?{...snapshot.input,publicationAuthorization:true,finalValidationPassed:true}
      :{...snapshot.input,finalValidationPassed:true};
    const gate=evaluateCatalogueGates(candidateInput).gates[action==='APPROVE_RECORD'?'APPROVED':'PUBLISHED'];
    if(!gate.allowed)throw Object.assign(new Error('Lifecycle decision is blocked by catalogue requirements.'),{status:409,code:'CATALOGUE_LIFECYCLE_GATE_BLOCKED',reasons:gate.reasons});
    if(action==='FINAL_VALIDATION_PASSED'){
      if(await duplicateCount(client,type,id))throw Object.assign(new Error('Final validation found a duplicate catalogue identity.'),{status:409,code:'CATALOGUE_FINAL_VALIDATION_DUPLICATE'});
      if(type==='programs'){
        const parent=(await client.query('SELECT u.status FROM academic_programs p JOIN universities u ON u.id=p.university_id WHERE p.id=$1',[id])).rows[0];
        if(parent?.status!=='published')throw Object.assign(new Error('Final validation requires a published parent university.'),{status:409,code:'CATALOGUE_PARENT_NOT_PUBLISHED'});
      }
    }
    const sourceTable=type==='scholarships'?'scholarship_sources':'university_sources';
    const reviewColumn=type==='scholarships'?'scholarship_source_id':'education_source_id';
    const sources=await client.query(`SELECT s.id AS source_id,r.id AS review_id,r.snapshot_sha256,a.sha256 AS artifact_sha256,a.snapshot_bytes
      FROM ${sourceTable} s JOIN LATERAL (SELECT * FROM catalogue_source_reviews WHERE ${reviewColumn}=s.id ORDER BY checked_at DESC,id DESC LIMIT 1) r ON true
      JOIN catalogue_source_review_snapshots a ON a.source_review_id=r.id
      WHERE s.${sourceColumns[type]}=$1 AND s.source_type='official' AND s.source_use_classification<>'prohibited'
        AND s.freshness_status='officially_verified' AND s.checked_at BETWEEN now()-interval '365 days' AND now()
        AND (s.next_review_at IS NULL OR s.next_review_at>now()) AND r.outcome='verified' ORDER BY r.checked_at DESC,r.id DESC`,[id]);
    const source=sources.rows.find(row=>row.snapshot_sha256===row.artifact_sha256
      && createHash('sha256').update(Buffer.from(row.snapshot_bytes)).digest('hex')===row.snapshot_sha256);
    if(!source)throw Object.assign(new Error('A current official source snapshot is required.'),{status:409,code:'SOURCE_SNAPSHOT_REQUIRED'});
    const audit={surface:'catalogue-lifecycle-review',recordType:type,recordId:id,recordFingerprint:snapshot.fingerprint,sourceId:String(source.source_id),sourceReviewId:String(source.review_id),sourceSnapshotSha256:String(source.snapshot_sha256),requestKey:parsed.data.requestKey,final_validation:action==='FINAL_VALIDATION_PASSED'?'passed':null};
    const latest=await client.query('SELECT id FROM reviewer_decision_ledger WHERE reference_type=$1 AND reference_id=$2 ORDER BY created_at DESC,id DESC LIMIT 1',[referenceType,referenceId]);
    const decision=await client.query('INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,supersedes_decision_id,audit_metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) RETURNING id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata',[referenceType,referenceId,id,req.user!.id,action,parsed.data.rationale,source.snapshot_sha256,latest.rows[0]?.id??null,JSON.stringify(audit)]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.lifecycle.authorization',$2,$3,$4::jsonb)",[req.user!.id,type,id,JSON.stringify({...audit,decisionType:action,rationale:parsed.data.rationale})]);
    await client.query('COMMIT');res.status(201).json({decision:decision.rows[0],persisted:true});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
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
    const snapshot = await loadGateInput(type, id, client);
    const evaluation = evaluateCatalogueGates(snapshot.input);
    const gate = evaluation.gates[target as Exclude<LifecycleState, 'CANDIDATE'>];
    if (!gate?.allowed) throw Object.assign(new Error(`Lifecycle gate ${target} is blocked.`), { status: 409, code: 'CATALOGUE_LIFECYCLE_GATE_BLOCKED', reasons: gate?.reasons ?? [] });
    if (target === 'PUBLISHED' && await duplicateCount(client,type,id)) throw Object.assign(new Error('Publication found a duplicate catalogue identity.'),{status:409,code:'CATALOGUE_FINAL_VALIDATION_DUPLICATE'});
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
