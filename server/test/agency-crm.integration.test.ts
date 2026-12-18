import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();
const stamp=Date.now();
const password='Disposable-agency-crm-test-Password-81';
const emails={owner:`agency-crm-owner-${stamp}@proofpath.invalid`,admin:`agency-crm-admin-${stamp}@proofpath.invalid`,manager:`agency-crm-manager-${stamp}@proofpath.invalid`,counsellor:`agency-crm-counsellor-${stamp}@proofpath.invalid`,staff:`agency-crm-staff-${stamp}@proofpath.invalid`,analyst:`agency-crm-analyst-${stamp}@proofpath.invalid`,student:`agency-crm-student-${stamp}@proofpath.invalid`,outsider:`agency-crm-outsider-${stamp}@proofpath.invalid`};
const agents=Object.fromEntries(Object.keys(emails).map(key=>[key,request.agent(app)])) as Record<keyof typeof emails,ReturnType<typeof request.agent>>;
let workspaceId='',otherWorkspaceId='',institutionId='',counsellorId='';

async function csrf(agent:ReturnType<typeof request.agent>){const result=await agent.get('/api/auth/csrf');expect(result.status).toBe(200);return result.body.csrfToken as string;}
async function mutate(agent:ReturnType<typeof request.agent>,method:'post'|'put'|'patch'|'delete',url:string,body?:unknown){const token=await csrf(agent);return agent[method](url).set('x-csrf-token',token).send(body??{});}
async function register(key:keyof typeof emails){const result=await mutate(agents[key],'post','/api/auth/register',{email:emails[key],password,termsAccepted:true});expect(result.status,JSON.stringify(result.body)).toBe(201);return result.body.user.id as string;}
async function createWorkspace(agent:ReturnType<typeof request.agent>,name:string,type:'agency'|'institution'='agency'){const result=await mutate(agent,'post','/api/workspaces',{name,type});expect(result.status,JSON.stringify(result.body)).toBe(201);return String(result.body.workspace.id);}
async function invite(email:string,role:'admin'|'manager'|'counsellor'|'staff'|'analyst'|'student'){const result=await mutate(agents.owner,'post',`/api/workspaces/${workspaceId}/invitations`,{email,role});expect(result.status,JSON.stringify(result.body)).toBe(201);return result.body as {invitation:{id:string};inviteToken:string};}
async function accept(key:keyof typeof emails,inviteValue:{invitation:{id:string};inviteToken:string}){return mutate(agents[key],'post',`/api/workspaces/${workspaceId}/invitations/${inviteValue.invitation.id}/accept`,{token:inviteValue.inviteToken});}

beforeAll(async()=>{
 await pool.query('SELECT 1');
 for(const key of Object.keys(emails) as Array<keyof typeof emails>)await register(key);
 workspaceId=await createWorkspace(agents.owner,`Synthetic Agency CRM ${stamp}`);
 otherWorkspaceId=await createWorkspace(agents.outsider,`Other Agency CRM ${stamp}`);
 institutionId=await createWorkspace(agents.owner,`Synthetic Institution CRM ${stamp}`,'institution');
 expect((await accept('manager',await invite(emails.manager,'manager'))).status).toBe(200);
 expect((await accept('admin',await invite(emails.admin,'admin'))).status).toBe(200);
 expect((await accept('counsellor',await invite(emails.counsellor,'counsellor'))).status).toBe(200);
 expect((await accept('staff',await invite(emails.staff,'staff'))).status).toBe(200);
 expect((await accept('analyst',await invite(emails.analyst,'analyst'))).status).toBe(200);
 expect((await accept('student',await invite(emails.student,'student'))).status).toBe(200);
 counsellorId=(await pool.query('SELECT id FROM users WHERE email=$1',[emails.counsellor])).rows[0].id;
});

afterAll(async()=>{
 if(workspaceId)await pool.query("DELETE FROM workspace_memberships WHERE workspace_id=$1 AND role='counsellor'",[workspaceId]);
 if(workspaceId||otherWorkspaceId||institutionId)await pool.query('DELETE FROM customer_workspaces WHERE id=ANY($1::uuid[])',[[workspaceId,otherWorkspaceId,institutionId].filter(Boolean)]);
 await pool.query('DELETE FROM users WHERE email=ANY($1::text[])',[Object.values(emails)]);
 await closeDatabase();
});

