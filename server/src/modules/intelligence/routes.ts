import { Router } from 'express';
import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { db } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, query } from '../../lib.js';
import { evaluateMatch, type MatchPreferences } from './matching.js';
import { evaluateEligibility, type EligibilityRule, type StudentEligibilityProfile } from './eligibility.js';

const router = Router();
router.use(requireAuth);

function preferencesFrom(row: any): MatchPreferences {
  return { countryCode: row?.preferred_countries?.[0] ?? row?.country_code ?? null, degreeLevel: row?.degree_level ?? null, subject: row?.subject ?? null, entryYear: row?.entry_year ?? null, annualBudget: row?.annual_budget == null ? null : Number(row.annual_budget), budgetCurrency: row?.budget_currency ?? null, studyMode: row?.study_mode ?? 'any', englishTest: row?.english_test ?? null, englishScore: row?.english_score ?? null };
}

async function computeMatches(userId: string, overrides: Partial<MatchPreferences> = {}) {
  const [profile, pathfinder] = await Promise.all([
    query<any>`SELECT country_code,nationality_code,education_level FROM student_profiles WHERE user_id=${userId}`,
    query<any>`SELECT degree_level,subject,preferred_countries,entry_year,annual_budget,budget_currency,study_mode,english_test,english_score FROM pathfinder_preferences WHERE user_id=${userId}`,
  ]);
  const prefs = { ...preferencesFrom({ ...(profile[0] ?? {}), ...(pathfinder[0] ?? {}) }), ...Object.fromEntries(Object.entries(overrides).filter(([, value]) => value !== undefined)) } as MatchPreferences;
  const countryFilter = prefs.countryCode == null || prefs.countryCode === '' ? null : String(prefs.countryCode).toUpperCase();
  const degreeFilter = prefs.degreeLevel == null || prefs.degreeLevel === '' ? null : String(prefs.degreeLevel);
  const subjectFilter = prefs.subject == null || prefs.subject === '' ? null : `%${String(prefs.subject)}%`;
  const entryYear = Number(prefs.entryYear) || 0;
  const rows = await query<any>`SELECT p.id,p.official_title,p.degree_level,p.subject,p.duration_months,p.tuition_amount,p.tuition_currency,p.tuition_period,p.entry_year,p.study_mode,p.verification_status,u.id AS university_id,u.official_name AS university_name,u.country_code,u.city,src.url AS source_url,src.title AS source_title,src.checked_at,src.freshness_status,(SELECT json_agg(json_build_object('label',ar.label,'requirement_type',ar.requirement_type,'value_number',ar.value_number,'unit',ar.unit,'verification_status',ar.verification_status) ORDER BY ar.label) FROM admission_requirements ar WHERE ar.program_id=p.id AND (ar.entry_year IS NULL OR ${entryYear}=0 OR ar.entry_year=${entryYear})) AS requirements FROM academic_programs p JOIN universities u ON u.id=p.university_id JOIN LATERAL (SELECT url,title,checked_at,freshness_status FROM university_sources WHERE program_id=p.id AND source_type='official' ORDER BY checked_at DESC NULLS LAST,created_at DESC LIMIT 1) src ON true WHERE p.status='published' AND u.status='published' AND (${countryFilter == null} OR u.country_code=${countryFilter ?? ''}) AND (${degreeFilter == null} OR lower(p.degree_level)=lower(${degreeFilter ?? ''})) AND (${subjectFilter == null} OR p.subject ILIKE ${subjectFilter ?? ''}) ORDER BY p.verification_status='officially_verified' DESC,p.official_title LIMIT 100`;
  const matches = rows.map(row => {
    const result = evaluateMatch({ countryCode: row.country_code, degreeLevel: row.degree_level, subject: row.subject, entryYear: row.entry_year, tuitionAmount: row.tuition_amount, tuitionCurrency: row.tuition_currency, studyMode: row.study_mode, verificationStatus: row.verification_status, sourceFreshness: row.freshness_status, requirements: Array.isArray(row.requirements) ? row.requirements : [] }, prefs);
    return { ...row, requirements: Array.isArray(row.requirements) ? row.requirements : [], ...result, saved: false };
  });
  return { matches, preferences: prefs };
}

