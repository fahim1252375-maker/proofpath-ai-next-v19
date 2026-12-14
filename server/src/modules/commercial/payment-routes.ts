import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';
import { createSslCommerzSandboxSession, sslCommerzSandboxState, validateSslCommerzSandboxTransaction } from './sslcommerz-sandbox.js';

const router=Router();
const paymentCallbackLimit=rateLimit({windowMs:60_000,limit:30,standardHeaders:true,legacyHeaders:false});
router.use(express.urlencoded({extended:false,limit:'16kb'}));
const money=(value:string|number)=>{const n=Number(value);return Number.isFinite(n)?Math.round(n*100):NaN;};
const ipnSchema=z.object({val_id:z.string().trim().min(1).max(80),tran_id:z.string().trim().min(8).max(64)}).passthrough();
export function matchesPendingPayment(expected:{transactionReference:string;validationId:string;amount:string|number;currency:string;expiresAt:string|Date},validation:Awaited<ReturnType<typeof validateSslCommerzSandboxTransaction>>,now=Date.now()){
  return validation.valid&&validation.transactionId===expected.transactionReference&&validation.validationId===expected.validationId&&
    money(validation.amount??'')===money(expected.amount)&&String(validation.currency??'').toUpperCase()===String(expected.currency).trim().toUpperCase()&&Date.parse(String(expected.expiresAt))>now;
}

/** Browser returns never grant entitlements; only the validated IPN can do that. */
router.all('/return/:result',asyncRoute(async(req,res)=>{
  const result=String(req.params.result);
  if(!['success','fail','cancel'].includes(result))return res.status(404).json({error:{code:'PAYMENT_RETURN_NOT_FOUND',message:'Payment return route not found.'}});
  const transactionReference=typeof req.query.tran_id==='string'?req.query.tran_id:typeof req.body?.tran_id==='string'?req.body.tran_id:'';
  const rows=transactionReference?await pool.query('SELECT status FROM payment_checkout_sessions WHERE transaction_reference=$1',[transactionReference]):{rows:[]};
  res.setHeader('Cache-Control','no-store');
  return res.status(202).json({returnState:result,confirmed:Boolean(rows.rows[0]?.status==='validated'),paymentStatus:rows.rows[0]?.status??'pending',message:'The browser return is not payment confirmation. Server-side provider validation determines payment status.'});
}));

