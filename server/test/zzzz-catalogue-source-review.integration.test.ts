import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createHash } from 'node:crypto';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';
import { hashPassword } from '../src/lib.js';

const app = createApp();
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const email = `source-review-${stamp}@proofpath.invalid`;
const password = 'Strong-local-admin-password-86';
const name = `PP_TEST source review ${stamp}`;
let admin: ReturnType<typeof request.agent>;
let student: ReturnType<typeof request.agent>;
let adminId = '';
let universityId = '';
let sourceId = '';
let csrfAdmin = '';
let csrfStudent = '';
const snapshotText = '<!doctype html><title>Source review fixture</title><p>Synthetic local integration fixture.</p>';
const snapshotSha256 = createHash('sha256').update(snapshotText).digest('hex');

async function csrf(agent: ReturnType<typeof request.agent>) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return response.body.csrfToken as string;
}

describe('authenticated source-bound catalogue review', () => {
  beforeAll(async () => {
    await pool.query('SELECT 1');
    admin = request.agent(app);
    student = request.agent(app);
    csrfAdmin = await csrf(admin);
    csrfStudent = await csrf(student);
    const passwordHash = await hashPassword(password);
    const created = await pool.query(
      "INSERT INTO users(email,password_hash,role,terms_accepted_at) VALUES($1,$2,'admin',now()) RETURNING id",
      [email, passwordHash],
    );
    adminId = String(created.rows[0].id);
    const login = await admin.post('/api/auth/login').set('x-csrf-token', csrfAdmin).send({ email, password });
    expect(login.status).toBe(200);
    csrfAdmin = await csrf(admin);
    const studentCreated = await pool.query(
      "INSERT INTO users(email,password_hash,role,terms_accepted_at) VALUES($1,$2,'student',now()) RETURNING id",
      [`student-${email}`, passwordHash],
    );
    const studentLogin = await student.post('/api/auth/login').set('x-csrf-token', csrfStudent).send({ email: `student-${email}`, password });
    expect(studentLogin.status).toBe(200);
    csrfStudent = await csrf(student);
    const institution = await pool.query(
      "INSERT INTO universities(official_name,country_code,website_url,status,verification_status,created_by) VALUES($1,'BD','https://example.invalid/fixture','in_review','unverified',$2) RETURNING id",
      [name, studentCreated.rows[0].id],
    );
    universityId = String(institution.rows[0].id);
    const source = await pool.query(
      "INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,review_notes) VALUES($1,'https://example.invalid/official-fixture','Synthetic official source fixture','Synthetic Authority','official','unverified','Synthetic test fixture only') RETURNING id",
      [universityId],
    );
    sourceId = String(source.rows[0].id);
    for (const [fieldName, fieldValue] of [
      ['official_name', name],
      ['country_code', 'BD'],
      ['website_url', 'https://example.invalid/fixture'],
    ]) {
      await pool.query(
        "INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status) VALUES($1,$2,$3,$4,'unverified')",
        [universityId, sourceId, fieldName, fieldValue],
      );
    }
  });

  it('rejects students and the legacy verification route, then persists exact snapshot and field decisions', async () => {
    expect((await student.get('/api/admin/catalogue/source-review')).status).toBe(403);
    const legacy = await admin.patch(`/api/admin/catalogue/verification/education/${sourceId}`)
      .set('x-csrf-token', csrfAdmin)
      .send({ decision: 'verified', notes: 'This legacy path must not bypass the evidence workflow.' });
    expect(legacy.status).toBe(409);

    const sourceList = await admin.get('/api/admin/catalogue/source-review');
    expect(sourceList.status).toBe(200);
    expect(sourceList.body.education.find((source: { id: string }) => source.id === sourceId).field_evidence).toHaveLength(3);
    const snapshot = {
      fileName: 'synthetic-official-source.html',
      mediaType: 'text/html',
      base64: Buffer.from(snapshotText).toString('base64'),
      sha256: snapshotSha256,
    };
    const invalid = await admin.patch(`/api/admin/catalogue/source-review/education/${sourceId}`)
      .set('x-csrf-token', csrfAdmin)
      .send({ decision: 'verified', notes: 'Synthetic source hash mismatch test.', snapshot: { ...snapshot, sha256: '0'.repeat(64) } });
    expect(invalid.status).toBe(409);
    expect((await pool.query('SELECT count(*)::int AS count FROM catalogue_source_reviews WHERE education_source_id=$1',[sourceId])).rows[0].count).toBe(0);

    const fieldDecisions = ['official_name', 'country_code', 'website_url', 'recognition_status'].map(fieldName => ({
      fieldName,
      ...(fieldName === 'recognition_status' ? {fieldValue:'Synthetic recognition listing'} : {}),
      decisionType: 'APPROVE_CLAIM',
      rationale: `Synthetic test snapshot supports the ${fieldName} fixture field.`,
    }));
    const reviewed = await admin.patch(`/api/admin/catalogue/source-review/education/${sourceId}`)
      .set('x-csrf-token', csrfAdmin)
      .send({
        decision: 'verified',
        notes: 'Synthetic integration source snapshot; no real catalogue facts are asserted.',
        nextReviewAt: '2027-12-01T12:00:00.000Z',
        snapshot,
        fieldDecisions,
      });
    expect(reviewed.status, JSON.stringify(reviewed.body)).toBe(201);
    expect(reviewed.body.review).toMatchObject({ snapshotSha256, fieldsReviewed: 4 });
    const retained = await pool.query(
      "SELECT s.sha256,encode(s.snapshot_bytes,$$base64$$) AS snapshot_base64,r.reviewed_by FROM catalogue_source_review_snapshots s JOIN catalogue_source_reviews r ON r.id=s.source_review_id WHERE r.education_source_id=$1",
      [sourceId],
    );
    expect(retained.rows).toHaveLength(1);
    expect(retained.rows[0]).toMatchObject({ sha256: snapshotSha256, reviewed_by: adminId });
    expect(Buffer.from(retained.rows[0].snapshot_base64, 'base64').toString()).toBe(snapshotText);
    const ledger = await pool.query(
      "SELECT count(*)::int AS count,bool_and(reviewer_id=$2) AS authenticated, bool_and(evidence_sha256=$3) AS exact_hash FROM reviewer_decision_ledger WHERE entity_id=$1 AND reference_type='claim'",
      [universityId, adminId, snapshotSha256],
    );
    expect(ledger.rows[0]).toEqual({ count: 4, authenticated: true, exact_hash: true });
    const gate = await admin.get(`/api/admin/catalogue-gates/universities/${universityId}`);
    expect(gate.status).toBe(200);
    expect(gate.body.evaluation.gates.VERIFIED.allowed).toBe(true);
    expect(gate.body.record.lifecycleState).toBe('CANDIDATE');
    const publicRecord = await student.get(`/api/education/universities?q=${encodeURIComponent(name)}`);
    expect(publicRecord.status).toBe(200);
    expect(publicRecord.body.universities).toHaveLength(0);
    // A changed value cannot inherit the approval for the previous value.
    await pool.query("UPDATE universities SET website_url='https://example.invalid/changed' WHERE id=$1",[universityId]);
    const stale = await admin.get(`/api/admin/catalogue-gates/universities/${universityId}`);
    expect(stale.body.evaluation.gates.VERIFIED.allowed).toBe(false);
    await pool.query("UPDATE universities SET website_url='https://example.invalid/fixture' WHERE id=$1",[universityId]);
  });

  it('requires separate decisions and adjacent transitions before publishing', async () => {
    const base = '/api/admin/catalogue-gates/universities/'+universityId;
    const post = (path:string, body:object) => admin.post(base+path).set('x-csrf-token',csrfAdmin).send(body);
    const transition = (targetState:string) => post('/transition',{targetState,requestKey:'fixture-'+targetState,rationale:'Synthetic local lifecycle test.'});
    const decision = (decisionType:string) => post('/decision',{decisionType,requestKey:'fixture-'+decisionType,rationale:'Synthetic local reviewer decision.'});
    expect((await transition('PUBLISHED')).status).toBe(409);
    for (const state of ['VERIFIED','IMPORT_READY']) {
      const response=await transition(state);
      expect(response.status,JSON.stringify(response.body)).toBe(201);
    }
    expect((await transition('APPROVED')).status).toBe(409);
    expect((await decision('APPROVE_RECORD')).status).toBe(201);
    // A newly reviewed source changes the record's evidence fingerprint even
    // when the original field claims remain valid.
    const extra=(await pool.query("INSERT INTO university_sources(university_id,url,title,source_type) VALUES($1,'https://example.invalid/extra','Synthetic extra source','official') RETURNING id",[universityId])).rows[0].id;
    const refreshed=await admin.patch('/api/admin/catalogue/source-review/education/'+extra).set('x-csrf-token',csrfAdmin)
      .send({decision:'verified',notes:'Synthetic supplemental source review.',snapshot:{fileName:'extra.html',mediaType:'text/html',base64:Buffer.from(snapshotText).toString('base64'),sha256:snapshotSha256}});
    expect(refreshed.status).toBe(201);
    for(const state of ['VERIFIED','IMPORT_READY']) {
      const r=await post('/transition',{targetState:state,requestKey:'fixture-repeat-'+state,rationale:'Synthetic renewed review.'});
      expect(r.status,JSON.stringify(r.body)).toBe(201);
    }
    expect((await transition('APPROVED')).status).toBe(409);
    const renewed=await post('/decision',{decisionType:'APPROVE_RECORD',requestKey:'fixture-renewed-approval',rationale:'Synthetic renewed approval.'});
    expect(renewed.status,JSON.stringify(renewed.body)).toBe(201);
    expect((await transition('APPROVED')).status).toBe(201);
    expect((await transition('PUBLISHED')).status).toBe(409);
    expect((await decision('AUTHORIZE_PUBLICATION')).status).toBe(201);
    expect((await decision('FINAL_VALIDATION_PASSED')).status).toBe(201);
    const published=await transition('PUBLISHED');
    expect(published.status,JSON.stringify(published.body)).toBe(201);
    expect((await transition('PUBLISHED')).body.duplicate).toBe(true);
    const visible=await student.get('/api/education/universities?q='+encodeURIComponent(name));
    expect(visible.body.universities.map((row:{id:string})=>row.id)).toContain(universityId);
    const detail=await student.get('/api/education/universities/'+universityId);
    expect(detail.status,JSON.stringify(detail.body)).toBe(200);
    expect(detail.body.evidence).toHaveLength(4);
    expect(detail.body.sources.every((s:{latest_snapshot_sha256:string})=>s.latest_snapshot_sha256===snapshotSha256)).toBe(true);
    const edit=await admin.patch('/api/admin/catalogue/source-review/education/'+sourceId).set('x-csrf-token',csrfAdmin)
      .send({decision:'unavailable',notes:'Synthetic test must not edit published evidence.'});
    expect(edit.status).toBe(409);
  });

  it('reviews programme and award facts against their own snapshots before publication', async () => {
    const year=new Date(Date.now()+90*86400000).getUTCFullYear();
    const deadline=new Date(Date.now()+90*86400000).toISOString().slice(0,10);
    const program=(await pool.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,application_url,entry_year,status,verification_status) VALUES($1,$2,'bachelor','Synthetic subject','https://example.invalid/apply',$3,'in_review','unverified') RETURNING id",[universityId,'PP_TEST programme '+stamp,year])).rows[0].id as string;
    const award=(await pool.query("INSERT INTO scholarships(title,organization,country_code,degree_level,funding_coverage,deadline,application_url,entry_year,status,verification_status) VALUES($1,'Synthetic provider','BD','undergraduate','Synthetic coverage',$2,'https://example.invalid/award-apply',$3,'in_review','unverified') RETURNING id",['PP_TEST award '+stamp,deadline,year])).rows[0].id as string;
    const programSource=(await pool.query("INSERT INTO university_sources(program_id,url,title,source_type) VALUES($1,'https://example.invalid/program','Synthetic programme source','official') RETURNING id",[program])).rows[0].id as string;
    const awardSource=(await pool.query("INSERT INTO scholarship_sources(scholarship_id,url,title,source_type) VALUES($1,'https://example.invalid/award','Synthetic award source','official') RETURNING id",[award])).rows[0].id as string;
    const snapshot={fileName:'synthetic.html',mediaType:'text/html',base64:Buffer.from(snapshotText).toString('base64'),sha256:snapshotSha256};
    async function reviewSource(group:string,id:string){
      const fields=await admin.get('/api/admin/catalogue/source-review/'+group+'/'+id+'/fields');
      expect(fields.status).toBe(200);
      const fieldDecisions=fields.body.fields.map((field:{field_name:string;input_required:boolean})=>({
        fieldName:field.field_name,decisionType:'APPROVE_CLAIM',rationale:'Synthetic source supports this fixture claim.',
        ...(field.input_required?{fieldValue:'Synthetic source statement for '+field.field_name}:{})
      }));
      const response=await admin.patch('/api/admin/catalogue/source-review/'+group+'/'+id).set('x-csrf-token',csrfAdmin)
        .send({decision:'verified',notes:'Synthetic source reviewed for local test.',snapshot,fieldDecisions});
      expect(response.status,JSON.stringify(response.body)).toBe(201);
    }
    async function factDecision(type:string,id:string,kind:'rule'|'track'|'cycle',factId:string){
      const base='/api/admin/catalogue/supporting-facts/'+type+'/'+id;
      const list=await admin.get(base);
      const fact=list.body[kind==='rule'?'rules':kind==='track'?'tracks':'cycles'].find((f:{id:string})=>f.id===factId);
      expect(fact.snapshotSha256).toBe(snapshotSha256);
      const response=await admin.post(base+'/'+kind+'/'+factId+'/review').set('x-csrf-token',csrfAdmin)
        .send({decision:'APPROVE_CLAIM',rationale:'Synthetic source supports this exact fact.',snapshotSha256:fact.snapshotSha256,factHash:fact.factHash});
      expect(response.status,JSON.stringify(response.body)).toBe(201);
    }
    async function publish(type:string,id:string){
      const base='/api/admin/catalogue-gates/'+type+'/'+id;
      const gate=await admin.get(base);
      expect(gate.body.evaluation.gates.IMPORT_READY,JSON.stringify(gate.body)).toMatchObject({allowed:true});
      for(const targetState of ['VERIFIED','IMPORT_READY','APPROVED','PUBLISHED']){
        if(targetState==='APPROVED'||targetState==='PUBLISHED'){
          const actions=targetState==='APPROVED'?['APPROVE_RECORD']:['AUTHORIZE_PUBLICATION','FINAL_VALIDATION_PASSED'];
          for(const decisionType of actions){
            const d=await admin.post(base+'/decision').set('x-csrf-token',csrfAdmin).send({decisionType,requestKey:'fixture-'+decisionType,rationale:'Synthetic local review decision.'});
            expect(d.status,JSON.stringify(d.body)).toBe(201);
          }
        }
        const r=await admin.post(base+'/transition').set('x-csrf-token',csrfAdmin).send({targetState,requestKey:'fixture-'+targetState,rationale:'Synthetic local transition.'});
        expect(r.status,JSON.stringify(r.body)).toBe(201);
      }
    }
    await reviewSource('education',programSource);
    await reviewSource('scholarship',awardSource);
    const pbase='/api/admin/catalogue/supporting-facts/programs/'+program;
    const abase='/api/admin/catalogue/supporting-facts/scholarships/'+award;
    const rule={ruleType:'citizenship',operator:'one_of',valueText:'Synthetic rule includes Bangladesh.',countries:[{countryCode:'BD',treatment:'included'}]};
    const pr=await admin.post(pbase+'/rules').set('x-csrf-token',csrfAdmin).send({...rule,sourceId:programSource});
    expect(pr.status,JSON.stringify(pr.body)).toBe(201);
    await factDecision('programs',program,'rule',pr.body.id);
    const original=(await admin.get(pbase)).body.rules.find((f:{id:string})=>f.id===pr.body.id);
    const correction={factHash:original.factHash,values:{...rule,sourceId:programSource,valueText:'Corrected synthetic Bangladesh rule.'}};
    const corrected=await admin.patch(pbase+'/rule/'+pr.body.id).set('x-csrf-token',csrfAdmin).send(correction);
    expect(corrected.status,JSON.stringify(corrected.body)).toBe(200);
    expect((await admin.patch(pbase+'/rule/'+pr.body.id).set('x-csrf-token',csrfAdmin).send(correction)).status).toBe(409);
    expect((await admin.get('/api/admin/catalogue-gates/programs/'+program)).body.evaluation.gates.VERIFIED.allowed).toBe(true);
    expect((await admin.get('/api/admin/catalogue-gates/programs/'+program)).body.evaluation.gates.IMPORT_READY.allowed).toBe(false);
    await factDecision('programs',program,'rule',pr.body.id);
    const track=await admin.post(abase+'/tracks').set('x-csrf-token',csrfAdmin).send({sourceId:awardSource,name:'Synthetic track',degreeLevel:'undergraduate'});
    expect(track.status,JSON.stringify(track.body)).toBe(201);
    const ar=await admin.post(abase+'/rules').set('x-csrf-token',csrfAdmin).send({...rule,sourceId:awardSource,trackId:track.body.id});
    expect(ar.status,JSON.stringify(ar.body)).toBe(201);
    const cycle=await admin.post(abase+'/cycles').set('x-csrf-token',csrfAdmin).send({sourceId:awardSource,trackId:track.body.id,code:'fixture-cycle',entryYear:year,status:'open',deadlineState:'published',deadlineDate:deadline,applicationUrl:'https://example.invalid/award-apply'});
    expect(cycle.status,JSON.stringify(cycle.body)).toBe(201);
    await factDecision('scholarships',award,'track',track.body.id);
    await factDecision('scholarships',award,'rule',ar.body.id);
    await factDecision('scholarships',award,'cycle',cycle.body.id);
    // Historical identities are linked by exact external key and stay blocked
    // until an authenticated reviewer resolves the proposed relationship.
    await pool.query("INSERT INTO catalogue_external_keys(source_system,external_key,program_id) VALUES($1,'ubc-cs',$2)",['synthetic-test-'+stamp,program]);
    const pGate='/api/admin/catalogue-gates/programs/'+program;
    const blocked=await admin.get(pGate);
    expect(blocked.body.evaluation.gates.VERIFIED.allowed).toBe(false);
    const issue=blocked.body.allDuplicateIssues.find((i:{issue_id:string})=>i.issue_id==='D62-001');
    const source=blocked.body.reviewSources.find((s:{id:string})=>s.id===programSource);
    const duplicateDecision={issueId:issue.issue_id,issueHash:issue.issueHash,sourceId:programSource,snapshotSha256:source.sha256,decision:'REJECT_DUPLICATE',rationale:'Synthetic fixture represents a distinct identity.'};
    expect((await student.post(pGate+'/duplicate-decision').set('x-csrf-token',csrfStudent).send(duplicateDecision)).status).toBe(403);
    expect((await admin.post(pGate+'/duplicate-decision').set('x-csrf-token',csrfAdmin).send({...duplicateDecision,issueHash:'0'.repeat(64)})).status).toBe(409);
    const resolved=await admin.post(pGate+'/duplicate-decision').set('x-csrf-token',csrfAdmin).send(duplicateDecision);
    expect(resolved.status,JSON.stringify(resolved.body)).toBe(201);
    await publish('programs',program);
    await publish('scholarships',award);
    const detail=await student.get('/api/education/programs/'+program);
    expect(detail.body.program.university_id).toBe(universityId);
    expect((await student.get('/api/scholarships/'+award)).status).toBe(200);
  });

  afterAll(async () => {
    // These append-only synthetic ledger and source snapshot rows intentionally
    // remain in the disposable test database and disappear with that database.
    await closeDatabase();
  });
});
