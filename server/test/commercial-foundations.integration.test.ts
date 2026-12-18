import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();
const stamp=Date.now();
const studentEmail=`commercial-student-${stamp}@proofpath.invalid`;
const adminEmail=`commercial-admin-${stamp}@proofpath.invalid`;
const suspendedAdminEmail=`commercial-suspended-admin-${stamp}@proofpath.invalid`;
const password='Disposable-commercial-test-Password-73';
const student=request.agent(app);
const admin=request.agent(app);
const suspendedAdmin=request.agent(app);
let suspendedAdminId='';
async function csrf(agent:typeof student){const response=await agent.get('/api/auth/csrf');expect(response.status).toBe(200);return response.body.csrfToken as string;}
async function register(agent:typeof student,email:string){const token=await csrf(agent);const response=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email,password,termsAccepted:true});expect(response.status,JSON.stringify(response.body)).toBe(201);}

beforeAll(async()=>{
 await pool.query('SELECT 1');
 await register(student,studentEmail);
 await register(admin,adminEmail);
 await register(suspendedAdmin,suspendedAdminEmail);
 await pool.query("UPDATE users SET role='admin' WHERE email=$1",[adminEmail]);
 await pool.query("UPDATE users SET role='admin',account_status='suspended' WHERE email=$1 RETURNING id",[suspendedAdminEmail]).then(result=>{suspendedAdminId=result.rows[0].id as string;});
});

afterAll(async()=>{
 await pool.query("DELETE FROM audit_events WHERE actor_id IN (SELECT id FROM users WHERE email=ANY($1::text[])) OR target_id IN (SELECT id FROM crm_leads WHERE contact_message_id IN (SELECT id FROM contact_messages WHERE email=ANY($1::text[]))) OR target_id IN (SELECT id FROM pilot_feedback WHERE user_id IN (SELECT id FROM users WHERE email=ANY($1::text[])))",[[studentEmail,adminEmail,suspendedAdminEmail]]);
 await pool.query('DELETE FROM contact_messages WHERE email=ANY($1::text[])',[[studentEmail,adminEmail,suspendedAdminEmail]]);
 await pool.query('DELETE FROM pilot_feedback WHERE user_id IN (SELECT id FROM users WHERE email=ANY($1::text[]))',[[studentEmail,adminEmail,suspendedAdminEmail]]);
 await pool.query('DELETE FROM users WHERE email=ANY($1::text[])',[[studentEmail,adminEmail,suspendedAdminEmail]]);
 await closeDatabase();
});

