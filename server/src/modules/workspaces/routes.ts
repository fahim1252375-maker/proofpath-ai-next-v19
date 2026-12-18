import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, constantEqual, forbidden, notFound, randomToken, requireUuid, sha256 } from '../../lib.js';

const router = Router();
router.use(requireAuth);

const workspaceLimit = rateLimit({ windowMs: 15 * 60_000, limit: 40, standardHeaders: true, legacyHeaders: false });
const CONSENT_NOTICE_VERSION = 'workspace-sharing-v1-2026-12-12';
const CONSENT_NOTICE = 'Your selected study-planning information will be visible to authorized managers and, when assigned, counsellors in this agency workspace. Only the scopes you choose are shared. Document contents and files, passwords, financial account details, private Copilot conversations and research-review records are never included. Workspace membership alone does not share information. You can withdraw consent at any time; access to shared fields stops immediately. This is a local product consent notice and does not replace professional legal review.';
const CONSENT_NOTICE_SHA256 = sha256(CONSENT_NOTICE);
const CONSENT_SCOPES = ['profile_summary', 'applications', 'tasks', 'document_status', 'pathfinder_progress'] as const;
type WorkspaceRole = 'owner' | 'admin' | 'manager' | 'counsellor' | 'staff' | 'analyst' | 'student';
type WorkspaceAccess = { workspaceId: string; workspaceType: 'agency' | 'institution'; role: WorkspaceRole };

async function accessTo(workspaceId: string, userId: string): Promise<WorkspaceAccess> {
  const rows = await pool.query(
    `SELECT w.id AS workspace_id,w.workspace_type,m.role
       FROM customer_workspaces w
       JOIN workspace_memberships m ON m.workspace_id=w.id
      WHERE w.id=$1 AND w.status='active' AND m.user_id=$2 AND m.status='active'`,
    [workspaceId, userId],
  );
  if (!rows.rowCount) throw notFound('Workspace not found.');
  return { workspaceId: rows.rows[0].workspace_id, workspaceType: rows.rows[0].workspace_type, role: rows.rows[0].role };
}

async function lockAccess(client: PoolClient, workspaceId: string, userId: string): Promise<WorkspaceAccess> {
  const result = await client.query<{ workspace_id: string; workspace_type: 'agency' | 'institution'; role: WorkspaceRole }>(
    `SELECT w.id AS workspace_id,w.workspace_type,m.role
       FROM customer_workspaces w
       JOIN workspace_memberships m ON m.workspace_id=w.id
      WHERE w.id=$1 AND w.status='active' AND m.user_id=$2 AND m.status='active'
      FOR UPDATE OF w,m`,
    [workspaceId, userId],
  );
  if (!result.rowCount) throw notFound('Workspace not found.');
  return { workspaceId: result.rows[0].workspace_id, workspaceType: result.rows[0].workspace_type, role: result.rows[0].role };
}

function managerOnly(access: WorkspaceAccess) {
  if (!['owner', 'admin', 'manager'].includes(access.role)) throw forbidden('Workspace owner, admin, or manager role required.');
}

function ownerOnly(access: WorkspaceAccess) {
  if (access.role !== 'owner') throw forbidden('Workspace owner role required.');
}

async function recordWorkspaceEvent(
  client: { query: (text: string, values?: unknown[]) => Promise<unknown> },
  workspaceId: string,
  actorId: string | null,
  eventType: string,
  targetType: string,
  targetId: string | null,
  metadata: Record<string, unknown> = {},
) {
  await client.query(
    'INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata) VALUES($1,$2,$3,$4,$5,$6::jsonb)',
    [workspaceId, actorId, eventType, targetType, targetId, JSON.stringify(metadata)],
  );
}

const workspaceBody = z.object({
  name: z.string().trim().min(2).max(160),
  type: z.enum(['agency', 'institution']),
});

router.get('/', asyncRoute(async (req, res) => {
  const result = await pool.query(
    `SELECT w.id,w.name,w.workspace_type AS type,w.status,w.created_at,m.role AS membership_role
       FROM customer_workspaces w
       JOIN workspace_memberships m ON m.workspace_id=w.id
      WHERE m.user_id=$1 AND m.status='active'
      ORDER BY w.created_at DESC,w.id`,
    [req.user!.id],
  );
  res.json({ workspaces: result.rows });
}));

