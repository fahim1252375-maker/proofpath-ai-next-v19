import { createHash } from 'node:crypto';
import { pool } from '../../../db/index.js';
import { scanWithClamAv, type MalwareScanResult } from './malware-scan.js';
import { readPrivateObject } from './private-object-storage.js';

export type ScanJob = { id:string; document_id:string; user_id:string; document_sha256:string; attempt_count:number };
export type Scanner = (content:Buffer) => Promise<MalwareScanResult>;

/** Enqueue is safe to call repeatedly for a specific immutable document version. */
export async function enqueueDocumentScan(documentId:string,userId:string,sha256:string) {
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const document=await client.query('SELECT id,user_id,sha256 FROM student_documents WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL FOR UPDATE',[documentId,userId]);
    if(!document.rowCount||document.rows[0].sha256!==sha256) { await client.query('ROLLBACK'); return null; }
    const inserted=await client.query(`INSERT INTO document_scan_jobs(document_id,user_id,document_sha256)
      VALUES($1,$2,$3) ON CONFLICT(document_id,document_sha256) DO UPDATE SET
        status=CASE WHEN document_scan_jobs.status IN ('error','not_configured') THEN 'pending' ELSE document_scan_jobs.status END,
        attempt_count=CASE WHEN document_scan_jobs.status IN ('error','not_configured') THEN 0 ELSE document_scan_jobs.attempt_count END,
        next_attempt_at=CASE WHEN document_scan_jobs.status IN ('error','not_configured') THEN now() ELSE document_scan_jobs.next_attempt_at END,
        error_code=CASE WHEN document_scan_jobs.status IN ('error','not_configured') THEN NULL ELSE document_scan_jobs.error_code END,
        completed_at=CASE WHEN document_scan_jobs.status IN ('error','not_configured') THEN NULL ELSE document_scan_jobs.completed_at END,
        updated_at=now()
      RETURNING id,status,attempt_count`,[documentId,userId,sha256]);
    if(inserted.rows[0].status==='pending') await client.query("INSERT INTO document_scan_events(job_id,event_type) VALUES($1,'queued')",[inserted.rows[0].id]);
    await client.query('COMMIT');
    return inserted.rows[0];
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

/** Claims one job with SKIP LOCKED so multiple local workers do not scan it twice. */
export async function claimDocumentScanJob():Promise<ScanJob|null> {
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    // Recover abandoned leases after 2 minutes; retries remain bounded.
    await client.query(`UPDATE document_scan_jobs SET status=CASE WHEN attempt_count>=8 THEN 'error' ELSE 'pending' END,
      lease_started_at=NULL,next_attempt_at=now(),error_code=CASE WHEN attempt_count>=8 THEN 'SCAN_LEASE_EXHAUSTED' ELSE NULL END,
      completed_at=CASE WHEN attempt_count>=8 THEN now() ELSE NULL END,updated_at=now()
      WHERE status='running' AND lease_started_at<now()-interval '2 minutes'`);
    const claimed=await client.query(`WITH candidate AS (
      SELECT id FROM document_scan_jobs WHERE status IN ('pending','error') AND attempt_count<8 AND next_attempt_at<=now()
      ORDER BY next_attempt_at,created_at FOR UPDATE SKIP LOCKED LIMIT 1
    ) UPDATE document_scan_jobs j SET status='running',lease_started_at=now(),attempt_count=j.attempt_count+1,updated_at=now()
      FROM candidate WHERE j.id=candidate.id RETURNING j.id,j.document_id,j.user_id,j.document_sha256,j.attempt_count`);
    if(claimed.rowCount) await client.query("INSERT INTO document_scan_events(job_id,event_type,metadata) VALUES($1,'started',jsonb_build_object('attempt',$2::integer))",[claimed.rows[0].id,claimed.rows[0].attempt_count]);
    await client.query('COMMIT');
    return claimed.rows[0]??null;
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

export async function processDocumentScanJob(job:ScanJob,scanner:Scanner=content=>scanWithClamAv(content)) {
  const current=await pool.query('SELECT content,sha256,storage_provider,object_key FROM student_documents WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL',[job.document_id,job.user_id]);
  if(!current.rowCount||current.rows[0].sha256!==job.document_sha256) return finish(job,{status:'error',code:'DOCUMENT_VERSION_CHANGED'});
  let content:Buffer;
  try{content=['s3','filesystem'].includes(current.rows[0].storage_provider)
    ?await readPrivateObject(current.rows[0].object_key,{provider:current.rows[0].storage_provider})
    :Buffer.from(current.rows[0].content);}
  catch{return finish(job,{status:'error',code:'OBJECT_STORAGE_READ_FAILED'});}
  if(createHash('sha256').update(content).digest('hex')!==job.document_sha256) return finish(job,{status:'error',code:'DOCUMENT_INTEGRITY_FAILED'});
  return finish(job,await scanner(content));
}

async function finish(job:ScanJob,result:MalwareScanResult|{status:'error';code:string}) {
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const locked=await client.query("SELECT id,attempt_count FROM document_scan_jobs WHERE id=$1 AND status='running' FOR UPDATE",[job.id]);
    if(!locked.rowCount){await client.query('ROLLBACK');return {status:'lease_lost'};}
    const attempts=Number(locked.rows[0].attempt_count);
    if(result.status==='not_configured') {
      await client.query("UPDATE document_scan_jobs SET status='not_configured',lease_started_at=NULL,error_code='SCANNER_NOT_CONFIGURED',completed_at=now(),updated_at=now() WHERE id=$1",[job.id]);
      await client.query("INSERT INTO document_scan_events(job_id,event_type,metadata) VALUES($1,'not_configured','{}'::jsonb)",[job.id]);
    } else if(result.status==='clean'||result.status==='infected') {
      await client.query(`UPDATE document_scan_jobs SET status=$2,lease_started_at=NULL,scanner='clamav',scanner_signature=$3,error_code=NULL,completed_at=now(),updated_at=now() WHERE id=$1`,[job.id,result.status,result.status==='infected'?result.signature:null]);
      await client.query(`UPDATE student_documents SET malware_scan_status=$2,malware_scanned_at=now(),malware_scan_error_code=NULL,updated_at=now()
        WHERE id=$1 AND user_id=$3 AND sha256=$4 AND deleted_at IS NULL`,[job.document_id,result.status,job.user_id,job.document_sha256]);
      await client.query("INSERT INTO document_scan_events(job_id,event_type,metadata) VALUES($1,$2,$3::jsonb)",[job.id,result.status,JSON.stringify(result.status==='infected'?{signature:result.signature}:{scanner:'clamav'})]);
    } else {
      const terminal=attempts>=8;
      const delaySeconds=Math.min(3600,30*2**Math.max(0,attempts-1));
      const code=result.code;
      await client.query(`UPDATE document_scan_jobs SET status='error',lease_started_at=NULL,error_code=$2,
        completed_at=CASE WHEN $3 THEN now() ELSE NULL END,
        next_attempt_at=CASE WHEN $3 THEN now() ELSE now()+($4||' seconds')::interval END,updated_at=now() WHERE id=$1`,[job.id,code,terminal,delaySeconds]);
      if(terminal) await client.query("UPDATE student_documents SET malware_scan_status='error',malware_scanned_at=now(),malware_scan_error_code=$3,updated_at=now() WHERE id=$1 AND user_id=$2 AND sha256=$4 AND deleted_at IS NULL",[job.document_id,job.user_id,code,job.document_sha256]);
      await client.query("INSERT INTO document_scan_events(job_id,event_type,metadata) VALUES($1,$2,$3::jsonb)",[job.id,terminal?'error':'retry',JSON.stringify({code,attempt:attempts,nextRetrySeconds:terminal?null:delaySeconds})]);
    }
    await client.query('COMMIT');
    return {status:result.status,attempt:attempts};
  } catch(error) {await client.query('ROLLBACK');throw error;} finally {client.release();}
}

export async function runDocumentScanWorkerOnce(scanner?:Scanner) {
  const job=await claimDocumentScanJob();
  if(!job)return {claimed:false as const};
  return {claimed:true as const,jobId:job.id,...await processDocumentScanJob(job,scanner)};
}