describe('commercial, CRM, pilot and analytics foundations',()=>{
 it('keeps the Free plan permanent and leaves proposed paid plans unpriced and unavailable',async()=>{
  const plans=await request(app).get('/api/commercial/plans');
  expect(plans.status).toBe(200);expect(plans.body.checkoutEnabled).toBe(false);
  expect(plans.body.plans).toHaveLength(4);
  expect(plans.body.plans.find((plan:{code:string})=>plan.code==='free_student')).toMatchObject({status:'available',is_permanent:true,price_amount:null,price_currency:null});
  expect(plans.body.plans.filter((plan:{code:string})=>plan.code!=='free_student').every((plan:{status:string;price_amount:string|null})=>plan.status==='proposed'&&plan.price_amount===null)).toBe(true);
  const current=await student.get('/api/commercial/subscription');
  expect(current.status).toBe(200);expect(current.body.subscription).toMatchObject({plan_code:'free_student',status:'active',is_permanent:true,price_amount:null});
  expect(current.body.paidFeaturesEnabled).toBe(false);expect(current.body.billingHistory).toEqual([]);
 });

 it('captures consented enquiries transactionally and restricts CRM PII to admins',async()=>{
  const body={name:'Local Synthetic Student',email:studentEmail,audience:'student',organization:'',role:'Student',subject:'Evaluate a study planning pilot',message:'Please share a short overview of the student discovery and planning workflow.',privacyAcknowledged:true};
  const csrfToken=await csrf(student);
  const created=await student.post('/api/commercial/inquiries').set('x-csrf-token',csrfToken).send(body);
  expect(created.status,JSON.stringify(created.body)).toBe(201);expect(created.body.delivery).toEqual({emailSent:false,storedForReview:true});
  expect((await student.get('/api/admin/commercial/leads')).status).toBe(403);
  const listed=await admin.get('/api/admin/commercial/leads?segment=student');
  expect(listed.status).toBe(200);expect(listed.body.leads).toEqual(expect.arrayContaining([expect.objectContaining({email:studentEmail,segment:'student',status:'new'})]));
  const lead=listed.body.leads.find((item:{email:string})=>item.email===studentEmail);
  expect((await student.get('/api/admin/commercial/assignees')).status).toBe(403);
  const assigneeResponse=await admin.get('/api/admin/commercial/assignees');expect(assigneeResponse.status).toBe(200);
  expect(assigneeResponse.body.assignees.some((item:{id:string})=>item.id===suspendedAdminId)).toBe(false);
  const adminId=(await pool.query('SELECT id FROM users WHERE email=$1',[adminEmail])).rows[0].id as string;
  const adminAssignee=assigneeResponse.body.assignees.find((item:{id:string})=>item.id===adminId);expect(adminAssignee?.id).toBeTruthy();
  const studentId=(await pool.query('SELECT id FROM users WHERE email=$1',[studentEmail])).rows[0].id as string;
  expect((await admin.patch(`/api/admin/commercial/leads/${lead.id}`).send({status:'qualified'})).status).toBe(403);
  const updated=await admin.patch(`/api/admin/commercial/leads/${lead.id}`).set('x-csrf-token',await csrf(admin)).send({status:'qualified',priority:'high',assignedTo:adminAssignee.id});
  expect(updated.status).toBe(200);expect(updated.body.lead).toMatchObject({status:'qualified',priority:'high',assigned_to:adminAssignee.id});
  expect((await admin.patch(`/api/admin/commercial/leads/${lead.id}`).set('x-csrf-token',await csrf(admin)).send({assignedTo:suspendedAdminId})).status).toBe(400);
  expect((await admin.get(`/api/admin/commercial/leads?assignee=${adminAssignee.id}`)).body.leads).toEqual(expect.arrayContaining([expect.objectContaining({id:lead.id,assignee_name:adminEmail})]));
  expect((await admin.patch(`/api/admin/commercial/leads/${lead.id}`).set('x-csrf-token',await csrf(admin)).send({assignedTo:studentId})).status).toBe(400);
  const note=await admin.post(`/api/admin/commercial/leads/${lead.id}/activities`).set('x-csrf-token',await csrf(admin)).send({type:'note',content:'Synthetic test note; do not contact.'});
  expect(note.status).toBe(201);
  const task=await admin.post(`/api/admin/commercial/leads/${lead.id}/tasks`).set('x-csrf-token',await csrf(admin)).send({title:'Synthetic follow-up'});
  expect(task.status).toBe(201);
  const done=await admin.patch(`/api/admin/commercial/tasks/${task.body.task.id}`).set('x-csrf-token',await csrf(admin)).send({completed:true});
  expect(done.status).toBe(200);expect(done.body.task.completed_at).toEqual(expect.any(String));
  const detail=await admin.get(`/api/admin/commercial/leads/${lead.id}`);
  expect(detail.status).toBe(200);expect(detail.body.activities).toHaveLength(4);expect(detail.body.activities.map((item:{activity_type:string})=>item.activity_type)).toEqual(expect.arrayContaining(['system','stage_change','note']));expect(detail.body.tasks[0].completed_at).toEqual(expect.any(String));
 });

 it('stores private feedback and serves only factual database metrics to administrators',async()=>{
  expect((await student.get('/api/admin/commercial/analytics')).status).toBe(403);
  const feedback=await student.post('/api/commercial/pilot-feedback').set('x-csrf-token',await csrf(student)).send({audience:'student',productArea:'discovery',rating:4,comment:'Synthetic-only feedback for the integration test.'});
  expect(feedback.status).toBe(201);
  const adminFeedback=await admin.get('/api/admin/commercial/pilot-feedback');expect(adminFeedback.status).toBe(200);expect(adminFeedback.body.feedback).toEqual(expect.arrayContaining([expect.objectContaining({audience:'student',rating:4})]));
  const studentId=(await pool.query('SELECT id FROM users WHERE email=$1',[studentEmail])).rows[0].id as string;
  await pool.query("UPDATE user_subscriptions SET ends_at=now()+interval '15 days' WHERE user_id=$1",[studentId]);
  await pool.query("INSERT INTO billing_transactions(user_id,plan_code,provider,idempotency_key,transaction_type,status,amount,currency) VALUES($1,'premium_student','synthetic',$2,'checkout','succeeded',5.00,'USD'),($1,'premium_student','synthetic',$3,'checkout','failed',3.00,'USD'),($1,'premium_student','synthetic',$4,'refund','refunded',1.00,'EUR')",[studentId,`analytics-success-${studentEmail}`,`analytics-failed-${studentEmail}`,`analytics-refund-${studentEmail}`]);
  await pool.query("INSERT INTO ai_usage_events(user_id,provider,model,neurons_used,status) VALUES($1,'cloudflare','@cf/zai-org/glm-4.7-flash',12.5,'completed')",[studentId]);
  const metrics=await admin.get('/api/admin/commercial/analytics');expect(metrics.status).toBe(200);
  expect(metrics.body.users.total).toBeGreaterThanOrEqual(2);expect(metrics.body.catalogue).toHaveProperty('universities');expect(metrics.body.billing.liveCheckoutEnabled).toBe(false);
  expect(Number(metrics.body.ai.neurons_last_30_days)).toBe(12.5);expect(metrics.body.aiQuota.daily_limit_neurons).toBe(10000);
  expect(metrics.body.subscriptions).toEqual(expect.arrayContaining([expect.objectContaining({code:'free_student',subscription_status:'active',ending_next_30_days:1})]));
  expect(metrics.body.billing.byCurrency).toEqual(expect.arrayContaining([expect.objectContaining({currency:'USD',successful_paid_transactions:1,recorded_successful_payments:'5.00',failed_payments:1}),expect.objectContaining({currency:'EUR',refunded_transactions:1,recorded_refunds:'1.00'})]));
  expect(metrics.body.trackingGaps).toEqual(expect.arrayContaining([expect.stringContaining('Catalogue search terms')]));
 });

 it('keeps integration configuration details behind administrator authorization',async()=>{
  expect((await request(app).get('/api/admin/integrations/readiness')).status).toBe(401);
  expect((await student.get('/api/admin/integrations/readiness')).status).toBe(403);
  const names=['EMAIL_PROVIDER','EMAIL_API_KEY','EMAIL_FROM','AI_PROVIDER','AI_MODEL','AI_API_KEY'] as const;
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  const sentinels=['V28_EMAIL_SECRET_SENTINEL','V28_AI_SECRET_SENTINEL'];
  try{
   Object.assign(process.env,{EMAIL_PROVIDER:'resend',EMAIL_API_KEY:sentinels[0],EMAIL_FROM:'ProofPath <test@example.invalid>',AI_PROVIDER:'openai',AI_MODEL:'synthetic-model',AI_API_KEY:sentinels[1]});
   const response=await admin.get('/api/admin/integrations/readiness');
   expect(response.status).toBe(200);
   expect(response.body.email).toMatchObject({configurationReady:true,provider:'resend',verification:'configuration_only; no delivery attempted'});
   expect(response.body.ai).toMatchObject({state:'configured',provider:'openai',model:'synthetic-model',configuredForInvocation:true,verification:'configuration_only; no provider request made'});
   expect(response.body.universityDiscovery).toMatchObject({verification:'configuration_only; no search request made'});
   expect(response.body.payments).toMatchObject({checkoutEnabled:false});
   const serialized=JSON.stringify(response.body);
   for(const sentinel of sentinels) expect(serialized).not.toContain(sentinel);
  }finally{
   for(const name of names){const value=previous[name];if(value===undefined)delete process.env[name];else process.env[name]=value;}
  }
 });

 it('keeps aggregated AI operations metrics administrator-only',async()=>{
  expect((await request(app).get('/api/admin/copilot/usage')).status).toBe(401);
  expect((await student.get('/api/admin/copilot/usage')).status).toBe(403);
  const response=await admin.get('/api/admin/copilot/usage');
  expect(response.status).toBe(200);
  expect(response.body.windowDays).toBe(30);
  expect(response.body.usage).toEqual(expect.any(Array));
  for(const row of response.body.usage){
   expect(row).toHaveProperty('provider');
   expect(row).toHaveProperty('model');
   expect(row).toHaveProperty('status');
   expect(row).toHaveProperty('requests');
   expect(row).not.toHaveProperty('user_id');
   expect(row).not.toHaveProperty('email');
  }
 });
});
