import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();const stamp=Date.now();const password='Disposable-admin-user-test-Password-43';
const admin=request.agent(app),student=request.agent(app);let adminId='',studentId='';
async function csrf(agent:typeof admin){const response=await agent.get('/api/auth/csrf');expect(response.status).toBe(200);const token=response.body.csrfToken as string;expect(token).toMatch(/^[A-Za-z0-9_-]{30,}$/);const header=response.headers['set-cookie'];const cookies=Array.isArray(header)?header:header?[header]:[];const cookie=cookies.find((value:string)=>value.startsWith('pp_csrf='));if(cookie)expect(decodeURIComponent(cookie.slice('pp_csrf='.length).split(';',1)[0])).toBe(token);return token}
async function register(agent:typeof admin,email:string){const token=await csrf(agent);const created=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email,password,termsAccepted:true});expect(created.status,JSON.stringify(created.body)).toBe(201);return String(created.body.user.id)}

beforeAll(async()=>{adminId=await register(admin,`admin-users-${stamp}@proofpath.invalid`);studentId=await register(student,`managed-student-${stamp}@proofpath.invalid`);await pool.query("UPDATE users SET role='admin' WHERE id=$1",[adminId]);});
afterAll(async()=>{const ids=[adminId,studentId].filter(Boolean);if(ids.length)await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[ids]);await closeDatabase()});

describe('administrator account management',()=>{
 it('restricts account listing and updates to administrators and omits password material',async()=>{
  expect((await request(app).get('/api/admin/users')).status).toBe(401);
  expect((await student.get('/api/admin/users')).status).toBe(403);
  expect((await request(app).get('/api/admin/audit')).status).toBe(401);expect((await student.get('/api/admin/audit')).status).toBe(403);
  const listed=await admin.get('/api/admin/users?q=managed-student');expect(listed.status,JSON.stringify(listed.body)).toBe(200);expect(listed.body.total).toBe(1);expect(listed.body.users[0]).toMatchObject({id:studentId,role:'student',account_status:'active'});expect(JSON.stringify(listed.body)).not.toContain('password_hash');
  expect((await admin.patch(`/api/admin/users/${studentId}`).send({accountStatus:'suspended',reason:'Suspend without CSRF token'})).status).toBe(403);
 });

 it('suspends access, revokes sessions, allows an audited reactivation and role change',async()=>{
  const suspended=await admin.patch(`/api/admin/users/${studentId}`).set('x-csrf-token',await csrf(admin)).send({accountStatus:'suspended',reason:'The account owner requested a temporary access pause.'});expect(suspended.status,JSON.stringify(suspended.body)).toBe(200);expect(suspended.body).toMatchObject({sessionsRevoked:true,user:{id:studentId,account_status:'suspended'}});
  expect((await student.get('/api/auth/me')).body.user).toBeNull();
  const blockedLogin=await student.post('/api/auth/login').set('x-csrf-token',await csrf(student)).send({email:`managed-student-${stamp}@proofpath.invalid`,password});expect(blockedLogin.status).toBe(401);
  const active=await admin.patch(`/api/admin/users/${studentId}`).set('x-csrf-token',await csrf(admin)).send({accountStatus:'active',reason:'The account owner requested restored account access.'});expect(active.status).toBe(200);expect(active.body.user.account_status).toBe('active');
  const login=await student.post('/api/auth/login').set('x-csrf-token',await csrf(student)).send({email:`managed-student-${stamp}@proofpath.invalid`,password});expect(login.status).toBe(200);
  const promoted=await admin.patch(`/api/admin/users/${studentId}`).set('x-csrf-token',await csrf(admin)).send({role:'admin',reason:'Promote this account for an approved administration duty.'});expect(promoted.status).toBe(200);expect(promoted.body.user.role).toBe('admin');expect((await student.get('/api/auth/me')).body.user).toBeNull();
  const audit=await pool.query("SELECT metadata FROM audit_events WHERE actor_id=$1 AND action='admin.account.updated' AND target_id=$2 ORDER BY created_at",[adminId,studentId]);expect(audit.rowCount).toBe(3);expect(audit.rows.map(row=>row.metadata.reason)).toEqual(expect.arrayContaining(['The account owner requested a temporary access pause.','The account owner requested restored account access.']));
  expect((await request(app).get('/api/admin/audit')).status).toBe(401);
  const history=await admin.get('/api/admin/audit?limit=100');expect(history.status).toBe(200);expect(history.headers['cache-control']).toContain('no-store');expect(history.body.events).toEqual(expect.arrayContaining([expect.objectContaining({action:'admin.account.updated',target_id:studentId})]));
 });

 it('prevents self-demotion and serializes concurrent administrator demotions',async()=>{
  const self=await admin.patch(`/api/admin/users/${adminId}`).set('x-csrf-token',await csrf(admin)).send({role:'student',reason:'Try to remove administrator access.'});expect(self.status).toBe(409);
  const login=await student.post('/api/auth/login').set('x-csrf-token',await csrf(student)).send({email:`managed-student-${stamp}@proofpath.invalid`,password});expect(login.status).toBe(200);
  const outcomes=await Promise.all([
   admin.patch(`/api/admin/users/${studentId}`).set('x-csrf-token',await csrf(admin)).send({role:'student',reason:'Administrator A relinquishes platform access.'}),
   student.patch(`/api/admin/users/${adminId}`).set('x-csrf-token',await csrf(student)).send({role:'student',reason:'Administrator B relinquishes platform access.'}),
  ]);
  expect(outcomes.some(result=>result.status===200)).toBe(true);expect(outcomes.every(result=>[200,401,403,409].includes(result.status))).toBe(true);
  const remaining=await pool.query("SELECT count(*)::int AS total FROM users WHERE role='admin' AND account_status='active'");expect(remaining.rows[0].total).toBeGreaterThanOrEqual(1);
 });
});