router.post('/', workspaceLimit, requireCsrf, asyncRoute(async (req, res) => {
  const parsed = workspaceBody.safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a workspace name and choose Agency or Institution.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const workspace = await client.query(
      'INSERT INTO customer_workspaces(name,workspace_type,created_by) VALUES($1,$2,$3) RETURNING id,name,workspace_type AS type,status,created_at',
      [parsed.data.name, parsed.data.type, req.user!.id],
    );
    const id = workspace.rows[0].id as string;
    await client.query(
      "INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES($1,$2,'owner')",
      [id, req.user!.id],
    );
    await recordWorkspaceEvent(client, id, req.user!.id, 'workspace.created', 'workspace', id, { type: parsed.data.type });
    await client.query('COMMIT');
    res.status(201).json({ workspace: workspace.rows[0], membershipRole: 'owner', organizationVerified: false });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.get('/:workspaceId', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  const workspace = await pool.query(
    `SELECT w.id,w.name,w.workspace_type AS type,w.status,w.created_at,w.updated_at,
            coalesce(v.status,'not_submitted') AS identity_verification_status,
            (v.status='verified') AS organization_verified
       FROM customer_workspaces w LEFT JOIN workspace_institution_verifications v ON v.workspace_id=w.id
      WHERE w.id=$1`,
    [workspaceId],
  );
  res.json({ workspace: workspace.rows[0], membershipRole: access.role, organizationVerified: workspace.rows[0].organization_verified ?? false });
}));

router.get('/:workspaceId/members', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  managerOnly(access);
  const result = await pool.query(
    `SELECT m.user_id,m.role,m.status,m.created_at,
            lower(u.email) AS email,
            coalesce(nullif(p.display_name,''),split_part(u.email,'@',1)) AS display_name,
            a.counsellor_user_id
       FROM workspace_memberships m JOIN users u ON u.id=m.user_id
       LEFT JOIN student_profiles p ON p.user_id=m.user_id
       LEFT JOIN workspace_student_assignments a ON a.workspace_id=m.workspace_id AND a.student_user_id=m.user_id
      WHERE m.workspace_id=$1 ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 WHEN 'counsellor' THEN 2 WHEN 'analyst' THEN 3 ELSE 4 END,m.created_at`,
    [workspaceId],
  );
  res.json({ members: result.rows });
}));

router.get('/:workspaceId/events', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  managerOnly(access);
  const result = await pool.query(
    'SELECT id,event_type,target_type,target_id,metadata,created_at FROM workspace_events WHERE workspace_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100',
    [workspaceId],
  );
  res.json({ events: result.rows });
}));

router.get('/:workspaceId/invitations', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  managerOnly(access);
  const result = await pool.query(
    `SELECT id,email,membership_role AS role,status,expires_at,accepted_at,created_at
       FROM workspace_invitations WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 100`,
    [workspaceId],
  );
  res.json({ invitations: result.rows, emailDeliveryEnabled: false });
}));

