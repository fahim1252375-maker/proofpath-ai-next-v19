import 'dotenv/config';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const execFile = promisify(execFileCallback);
const app = createApp();
const prefix = `alerts-${Date.now()}`;
const password = 'Local-alert-test-password-49!';
const studentAgent = request.agent(app);
const otherAgent = request.agent(app);
let studentId = '';
let otherStudentId = '';
let csrf = '';
let otherCsrf = '';
let firstTaskId = '';
let secondTaskId = '';
let opportunityId = '';
let scholarshipId = '';

async function createStudent(agent: typeof studentAgent, email: string) {
  const token = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const created = await agent.post('/api/auth/register').set('x-csrf-token', token).send({ email, password, termsAccepted: true });
  expect(created.status).toBe(201);
  return { id: String(created.body.user.id), csrf: (await agent.get('/api/auth/csrf')).body.csrfToken as string };
}

async function runWorker(userId: string) {
  const result = await execFile(process.execPath, ['--import', 'tsx', 'server/scripts/generate-user-alerts.ts', '--user-id', userId], { cwd: process.cwd(), env: process.env, timeout: 30_000 });
  return JSON.parse(result.stdout.trim().split('\n').at(-1) ?? '{}') as { status: string; usersScanned: number; alertsCreated: number; failures: number };
}

async function runWorkerAllowFailure(userId: string) {
  try { return await runWorker(userId); }
  catch (error) {
    const output = error && typeof error === 'object' && 'stdout' in error ? String((error as { stdout: unknown }).stdout) : '';
    return JSON.parse(output.trim().split('\n').at(-1) ?? '{}') as { status: string; usersScanned: number; alertsCreated: number; failures: number };
  }
}

