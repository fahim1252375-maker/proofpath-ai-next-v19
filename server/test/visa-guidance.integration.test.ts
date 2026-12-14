import 'dotenv/config';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase,pool } from '../db/index.js';

const app=createApp();const stamp=Date.now();const password='Visa-guidance-local-test-Password-47';
const agents={author:request.agent(app),reviewer:request.agent(app),student:request.agent(app)};
const emails={author:`visa-source-author-${stamp}@proofpath.invalid`,reviewer:`visa-source-reviewer-${stamp}@proofpath.invalid`,student:`visa-source-student-${stamp}@proofpath.invalid`};
let authorId='',reviewerId='',studentId='',sourceId='';
async function csrf(agent:typeof agents.author){const response=await agent.get('/api/auth/csrf');expect(response.status).toBe(200);return response.body.csrfToken as string;}
async function register(key:keyof typeof agents){const agent=agents[key];const token=await csrf(agent);const response=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email:emails[key],password,termsAccepted:true});expect(response.status,JSON.stringify(response.body)).toBe(201);return String(response.body.user.id);}
async function post(agent:typeof agents.author,path:string,body:Record<string,unknown>){return agent.post(path).set('x-csrf-token',await csrf(agent)).send(body);}

beforeAll(async()=>{await pool.query('SELECT 1');authorId=await register('author');reviewerId=await register('reviewer');studentId=await register('student');await pool.query("UPDATE users SET role='admin' WHERE id=ANY($1::uuid[])",[[authorId,reviewerId]]);});
afterAll(async()=>{if(sourceId)await pool.query('DELETE FROM country_visa_guidance_sources WHERE id=$1',[sourceId]);await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[[authorId,reviewerId,studentId].filter(Boolean)]);await closeDatabase();});

describe('country visa guidance source governance',()=>{
 it('shows an honest empty state until a different administrator reviews a source and expires it on schedule',async()=>{
  const student=agents.student;expect((await student.get('/api/admin/visa-guidance')).status).toBe(403);
  expect((await student.get('/api/student-journey/visa-guidance/BD')).body).toMatchObject({countryCode:'BD',available:false,sources:[],emptyState:'No current reviewed visa guidance is available for this country.'});
  const draft=await post(agents.author,'/api/admin/visa-guidance',{countryCode:'bd',sourceTitle:'Synthetic test source',officialOrganization:'Synthetic test authority',sourceUrl:`https://authority.example.invalid/${stamp}`,guidanceSummary:'Synthetic integration fixture only. This text is not actual visa guidance and must never be relied upon for travel or immigration decisions.'});
  expect(draft.status,JSON.stringify(draft.body)).toBe(201);sourceId=draft.body.source.id;expect(draft.body).toMatchObject({status:'draft',published:false});
  expect((await student.get('/api/student-journey/visa-guidance/BD')).body.sources).toEqual([]);
  const selfReview=await post(agents.author,`/api/admin/visa-guidance/${sourceId}/publish`,{reviewerNote:'Synthetic source review notes exceed twenty characters.'});expect(selfReview.status).toBe(403);
  const publish=await post(agents.reviewer,`/api/admin/visa-guidance/${sourceId}/publish`,{reviewerNote:'Synthetic fixture reviewer note; no real government page was fetched or reviewed.'});expect(publish.status,JSON.stringify(publish.body)).toBe(200);expect(publish.body).toMatchObject({published:true,reviewedByDifferentAdministrator:true,source:{status:'published',country_code:'BD'}});
  const visible=await student.get('/api/student-journey/visa-guidance/BD');expect(visible.status).toBe(200);expect(visible.body).toMatchObject({available:true,countryCode:'BD',sources:[expect.objectContaining({id:sourceId,source_url:`https://authority.example.invalid/${stamp}`})]});expect(visible.body.policy).toContain('not legal advice');
  await pool.query('UPDATE country_visa_guidance_sources SET next_review_at=now()-interval \'1 minute\' WHERE id=$1',[sourceId]);expect((await student.get('/api/student-journey/visa-guidance/BD')).body).toMatchObject({available:false,sources:[]});expect((await agents.reviewer.get('/api/admin/visa-guidance?status=review_due')).body.total).toBe(1);
  const archive=await post(agents.author,`/api/admin/visa-guidance/${sourceId}/archive`,{reviewerNote:'Synthetic fixture archived after freshness expiry.'});expect(archive.status).toBe(200);await expect(pool.query("UPDATE country_visa_guidance_events SET summary='rewritten' WHERE source_id=$1",[sourceId])).rejects.toThrow(/append-only/);
 });
});