router.post('/:workspaceId/invitations', workspaceLimit, requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  managerOnly(access);
  const parsed = z.object({
    email: z.string().trim().email().max(254),
    role: z.enum(['admin', 'manager', 'counsellor', 'staff', 'analyst', 'student']),
  }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a valid email address and workspace role.');
  if (['admin','manager'].includes(parsed.data.role) && access.role !== 'owner') throw forbidden('Only the workspace owner can invite an admin or manager.');
  if (['admin','staff'].includes(parsed.data.role) && access.workspaceType !== 'agency') throw badRequest('Admin and staff roles are available only for agency workspaces.');
  const email = parsed.data.email.toLowerCase();
  const inviteToken = randomToken(32);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockedAccess = await lockAccess(client, workspaceId, req.user!.id);
    managerOnly(lockedAccess);
    if (['admin','manager'].includes(parsed.data.role) && lockedAccess.role !== 'owner') throw forbidden('Only the workspace owner can invite an admin or manager.');
    const existingMember = await client.query(
      'SELECT 1 FROM workspace_memberships m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=$1 AND lower(u.email)=$2',
      [workspaceId, email],
    );
    if (existingMember.rowCount) throw Object.assign(new Error('That account already belongs to this workspace.'), { status: 409 });
    await client.query("UPDATE workspace_invitations SET status='expired' WHERE workspace_id=$1 AND status='pending' AND expires_at<=now()", [workspaceId]);
    const duplicate = await client.query("SELECT 1 FROM workspace_invitations WHERE workspace_id=$1 AND email=$2 AND status='pending'", [workspaceId, email]);
    if (duplicate.rowCount) throw Object.assign(new Error('An active invitation already exists for that email.'), { status: 409 });
    const invite = await client.query(
      `INSERT INTO workspace_invitations(workspace_id,email,membership_role,token_sha256,invited_by,expires_at)
       VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id,email,membership_role AS role,status,expires_at,created_at`,
      [workspaceId, email, parsed.data.role, sha256(inviteToken), req.user!.id, expiresAt],
    );
    if (!invite.rowCount) throw Object.assign(new Error('An active invitation already exists for that email.'), { status: 409 });
    await recordWorkspaceEvent(client, workspaceId, req.user!.id, 'workspace.member.invited', 'invitation', invite.rows[0].id, { role: parsed.data.role });
    await client.query('COMMIT');
    res.status(201).json({ invitation: invite.rows[0], inviteToken, delivery: { emailSent: false, manualShareRequired: true } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.post('/:workspaceId/invitations/:invitationId/accept', workspaceLimit, requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const invitationId = requireUuid(req.params.invitationId);
  const parsed = z.object({ token: z.string().min(32).max(128) }).safeParse(req.body);
  if (!parsed.success) throw badRequest('The invitation token is invalid or expired.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const selected = await client.query(
      `SELECT i.id,i.email,i.membership_role,i.status,i.expires_at,i.accepted_by,i.invited_by,i.token_sha256,w.status AS workspace_status
         FROM workspace_invitations i JOIN customer_workspaces w ON w.id=i.workspace_id
        WHERE i.id=$1 AND i.workspace_id=$2 FOR UPDATE OF i,w`,
      [invitationId, workspaceId],
    );
    const invite = selected.rows[0];
    if (!invite || invite.workspace_status !== 'active' || !constantEqual(String(invite.token_sha256), sha256(parsed.data.token))) throw notFound('Invitation not found.');
    if (String(invite.email).toLowerCase() !== req.user!.email.toLowerCase()) throw forbidden('Sign in with the email address this invitation was sent to.');
    if (invite.status === 'accepted' && invite.accepted_by === req.user!.id) {
      const membership = await client.query('SELECT role FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 AND status=\'active\'', [workspaceId, req.user!.id]);
      if (!membership.rowCount) throw notFound('Invitation not found.');
      await client.query('COMMIT');
      res.json({ accepted: true, membershipRole: membership.rows[0].role });
      return;
    }
    if (invite.status !== 'pending') throw notFound('Invitation not found.');
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      await client.query("UPDATE workspace_invitations SET status='expired' WHERE id=$1", [invitationId]);
      await client.query('COMMIT');
      res.status(410).json({ error: { code: 'INVITATION_EXPIRED', message: 'This invitation has expired. Ask a workspace manager for a new one.' } });
      return;
    }
    const existing = await client.query('SELECT 1 FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2', [workspaceId, req.user!.id]);
    if (existing.rowCount) throw Object.assign(new Error('This account already has workspace membership.'), { status: 409 });
    await client.query(
      'INSERT INTO workspace_memberships(workspace_id,user_id,role,invited_by) VALUES($1,$2,$3,$4)',
      [workspaceId, req.user!.id, invite.membership_role, invite.invited_by],
    );
    await client.query("UPDATE workspace_invitations SET status='accepted',accepted_by=$1,accepted_at=now() WHERE id=$2", [req.user!.id, invitationId]);
    await recordWorkspaceEvent(client, workspaceId, req.user!.id, 'workspace.member.joined', 'membership', req.user!.id, { role: invite.membership_role });
    await client.query('COMMIT');
    res.json({ accepted: true, membershipRole: invite.membership_role });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.delete('/:workspaceId/invitations/:invitationId', requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const invitationId = requireUuid(req.params.invitationId);
  const access = await accessTo(workspaceId, req.user!.id);
  managerOnly(access);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockedAccess = await lockAccess(client, workspaceId, req.user!.id);
    managerOnly(lockedAccess);
    const invite = await client.query("SELECT id,membership_role FROM workspace_invitations WHERE id=$1 AND workspace_id=$2 AND status='pending' FOR UPDATE", [invitationId, workspaceId]);
    if (!invite.rowCount) throw notFound('Pending invitation not found.');
    if (['admin','manager'].includes(invite.rows[0].membership_role) && lockedAccess.role !== 'owner') throw forbidden('Only the workspace owner can revoke an admin or manager invitation.');
    await client.query("UPDATE workspace_invitations SET status='revoked' WHERE id=$1", [invitationId]);
    await recordWorkspaceEvent(client, workspaceId, req.user!.id, 'workspace.invitation.revoked', 'invitation', invitationId);
    await client.query('COMMIT');
    res.status(204).end();
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.delete('/:workspaceId/members/:memberId', requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const memberId = requireUuid(req.params.memberId);
  const access = await accessTo(workspaceId, req.user!.id);
  managerOnly(access);
  if (memberId === req.user!.id) throw badRequest('Use a different workspace owner to remove your own membership.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockedAccess = await lockAccess(client, workspaceId, req.user!.id);
    managerOnly(lockedAccess);
    await client.query('SELECT id FROM customer_workspaces WHERE id=$1 AND status=\'active\' FOR UPDATE', [workspaceId]);
    const target = await client.query('SELECT role FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 AND status=\'active\' FOR UPDATE', [workspaceId, memberId]);
    if (!target.rowCount) throw notFound('Workspace member not found.');
    const targetRole = target.rows[0].role as WorkspaceRole;
    if (targetRole === 'owner' && lockedAccess.role !== 'owner') throw forbidden('Only the workspace owner can remove another owner.');
    if (['admin','manager'].includes(targetRole) && lockedAccess.role !== 'owner') throw forbidden('Only the workspace owner can remove an admin or manager.');
    if (targetRole === 'owner') {
      const count = await client.query("SELECT count(*)::int AS owners FROM workspace_memberships WHERE workspace_id=$1 AND role='owner' AND status='active'", [workspaceId]);
      if (count.rows[0].owners <= 1) throw badRequest('A workspace must retain at least one active owner.');
    }
    await client.query('DELETE FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2', [workspaceId, memberId]);
    await recordWorkspaceEvent(client, workspaceId, req.user!.id, 'workspace.member.removed', 'membership', memberId, { role: targetRole });
    await client.query('COMMIT');
    res.status(204).end();
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.put('/:workspaceId/students/:studentId/assignment', requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const studentId = requireUuid(req.params.studentId);
  const access = await accessTo(workspaceId, req.user!.id);
  managerOnly(access);
  if (access.workspaceType !== 'agency') throw forbidden('Individual student assignment is available only to agency workspaces.');
  const parsed = z.object({ counsellorUserId: z.string().uuid().nullable() }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Choose an active workspace counsellor or clear the assignment.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockedAccess = await lockAccess(client, workspaceId, req.user!.id);
    managerOnly(lockedAccess);
    if (lockedAccess.workspaceType !== 'agency') throw forbidden('Individual student assignment is available only to agency workspaces.');
    const student = await client.query("SELECT role FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 AND status='active' FOR UPDATE", [workspaceId, studentId]);
    if (!student.rowCount || student.rows[0].role !== 'student') throw notFound('Workspace student not found.');
    if (parsed.data.counsellorUserId) {
      const counsellor = await client.query("SELECT role FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 AND status='active' FOR UPDATE", [workspaceId, parsed.data.counsellorUserId]);
      if (!counsellor.rowCount || counsellor.rows[0].role !== 'counsellor') throw badRequest('Choose an active counsellor in this workspace.');
      await client.query(
        `INSERT INTO workspace_student_assignments(workspace_id,student_user_id,counsellor_user_id,assigned_by)
         VALUES($1,$2,$3,$4) ON CONFLICT(workspace_id,student_user_id) DO UPDATE SET counsellor_user_id=EXCLUDED.counsellor_user_id,assigned_by=EXCLUDED.assigned_by,updated_at=now()`,
        [workspaceId, studentId, parsed.data.counsellorUserId, req.user!.id],
      );
    } else {
      await client.query('DELETE FROM workspace_student_assignments WHERE workspace_id=$1 AND student_user_id=$2', [workspaceId, studentId]);
    }
    await recordWorkspaceEvent(client, workspaceId, req.user!.id, 'workspace.student.assignment_changed', 'membership', studentId, { assigned: Boolean(parsed.data.counsellorUserId) });
    await client.query('COMMIT');
    res.json({ assignment: parsed.data.counsellorUserId ? { studentUserId: studentId, counsellorUserId: parsed.data.counsellorUserId } : null });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.get('/:workspaceId/student/consent/notice', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  if (access.workspaceType !== 'agency') throw forbidden('Individual student sharing is available only for agency workspaces.');
  if (access.role !== 'student') throw forbidden('Only the student member can review this sharing notice.');
  res.json({ version: CONSENT_NOTICE_VERSION, text: CONSENT_NOTICE, sha256: CONSENT_NOTICE_SHA256, scopes: CONSENT_SCOPES });
}));

router.get('/:workspaceId/student/consent', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  if (access.workspaceType !== 'agency') throw forbidden('Individual student sharing is available only for agency workspaces.');
  if (access.role !== 'student') throw forbidden('Only the student member can view their consent state.');
  const membership = await pool.query('SELECT id FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 AND status=\'active\'', [workspaceId, req.user!.id]);
  if (!membership.rowCount) throw notFound('Workspace not found.');
  const result = await pool.query(
    'SELECT id,action,scopes,notice_version AS "noticeVersion",notice_sha256 AS "noticeSha256",created_at AS "createdAt" FROM workspace_student_consent_ledger WHERE membership_id=$1 ORDER BY sequence_no DESC LIMIT 1',
    [membership.rows[0].id],
  );
  const latest = result.rows[0] ?? null;
  res.json({ consent: latest ? { ...latest, active: latest.action === 'grant' } : { active: false, scopes: [] } });
}));

router.post('/:workspaceId/student/consent', workspaceLimit, requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  if (access.workspaceType !== 'agency') throw forbidden('Individual student sharing is available only for agency workspaces.');
  if (access.role !== 'student') throw forbidden('Only the student can grant or withdraw this consent.');
  const parsed = z.object({
    action: z.enum(['grant', 'withdraw']),
    scopes: z.array(z.enum(CONSENT_SCOPES)).min(1).max(CONSENT_SCOPES.length).optional(),
    noticeVersion: z.string().min(1).max(40).optional(),
    noticeSha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  }).superRefine((value, context) => {
    if (value.scopes && new Set(value.scopes).size !== value.scopes.length) context.addIssue({ code: 'custom', message: 'Duplicate consent scopes are not allowed.' });
  }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Choose valid information scopes and review the current sharing notice.');
  const requestedScopes = parsed.data.scopes ? [...parsed.data.scopes].sort() : undefined;
  if (parsed.data.action === 'grant') {
    if (req.user!.age_band !== '18_plus') throw forbidden('Data sharing is unavailable because this account does not have an adult age classification.');
    if (!parsed.data.scopes?.length || parsed.data.noticeVersion !== CONSENT_NOTICE_VERSION || parsed.data.noticeSha256 !== CONSENT_NOTICE_SHA256) {
      throw badRequest('Review the current data-sharing notice and select at least one information scope.');
    }
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (parsed.data.action === 'grant') {
      const age = await client.query('SELECT age_band FROM users WHERE id=$1 FOR SHARE', [req.user!.id]);
      if (age.rows[0]?.age_band !== '18_plus') throw forbidden('Data sharing is unavailable because this account does not have an adult age classification.');
    }
    const lockedAccess = await lockAccess(client, workspaceId, req.user!.id);
    if (lockedAccess.workspaceType !== 'agency') throw forbidden('Individual student sharing is available only for agency workspaces.');
    if (lockedAccess.role !== 'student') throw forbidden('Only the student can grant or withdraw this consent.');
    const membership = await client.query('SELECT id FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 AND status=\'active\' FOR UPDATE', [workspaceId, req.user!.id]);
    if (!membership.rowCount) throw notFound('Workspace not found.');
    const membershipId = membership.rows[0].id as string;
    const previous = await client.query(
      'SELECT id,action,scopes,notice_version,notice_sha256 FROM workspace_student_consent_ledger WHERE membership_id=$1 ORDER BY sequence_no DESC LIMIT 1 FOR UPDATE',
      [membershipId],
    );
    const latest = previous.rows[0] ?? null;
    const isActive = latest?.action === 'grant';
    if (parsed.data.action === 'withdraw' && !isActive) {
      await client.query('COMMIT');
      res.json({ consent: { active: false, withdrawn: false, scopes: [] } });
      return;
    }
    if (parsed.data.action === 'grant' && isActive && JSON.stringify([...latest.scopes].sort()) === JSON.stringify(requestedScopes)) {
      await client.query('COMMIT');
      res.json({ consent: { active: true, id: latest.id, scopes: latest.scopes, idempotent: true } });
      return;
    }
    const scopes = parsed.data.action === 'grant' ? requestedScopes! : latest.scopes;
    const noticeVersion = parsed.data.action === 'grant' ? parsed.data.noticeVersion! : latest.notice_version;
    const noticeHash = parsed.data.action === 'grant' ? parsed.data.noticeSha256! : latest.notice_sha256;
    const inserted = await client.query(
      `INSERT INTO workspace_student_consent_ledger(workspace_id,student_user_id,membership_id,actor_user_id,action,scopes,notice_version,notice_sha256,supersedes_consent_id)
       VALUES($1,$2,$3,$2,$4,$5,$6,$7,$8) RETURNING id,action,scopes,created_at`,
      [workspaceId, req.user!.id, membershipId, parsed.data.action, scopes, noticeVersion, noticeHash, latest?.id ?? null],
    );
    await recordWorkspaceEvent(client, workspaceId, req.user!.id, parsed.data.action === 'grant' ? 'student.consent.granted' : 'student.consent.withdrawn', 'student_consent', req.user!.id, { scopes });
    await client.query('COMMIT');
    res.status(201).json({ consent: { ...inserted.rows[0], active: parsed.data.action === 'grant' } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.get('/:workspaceId/counsellor/students', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  if (access.workspaceType !== 'agency') throw forbidden('Counsellor caseloads are available only in agency workspaces.');
  if (access.role !== 'counsellor') throw forbidden('Counsellor role required.');

  const result = await pool.query(
    `SELECT m.user_id AS student_user_id,
            CASE WHEN 'profile_summary'=ANY(consent.scopes) THEN profile.display_name END AS display_name,
            CASE WHEN 'profile_summary'=ANY(consent.scopes) THEN profile.country_code END AS country_code,
            CASE WHEN 'profile_summary'=ANY(consent.scopes) THEN profile.education_level END AS education_level,
            consent.scopes,
            assignment.updated_at AS assigned_at,
            CASE WHEN 'applications'=ANY(consent.scopes) THEN
              (SELECT count(*)::int FROM applications a WHERE a.user_id=m.user_id) END AS application_count,
            CASE WHEN 'tasks'=ANY(consent.scopes) THEN
              (SELECT count(*)::int FROM application_tasks t WHERE t.user_id=m.user_id AND t.archived_at IS NULL AND t.completed_at IS NULL) END AS open_task_count,
            CASE WHEN 'tasks'=ANY(consent.scopes) THEN
              (SELECT count(*)::int FROM application_tasks t WHERE t.user_id=m.user_id AND t.archived_at IS NULL AND t.completed_at IS NULL AND t.due_at<now()) END AS overdue_task_count,
            CASE WHEN 'tasks'=ANY(consent.scopes) THEN
              (SELECT min(t.due_at) FROM application_tasks t WHERE t.user_id=m.user_id AND t.archived_at IS NULL AND t.completed_at IS NULL AND t.due_at>=now()) END AS next_task_due_at,
            CASE WHEN 'document_status'=ANY(consent.scopes) THEN
              (SELECT count(*)::int FROM student_documents d WHERE d.user_id=m.user_id AND d.deleted_at IS NULL) END AS document_count,
            CASE WHEN 'pathfinder_progress'=ANY(consent.scopes) THEN
              (SELECT count(*)::int FROM pathfinder_milestones milestone WHERE milestone.user_id=m.user_id AND milestone.status='completed') END AS completed_milestone_count
       FROM workspace_student_assignments assignment
       JOIN workspace_memberships m ON m.workspace_id=assignment.workspace_id AND m.user_id=assignment.student_user_id
       JOIN LATERAL (
         SELECT ledger.scopes
           FROM workspace_student_consent_ledger ledger
          WHERE ledger.workspace_id=assignment.workspace_id AND ledger.student_user_id=assignment.student_user_id
            AND ledger.membership_id=m.id
          ORDER BY ledger.sequence_no DESC LIMIT 1
       ) consent ON true
       LEFT JOIN student_profiles profile ON profile.user_id=m.user_id
      WHERE assignment.workspace_id=$1 AND assignment.counsellor_user_id=$2
        AND m.role='student' AND m.status='active' AND consent.scopes IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM workspace_student_consent_ledger active
           WHERE active.membership_id=m.id AND active.sequence_no=(
             SELECT max(latest.sequence_no) FROM workspace_student_consent_ledger latest WHERE latest.membership_id=m.id
           ) AND active.action='grant'
        )
      ORDER BY next_task_due_at NULLS LAST,assignment.updated_at DESC,m.user_id
      LIMIT 100`,
    [workspaceId, req.user!.id],
  );
  res.json({ students: result.rows, limit: 100, truncated: result.rowCount === 100 });
}));

router.get('/:workspaceId/agency/overview', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await accessTo(workspaceId, req.user!.id);
  if (access.workspaceType !== 'agency') throw forbidden('Agency workload is available only in agency workspaces.');
  managerOnly(access);

  const result = await pool.query(
    `WITH active_students AS (
       SELECT m.user_id,latest.scopes,assignment.counsellor_user_id
         FROM workspace_memberships m
         JOIN LATERAL (
           SELECT ledger.action,ledger.scopes
             FROM workspace_student_consent_ledger ledger
            WHERE ledger.membership_id=m.id
            ORDER BY ledger.sequence_no DESC LIMIT 1
         ) latest ON latest.action='grant'
         LEFT JOIN workspace_student_assignments assignment
           ON assignment.workspace_id=m.workspace_id AND assignment.student_user_id=m.user_id
        WHERE m.workspace_id=$1 AND m.role='student' AND m.status='active'
     )
     SELECT
       count(*)::int AS consented_student_count,
       count(*) FILTER (WHERE counsellor_user_id IS NOT NULL)::int AS assigned_student_count,
       count(*) FILTER (WHERE counsellor_user_id IS NULL)::int AS unassigned_student_count,
       coalesce(sum((SELECT count(*)::int FROM applications a WHERE a.user_id=s.user_id)) FILTER (WHERE 'applications'=ANY(s.scopes)),0)::int AS shared_application_count,
       coalesce(sum((SELECT count(*)::int FROM application_tasks t WHERE t.user_id=s.user_id AND t.archived_at IS NULL AND t.completed_at IS NULL)) FILTER (WHERE 'tasks'=ANY(s.scopes)),0)::int AS shared_open_task_count,
       coalesce(sum((SELECT count(*)::int FROM application_tasks t WHERE t.user_id=s.user_id AND t.archived_at IS NULL AND t.completed_at IS NULL AND t.due_at<now())) FILTER (WHERE 'tasks'=ANY(s.scopes)),0)::int AS shared_overdue_task_count,
       coalesce(sum((SELECT count(*)::int FROM application_tasks t WHERE t.user_id=s.user_id AND t.archived_at IS NULL AND t.completed_at IS NULL AND t.due_at>=now() AND t.due_at<now()+interval '30 days')) FILTER (WHERE 'tasks'=ANY(s.scopes)),0)::int AS shared_tasks_due_30_days
       FROM active_students s`,
    [workspaceId],
  );
  res.json({ overview: result.rows[0], basis: 'Current active student memberships and current explicit sharing consent only.', generatedAt: new Date().toISOString() });
}));

router.get('/:workspaceId/students/:studentId/summary', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const studentId = requireUuid(req.params.studentId);
  const access = await accessTo(workspaceId, req.user!.id);
  if (access.workspaceType !== 'agency') throw forbidden('Institution workspaces do not expose individual student records.');
  const canManage = ['owner', 'manager'].includes(access.role);
  if (!canManage && access.role !== 'counsellor') throw forbidden('This workspace role cannot read individual student records.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const actor = await client.query(
      `SELECT m.role FROM customer_workspaces w JOIN workspace_memberships m ON m.workspace_id=w.id
        WHERE w.id=$1 AND w.status='active' AND m.user_id=$2 AND m.status='active'
        FOR SHARE OF w,m`,
      [workspaceId, req.user!.id],
    );
    if (!actor.rowCount || actor.rows[0].role !== access.role) throw notFound('Workspace not found.');
    if (!['owner', 'manager', 'counsellor'].includes(actor.rows[0].role)) throw forbidden('This workspace role cannot read individual student records.');
    const student = await client.query(
      "SELECT id FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 AND role='student' AND status='active' FOR SHARE",
      [workspaceId, studentId],
    );
    if (!student.rowCount) throw notFound('Workspace student not found.');
    if (actor.rows[0].role === 'counsellor') {
      const assignment = await client.query(
        'SELECT 1 FROM workspace_student_assignments WHERE workspace_id=$1 AND student_user_id=$2 AND counsellor_user_id=$3',
        [workspaceId, studentId, req.user!.id],
      );
      if (!assignment.rowCount) throw notFound('Workspace student not found.');
    }
    const consentResult = await client.query(
      'SELECT id,action,scopes FROM workspace_student_consent_ledger WHERE membership_id=$1 ORDER BY sequence_no DESC LIMIT 1',
      [student.rows[0].id],
    );
    const consent = consentResult.rows[0];
    if (!consent || consent.action !== 'grant') throw forbidden('The student has not granted active data-sharing consent.');
    const scopes = consent.scopes as string[];
    const summary: Record<string, unknown> = { studentUserId: studentId, consentId: consent.id, scopes };
    if (scopes.includes('profile_summary')) {
      const profile = await client.query('SELECT display_name,country_code,education_level FROM student_profiles WHERE user_id=$1', [studentId]);
      summary.profile = profile.rows[0] ? { displayName: profile.rows[0].display_name, countryCode: profile.rows[0].country_code, educationLevel: profile.rows[0].education_level } : null;
    }
    if (scopes.includes('applications')) {
      const applications = await client.query('SELECT programme_name,country_code,status,application_deadline,updated_at FROM applications WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 50', [studentId]);
      summary.applications = applications.rows;
    }
    if (scopes.includes('tasks')) {
      const tasks = await client.query('SELECT title,due_at,completed_at FROM application_tasks WHERE user_id=$1 AND archived_at IS NULL ORDER BY due_at NULLS LAST,created_at DESC LIMIT 100', [studentId]);
      summary.tasks = tasks.rows;
    }
    if (scopes.includes('document_status')) {
      const documents = await client.query('SELECT category,count(*)::int AS count FROM student_documents WHERE user_id=$1 AND deleted_at IS NULL GROUP BY category ORDER BY category', [studentId]);
      summary.documentStatus = documents.rows;
    }
    if (scopes.includes('pathfinder_progress')) {
      const milestones = await client.query('SELECT title,status,due_date FROM pathfinder_milestones WHERE user_id=$1 ORDER BY sort_order,due_date NULLS LAST LIMIT 100', [studentId]);
      summary.pathfinderProgress = milestones.rows;
    }
    await client.query(
      "INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata) VALUES($1,$2,'student.data.viewed','student_membership',$3,$4::jsonb)",
      [workspaceId, req.user!.id, studentId, JSON.stringify({ consentId: consent.id, scopes })],
    );
    await client.query('COMMIT');
    res.json({ summary, generatedAt: new Date().toISOString(), documentContentsIncluded: false });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

export default router;
