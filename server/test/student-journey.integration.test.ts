import 'dotenv/config';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { generateUserAlerts } from '../src/modules/intelligence/alerts.js';
import { deliverNotificationEmailBatch } from '../src/modules/intelligence/notification-email-delivery.js';
import { closeDatabase,pool } from '../db/index.js';

const app=createApp();
const stamp=Date.now();
const password='Student-journey-local-test-Password-62';
const emails={owner:`student-journey-owner-${stamp}@proofpath.invalid`,other:`student-journey-other-${stamp}@proofpath.invalid`};
const owner=request.agent(app),other=request.agent(app);
let ownerId='',otherId='',documentId='',caseId='',taskId='',contactId='';
const upcoming=()=>new Date(Date.now()+3*86_400_000).toISOString().slice(0,10);
async function token(agent:typeof owner){const response=await agent.get('/api/auth/csrf');expect(response.status).toBe(200);return response.body.csrfToken as string;}
async function mutate(agent:typeof owner,method:'post'|'put'|'patch'|'delete',url:string,body:Record<string,unknown>={}){const csrf=await token(agent);return agent[method](url).set('x-csrf-token',csrf).send(body);}
async function register(agent:typeof owner,email:string){const csrf=await token(agent);const response=await agent.post('/api/auth/register').set('x-csrf-token',csrf).send({email,password,termsAccepted:true});expect(response.status,JSON.stringify(response.body)).toBe(201);return response.body.user.id as string;}

beforeAll(async()=>{await pool.query('SELECT 1');ownerId=await register(owner,emails.owner);otherId=await register(other,emails.other);});
afterAll(async()=>{await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[[ownerId,otherId].filter(Boolean)]);await closeDatabase();});