describe('tenant-scoped agency CRM',()=>{
 it('supports lead lifecycle, counsellor follow-ups and workspace reporting without outbound messaging',async()=>{
  expect((await request(app).get(`/api/workspaces/${workspaceId}/agency/crm/leads`)).status).toBe(401);
  const create=await mutate(agents.manager,'post',`/api/workspaces/${workspaceId}/agency/crm/leads`,{
   contactName:'Synthetic prospective applicant',contactEmail:`  Prospect-${stamp}@Example.Invalid `,source:'referral',contactPermission:'unconfirmed',interestCountry:'gb',interestArea:'Engineering',assignedCounsellorId:counsellorId,
  });
  expect(create.status,JSON.stringify(create.body)).toBe(201);
  const leadId=String(create.body.lead.id);
  expect(create.body).toMatchObject({outboundMessageSent:false,lead:{contact_name:'Synthetic prospective applicant',contact_email:`prospect-${stamp}@example.invalid`,stage:'new',contact_permission:'unconfirmed',interest_country:'GB'}});
  const duplicate=await mutate(agents.owner,'post',`/api/workspaces/${workspaceId}/agency/crm/leads`,{contactName:'Duplicate lead',contactEmail:`PROSPECT-${stamp}@EXAMPLE.INVALID`});
  expect(duplicate.status).toBe(409);
  expect((await mutate(agents.owner,'post',`/api/workspaces/${workspaceId}/agency/crm/leads`,{contactName:'Bad email',contactEmail:'not-an-email'})).status).toBe(400);

  const unassigned=await mutate(agents.owner,'post',`/api/workspaces/${workspaceId}/agency/crm/leads`,{contactName:'Unassigned synthetic lead',source:'manual'});
  expect(unassigned.status).toBe(201);
  const all=await agents.manager.get(`/api/workspaces/${workspaceId}/agency/crm/leads`);
  expect(all.body.leads).toHaveLength(2);
  expect(all.body.counsellors).toEqual([expect.objectContaining({user_id:counsellorId})]);
  expect((await agents.admin.get(`/api/workspaces/${workspaceId}/agency/crm/leads`)).body.leads).toHaveLength(2);
  expect((await agents.staff.get(`/api/workspaces/${workspaceId}/agency/crm/leads`)).body.leads).toHaveLength(2);
  expect((await mutate(agents.manager,'post',`/api/workspaces/${workspaceId}/invitations`,{email:`forbidden-admin-${stamp}@proofpath.invalid`,role:'admin'})).status).toBe(403);
  expect((await agents.admin.get(`/api/workspaces/${workspaceId}/agency/crm/report`)).status).toBe(200);
  expect((await agents.staff.get(`/api/workspaces/${workspaceId}/agency/crm/report`)).status).toBe(200);
  const counsellorView=await agents.counsellor.get(`/api/workspaces/${workspaceId}/agency/crm/leads`);
  expect(counsellorView.body.leads.map((lead:{id:string})=>lead.id)).toEqual([leadId]);
  expect((await agents.counsellor.patch(`/api/workspaces/${workspaceId}/agency/crm/leads/${unassigned.body.lead.id}`).set('x-csrf-token',await csrf(agents.counsellor)).send({stage:'qualified'})).status).toBe(404);
  expect((await agents.counsellor.get(`/api/workspaces/${otherWorkspaceId}/agency/crm/leads`)).status).toBe(404);

  expect((await agents.analyst.get(`/api/workspaces/${workspaceId}/agency/crm/leads`)).status).toBe(403);
  const analystReport=await agents.analyst.get(`/api/workspaces/${workspaceId}/agency/crm/report`);
  expect(analystReport.status).toBe(200);
  expect(analystReport.body).not.toHaveProperty('counsellorWorkload');
  expect(JSON.stringify(analystReport.body)).not.toContain(emails.counsellor);
  expect((await agents.student.get(`/api/workspaces/${workspaceId}/agency/crm/report`)).status).toBe(403);
  expect((await agents.owner.get(`/api/workspaces/${institutionId}/agency/crm/report`)).status).toBe(403);
  expect((await agents.outsider.get(`/api/workspaces/${workspaceId}/agency/crm/report`)).status).toBe(404);

  expect((await mutate(agents.counsellor,'patch',`/api/workspaces/${workspaceId}/agency/crm/leads/${leadId}`,{assignedCounsellorId:null})).status).toBe(403);
  const blockedActivity=await mutate(agents.counsellor,'post',`/api/workspaces/${workspaceId}/agency/crm/leads/${leadId}/activities`,{type:'call',content:'Synthetic call entry'});
  expect(blockedActivity.status).toBe(400);
  const qualified=await mutate(agents.counsellor,'patch',`/api/workspaces/${workspaceId}/agency/crm/leads/${leadId}`,{stage:'qualified',priority:'high',contactPermission:'requested_contact'});
  expect(qualified.status).toBe(200);
  expect(qualified.body.lead).toMatchObject({stage:'qualified',priority:'high',contact_permission:'requested_contact'});
  const activity=await mutate(agents.counsellor,'post',`/api/workspaces/${workspaceId}/agency/crm/leads/${leadId}/activities`,{type:'call',content:'Agency-entered synthetic activity; no call was made by ProofPath.'});
  expect(activity.status).toBe(201);
  expect(activity.body.outboundMessageSent).toBe(false);

  const dueTime=await pool.query<{due_at:Date}>('SELECT now()-interval \'1 minute\' AS due_at');
  const dueAt=dueTime.rows[0].due_at.toISOString();
  const task=await mutate(agents.manager,'post',`/api/workspaces/${workspaceId}/agency/crm/leads/${leadId}/tasks`,{title:'Review synthetic prospect notes',dueAt,assignedCounsellorId:counsellorId});
  expect(task.status,JSON.stringify(task.body)).toBe(201);
  const report=await agents.manager.get(`/api/workspaces/${workspaceId}/agency/crm/report`);
  expect(report.body.metrics).toMatchObject({total_leads:2,active_leads:2,unassigned_active_leads:1,overdue_follow_ups:1});
  expect(report.body.counsellorWorkload).toEqual([expect.objectContaining({counsellor_user_id:counsellorId,assigned_leads:1,open_follow_ups:1,overdue_follow_ups:1})]);
  const complete=await mutate(agents.counsellor,'patch',`/api/workspaces/${workspaceId}/agency/crm/tasks/${task.body.task.id}`,{completed:true});
  expect(complete.status).toBe(200);
  expect((await agents.manager.get(`/api/workspaces/${workspaceId}/agency/crm/report`)).body.metrics.overdue_follow_ups).toBe(0);
  const csv=await agents.manager.get(`/api/workspaces/${workspaceId}/agency/crm/report.csv`);
  expect(csv.status).toBe(200);
  expect(csv.text).toContain('total_leads,2');
  expect(csv.text).not.toContain('prospect-');
  expect((await agents.analyst.get(`/api/workspaces/${workspaceId}/agency/crm/report.csv`)).status).toBe(403);

  const fresh=await agents.manager.get(`/api/workspaces/${workspaceId}/agency/crm/leads?stage=qualified`);
  expect(fresh.body.leads).toHaveLength(1);
  expect(fresh.body.leads[0].activities.map((row:{activity_type:string})=>row.activity_type)).toContain('stage_change');
  expect(fresh.body.leads[0].follow_up_tasks[0].completed_at).not.toBeNull();
  await expect(pool.query('UPDATE workspace_agency_lead_activities SET content=\'edited\' WHERE workspace_id=$1 AND lead_id=$2',[workspaceId,leadId])).rejects.toThrow(/append-only/);
  const removed=await mutate(agents.owner,'delete',`/api/workspaces/${workspaceId}/members/${counsellorId}`);
  expect(removed.status).toBe(204);
  const afterRemoval=await agents.owner.get(`/api/workspaces/${workspaceId}/agency/crm/leads`);
  const unassignedLead=afterRemoval.body.leads.find((row:{id:string})=>row.id===leadId);
  expect(unassignedLead).toMatchObject({assigned_counsellor_id:null,follow_up_tasks:[expect.objectContaining({assigned_counsellor_id:null})]});
  expect(unassignedLead.activities.some((row:{content:string})=>row.content.includes('membership ended'))).toBe(true);
  expect((await agents.counsellor.get(`/api/workspaces/${workspaceId}/agency/crm/leads`)).status).toBe(404);
 });

 it('enforces agency and counsellor tenant constraints in PostgreSQL',async()=>{
  const wrongAgency=await pool.query("INSERT INTO workspace_agency_leads(workspace_id,contact_name,assigned_counsellor_id) VALUES($1,'Wrong agency counsellor',$2) RETURNING id",[workspaceId,(await pool.query('SELECT id FROM users WHERE email=$1',[emails.outsider])).rows[0].id]).catch(error=>error);
  expect(wrongAgency).toMatchObject({code:'23514'});
  const institutionLead=await pool.query("INSERT INTO workspace_agency_leads(workspace_id,contact_name) VALUES($1,'Institution cannot own CRM lead')",[institutionId]).catch(error=>error);
  expect(institutionLead).toMatchObject({code:'23514'});
 });
});