router.get('/matches', asyncRoute(async (req, res) => {
  const result = await computeMatches(req.user!.id, { countryCode: typeof req.query.country === 'string' ? req.query.country.toUpperCase() : undefined, degreeLevel: typeof req.query.degree === 'string' ? req.query.degree : undefined, subject: typeof req.query.subject === 'string' ? req.query.subject : undefined });
  res.json({ ...result, policy: 'Scores explain catalogue fit only; they are not admission probability and missing information is never treated as eligibility.' });
}));

router.post('/eligibility/evaluate', requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({
    targetType: z.enum(['program', 'scholarship_track']),
    targetId: z.string().uuid(),
    qualificationType: z.enum(['hsc', 'diploma', 'a_level', 'ib', 'bachelors', 'masters', 'other', 'unknown']).nullable().optional(),
    qualificationName: z.string().trim().max(160).nullable().optional(),
    gradeValue: z.number().finite().min(0).nullable().optional(),
    gradeScale: z.number().finite().positive().nullable().optional(),
    subjects: z.array(z.string().trim().min(1).max(120)).max(40).optional(),
    englishTest: z.string().trim().max(40).nullable().optional(),
    englishScore: z.number().finite().min(0).nullable().optional(),
    age: z.number().int().min(0).max(120).nullable().optional(),
    degreeLevel: z.string().trim().max(80).nullable().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a valid catalogue target and qualification profile.');
  const data = parsed.data;
  const profileRows = await query<any>`SELECT nationality_code,country_code,education_level,gpa,gpa_scale FROM student_profiles WHERE user_id=${req.user!.id}`;
  const profile: StudentEligibilityProfile = { nationalityCode: profileRows[0]?.nationality_code ?? profileRows[0]?.country_code ?? null, residenceCountryCode: profileRows[0]?.country_code ?? null, qualificationType: data.qualificationType ?? null, qualificationName: data.qualificationName ?? profileRows[0]?.education_level ?? null, gradeValue: data.gradeValue ?? (profileRows[0]?.gpa == null ? null : Number(profileRows[0].gpa)), gradeScale: data.gradeScale ?? (profileRows[0]?.gpa_scale == null ? null : Number(profileRows[0].gpa_scale)), subjects: data.subjects ?? [], englishTest: data.englishTest ?? null, englishScore: data.englishScore ?? null, age: data.age ?? null, degreeLevel: data.degreeLevel ?? null };
  const rules = data.targetType === 'program'
    ? await query<any>`SELECT r.rule_type,r.operator,r.value_state,r.value_json AS value,r.value_text,r.verification_status,r.checked_at,r.education_source_id AS source_id,snap.snapshot_sha256,snap.captured_at FROM catalogue_eligibility_rules r LEFT JOIN LATERAL (SELECT snapshot_sha256,captured_at FROM intelligence_source_snapshots WHERE education_source_id=r.education_source_id ORDER BY captured_at DESC LIMIT 1) snap ON true WHERE r.program_id=${data.targetId}`
    : await query<any>`SELECT r.rule_type,r.operator,r.value_state,r.value_json AS value,r.value_text,r.verification_status,r.checked_at,r.scholarship_source_id AS source_id,snap.snapshot_sha256,snap.captured_at FROM catalogue_eligibility_rules r LEFT JOIN LATERAL (SELECT snapshot_sha256,captured_at FROM intelligence_source_snapshots WHERE scholarship_source_id=r.scholarship_source_id ORDER BY captured_at DESC LIMIT 1) snap ON true WHERE r.scholarship_track_id=${data.targetId}`;
  const normalizedRules: EligibilityRule[] = rules.map((rule: any) => ({ ruleType: rule.rule_type, operator: rule.operator, valueState: rule.value_state, value: rule.value ?? rule.value_text ?? null, sourceId: rule.source_id, sourceSha256: rule.snapshot_sha256, checkedAt: rule.checked_at ?? rule.captured_at, verificationStatus: rule.verification_status }));
  res.json({ target: { type: data.targetType, id: data.targetId }, eligibility: evaluateEligibility(profile, normalizedRules), persisted: false, policy: 'Eligibility is a deterministic screening result based on current structured evidence. It is not an admission, scholarship or visa decision.' });
}));

