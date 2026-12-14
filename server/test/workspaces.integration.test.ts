import 'dotenv/config';
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app = createApp();
const stamp = Date.now();
const ownerEmail = `workspace-owner-${stamp}@proofpath.invalid`;
const managerEmail = `workspace-manager-${stamp}@proofpath.invalid`;
const studentEmail = `workspace-student-${stamp}@proofpath.invalid`;
const counsellorEmail = `workspace-counsellor-${stamp}@proofpath.invalid`;
const analystEmail = `workspace-analyst-${stamp}@proofpath.invalid`;
const password = 'Disposable-workspace-test-Password-74';
const owner = request.agent(app);
const manager = request.agent(app);
const student = request.agent(app);
const counsellor = request.agent(app);
const analyst = request.agent(app);
let workspaceId = '';
let institutionId = '';
let studentId = '';
let studentConsentNotice: { version: string; sha256: string };

async function csrf(agent: typeof owner) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return response.body.csrfToken as string;
}
async function withCsrf<T>(agent: typeof owner, action: (token: string) => Promise<T>): Promise<T> {
  const token = await csrf(agent);
  return action(token);
}
async function register(agent: typeof owner, email: string) {
  const response = await withCsrf(agent, token => agent.post('/api/auth/register').set('x-csrf-token', token).send({ email, password, termsAccepted: true }));
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body.user.id as string;
}
async function issueInvite(role: 'manager' | 'counsellor' | 'analyst' | 'student', email: string) {
  const response = await withCsrf(owner, token => owner.post(`/api/workspaces/${workspaceId}/invitations`).set('x-csrf-token', token).send({ email, role }));
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  expect(response.body.delivery).toEqual({ emailSent: false, manualShareRequired: true });
  return response.body as { invitation: { id: string }; inviteToken: string };
}
async function accept(agent: typeof student, invitation: { invitation: { id: string }; inviteToken: string }) {
  return withCsrf(agent, token => agent.post(`/api/workspaces/${workspaceId}/invitations/${invitation.invitation.id}/accept`)
    .set('x-csrf-token', token).send({ token: invitation.inviteToken }));
}

beforeAll(async () => {
  await pool.query('SELECT 1');
  await register(owner, ownerEmail);
  await register(manager, managerEmail);
  studentId = await register(student, studentEmail);
  await register(counsellor, counsellorEmail);
  await register(analyst, analystEmail);
});

afterAll(async () => {
  if (workspaceId || institutionId) await pool.query('DELETE FROM customer_workspaces WHERE id=ANY($1::uuid[])', [[workspaceId, institutionId].filter(Boolean)]);
  await pool.query('DELETE FROM users WHERE email=ANY($1::text[])', [[ownerEmail, managerEmail, studentEmail, counsellorEmail, analystEmail]]);
  await closeDatabase();
});

