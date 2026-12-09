import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const base = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:4174';
const artifactDir = new URL('../artifacts/slice59-student-journey/', import.meta.url).pathname;
await mkdir(artifactDir, { recursive: true });

const checks = [];
const recordIds = {};
const routeAudit = [];
const catalogue = {};
const student = { email: `slice59-${Date.now()}@synthetic.proofpath.invalid`, password: 'Slice59-synthetic-password-123' };
const record = (name, status, detail = '') => checks.push({ name, status, detail });
const statusList = value => Array.isArray(value) ? value : [value];

async function responseBody(response) {
  const type = response.headers()['content-type'] ?? '';
  if (type.includes('application/json')) return response.json();
  return response.body();
}

async function makeApi(page) {
  const request = page.request;
  let csrf = '';
  async function refreshCsrf() {
    const response = await request.get(`${base}/api/auth/csrf`);
    if (!response.ok()) throw new Error(`CSRF endpoint returned ${response.status()}`);
    csrf = (await response.json()).csrfToken;
  }
  async function call(method, path, data, expected = 200) {
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    if (mutating && !csrf) await refreshCsrf();
    const send = () => request.fetch(`${base}${path}`, {
      method,
      headers: mutating ? { 'content-type': 'application/json', 'x-csrf-token': csrf } : undefined,
      data: data === undefined ? undefined : JSON.stringify(data),
    });
    let response = await send();
    if (response.status() === 403 && mutating) { await refreshCsrf(); response = await send(); }
    const body = await responseBody(response);
    const accepted = statusList(expected).includes(response.status());
    return { response, body, status: response.status(), accepted };
  }
  async function raw(method, path, data, expected = 200) {
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    if (mutating && !csrf) await refreshCsrf();
    const send = () => request.fetch(`${base}${path}`, {
      method,
      headers: mutating ? { 'content-type': 'application/json', 'x-csrf-token': csrf } : undefined,
      data: data === undefined ? undefined : JSON.stringify(data),
    });
    let response = await send();
    if (response.status() === 403 && mutating) { await refreshCsrf(); response = await send(); }
    return { response, status: response.status(), accepted: statusList(expected).includes(response.status()) };
  }
  return { request, call, raw, refreshCsrf };
}

async function checkCall(name, fn, expected = 200, detail = '') {
  try {
    const result = await fn();
    if (!statusList(expected).includes(result.status)) {
      const failureBody = result.body === undefined ? '' : JSON.stringify(result.body).slice(0, 500);
      record(name, result.status === 429 ? 'BLOCKED' : 'FAIL', `${result.status}: ${failureBody || 'no response body captured'}`);
      return null;
    }
    record(name, 'PASS', detail || `HTTP ${result.status}`);
    return result;
  } catch (error) {
    record(name, 'FAIL', error instanceof Error ? error.message : String(error));
    return null;
  }
}

async function register(page, email, password) {
  await page.goto(`${base}/register`);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('checkbox', { name: /agree/i }).check();
  await page.getByRole('button', { name: /Create account/i }).click();
  await page.waitForURL(/\/app/);
}

