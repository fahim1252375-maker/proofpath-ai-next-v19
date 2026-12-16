import { createHash } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';
import { catalogueFields, cataloguePublicFields, type CatalogueType } from '../catalogue-gates/fields.js';

const router = Router();
router.use(requireAuth, requireAdmin);
const fieldSchema = z.object({
  fieldName: z.string().trim().min(1).max(180),
  fieldValue: z.string().trim().min(2).max(3000).optional(),
  decisionType: z.enum(['APPROVE_CLAIM','REJECT_CLAIM','REQUEST_MORE_EVIDENCE']),
  rationale: z.string().trim().min(5).max(2000),
});
const bodySchema = z.object({
  decision: z.enum(['verified','not_recent','unavailable']),
  notes: z.string().trim().min(5).max(2000),
  nextReviewAt: z.string().datetime().nullable().optional(),
  snapshot: z.object({
    fileName: z.string().trim().min(1).max(240),
    mediaType: z.enum(['text/html','application/xhtml+xml','text/plain','application/pdf','application/json']),
    base64: z.string().min(4).max(1400000),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  }).optional(),
  fieldDecisions: z.array(fieldSchema).max(100).default([]),
});

function sourceParent(group: 'education' | 'scholarship', source: Record<string, any>): { type: CatalogueType; id: string } {
  const type = group === 'scholarship' ? 'scholarships' : source.program_id ? 'programs' : 'universities';
  const id = group === 'scholarship' ? source.scholarship_id : source.program_id || source.university_id;
  if (!id) throw badRequest('Source is not attached to a catalogue record.');
  return { type, id: String(id) };
}
function sourceGroup(value: string | string[]): 'education' | 'scholarship' {
  const group = Array.isArray(value) ? value[0] : value;
  if (group !== 'education' && group !== 'scholarship') throw badRequest('Unknown source category.');
  return group;
}

// Derive the reviewable values from the record. The browser cannot submit a
// different value or attach evidence to an unrelated record.
router.get('/:group/:sourceId/fields', asyncRoute(async (req, res) => {
  const group = sourceGroup(req.params.group);
  const id = requireUuid(Array.isArray(req.params.sourceId) ? req.params.sourceId[0] : req.params.sourceId);
  const sourceTable = group === 'education' ? 'university_sources' : 'scholarship_sources';
  const source = (await pool.query('SELECT * FROM '+sourceTable+' WHERE id=$1', [id])).rows[0];
  if (!source) throw notFound('Source record not found.');
  const parent = sourceParent(group, source);
  const record = (await pool.query('SELECT * FROM '+(parent.type === 'programs' ? 'academic_programs' : parent.type)+' WHERE id=$1', [parent.id])).rows[0];
  if (!record) throw notFound('Catalogue record not found.');
  const evidence = (await pool.query('SELECT field_name,field_value,verification_status FROM '+(group === 'education' ? 'education_field_evidence' : 'scholarship_field_evidence')+' WHERE source_id=$1', [id])).rows;
  const fields = cataloguePublicFields(parent.type, record).map(field => ({
    field_name: field.fieldName, field_value: field.fieldValue,
    verification_status: evidence.find(e => e.field_name === field.fieldName && e.field_value === field.fieldValue)?.verification_status ?? 'unverified',
    input_required: false,
  }));
  for (const field of catalogueFields[parent.type].supplemental) {
    const prior = evidence.find(e => e.field_name === field);
    fields.push({field_name:field,field_value:prior?.field_value ?? '',verification_status:prior?.verification_status ?? 'unverified',input_required:true});
  }
  res.json({ fields, recordType: parent.type, recordId: parent.id });
}));

