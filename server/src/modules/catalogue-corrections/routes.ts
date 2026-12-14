import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, pool } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, forbidden, notFound, query, requireUuid } from '../../lib.js';

const recordTypes = ['university', 'program', 'scholarship'] as const;
const issueTypes = ['incorrect_information', 'broken_official_source', 'outdated_information', 'conflicting_information'] as const;
const reportStatuses = ['submitted', 'under_review', 'resolved', 'not_actionable'] as const;
type RecordType = typeof recordTypes[number];
type ReportStatus = typeof reportStatuses[number];
const recordType = (value: unknown): RecordType => {
  const parsed = z.enum(recordTypes).safeParse(Array.isArray(value) ? value[0] : value);
  if (!parsed.success) throw badRequest('Choose a valid published catalogue record type.');
  return parsed.data;
};
const recordSql: Record<RecordType, { target: string; source: string; foreignKey: string; title: string; recordJoin: string; sourceJoin: string }> = {
  university: { target: 'universities', source: 'university_sources', foreignKey: 'university_id', title: 'official_name', recordJoin: "SELECT id FROM universities WHERE id=$1 AND status='published'", sourceJoin: "SELECT id,source_type FROM university_sources WHERE id=$1 AND university_id=$2" },
  program: { target: 'academic_programs', source: 'university_sources', foreignKey: 'program_id', title: 'official_title', recordJoin: "SELECT p.id FROM academic_programs p JOIN universities u ON u.id=p.university_id WHERE p.id=$1 AND p.status='published' AND u.status='published'", sourceJoin: "SELECT id,source_type FROM university_sources WHERE id=$1 AND program_id=$2" },
  scholarship: { target: 'scholarships', source: 'scholarship_sources', foreignKey: 'scholarship_id', title: 'title', recordJoin: "SELECT id FROM scholarships WHERE id=$1 AND status='published'", sourceJoin: "SELECT id,source_type FROM scholarship_sources WHERE id=$1 AND scholarship_id=$2" },
};

const submissionLimit = rateLimit({
  windowMs: 60 * 60_000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.user?.id ?? ipKeyGenerator(req.ip ?? 'unknown'),
  message: { error: { code: 'CORRECTION_REPORT_RATE_LIMITED', message: 'Too many correction reports. Please try again later.' } },
});

export const catalogueCorrectionRouter = Router();
const submissionSchema = z.object({
  recordType: z.enum(recordTypes),
  recordId: z.string().uuid(),
  issueType: z.enum(issueTypes),
  fieldName: z.string().trim().min(1).max(120).nullable().optional(),
  sourceId: z.string().uuid().nullable().optional(),
  explanation: z.string().trim().min(20).max(2000),
}).strict();

catalogueCorrectionRouter.get('/status', asyncRoute(async (req, res) => {
  const type = recordType(req.query.type);
  const id = requireUuid(req.query.recordId);
  const config = recordSql[type];
  const target = await pool.query(config.recordJoin, [id]);
  if (!target.rowCount) throw notFound('Published catalogue record not found.');
  const rows = await query<{ status: ReportStatus }>`SELECT status FROM catalogue_correction_reports WHERE record_type=${type} AND record_id=${id}`;
  const status = rows.some(row => row.status === 'submitted' || row.status === 'under_review') ? 'under_review' : rows.length ? 'reviewed' : 'not_reported';
  res.json({ status });
}));

catalogueCorrectionRouter.get('/mine', requireAuth, asyncRoute(async (req, res) => {
  const type = req.query.type === undefined ? null : recordType(req.query.type);
  const id = req.query.recordId === undefined ? null : requireUuid(req.query.recordId);
  const rows = await pool.query(`SELECT r.id,r.record_type,r.record_id,r.issue_type,r.field_name,r.source_id,r.explanation,r.status,r.submitted_at,r.updated_at,
    COALESCE((SELECT json_agg(json_build_object('event_type',e.event_type,'from_status',e.from_status,'to_status',e.to_status,'created_at',e.created_at) ORDER BY e.created_at,e.id) FROM catalogue_correction_report_events e WHERE e.report_id=r.id),'[]'::json) AS history
    FROM catalogue_correction_reports r WHERE r.submitted_by=$1 AND ($2::text IS NULL OR r.record_type=$2) AND ($3::uuid IS NULL OR r.record_id=$3) ORDER BY r.submitted_at DESC LIMIT 100`,
    [req.user!.id, type, id],
  );
  res.json({ reports: rows.rows });
}));