describe('agency/institution workspaces and scoped student consent', () => {
  it('keeps membership separate from scoped data sharing and protects the invitation flow', async () => {
    expect((await request(app).get('/api/workspaces')).status).toBe(401);
    const created = await withCsrf(owner, token => owner.post('/api/workspaces').set('x-csrf-token', token).send({ name: `Synthetic Agency ${stamp}`, type: 'agency' }));
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    workspaceId = created.body.workspace.id;
    expect(created.body.organizationVerified).toBe(false);

    const managerInvite = await issueInvite('manager', managerEmail);
    expect((await accept(manager, managerInvite)).status).toBe(200);

    const studentInvite = await issueInvite('student', studentEmail);
    const stored = await pool.query('SELECT token_sha256 FROM workspace_invitations WHERE id=$1', [studentInvite.invitation.id]);
    expect(stored.rows[0].token_sha256.trim()).toBe(createHash('sha256').update(studentInvite.inviteToken).digest('hex'));
    expect(stored.rows[0].token_sha256).not.toContain(studentInvite.inviteToken);
    expect((await accept(counsellor, studentInvite)).status).toBe(403);
    const joinedStudent = await accept(student, studentInvite);
    expect(joinedStudent.status, JSON.stringify(joinedStudent.body)).toBe(200);
    expect(joinedStudent.body.membershipRole).toBe('student');
    expect((await accept(student, studentInvite)).body.accepted).toBe(true);
    const initialNotice = await student.get(`/api/workspaces/${workspaceId}/student/consent/notice`);
    expect(initialNotice.status).toBe(200);
    const ageBlocked = await withCsrf(student, token => student.post(`/api/workspaces/${workspaceId}/student/consent`).set('x-csrf-token', token).send({
      action: 'grant', scopes: ['profile_summary'], noticeVersion: initialNotice.body.version, noticeSha256: initialNotice.body.sha256,
    }));
    expect(ageBlocked.status).toBe(403);
    expect((await owner.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`)).status).toBe(403);

    const counsellorInvite = await issueInvite('counsellor', counsellorEmail);
    expect((await accept(counsellor, counsellorInvite)).status).toBe(200);
    const analystInvite = await issueInvite('analyst', analystEmail);
    expect((await accept(analyst, analystInvite)).status).toBe(200);

    await pool.query("UPDATE users SET age_band='18_plus' WHERE id=$1", [studentId]);
    await pool.query("UPDATE student_profiles SET display_name='Synthetic Consented Student',country_code='BD',education_level='Undergraduate' WHERE user_id=$1", [studentId]);
    await pool.query("INSERT INTO application_tasks(user_id,title,due_at) VALUES($1,'Synthetic consented task','2000-01-20')", [studentId]);
    studentConsentNotice = { version: initialNotice.body.version, sha256: initialNotice.body.sha256 };
    const grant = await withCsrf(student, token => student.post(`/api/workspaces/${workspaceId}/student/consent`).set('x-csrf-token', token).send({
      action: 'grant', scopes: ['profile_summary', 'tasks'], noticeVersion: initialNotice.body.version, noticeSha256: initialNotice.body.sha256,
    }));
    expect(grant.status, JSON.stringify(grant.body)).toBe(201);
    expect(grant.body.consent.active).toBe(true);

    const ownerView = await owner.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`);
    expect(ownerView.status, JSON.stringify(ownerView.body)).toBe(200);
    expect(ownerView.body.summary.profile.displayName).toBe('Synthetic Consented Student');
    expect(ownerView.body.summary.tasks).toHaveLength(1);
    expect(ownerView.body.summary).not.toHaveProperty('documents');
    expect(ownerView.body.summary).not.toHaveProperty('conversations');
    expect((await analyst.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`)).status).toBe(403);
    expect((await counsellor.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`)).status).toBe(404);
    expect((await counsellor.get(`/api/workspaces/${workspaceId}/counsellor/students`)).body.students).toEqual([]);
    expect((await analyst.get(`/api/workspaces/${workspaceId}/counsellor/students`)).status).toBe(403);
    const counsellorId = (await pool.query('SELECT id FROM users WHERE email=$1', [counsellorEmail])).rows[0].id;
    const assigned = await withCsrf(owner, token => owner.put(`/api/workspaces/${workspaceId}/students/${studentId}/assignment`)
      .set('x-csrf-token', token).send({ counsellorUserId: counsellorId }));
    expect(assigned.status, JSON.stringify(assigned.body)).toBe(200);
    const counsellorView = await counsellor.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`);
    expect(counsellorView.status).toBe(200);
    const caseload = await counsellor.get(`/api/workspaces/${workspaceId}/counsellor/students`);
    expect(caseload.status).toBe(200);
    expect(caseload.body.students).toHaveLength(1);
    expect(caseload.body.students[0]).toMatchObject({
      student_user_id: studentId,
      display_name: 'Synthetic Consented Student',
      country_code: 'BD',
      open_task_count: 1,
      application_count: null,
      document_count: null,
    });
    const overview = await owner.get(`/api/workspaces/${workspaceId}/agency/overview`);
    expect(overview.status, JSON.stringify(overview.body)).toBe(200);
    expect(overview.body.overview).toMatchObject({ consented_student_count: 1, assigned_student_count: 1, unassigned_student_count: 0, shared_application_count: 0, shared_open_task_count: 1, shared_overdue_task_count: 1, shared_tasks_due_30_days: 0 });
    expect(overview.body).toHaveProperty('basis', 'Current active student memberships and current explicit sharing consent only.');
    expect(overview.body.overview).not.toHaveProperty('student_user_id');
    expect((await manager.get(`/api/workspaces/${workspaceId}/agency/overview`)).status).toBe(200);
    expect((await analyst.get(`/api/workspaces/${workspaceId}/agency/overview`)).status).toBe(403);
    expect((await counsellor.get(`/api/workspaces/${workspaceId}/agency/overview`)).status).toBe(403);
    expect((await student.get(`/api/workspaces/${workspaceId}/agency/overview`)).status).toBe(403);
    expect((await owner.get(`/api/workspaces/${workspaceId}/members`)).body.members.find((m: { user_id: string }) => m.user_id === studentId).counsellor_user_id).toBeTruthy();

    const removed = await withCsrf(owner, token => owner.delete(`/api/workspaces/${workspaceId}/members/${studentId}`).set('x-csrf-token', token));
    expect(removed.status).toBe(204);
    expect((await student.get(`/api/workspaces/${workspaceId}/student/consent`)).status).toBe(404);
    const reInvite = await issueInvite('student', studentEmail);
    expect((await accept(student, reInvite)).status).toBe(200);
    expect((await student.get(`/api/workspaces/${workspaceId}/student/consent`)).body.consent).toMatchObject({ active: false, scopes: [] });
    expect((await owner.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`)).status).toBe(403);
    const reGrant = await withCsrf(student, token => student.post(`/api/workspaces/${workspaceId}/student/consent`).set('x-csrf-token', token).send({
      action: 'grant', scopes: ['profile_summary', 'tasks'], noticeVersion: studentConsentNotice.version, noticeSha256: studentConsentNotice.sha256,
    }));
    expect(reGrant.status).toBe(201);
    const reassigned = await withCsrf(owner, token => owner.put(`/api/workspaces/${workspaceId}/students/${studentId}/assignment`).set('x-csrf-token', token).send({ counsellorUserId: counsellorId }));
    expect(reassigned.status).toBe(200);
    expect((await owner.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`)).status).toBe(200);
    expect((await counsellor.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`)).status).toBe(200);

    const withdrew = await withCsrf(student, token => student.post(`/api/workspaces/${workspaceId}/student/consent`).set('x-csrf-token', token).send({ action: 'withdraw' }));
    expect(withdrew.status, JSON.stringify(withdrew.body)).toBe(201);
    expect(withdrew.body.consent.active).toBe(false);
    expect((await owner.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`)).status).toBe(403);
    expect((await counsellor.get(`/api/workspaces/${workspaceId}/students/${studentId}/summary`)).status).toBe(403);
    expect((await counsellor.get(`/api/workspaces/${workspaceId}/counsellor/students`)).body.students).toEqual([]);
    const withdrawnOverview = await owner.get(`/api/workspaces/${workspaceId}/agency/overview`);
    expect(withdrawnOverview.body.overview).toMatchObject({ consented_student_count: 0, assigned_student_count: 0, unassigned_student_count: 0, shared_application_count: 0, shared_open_task_count: 0, shared_overdue_task_count: 0, shared_tasks_due_30_days: 0 });
    const ledger = await pool.query('SELECT id,action,sequence_no,membership_id,notice_version,notice_sha256,supersedes_consent_id FROM workspace_student_consent_ledger WHERE workspace_id=$1 AND student_user_id=$2 ORDER BY sequence_no', [workspaceId, studentId]);
    expect(ledger.rows.map(row => row.action)).toEqual(['grant', 'grant', 'withdraw']);
    expect(ledger.rows[0].membership_id).not.toBe(ledger.rows[1].membership_id);
    expect(ledger.rows[2].supersedes_consent_id).toBe(ledger.rows[1].id);
    expect(ledger.rows[0]).toMatchObject({ notice_version: studentConsentNotice.version, notice_sha256: studentConsentNotice.sha256 });
    await expect(pool.query('UPDATE workspace_student_consent_ledger SET action=\'grant\' WHERE workspace_id=$1 AND student_user_id=$2', [workspaceId, studentId])).rejects.toThrow(/append-only/);
  });

  it('denies individual-data access in institution workspaces and closes on last-owner account deletion', async () => {
    const created = await withCsrf(owner, token => owner.post('/api/workspaces').set('x-csrf-token', token).send({ name: `Synthetic Institution ${stamp}`, type: 'institution' }));
    expect(created.status).toBe(201);
    institutionId = created.body.workspace.id;
    expect((await owner.get(`/api/workspaces/${institutionId}/students/${studentId}/summary`)).status).toBe(403);
    expect((await student.get(`/api/workspaces/${institutionId}/student/consent/notice`)).status).toBe(404);
    expect((await owner.get(`/api/workspaces/${institutionId}/student/consent/notice`)).status).toBe(403);
    expect((await owner.get(`/api/workspaces/${institutionId}/agency/overview`)).status).toBe(403);
    expect((await owner.get(`/api/workspaces/${workspaceId}/events`)).body.events.length).toBeGreaterThan(0);
    expect((await student.get(`/api/workspaces/${workspaceId}/events`)).status).toBe(403);
    const pendingInvite = await issueInvite('analyst', `workspace-pending-${stamp}@proofpath.invalid`);
    const ownerId = (await pool.query('SELECT id FROM users WHERE email=$1',[ownerEmail])).rows[0].id;
    const selfRemoval = await withCsrf(owner, token => owner.delete(`/api/workspaces/${workspaceId}/members/${ownerId}`).set('x-csrf-token', token));
    expect(selfRemoval.status).toBe(400);

    const deleted = await withCsrf(owner, token => owner.delete('/api/account').set('x-csrf-token', token).send({ confirmEmail: ownerEmail }));
    expect(deleted.status).toBe(204);
    const closed = await pool.query('SELECT status FROM customer_workspaces WHERE id=$1', [workspaceId]);
    expect(closed.rows[0].status).toBe('closed');
    const event = await pool.query("SELECT 1 FROM workspace_events WHERE workspace_id=$1 AND event_type='workspace.closed.last_owner_removed'", [workspaceId]);
    expect(event.rowCount).toBe(1);
    const revoked = await pool.query('SELECT status FROM workspace_invitations WHERE id=$1', [pendingInvite.invitation.id]);
    expect(revoked.rows[0].status).toBe('revoked');
    expect((await student.get(`/api/workspaces/${workspaceId}/student/consent`)).status).toBe(404);
  });
});
