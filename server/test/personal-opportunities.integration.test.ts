import 'dotenv/config';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();
const stamp=Date.now();
const password='Disposable-personal-opportunity-Password-62';
const owner=request.agent(app),other=request.agent(app);
let ownerId='',otherId='',csrf='',otherCsrf='',universityId='',programmeId='',scholarshipId='',pathwayId='',applicationId='';
async function token(agent:typeof owner){const response=await agent.get('/api/auth/csrf');expect(response.status).toBe(200);return String(response.body.csrfToken);}
async function register(agent:typeof owner,email:string){const csrfToken=await token(agent);const result=await agent.post('/api/auth/register').set('x-csrf-token',csrfToken).send({email,password,termsAccepted:true});expect(result.status,JSON.stringify(result.body)).toBe(201);return String(result.body.user.id);}
const withCsrf=(agent:typeof owner,value:string)=>agent.set('x-csrf-token',value);
const opportunity=(kind:string,name:string,extra:Record<string,unknown>={})=>({kind,opportunityName:name,institution:'Student-entered institution',countryCode:'CA',degreeLevel:"Master's",programmeName:'Student-entered programme',tuitionAmount:12000,tuitionCurrency:'CAD',duration:'Student-entered duration',intake:'Fall 2028',applicationDeadline:'2030-01-15',officialWebsiteUrl:'https://example.invalid/university',applicationUrl:'https://example.invalid/apply',eligibilityInfo:'Student-entered eligibility notes.',fundingDetails:'Student-entered funding notes.',personalNotes:'Private note for this account.',priority:'high',personalStatus:'shortlisted',...extra});
const createPersonal=async(agent:typeof owner,csrfToken:string,payload:Record<string,unknown>)=>withCsrf(agent,csrfToken).post('/api/personal-opportunities').send(payload);

