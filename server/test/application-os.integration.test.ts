import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();
const prefix=`slice5-${Date.now()}`;
const email=`${prefix}@proofpath.invalid`;
const password='Slice5-local-test-password-44';
const agent=request.agent(app);
let csrf=''; let userId=''; let opportunityId=''; let documentId=''; let writingId=''; let applicationId='';
async function token(){const r=await agent.get('/api/auth/csrf');expect(r.status).toBe(200);return r.body.csrfToken as string;}
beforeAll(async()=>{csrf=await token();const created=await agent.post('/api/auth/register').set('x-csrf-token',csrf).send({email,password,termsAccepted:true});expect(created.status).toBe(201);userId=created.body.user.id;const opp=await pool.query("INSERT INTO opportunities(title,summary,category,country_code,status,verification_status,deadline) VALUES($1,'Slice 5 integration opportunity','Scholarship','GB','published','reviewed','2027-03-01') RETURNING id",[`SLICE5 ${prefix}`]);opportunityId=opp.rows[0].id;csrf=await token();});
afterAll(async()=>{await pool.query('DELETE FROM users WHERE id=$1',[userId]);await pool.query('DELETE FROM opportunities WHERE id=$1',[opportunityId]);await closeDatabase();});

describe('Slice 5 student application and document OS',()=>{
 it('keeps private documents owned, consented and manually reviewable',async()=>{
  const content=Buffer.from('Transcript fixture').toString('base64');
  const uploaded=await agent.post('/api/documents').set('x-csrf-token',csrf).send({fileName:'transcript.txt',category:'transcript',mimeType:'text/plain',contentBase64:content});
  expect(uploaded.status,JSON.stringify(uploaded.body)).toBe(201);documentId=uploaded.body.document.id;
  expect((await agent.get('/api/documents')).body.documents[0]).toMatchObject({id:documentId,category:'transcript'});
  const download=await agent.get(`/api/documents/${documentId}/download`);expect(download.status).toBe(200);expect(download.headers['content-type']).toMatch(/text\/plain/);expect(download.headers['content-disposition']).toContain('transcript.txt');
  expect((await agent.post(`/api/documents/${documentId}/extractions`).set('x-csrf-token',csrf).send({})).status).toBe(400);
  const extraction=await agent.post(`/api/documents/${documentId}/extractions`).set('x-csrf-token',csrf).send({consent:true});expect(extraction.status).toBe(201);expect(extraction.body.extraction.status).toBe('manual_required');
  const confirmed=await agent.patch(`/api/documents/${documentId}/extractions/${extraction.body.extraction.id}`).set('x-csrf-token',csrf).send({fields:{institution:'Example University'},confirm:true});expect(confirmed.status).toBe(200);expect(confirmed.body.extraction.status).toBe('confirmed');
  const revoked=await agent.post(`/api/documents/${documentId}/extractions/${extraction.body.extraction.id}/revoke`).set('x-csrf-token',csrf).send({});expect(revoked.status).toBe(200);expect(revoked.body.extraction.status).toBe('revoked');
 });
 it('supports writing drafts, deterministic review and application command center state',async()=>{
  const draft=await agent.post('/api/writing').set('x-csrf-token',csrf).send({title:'My SOP',documentType:'sop',wordLimit:10,content:'I have worked on a real project.'});expect(draft.status).toBe(201);writingId=draft.body.document.id;expect(draft.body.document.word_count).toBe(7);
  const review=await agent.post(`/api/writing/${writingId}/review`).set('x-csrf-token',csrf).send({});expect(review.status).toBe(200);expect(review.body.ai).toBe(false);
  const created=await agent.post('/api/applications').set('x-csrf-token',csrf).send({opportunityId,programmeName:'Computer Science',countryCode:'GB'});expect(created.status).toBe(201);applicationId=created.body.application.id;
  const updated=await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({status:'ready_to_apply'});expect(updated.status).toBe(200);expect(updated.body.application.status).toBe('ready_to_apply');
  expect((await agent.post(`/api/applications/${applicationId}/tasks`).set('x-csrf-token',csrf).send({title:'Review final evidence'})).status).toBe(201);
  expect((await agent.post(`/api/applications/${applicationId}/documents`).set('x-csrf-token',csrf).send({documentId,required:true})).status).toBe(201);
  const detail=await agent.get(`/api/applications/${applicationId}`);expect(detail.status).toBe(200);expect(detail.body.documents).toHaveLength(1);expect(detail.body.events.length).toBeGreaterThan(0);
  const beforeReadiness=await pool.query('SELECT count(*)::int AS count FROM readiness_assessments WHERE user_id=$1',[userId]);const readiness=await agent.get('/api/readiness');expect(readiness.status).toBe(200);expect(readiness.body.persisted).toBe(false);expect(['READY','NEEDS_ATTENTION','INCOMPLETE','NOT_ESTABLISHED']).toContain(readiness.body.readiness.status);const afterReadiness=await pool.query('SELECT count(*)::int AS count FROM readiness_assessments WHERE user_id=$1',[userId]);expect(afterReadiness.rows[0].count).toBe(beforeReadiness.rows[0].count);csrf=await token();const persisted=await agent.post('/api/readiness/assess').set('x-csrf-token',csrf).send({applicationId});expect(persisted.status).toBe(201);expect(persisted.body.persisted).toBe(true);
  const consistency=await agent.get('/api/readiness/consistency');expect(consistency.status).toBe(200);expect(consistency.body.policy).toMatch(/silently/i);
 });
 it('permanently removes a deleted document and its derived private copies in one transaction',async()=>{
  const version=await agent.post(`/api/documents/${documentId}/versions`).set('x-csrf-token',csrf).send({fileName:'transcript-v2.txt',mimeType:'text/plain',contentBase64:Buffer.from('Updated transcript fixture').toString('base64')});
  expect(version.status,JSON.stringify(version.body)).toBe(201);
  const before=await pool.query('SELECT (SELECT count(*)::int FROM student_document_versions WHERE document_id=$1) AS versions,(SELECT count(*)::int FROM document_extractions WHERE document_id=$1) AS extractions,(SELECT count(*)::int FROM application_documents WHERE document_id=$1) AS application_links',[documentId]);
  expect(before.rows[0]).toMatchObject({versions:1,extractions:1,application_links:1});
  const removed=await agent.delete(`/api/documents/${documentId}`).set('x-csrf-token',csrf);
  expect(removed.status).toBe(204);
  expect((await agent.get(`/api/documents/${documentId}`)).status).toBe(404);
  expect((await agent.get(`/api/documents/${documentId}/download`)).status).toBe(404);
  const after=await pool.query('SELECT (SELECT count(*)::int FROM student_documents WHERE id=$1) AS documents,(SELECT count(*)::int FROM student_document_versions WHERE document_id=$1) AS versions,(SELECT count(*)::int FROM document_extractions WHERE document_id=$1) AS extractions,(SELECT count(*)::int FROM application_documents WHERE document_id=$1) AS application_links,(SELECT count(*)::int FROM audit_events WHERE actor_id=$2 AND action=\'student_document.deleted\' AND target_id=$1) AS audit_events',[documentId,userId]);
  expect(after.rows[0]).toMatchObject({documents:0,versions:0,extractions:0,application_links:0,audit_events:1});
 });
});
