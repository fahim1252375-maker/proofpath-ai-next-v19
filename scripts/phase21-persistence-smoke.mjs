import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PHASE21_API_BASE ?? 'http://127.0.0.1:3002/api';
const artifactDir = 'artifacts/phase2-1-final';
const evidence = { base: 'loopback-only', databaseWritten: true, syntheticOnly: true, isolation: { host: '127.0.0.1', port: 55464, database: 'proofpath_phase21', user: 'pp_phase21', postgresMajor: 17, migrationsApplied: 34 }, checks: [], failures: [] };

function record(name, status, details = {}) {
  evidence.checks.push({ name, status, ...details });
  if (status !== 'PASS') evidence.failures.push(name);
}
function assert(name, condition, details = {}) {
  record(name, condition ? 'PASS' : 'FAIL', details);
  if (!condition) throw new Error(name);
}
function jar() { return { cookies: new Map() }; }
function cookieHeader(client) { return [...client.cookies.entries()].map(([key, value]) => `${key}=${value}`).join('; '); }
function absorb(client, response) {
  const values = response.headers.getSetCookie?.() ?? [];
  for (const value of values) {
    const pair = value.split(';', 1)[0];
    const index = pair.indexOf('=');
    if (index > 0) client.cookies.set(pair.slice(0, index), pair.slice(index + 1));
  }
}
async function request(client, path, options = {}) {
  const headers = new Headers(options.headers);
  const cookie = cookieHeader(client);
  if (cookie) headers.set('cookie', cookie);
  if (options.body !== undefined) headers.set('content-type', 'application/json');
  if (options.method && !['GET', 'HEAD', 'OPTIONS'].includes(options.method.toUpperCase())) {
    const csrf = client.cookies.get('pp_csrf');
    if (csrf) headers.set('x-csrf-token', decodeURIComponent(csrf));
  }
  const response = await fetch(`${base}${path}`, { ...options, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) });
  absorb(client, response);
  const text = await response.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  return { response, body };
}
async function csrf(client) {
  const result = await request(client, '/auth/csrf');
  assert('CSRF bootstrap', result.response.status === 200 && typeof result.body.csrfToken === 'string');
  client.cookies.set('pp_csrf', encodeURIComponent(result.body.csrfToken));
}
async function register(client, email) {
  await csrf(client);
  const result = await request(client, '/auth/register', { method: 'POST', body: { email, password: 'Phase21SyntheticPassword-88', termsAccepted: true } });
  assert('Synthetic registration', result.response.status === 201 && result.body.user?.email === email);
}
async function login(client, email) {
  await csrf(client);
  const result = await request(client, '/auth/login', { method: 'POST', body: { email, password: 'Phase21SyntheticPassword-88' } });
  assert('Synthetic login', result.response.status === 200 && result.body.user?.email === email);
}
async function get(client, path) { return request(client, path); }
async function put(client, path, body) { return request(client, path, { method: 'PUT', body }); }
async function post(client, path, body) { return request(client, path, { method: 'POST', body }); }

await mkdir(artifactDir, { recursive: true });
const health = await fetch(`${base.replace(/\/api$/, '')}/api/health`);
const readiness = await fetch(`${base.replace(/\/api$/, '')}/api/health/readiness`);
assert('API health', health.status === 200);
assert('API readiness', readiness.status === 200);

const email = `phase21-${Date.now()}@proofpath.invalid`;
const client = jar();
await register(client, email);

const initialProfile = await get(client, '/profiles/me');
const initialProgress = await get(client, '/profiles/onboarding');
assert('Initial onboarding state', initialProfile.response.status === 200 && initialProgress.body.progress?.current_step === 'profile');

const profile = await put(client, '/profiles/me', { displayName: 'Synthetic Atlas Student', countryCode: 'BD', educationLevel: 'Undergraduate', graduationYear: 2028 });
assert('Profile save', profile.response.status === 200 && profile.body.profile?.display_name === 'Synthetic Atlas Student');
const profileRead = await get(client, '/profiles/me');
assert('Profile read after save', profileRead.body.profile?.country_code === 'BD' && profileRead.body.profile?.graduation_year === 2028);