/** Public callback; provider fields are only hints until server-side validation succeeds. */
router.post('/ipn',paymentCallbackLimit,asyncRoute(async(req,res)=>{
  const parsed=ipnSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:{code:'PAYMENT_INVALID_CALLBACK',message:'A validation reference and transaction reference are required.'}});
  const {val_id:validationId,tran_id:transactionReference}=parsed.data;
  const payloadHash=createHash('sha256').update(JSON.stringify({validationId,transactionReference})).digest('hex');
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const found=await client.query(`SELECT s.id,s.transaction_id,s.user_id,s.status,s.transaction_reference,
      t.plan_code,t.amount,t.currency,t.status AS transaction_status
      FROM payment_checkout_sessions s JOIN billing_transactions t ON t.id=s.transaction_id
      WHERE s.transaction_reference=$1 FOR UPDATE OF s,t`,[transactionReference]);
    if(!found.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:{code:'PAYMENT_NOT_FOUND',message:'Payment session not found.'}});}
    const session=found.rows[0];
    const duplicate=await client.query("SELECT outcome FROM payment_provider_events WHERE provider='sslcommerz' AND event_key=$1",[validationId]);
    if(duplicate.rowCount&&session.status==='validated'){await client.query('COMMIT');return res.json({accepted:true,duplicate:true});}
    if(!['pending','processing'].includes(session.status)){await client.query('ROLLBACK');return res.status(409).json({error:{code:'PAYMENT_NOT_PENDING',message:'This payment session cannot be validated in its current state.'}});}
    await client.query("UPDATE payment_checkout_sessions SET status='processing',updated_at=now() WHERE id=$1",[session.id]);
    await client.query('COMMIT');

    const validation=await validateSslCommerzSandboxTransaction(validationId);
    const client2=await pool.connect();
    try{
      await client2.query('BEGIN');
      const locked=await client2.query(`SELECT s.id,s.transaction_id,s.user_id,s.status,s.transaction_reference,s.expires_at,
        t.plan_code,t.amount,t.currency,t.status AS transaction_status
        FROM payment_checkout_sessions s JOIN billing_transactions t ON t.id=s.transaction_id
        WHERE s.id=$1 FOR UPDATE OF s,t`,[session.id]);
      const current=locked.rows[0];
      if(current.status==='validated') { await client2.query('COMMIT'); return res.json({accepted:true,duplicate:true}); }
      const matches=matchesPendingPayment({transactionReference,validationId,amount:current.amount,currency:current.currency,expiresAt:current.expires_at},validation);
      const eventOutcome=matches?'accepted':validation.status==='UNAVAILABLE'?'unavailable':'rejected';
      await client2.query(`INSERT INTO payment_provider_events(provider,event_key,transaction_id,payload_sha256,outcome,error_code)
        VALUES('sslcommerz',$1,$2,$3,$4,$5) ON CONFLICT(provider,event_key) DO NOTHING`,[validationId,current.transaction_id,payloadHash,eventOutcome,matches?null:validation.errorCode??'PAYMENT_VALIDATION_MISMATCH']);
      if(!matches){
        const unavailable=validation.status==='UNAVAILABLE';
        await client2.query(`UPDATE payment_checkout_sessions SET status=$2,failure_code=$3,updated_at=now() WHERE id=$1`,[current.id,unavailable?'pending':'failed',validation.errorCode??'PAYMENT_VALIDATION_MISMATCH']);
        await client2.query("INSERT INTO payment_audit_events(transaction_id,event_type,metadata) VALUES($1,$2,$3::jsonb)",[current.transaction_id,unavailable?'provider_validation_unavailable':'validation_rejected',JSON.stringify({validationStatus:validation.status})]);
        await client2.query('COMMIT');
        return res.status(unavailable?503:400).json({error:{code:validation.errorCode??'PAYMENT_VALIDATION_MISMATCH',message:unavailable?'Payment validation is temporarily unavailable.':'Payment validation did not match the pending order.'}});
      }
      await client2.query("UPDATE billing_transactions SET status='succeeded',provider_reference=$2,provider_event_id=$3,occurred_at=now() WHERE id=$1 AND status='pending'",[current.transaction_id,validation.bankTransactionId??null,validationId]);
      await client2.query("UPDATE payment_checkout_sessions SET status='validated',provider_validation_id=$2,validated_at=now(),failure_code=NULL,updated_at=now() WHERE id=$1",[current.id,validationId]);
      const interval=await client2.query('SELECT billing_interval FROM subscription_plans WHERE code=$1 AND status=\'available\'', [current.plan_code]);
      if(!interval.rowCount)throw new Error('Validated payment refers to a plan which is no longer available.');
      const duration=interval.rows[0].billing_interval;
      const renewsAt=duration==='monthly'?"now()+interval '1 month'":duration==='annual'?"now()+interval '1 year'":null;
      await client2.query(`INSERT INTO user_subscriptions(user_id,plan_code,status,starts_at,ends_at,renews_at,provider)
        VALUES($1,$2,'active',now(),${duration==='monthly'?'now()+interval \'1 month\'':duration==='annual'?'now()+interval \'1 year\'':'NULL'},${renewsAt??'NULL'},'sslcommerz')
        ON CONFLICT(user_id) DO UPDATE SET plan_code=EXCLUDED.plan_code,status='active',starts_at=now(),ends_at=EXCLUDED.ends_at,renews_at=EXCLUDED.renews_at,cancelled_at=NULL,provider='sslcommerz',updated_at=now()`,[current.user_id,current.plan_code]);
      const invoiceNumber=`PP-${randomBytes(12).toString('hex').toUpperCase()}`;
      await client2.query('UPDATE billing_transactions SET invoice_number=$2 WHERE id=$1',[current.transaction_id,invoiceNumber]);
      await client2.query("INSERT INTO payment_invoices(transaction_id,user_id,invoice_number,status,amount,currency) VALUES($1,$2,$3,'issued',$4,$5) ON CONFLICT(transaction_id) DO NOTHING",[current.transaction_id,current.user_id,invoiceNumber,current.amount,current.currency]);
      await client2.query("INSERT INTO subscription_events(user_id,event_type,to_plan_code,metadata) VALUES($1,'payment_succeeded',$2,$3::jsonb)",[current.user_id,current.plan_code,JSON.stringify({provider:'sslcommerz',transactionId:current.transaction_id})]);
      await client2.query("INSERT INTO payment_audit_events(transaction_id,event_type,metadata) VALUES($1,'entitlement_activated',$2::jsonb)",[current.transaction_id,JSON.stringify({planCode:current.plan_code})]);
      await client2.query('COMMIT');
      return res.json({accepted:true,validated:true});
    }catch(error){await client2.query('ROLLBACK');throw error;}finally{client2.release();}
  }catch(error){try{await client.query('ROLLBACK');}catch{} throw error;}finally{client.release();}
}));

