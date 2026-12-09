import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { db } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, notFound, query } from '../../lib.js';

const router = Router(); router.use(requireAuth);
const assess = async (userId: string, applicationId: string | null = null, persist = false) => {
  const [profile, cvs, writings, documents, apps] = await Promise.all([
    query<any>`SELECT display_name,country_code,education_level,graduation_year FROM student_profiles WHERE user_id=${userId}`,
    query<any>`SELECT id,title,document FROM student_cvs WHERE user_id=${userId} AND archived_at IS NULL ORDER BY updated_at DESC`,
    query<any>`SELECT id,title,document_type,content,word_limit FROM writing_documents WHERE user_id=${userId} AND archived_at IS NULL ORDER BY updated_at DESC`,
    query<any>`SELECT id,file_name,category,expires_at FROM student_documents WHERE user_id=${userId} AND deleted_at IS NULL`,
    applicationId ? query<any>`SELECT id,status,application_deadline FROM applications WHERE user_id=${userId} AND id=${applicationId} ORDER BY updated_at DESC LIMIT 20` : query<any>`SELECT id,status,application_deadline FROM applications WHERE user_id=${userId} ORDER BY updated_at DESC LIMIT 20`,
  ]);
  const completed: string[] = []; const missing: string[] = []; const unverified: string[] = []; const conflicts: string[] = []; const nextSteps: string[] = [];
  const profileRow = profile[0];
  if (profileRow?.display_name) completed.push('Student identity'); else missing.push('Student identity');
  if (profileRow?.education_level && profileRow?.graduation_year) completed.push('Academic profile'); else missing.push('Academic profile and graduation year');
  if (cvs.length) completed.push('CV draft'); else missing.push('CV draft');
  if (writings.length) completed.push('Application writing draft'); else missing.push('Statement or motivation draft');
  if (documents.some((d: any) => ['transcript','hsc_certificate','bachelors_document'].includes(d.category))) completed.push('Academic document'); else missing.push('Academic document');
  if (documents.some((d: any) => d.category === 'english_test')) completed.push('English evidence'); else unverified.push('English language evidence');
  if (applicationId) {
    const app = apps[0];
    if (!app) throw notFound('Application not found.');
    if (app?.application_deadline) completed.push('Application deadline recorded'); else missing.push('Application deadline');
    if (app?.status === 'submitted') completed.push('Student-confirmed submission'); else nextSteps.push('Confirm submission only after the external portal accepts the application.');
  }
  const expired = documents.filter((d: any) => d.expires_at && new Date(d.expires_at).getTime() < Date.now());
  if (expired.length) { conflicts.push(`${expired.length} document${expired.length === 1 ? '' : 's'} expired`); nextSteps.push('Replace expired documents and review their issue dates.'); }
  if (missing.length) nextSteps.push('Add the missing records before treating this application as ready.');
  if (unverified.length) nextSteps.push('Confirm the official source or upload evidence; unknown is not the same as complete.');
  const status = conflicts.length ? 'NEEDS_ATTENTION' : !completed.length ? 'NOT_ESTABLISHED' : missing.length ? 'INCOMPLETE' : unverified.length ? 'NEEDS_ATTENTION' : 'READY';
  const result = { status, completed, missing, unverified, conflicts, nextSteps, applicationId, evaluatedAt: new Date().toISOString(), policy: 'Readiness is a preparation status, not admission probability.' };
  if (persist) await query`INSERT INTO readiness_assessments(user_id,application_id,status,completed,missing,unverified,conflicts,next_steps) VALUES(${userId},${applicationId},${status},${JSON.stringify(completed)}::jsonb,${JSON.stringify(missing)}::jsonb,${JSON.stringify(unverified)}::jsonb,${JSON.stringify(conflicts)}::jsonb,${JSON.stringify(nextSteps)}::jsonb)`;
  return result;
};