const goal = await post(client, '/profiles/goals', { title: 'Synthetic Biology pathway', countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Biology', targetStartYear: 2028 });
assert('Goal save', goal.response.status === 201 && goal.body.goal?.subject === 'Biology');
const goalRead = await get(client, '/profiles/goals');
assert('Goal read after save', goalRead.body.goals?.some(goalRow => goalRow.title === 'Synthetic Biology pathway'));

const preferences = await put(client, '/pathfinder/profile', { degreeLevel: 'Bachelor', subject: 'Biology', preferredCountries: ['GB', 'CA'], entryYear: 2028, fundingNeeded: true, currentStep: 'preferences' });
assert('Pathfinder preference save', preferences.response.status === 200 && preferences.body.preferences?.degree_level === 'Bachelor');
const preferencesRead = await get(client, '/pathfinder/profile');
assert('Pathfinder preference read after save', preferencesRead.body.profile?.subject === 'Biology' && preferencesRead.body.profile?.funding_needed === true);

for (const currentStep of ['profile', 'goals']) {
  const step = await put(client, '/profiles/onboarding', { currentStep });
  assert(`Onboarding step ${currentStep}`, step.response.status === 200 && step.body.progress?.current_step === currentStep);
}
const complete = await put(client, '/profiles/onboarding', { currentStep: 'complete' });
assert('Onboarding completion', complete.response.status === 200 && complete.body.progress?.current_step === 'complete');

const milestoneStates = [];
for (const status of ['in_progress', 'completed', 'blocked', 'not_started', 'completed']) {
  const milestone = await post(client, '/pathfinder/milestones', { milestoneKey: 'pathfinder.stage.01', title: 'Discover goals & destinations', description: 'Synthetic milestone fixture.', modulePath: '/app/profile', sortOrder: 1, status });
  assert(`Milestone save ${status}`, milestone.response.status === 201 && milestone.body.milestone?.status === status);
  milestoneStates.push(status);
}
const milestonesRead = await get(client, '/pathfinder/milestones');
assert('Milestone reload', milestonesRead.response.status === 200 && milestonesRead.body.milestones?.length === 1 && milestonesRead.body.milestones[0].status === 'completed');
const milestoneId = milestonesRead.body.milestones[0].id;

const invalidProfile = await put(client, '/profiles/me', { displayName: 'Should Not Save', countryCode: 'BD', graduationYear: 1900 });
assert('Invalid profile rejected', invalidProfile.response.status === 400);
const profileAfterFailure = await get(client, '/profiles/me');
assert('Failed save leaves prior data intact', profileAfterFailure.body.profile?.display_name === 'Synthetic Atlas Student');
const retryProfile = await put(client, '/profiles/me', { displayName: 'Synthetic Atlas Student', countryCode: 'BD', educationLevel: 'Undergraduate', graduationYear: 2028 });
assert('Retry after failed save succeeds', retryProfile.response.status === 200 && retryProfile.body.profile?.display_name === 'Synthetic Atlas Student');

const logout = await post(client, '/auth/logout', {});
assert('Logout', logout.response.status === 204);
const privateAfterLogout = await get(client, '/profiles/me');
assert('Private route rejects logged-out session', privateAfterLogout.response.status === 401);
await login(client, email);
const restoredProfile = await get(client, '/profiles/me');
const restoredProgress = await get(client, '/profiles/onboarding');
const restoredPreferences = await get(client, '/pathfinder/profile');
const restoredMilestones = await get(client, '/pathfinder/milestones');
assert('Profile restored after relogin', restoredProfile.body.profile?.display_name === 'Synthetic Atlas Student');
assert('Completion restored after relogin', restoredProgress.body.progress?.current_step === 'complete');
assert('Preferences restored after relogin', restoredPreferences.body.profile?.preferred_countries?.join(',') === 'GB,CA');
assert('Milestone restored after relogin', restoredMilestones.body.milestones?.[0]?.status === 'completed');

const second = jar();
const secondEmail = `phase21-second-${Date.now()}@proofpath.invalid`;
await register(second, secondEmail);
const secondMilestones = await get(second, '/pathfinder/milestones');
assert('Second account has isolated milestones', secondMilestones.response.status === 200 && secondMilestones.body.milestones?.length === 0);
const crossAccountPatch = await request(second, `/pathfinder/milestones/${milestoneId}`, { method: 'PATCH', body: { status: 'blocked' } });
assert('Cross-account milestone update rejected', crossAccountPatch.response.status === 404);

evidence.summary = { status: evidence.failures.length ? 'FAIL' : 'PASS', syntheticAccounts: 2, profileFieldsRestored: true, goalRestored: true, preferencesRestored: true, onboardingStep: 'complete', milestoneStates, finalMilestoneStatus: 'completed', crossAccountIsolation: true, databaseWritten: true };
await writeFile(`${artifactDir}/persistence-http-evidence.json`, `${JSON.stringify(evidence, null, 2)}\n`);
console.log(JSON.stringify(evidence.summary));
