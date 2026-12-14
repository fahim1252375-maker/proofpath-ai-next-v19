import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';

const router=Router();router.use(requireAdmin);
router.get('/',asyncRoute(async(req,res)=>{
  const limit=Math.max(1,Math.min(100,Number(req.query.limit)||50));
  const status=typeof req.query.status==='string'?req.query.status:'';
  if(status&&!['pending','running','clean','infected','error','not_configured'].includes(status))throw badRequest('Choose a supported scan state.');
  const [counts,jobs]=await Promise.all([
    pool.query('SELECT status,count(*)::int AS count FROM document_scan_jobs GROUP BY status ORDER BY status'),
    pool.query(`SELECT id,document_id,user_id,document_sha256,status,attempt_count,next_attempt_at,lease_started_at,scanner,error_code,completed_at,created_at,updated_at FROM document_scan_jobs WHERE ($1='' OR status=$1) ORDER BY created_at DESC LIMIT $2`,[status,limit]),
  ]);
  const scannerConfigured=process.env.DOCUMENT_MALWARE_SCAN_ENABLED==='true'&&Boolean(process.env.CLAMAV_HOST?.trim())&&Number.isInteger(Number(process.env.CLAMAV_PORT??3310));
  res.setHeader('Cache-Control','private, no-store');res.json({counts:counts.rows,jobs:jobs.rows,limit,scannerConfigurationPresent:scannerConfigured,scannerVerification:'configuration_only; no scanner request made'});
}));
router.post('/:id/retry',requireCsrf,asyncRoute(async(req,res)=>{
  const id=requireUuid(req.params.id);const parsed=z.object({}).strict().safeParse(req.body??{});if(!parsed.success)throw badRequest('Request body must be empty.');
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const rows=await client.query(`UPDATE document_scan_jobs j SET status='pending',attempt_count=0,next_attempt_at=now(),lease_started_at=NULL,error_code=NULL,completed_at=NULL,updated_at=now()
      WHERE j.id=$1 AND j.status IN ('error','not_configured') AND EXISTS(SELECT 1 FROM student_documents d WHERE d.id=j.document_id AND d.user_id=j.user_id AND d.sha256=j.document_sha256 AND d.deleted_at IS NULL)
      RETURNING id,document_id,status,attempt_count`,[id]);
    if(!rows.rowCount)throw notFound('Retryable scan job not found.');
    await client.query("INSERT INTO document_scan_events(job_id,actor_id,event_type,metadata) VALUES($1,$2,'queued','{\"adminRetry\":true}'::jsonb)",[id,req.user!.id]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'student_document.scan_requeued','document_scan_job',$2,'{}'::jsonb)",[req.user!.id,id]);
    await client.query('COMMIT');res.status(202).json({job:rows.rows[0]});
  }catch(error){await client.query('ROLLBACK').catch(()=>undefined);throw error;}finally{client.release();}
}));
export default router;
