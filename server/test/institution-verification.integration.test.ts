import 'dotenv/config';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase,pool } from '../db/index.js';

const app=createApp();
const stamp=Date.now();
const password='Institution-verification-local-test-Password-83';
const emails={owner:`institution-verification-owner-${stamp}@proofpath.invalid`,admin:`institution-verification-admin-${stamp}@proofpath.invalid`,outsider:`institution-verification-outsider-${stamp}@proofpath.invalid`};
const agents={owner:request.agent(app),admin:request.agent(app),outsider:request.agent(app)};
let workspaceId='';

async function csrf(agent:typeof agents.owner){const response=await agent.get('/api/auth/csrf');expect(response.status).toBe(200);return response.body.csrfToken as string;}
async function mutate(agent:typeof agents.owner,method:'post'|'put',url:string,body:Record<string,unknown>){return agent[method](url).set('x-csrf-token',await csrf(agent)).send(body);}
async function register(key:keyof typeof agents){const agent=agents[key];const token=(await agent.get('/api/auth/csrf')).body.csrfToken as string;const response=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email:emails[key],password,termsAccepted:true});expect(response.status,`${key}: ${JSON.stringify(response.body)}`).toBe(201);return response.body.user.id as string;}

beforeAll(async()=>{
  await pool.query('SELECT 1');
  await register('owner');const adminId=await register('admin');await register('outsider');
  await pool.query("UPDATE users SET role='admin' WHERE id=$1",[adminId]);
  const workspace=await mutate(agents.owner,'post','/api/workspaces',{name:`Synthetic verification ${stamp}`,type:'institution'});
  expect(workspace.status).toBe(201);workspaceId=workspace.body.workspace.id;
});

afterAll(async()=>{
  if(workspaceId)await pool.query('DELETE FROM customer_workspaces WHERE id=$1',[workspaceId]);
  await pool.query('DELETE FROM users WHERE email=ANY($1::text[])',[Object.values(emails)]);
  await closeDatabase();
});

describe('institution identity review workflow',()=>{
  it('keeps submission unverified until an authorized admin reviews an official source',async()=>{
    const base=`/api/workspaces/${workspaceId}/institution/verification`;
    expect((await agents.outsider.get(base)).status).toBe(404);
    expect((await agents.admin.get(`/api/admin/institution-verifications/queue`)).status).toBe(200);
    expect((await mutate(agents.owner,'put',base,{institutionLegalName:'Synthetic Test University',countryCode:'GB',officialWebsiteUrl:'http://example.invalid',evidenceSourceUrl:'https://example.invalid/registry'})).status).toBe(400);

    const submitted=await mutate(agents.owner,'put',base,{institutionLegalName:'Synthetic Test University',countryCode:'gb',officialWebsiteUrl:'https://university.example.invalid/?campaign=remove',evidenceSourceUrl:'https://registry.example.invalid/institution/123?token=remove#record',registrationReference:'SYN-123'});
    expect(submitted.status,JSON.stringify(submitted.body)).toBe(201);
    expect(submitted.body).toMatchObject({organizationVerified:false,verification:{status:'pending',country_code:'GB',official_website_url:'https://university.example.invalid/',evidence_source_url:'https://registry.example.invalid/institution/123',registration_reference:'SYN-123'}});
    const workspace=await agents.owner.get(`/api/workspaces/${workspaceId}`);expect(workspace.body).toMatchObject({organizationVerified:false,workspace:{identity_verification_status:'pending'}});

    const forbiddenReview=await mutate(agents.outsider,'post',`/api/admin/institution-verifications/${workspaceId}/review`,{decision:'verified',reviewerNote:'Synthetic test verification note for official sources.',reviewedSourceUrl:'https://registry.example.invalid/record'});
    expect(forbiddenReview.status).toBe(403);
    const queue=await agents.admin.get('/api/admin/institution-verifications/queue?status=pending&limit=10&offset=0');
    expect(queue.status).toBe(200);expect(queue.body.total).toBeGreaterThanOrEqual(1);expect(queue.body.verifications).toEqual(expect.arrayContaining([expect.objectContaining({workspace_id:workspaceId,status:'pending',institution_legal_name:'Synthetic Test University'})]));
    expect((await mutate(agents.admin,'post',`/api/admin/institution-verifications/${workspaceId}/review`,{decision:'verified',reviewerNote:'Synthetic test review confirms the source was checked.',reviewedSourceUrl:'http://registry.example.invalid/record'})).status).toBe(400);
    expect((await mutate(agents.admin,'post',`/api/admin/institution-verifications/${workspaceId}/review`,{decision:'verified',reviewerNote:'Synthetic test review confirms the source was checked.'})).status).toBe(400);

    const moreInfo=await mutate(agents.admin,'post',`/api/admin/institution-verifications/${workspaceId}/review`,{decision:'needs_information',reviewerNote:'Please provide an additional official registration source for this synthetic test institution.'});
    expect(moreInfo.status).toBe(200);expect(moreInfo.body.verification.status).toBe('needs_information');
    const resubmitted=await mutate(agents.owner,'put',base,{institutionLegalName:'Synthetic Test University',countryCode:'GB',officialWebsiteUrl:'https://university.example.invalid',evidenceSourceUrl:'https://registry.example.invalid/official-record/123',registrationReference:'SYN-123'});
    expect(resubmitted.status).toBe(200);expect(resubmitted.body.verification.status).toBe('pending');

    const reviewed=await mutate(agents.admin,'post',`/api/admin/institution-verifications/${workspaceId}/review`,{decision:'verified',reviewerNote:'Synthetic test review confirms the source was checked against the claimed institution.',reviewedSourceUrl:'https://registry.example.invalid/record?tracking=removed'});
    expect(reviewed.status,JSON.stringify(reviewed.body)).toBe(200);
    expect(reviewed.body).toMatchObject({organizationVerified:true,reviewedByAuthorizedAdministrator:true,verification:{status:'verified',reviewed_source_url:'https://registry.example.invalid/record'}});
    const state=await agents.owner.get(base);expect(state.body).toMatchObject({organizationVerified:true,verification:{status:'verified'}});
    expect(JSON.stringify(state.body)).not.toContain('Synthetic test review confirms');
    expect((await agents.owner.get(`/api/workspaces/${workspaceId}`)).body.workspace.identity_verification_status).toBe('verified');
    expect((await mutate(agents.owner,'put',base,{institutionLegalName:'Changed Name',countryCode:'GB',officialWebsiteUrl:'https://university.example.invalid',evidenceSourceUrl:'https://registry.example.invalid/record'})).status).toBe(409);
    await expect(pool.query("UPDATE workspace_institution_verification_events SET summary='edited' WHERE workspace_id=$1",[workspaceId])).rejects.toThrow(/append-only/);
    const entries=await pool.query('SELECT from_status,to_status,event_type FROM workspace_institution_verification_events WHERE workspace_id=$1 ORDER BY created_at,id',[workspaceId]);
    expect(entries.rows.map((row:{event_type:string;to_status:string})=>[row.event_type,row.to_status])).toEqual([['submitted','pending'],['reviewed','needs_information'],['resubmitted','pending'],['reviewed','verified']]);
  });
});