describe('student visa and pre-departure planning',()=>{
 it('stores private student plans, checklist history, source references and account-owned emergency details',async()=>{
  const plan=await mutate(owner,'put','/api/student-journey/predeparture',{destinationCountry:'gb',departureDate:upcoming(),accommodationStatus:'booked',accommodationName:'Synthetic student residence',accommodationAddress:'Synthetic private address',flightNumber:'PP123',arrivalAirport:'Synthetic Airport',arrivalAt:new Date(Date.now()+4*86_400_000).toISOString(),insuranceStatus:'arranged',registrationStatus:'preparing'});
  expect(plan.status,JSON.stringify(plan.body)).toBe(200);expect(plan.body.predeparture).toMatchObject({destination_country:'GB',accommodation_status:'booked',flight_number:'PP123',arrival_airport:'Synthetic Airport',insurance_status:'arranged',registration_status:'preparing'});
  const cleared=await mutate(owner,'put','/api/student-journey/predeparture',{accommodationAddress:null,flightNumber:null});expect(cleared.body.predeparture.accommodation_address).toBeNull();expect(cleared.body.predeparture.flight_number).toBeNull();
  const task=await mutate(owner,'post','/api/student-journey/predeparture/tasks',{taskType:'packing',title:'Pack original certificates',dueDate:upcoming(),sourceTitle:'My university arrival page',sourceUrl:'https://university.example.invalid/arrival?campaign=private#list'});
  expect(task.status).toBe(201);expect(task.body.task).toMatchObject({status:'not_started',source_url:'https://university.example.invalid/arrival'});taskId=task.body.task.id;
  expect((await mutate(owner,'post','/api/student-journey/predeparture/tasks',{taskType:'travel',title:'Confirm arrival transfer',dueDate:upcoming()})).status).toBe(201);
  expect((await mutate(owner,'patch',`/api/student-journey/predeparture/tasks/${taskId}`,{status:'completed'})).body.task.completed_at).toBeTruthy();
  const taskHistory=await owner.get(`/api/student-journey/predeparture/tasks/${taskId}/history`);expect(taskHistory.body.events.map((event:{event_type:string})=>event.event_type)).toEqual(['task_created','status_changed']);expect((await other.get(`/api/student-journey/predeparture/tasks/${taskId}/history`)).status).toBe(404);
  const contact=await mutate(owner,'post','/api/student-journey/predeparture/emergency-contacts',{fullName:'Synthetic emergency contact',relationship:'Parent',phone:'+10000000000',email:'CONTACT@example.invalid',countryCode:'bd'});
  expect(contact.status).toBe(201);expect(contact.body.contact).toMatchObject({email:'contact@example.invalid',country_code:'BD'});contactId=contact.body.contact.id;

  const uploaded=await mutate(owner,'post','/api/documents',{fileName:'visa-checklist-fixture.txt',category:'visa_document',mimeType:'text/plain',contentBase64:Buffer.from('Synthetic private visa document').toString('base64')});
  expect(uploaded.status).toBe(201);documentId=uploaded.body.document.id;
  const visa=await mutate(owner,'post','/api/student-journey/visa-cases',{destinationCountry:'GB',institutionName:'Synthetic University',programmeName:'Synthetic masters programme',deadline:upcoming(),sourceTitle:'Official visa page entered by student',sourceUrl:'https://government.example.invalid/visa?tracking=remove#requirements'});
  expect(visa.status).toBe(201);expect(visa.body).toMatchObject({sourceVerified:false,officialSubmissionConfirmed:false,visaCase:{workflow_status:'planning',source_url:'https://government.example.invalid/visa'}});caseId=visa.body.visaCase.id;
  const item=await mutate(owner,'post',`/api/student-journey/visa-cases/${caseId}/checklist`,{itemType:'financial_evidence',title:'Gather funding documents',dueDate:upcoming(),documentId,sourceTitle:'Student-recorded official guidance',sourceUrl:'https://government.example.invalid/financial-evidence'});
  expect(item.status,JSON.stringify(item.body)).toBe(201);expect(item.body).toMatchObject({documentLinkPrivate:true,item:{document_id:documentId,status:'not_started'}});
  const foreignLink=await mutate(other,'post',`/api/student-journey/visa-cases/${caseId}/checklist`,{itemType:'identity_document',title:'Foreign user cannot attach a file',documentId});expect(foreignLink.status).toBe(404);
  const appointment=await mutate(owner,'patch',`/api/student-journey/visa-cases/${caseId}`,{workflowStatus:'appointment_booked',appointmentAt:new Date(Date.now()+5*86_400_000).toISOString()});expect(appointment.status).toBe(200);
  const caseStatus=await mutate(owner,'patch',`/api/student-journey/visa-cases/${caseId}`,{workflowStatus:'student_reported_submitted'});expect(caseStatus.status).toBe(200);expect(caseStatus.body.officialSubmissionConfirmed).toBe(false);
  const history=await owner.get(`/api/student-journey/visa-cases/${caseId}/history`);expect(history.body.events.map((event:{event_type:string})=>event.event_type)).toEqual(['case_created','checklist_item_created','status_changed','status_changed']);
  expect((await other.get('/api/student-journey')).body).toMatchObject({predeparture:null,predepartureTasks:[],emergencyContacts:[],visaCases:[]});
  expect((await other.get(`/api/student-journey/visa-cases/${caseId}/history`)).status).toBe(404);
  const own=await owner.get('/api/student-journey');expect(own.status).toBe(200);expect(own.body.visaCases[0].checklist[0]).toMatchObject({document_id:documentId,status:'not_started'});expect(own.body.policy).toContain('no legal advice');
  await pool.query('UPDATE user_preferences SET email_notifications=true WHERE user_id=$1',[ownerId]);
  await generateUserAlerts(ownerId);const firstAlerts=await pool.query("SELECT notification_key FROM notifications WHERE user_id=$1 AND (notification_key LIKE 'predeparture:%' OR notification_key LIKE 'visa:%') ORDER BY notification_key",[ownerId]);expect(firstAlerts.rows.map((row:{notification_key:string})=>row.notification_key)).toEqual(expect.arrayContaining([expect.stringMatching(/^predeparture:task:/),expect.stringMatching(/^visa:deadline:/),expect.stringMatching(/^visa:item:/)]));await generateUserAlerts(ownerId);const repeatedAlerts=await pool.query("SELECT count(*)::int AS total FROM notifications WHERE user_id=$1 AND (notification_key LIKE 'predeparture:%' OR notification_key LIKE 'visa:%')",[ownerId]);expect(repeatedAlerts.rows[0].total).toBe(firstAlerts.rowCount);
  const fakeEmailEnv={ALERT_EMAIL_DELIVERY_ENABLED:'true',EMAIL_PROVIDER:'resend',RESEND_API_KEY:'synthetic-test-key',EMAIL_FROM:'ProofPath <test@example.invalid>'};const deliveryKeys:string[]=[];
  const acceptedSender=async(_message:any,_env:any,_fetch:any,idempotencyKey?:string)=>{deliveryKeys.push(idempotencyKey??'');return{configured:true,provider:'resend',message:'Synthetic local provider accepted.',status:'sent' as const,messageId:`mock-${deliveryKeys.length}`};};
  const delivered=await deliverNotificationEmailBatch(fakeEmailEnv,acceptedSender,20,ownerId);expect(delivered).toMatchObject({state:'processed',provider:'resend',claimed:3,sent:3,failed:0});expect(deliveryKeys).toHaveLength(3);
  const acceptedRows=await pool.query("SELECT status,provider_message_id,attempt_count FROM notification_email_outbox WHERE user_id=$1 ORDER BY created_at,id",[ownerId]);expect(acceptedRows.rows).toHaveLength(3);expect(acceptedRows.rows.every((row:{status:string;provider_message_id:string|null;attempt_count:number})=>row.status==='accepted'&&row.provider_message_id!==null&&row.attempt_count===1)).toBe(true);
  await pool.query("INSERT INTO notifications(user_id,title,body,notification_key) VALUES($1,'Retry fixture','Synthetic retry message','email-retry-fixture')",[ownerId]);
  const failedSender=async()=>({configured:true,provider:'resend',message:'Synthetic failure.',status:'failed' as const,errorCode:'EMAIL_PROVIDER_TIMEOUT'});
  expect((await deliverNotificationEmailBatch(fakeEmailEnv,failedSender,20,ownerId)).failed).toBe(1);
  await pool.query("UPDATE notification_email_outbox SET next_retry_at=now() WHERE user_id=$1 AND status='failed'",[ownerId]);
  const retry=await deliverNotificationEmailBatch(fakeEmailEnv,acceptedSender,20,ownerId);expect(retry.sent).toBe(1);expect(deliveryKeys.at(-1)).toMatch(/^notification\//);
  await pool.query("INSERT INTO notifications(user_id,title,body,notification_key) VALUES($1,'Opt-out fixture','Synthetic private message','email-opt-out-fixture')",[ownerId]);await pool.query('UPDATE user_preferences SET email_notifications=false WHERE user_id=$1',[ownerId]);
  const optedOut=await deliverNotificationEmailBatch(fakeEmailEnv,acceptedSender,20,ownerId);expect(optedOut).toMatchObject({claimed:0,suppressed:1,sent:0});
  const exported=await owner.get('/api/account/export');expect(exported.body.studentJourney).toMatchObject({predeparturePlan:{destination_country:'GB'},emergencyContacts:[expect.objectContaining({id:contactId})],visaCases:[expect.objectContaining({id:caseId})]});expect(JSON.stringify(exported.body.studentJourney)).not.toContain('Synthetic private visa document');
  const deletedOwnerId=ownerId;const deletion=await mutate(owner,'delete','/api/account',{confirmEmail:emails.owner});expect(deletion.status).toBe(204);ownerId='';
  const residual=await pool.query('SELECT (SELECT count(*)::int FROM student_predeparture_plans WHERE user_id=$1) plans,(SELECT count(*)::int FROM student_predeparture_tasks WHERE user_id=$1) tasks,(SELECT count(*)::int FROM student_emergency_contacts WHERE user_id=$1) contacts,(SELECT count(*)::int FROM student_visa_cases WHERE user_id=$1) visa_cases,(SELECT count(*)::int FROM student_visa_case_events WHERE user_id=$1) visa_events',[deletedOwnerId]);expect(residual.rows[0]).toEqual({plans:0,tasks:0,contacts:0,visa_cases:0,visa_events:0});
 });
});
