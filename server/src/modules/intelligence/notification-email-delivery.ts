import { pool } from '../../../db/index.js';
import { emailProviderState,emailTemplate,sendTransactionalEmail } from '../auth/email.js';

type ClaimedEmail={id:string;user_id:string;notification_id:string;notification_title:string;notification_body:string;idempotency_key:string;attempt_count:number};
export type NotificationEmailBatchResult={state:'disabled'|'not_configured'|'processed';provider:string;claimed:number;sent:number;failed:number;suppressed:number};

/** Sends opted-in in-app reminders only when the worker feature flag is enabled. */
export async function deliverNotificationEmailBatch(
  env:NodeJS.ProcessEnv=process.env,
  send=sendTransactionalEmail,
  batchSize=20,
  userId?:string,
):Promise<NotificationEmailBatchResult>{
  if(env.ALERT_EMAIL_DELIVERY_ENABLED!=='true')return{state:'disabled',provider:'unconfigured',claimed:0,sent:0,failed:0,suppressed:0};
  const provider=emailProviderState(env);
  if(!provider.configured)return{state:'not_configured',provider:provider.provider,claimed:0,sent:0,failed:0,suppressed:0};
  const limit=Math.max(1,Math.min(100,Math.trunc(batchSize)));
  let suppressed=0;
  const claimed=await (async()=>{
    const client=await pool.connect();
    try{
      await client.query('BEGIN');
      const withdrawn=await client.query(`UPDATE notification_email_outbox o SET status='suppressed',lease_started_at=NULL,next_retry_at=NULL,last_error_code=NULL,updated_at=now()
        WHERE (o.status IN ('pending','failed') OR (o.status='sending' AND o.lease_started_at<now()-interval '10 minutes'))
          AND NOT EXISTS (SELECT 1 FROM user_preferences p WHERE p.user_id=o.user_id AND p.email_notifications=true)`);
      suppressed=withdrawn.rowCount??0;
      const rows=await client.query<ClaimedEmail>(`WITH candidates AS (
        SELECT o.id FROM notification_email_outbox o
          JOIN user_preferences pref ON pref.user_id=o.user_id AND pref.email_notifications=true
         WHERE o.attempt_count<8 AND ($2::uuid IS NULL OR o.user_id=$2::uuid) AND (
           (o.status IN ('pending','failed') AND (o.next_retry_at IS NULL OR o.next_retry_at<=now()))
           OR (o.status='sending' AND o.lease_started_at<now()-interval '10 minutes')
         )
         ORDER BY o.created_at,o.id LIMIT $1 FOR UPDATE OF o SKIP LOCKED
      )
      UPDATE notification_email_outbox o SET status='sending',attempt_count=o.attempt_count+1,lease_started_at=now(),updated_at=now()
        FROM candidates c WHERE o.id=c.id
      RETURNING o.id,o.user_id,o.notification_id,o.idempotency_key,o.attempt_count`,[limit,userId??null]);
      const enriched:ClaimedEmail[]=[];
      for(const row of rows.rows){
        const notification=await client.query('SELECT title,body FROM notifications WHERE id=$1 AND user_id=$2',[row.notification_id,row.user_id]);
        if(!notification.rowCount){await client.query("UPDATE notification_email_outbox SET status='suppressed',lease_started_at=NULL,updated_at=now() WHERE id=$1",[row.id]);continue;}
        enriched.push({...row,notification_title:notification.rows[0].title,notification_body:notification.rows[0].body});
      }
      await client.query('COMMIT');
      return enriched;
    }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  })();
  let sent=0,failed=0;
  for(const item of claimed){
    const recipient=await pool.query('SELECT u.email,p.email_notifications FROM users u JOIN user_preferences p ON p.user_id=u.id WHERE u.id=$1',[item.user_id]);
    if(!recipient.rowCount||recipient.rows[0].email_notifications!==true){
      await pool.query("UPDATE notification_email_outbox SET status='suppressed',lease_started_at=NULL,next_retry_at=NULL,last_error_code=NULL,updated_at=now() WHERE id=$1 AND status='sending'",[item.id]);
      suppressed++;continue;
    }
    const message=emailTemplate('reminder',item.notification_title,item.notification_body);
    const result=await send({to:recipient.rows[0].email,...message},env,fetch,item.idempotency_key);
    if(result.status==='sent'){
      await pool.query("UPDATE notification_email_outbox SET status='accepted',provider=$2,provider_message_id=$3,lease_started_at=NULL,next_retry_at=NULL,last_error_code=NULL,updated_at=now() WHERE id=$1 AND status='sending'",[item.id,result.provider,result.messageId??null]);
      sent++;
    }else{
      const code=result.status==='failed'?result.errorCode??'EMAIL_DELIVERY_FAILED':'EMAIL_NOT_CONFIGURED';
      const retryAfterSeconds=Math.min(6*60*60,60*2**Math.min(item.attempt_count-1,8));
      await pool.query(`UPDATE notification_email_outbox SET status='failed',provider=$2,provider_message_id=NULL,lease_started_at=NULL,next_retry_at=CASE WHEN attempt_count>=8 THEN NULL ELSE now()+make_interval(secs=>$3) END,last_error_code=$4,updated_at=now() WHERE id=$1 AND status='sending'`,[item.id,result.provider,retryAfterSeconds,code]);
      failed++;
    }
  }
  return{state:'processed',provider:provider.provider,claimed:claimed.length,sent,failed,suppressed};
}