router.post('/matches/run', requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({ countryCode: z.string().length(2).toUpperCase().nullable().optional(), degreeLevel: z.string().trim().max(80).nullable().optional(), subject: z.string().trim().max(120).nullable().optional(), entryYear: z.number().int().min(2000).max(2100).nullable().optional(), annualBudget: z.number().finite().nonnegative().nullable().optional(), budgetCurrency: z.string().length(3).toUpperCase().nullable().optional(), studyMode: z.enum(['any', 'on-campus', 'online']).nullable().optional(), englishTest: z.string().max(20).nullable().optional(), englishScore: z.string().max(24).nullable().optional() }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide valid matching preferences.');
  const result = await computeMatches(req.user!.id, parsed.data);
  for (const match of result.matches.slice(0, 25)) await query`INSERT INTO intelligence_match_runs(user_id,subject_type,subject_id,score,eligibility_status,breakdown) VALUES(${req.user!.id},'program',${match.id},${match.score},${match.eligibilityStatus},${JSON.stringify({ breakdown: match.breakdown, reasons: match.matchingReasons, missing: match.missingRequirements, conflicts: match.conflictingEvidence, nextActions: match.requiredNextActions })}::jsonb)`;
  res.status(201).json({ ...result, storedRuns: Math.min(result.matches.length, 25), policy: 'Scores explain catalogue fit only; they are not admission probability.' });
}));

router.get('/alerts', asyncRoute(async (req, res) => { const rows = await query`SELECT id,title,body,notification_key,read_at,created_at FROM notifications WHERE user_id=${req.user!.id} ORDER BY created_at DESC LIMIT 100`; res.json({ notifications: rows }); }));

router.post('/alerts/run', requireCsrf, asyncRoute(async (req, res) => {
  const prefs = await query<any>`SELECT reminder_days,deadline_alerts,scholarship_alerts,source_freshness_alerts FROM user_preferences WHERE user_id=${req.user!.id}`;
  const settings = prefs[0] ?? { reminder_days: [30, 14, 7, 3, 1], deadline_alerts: true, scholarship_alerts: true, source_freshness_alerts: true };
  let created = 0;
  if (settings.deadline_alerts) {
    const tasks = await query<any>`SELECT id,title,due_at FROM application_tasks WHERE user_id=${req.user!.id} AND completed_at IS NULL AND due_at IS NOT NULL AND due_at::date BETWEEN current_date AND current_date + 365`;
    for (const task of tasks) { const days = Math.ceil((new Date(task.due_at).getTime() - Date.now()) / 86400000); if (!settings.reminder_days.includes(days)) continue; const row = await query`INSERT INTO notifications(user_id,title,body,notification_key) VALUES(${req.user!.id},'Deadline reminder',${`${task.title} is due in ${days} day${days === 1 ? '' : 's'}.`},${`deadline:${task.id}:${days}`}) ON CONFLICT DO NOTHING RETURNING id`; created += row.length; }
  }
  if (settings.scholarship_alerts) {
    const awards = await query<any>`SELECT s.id,s.title,s.deadline FROM student_scholarship_shortlist ss JOIN scholarships s ON s.id=ss.scholarship_id WHERE ss.user_id=${req.user!.id} AND s.status='published' AND s.deadline IS NOT NULL AND s.deadline>=current_date AND s.deadline<=current_date+interval '45 days'`;
    for (const award of awards) { const row = await query`INSERT INTO notifications(user_id,title,body,notification_key) VALUES(${req.user!.id},'Scholarship deadline approaching',${`${award.title} has a published deadline of ${award.deadline}. Recheck the official source before applying.`},${`scholarship:${award.id}:${award.deadline}`}) ON CONFLICT DO NOTHING RETURNING id`; created += row.length; }
  }
  if (settings.source_freshness_alerts) {
    const stale = await query<any>`SELECT s.id,s.title FROM university_sources s JOIN pathfinder_recommendations r ON r.program_id=s.program_id WHERE r.user_id=${req.user!.id} AND (s.next_review_at<=now() OR s.freshness_status IN ('official_source_not_recent','unavailable')) LIMIT 20`;
    for (const source of stale) { const row = await query`INSERT INTO notifications(user_id,title,body,notification_key) VALUES(${req.user!.id},'Source freshness warning',${`${source.title} needs a fresh official-source review before you rely on it.`},${`freshness:education:${source.id}`}) ON CONFLICT DO NOTHING RETURNING id`; created += row.length; }
  }
  res.status(201).json({ created, message: created ? 'New private alerts created without duplicates.' : 'No new alerts were due.' });
}));