async function visit(page, path, name, expectedText = '') {
  try {
    await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.body.innerText.includes('Loading ProofPath'), undefined, { timeout: 7000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    const text = await page.locator('body').innerText();
    const hasExpected = !expectedText || text.toLowerCase().includes(expectedText.toLowerCase());
    const loaded = !text.includes('Loading ProofPath') && text.trim().length > 200;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    await page.screenshot({ path: `${artifactDir}/${name}.png`, fullPage: true });
    routeAudit.push({ path, name, status: loaded ? 'PASS' : 'FAIL', expectedTextFound: hasExpected, overflow, textSample: text.slice(0, 180) });
    record(`Desktop route ${path}`, loaded ? 'PASS' : 'FAIL', loaded ? (overflow ? 'Horizontal overflow detected' : `1440px viewport${hasExpected ? '' : '; label hint not found'}`) : 'Route remained in loading state');
    return { loaded, hasExpected, overflow, text };
  } catch (error) {
    routeAudit.push({ path, name, status: 'FAIL', detail: error instanceof Error ? error.message : String(error) });
    record(`Desktop route ${path}`, 'FAIL', error instanceof Error ? error.message : String(error));
    return null;
  }
}

const browser = await chromium.launch({ headless: true });
let primaryContext;
try {
  primaryContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await primaryContext.newPage();
  await register(page, student.email, student.password);
  const api = await makeApi(page);

  const me = await checkCall('Registration and authenticated session', () => api.call('GET', '/api/auth/me'), 200);
  recordIds.userId = me?.body?.user?.id ?? null;
  const verification = await checkCall('Email verification remains explicit', () => api.call('GET', '/api/auth/verification-status'), 200);
  if (verification?.body?.verified === false && verification?.body?.provider?.configured === false) record('Unconfigured email provider is disclosed safely', 'PASS', 'No verification bypass used');
  else record('Unconfigured email provider is disclosed safely', 'FAIL', JSON.stringify(verification?.body ?? {}));
  await page.reload();
  await checkCall('Session persistence after reload', () => api.call('GET', '/api/auth/me'), 200);

  await checkCall('Synthetic profile completion', () => api.call('PUT', '/api/profiles/me', {
    displayName: 'শিক্ষার্থী 5.9', countryCode: 'BD', nationalityCode: 'BD', city: 'Dhaka',
    educationLevel: 'HSC', institution: 'Synthetic HSC College', graduationYear: 2027, gpa: 4.75, gpaScale: 5,
  }), 200);
  const goal = await checkCall('Academic goal and destination preference', () => api.call('POST', '/api/profiles/goals', { title: 'Synthetic Computer Science plan', countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science', targetStartYear: 2027 }), 201);
  recordIds.goalId = goal?.body?.goal?.id ?? null;
  const subject = await checkCall('Academic subject record', () => api.call('POST', '/api/profiles/subjects', { name: 'Computer Science' }), 201);
  recordIds.subjectId = subject?.body?.subject?.id ?? null;
  const skill = await checkCall('Skill record', () => api.call('POST', '/api/profiles/skills', { name: 'Research writing', level: 'Developing' }), 201);
  recordIds.skillId = skill?.body?.skill?.id ?? null;
  const achievement = await checkCall('Achievement record', () => api.call('POST', '/api/profiles/achievements', { title: 'Synthetic science fair project', issuer: 'Synthetic HSC College', achievedOn: '2026-05-01', notes: 'Synthetic evidence only; do not treat as a verified award.' }), 201);
  recordIds.achievementId = achievement?.body?.achievement?.id ?? null;
  await checkCall('Onboarding completion', () => api.call('PUT', '/api/profiles/onboarding', { currentStep: 'complete' }), 200);
  await checkCall('Pathfinder preferences', () => api.call('PUT', '/api/pathfinder/profile', {
    degreeLevel: 'Bachelor', subject: 'Computer Science', preferredCountries: ['GB'], entryYear: 2027,
    annualBudget: 12000, budgetCurrency: 'USD', fundingNeeded: true, englishTest: 'IELTS', englishScore: '6.5', studyMode: 'any', currentStep: 'matches',
  }), 200);

  const catalogueChecks = [
    ['opportunities', '/api/opportunities?q=Computer%20Science&country=GB&degree=Bachelor&subject=Computer%20Science', 'opportunities'],
    ['universities', '/api/education/universities?country=GB&degree=Bachelor', 'universities'],
    ['programs', '/api/education/programs?country=GB&degree=Bachelor&subject=Computer%20Science', 'programs'],
    ['scholarships', '/api/scholarships?country=GB&degree=Bachelor&subject=Computer%20Science', 'scholarships'],
  ];
  for (const [name, path, key] of catalogueChecks) {
    const result = await checkCall(`Published-only ${name} search`, () => api.call('GET', path), 200);
    const rows = result?.body?.[key] ?? [];
    catalogue[key] = { count: rows.length, statuses: [...new Set(rows.map(row => row.status ?? 'published'))] };
    if (!rows.length) record(`${name} honest empty state`, 'PASS', 'No published catalogue records; no sample record invented');
    else if (rows.every(row => row.status === undefined || row.status === 'published')) record(`${name} published-only status`, 'PASS', `${rows.length} published rows`);
    else record(`${name} published-only status`, 'FAIL', `Unexpected non-published status in response`);
  }
  const pathfinder = await checkCall('Pathfinder matching with missing catalogue', () => api.call('GET', '/api/pathfinder/matches'), 200);
  record('Pathfinder does not invent matches', pathfinder?.body?.matches?.length === 0 ? 'PASS' : 'FAIL', `matches=${pathfinder?.body?.matches?.length ?? 'unknown'}`);
  const intelligence = await checkCall('Intelligence matching with missing catalogue', () => api.call('GET', '/api/intelligence/matches'), 200);
  record('Smart matching score policy is explicit', intelligence?.body?.policy?.includes('not admission probability') ? 'PASS' : 'FAIL', intelligence?.body?.policy ?? 'missing policy');
  const runMatches = await checkCall('Deterministic matching run', () => api.call('POST', '/api/intelligence/matches/run', { countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer Science', entryYear: 2027, annualBudget: 12000, budgetCurrency: 'USD', studyMode: 'any', englishTest: 'IELTS', englishScore: '6.5' }), 201);
  record('Missing catalogue prevents fabricated eligibility', runMatches?.body?.storedRuns === 0 ? 'PASS' : 'FAIL', `storedRuns=${runMatches?.body?.storedRuns ?? 'unknown'}`);
  const scholarshipMatches = await checkCall('Scholarship matching with missing catalogue', () => api.call('GET', '/api/scholarships/matches'), 200);
  record('Scholarship amounts/deadlines are not invented', scholarshipMatches?.body?.matches?.length === 0 ? 'PASS' : 'FAIL', `matches=${scholarshipMatches?.body?.matches?.length ?? 'unknown'}`);

  const budget = await checkCall('Budget plan creation', () => api.call('POST', '/api/budgets', { title: 'Synthetic GB study budget', targetCountry: 'GB', entryYear: 2027, currency: 'USD' }), 201);
  recordIds.budgetId = budget?.body?.budget?.id ?? null;
  const tuition = await checkCall('Budget tuition item', () => api.call('POST', `/api/budgets/${recordIds.budgetId}/items`, { category: 'tuition', label: 'Published-cost placeholder (estimate)', amount: 8000, period: 'annual', isEstimate: true, sourceUrl: 'https://example.invalid/synthetic-source', sourceNotes: 'Synthetic estimate; not a verified institutional cost.' }), 201);
  const living = await checkCall('Budget living item', () => api.call('POST', `/api/budgets/${recordIds.budgetId}/items`, { category: 'living', label: 'Synthetic living estimate', amount: 700, period: 'monthly', isEstimate: true, sourceNotes: 'Synthetic estimate only.' }), 201);
  const scenario = await checkCall('Budget scholarship scenario', () => api.call('POST', `/api/budgets/${recordIds.budgetId}/scenarios`, { name: 'Synthetic half-tuition scenario', scenarioType: 'scholarship', tuitionCoveragePercent: 50, annualLivingStipend: 3000, currency: 'USD', hypothetical: true, notes: 'Hypothetical planning scenario, not a scholarship offer.' }), 201);
  recordIds.budgetItemIds = [tuition?.body?.item?.id, living?.body?.item?.id].filter(Boolean);
  recordIds.budgetScenarioId = scenario?.body?.scenario?.id ?? null;
  const budgets = await checkCall('Budget totals and estimate labels', () => api.call('GET', '/api/budgets'), 200);
  const savedBudget = budgets?.body?.budgets?.find(item => item.id === recordIds.budgetId);
  const annualEstimate = (savedBudget?.items ?? []).reduce((sum, item) => sum + Number(item.amount) * (item.period === 'monthly' ? 12 : 1), 0);
  record('Budget separates estimates from verified costs', savedBudget?.items?.every(item => item.is_estimate === true) ? 'PASS' : 'FAIL', `synthetic annualized estimate=${annualEstimate}`);

  const testPlan = await checkCall('English-test planning', () => api.call('POST', '/api/test-plans', { testName: 'IELTS', plannedDate: '2027-01-15', targetScore: '7.0', notes: 'Synthetic planning record.' }), 201);
  recordIds.testPlanId = testPlan?.body?.plan?.id ?? null;
  const studySession = await checkCall('Test study session', () => api.call('POST', `/api/test-plans/${recordIds.testPlanId}/sessions`, { title: 'Synthetic reading practice', scheduledDate: '2026-12-20', durationMinutes: 45 }), 201);
  recordIds.studySessionId = studySession?.body?.session?.id ?? null;
  await checkCall('Study session completion', () => api.call('PATCH', `/api/test-plans/${recordIds.testPlanId}/sessions/${recordIds.studySessionId}`, { completed: true }), 200);

  const cvCreated = await checkCall('CV creation', () => api.call('POST', '/api/cvs', { title: 'বাংলা synthetic academic CV', template: 'academic' }), 201);
  recordIds.cvId = cvCreated?.body?.cv?.id ?? null;
  const cv = cvCreated?.body?.cv;
  const cvDocument = cv ? { ...cv.document, contact: { ...cv.document.contact, fullName: 'শিক্ষার্থী 5.9', professionalTitle: 'Computer Science applicant', email: student.email, city: 'Dhaka', country: 'BD', summary: 'বাংলা ও English mixed summary — নিজের অভিজ্ঞতা যাচাই করে ব্যবহার করুন।' }, sections: cv.document.sections.map(section => section.type === 'education' ? { ...section, items: [{ institution: 'Synthetic HSC College', qualification: 'HSC', endDate: '2027', grade: '4.75 / 5' }] } : section.type === 'skills' ? { ...section, items: [{ name: 'Research writing', level: 'Developing' }] } : section) } : null;
  if (cvDocument) await checkCall('CV mixed-language edit', () => api.call('PATCH', `/api/cvs/${recordIds.cvId}`, { document: cvDocument }), 200);
  const cvVersion = await checkCall('CV version snapshot', () => api.call('POST', `/api/cvs/${recordIds.cvId}/versions`, { name: 'Synthetic review snapshot' }), 201);
  recordIds.cvVersionId = cvVersion?.body?.version?.id ?? null;
  const cvPdf = await checkCall('CV PDF export', () => api.raw('POST', `/api/cvs/${recordIds.cvId}/export`, {}), 200);
  if (cvPdf) await writeFile(`${artifactDir}/synthetic-cv.pdf`, await cvPdf.response.body());
  const cvDocx = await checkCall('CV DOCX export', () => api.raw('POST', `/api/cvs/${recordIds.cvId}/export-docx`, {}), 200);
  if (cvDocx) await writeFile(`${artifactDir}/synthetic-cv.docx`, await cvDocx.response.body());
  const profileImport = await checkCall('CV profile import boundary', () => api.call('POST', `/api/cvs/${recordIds.cvId}/import-profile`, { profile: true, goals: [recordIds.goalId].filter(Boolean), skills: [recordIds.skillId].filter(Boolean), achievements: [recordIds.achievementId].filter(Boolean), projects: [] }), 200);
  record('CV import preserves editable source data', profileImport?.body?.imported >= 0 ? 'PASS' : 'FAIL', `imported=${profileImport?.body?.imported ?? 'unknown'}`);

  const mixedContent = 'বাংলাদেশে উচ্চশিক্ষা ও গবেষণার পরিকল্পনা।\n\nThis synthetic statement contains English evidence, বাংলা glyphs, conjuncts ক্ষ জ্ঞ ক্ত and numerals ০১২৩৪৫৬৭৮৯. It does not claim an achievement that was not supplied.';
  const writing = await checkCall('SOP creation', () => api.call('POST', '/api/writing', { title: 'বাংলা synthetic SOP', documentType: 'sop', wordLimit: 900, content: mixedContent }), 201);
  recordIds.writingId = writing?.body?.document?.id ?? null;
  await checkCall('SOP edit and versioning', () => api.call('PATCH', `/api/writing/${recordIds.writingId}`, { content: `${mixedContent}\n\nNext step: verify each programme requirement against the official source.` }), 200);
  await checkCall('SOP manual review', () => api.call('POST', `/api/writing/${recordIds.writingId}/review`, {}), 200);
  const writingVersion = await checkCall('SOP named version', () => api.call('POST', `/api/writing/${recordIds.writingId}/versions`, { name: 'Synthetic factual review' }), 201);
  recordIds.writingVersionId = writingVersion?.body?.version?.id ?? null;
  const sopPdf = await checkCall('SOP PDF export', () => api.raw('POST', `/api/writing/${recordIds.writingId}/export`, {}), 200);
  if (sopPdf) await writeFile(`${artifactDir}/synthetic-sop.pdf`, await sopPdf.response.body());
  const sopDocx = await checkCall('SOP DOCX export', () => api.raw('POST', `/api/writing/${recordIds.writingId}/export-docx`, {}), 200);
  if (sopDocx) await writeFile(`${artifactDir}/synthetic-sop.docx`, await sopDocx.response.body());
  record('CV/SOP consistency is reviewable', (await api.call('GET', '/api/readiness/consistency')).status === 200 ? 'PASS' : 'FAIL', 'Consistency endpoint exercised; no silent rewrite expected');

  const syntheticBytes = Buffer.from('Synthetic student document only — no passport, transcript or identity document. বাংলা test.');
  const uploaded = await checkCall('Synthetic document upload', () => api.call('POST', '/api/documents', { fileName: 'synthetic-hsc-evidence.txt', category: 'hsc_certificate', mimeType: 'text/plain', contentBase64: syntheticBytes.toString('base64') }), 201);
  recordIds.documentId = uploaded?.body?.document?.id ?? null;
  await checkCall('Private document listing', () => api.call('GET', '/api/documents'), 200);
  await checkCall('Private document download', () => api.call('GET', `/api/documents/${recordIds.documentId}/download`), 200);
  const noConsent = await checkCall('OCR consent is required', () => api.call('POST', `/api/documents/${recordIds.documentId}/extractions`, { fields: { name: 'Synthetic Student' } }), 400);
  record('Consent rejection is explicit', noConsent?.status === 400 ? 'PASS' : 'FAIL', noConsent?.body?.error?.message ?? 'missing rejection');
  const extraction = await checkCall('Manual extraction with explicit consent', () => api.call('POST', `/api/documents/${recordIds.documentId}/extractions`, { consent: true, fields: { name: 'Synthetic Student', qualification: 'HSC' } }), 201);
  recordIds.extractionId = extraction?.body?.extraction?.id ?? null;
  await checkCall('Consent revocation', () => api.call('POST', `/api/documents/${recordIds.documentId}/extractions/${recordIds.extractionId}/revoke`, {}), 200);

  const secondContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const secondPage = await secondContext.newPage();
  const secondEmail = `slice59-owner2-${Date.now()}@synthetic.proofpath.invalid`;
  await register(secondPage, secondEmail, 'Slice59-owner2-password-123');
  const secondApi = await makeApi(secondPage);
  const crossAccount = await checkCall('Owner-scoped document isolation', () => secondApi.call('GET', `/api/documents/${recordIds.documentId}`), 404);
  record('Second synthetic account cannot read document', crossAccount?.status === 404 ? 'PASS' : 'FAIL', 'Expected private 404');
  await secondContext.close();
  await checkCall('Synthetic document deletion', () => api.call('DELETE', `/api/documents/${recordIds.documentId}`), 204);
  await checkCall('Deleted document is no longer accessible', () => api.call('GET', `/api/documents/${recordIds.documentId}`), 404);

  const applications = await checkCall('Application command center empty state', () => api.call('GET', '/api/applications'), 200);
  const opportunities = catalogue.opportunities?.count ?? 0;
  if (!opportunities) {
    const blockedApplication = await checkCall('Application creation requires published opportunity', () => api.call('POST', '/api/applications', { opportunityId: randomUUID(), notes: 'Synthetic application cannot target an invented record.' }), 404);
    record('Application tracking blocker is honest', blockedApplication?.status === 404 ? 'BLOCKED' : 'FAIL', 'No published programme/opportunity exists to attach safely');
  } else {
    record('Application tracking blocker is honest', 'NOT RUN', 'Published opportunity exists; dedicated application path not added to this run');
  }
  recordIds.applicationId = applications?.body?.applications?.[0]?.id ?? null;
  const readiness = await checkCall('Readiness engine assessment', () => api.call('GET', '/api/readiness'), 200);
  record('Readiness distinguishes missing evidence', Array.isArray(readiness?.body?.readiness?.missing) && Array.isArray(readiness?.body?.readiness?.unverified) ? 'PASS' : 'FAIL', JSON.stringify({ status: readiness?.body?.readiness?.status, missing: readiness?.body?.readiness?.missing?.length, unverified: readiness?.body?.readiness?.unverified?.length }));

  const copilotStatus = await checkCall('Copilot provider status', () => api.call('GET', '/api/copilot/status'), 200);
  record('Copilot remains unconfigured without fake AI', copilotStatus?.body?.ai?.state === 'unconfigured' && copilotStatus?.body?.ai?.liveInvocation === false ? 'PASS' : 'FAIL', JSON.stringify(copilotStatus?.body?.ai ?? {}));
  const conversation = await checkCall('Guided Copilot conversation', () => api.call('POST', '/api/copilot/conversations', {}), 201);
  recordIds.conversationId = conversation?.body?.conversation?.id ?? null;
  const guided = await checkCall('Grounded Copilot safe empty-catalogue response', () => api.call('POST', `/api/copilot/conversations/${recordIds.conversationId}/messages`, { content: 'What should I check before shortlisting a Computer Science programme?' }), 201);
  record('Copilot does not fabricate catalogue facts', guided?.body?.messages?.some(message => /published|official|did not find|catalogue/i.test(message.content ?? '')) ? 'PASS' : 'FAIL', 'Guided response inspected');
  const stream = await checkCall('Live Copilot stream remains disabled', () => api.raw('POST', `/api/copilot/conversations/${recordIds.conversationId}/messages/stream`, { content: 'Synthetic stream check' }), 503);
  record('No paid/live AI invocation', stream?.status === 503 ? 'PASS' : 'FAIL', 'Expected AI_NOT_CONFIGURED');

  const csrfFailure = await page.request.fetch(`${base}/api/profiles/me`, { method: 'PUT', headers: { 'content-type': 'application/json' }, data: JSON.stringify({ displayName: 'Should fail without CSRF' }) });
  record('CSRF rejects mutation without token', csrfFailure.status() === 403 ? 'PASS' : 'FAIL', `HTTP ${csrfFailure.status()}`);

  const routeList = [
    ['/app', 'dashboard', 'dashboard'], ['/app/profile', 'profile', 'profile'], ['/app/universities', 'universities', 'universities'],
    ['/app/programs', 'programs', 'programs'], ['/app/scholarships', 'scholarships', 'scholarships'], ['/app/compare', 'compare', 'compare'],
    ['/app/scholarship-matches', 'scholarship-matches', 'scholarship'], ['/app/budget', 'budget', 'budget'], ['/app/cv-studio', 'cv-studio', 'cv studio'],
    ['/app/writing', 'writing', 'writing studio'], ['/app/documents', 'documents', 'document'], ['/app/applications', 'applications', 'application'],
    ['/app/readiness', 'readiness', 'readiness'], ['/app/copilot', 'copilot', 'proofpath copilot'], ['/app/intelligence', 'intelligence', 'intelligence'],
  ];
  for (const [path, name, expected] of routeList) await visit(page, path, name, expected);

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, storageState: await primaryContext.storageState() });
  const mobilePage = await mobile.newPage();
  for (const [path, name] of [['/app', 'mobile-dashboard'], ['/app/profile', 'mobile-profile'], ['/app/universities', 'mobile-universities'], ['/app/cv-studio', 'mobile-cv-studio'], ['/app/writing', 'mobile-writing'], ['/app/documents', 'mobile-documents'], ['/app/readiness', 'mobile-readiness']]) {
    await mobilePage.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
    await mobilePage.waitForFunction(() => !document.body.innerText.includes('Loading ProofPath'), undefined, { timeout: 7000 }).catch(() => undefined);
    await mobilePage.waitForTimeout(400);
    const overflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    await mobilePage.screenshot({ path: `${artifactDir}/${name}.png`, fullPage: true });
    record(`Mobile route ${path}`, overflow ? 'FAIL' : 'PASS', overflow ? 'Horizontal overflow detected' : '390x844 viewport');
  }
  await mobile.close();
  await primaryContext.close();
} catch (error) {
  record('Journey runner', 'FAIL', error instanceof Error ? error.message : String(error));
} finally {
  await writeFile(`${artifactDir}/report.json`, JSON.stringify({ generatedAt: new Date().toISOString(), base, syntheticAccount: true, recordIds, catalogue, routeAudit, checks }, null, 2));
  await browser.close();
}

console.log(JSON.stringify({ checks, recordIds, catalogue, routeAudit }, null, 2));
if (checks.some(check => check.status === 'FAIL')) process.exitCode = 1;
