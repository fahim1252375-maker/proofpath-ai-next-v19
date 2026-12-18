import 'dotenv/config';
import { closeDatabase, pool } from '../db/index.js';

const confirmation = 'PROOFPATH-V19-ONE-TIME';
const ownerEmail = process.env.ADMIN_BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();

if (!ownerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) throw new Error('ADMIN_BOOTSTRAP_OWNER_EMAIL must be a valid owner email.');
if (process.env.ADMIN_BOOTSTRAP_CONFIRM !== confirmation) throw new Error('ADMIN_BOOTSTRAP_CONFIRM must equal the one-time confirmation phrase.');

const client = await pool.connect();
try {
  await client.query('BEGIN');
  const database = (await client.query<{ current_database: string }>('SELECT current_database()')).rows[0]?.current_database;
  if (database !== 'proofpath_ai_v19') throw new Error('Bootstrap stopped: the connected database is not proofpath_ai_v19.');

  const existingAdmins = (await client.query<{ count: number }>("SELECT count(*)::int AS count FROM users WHERE role='admin' AND account_status='active'")).rows[0]?.count ?? 0;
  if (existingAdmins !== 0) throw new Error('Bootstrap stopped: an active administrator already exists.');

  const target = (await client.query<{ id: string; email: string; role: string; email_verified_at: string | null }>(
    "SELECT id,email,role,email_verified_at FROM users WHERE lower(email)=lower($1) FOR UPDATE",
    [ownerEmail],
  )).rows;
  if (target.length !== 1) throw new Error('Bootstrap stopped: exactly one owner account must match.');
  if (target[0].role !== 'student') throw new Error('Bootstrap stopped: the target account must currently be a student.');
  if (!target[0].email_verified_at) throw new Error('Bootstrap stopped: the target account email is not verified.');

  await client.query("UPDATE users SET role='admin',account_status='active',updated_at=now() WHERE id=$1 AND role='student'", [target[0].id]);
  await client.query(
    "INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'admin.bootstrap','user',$1,$2::jsonb)",
    [target[0].id, JSON.stringify({ method: 'owner-controlled-one-time-bootstrap' })],
  );
  const adminCount = (await client.query<{ count: number }>("SELECT count(*)::int AS count FROM users WHERE role='admin' AND account_status='active'")).rows[0]?.count ?? 0;
  if (adminCount !== 1) throw new Error('Bootstrap stopped: administrator count is not exactly one after promotion.');
  await client.query('COMMIT');
  console.log('Owner administrator bootstrap completed and was audited.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await closeDatabase();
}