router.use(requireAuth);
router.post('/',requireCsrf,asyncRoute(async(req,res)=>{
  const parsed=z.object({planCode:z.string().trim().min(2).max(80),idempotencyKey:z.string().trim().min(12).max(128).regex(/^[A-Za-z0-9._:-]+$/),customer:z.object({name:z.string().trim().min(2).max(100),address:z.string().trim().min(3).max(200),city:z.string().trim().min(2).max(80),postcode:z.string().trim().min(2).max(20),phone:z.string().trim().regex(/^\+?[0-9 ()-]{8,20}$/)}).strict()}).strict().safeParse(req.body);
  if(!parsed.success)throw badRequest('Provide a valid plan and idempotency key.');
  const providerState=sslCommerzSandboxState();
  if(!providerState.configured)return res.status(503).json({error:{code:'CHECKOUT_UNAVAILABLE',message:'Sandbox checkout is not configured.',missing:providerState.missing}});
  const client=await pool.connect();
  let transaction:any;let session:any;
  try{
    await client.query('BEGIN');
    const plan=await client.query("SELECT code,name,price_amount,price_currency,billing_interval FROM subscription_plans WHERE code=$1 AND status='available' FOR SHARE",[parsed.data.planCode]);
    if(!plan.rowCount||plan.rows[0].price_amount===null||Number(plan.rows[0].price_amount)<=0||String(plan.rows[0].price_currency??'').trim().toUpperCase()!=='BDT')throw badRequest('This plan is not priced and available for sandbox checkout.');
    const prior=await client.query('SELECT id,user_id FROM billing_transactions WHERE idempotency_key=$1',[parsed.data.idempotencyKey]);
    if(prior.rowCount){
      if(prior.rows[0].user_id!==req.user!.id){await client.query('COMMIT');return res.status(409).json({error:{code:'IDEMPOTENCY_KEY_USED',message:'This checkout key has already been used.'}});}
      const existing=await client.query('SELECT id,status,expires_at,order_reference FROM payment_checkout_sessions WHERE transaction_id=$1',[prior.rows[0].id]);
      await client.query('COMMIT');
      if(existing.rowCount)return res.status(200).json({checkout:{id:existing.rows[0].id,status:existing.rows[0].status,expiresAt:existing.rows[0].expires_at,orderReference:existing.rows[0].order_reference,provider:'sslcommerz',environment:'sandbox',gatewayUrl:null},idempotent:true});
      return res.status(409).json({error:{code:'IDEMPOTENCY_KEY_USED',message:'This checkout key has already been used.'}});
    }
    const reference=`pp_${randomBytes(16).toString('hex')}`;
    const transactionRow=await client.query(`INSERT INTO billing_transactions(user_id,plan_code,provider,idempotency_key,transaction_type,status,amount,currency)
      VALUES($1,$2,'sslcommerz',$3,'checkout','pending',$4,$5) RETURNING id,amount,currency`,[req.user!.id,plan.rows[0].code,parsed.data.idempotencyKey,plan.rows[0].price_amount,plan.rows[0].price_currency]);
    transaction=transactionRow.rows[0];
    const order=`PPO-${randomBytes(14).toString('hex').toUpperCase()}`;
    const created=await client.query(`INSERT INTO payment_checkout_sessions(transaction_id,user_id,provider,transaction_reference,order_reference,expires_at)
      VALUES($1,$2,'sslcommerz',$3,$4,now()+interval '30 minutes') RETURNING id,transaction_reference,order_reference,expires_at`,[transaction.id,req.user!.id,reference,order]);
    session=created.rows[0];
    await client.query("INSERT INTO payment_audit_events(transaction_id,actor_id,event_type,metadata) VALUES($1,$2,'checkout_created',$3::jsonb)",[transaction.id,req.user!.id,JSON.stringify({planCode:plan.rows[0].code,amount:transaction.amount,currency:transaction.currency})]);
    await client.query('COMMIT');
    const user=await pool.query('SELECT u.email,coalesce(nullif(p.display_name,\'\'),split_part(u.email,\'@\',1)) AS name,coalesce(p.city,\'\') AS city FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id WHERE u.id=$1',[req.user!.id]);
    const base=process.env.PUBLIC_API_BASE_URL!.replace(/\/$/,'');
    const callback=`${base}/api/commercial/checkout/ipn`;
    const gateway=await createSslCommerzSandboxSession({amount:Number(transaction.amount).toFixed(2),currency:'BDT',transactionId:session.transaction_reference,successUrl:`${base}/api/commercial/checkout/return/success`,failUrl:`${base}/api/commercial/checkout/return/fail`,cancelUrl:`${base}/api/commercial/checkout/return/cancel`,ipnUrl:callback,customer:{...parsed.data.customer,email:user.rows[0].email,country:'Bangladesh'},productName:plan.rows[0].name});
    if(gateway.status!=='created'){
      await pool.query("UPDATE payment_checkout_sessions SET status='failed',failure_code=$2,updated_at=now() WHERE id=$1",[session.id,gateway.errorCode??'PAYMENT_SESSION_FAILED']);
      await pool.query("UPDATE billing_transactions SET status='failed',occurred_at=now() WHERE id=$1 AND status='pending'",[transaction.id]);
      return res.status(503).json({error:{code:gateway.errorCode??'PAYMENT_SESSION_FAILED',message:'The sandbox payment provider could not create a checkout session.'}});
    }
    return res.status(201).json({checkout:{id:session.id,status:'pending',provider:'sslcommerz',environment:'sandbox',gatewayUrl:gateway.gatewayUrl,expiresAt:session.expires_at,orderReference:session.order_reference}});
  }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}
}));

