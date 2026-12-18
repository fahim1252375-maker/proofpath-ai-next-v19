import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();
const prefix=`application-center-${Date.now()}`;
const password='Application-center-local-test-password-44';
const student=request.agent(app);const other=request.agent(app);
let csrf='';let otherCsrf='';let userId='';let otherUserId='';let universityId='';let programId='';let scholarshipId='';let pathwayId='';let applicationId='';
const csrfFor=async(agent:typeof student)=>{const response=await agent.get('/api/auth/csrf');expect(response.status).toBe(200);return response.body.csrfToken as string};

beforeAll(async()=>{
  csrf=await csrfFor(student);const registered=await student.post('/api/auth/register').set('x-csrf-token',csrf).send({email:`${prefix}@proofpath.invalid`,password,termsAccepted:true});expect(registered.status).toBe(201);userId=registered.body.user.id;
  otherCsrf=await csrfFor(other);const second=await other.post('/api/auth/register').set('x-csrf-token',otherCsrf).send({email:`${prefix}-other@proofpath.invalid`,password,termsAccepted:true});expect(second.status).toBe(201);otherUserId=second.body.user.id;
  const university=await pool.query("INSERT INTO universities(official_name,country_code,city,created_by) VALUES($1,'GB','Bristol',$2) RETURNING id",[`PP TEST ${prefix}`,userId]);universityId=university.rows[0].id;
  const universitySource=(await pool.query("INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification,reviewed_by) VALUES($1,'https://fixture.invalid/university','Synthetic isolated test fixture; not an institutional source','Synthetic test data','official','officially_verified',now(),'permitted',$2) RETURNING id",[universityId,userId])).rows[0].id;
  for(const [field,value] of [['official_name',`PP TEST ${prefix}`],['country_code','GB'],['recognition_status','test fixture only']])await pool.query("INSERT INTO education_field_evidence(university_id,field_name,field_value,source_id,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())",[universityId,field,value,universitySource]);
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1",[universityId]);
  const program=await pool.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,created_by) VALUES($1,'PP TEST Research Programme','Master','Education',$2) RETURNING id",[universityId,userId]);programId=program.rows[0].id;
  const programSource=(await pool.query("INSERT INTO university_sources(program_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification,reviewed_by) VALUES($1,'https://fixture.invalid/programme','Synthetic isolated test fixture; not an institutional source','Synthetic test data','official','officially_verified',now(),'permitted',$2) RETURNING id",[programId,userId])).rows[0].id;
  for(const [field,value] of [['official_title','PP TEST Research Programme'],['degree_level','Master'],['requirements','test fixture only'],['application_url','https://fixture.invalid/apply'],['applicant_country_eligibility','test fixture only']])await pool.query("INSERT INTO education_field_evidence(program_id,field_name,field_value,source_id,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())",[programId,field,value,programSource]);
  await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1",[programId]);
  const scholarship=await pool.query("INSERT INTO scholarships(title,organization,country_code,degree_level,entry_year,created_by) VALUES('PP TEST Award','PP Test Provider','GB','Master',2027,$1) RETURNING id",[userId]);scholarshipId=scholarship.rows[0].id;
  const scholarshipSource=(await pool.query("INSERT INTO scholarship_sources(scholarship_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification,reviewed_by) VALUES($1,'https://fixture.invalid/award','Synthetic isolated test fixture; not a provider source','Synthetic test data','official','officially_verified',now(),'permitted',$2) RETURNING id",[scholarshipId,userId])).rows[0].id;
  for(const [field,value] of [['title','PP TEST Award'],['country_code','GB'],['degree_level','Master'],['funding','test fixture only'],['application_url','https://fixture.invalid/award/apply'],['deadline','2027-12-31'],['applicant_country_eligibility','test fixture only']])await pool.query("INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2027,'officially_verified',now())",[scholarshipId,scholarshipSource,field,value]);
  await pool.query("UPDATE scholarships SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1",[scholarshipId]);
  pathwayId=(await pool.query("INSERT INTO study_pathways(user_id,title,status) VALUES($1,'PP TEST Pathway','active') RETURNING id",[userId])).rows[0].id;
  await pool.query('INSERT INTO student_university_shortlist(user_id,university_id) VALUES($1,$2)',[userId,universityId]);
  await pool.query('INSERT INTO student_program_shortlist(user_id,program_id) VALUES($1,$2)',[userId,programId]);
  await pool.query('INSERT INTO student_scholarship_shortlist(user_id,scholarship_id) VALUES($1,$2)',[userId,scholarshipId]);
  csrf=await csrfFor(student);otherCsrf=await csrfFor(other);
});

