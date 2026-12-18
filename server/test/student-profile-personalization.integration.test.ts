import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadStudentCopilotContext } from '../src/modules/copilot/student-context.js';
import { closeDatabase, pool } from '../db/index.js';

const app = createApp();
const stamp = Date.now();
const password = 'Disposable-profile-test-Password-62';
const ownerEmail = `profile-owner-${stamp}@proofpath.invalid`;
const otherEmail = `profile-other-${stamp}@proofpath.invalid`;
const owner = request.agent(app);
const other = request.agent(app);
let ownerId = '';
let otherId = '';

async function csrf(agent: typeof owner) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return String(response.body.csrfToken);
}

async function register(agent: typeof owner, email: string) {
  const token = await csrf(agent);
  const response = await agent.post('/api/auth/register').set('x-csrf-token', token)
    .send({ email, password, termsAccepted: true });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return String(response.body.user.id);
}

beforeAll(async () => {
  await pool.query('SELECT 1');
  ownerId = await register(owner, ownerEmail);
  otherId = await register(other, otherEmail);
});

afterAll(async () => {
  const ids = [ownerId, otherId].filter(Boolean);
  if (ids.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
  await closeDatabase();
});

describe('private student profile personalization', () => {
  it('requires a session and preserves omitted values when onboarding submits partial profile changes', async () => {
    expect((await request(app).get('/api/profiles/completeness')).status).toBe(401);
    const token = await csrf(owner);
    const first = await owner.put('/api/profiles/me').set('x-csrf-token', token).send({
      displayName: 'Synthetic Profile Student', countryCode: 'BD', nationalityCode: 'BD', city: 'Dhaka',
      educationLevel: 'Undergraduate', institution: 'Synthetic College', graduationYear: 2027,
      gpa: 3.7, gpaScale: 4, researchInterests: 'PRIVATE RESEARCH NOTE', careerObjectives: 'PRIVATE CAREER NOTE',
    });
    expect(first.status, JSON.stringify(first.body)).toBe(200);

    const partial = await owner.put('/api/profiles/me').set('x-csrf-token', token).send({ countryCode: 'CA' });
    expect(partial.status, JSON.stringify(partial.body)).toBe(200);
    expect(partial.body.profile).toMatchObject({
      display_name: 'Synthetic Profile Student', country_code: 'CA', nationality_code: 'BD',
      city: 'Dhaka', institution: 'Synthetic College', gpa: '3.70', gpa_scale: '4.00',
      research_interests: 'PRIVATE RESEARCH NOTE', career_objectives: 'PRIVATE CAREER NOTE',
    });
    expect((await owner.put('/api/profiles/me').send({ researchInterests: 'Missing CSRF' })).status).toBe(403);
  });

  it('persists personal context, computes a non-eligibility completion guide, and isolates it per account', async () => {
    const token = await csrf(owner);
    const preferences = await owner.put('/api/pathfinder/profile').set('x-csrf-token', token).send({
      degreeLevel: 'Master', subject: 'Public health', preferredCountries: ['CA'], entryYear: 2028,
      annualBudget: 12000, budgetCurrency: 'CAD', fundingNeeded: true,
      englishTest: 'IELTS', englishScore: '7.5', currentStep: 'preferences',
    });
    expect(preferences.status, JSON.stringify(preferences.body)).toBe(200);

    const status = await owner.get('/api/profiles/completeness');
    expect(status.status).toBe(200);
    expect(status.body.completeness).toMatchObject({ completed: 12, total: 12, percentage: 100 });
    expect(status.body.completeness.policy).toMatch(/not an admission/);

    const context = await loadStudentCopilotContext(ownerId);
    expect(JSON.stringify(context)).not.toContain('PRIVATE RESEARCH NOTE');
    expect(JSON.stringify(context)).not.toContain('PRIVATE CAREER NOTE');
    expect(context).toMatchObject({ degreeLevel: 'Master', subject: 'Public health', preferredCountries: ['CA'] });

    const otherProfile = await other.get('/api/profiles/me');
    const otherStatus = await other.get('/api/profiles/completeness');
    expect(otherProfile.status).toBe(200);
    expect(otherProfile.body.profile).not.toMatchObject({
      display_name: 'Synthetic Profile Student', research_interests: 'PRIVATE RESEARCH NOTE',
    });
    expect(otherStatus.body.completeness).toMatchObject({ completed: 0, percentage: 0 });
    expect(JSON.stringify(otherProfile.body)).not.toContain('PRIVATE');
    expect(JSON.stringify(otherStatus.body)).not.toContain('PRIVATE');

    const exportData = await owner.get('/api/account/export');
    expect(exportData.status).toBe(200);
    expect(JSON.stringify(exportData.body)).toContain('PRIVATE RESEARCH NOTE');
    expect(JSON.stringify(exportData.body)).toContain('PRIVATE CAREER NOTE');
  });
});
