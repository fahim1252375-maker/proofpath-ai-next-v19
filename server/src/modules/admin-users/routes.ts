import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';

const conflict = (message: string) => Object.assign(new Error(message), { status: 409 });

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/', asyncRoute(async (req, res) => {
  const parsed = z.object({
    q: z.string().trim().max(120).optional().default(''),
    role: z.enum(['student', 'admin']).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
  }).safeParse(req.query);
  if (!parsed.success) throw badRequest('Choose valid account filters and pagination values.');
  const { q, role, status, page, pageSize } = parsed.data;
  const escaped = q.replace(/[\\%_]/g, '\\$&');
  const search = q ? `%${escaped}%` : '';
  const offset = (page - 1) * pageSize;
  const [count, users] = await Promise.all([
    pool.query(
      `SELECT count(*)::int AS total FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id
        WHERE ($1='' OR u.email ILIKE $2 ESCAPE '\\' OR p.display_name ILIKE $2 ESCAPE '\\')
          AND ($3::text IS NULL OR u.role=$3) AND ($4::text IS NULL OR u.account_status=$4)`,
      [q, search, role ?? null, status ?? null],
    ),
    pool.query(
      `SELECT u.id,u.email,u.role,u.account_status,u.email_verified_at,u.created_at,u.updated_at,
              coalesce(nullif(p.display_name,''),split_part(u.email,'@',1)) AS display_name,
              (SELECT max(s.last_seen_at) FROM sessions s WHERE s.user_id=u.id) AS last_seen_at
         FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id
        WHERE ($1='' OR u.email ILIKE $2 ESCAPE '\\' OR p.display_name ILIKE $2 ESCAPE '\\')
          AND ($3::text IS NULL OR u.role=$3) AND ($4::text IS NULL OR u.account_status=$4)
        ORDER BY u.created_at DESC,u.id LIMIT $5 OFFSET $6`,
      [q, search, role ?? null, status ?? null, pageSize, offset],
    ),
  ]);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ users: users.rows, page, pageSize, total: count.rows[0]?.total ?? 0 });
}));

router.patch('/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const parsed = z.object({
    role: z.enum(['student', 'admin']).optional(),
    accountStatus: z.enum(['active', 'suspended']).optional(),
    reason: z.string().trim().min(10).max(500),
  }).strict().refine(value => value.role !== undefined || value.accountStatus !== undefined).safeParse(req.body);
  if (!parsed.success) throw badRequest('Choose an account role or status and provide a reason of at least 10 characters.');
  if (id === req.user!.id) throw conflict('Administrators cannot change their own role or account status.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('proofpath.admin.account-management'))");
    const found = await client.query(
      'SELECT id,role,account_status FROM users WHERE id=$1 FOR UPDATE',
      [id],
    );
    if (!found.rowCount) throw notFound('Account not found.');
    const before = found.rows[0] as { id: string; role: 'student' | 'admin'; account_status: 'active' | 'suspended' };
    const role = parsed.data.role ?? before.role;
    const accountStatus = parsed.data.accountStatus ?? before.account_status;
    if (role === before.role && accountStatus === before.account_status) throw badRequest('The account already has those settings.');

    if (before.role === 'admin' && before.account_status === 'active' && (role !== 'admin' || accountStatus !== 'active')) {
      const activeAdmins = await client.query("SELECT count(*)::int AS total FROM users WHERE role='admin' AND account_status='active'");
      if (Number(activeAdmins.rows[0]?.total ?? 0) <= 1) throw conflict('The final active administrator cannot be demoted or suspended.');
    }

    const updated = await client.query(
      'UPDATE users SET role=$1,account_status=$2,updated_at=now() WHERE id=$3 RETURNING id,email,role,account_status,email_verified_at,created_at,updated_at',
      [role, accountStatus, id],
    );
    if (role !== before.role || accountStatus !== before.account_status) await client.query('DELETE FROM sessions WHERE user_id=$1', [id]);
    await client.query(
      `INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata)
       VALUES($1,'admin.account.updated','user',$2,$3::jsonb)`,
      [req.user!.id, id, JSON.stringify({ previousRole: before.role, role, previousStatus: before.account_status, accountStatus, reason: parsed.data.reason })],
    );
    await client.query('COMMIT');
    res.json({ user: updated.rows[0], sessionsRevoked: true });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}));

export default router;