catalogueCorrectionRouter.post('/', requireAuth, submissionLimit, requireCsrf, asyncRoute(async (req, res) => {
  if (req.user!.role !== 'student') throw forbidden('Student accounts may submit catalogue correction reports.');
  const parsed = submissionSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a published record, correction category, specific field or source, and an explanation of at least 20 characters.');
  const input = parsed.data;
  if (input.issueType !== 'broken_official_source' && !input.fieldName) throw badRequest('Choose the catalogue field related to this report.');
  if (input.issueType === 'broken_official_source' && !input.sourceId) throw badRequest('Choose the official source that appears to be broken.');
  const config = recordSql[input.recordType];
  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query('BEGIN'); inTransaction = true;
    const target = await client.query(config.recordJoin, [input.recordId]);
    if (!target.rowCount) throw notFound('Published catalogue record not found.');
    if (input.sourceId) {
      const source = await client.query(config.sourceJoin, [input.sourceId, input.recordId]);
      if (!source.rowCount) throw badRequest('Choose a source attached to this exact catalogue record.');
      if (input.issueType === 'broken_official_source' && source.rows[0].source_type !== 'official') throw badRequest('A broken-source report must reference an official source.');
    }
    const inserted = await client.query(
      'INSERT INTO catalogue_correction_reports(record_type,record_id,issue_type,field_name,source_id,explanation,submitted_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,status,submitted_at',
      [input.recordType, input.recordId, input.issueType, input.fieldName ?? null, input.sourceId ?? null, input.explanation, req.user!.id],
    );
    const report = inserted.rows[0];
    await client.query("INSERT INTO catalogue_correction_report_events(report_id,actor_id,event_type,to_status) VALUES($1,$2,'report_submitted','submitted')", [report.id, req.user!.id]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.correction_report.submitted','catalogue_correction_report',$2,$3::jsonb)", [req.user!.id, report.id, JSON.stringify({ recordType: input.recordType, recordId: input.recordId, issueType: input.issueType, fieldName: input.fieldName ?? null })]);
    await client.query('COMMIT'); inTransaction = false;
    res.status(201).json({ report: { id: report.id, status: report.status, submittedAt: report.submitted_at } });
  } catch (error) { if (inTransaction) await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}));

export const adminCatalogueCorrectionRouter = Router();
adminCatalogueCorrectionRouter.get('/', asyncRoute(async (req, res) => {
  const includeClosed = req.query.all === 'true';
  const rows = await query`SELECT r.id,r.record_type,r.record_id,r.issue_type,r.field_name,r.source_id,r.explanation,r.status,r.submitted_at,r.updated_at,
    COALESCE(u.official_name,p.official_title,s.title) AS record_title,
    COALESCE(us.url,ps.url,ss.url) AS source_url,
    submitter.email AS submitter_email,
    COALESCE((SELECT json_agg(json_build_object('id',e.id,'actor_email',actor.email,'event_type',e.event_type,'from_status',e.from_status,'to_status',e.to_status,'reviewer_note',e.reviewer_note,'created_at',e.created_at) ORDER BY e.created_at,e.id) FROM catalogue_correction_report_events e LEFT JOIN users actor ON actor.id=e.actor_id WHERE e.report_id=r.id),'[]'::json) AS history
    FROM catalogue_correction_reports r
    LEFT JOIN universities u ON r.record_type='university' AND u.id=r.record_id
    LEFT JOIN academic_programs p ON r.record_type='program' AND p.id=r.record_id
    LEFT JOIN scholarships s ON r.record_type='scholarship' AND s.id=r.record_id
    LEFT JOIN university_sources us ON r.record_type='university' AND us.id=r.source_id
    LEFT JOIN university_sources ps ON r.record_type='program' AND ps.id=r.source_id
    LEFT JOIN scholarship_sources ss ON r.record_type='scholarship' AND ss.id=r.source_id
    LEFT JOIN users submitter ON submitter.id=r.submitted_by
    WHERE (${includeClosed} OR r.status IN ('submitted','under_review')) ORDER BY r.submitted_at ASC LIMIT 200`;
  res.json({ reports: rows });
}));

const reviewSchema = z.object({ status: z.enum(['under_review', 'resolved', 'not_actionable']), reviewerNote: z.string().trim().min(10).max(2000) }).strict();
adminCatalogueCorrectionRouter.patch('/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a valid review status and a documented reviewer note.');
  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query('BEGIN'); inTransaction = true;
    const found = await client.query('SELECT id,status,record_type,record_id FROM catalogue_correction_reports WHERE id=$1 FOR UPDATE', [id]);
    if (!found.rowCount) throw notFound('Correction report not found.');
    const current = found.rows[0].status as ReportStatus;
    const next = parsed.data.status;
    const transitions: Record<ReportStatus, ReportStatus[]> = { submitted: ['under_review', 'not_actionable'], under_review: ['resolved', 'not_actionable'], resolved: ['under_review'], not_actionable: ['under_review'] };
    if (!transitions[current].includes(next)) throw badRequest(`Correction report cannot move from ${current} to ${next}.`);
    await client.query('UPDATE catalogue_correction_reports SET status=$1,updated_at=now() WHERE id=$2', [next, id]);
    await client.query("INSERT INTO catalogue_correction_report_events(report_id,actor_id,event_type,from_status,to_status,reviewer_note) VALUES($1,$2,'status_changed',$3,$4,$5)", [id, req.user!.id, current, next, parsed.data.reviewerNote]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.correction_report.reviewed','catalogue_correction_report',$2,$3::jsonb)", [req.user!.id, id, JSON.stringify({ fromStatus: current, toStatus: next, recordType: found.rows[0].record_type, recordId: found.rows[0].record_id })]);
    await client.query('COMMIT'); inTransaction = false;
    res.json({ report: { id, status: next } });
  } catch (error) { if (inTransaction) await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}));