beforeAll(async()=>{
  ownerId=await register(owner,`personal-library-owner-${stamp}@proofpath.invalid`);
  otherId=await register(other,`personal-library-other-${stamp}@proofpath.invalid`);
  csrf=await token(owner);otherCsrf=await token(other);
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
afterAll(async()=>{
  const ids=[ownerId,otherId].filter(Boolean);if(ids.length)await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[ids]);
  await closeDatabase();
});

describe('private personal opportunity library',()=>{
  it('requires authentication and CSRF, validates student-entered fields and isolates records by account',async()=>{
    expect((await request(app).get('/api/personal-opportunities')).status).toBe(401);
    expect((await owner.post('/api/personal-opportunities').send(opportunity('university','Missing CSRF'))).status).toBe(403);
    expect((await createPersonal(owner,csrf,opportunity('university','Unsafe URL',{officialWebsiteUrl:'http://example.invalid'}))).status).toBe(400);
    expect((await createPersonal(owner,csrf,opportunity('university','Incomplete tuition',{tuitionCurrency:null}))).status).toBe(400);

    const university=await createPersonal(owner,csrf,opportunity('university','My Toronto option',{institution:'Student-entered Toronto institution',countryCode:'ca'}));
    expect(university.status,JSON.stringify(university.body)).toBe(201);universityId=university.body.opportunity.id;
    expect(university.body.opportunity).toMatchObject({record_origin:'student_provided',verification_status:'unverified',student_provided:true,verified:false,country_code:'CA'});
    const programme=await createPersonal(owner,csrf,opportunity('programme','My public health programme',{programmeName:'Public health'}));
    expect(programme.status).toBe(201);programmeId=programme.body.opportunity.id;
    const scholarship=await createPersonal(owner,csrf,opportunity('scholarship','My funding lead',{tuitionAmount:null,tuitionCurrency:null,fundingDetails:'My own note; not verified.'}));
    expect(scholarship.status).toBe(201);scholarshipId=scholarship.body.opportunity.id;

    const list=await owner.get('/api/personal-opportunities?kind=scholarship&q=funding&sort=name&direction=asc');
    expect(list.status).toBe(200);expect(list.body.opportunities).toHaveLength(1);expect(list.body.opportunities[0].id).toBe(scholarshipId);expect(list.body.pagination.total).toBe(1);
    const otherList=await other.get('/api/personal-opportunities');expect(otherList.status).toBe(200);expect(otherList.body.opportunities).toHaveLength(0);
    expect((await other.get(`/api/personal-opportunities/${universityId}`)).status).toBe(404);
    expect((await withCsrf(other,otherCsrf).patch(`/api/personal-opportunities/${programmeId}`).send({personalNotes:'cross-account'})).status).toBe(404);
    expect((await withCsrf(other,otherCsrf).delete(`/api/personal-opportunities/${programmeId}`)).status).toBe(404);
  });

  it('links personal universities and pathways, creates an unverified deadline milestone, and saves owner-only comparisons',async()=>{
    const foreign=await createPersonal(other,otherCsrf,opportunity('university','Other student university'));expect(foreign.status).toBe(201);
    expect((await withCsrf(owner,csrf).post(`/api/personal-opportunities/${scholarshipId}/universities`).send({universityOpportunityId:foreign.body.opportunity.id})).status).toBe(404);
    expect((await withCsrf(owner,csrf).post(`/api/personal-opportunities/${universityId}/universities`).send({universityOpportunityId:universityId})).status).toBe(400);
    const linked=await withCsrf(owner,csrf).post(`/api/personal-opportunities/${scholarshipId}/universities`).send({universityOpportunityId:universityId});expect(linked.status).toBe(201);expect(linked.body.linked).toBe(true);
    expect((await owner.get(`/api/personal-opportunities/${scholarshipId}`)).body.linkedUniversities).toMatchObject([{id:universityId,opportunity_name:'My Toronto option'}]);
    expect((await owner.get(`/api/personal-opportunities/${universityId}`)).body.linkedOpportunities).toMatchObject([{id:scholarshipId,kind:'scholarship',opportunity_name:'My funding lead'}]);
    expect((await withCsrf(owner,csrf).post(`/api/personal-opportunities/${scholarshipId}/universities`).send({universityOpportunityId:universityId})).status).toBe(200);

    const pathway=await withCsrf(owner,csrf).post('/api/study-pathways').send({title:'Personal opportunity pathway',preferredCountries:['CA'],subject:'Public health'});expect(pathway.status,JSON.stringify(pathway.body)).toBe(201);pathwayId=pathway.body.pathway.id;
    const link=await withCsrf(owner,csrf).post(`/api/personal-opportunities/${scholarshipId}/pathways`).send({pathwayId,createDeadlineMilestone:true});expect(link.status).toBe(201);expect(link.body.milestone).toMatchObject({due_date:'2030-01-15',status:'not_started'});
    expect((await owner.get(`/api/study-pathways/${pathwayId}`)).body.personalOpportunities).toMatchObject([{id:scholarshipId,opportunity_name:'My funding lead'}]);
    expect((await withCsrf(owner,csrf).post(`/api/personal-opportunities/${scholarshipId}/pathways`).send({pathwayId,createDeadlineMilestone:true})).body).toMatchObject({linked:false,milestone:null});

    const comparison=await withCsrf(owner,csrf).post('/api/personal-opportunities/comparisons').send({title:'My saved options',opportunityIds:[universityId,programmeId,scholarshipId],pathwayId});expect(comparison.status,JSON.stringify(comparison.body)).toBe(201);
    const comparisonId=comparison.body.comparison.id;
    expect((await owner.get(`/api/personal-opportunities/comparisons/${comparisonId}`)).body.opportunities).toHaveLength(3);
    expect((await other.get(`/api/personal-opportunities/comparisons/${comparisonId}`)).status).toBe(404);
    const compared=await owner.get(`/api/personal-opportunities/compare?ids=${universityId},${programmeId},${scholarshipId}&pathwayId=${pathwayId}`);expect(compared.status).toBe(200);expect(compared.body.opportunities).toHaveLength(3);expect(compared.body.opportunities.find((item:{id:string})=>item.id===universityId).preference_match.country).toBe('aligned');
    expect((await withCsrf(other,otherCsrf).delete(`/api/personal-opportunities/comparisons/${comparisonId}`)).status).toBe(404);
    expect((await withCsrf(owner,csrf).delete(`/api/personal-opportunities/comparisons/${comparisonId}`)).status).toBe(204);
  });

  it('creates applications and tasks from private opportunities, blocks duplicate plans and preserves linked history',async()=>{
    const created=await withCsrf(owner,csrf).post('/api/applications').send({personalOpportunityId:scholarshipId,pathwayId,notes:'Student planning only.'});expect(created.status,JSON.stringify(created.body)).toBe(201);applicationId=created.body.application.id;
    expect(created.body.application).toMatchObject({personal_opportunity_id:scholarshipId,pathway_id:pathwayId,status:'interested',application_deadline:'2030-01-15'});
    const detail=await owner.get(`/api/applications/${applicationId}`);expect(detail.status).toBe(200);expect(detail.body.application.personal_opportunity_name).toBe('My funding lead');expect(detail.body.application.personal_verification_status).toBe('unverified');expect(detail.body.personalOpportunities).toMatchObject([{id:universityId,relationship:'university',verification_status:'unverified'},{id:scholarshipId,relationship:'scholarship',verification_status:'unverified'}]);
    const task=await withCsrf(owner,csrf).post(`/api/applications/${applicationId}/tasks`).send({title:'Review my funding notes',description:'Compare the personal information with a source I will check.',priority:'normal'});expect(task.status).toBe(201);
    expect((await owner.get('/api/applications/overview')).body.metrics.total).toBe(1);
    expect((await withCsrf(owner,csrf).post('/api/applications').send({personalOpportunityId:scholarshipId})).status).toBe(409);
    expect((await withCsrf(other,otherCsrf).post('/api/applications').send({personalOpportunityId:scholarshipId})).status).toBe(404);
    const deletion=await withCsrf(owner,csrf).delete(`/api/personal-opportunities/${scholarshipId}`);expect(deletion.status).toBe(409);expect((await owner.get(`/api/personal-opportunities/${scholarshipId}`)).status).toBe(200);
  });

  it('uses local Ollama only and leaves editable, unsaved suggestions unchanged until an explicit task action',async()=>{
    vi.stubEnv('AI_PROVIDER','ollama');vi.stubEnv('AI_MODEL','qwen3.5:4b');
    const providerCalls:RequestInit[]=[];
    vi.stubGlobal('fetch',vi.fn(async(input:string|URL,init?:RequestInit)=>{
      expect(String(input)).toBe('http://127.0.0.1:11434/api/chat');providerCalls.push(init??{});
      const body=JSON.parse(String(init?.body));expect(body.model).toBe('qwen3.5:4b');expect(JSON.stringify(body.messages)).toContain('My funding lead');expect(JSON.stringify(body.messages)).toContain('not verified');
      return new Response(JSON.stringify({message:{content:JSON.stringify({comparisonNotes:['Some fields are recorded by the student while other details are unavailable.'],missingInformation:['Official source reference','Current application information'],preparationTasks:[{title:'Collect source references',description:'Make a personal task to record where you will check each item before relying on it.',priority:'normal'}]})},prompt_eval_count:180,eval_count:54,done:true}),{status:200,headers:{'content-type':'application/json'}});
    }));
    const result=await withCsrf(owner,csrf).post('/api/personal-opportunities/ai-suggestions').send({opportunityIds:[scholarshipId,programmeId],pathwayId});
    expect(result.status,JSON.stringify(result.body)).toBe(200);expect(result.body).toMatchObject({provider:'ollama',model:'qwen3.5:4b',saved:false});expect(result.body.suggestions.preparationTasks[0]).toMatchObject({title:'Collect source references',priority:'normal'});expect(providerCalls).toHaveLength(1);
    expect((await owner.get(`/api/personal-opportunities/${scholarshipId}`)).body.opportunity.personal_notes).toBe('Private note for this account.');
    vi.stubEnv('AI_PROVIDER','openai');vi.stubEnv('AI_MODEL','gpt-4.1-mini');vi.stubEnv('AI_API_KEY','synthetic-test-key');
    const hosted=await withCsrf(owner,csrf).post('/api/personal-opportunities/ai-suggestions').send({opportunityIds:[scholarshipId,programmeId]});expect(hosted.status).toBe(503);expect(hosted.body.error.code).toBe('PERSONAL_OPPORTUNITY_LOCAL_AI_REQUIRED');expect(providerCalls).toHaveLength(1);
    expect((await withCsrf(other,otherCsrf).post('/api/personal-opportunities/ai-suggestions').send({opportunityIds:[scholarshipId,programmeId]})).status).toBe(404);
  });
});