router.get('/', asyncRoute(async (req,res) => {
  const limit=Math.max(1,Math.min(250,Math.floor(Number(req.query.limit)||100)));
  const offset=Math.max(0,Math.min(1000000,Math.floor(Number(req.query.offset)||0)));
  const [education,scholarships] = await Promise.all([
    pool.query("SELECT s.id,s.url,s.title,s.official_organization,s.source_type,s.freshness_status,s.checked_at,s.next_review_at,s.program_id,s.university_id,coalesce(p.official_title,u.official_name) AS record_title,coalesce((SELECT json_agg(json_build_object('field_name',e.field_name,'field_value',e.field_value,'verification_status',e.verification_status) ORDER BY e.field_name) FROM education_field_evidence e WHERE e.source_id=s.id),'[]'::json) AS field_evidence,lr.outcome AS latest_review_outcome,lr.checked_at AS latest_review_checked_at,lr.evidence_note AS latest_review_notes,lr.snapshot_sha256 AS current_snapshot_sha256,coalesce((SELECT json_agg(json_build_object('field_name',latest.field_name,'decision_type',latest.decision_type,'rationale',latest.rationale,'reviewer_id',latest.reviewer_id,'created_at',latest.created_at,'evidence_sha256',latest.evidence_sha256) ORDER BY latest.field_name) FROM (SELECT DISTINCT ON (d.reference_id) d.audit_metadata->>'fieldName' AS field_name,d.decision_type,d.rationale,d.reviewer_id,d.created_at,d.evidence_sha256,d.reference_id FROM reviewer_decision_ledger d WHERE d.reference_type='claim' AND d.audit_metadata->>'sourceId'=s.id::text ORDER BY d.reference_id,d.created_at DESC,d.id DESC) latest),'[]'::json) AS latest_decisions FROM university_sources s LEFT JOIN academic_programs p ON p.id=s.program_id LEFT JOIN universities u ON u.id=s.university_id LEFT JOIN LATERAL (SELECT r.outcome,r.checked_at,r.evidence_note,r.snapshot_sha256 FROM catalogue_source_reviews r WHERE r.education_source_id=s.id ORDER BY r.checked_at DESC,r.id DESC LIMIT 1) lr ON true WHERE s.freshness_status IN ('unverified','unavailable','official_source_not_recent') OR s.next_review_at<=now() OR lr.outcome IS DISTINCT FROM 'verified' OR lr.snapshot_sha256 IS NULL OR u.status IN ('draft','in_review') OR p.status IN ('draft','in_review') OR EXISTS (SELECT 1 FROM education_field_evidence e WHERE e.source_id=s.id AND e.verification_status<>'officially_verified') ORDER BY s.next_review_at NULLS FIRST,s.checked_at NULLS FIRST,s.created_at,s.id LIMIT $1 OFFSET $2",[limit,offset]),
    pool.query("SELECT s.id,s.url,s.title,s.official_organization,s.source_type,s.freshness_status,s.checked_at,s.next_review_at,s.scholarship_id,s.title AS record_title,coalesce((SELECT json_agg(json_build_object('field_name',e.field_name,'field_value',e.field_value,'verification_status',e.verification_status) ORDER BY e.field_name) FROM scholarship_field_evidence e WHERE e.source_id=s.id),'[]'::json) AS field_evidence,lr.outcome AS latest_review_outcome,lr.checked_at AS latest_review_checked_at,lr.evidence_note AS latest_review_notes,lr.snapshot_sha256 AS current_snapshot_sha256,coalesce((SELECT json_agg(json_build_object('field_name',latest.field_name,'decision_type',latest.decision_type,'rationale',latest.rationale,'reviewer_id',latest.reviewer_id,'created_at',latest.created_at,'evidence_sha256',latest.evidence_sha256) ORDER BY latest.field_name) FROM (SELECT DISTINCT ON (d.reference_id) d.audit_metadata->>'fieldName' AS field_name,d.decision_type,d.rationale,d.reviewer_id,d.created_at,d.evidence_sha256,d.reference_id FROM reviewer_decision_ledger d WHERE d.reference_type='claim' AND d.audit_metadata->>'sourceId'=s.id::text ORDER BY d.reference_id,d.created_at DESC,d.id DESC) latest),'[]'::json) AS latest_decisions FROM scholarship_sources s LEFT JOIN LATERAL (SELECT r.outcome,r.checked_at,r.evidence_note,r.snapshot_sha256 FROM catalogue_source_reviews r WHERE r.scholarship_source_id=s.id ORDER BY r.checked_at DESC,r.id DESC LIMIT 1) lr ON true WHERE s.freshness_status IN ('unverified','unavailable','official_source_not_recent') OR s.next_review_at<=now() OR lr.outcome IS DISTINCT FROM 'verified' OR lr.snapshot_sha256 IS NULL OR EXISTS (SELECT 1 FROM scholarships sch WHERE sch.id=s.scholarship_id AND sch.status IN ('draft','in_review')) OR EXISTS (SELECT 1 FROM scholarship_field_evidence e WHERE e.source_id=s.id AND e.verification_status<>'officially_verified') ORDER BY s.next_review_at NULLS FIRST,s.checked_at NULLS FIRST,s.created_at,s.id LIMIT $1 OFFSET $2",[limit,offset]),
  ]);
  res.json({education:education.rows,scholarships:scholarships.rows,pagination:{limit,offset,hasMore:education.rows.length===limit||scholarships.rows.length===limit}});
}));

