import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();const stamp=Date.now();const password='Disposable-student-actions-Password-89';
const owner=request.agent(app),other=request.agent(app);let ownerId='',otherId='',pathwayId='',otherPathwayId='',personalScholarshipId='',taskId='';
async function csrf(agent:typeof owner){const response=await agent.get('/api/auth/csrf');expect(response.status).toBe(200);return String(response.body.csrfToken)}
async function register(agent:typeof owner,email:string){const token=await csrf(agent);const created=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email,password,termsAccepted:true});expect(created.status,JSON.stringify(created.body)).toBe(201);return String(created.body.user.id)}
async function mutate(agent:typeof owner,path:string,body:Record<string,unknown>){return agent.post(path).set('x-csrf-token',await csrf(agent)).send(body)}

beforeAll(async()=>{
 await pool.query('SELECT 1');ownerId=await register(owner,`student-actions-${stamp}@proofpath.invalid`);otherId=await register(other,`student-actions-other-${stamp}@proofpath.invalid`);
 const ownPathway=await mutate(owner,'/api/study-pathways',{title:'Command center pathway'});expect(ownPathway.status,JSON.stringify(ownPathway.body)).toBe(201);pathwayId=ownPathway.body.pathway.id;
 const foreignPathway=await mutate(other,'/api/study-pathways',{title:'Private other pathway'});expect(foreignPathway.status,JSON.stringify(foreignPathway.body)).toBe(201);otherPathwayId=foreignPathway.body.pathway.id;
 const scholarshipDeadline=new Date(Date.now()+14*86_400_000).toISOString().slice(0,10);
 const scholarship=await mutate(owner,'/api/personal-opportunities',{kind:'scholarship',opportunityName:'Student-entered scholarship note',institution:'Personal notes',applicationDeadline:scholarshipDeadline});expect(scholarship.status,JSON.stringify(scholarship.body)).toBe(201);personalScholarshipId=scholarship.body.opportunity.id;
});

afterAll(async()=>{if(ownerId||otherId)await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[[ownerId,otherId].filter(Boolean)]);await closeDatabase()});