export const adminIntelligenceRouter = Router();
adminIntelligenceRouter.use(requireAdmin);
adminIntelligenceRouter.get('/research-queue', asyncRoute(async (_req, res) => {
  const [education, scholarships, reviews] = await Promise.all([
    query`SELECT id,url,title,official_organization,freshness_status,checked_at,next_review_at FROM university_sources WHERE next_review_at<=now() OR freshness_status IN ('official_source_not_recent','unavailable') ORDER BY next_review_at NULLS FIRST LIMIT 200`,
    query`SELECT id,url,title,official_organization,freshness_status,checked_at,next_review_at FROM scholarship_sources WHERE next_review_at<=now() OR freshness_status IN ('official_source_not_recent','unavailable') ORDER BY next_review_at NULLS FIRST LIMIT 200`,
    query`SELECT record_type,record_id,verification_status,finding,audited_at FROM catalogue_publication_audit ORDER BY audited_at DESC LIMIT 100`,
  ]);
  res.json({ education, scholarships, publicationAudit: reviews });
}));

adminIntelligenceRouter.post('/source-snapshots', requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({ sourceFamily: z.enum(['education', 'scholarship']), sourceId: z.string().uuid(), snapshotSha256: z.string().regex(/^[0-9a-f]{64}$/), changeSummary: z.string().trim().max(2000).default('') }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a source family, source id and lowercase SHA-256 snapshot hash.');
  const x = parsed.data;
  const source = x.sourceFamily === 'education' ? await query`SELECT id FROM university_sources WHERE id=${x.sourceId}` : await query`SELECT id FROM scholarship_sources WHERE id=${x.sourceId}`;
  if (!source.length) throw Object.assign(new Error('Source not found'), { status: 404 });
  const previous = x.sourceFamily === 'education' ? await query<any>`SELECT snapshot_sha256 FROM intelligence_source_snapshots WHERE education_source_id=${x.sourceId} ORDER BY captured_at DESC LIMIT 1` : await query<any>`SELECT snapshot_sha256 FROM intelligence_source_snapshots WHERE scholarship_source_id=${x.sourceId} ORDER BY captured_at DESC LIMIT 1`;
  const changed = Boolean(previous[0] && previous[0].snapshot_sha256 !== x.snapshotSha256);
  const inserted = x.sourceFamily === 'education' ? await query`INSERT INTO intelligence_source_snapshots(education_source_id,snapshot_sha256,changed_from_previous,change_summary,captured_by) VALUES(${x.sourceId},${x.snapshotSha256},${changed},${x.changeSummary},${req.user!.id}) RETURNING id,captured_at,changed_from_previous` : await query`INSERT INTO intelligence_source_snapshots(scholarship_source_id,snapshot_sha256,changed_from_previous,change_summary,captured_by) VALUES(${x.sourceId},${x.snapshotSha256},${changed},${x.changeSummary},${req.user!.id}) RETURNING id,captured_at,changed_from_previous`;
  if (changed) {
    if (x.sourceFamily === 'education') { await db.execute(sql`UPDATE university_sources SET freshness_status='official_source_not_recent' WHERE id=${x.sourceId}`); await db.execute(sql`INSERT INTO catalogue_source_reviews(education_source_id,outcome,next_review_at,reviewed_by,evidence_note,snapshot_sha256) VALUES(${x.sourceId},'needs_review',now(),${req.user!.id},${x.changeSummary},${x.snapshotSha256})`); }
    else { await db.execute(sql`UPDATE scholarship_sources SET freshness_status='official_source_not_recent' WHERE id=${x.sourceId}`); await db.execute(sql`INSERT INTO catalogue_source_reviews(scholarship_source_id,outcome,next_review_at,reviewed_by,evidence_note,snapshot_sha256) VALUES(${x.sourceId},'needs_review',now(),${req.user!.id},${x.changeSummary},${x.snapshotSha256})`); }
  }
  res.status(201).json({ snapshot: inserted[0], changed, reviewRequired: changed });
}));

export default router;