router.patch('/:group/:sourceId', requireCsrf, asyncRoute(async (req,res) => {
  const group = sourceGroup(req.params.group);
  const sourceId = requireUuid(Array.isArray(req.params.sourceId) ? req.params.sourceId[0] : req.params.sourceId);
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a source decision, rationale, and exact source snapshot for verification.');
  const data = parsed.data;
  if (data.decision === 'verified' && !data.snapshot) throw badRequest('A verified source review requires exact source snapshot bytes.');
  if (data.fieldDecisions.length && (!data.snapshot || data.decision !== 'verified')) throw badRequest('Field decisions require a verified source snapshot.');
  if (new Set(data.fieldDecisions.map(x=>x.fieldName)).size !== data.fieldDecisions.length) throw badRequest('Each field may appear only once in a source review.');
  let snapshot: { bytes: Buffer; sha256: string; fileName: string; mediaType: string } | null = null;
  if (data.snapshot) {
    if (data.snapshot.fileName.includes('/') || data.snapshot.fileName.includes(String.fromCharCode(92))) throw badRequest('Snapshot file name cannot include a path.');
    const bytes = Buffer.from(data.snapshot.base64,'base64');
    if (!bytes.length || bytes.length > 1048576 || bytes.toString('base64') !== data.snapshot.base64) throw badRequest('Snapshot must be valid base64 and at most 1 MiB.');
    const hash = createHash('sha256').update(bytes).digest('hex');
    if (hash !== data.snapshot.sha256) throw Object.assign(new Error('Snapshot hash does not match the uploaded bytes.'),{status:409,code:'SOURCE_SNAPSHOT_HASH_MISMATCH'});
    snapshot = {bytes,sha256:hash,fileName:data.snapshot.fileName,mediaType:data.snapshot.mediaType};
  }

  const education = group === 'education';
  const sourceTable = education ? 'university_sources' : 'scholarship_sources';
  const evidenceTable = education ? 'education_field_evidence' : 'scholarship_field_evidence';
  const reviewColumn = education ? 'education_source_id' : 'scholarship_source_id';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const initialSource = (await client.query('SELECT * FROM '+sourceTable+' WHERE id=$1',[sourceId])).rows[0];
    if (!initialSource) throw notFound('Source record not found.');
    const parent = sourceParent(group, initialSource);
    const recordTable = parent.type === 'programs' ? 'academic_programs' : parent.type;
    // Lock the parent before the source, in the same order as publication.
    const record = (await client.query('SELECT * FROM '+recordTable+' WHERE id=$1 FOR UPDATE',[parent.id])).rows[0];
    if (!record) throw notFound('Catalogue record not found.');
    if (record.status !== 'in_review' && record.status !== 'draft') throw Object.assign(new Error('Return the record to review before changing its evidence.'),{status:409,code:'CATALOGUE_RECORD_NOT_IN_REVIEW'});
    const sourceResult = await client.query('SELECT * FROM '+sourceTable+' WHERE id=$1 FOR UPDATE',[sourceId]);
    const source = sourceResult.rows[0];
    if (!source) throw notFound('Source record not found.');
    const lockedParent = sourceParent(group, source);
    if (lockedParent.type !== parent.type || lockedParent.id !== parent.id) throw Object.assign(new Error('Source changed; reload the review.'),{status:409});
    if (data.decision === 'verified' && (source.source_type !== 'official' || source.source_use_classification === 'prohibited') && data.fieldDecisions.some(x=>x.decisionType==='APPROVE_CLAIM')) throw badRequest('Only permitted official-source claims may be approved.');
    const fields = new Map(cataloguePublicFields(parent.type, record).map(field => [field.fieldName, field.fieldValue]));
    for (const item of data.fieldDecisions) {
      if (catalogueFields[parent.type].supplemental.includes(item.fieldName)) {
        if (!item.fieldValue) throw badRequest('Enter the exact source supported value for each supplemental claim.');
        fields.set(item.fieldName,item.fieldValue);
      } else if (!fields.has(item.fieldName) || item.fieldValue !== undefined) {
        throw badRequest('Review only populated record fields or supported supplemental claims.');
      }
    }
    const status = data.decision === 'verified' ? (source.source_type === 'official' ? 'officially_verified' : 'secondary_source') : data.decision === 'not_recent' ? 'official_source_not_recent' : 'unavailable';
    const review = await client.query('INSERT INTO catalogue_source_reviews('+reviewColumn+',outcome,checked_at,next_review_at,reviewed_by,evidence_note,snapshot_sha256) VALUES($1,$2,now(),$3,$4,$5,$6) RETURNING id,checked_at,snapshot_sha256',[sourceId,data.decision,data.nextReviewAt ?? null,req.user!.id,data.notes,snapshot?.sha256 ?? null]);
    const reviewId = String(review.rows[0].id);
    if (snapshot) await client.query('INSERT INTO catalogue_source_review_snapshots(source_review_id,file_name,media_type,snapshot_bytes,sha256,created_by) VALUES($1,$2,$3,$4,$5,$6)',[reviewId,snapshot.fileName,snapshot.mediaType,snapshot.bytes,snapshot.sha256,req.user!.id]);
    await client.query('UPDATE '+sourceTable+' SET freshness_status=$2,checked_at=now(),next_review_at=$3,review_notes=$4 WHERE id=$1',[sourceId,status,data.nextReviewAt ?? null,data.notes]);
    const recordType = parent.type;
    const recordId = parent.id;
    await client.query('UPDATE '+recordTable+" SET lifecycle_state='CANDIDATE',verification_status='unverified',updated_at=now() WHERE id=$1",[recordId]);
    const saved = [];
    for (const item of data.fieldDecisions) {
      const evidenceStatus = item.decisionType === 'APPROVE_CLAIM' ? 'officially_verified' : 'unverified';
      const fieldValue = fields.get(item.fieldName)!;
      const parentColumn = group === 'scholarship' ? 'scholarship_id' : parent.type === 'programs' ? 'program_id' : 'university_id';
      const entryYear = parent.type === 'universities' ? null : record.entry_year ?? null;
      const existing = await client.query('SELECT id FROM '+evidenceTable+' WHERE source_id=$1 AND field_name=$2 AND field_value=$3 AND entry_year IS NOT DISTINCT FROM $4 FOR UPDATE',[sourceId,item.fieldName,fieldValue,entryYear]);
      if (existing.rowCount) {
        await client.query('UPDATE '+evidenceTable+' SET verification_status=$5,checked_at=CASE WHEN $5=$6 THEN now() ELSE NULL END WHERE source_id=$1 AND field_name=$2 AND field_value=$3 AND entry_year IS NOT DISTINCT FROM $4',[sourceId,item.fieldName,fieldValue,entryYear,evidenceStatus,'officially_verified']);
      } else {
        await client.query('INSERT INTO '+evidenceTable+'('+parentColumn+',source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $6=$7 THEN now() ELSE NULL END)',[recordId,sourceId,item.fieldName,fieldValue,entryYear,evidenceStatus,'officially_verified']);
      }
      const referenceId = 'catalogue:'+recordType+':'+recordId+':'+item.fieldName;
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['claim:'+referenceId]);
      const previous = await client.query("SELECT id FROM reviewer_decision_ledger WHERE reference_type='claim' AND reference_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE",[referenceId]);
      if (!snapshot) throw badRequest('Field review requires a source snapshot.');
      const audit = {surface:'catalogue-source-review',recordType,recordId,fieldName:item.fieldName,fieldValue,sourceId,sourceUrl:String(source.url),sourceTitle:String(source.title),sourceReviewId:reviewId,sourceSnapshotSha256:snapshot.sha256};
      const inserted = await client.query("INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,supersedes_decision_id,audit_metadata) VALUES('claim',$1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING id,created_at",[referenceId,recordId,req.user!.id,item.decisionType,item.rationale,snapshot.sha256,previous.rows[0]?.id ?? null,JSON.stringify(audit)]);
      const decisionId = String(inserted.rows[0].id);
      await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.reviewer_decision','reviewer_decision',$2,$3::jsonb)",[req.user!.id,decisionId,JSON.stringify({...audit,decisionType:item.decisionType,rationale:item.rationale})]);
      saved.push({decisionId,fieldName:item.fieldName,decisionType:item.decisionType});
    }
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.source.reviewed',$2,$3,$4::jsonb)",[req.user!.id,group+'_source',sourceId,JSON.stringify({decision:data.decision,reviewId,snapshotSha256:snapshot?.sha256 ?? null,fieldDecisions:saved})]);
    await client.query('COMMIT');
    res.status(201).json({source:{id:sourceId,freshness_status:status,checked_at:review.rows[0].checked_at,next_review_at:data.nextReviewAt ?? null},review:{id:reviewId,snapshotSha256:snapshot?.sha256 ?? null,fieldsReviewed:saved.length,decisions:saved}});
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

export default router;
