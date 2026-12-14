import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();
const stamp=Date.now();
const email=`payment-v38-${stamp}@proofpath.invalid`;
const password='Disposable-payment-test-Password-93';
const agent=request.agent(app);
let userId='';let csrf='';
const flagNames=['SSLCOMMERZ_SANDBOX_ENABLED','SSLCOMMERZ_SANDBOX_STORE_ID','SSLCOMMERZ_SANDBOX_STORE_PASSWORD','PUBLIC_API_BASE_URL'] as const;
const original=Object.fromEntries(flagNames.map(name=>[name,process.env[name]]));

beforeAll(async()=>{
  for(const name of flagNames)delete process.env[name];
  const token=(await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const registered=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email,password,termsAccepted:true});
  expect(registered.status).toBe(201);
  userId=registered.body.user.id;
  csrf=(await agent.get('/api/auth/csrf')).body.csrfToken as string;
});

afterAll(async()=>{
 await pool.query('DELETE FROM payment_provider_events WHERE transaction_id IN (SELECT id FROM billing_transactions WHERE user_id=$1)',[userId]);
 await pool.query('DELETE FROM payment_invoices WHERE user_id=$1',[userId]);
 await pool.query('DELETE FROM payment_checkout_sessions WHERE user_id=$1',[userId]);
 await pool.query('DELETE FROM billing_transactions WHERE user_id=$1',[userId]);
  await pool.query('DELETE FROM users WHERE id=$1',[userId]);
  for(const name of flagNames){const value=original[name];if(value===undefined)delete process.env[name];else process.env[name]=value;}
  await closeDatabase();
});

describe('sandbox payment lifecycle gate',()=>{
  it('requires a user session and CSRF before checkout creation',async()=>{
    expect((await request(app).post('/api/commercial/checkout').send({})).status).toBe(401);
    expect((await agent.post('/api/commercial/checkout').send({planCode:'premium_student',idempotencyKey:'payment-test-key-123'})).status).toBe(403);
  });

  it('keeps checkout disabled when sandbox credentials are absent',async()=>{
    const response=await agent.post('/api/commercial/checkout').set('x-csrf-token',csrf).send({planCode:'premium_student',idempotencyKey:'payment-test-key-456',customer:{name:'Synthetic Student',address:'1 Test Road',city:'Dhaka',postcode:'1200',phone:'+8801700000000'}});
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('CHECKOUT_UNAVAILABLE');
    expect((await pool.query('SELECT count(*)::int AS count FROM billing_transactions WHERE user_id=$1',[userId])).rows[0].count).toBe(0);
  });

  it('rejects incomplete public IPN callbacks without trusting payment status fields',async()=>{
    const response=await request(app).post('/api/commercial/checkout/ipn').send({status:'VALID',tran_id:'forged-reference'});
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('PAYMENT_INVALID_CALLBACK');
    expect((await pool.query('SELECT count(*)::int AS count FROM payment_provider_events')).rows[0].count).toBe(0);
  });

  it('does not grant a paid state from a browser success return',async()=>{
    const response=await request(app).get('/api/commercial/checkout/return/success?tran_id=forged-reference');
    expect(response.status).toBe(202);
    expect(response.body).toMatchObject({returnState:'success',confirmed:false,paymentStatus:'pending'});
  });

  it('grants a sandbox entitlement only after matching server validation and handles duplicate IPN idempotently',async()=>{
    const plan=(await pool.query("SELECT status,price_amount,price_currency FROM subscription_plans WHERE code='premium_student'")).rows[0];
    const previousFetch=globalThis.fetch;
    Object.assign(process.env,{SSLCOMMERZ_SANDBOX_ENABLED:'true',SSLCOMMERZ_SANDBOX_STORE_ID:'synthetic-store',SSLCOMMERZ_SANDBOX_STORE_PASSWORD:'synthetic-password',PUBLIC_API_BASE_URL:'https://api.example.invalid'});
    try{
      await pool.query("UPDATE subscription_plans SET status='available',price_amount=12.50,price_currency='BDT' WHERE code='premium_student'");
      vi.stubGlobal('fetch',async(input:string|URL)=>{
        const url=String(input);
        if(url.includes('/gwprocess/'))return new Response(JSON.stringify({status:'SUCCESS',GatewayPageURL:'https://sandbox.sslcommerz.com/gwprocess/v4/payment/test',sessionkey:'synthetic-session'}),{status:200,headers:{'content-type':'application/json'}});
        const parsed=new URL(url);const validationId=parsed.searchParams.get('val_id');
        return new Response(JSON.stringify({status:'VALID',val_id:validationId,tran_id:activeTransactionReference,amount:'12.50',currency:'BDT',bank_tran_id:'synthetic-bank-reference'}),{status:200,headers:{'content-type':'application/json'}});
      });
      const created=await agent.post('/api/commercial/checkout').set('x-csrf-token',csrf).send({planCode:'premium_student',idempotencyKey:'payment-sandbox-test-key-001',customer:{name:'Synthetic Student',address:'1 Test Road',city:'Dhaka',postcode:'1200',phone:'+8801700000000'}});
      expect(created.status).toBe(201);expect(created.body.checkout).toMatchObject({status:'pending',environment:'sandbox'});
      const transaction=(await pool.query('SELECT transaction_reference,transaction_id FROM payment_checkout_sessions WHERE id=$1',[created.body.checkout.id])).rows[0];
      activeTransactionReference=transaction.transaction_reference;
      expect((await agent.get('/api/commercial/subscription')).body.subscription.plan_code).toBe('free_student');
      const callback={val_id:'synthetic-validation-001',tran_id:transaction.transaction_reference,status:'FAILED'};
      const settled=await request(app).post('/api/commercial/checkout/ipn').send(callback);
      expect(settled.status).toBe(200);expect(settled.body).toMatchObject({accepted:true,validated:true});
      const replay=await request(app).post('/api/commercial/checkout/ipn').send(callback);
      expect(replay.status).toBe(200);expect(replay.body).toMatchObject({accepted:true,duplicate:true});
      expect((await pool.query('SELECT status FROM billing_transactions WHERE id=$1',[transaction.transaction_id])).rows[0].status).toBe('succeeded');
      expect((await pool.query('SELECT status FROM payment_checkout_sessions WHERE id=$1',[created.body.checkout.id])).rows[0].status).toBe('validated');
      expect((await pool.query('SELECT count(*)::int AS count FROM payment_invoices WHERE transaction_id=$1',[transaction.transaction_id])).rows[0].count).toBe(1);
      expect((await agent.get('/api/commercial/subscription')).body.subscription.plan_code).toBe('premium_student');
    }finally{
      vi.unstubAllGlobals();globalThis.fetch=previousFetch;
      await pool.query('UPDATE subscription_plans SET status=$1,price_amount=$2,price_currency=$3 WHERE code=\'premium_student\'',[plan.status,plan.price_amount,plan.price_currency]);
    }
  });
});

let activeTransactionReference='';
