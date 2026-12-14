import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest } from '../../lib.js';

const router=Router();
router.use(requireAdmin);
router.get('/policies',asyncRoute(async(_req,res)=>{
  const result=await pool.query('SELECT policy_key,data_classification,retention_days,enabled,legal_basis_reference,approved_by,approved_at,updated_at FROM data_retention_policies ORDER BY policy_key');
  res.setHeader('Cache-Control','private, no-store');
  res.json({policies:result.rows,automaticDeletionEnabled:false,approvalRequired:['data retention periods','lawful contact policy','legal basis']});
}));
router.put('/policies/:key',requireCsrf,asyncRoute(async(req,res)=>{
  const key=z.enum(['student_account','agency_workspace','institution_workspace','crm_lead','document','communication','consent_record']).safeParse(req.params.key);
  const parsed=z.object({dataClassification:z.enum(['public','internal','confidential','sensitive']),retentionDays:z.number().int().min(1).max(36500).nullable().optional(),legalBasisReference:z.string().trim().min(8).max(240).nullable().optional()}).strict().safeParse(req.body);
  if(!key.success||!parsed.success)throw badRequest('Provide a supported data scope, classification and optional retention draft.');
  const result=await pool.query(`INSERT INTO data_retention_policies(policy_key,data_classification,retention_days,enabled,legal_basis_reference,created_by,updated_at)
    VALUES($1,$2,$3,false,$4,$5,now()) ON CONFLICT(policy_key) DO UPDATE SET data_classification=EXCLUDED.data_classification,retention_days=EXCLUDED.retention_days,enabled=false,legal_basis_reference=EXCLUDED.legal_basis_reference,approved_by=NULL,approved_at=NULL,created_by=EXCLUDED.created_by,updated_at=now()
    RETURNING policy_key,data_classification,retention_days,enabled,legal_basis_reference,approved_by,approved_at,updated_at`,[key.data,parsed.data.dataClassification,parsed.data.retentionDays??null,parsed.data.legalBasisReference??null,req.user!.id]);
  await pool.query("INSERT INTO data_retention_audit_events(actor_id,policy_key,event_type,metadata) VALUES($1,$2,'policy_configured',$3::jsonb)",[req.user!.id,key.data,JSON.stringify({enabled:false,approvalRequired:true})]);
  res.status(200).json({policy:result.rows[0],automaticDeletionEnabled:false,approvalRequired:true});
}));
router.get('/holds',asyncRoute(async(_req,res)=>{
  const result=await pool.query('SELECT id,subject_type,subject_id,scope,reason_reference,created_by,created_at FROM data_retention_holds WHERE released_at IS NULL ORDER BY created_at DESC LIMIT 200');
  res.setHeader('Cache-Control','private, no-store');res.json({holds:result.rows});
}));
router.post('/holds',requireCsrf,asyncRoute(async(req,res)=>{
  const parsed=z.object({subjectType:z.enum(['user','workspace','document','crm_lead']),subjectId:z.string().uuid(),scope:z.enum(['all','documents','communications','crm','workspace']),reasonReference:z.string().trim().min(8).max(240)}).strict().safeParse(req.body);
  if(!parsed.success)throw badRequest('Provide a valid legal hold scope and review reference.');
  const result=await pool.query(`INSERT INTO data_retention_holds(subject_type,subject_id,scope,reason_reference,created_by)
    VALUES($1,$2,$3,$4,$5) RETURNING id,subject_type,subject_id,scope,reason_reference,created_at`,[parsed.data.subjectType,parsed.data.subjectId,parsed.data.scope,parsed.data.reasonReference,req.user!.id]);
  await pool.query("INSERT INTO data_retention_audit_events(actor_id,event_type,metadata) VALUES($1,'hold_created',$2::jsonb)",[req.user!.id,JSON.stringify({holdId:result.rows[0].id,subjectType:parsed.data.subjectType,scope:parsed.data.scope})]);
  res.status(201).json({hold:result.rows[0]});
}));
router.delete('/holds/:id',requireCsrf,asyncRoute(async(req,res)=>{
  const id=z.string().uuid().safeParse(req.params.id);if(!id.success)throw badRequest('Provide a valid hold identifier.');
  const result=await pool.query(`UPDATE data_retention_holds SET released_by=$1,released_at=now() WHERE id=$2 AND released_at IS NULL RETURNING id,subject_type,subject_id,scope,released_at`,[req.user!.id,id.data]);
  if(!result.rowCount)return res.status(404).json({error:{code:'RETENTION_HOLD_NOT_FOUND',message:'Active legal hold not found.'}});
  await pool.query("INSERT INTO data_retention_audit_events(actor_id,event_type,metadata) VALUES($1,'hold_released',$2::jsonb)",[req.user!.id,JSON.stringify({holdId:id.data,subjectType:result.rows[0].subject_type,scope:result.rows[0].scope})]);
  res.json({hold:result.rows[0]});
}));
router.get('/dry-run',asyncRoute(async(req,res)=>{
  const document=await pool.query(`SELECT count(DISTINCT d.id)::int AS expired_document_count,
      count(DISTINCT d.id) FILTER(WHERE h.id IS NOT NULL)::int AS held_document_count
    FROM student_documents d LEFT JOIN data_retention_holds h ON h.released_at IS NULL AND ((h.subject_type='user' AND h.subject_id=d.user_id AND h.scope IN ('all','documents')) OR (h.subject_type='document' AND h.subject_id=d.id AND h.scope IN ('all','documents')))
    WHERE d.deleted_at IS NULL AND d.expires_at<=current_date`);
  const policies=await pool.query('SELECT policy_key,data_classification,retention_days,enabled,approved_by,approved_at FROM data_retention_policies ORDER BY policy_key');
  await pool.query("INSERT INTO data_retention_audit_events(actor_id,event_type,metadata) VALUES($1,'dry_run',$2::jsonb)",[req.user!.id,JSON.stringify({candidateDocumentCount:document.rows[0].expired_document_count,deleted:false})]);
  res.setHeader('Cache-Control','private, no-store');
  res.json({generatedAt:new Date().toISOString(),dryRun:true,deleted:false,candidateCounts:{studentDocumentsExpiredByUserDate:document.rows[0].expired_document_count,documentsUnderActiveHold:document.rows[0].held_document_count},policies:policies.rows,limitations:['Workspace, CRM and communications retention windows have no legal approval and are not evaluated for deletion.','Document expiry is the user-entered document date, not an approved legal retention rule.','No data was deleted.']});
}));

export default router;
