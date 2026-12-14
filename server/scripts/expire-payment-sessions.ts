import 'dotenv/config';
import { pool, closeDatabase } from '../db/index.js';

try {
  const result=await pool.query(`WITH expired AS (
    UPDATE payment_checkout_sessions SET status='expired',failure_code='SESSION_EXPIRED',updated_at=now()
    WHERE status IN ('pending','processing') AND expires_at<=now()
    RETURNING id,transaction_id,user_id
  ), failed AS (
    UPDATE billing_transactions t SET status='failed',occurred_at=now()
    FROM expired e WHERE t.id=e.transaction_id AND t.status='pending'
    RETURNING t.id,t.user_id
  ), events AS (
    INSERT INTO payment_audit_events(transaction_id,event_type,metadata)
    SELECT id,'checkout_expired','{}'::jsonb FROM failed RETURNING transaction_id
  ) SELECT count(*)::int AS expired_count FROM events`);
  console.log(JSON.stringify({event:'payment_session_expiry_sweep',expiredCount:result.rows[0].expired_count}));
} finally { await closeDatabase(); }
