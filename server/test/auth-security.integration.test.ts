import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';
import { sha256 } from '../src/lib.js';

const app=createApp();
const email=`security-${Date.now()}@proofpath.invalid`;
const password='Security-test-password-88';
const agent=request.agent(app);const second=request.agent(app);
let userId='';
async function csrf(client:any){const r=await client.get('/api/auth/csrf');expect(r.status).toBe(200);return r.body.csrfToken as string;}
beforeAll(async()=>{const token=await csrf(agent);const created=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email,password,termsAccepted:true});expect(created.status,JSON.stringify(created.body)).toBe(201);userId=created.body.user.id;});
afterAll(async()=>{await pool.query('DELETE FROM users WHERE id=$1',[userId]);await closeDatabase();});

describe('Slice 5.1 account security',()=>{
 it('verifies email with a hashed single-use token and reports provider state safely',async()=>{
  const verification='known-verification-token-123456789';
  await pool.query("INSERT INTO auth_tokens(user_id,token_hash,token_type,expires_at) VALUES($1,$2,'email_verification',now()+interval '5 minutes')",[userId,sha256(verification)]);
  const verified=await agent.get(`/api/auth/verify-email?token=${verification}`);expect(verified.status).toBe(200);expect(verified.body.verified).toBe(true);
  expect((await agent.get('/api/auth/verify-email?token='+verification)).status).toBe(400);
  const status=await agent.get('/api/auth/verification-status');expect(status.status).toBe(200);expect(status.body.verified).toBe(true);expect(status.body.provider.configured).toBe(false);
 });
 it('resets passwords once, invalidates every session, and never exposes recovery state',async()=>{
  const secondCsrf=await csrf(second);const logged=await second.post('/api/auth/login').set('x-csrf-token',secondCsrf).send({email,password});expect(logged.status).toBe(200);
  const publicAgent=request.agent(app);const publicCsrf=await csrf(publicAgent);const recovery=await publicAgent.post('/api/auth/password-recovery').set('x-csrf-token',publicCsrf).send({email});expect(recovery.status).toBe(202);expect(recovery.body.message).toMatch(/If the account exists/i);
  const reset='known-reset-token-123456789';await pool.query("INSERT INTO auth_tokens(user_id,token_hash,token_type,expires_at) VALUES($1,$2,'password_reset',now()+interval '5 minutes')",[userId,sha256(reset)]);
  const resetCsrf=await csrf(agent);const completed=await agent.post('/api/auth/password-reset').set('x-csrf-token',resetCsrf).send({token:reset,newPassword:'Security-new-password-99'});expect(completed.status).toBe(200);
  expect((await second.get('/api/auth/me')).body.user).toBeNull();expect((await agent.get('/api/auth/me')).body.user).toBeNull();
  const loginAgent=request.agent(app);const loginCsrf=await csrf(loginAgent);expect((await loginAgent.post('/api/auth/login').set('x-csrf-token',loginCsrf).send({email,password:'Security-new-password-99'})).status).toBe(200);
  expect((await loginAgent.post('/api/auth/password-reset').set('x-csrf-token',await csrf(loginAgent)).send({token:reset,newPassword:'Another-password-99'})).status).toBe(400);
 });
 it('rejects expired reset tokens',async()=>{const expired='expired-reset-token-123456789';await pool.query("INSERT INTO auth_tokens(user_id,token_hash,token_type,expires_at) VALUES($1,$2,'password_reset',now()-interval '1 minute')",[userId,sha256(expired)]);const csrfToken=await csrf(agent);const result=await agent.post('/api/auth/password-reset').set('x-csrf-token',csrfToken).send({token:expired,newPassword:'Security-new-password-99'});expect(result.status).toBe(400);});
});
