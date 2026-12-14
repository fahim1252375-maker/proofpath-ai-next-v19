import { closeDatabase, pool } from '../db/index.js';
import { generateUserAlerts } from '../src/modules/intelligence/alerts.js';
import { deliverNotificationEmailBatch } from '../src/modules/intelligence/notification-email-delivery.js';

const LOCK_KEY = 340_342_613;
const BATCH_SIZE = 200;
const selectedUserId = process.argv[2] === '--user-id' ? process.argv[3] : undefined;
if ((process.argv.length > 2 && process.argv[2] !== '--user-id') || (process.argv[2] === '--user-id' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(selectedUserId ?? ''))) {
  throw new Error('Use --user-id followed by a valid UUID to run one account, or omit arguments to scan all accounts.');
}

async function main() {
  const lockClient = await pool.connect();
  let acquired = false;
  let usersScanned = 0;
  let alertsCreated = 0;
  let failures = 0;
  let retryDeferred = 0;
  try {
    const lock = await lockClient.query('SELECT pg_try_advisory_lock($1::bigint) AS acquired', [LOCK_KEY]);
    acquired = lock.rows[0]?.acquired === true;
    if (!acquired) {
      console.log(JSON.stringify({ status: 'skipped', reason: 'another_alert_run_is_active', usersScanned: 0, alertsCreated: 0, failures: 0, retryDeferred: 0 }));
      return;
    }

    const deferred = selectedUserId
      ? await lockClient.query('SELECT count(*)::int AS count FROM notification_generation_state WHERE user_id=$1::uuid AND next_retry_at>now()', [selectedUserId])
      : await lockClient.query('SELECT count(*)::int AS count FROM notification_generation_state WHERE next_retry_at>now()');
    retryDeferred = Number(deferred.rows[0]?.count ?? 0);

    const markSuccess = (userId: string) => lockClient.query(
      `INSERT INTO notification_generation_state(user_id,attempt_count,last_attempt_at,last_success_at,next_retry_at,last_error_code,updated_at)
       VALUES($1,0,now(),now(),NULL,NULL,now())
       ON CONFLICT(user_id) DO UPDATE SET attempt_count=0,last_attempt_at=now(),last_success_at=now(),next_retry_at=NULL,last_error_code=NULL,updated_at=now()`,
      [userId],
    );
    const markFailure = (userId: string, code: string) => lockClient.query(
      `INSERT INTO notification_generation_state(user_id,attempt_count,last_attempt_at,next_retry_at,last_error_code,updated_at)
       VALUES($1,1,now(),now()+interval '30 seconds',$2,now())
       ON CONFLICT(user_id) DO UPDATE SET
         attempt_count=notification_generation_state.attempt_count+1,
         last_attempt_at=now(),
         next_retry_at=now()+make_interval(secs=>LEAST(3600,(30*power(2,LEAST(notification_generation_state.attempt_count,7)))::int)),
         last_error_code=EXCLUDED.last_error_code,updated_at=now()`,
      [userId, code],
    );

    const processUser = async (userId: string) => {
      usersScanned++;
      try {
        alertsCreated += await generateUserAlerts(userId);
        await markSuccess(userId);
      } catch (error) {
        failures++;
        const rawCode = error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : 'ALERT_RUN_FAILED';
        const code = /^[A-Z0-9_]{1,40}$/.test(rawCode) ? rawCode : 'ALERT_RUN_FAILED';
        await markFailure(userId, code).catch(trackError => {
          const trackingCode = trackError && typeof trackError === 'object' && 'code' in trackError ? String((trackError as { code: unknown }).code) : 'RETRY_STATE_WRITE_FAILED';
          console.error(JSON.stringify({ event: 'alert_retry_state_failed', code: /^[A-Z0-9_]{1,40}$/.test(trackingCode) ? trackingCode : 'RETRY_STATE_WRITE_FAILED' }));
        });
        console.error(JSON.stringify({ event: 'alert_generation_failed', code }));
      }
    };
    if (selectedUserId) {
      const user = await lockClient.query('SELECT u.id FROM users u LEFT JOIN notification_generation_state state ON state.user_id=u.id WHERE u.id=$1::uuid AND (state.next_retry_at IS NULL OR state.next_retry_at<=now())', [selectedUserId]);
      if (user.rows[0]) await processUser(String(user.rows[0].id));
    } else {
      let cursor = '00000000-0000-0000-0000-000000000000';
      for (;;) {
        const batch = await lockClient.query(
          `SELECT u.id FROM users u LEFT JOIN notification_generation_state state ON state.user_id=u.id
            WHERE u.id>$1::uuid AND (state.next_retry_at IS NULL OR state.next_retry_at<=now())
            ORDER BY u.id LIMIT $2`,
          [cursor, BATCH_SIZE],
        );
        if (!batch.rows.length) break;
        for (const row of batch.rows) {
          cursor = row.id;
          await processUser(String(row.id));
        }
      }
    }
    const emailDelivery=await deliverNotificationEmailBatch(process.env,undefined,50,selectedUserId);
    console.log(JSON.stringify({ status: failures ? 'complete_with_errors' : 'complete', usersScanned, alertsCreated, failures, retryDeferred, emailDelivery }));
    if (failures) process.exitCode = 1;
  } finally {
    if (acquired) await lockClient.query('SELECT pg_advisory_unlock($1::bigint)', [LOCK_KEY]).catch(() => undefined);
    lockClient.release();
    await closeDatabase();
  }
}

main().catch(async error => {
  const code = error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : 'ALERT_WORKER_FAILED';
  console.error(JSON.stringify({ event: 'alert_worker_failed', code }));
  process.exitCode = 1;
  await closeDatabase().catch(() => undefined);
});
