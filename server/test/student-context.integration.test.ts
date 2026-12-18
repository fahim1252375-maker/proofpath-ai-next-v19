import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabase, pool } from '../db/index.js';
import { hashPassword } from '../src/lib.js';
import { loadStudentCopilotContext } from '../src/modules/copilot/student-context.js';

const suffix = Date.now();
const userIds: string[] = [];

beforeAll(async () => {
  await pool.query('SELECT 1');
  for (const [label, subject, country] of [['one', 'Synthetic private CS preference', 'GB'], ['two', 'Synthetic private Biology preference', 'CA']] as const) {
    const user = await pool.query("INSERT INTO users(email,password_hash,role,terms_accepted_at) VALUES($1,$2,'student',now()) RETURNING id", [`copilot-profile-${label}-${suffix}@proofpath.invalid`, await hashPassword(`Disposable-Copilot-Context-${label}-Password-82`)]);
    const userId = user.rows[0].id as string;
    userIds.push(userId);
    await pool.query('INSERT INTO student_profiles(user_id,education_level,country_code) VALUES($1,$2,$3)', [userId, label === 'one' ? 'High school' : 'Graduate study', country]);
    await pool.query('INSERT INTO pathfinder_preferences(user_id,degree_level,subject,preferred_countries,funding_needed,current_step) VALUES($1,$2,$3,$4::jsonb,true,\'preferences\')', [userId, 'Bachelor', subject, JSON.stringify([country])]);
    await pool.query('INSERT INTO academic_goals(user_id,title,country_code,degree_level,subject,target_start_year) VALUES($1,$2,$3,$4,$5,2029)', [userId, `private title ${label}`, country, 'Bachelor', subject]);
  }
});

afterAll(async () => {
  if (userIds.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]);
  await closeDatabase();
});

describe('student Copilot profile isolation', () => {
  it('loads only allowlisted structured preferences belonging to the requested account', async () => {
    const first = await loadStudentCopilotContext(userIds[0]);
    const second = await loadStudentCopilotContext(userIds[1]);
    expect(first).toMatchObject({ educationLevel: 'High school', homeCountryCode: 'GB', subject: 'Synthetic private CS preference', preferredCountries: ['GB'], fundingNeeded: true });
    expect(second).toMatchObject({ educationLevel: 'Graduate study', homeCountryCode: 'CA', subject: 'Synthetic private Biology preference', preferredCountries: ['CA'], fundingNeeded: true });
    expect(JSON.stringify(first)).not.toContain('Synthetic private Biology preference');
    expect(JSON.stringify(first)).not.toContain('private title');
    expect(first).not.toHaveProperty('displayName');
    expect(first).not.toHaveProperty('graduationYear');
    expect(first).not.toHaveProperty('gpa');
    expect(first).not.toHaveProperty('targetStartYear');
  });
});