router.get('/', asyncRoute(async (req, res) => { const applicationId = typeof req.query.applicationId === 'string' ? req.query.applicationId : null; res.json({ readiness: await assess(req.user!.id, applicationId), persisted: false }); }));
router.post('/assess', requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({ applicationId: z.string().uuid().nullable().optional(), requestKey: z.string().trim().min(8).max(160).optional() }).safeParse(req.body ?? {});
  if (!parsed.success) throw Object.assign(new Error('Provide a valid application id and idempotency key.'), { status: 400, code: 'READINESS_REQUEST_INVALID' });
  const applicationId = parsed.data.applicationId ?? null;
  const requestKey = parsed.data.requestKey ?? randomUUID();
  const readiness = await assess(req.user!.id, applicationId);
  try {
    const outcome = await db.transaction(async (tx) => {
      // The unique expression in migration 0034 makes this insert safe under
      // concurrent retries; ON CONFLICT avoids an unhandled duplicate error.
      const inserted = await tx.execute(sql`INSERT INTO readiness_assessments(user_id,application_id,status,completed,missing,unverified,conflicts,next_steps,request_key) VALUES(${req.user!.id},${applicationId},${readiness.status},${JSON.stringify(readiness.completed)}::jsonb,${JSON.stringify(readiness.missing)}::jsonb,${JSON.stringify(readiness.unverified)}::jsonb,${JSON.stringify(readiness.conflicts)}::jsonb,${JSON.stringify(readiness.nextSteps)}::jsonb,${requestKey}) ON CONFLICT DO NOTHING RETURNING id,created_at`);
      if (!inserted.rows.length) {
        const existing = await tx.execute(sql`SELECT id,status,completed,missing,unverified,conflicts,next_steps,created_at FROM readiness_assessments WHERE user_id=${req.user!.id} AND request_key=${requestKey} AND application_id IS NOT DISTINCT FROM ${applicationId}::uuid ORDER BY created_at DESC LIMIT 1`);
        if (!existing.rows.length) throw Object.assign(new Error('A concurrent readiness request could not be reconciled.'), { status: 503, code: 'READINESS_IDEMPOTENCY_RECONCILIATION_FAILED' });
        const row = existing.rows[0] as any;
        return { readiness: { status: row.status, completed: row.completed, missing: row.missing, unverified: row.unverified, conflicts: row.conflicts, nextSteps: row.next_steps, applicationId, evaluatedAt: row.created_at, policy: 'Readiness is a preparation status, not admission probability.' }, duplicate: true, assessmentId: row.id };
      }
      const row = inserted.rows[0] as any;
      await tx.execute(sql`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'readiness.assessed','readiness_assessment',${row.id},${JSON.stringify({ applicationId, requestKey, status: readiness.status })}::jsonb)`);
      return { readiness, duplicate: false, assessmentId: row.id };
    });
    return res.status(outcome.duplicate ? 200 : 201).json({ ...outcome, persisted: true, requestKey });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === '42703' || code === '42P01') throw Object.assign(new Error('Readiness persistence schema is unavailable; no assessment was recorded.'), { status: 503, code: 'READINESS_SCHEMA_UNAVAILABLE' });
    throw error;
  }
}));
router.get('/consistency', asyncRoute(async (req, res) => {
  const [profile, cvs, writings] = await Promise.all([query<any>`SELECT display_name,institution,graduation_year FROM student_profiles WHERE user_id=${req.user!.id}`, query<any>`SELECT id,title,document FROM student_cvs WHERE user_id=${req.user!.id} AND archived_at IS NULL`, query<any>`SELECT id,title,content FROM writing_documents WHERE user_id=${req.user!.id} AND archived_at IS NULL`]);
  const p = profile[0] ?? {}; const conflicts: any[] = [];
  for (const cv of cvs) { const contact = cv.document?.contact ?? {}; const education = (cv.document?.sections ?? []).find((section: any) => section.type === 'education'); const first = education?.items?.[0]; if (p.display_name && contact.fullName && p.display_name !== contact.fullName) conflicts.push({ field: 'full name', profile: p.display_name, document: contact.fullName, source: cv.title }); if (p.institution && first?.institution && p.institution !== first.institution) conflicts.push({ field: 'institution', profile: p.institution, document: first.institution, source: cv.title }); if (p.graduation_year && first?.endDate && String(p.graduation_year) !== String(first.endDate).slice(0,4)) conflicts.push({ field: 'graduation year', profile: String(p.graduation_year), document: first.endDate, source: cv.title }); }
  const unsupported = writings.flatMap((writing: any) => /I have (?:won|published|worked|led)/i.test(writing.content) ? [{ field: 'unsupported claim review', document: writing.title, message: 'Confirm this claim against your own evidence before using it.' }] : []);
  res.json({ status: conflicts.length || unsupported.length ? 'NEEDS_ATTENTION' : 'NO_CONFLICTS_FOUND', conflicts: [...conflicts, ...unsupported], policy: 'Suggestions never silently modify profile or documents.' });
}));
export default router;
