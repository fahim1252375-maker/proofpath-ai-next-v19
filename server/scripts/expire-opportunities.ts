import 'dotenv/config';
import { closeDatabase, pool } from '../db/index.js';

try {
  const result = await pool.query(`UPDATE opportunities
    SET status='expired', updated_at=now()
    WHERE status='published'
      AND ((deadline IS NOT NULL AND deadline < current_date)
        OR (expires_at IS NOT NULL AND expires_at <= now()))`);
  console.log(JSON.stringify({ event: 'opportunity_expiry_sweep_completed', expiredCount: result.rowCount ?? 0 }));
} catch (error) {
  const err = error as Error;
  console.error(JSON.stringify({ event: 'opportunity_expiry_sweep_failed', errorName: err.name ?? 'Error' }));
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
