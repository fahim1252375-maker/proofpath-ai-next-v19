import 'dotenv/config';
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();const email=`delete-evidence-${Date.now()}@proofpath.invalid`;const password='Disposable-deletion-evidence-Password-84';const agent=request.agent(app);let id='';let csrf='';
beforeAll(async()=>{const token=(await agent.get('/api/auth/csrf')).body.csrfToken as string;const created=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email,password,termsAccepted:true});expect(created.status).toBe(201);id=created.body.user.id;csrf=(await agent.get('/api/auth/csrf')).body.csrfToken as string;});
afterAll(async()=>{if(id)await pool.query('DELETE FROM users WHERE id=$1',[id]);await closeDatabase();});
describe('account deletion evidence',()=>{
  it('keeps a non-reversible deletion receipt after account cascade',async()=>{
    const response=await agent.delete('/api/account').set('x-csrf-token',csrf).send({confirmEmail:email});expect(response.status).toBe(204);
    const hash=createHash('sha256').update(id).digest('hex');
    const evidence=await pool.query('SELECT subject_type,subject_id_hash,scope,evidence,actor_id FROM data_deletion_evidence WHERE subject_id_hash=$1',[hash]);
    expect(evidence.rows[0]).toMatchObject({subject_type:'user',subject_id_hash:hash,scope:'self_service_account',actor_id:null});
    expect(evidence.rows[0].evidence).toMatchObject({method:'user_requested',cascaded:true});
  });
});