describe('unified student command center actions',()=>{
 it('keeps actions private, validates linked ownership, records changes, and exposes a private timeline and search',async()=>{
  expect((await request(app).get('/api/tasks')).status).toBe(401);
  expect((await request(app).get('/api/student-command-center/overview')).status).toBe(401);
  expect((await owner.post('/api/tasks').send({title:'Missing CSRF'})).status).toBe(403);
  const foreign=await mutate(owner,'/api/tasks',{title:'Cross-account pathway task',pathwayId:otherPathwayId});expect(foreign.status).toBe(404);
  const dueAt=new Date(Date.now()+86_400_000).toISOString();
  const created=await mutate(owner,'/api/tasks',{title:'Command center task',description:'Personal task fixture',priority:'high',dueAt,pathwayId,personalOpportunityId:personalScholarshipId});
  expect(created.status,JSON.stringify(created.body)).toBe(201);taskId=created.body.task.id;expect(created.body.task).toMatchObject({priority:'high',pathway_id:pathwayId,personal_opportunity_id:personalScholarshipId});
  expect((await other.get('/api/tasks')).body.tasks).toEqual([]);
  expect((await other.patch(`/api/tasks/${taskId}`).set('x-csrf-token',await csrf(other)).send({completed:true})).status).toBe(404);
  const listed=await owner.get('/api/tasks?view=open');expect(listed.status).toBe(200);expect(listed.body.tasks).toEqual(expect.arrayContaining([expect.objectContaining({id:taskId,title:'Command center task',pathway_title:'Command center pathway',personal_opportunity_title:'Student-entered scholarship note'})]));
  const postponed=await owner.patch(`/api/tasks/${taskId}`).set('x-csrf-token',await csrf(owner)).send({dueAt:new Date(Date.now()+5*86_400_000).toISOString(),priority:'normal'});expect(postponed.status).toBe(200);expect(postponed.body.task.priority).toBe('normal');
  const completed=await owner.patch(`/api/tasks/${taskId}`).set('x-csrf-token',await csrf(owner)).send({completed:true});expect(completed.status).toBe(200);
  const history=await owner.get(`/api/tasks/${taskId}/history`);expect(history.body.events.map((event:{event_type:string})=>event.event_type)).toEqual(expect.arrayContaining(['task.created','task.postponed','task.completed']));
  const timeline=await owner.get('/api/student-command-center/timeline');expect(timeline.status).toBe(200);expect(timeline.body.events).toEqual(expect.arrayContaining([expect.objectContaining({type:'task',detail:'Command center task'}),expect.objectContaining({type:'pathway'}),expect.objectContaining({type:'scholarship',title:'Student-entered scholarship date · unverified'})]));
  const search=await owner.get('/api/student-command-center/search?q=Command%20center%20task');expect(search.status).toBe(200);expect(search.body.results).toEqual(expect.arrayContaining([expect.objectContaining({id:taskId,type:'task'})]));
  expect((await owner.get(`/api/personal-opportunities/${personalScholarshipId}`)).status).toBe(200);
  const privateSearch=await owner.get('/api/student-command-center/search?q=Student-entered%20scholarship%20note');expect(privateSearch.status).toBe(200);expect(privateSearch.body.results).toEqual(expect.arrayContaining([expect.objectContaining({id:personalScholarshipId,type:'scholarship'})]));
  const overview=await owner.get('/api/student-command-center/overview');expect(overview.status).toBe(200);expect(overview.body.summary).toMatchObject({personal_total:1,personal_scholarships:1,pathways_total:1});expect(overview.body.summary.milestones_total).toBeGreaterThan(0);expect(overview.body.summary.upcoming_deadlines).toBeGreaterThanOrEqual(1);expect(overview.body.recentOpportunities[0].id).toBe(personalScholarshipId);
  const pathwayDashboard=await owner.get('/api/study-pathways/dashboard');expect(pathwayDashboard.status).toBe(200);
  const archivedCreate=await mutate(owner,'/api/study-pathways',{title:'Archived pathway excluded from progress'});expect(archivedCreate.status,JSON.stringify(archivedCreate.body)).toBe(201);const archivedId=archivedCreate.body.pathway.id;
  expect((await owner.patch(`/api/study-pathways/${archivedId}`).set('x-csrf-token',await csrf(owner)).send({status:'archived'})).status).toBe(200);
  const archivedDetail=await owner.get(`/api/study-pathways/${archivedId}`);expect(archivedDetail.status).toBe(200);
  const archivedMilestones=archivedDetail.body.milestones as Array<{id:string}>;
  const completedArchived=await owner.patch(`/api/study-pathways/${archivedId}/milestones/${archivedMilestones[0].id}`).set('x-csrf-token',await csrf(owner)).send({status:'completed'});expect(completedArchived.status,JSON.stringify(completedArchived.body)).toBe(200);
  const upcomingArchived=await owner.patch(`/api/study-pathways/${archivedId}/milestones/${archivedMilestones[1].id}`).set('x-csrf-token',await csrf(owner)).send({dueDate:new Date(Date.now()+10*86_400_000).toISOString().slice(0,10)});expect(upcomingArchived.status,JSON.stringify(upcomingArchived.body)).toBe(200);
  const overviewAfterArchive=await owner.get('/api/student-command-center/overview');expect(overviewAfterArchive.status).toBe(200);expect(overviewAfterArchive.body.summary.milestones_total).toBe(overview.body.summary.milestones_total);expect(overviewAfterArchive.body.summary.milestones_completed).toBe(overview.body.summary.milestones_completed);expect(overviewAfterArchive.body.summary.upcoming_deadlines).toBe(overview.body.summary.upcoming_deadlines);
  const pathwayDashboardAfterArchive=await owner.get('/api/study-pathways/dashboard');expect(pathwayDashboardAfterArchive.status).toBe(200);expect(pathwayDashboardAfterArchive.body.summary.milestones_total).toBe(pathwayDashboard.body.summary.milestones_total);expect(pathwayDashboardAfterArchive.body.summary.milestones_completed).toBe(pathwayDashboard.body.summary.milestones_completed);expect(pathwayDashboardAfterArchive.body.summary.upcoming_milestones).toBe(pathwayDashboard.body.summary.upcoming_milestones);
  const archived=await owner.delete(`/api/tasks/${taskId}`).set('x-csrf-token',await csrf(owner));expect(archived.status).toBe(204);expect((await owner.get(`/api/tasks/${taskId}/history`)).body.events.map((event:{event_type:string})=>event.event_type)).toContain('task.archived');
  await expect(pool.query('UPDATE application_task_events SET event_type=event_type WHERE user_id=$1',[ownerId])).rejects.toThrow(/append-only/i);
 });

 it('keeps weekly suggestions local-only and unsaved when a hosted provider is selected',async()=>{
  const prior=process.env.AI_PROVIDER;process.env.AI_PROVIDER='openai';
  try{const response=await mutate(owner,'/api/student-command-center/weekly-plan',{focus:'organize this week'});expect(response.status).toBe(503);expect(response.body.error?.code).toBe('STUDENT_WEEKLY_PLAN_LOCAL_AI_REQUIRED');}
  finally{if(prior===undefined)delete process.env.AI_PROVIDER;else process.env.AI_PROVIDER=prior;}
 });
});