describe('automatic in-app deadline notifications', () => {
  beforeAll(async () => {
    const student = await createStudent(studentAgent, `${prefix}-student@proofpath.invalid`);
    const other = await createStudent(otherAgent, `${prefix}-other@proofpath.invalid`);
    studentId = student.id; csrf = student.csrf;
    otherStudentId = other.id; otherCsrf = other.csrf;
    await pool.query('UPDATE user_preferences SET reminder_days=ARRAY[2]::integer[],deadline_alerts=true,scholarship_alerts=false,source_freshness_alerts=false WHERE user_id=$1', [studentId]);
    const dueAt = new Date(Date.now() + 30 * 60 * 60 * 1000);
    const first = await pool.query('INSERT INTO application_tasks(user_id,title,due_at) VALUES($1,$2,$3) RETURNING id', [studentId, 'Synthetic deadline reminder', dueAt]);
    firstTaskId = String(first.rows[0].id);
    await pool.query('UPDATE user_preferences SET deadline_alerts=false WHERE user_id=$1', [studentId]);
    const second = await pool.query('INSERT INTO application_tasks(user_id,title,due_at) VALUES($1,$2,$3) RETURNING id', [studentId, 'Suppressed synthetic reminder', new Date(Date.now() + 31 * 60 * 60 * 1000)]);
    secondTaskId = String(second.rows[0].id);
  });

  afterAll(async () => {
    const ids = [studentId, otherStudentId].filter(Boolean);
    if (ids.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
    if (opportunityId) await pool.query('DELETE FROM opportunities WHERE id=$1', [opportunityId]);
    if (scholarshipId) await pool.query('DELETE FROM scholarships WHERE id=$1', [scholarshipId]);
    await closeDatabase();
  });

  it('uses the scheduled worker safely, respects preferences, and remains idempotent', async () => {
    const suppressed = await runWorker(studentId);
    expect(suppressed).toMatchObject({ status: 'complete', usersScanned: 1, alertsCreated: 0, failures: 0 });
    const lockClient = await pool.connect();
    await lockClient.query('SELECT pg_advisory_lock($1::bigint)', [340_342_613]);
    try {
      const overlapping = await runWorker(studentId);
      expect(overlapping).toMatchObject({ status: 'skipped', usersScanned: 0, alertsCreated: 0, failures: 0 });
    } finally {
      await lockClient.query('SELECT pg_advisory_unlock($1::bigint)', [340_342_613]);
      lockClient.release();
    }
    const disabledCount = await pool.query('SELECT count(*)::int AS count FROM notifications WHERE user_id=$1 AND notification_key=$2', [studentId, `deadline:${secondTaskId}:2`]);
    expect(disabledCount.rows[0].count).toBe(0);

    await pool.query('UPDATE user_preferences SET deadline_alerts=true WHERE user_id=$1', [studentId]);
    const firstRun = await runWorker(studentId);
    expect(firstRun).toMatchObject({ status: 'complete', usersScanned: 1, alertsCreated: 2, failures: 0 });
    const repeatRun = await runWorker(studentId);
    expect(repeatRun).toMatchObject({ status: 'complete', usersScanned: 1, alertsCreated: 0, failures: 0 });

    const saved = await studentAgent.get('/api/intelligence/alerts');
    expect(saved.status).toBe(200);
    const alerts = saved.body.notifications as Array<{ notification_key: string; body: string }>;
    expect(alerts).toHaveLength(2);
    expect(alerts.map(item => item.notification_key)).toContain(`deadline:${firstTaskId}:2`);
    expect(alerts.map(item => item.notification_key)).toContain(`deadline:${secondTaskId}:2`);
    expect(alerts.every(item => item.body.includes('is due in 2 days'))).toBe(true);

    const manualRepeat = await studentAgent.post('/api/intelligence/alerts/run').set('x-csrf-token', csrf).send({});
    expect(manualRepeat.status).toBe(201);
    expect(manualRepeat.body.created).toBe(0);
    const otherAlerts = await otherAgent.get('/api/intelligence/alerts');
    expect(otherAlerts.status).toBe(200);
    expect(otherAlerts.body.notifications).toEqual([]);
    expect((await request(app).get('/api/intelligence/alerts')).status).toBe(401);
  }, 30_000);

  it('alerts on saved application and deposit dates, verified cycle openings, and changed eligibility sources', async () => {
    await pool.query('UPDATE user_preferences SET reminder_days=ARRAY[2]::integer[],deadline_alerts=true,scholarship_alerts=false,cycle_reopening_alerts=true,eligibility_change_alerts=true,source_freshness_alerts=false WHERE user_id=$1', [studentId]);
    const opportunity = await pool.query(
      "INSERT INTO opportunities(title,summary,category,deadline,status,verification_status) VALUES('Synthetic application reminder','Local test only','education',current_date+2,'published','unverified') RETURNING id",
    );
    opportunityId = String(opportunity.rows[0].id);
    const application = await pool.query(
      "INSERT INTO applications(user_id,opportunity_id,status,programme_name,application_deadline,deposit_status,deposit_due_date) VALUES($1,$2,'preparing','Synthetic programme',current_date+2,'pending',current_date+2) RETURNING id",
      [studentId, opportunityId],
    );

    const scholarship = await pool.query(
      "INSERT INTO scholarships(title,organization,degree_level,status,verification_status,lifecycle_state,entry_year,created_by) VALUES('Synthetic tracked award','Synthetic provider','masters','in_review','officially_verified','CANDIDATE',2028,$1) RETURNING id",
      [studentId],
    );
    scholarshipId = String(scholarship.rows[0].id);
    const source = await pool.query(
      "INSERT INTO scholarship_sources(scholarship_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://example.invalid/synthetic-award','Synthetic official award source','Synthetic provider','official','officially_verified',now(),'permitted') RETURNING id",
      [scholarshipId],
    );
    const track = await pool.query(
      "INSERT INTO scholarship_tracks(scholarship_id,track_name,degree_level,source_id,source_checked_at) VALUES($1,'Synthetic graduate track','masters',$2,now()) RETURNING id",
      [scholarshipId, source.rows[0].id],
    );
    const cycle = await pool.query(
      "INSERT INTO scholarship_cycles(track_id,cycle_code,cycle_status,source_id,verification_status,checked_at) VALUES($1,'2028','upcoming',$2,'officially_verified',now()) RETURNING id",
      [track.rows[0].id, source.rows[0].id],
    );
    await pool.query("UPDATE scholarship_cycles SET cycle_status='open' WHERE id=$1", [cycle.rows[0].id]);
    await pool.query(
      "INSERT INTO catalogue_eligibility_rules(scholarship_track_id,rule_type,operator,value_state,source_family,scholarship_source_id,verification_status,checked_at) VALUES($1,'citizenship','one_of','unknown','scholarship',$2,'officially_verified',now())",
      [track.rows[0].id, source.rows[0].id],
    );
    for (const fieldName of ['title','country_code','degree_level','funding','applicant_country_eligibility','application_url','deadline']) {
      await pool.query(
        'INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2028,\'officially_verified\',now())',
        [scholarshipId, source.rows[0].id, fieldName, `Synthetic ${fieldName} evidence`],
      );
    }
    const snapshotHash = 'a'.repeat(64);
    await pool.query(
      'INSERT INTO intelligence_source_snapshots(scholarship_source_id,snapshot_sha256,changed_from_previous,change_summary) VALUES($1,$2,true,$3)',
      [source.rows[0].id, snapshotHash, 'Synthetic source change for alert coverage.'],
    );
    await pool.query("UPDATE scholarships SET status='published',lifecycle_state='PUBLISHED',published_at=now() WHERE id=$1", [scholarshipId]);
    await pool.query('INSERT INTO student_scholarship_shortlist(user_id,scholarship_id) VALUES($1,$2)', [studentId, scholarshipId]);

    const created = await runWorker(studentId);
    expect(created).toMatchObject({ status: 'complete', usersScanned: 1, failures: 0, alertsCreated: 4 });
    const alerts = await pool.query('SELECT title,body,notification_key FROM notifications WHERE user_id=$1 ORDER BY notification_key', [studentId]);
    const applicationAlert = alerts.rows.find(row => row.title === 'Application deadline reminder');
    const depositAlert = alerts.rows.find(row => row.title === 'Student-recorded deposit reminder');
    const cycleAlert = alerts.rows.find(row => row.title === 'Scholarship application cycle update');
    const eligibilityAlert = alerts.rows.find(row => row.title === 'Official eligibility source changed');
    expect(applicationAlert?.notification_key).toMatch(new RegExp(`^application:deadline:${application.rows[0].id}:\\d{4}-\\d{2}-\\d{2}:2$`));
    expect(depositAlert?.notification_key).toMatch(new RegExp(`^application:deposit:${application.rows[0].id}:\\d{4}-\\d{2}-\\d{2}:2$`));
    expect(cycleAlert?.notification_key).toMatch(/^cycle-open:/);
    expect(eligibilityAlert?.notification_key).toBe(`eligibility-source:${source.rows[0].id}:${snapshotHash}`);
    expect(depositAlert?.body).toContain('you recorded');
    expect(eligibilityAlert?.body).toContain('does not determine whether you qualify');
    await pool.query("UPDATE scholarship_cycles SET cycle_status='closed' WHERE id=$1", [cycle.rows[0].id]);
    await pool.query("UPDATE scholarship_cycles SET cycle_status='open' WHERE id=$1", [cycle.rows[0].id]);
    const reopened = await runWorker(studentId);
    expect(reopened).toMatchObject({ status: 'complete', usersScanned: 1, failures: 0, alertsCreated: 1 });
    const reopenEvent = await pool.query('SELECT event_type,previous_status FROM scholarship_cycle_open_events WHERE cycle_id=$1 ORDER BY occurred_at,id', [cycle.rows[0].id]);
    expect(reopenEvent.rows.map(row => row.event_type)).toEqual(['opened', 'reopened']);
    expect(reopenEvent.rows[1].previous_status).toBe('closed');
    const repeated = await runWorker(studentId);
    expect(repeated).toMatchObject({ status: 'complete', usersScanned: 1, failures: 0, alertsCreated: 0 });
    expect((await otherAgent.get('/api/intelligence/alerts')).body.notifications).toEqual([]);
    await expect(pool.query('UPDATE scholarship_cycle_open_events SET event_type=\'reopened\' WHERE cycle_id=$1', [cycle.rows[0].id])).rejects.toThrow(/append-only/);
  }, 30_000);

  it('records retry state on delivery-generation failure and retries after bounded backoff', async () => {
    const task = await pool.query('INSERT INTO application_tasks(user_id,title,due_at) VALUES($1,$2,current_date+2) RETURNING id', [studentId, 'Synthetic retry reminder']);
    await pool.query('UPDATE user_preferences SET reminder_days=ARRAY[2]::integer[],deadline_alerts=true WHERE user_id=$1', [studentId]);
    await pool.query(`CREATE OR REPLACE FUNCTION proofpath_v35_test_notification_failure() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.user_id='${studentId}'::uuid AND NEW.title='Deadline reminder' THEN RAISE EXCEPTION 'synthetic notification failure' USING ERRCODE='23514'; END IF; RETURN NEW; END;
      $$`);
    await pool.query('CREATE TRIGGER proofpath_v35_test_notification_failure BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION proofpath_v35_test_notification_failure()');
    try {
      const failed = await runWorkerAllowFailure(studentId);
      expect(failed).toMatchObject({ status: 'complete_with_errors', usersScanned: 1, failures: 1 });
      const state = await pool.query(
        "SELECT attempt_count,last_error_code,next_retry_at>now() AS retry_is_future,next_retry_at<=now()+interval '60 seconds' AS retry_is_bounded,last_success_at FROM notification_generation_state WHERE user_id=$1",
        [studentId],
      );
      expect(state.rows[0]).toMatchObject({ attempt_count: 1, last_error_code: '23514', retry_is_future: true, retry_is_bounded: true });

      const deferred = await runWorker(studentId);
      expect(deferred).toMatchObject({ status: 'complete', usersScanned: 0, failures: 0, retryDeferred: 1 });
    } finally {
      await pool.query('DROP TRIGGER IF EXISTS proofpath_v35_test_notification_failure ON notifications');
      await pool.query('DROP FUNCTION IF EXISTS proofpath_v35_test_notification_failure()');
    }

    await pool.query('UPDATE notification_generation_state SET next_retry_at=now() WHERE user_id=$1', [studentId]);
    const retried = await runWorker(studentId);
    expect(retried).toMatchObject({ status: 'complete', usersScanned: 1, alertsCreated: 1, failures: 0 });
    const state = await pool.query('SELECT attempt_count,last_error_code,next_retry_at,last_success_at FROM notification_generation_state WHERE user_id=$1', [studentId]);
    expect(state.rows[0]).toMatchObject({ attempt_count: 0, last_error_code: null, next_retry_at: null });
    expect(state.rows[0].last_success_at).toBeTruthy();
    expect((await pool.query('SELECT count(*)::int AS count FROM notifications WHERE user_id=$1 AND notification_key=$2', [studentId, `deadline:${task.rows[0].id}:2`])).rows[0].count).toBe(1);
  }, 30_000);
});