afterAll(async()=>{
  if(userId)await pool.query('DELETE FROM users WHERE id=$1',[userId]);
  if(otherUserId)await pool.query('DELETE FROM users WHERE id=$1',[otherUserId]);
  if(scholarshipId)await pool.query('DELETE FROM scholarships WHERE id=$1',[scholarshipId]);
  if(universityId)await pool.query('DELETE FROM universities WHERE id=$1',[universityId]);
  await closeDatabase();
});

describe('student Application Command Center',()=>{
  it('creates account-scoped catalogue applications, manages tasks and private document links, and archives safely',async()=>{
    expect((await request(app).get('/api/applications')).status).toBe(401);
    expect((await student.get('/api/applications/options')).body.universities).toEqual(expect.arrayContaining([expect.objectContaining({id:universityId})]));
    const programs=await student.get(`/api/applications/options?universityId=${universityId}`);expect(programs.status).toBe(200);expect(programs.body.programmes).toEqual([expect.objectContaining({id:programId,university_id:universityId})]);
    const created=await student.post('/api/applications').set('x-csrf-token',csrf).send({universityId,academicProgramId:programId,scholarshipId,pathwayId,intake:'Autumn 2027',applicationDeadline:'2027-01-20',notes:'Private application notes'});
    expect(created.status,JSON.stringify(created.body)).toBe(201);applicationId=created.body.application.id;
    expect((await student.get(`/api/applications/${applicationId}`)).body.application).toMatchObject({university_id:universityId,academic_program_id:programId,scholarship_id:scholarshipId,pathway_id:pathwayId,status:'interested'});
    expect((await student.post('/api/applications').set('x-csrf-token',csrf).send({universityId,academicProgramId:programId,intake:'Autumn 2027'})).status).toBe(409);
    expect((await other.get(`/api/applications/${applicationId}`)).status).toBe(404);
    expect((await other.patch(`/api/applications/${applicationId}`).set('x-csrf-token',otherCsrf).send({notes:'not mine'})).status).toBe(404);
    const listed=await student.get(`/api/applications?q=${encodeURIComponent('PP TEST')}&country=GB&intake=Autumn%202027&page=1&pageSize=1&sort=deadline`);
    expect(listed.status).toBe(200);expect(listed.body.applications).toHaveLength(1);expect(listed.body.pagination).toMatchObject({page:1,pageSize:1,total:1});
    const update=await student.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({notes:'Updated private notes',intake:'Spring 2028'});expect(update.status).toBe(200);
    const task=await student.post(`/api/applications/${applicationId}/tasks`).set('x-csrf-token',csrf).send({title:'Request transcript',description:'Ask my school office for a current copy.',dueAt:new Date(Date.now()-3600_000).toISOString(),priority:'high'});expect(task.status,JSON.stringify(task.body)).toBe(201);const taskId=task.body.task.id;
    expect((await other.patch(`/api/applications/${applicationId}/tasks/${taskId}`).set('x-csrf-token',otherCsrf).send({completed:true})).status).toBe(404);
    expect((await student.get('/api/applications/overview')).body.metrics.overdue_tasks).toBe(1);
    const taskUpdate=await student.patch(`/api/applications/${applicationId}/tasks/${taskId}`).set('x-csrf-token',csrf).send({title:'Request updated transcript',completed:true,priority:'normal'});expect(taskUpdate.status).toBe(200);expect(taskUpdate.body.task).toMatchObject({title:'Request updated transcript',priority:'normal',description:'Ask my school office for a current copy.'});
    expect((await student.get('/api/applications/overview')).body.metrics.overdue_tasks).toBe(0);
    const removeTask=await student.delete(`/api/applications/${applicationId}/tasks/${taskId}`).set('x-csrf-token',csrf);expect(removeTask.status).toBe(204);
    const upload=(fileName:string,content:string)=>student.post('/api/documents').set('x-csrf-token',csrf).send({fileName,category:'transcript',mimeType:'text/plain',contentBase64:Buffer.from(content).toString('base64')});
    const first=await upload('transcript-original.txt','original private transcript');const second=await upload('transcript-replacement.txt','replacement private transcript');expect(first.status).toBe(201);expect(second.status).toBe(201);
    expect((await student.post(`/api/applications/${applicationId}/documents`).set('x-csrf-token',csrf).send({documentId:first.body.document.id,required:true})).status).toBe(201);
    const replace=await student.post(`/api/applications/${applicationId}/documents/replace`).set('x-csrf-token',csrf).send({previousDocumentId:first.body.document.id,documentId:second.body.document.id,required:true});expect(replace.status).toBe(201);
    const detail=await student.get(`/api/applications/${applicationId}`);expect(detail.body.documents.map((item:{id:string})=>item.id)).toEqual([second.body.document.id]);expect(detail.body.events.map((event:{event_type:string})=>event.event_type)).toContain('application.document_replaced');
    expect((await student.get(`/api/documents/${first.body.document.id}`)).status).toBe(200);expect((await student.get(`/api/documents/${second.body.document.id}`)).status).toBe(200);
    const beforeAI=detail.body.tasks.length;const priorProvider=process.env.AI_PROVIDER;process.env.AI_PROVIDER='openai';try{const ai=await student.post(`/api/applications/${applicationId}/ai-suggestions`).set('x-csrf-token',csrf).send({goal:'Help organize my preparation'});expect(ai.status).toBe(503);expect(ai.body.error.code).toBe('AI_LOCAL_PROVIDER_REQUIRED')}finally{if(priorProvider===undefined)delete process.env.AI_PROVIDER;else process.env.AI_PROVIDER=priorProvider}
    expect((await student.get(`/api/applications/${applicationId}`)).body.tasks).toHaveLength(beforeAI);
    const archived=await student.post(`/api/applications/${applicationId}/archive`).set('x-csrf-token',csrf).send({});expect(archived.status).toBe(200);expect((await student.get('/api/applications?archived=true')).body.applications).toHaveLength(1);expect((await student.get('/api/applications')).body.applications).toHaveLength(0);
    const restored=await student.post(`/api/applications/${applicationId}/unarchive`).set('x-csrf-token',csrf).send({});expect(restored.status).toBe(200);expect((await student.get('/api/applications')).body.applications).toHaveLength(1);
    expect((await student.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({status:'researching'})).status).toBe(200);
    const pathwayDraft=await student.post('/api/applications').set('x-csrf-token',csrf).send({pathwayId,notes:'Unassigned draft'});expect(pathwayDraft.status,JSON.stringify(pathwayDraft.body)).toBe(201);
    expect((await student.get(`/api/applications?pathwayId=${pathwayId}`)).body.applications).toHaveLength(2);
    expect((await student.delete(`/api/applications/${pathwayDraft.body.application.id}`).set('x-csrf-token',csrf)).status).toBe(204);
    expect((await student.get(`/api/applications/${pathwayDraft.body.application.id}`)).status).toBe(404);
    const deletedDraft=await student.delete(`/api/applications/${applicationId}`).set('x-csrf-token',csrf);expect(deletedDraft.status).toBe(400);expect(deletedDraft.body.error.message).toMatch(/only draft/i);
  });
});
