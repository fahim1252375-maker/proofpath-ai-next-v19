import 'dotenv/config';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase,pool } from '../db/index.js';

const app=createApp();const stamp=Date.now();const password='Disposable-institution-ops-test-Password-91';
const emails={owner:`institution-ops-owner-${stamp}@proofpath.invalid`,counsellor:`institution-ops-counsellor-${stamp}@proofpath.invalid`,analyst:`institution-ops-analyst-${stamp}@proofpath.invalid`,student:`institution-ops-student-${stamp}@proofpath.invalid`,outsider:`institution-ops-outsider-${stamp}@proofpath.invalid`};
const agents=Object.fromEntries(Object.keys(emails).map(key=>[key,request.agent(app)])) as Record<keyof typeof emails,ReturnType<typeof request.agent>>;
let institutionId='',agencyId='',otherInstitutionId='',publicCountsBefore:{universities:number;programmes:number;scholarships:number};
async function csrf(agent:ReturnType<typeof request.agent>){const result=await agent.get('/api/auth/csrf');expect(result.status).toBe(200);return result.body.csrfToken as string;}
async function mutate(agent:ReturnType<typeof request.agent>,method:'post'|'patch',url:string,body?:unknown){const token=await csrf(agent);return agent[method](url).set('x-csrf-token',token).send(body??{});}
async function register(key:keyof typeof emails){const result=await mutate(agents[key],'post','/api/auth/register',{email:emails[key],password,termsAccepted:true});expect(result.status,JSON.stringify(result.body)).toBe(201);return result.body.user.id as string;}
async function createWorkspace(agent:ReturnType<typeof request.agent>,name:string,type:'agency'|'institution'){const result=await mutate(agent,'post','/api/workspaces',{name,type});expect(result.status,JSON.stringify(result.body)).toBe(201);return String(result.body.workspace.id);}
async function invite(email:string,role:'counsellor'|'analyst'|'student'){const result=await mutate(agents.owner,'post',`/api/workspaces/${institutionId}/invitations`,{email,role});expect(result.status,JSON.stringify(result.body)).toBe(201);return result.body as {invitation:{id:string};inviteToken:string};}
async function accept(key:'counsellor'|'analyst'|'student',value:{invitation:{id:string};inviteToken:string}){return mutate(agents[key],'post',`/api/workspaces/${institutionId}/invitations/${value.invitation.id}/accept`,{token:value.inviteToken});}

beforeAll(async()=>{
 await pool.query('SELECT 1');
 for(const key of Object.keys(emails) as Array<keyof typeof emails>)await register(key);
 institutionId=await createWorkspace(agents.owner,`Synthetic Institution Operations ${stamp}`,'institution');
 agencyId=await createWorkspace(agents.outsider,`Synthetic Agency Operations ${stamp}`,'agency');
 otherInstitutionId=await createWorkspace(agents.outsider,`Other Synthetic Institution Operations ${stamp}`,'institution');
 for(const [key,role] of [['counsellor','counsellor'],['analyst','analyst'],['student','student']] as const)expect((await accept(key,await invite(emails[key],role))).status).toBe(200);
 const counts=await pool.query('SELECT (SELECT count(*)::int FROM universities) universities,(SELECT count(*)::int FROM academic_programs) programmes,(SELECT count(*)::int FROM scholarships) scholarships');
 publicCountsBefore=counts.rows[0];
});

afterAll(async()=>{
 if(institutionId||agencyId||otherInstitutionId)await pool.query('DELETE FROM customer_workspaces WHERE id=ANY($1::uuid[])',[[institutionId,agencyId,otherInstitutionId].filter(Boolean)]);
 await pool.query('DELETE FROM users WHERE email=ANY($1::text[])',[Object.values(emails)]);
 await closeDatabase();
});

