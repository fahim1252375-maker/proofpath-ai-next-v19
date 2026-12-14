import { pool } from '../../../db/index.js';
import { deletePrivateObject } from './private-object-storage.js';

export async function processObjectDeletionOnce(deleteObject:typeof deletePrivateObject=deletePrivateObject){
  const client=await pool.connect();
  let job:{id:string;object_key:string;storage_provider:'s3'|'filesystem';attempt_count:number}|undefined;
  try{
    await client.query('BEGIN');
    await client.query("UPDATE document_object_deletion_jobs SET status='error',lease_started_at=NULL,error_code='DELETE_LEASE_EXPIRED',next_attempt_at=now(),updated_at=now() WHERE status='running' AND lease_started_at<now()-interval '2 minutes'");
    const rows=await client.query(`WITH candidate AS (SELECT id FROM document_object_deletion_jobs
      WHERE status IN ('pending','error') AND attempt_count<8 AND next_attempt_at<=now()
      ORDER BY next_attempt_at,created_at FOR UPDATE SKIP LOCKED LIMIT 1)
      UPDATE document_object_deletion_jobs j SET status='running',lease_started_at=now(),attempt_count=j.attempt_count+1,updated_at=now()
      FROM candidate WHERE j.id=candidate.id RETURNING j.id,j.object_key,j.storage_provider,j.attempt_count`);
    job=rows.rows[0];
    await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  if(!job)return{claimed:false as const};
  try{
    await deleteObject(job.object_key,{provider:job.storage_provider});
    await pool.query("UPDATE document_object_deletion_jobs SET status='deleted',lease_started_at=NULL,error_code=NULL,completed_at=now(),updated_at=now() WHERE id=$1 AND status='running'",[job.id]);
    return{claimed:true as const,status:'deleted' as const,attempt:job.attempt_count};
  }catch{
    const terminal=job.attempt_count>=8;
    const seconds=Math.min(3600,30*2**Math.max(0,job.attempt_count-1));
    await pool.query(`UPDATE document_object_deletion_jobs SET status='error',lease_started_at=NULL,error_code='OBJECT_DELETE_FAILED',
      completed_at=CASE WHEN $2 THEN now() ELSE NULL END,next_attempt_at=now()+($3::text||' seconds')::interval,updated_at=now() WHERE id=$1 AND status='running'`,[job.id,terminal,seconds]);
    return{claimed:true as const,status:'error' as const,attempt:job.attempt_count};
  }
}