router.get('/history',asyncRoute(async(req,res)=>{
  const limit=Math.max(1,Math.min(100,Number(req.query.limit)||25));
  const before=typeof req.query.before==='string'?req.query.before:null;const beforeId=typeof req.query.beforeId==='string'?req.query.beforeId:null;
  if(Boolean(before)!==Boolean(beforeId)||(before&&!Number.isFinite(Date.parse(before)))||(beforeId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(beforeId)))throw badRequest('Provide a valid payment history cursor.');
  const rows=await pool.query(`SELECT t.id,t.plan_code,t.status,t.transaction_type,t.amount,btrim(t.currency) AS currency,t.invoice_number,t.created_at,t.occurred_at,
      i.status AS invoice_status,i.issued_at,s.status AS checkout_status
    FROM billing_transactions t LEFT JOIN payment_invoices i ON i.transaction_id=t.id LEFT JOIN payment_checkout_sessions s ON s.transaction_id=t.id
    WHERE t.user_id=$1 AND ($2::timestamptz IS NULL OR (t.created_at,t.id)<($2::timestamptz,$3::uuid))
    ORDER BY t.created_at DESC,t.id DESC LIMIT $4`,[req.user!.id,before,beforeId,limit+1]);
  const hasMore=rows.rows.length>limit;const items=rows.rows.slice(0,limit);const last=items.at(-1);
  res.setHeader('Cache-Control','private, no-store');
  res.json({transactions:items,nextCursor:hasMore&&last?{before:last.created_at,beforeId:last.id}:null,limit});
}));

router.get('/:id',asyncRoute(async(req,res)=>{
  const id=requireUuid(req.params.id);
  const rows=await pool.query(`SELECT s.id,s.status,s.expires_at,s.failure_code,s.created_at,t.amount,t.currency,t.invoice_number
    FROM payment_checkout_sessions s JOIN billing_transactions t ON t.id=s.transaction_id WHERE s.id=$1 AND s.user_id=$2`,[id,req.user!.id]);
  if(!rows.rowCount)throw notFound('Checkout session not found.');
  res.setHeader('Cache-Control','private, no-store');
  res.json({checkout:rows.rows[0],paid:rows.rows[0].status==='validated'});
}));

export default router;