describe('private institution programme and admissions operations',()=>{
 it('enforces authentication, workspace type, membership and least privilege',async()=>{
  expect((await request(app).get(`/api/workspaces/${institutionId}/institution/operations`)).status).toBe(401);
  expect((await agents.outsider.get(`/api/workspaces/${institutionId}/institution/operations`)).status).toBe(404);
  expect((await agents.outsider.get(`/api/workspaces/${agencyId}/institution/report`)).status).toBe(403);
  expect((await agents.student.get(`/api/workspaces/${institutionId}/institution/operations`)).status).toBe(403);
  expect((await agents.analyst.get(`/api/workspaces/${institutionId}/institution/operations`)).status).toBe(403);
  const report=await agents.analyst.get(`/api/workspaces/${institutionId}/institution/report`);
  expect(report.status).toBe(200);expect(report.body.totals).toEqual({programmes:0,enquiries:0,applications:0});
  expect(JSON.stringify(report.body)).not.toContain(emails.owner);
 });

 it('keeps private programme, enquiry and admissions workflow tenant-scoped and unverified',async()=>{
  const path=`/api/workspaces/${institutionId}/institution`;
  const noTuitionCurrency=await mutate(agents.owner,'post',`${path}/programmes`,{title:'Synthetic private Bachelor of Data Science',tuitionAmount:0});
  expect(noTuitionCurrency.status).toBe(400);
  const programmeResult=await mutate(agents.owner,'post',`${path}/programmes`,{title:'Synthetic private Bachelor of Data Science',awardLevel:'Bachelor',subjectArea:'Data Science',campus:'Test campus',tuitionAmount:0,tuitionCurrency:'usd',sourceUrl:'https://example.invalid/programme?tracking=remove#section'});
  expect(programmeResult.status,JSON.stringify(programmeResult.body)).toBe(201);
  const programme=programmeResult.body.programme as {id:string;lifecycle:string;verification_status:string;source_url:string;tuition_amount:string};
  expect(programme).toMatchObject({lifecycle:'draft',verification_status:'institution_entered_unverified',source_url:'https://example.invalid/programme',tuition_amount:'0.00'});
  expect(programmeResult.body.publicationEnabled).toBe(false);
  expect((await agents.counsellor.get(`${path}/operations`)).status).toBe(200);
  const accepting=await mutate(agents.counsellor,'patch',`${path}/programmes/${programme.id}`,{lifecycle:'accepting_enquiries'});
  expect(accepting.status).toBe(200);

  const studentView=await agents.student.get(`${path}/student`);
  expect(studentView.status).toBe(200);expect(studentView.body.programmes).toHaveLength(1);expect(studentView.body.enquiries).toEqual([]);
  expect(studentView.body.externalApplicationSubmissionEnabled).toBe(false);
  expect((await agents.counsellor.get(`${path}/student`)).status).toBe(403);
  expect((await mutate(agents.student,'post',`${path}/student/enquiries`,{programmeId:programme.id,message:'Synthetic question',consent:false})).status).toBe(400);
  expect((await mutate(agents.student,'post',`${path}/student/enquiries`,{programmeId:programme.id,message:'Synthetic question',consent:true,contactEmail:'forged@example.invalid'})).status).toBe(400);
  const nonAdultEnquiry=await mutate(agents.student,'post',`${path}/student/enquiries`,{programmeId:programme.id,message:'Synthetic question',consent:true});
  expect(nonAdultEnquiry.status).toBe(403);
  await pool.query("UPDATE users SET age_band='18_plus' WHERE email=$1",[emails.student]);
  const studentEnquiryResult=await mutate(agents.student,'post',`${path}/student/enquiries`,{programmeId:programme.id,message:'Synthetic student portal question',consent:true});
  expect(studentEnquiryResult.status,JSON.stringify(studentEnquiryResult.body)).toBe(201);
  expect(studentEnquiryResult.body).toMatchObject({idempotent:false,outboundMessageSent:false,externalApplicationSubmissionEnabled:false});
  const studentEnquiryId=String(studentEnquiryResult.body.enquiry.id);
  const repeatStudentEnquiry=await mutate(agents.student,'post',`${path}/student/enquiries`,{programmeId:programme.id,message:'A retry must not create a duplicate',consent:true});
  expect(repeatStudentEnquiry.status).toBe(200);expect(repeatStudentEnquiry.body.idempotent).toBe(true);expect(repeatStudentEnquiry.body.enquiry.id).toBe(studentEnquiryId);
  expect(JSON.stringify(studentEnquiryResult.body)).not.toContain(emails.student);

  const enquiryResult=await mutate(agents.counsellor,'post',`${path}/enquiries`,{programmeId:programme.id,contactName:'Synthetic prospective applicant',contactEmail:'Prospect@Example.Invalid',countryCode:'bd',message:'Synthetic test only',contactPermission:'requested_contact'});
  expect(enquiryResult.status,JSON.stringify(enquiryResult.body)).toBe(201);
  expect(enquiryResult.body.outboundMessageSent).toBe(false);
  const enquiry=enquiryResult.body.enquiry as {id:string;contact_email:string;contact_permission:string};
  expect(enquiry).toMatchObject({contact_email:'prospect@example.invalid',contact_permission:'requested_contact'});
  const foreignEnquiry=await mutate(agents.owner,'post',`${path}/enquiries`,{programmeId:'00000000-0000-4000-8000-000000000001',contactName:'Synthetic invalid programme'});
  expect(foreignEnquiry.status).toBe(400);
  expect((await mutate(agents.student,'post',`${path}/enquiries`,{contactName:'Unauthorized applicant'})).status).toBe(403);

  const applicationResult=await mutate(agents.counsellor,'post',`${path}/enquiries/${enquiry.id}/applications`,{});
  expect(applicationResult.status,JSON.stringify(applicationResult.body)).toBe(201);
  expect(applicationResult.body.externalSubmissionConfirmed).toBe(false);
  expect((await mutate(agents.counsellor,'post',`${path}/enquiries/${enquiry.id}/applications`,{})).status).toBe(400);
  const applicationId=String(applicationResult.body.application.id);
  const invalidTransition=await mutate(agents.owner,'patch',`${path}/applications/${applicationId}`,{status:'enrolled'});
  expect(invalidTransition.status).toBe(400);
  for(const status of ['screening','offer_made','accepted','enrolled']){
   const result=await mutate(agents.owner,'patch',`${path}/applications/${applicationId}`,{status,decisionNotes:'Synthetic workspace stage; not an official admission decision.'});
   expect(result.status,JSON.stringify(result.body)).toBe(200);expect(result.body.application.status).toBe(status);
   expect(result.body.externalSubmissionConfirmed).toBe(false);
  }

  const studentApplicationResult=await mutate(agents.counsellor,'post',`${path}/enquiries/${studentEnquiryId}/applications`,{});
  expect(studentApplicationResult.status).toBe(201);
  const studentApplicationId=String(studentApplicationResult.body.application.id);
  const studentApplicationStage=await mutate(agents.owner,'patch',`${path}/applications/${studentApplicationId}`,{status:'screening',decisionNotes:'Private synthetic internal note; must not be visible to student.'});
  expect(studentApplicationStage.status).toBe(200);
  const studentStatus=await agents.student.get(`${path}/student`);
  expect(studentStatus.status).toBe(200);expect(studentStatus.body.enquiries).toHaveLength(1);
  expect(studentStatus.body.enquiries[0]).toMatchObject({id:studentEnquiryId,status:'application_started',application_status:'screening'});
  expect(JSON.stringify(studentStatus.body)).not.toContain('Private synthetic internal note');
  expect(JSON.stringify(studentStatus.body)).not.toContain(emails.student);
  const personalExport=await agents.student.get('/api/account/export');
  expect(personalExport.status).toBe(200);expect(personalExport.body.studentInstitutionEnquiries).toHaveLength(1);
  expect(personalExport.body.studentInstitutionEnquiries[0]).toMatchObject({id:studentEnquiryId,application_status:'screening'});
  expect(JSON.stringify(personalExport.body.studentInstitutionEnquiries)).not.toContain('Private synthetic internal note');

  const finalOperations=await agents.owner.get(`${path}/operations`);
  expect(finalOperations.status).toBe(200);
  expect(finalOperations.body).toMatchObject({outboundMessagingEnabled:false,publicationEnabled:false});
  expect(finalOperations.body.programmes).toHaveLength(1);expect(finalOperations.body.enquiries).toHaveLength(2);expect(finalOperations.body.applications).toHaveLength(2);
  expect(finalOperations.body.enquiries.find((item:{id:string;source:string;contact_email:string;contact_permission:string})=>item.id===studentEnquiryId)).toMatchObject({source:'student_portal',contact_email:emails.student,contact_permission:'requested_contact'});
  const finalReport=await agents.owner.get(`${path}/report`);
  expect(finalReport.body.totals).toEqual({programmes:1,enquiries:2,applications:2});
  expect(finalReport.body.applications.enrolled).toBe(1);expect(finalReport.body.applications.screening).toBe(1);

  const publicCounts=await pool.query('SELECT (SELECT count(*)::int FROM universities) universities,(SELECT count(*)::int FROM academic_programs) programmes,(SELECT count(*)::int FROM scholarships) scholarships');
  expect(publicCounts.rows[0]).toEqual(publicCountsBefore);
  await expect(pool.query('INSERT INTO workspace_institution_programmes(workspace_id,title) VALUES($1,$2)',[agencyId,'Invalid tenant type'])).rejects.toMatchObject({code:'23514'});
  await expect(pool.query("INSERT INTO workspace_institution_enquiries(workspace_id,programme_id,contact_name) VALUES($1,$2,'Cross workspace reference')",[otherInstitutionId,programme.id])).rejects.toMatchObject({code:'23503'});
  const audit=await pool.query("SELECT event_type FROM workspace_events WHERE workspace_id=$1 AND event_type LIKE 'institution.%' ORDER BY created_at",[institutionId]);
  expect(audit.rows.map((row:{event_type:string})=>row.event_type)).toEqual(expect.arrayContaining(['institution.programme.created','institution.programme.lifecycle_changed','institution.enquiry.created','institution.student_enquiry.created','institution.application.created','institution.application.updated']));
  const deletion=await agents.student.delete('/api/account').set('x-csrf-token',await csrf(agents.student)).send({confirmEmail:emails.student});
  expect(deletion.status).toBe(204);expect((await agents.student.get('/api/auth/me')).body.user).toBeNull();
  const retained=await pool.query('SELECT contact_name,contact_email,message,contact_permission,created_by,status FROM workspace_institution_enquiries WHERE workspace_id=$1 AND id=$2',[institutionId,studentEnquiryId]);
  expect(retained.rows[0]).toMatchObject({contact_name:'Deleted student',contact_email:null,message:'',contact_permission:'do_not_contact',created_by:null,status:'application_started'});
  const eraseAudit=await pool.query("SELECT metadata FROM workspace_events WHERE workspace_id=$1 AND event_type='institution.student_enquiry.personal_data_erased' AND target_id=$2",[institutionId,studentEnquiryId]);
  expect(eraseAudit.rowCount).toBe(1);expect(eraseAudit.rows[0].metadata).toMatchObject({contact_details_erased:true});
 });
});
