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
const otherAgent=request.agent(app);
let csrf=''; let otherCsrf=''; let userId=''; let otherUserId=''; let opportunityId=''; let documentId=''; let writingId=''; let applicationId='';
async function token(){const r=await agent.get('/api/auth/csrf');expect(r.status).toBe(200);return r.body.csrfToken as string;}
beforeAll(async()=>{csrf=await token();const created=await agent.post('/api/auth/register').set('x-csrf-token',csrf).send({email,password,termsAccepted:true});expect(created.status).toBe(201);userId=created.body.user.id;otherCsrf=(await otherAgent.get('/api/auth/csrf')).body.csrfToken;const other=await otherAgent.post('/api/auth/register').set('x-csrf-token',otherCsrf).send({email:`${prefix}-other@proofpath.invalid`,password,termsAccepted:true});expect(other.status).toBe(201);otherUserId=other.body.user.id;const opp=await pool.query("INSERT INTO opportunities(title,summary,category,country_code,status,verification_status,deadline) VALUES($1,'Slice 5 integration opportunity','Scholarship','GB','published','reviewed','2027-03-01') RETURNING id",[`SLICE5 ${prefix}`]);opportunityId=opp.rows[0].id;csrf=await token();});
afterAll(async()=>{await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[[userId,otherUserId].filter(Boolean)]);await pool.query('DELETE FROM opportunities WHERE id=$1',[opportunityId]);await closeDatabase();});

