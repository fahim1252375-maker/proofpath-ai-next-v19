import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();
const email=`retention-v38-${Date.now()}@proofpath.invalid`;
const password='Disposable-retention-test-Password-61';
const admin=request.agent(app);let adminId='';let studentId='';let csrf='';

beforeAll(async()=>{
  const token=(await admin.get('/api/auth/csrf')).body.csrfToken as string;
  const registered=await admin.post('/api/auth/register').set('x-csrf-token',token).send({email,password,termsAccepted:true});
  expect(registered.status).toBe(201);adminId=registered.body.user.id;
  await pool.query("UPDATE users SET role='admin' WHERE id=$1",[adminId]);
  csrf=(await admin.get('/api/auth/csrf')).body.csrfToken as string;
});
afterAll(async()=>{await pool.query('DELETE FROM data_retention_audit_events WHERE actor_id=ANY($1::uuid[])',[[adminId,studentId].filter(Boolean)]);await pool.query('DELETE FROM data_retention_policies WHERE created_by=$1',[adminId]);await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[[adminId,studentId].filter(Boolean)]);await closeDatabase();});

describe('data retention approval gates',()=>{
  it('stores draft policies disabled and reports a no-delete dry run',async()=>{
    const draft=await admin.put('/api/admin/data-retention/policies/document').set('x-csrf-token',csrf).send({dataClassification:'sensitive',retentionDays:400,legalBasisReference:'Pending counsel approval V38'});
    expect(draft.status).toBe(200);expect(draft.body.policy).toMatchObject({policy_key:'document',retention_days:400,enabled:false,approved_by:null});
    expect(draft.body.automaticDeletionEnabled).toBe(false);
    const report=await admin.get('/api/admin/data-retention/dry-run');
    expect(report.status).toBe(200);expect(report.body).toMatchObject({dryRun:true,deleted:false,limitations:expect.any(Array)});
    expect((await pool.query("SELECT event_type FROM data_retention_audit_events WHERE actor_id=$1 ORDER BY created_at",[adminId])).rows.map(row=>row.event_type)).toEqual(['policy_configured','dry_run']);
  });

  it('keeps retention controls administrator-only',async()=>{
    const student=request.agent(app);const token=(await student.get('/api/auth/csrf')).body.csrfToken as string;
    const created=await student.post('/api/auth/register').set('x-csrf-token',token).send({email:`retention-student-${Date.now()}@proofpath.invalid`,password,termsAccepted:true});studentId=created.body.user.id;
    expect((await student.get('/api/admin/data-retention/policies')).status).toBe(403);
  });
});