describe('Slice 5 student application and document OS',()=>{
 it('keeps document uploads within their own payload limit and verifies private ownership',async()=>{
  const mismatched=await agent.post('/api/documents').set('x-csrf-token',csrf).send({fileName:'not-a-png.png',category:'other',mimeType:'image/png',contentBase64:Buffer.from('plain text').toString('base64')});expect(mismatched.status).toBe(400);
  const largeText=Buffer.alloc(1_600_000,0x61).toString('base64');
  const uploaded=await agent.post('/api/documents').set('x-csrf-token',csrf).send({fileName:'large-local-fixture.txt',category:'other',mimeType:'text/plain',contentBase64:largeText});expect(uploaded.status,JSON.stringify(uploaded.body)).toBe(201);const id=uploaded.body.document.id;expect(uploaded.body.document.size_bytes).toBe(1_600_000);
  expect((await otherAgent.get(`/api/documents/${id}`)).status).toBe(404);
  expect((await agent.delete(`/api/documents/${id}`).set('x-csrf-token',csrf)).status).toBe(204);
 });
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
  for(const status of ['researching','preparing','ready_to_apply']){const updated=await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({status});expect(updated.status,JSON.stringify(updated.body)).toBe(200);expect(updated.body.application.status).toBe(status)}
  expect((await agent.get('/api/applications')).body.applications[0]).toMatchObject({can_record_submission:true});expect((await agent.get('/api/applications')).body.applications[0].allowed_statuses).not.toContain('submitted');
  const invalidTransition=await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({status:'conditional_offer'});expect(invalidTransition.status).toBe(400);expect(invalidTransition.body.error.message).toMatch(/cannot move/i);expect((await agent.get(`/api/applications/${applicationId}`)).body.application.status).toBe('ready_to_apply');
  expect((await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({status:'submitted'})).status).toBe(400);
  expect((await agent.post(`/api/applications/${applicationId}/submission-evidence`).set('x-csrf-token',csrf).send({confirmed:true,sourceTitle:'Portal confirmation',sourceUrl:'http://university.example/submitted',submittedAt:'2026-12-12'})).status).toBe(400);
  const submitted=await agent.post(`/api/applications/${applicationId}/submission-evidence`).set('x-csrf-token',csrf).send({confirmed:true,sourceTitle:'Portal confirmation',sourceUrl:'https://university.example/submitted?token=private#receipt',submittedAt:'2026-12-12'});expect(submitted.status,JSON.stringify(submitted.body)).toBe(201);expect(submitted.body.submission).toMatchObject({recorded_by:'student',submitted_at:'2026-12-12',evidence_source_url:'https://university.example/submitted',evidence_source_parameters_removed:true,independently_verified:false});expect(submitted.body.application.status).toBe('submitted');
  expect((await otherAgent.get(`/api/applications/${applicationId}`)).status).toBe(404);
  const underReview=await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({status:'under_review'});expect(underReview.status).toBe(200);expect(underReview.body.application.status).toBe('under_review');
  expect((await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({offerDetails:{tuitionAmount:15000}})).status).toBe(400);
  expect((await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({offerDetails:{livingCostAmount:12000}})).status).toBe(400);
  expect((await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({offerDetails:{sourceUrl:'https://user:secret@university.example/offer',sourceTitle:'Unsafe offer reference'}})).status).toBe(400);
  const offer=await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({status:'conditional_offer',depositStatus:'pending',depositDueDate:'2027-05-10',depositNotes:'Confirm the amount against the current offer before payment.',depositEvidenceTitle:'Student-saved deposit guidance',depositEvidenceUrl:'https://university.example/deposit?session=private#instructions',offerDetails:{tuitionAmount:15000,tuitionCurrency:'GBP',livingCostAmount:12000,livingCostCurrency:'GBP',scholarshipAmount:5000,scholarshipCurrency:'GBP',depositAmount:250,depositCurrency:'GBP',comparisonPeriod:'First academic year',acceptanceDeadline:'2027-05-01',conditions:'Subject to final certificate.',decisionNotes:'Review travel and support costs before deciding.',sourceUrl:'https://university.example/offer',sourceTitle:'Offer guidance',checkedAt:'2026-12-12'}});
  expect(offer.status,JSON.stringify(offer.body)).toBe(200);expect(offer.body.application.offer_details).toMatchObject({tuitionAmount:15000,tuitionCurrency:'GBP',livingCostAmount:12000,livingCostCurrency:'GBP',scholarshipAmount:5000,comparisonPeriod:'First academic year',decisionNotes:'Review travel and support costs before deciding.'});expect(offer.body.application).toMatchObject({deposit_status:'pending',deposit_due_date:'2027-05-10',deposit_notes:'Confirm the amount against the current offer before payment.',deposit_evidence_title:'Student-saved deposit guidance',deposit_evidence_url:'https://university.example/deposit'});
  expect((await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({depositStatus:'unsupported'})).status).toBe(400);
  expect((await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({depositStatus:'pending',depositPaidAt:'2027-05-08'})).status).toBe(400);
  expect((await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({depositStatus:'pending',depositEvidenceTitle:'Unsafe payment URL',depositEvidenceUrl:'http://university.example/payment'})).status).toBe(400);
  const reportedPaid=await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({depositStatus:'student_reported_paid',depositPaidAt:'2027-05-08'});expect(reportedPaid.status).toBe(200);expect(reportedPaid.body.application).toMatchObject({deposit_status:'student_reported_paid',deposit_paid_at:'2027-05-08'});
  expect((await agent.patch(`/api/applications/${applicationId}`).set('x-csrf-token',csrf).send({offerDetails:{tuitionAmount:1000,tuitionCurrency:'GBP',sourceUrl:'http://university.example/offer',sourceTitle:'Insecure source'}})).status).toBe(400);
  const offerComparison=await agent.get('/api/applications/offers/compare');expect(offerComparison.status).toBe(200);expect(offerComparison.body.offers).toHaveLength(1);expect(offerComparison.body.offers[0]).toMatchObject({id:applicationId,status:'conditional_offer',deposit_status:'student_reported_paid',deposit_paid_at:'2027-05-08',offer_details:{tuitionCurrency:'GBP'}});
  expect((await otherAgent.get('/api/applications/offers/compare')).body.offers).toEqual([]);
  expect((await request(app).get('/api/applications/offers/compare')).status).toBe(401);
  expect((await agent.post(`/api/applications/${applicationId}/tasks`).set('x-csrf-token',csrf).send({title:'Review final evidence'})).status).toBe(201);
  expect((await agent.post(`/api/applications/${applicationId}/documents`).set('x-csrf-token',csrf).send({documentId,required:true})).status).toBe(201);
  const detail=await agent.get(`/api/applications/${applicationId}`);expect(detail.status).toBe(200);expect(detail.body.documents).toHaveLength(1);expect(detail.body.events.length).toBeGreaterThan(0);expect(detail.body.events.map((event:{event_type:string})=>event.event_type)).toContain('application.offer_details_updated');expect(detail.body.events.map((event:{event_type:string})=>event.event_type)).toContain('application.deposit_status_changed');expect(detail.body.events.find((event:{event_type:string})=>event.event_type==='application.deposit_status_changed').metadata).toMatchObject({recorded_by:'student',independently_verified:false,deposit_status:'student_reported_paid',deposit_paid_at:'2027-05-08'});expect(detail.body.events.find((event:{event_type:string})=>event.event_type==='application.offer_details_updated').notes).not.toContain('15000');const submissionEvent=detail.body.events.find((event:{event_type:string})=>event.event_type==='application.external_submission_recorded');expect(submissionEvent.metadata).toMatchObject({evidence_source_title:'Portal confirmation',evidence_source_url:'https://university.example/submitted',independently_verified:false});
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
