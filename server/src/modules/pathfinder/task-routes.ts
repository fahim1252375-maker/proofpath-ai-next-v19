import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';

const router = Router();
router.use(requireAuth);

const stageDefinitions = [
  'Discover goals & destinations', 'Select education level', 'Choose subject direction', 'Build academic profile',
  'Understand requirements', 'Plan language & standardised tests', 'Discover universities', 'Compare programmes',
  'Explore scholarships & funding', 'Estimate total expenses', 'Build an application timeline', 'Prepare academic CV',
  'Prepare SOP & statements', 'Organize documents & references', 'Submit & track applications', 'Visa & pre-departure preparation',
].map((title, index) => ({ key: `pathfinder.stage.${String(index + 1).padStart(2, '0')}`, order: index + 1, title }));
const stageByKey = new Map(stageDefinitions.map(stage => [stage.key, stage]));
const stageKeySchema = z.string().refine(value => stageByKey.has(value), 'Choose one of the sixteen Pathfinder stages.');
const statuses = ['not_started', 'in_progress', 'completed', 'blocked', 'cancelled'] as const;
const prioritySchema = z.enum(['low', 'normal', 'high']);
const evidenceSchema = z.string().url().max(2048).transform(value => {
  const url = new URL(value);
  url.search = '';
  url.hash = '';
  return url.toString();
}).refine(value => {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password;
}, 'Evidence references must use HTTPS and must not contain embedded credentials.');

async function updateStageProgress(client: { query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }> }, userId: string, stageKey: string) {
  const stage = stageByKey.get(stageKey)!;
  const counts = await client.query(
    `SELECT count(*) FILTER (WHERE status <> 'cancelled')::int AS active_count,
            count(*) FILTER (WHERE status = 'completed')::int AS completed_count,
            count(*) FILTER (WHERE status = 'blocked')::int AS blocked_count,
            count(*) FILTER (WHERE status IN ('in_progress','completed'))::int AS progressed_count
       FROM pathfinder_tasks WHERE user_id=$1 AND stage_key=$2`,
    [userId, stageKey],
  );
  const values = counts.rows[0];
  const status = values.active_count === 0 ? 'not_started'
    : values.completed_count === values.active_count ? 'completed'
    : values.blocked_count > 0 && values.progressed_count === 0 ? 'blocked'
      : values.progressed_count === 0 ? 'not_started' : 'in_progress';
  await client.query(
    `INSERT INTO pathfinder_milestones(user_id,milestone_key,title,description,module_path,sort_order,status,is_custom)
     VALUES($1,$2,$3,'','/app/pathfinder',$4,$5,false)
     ON CONFLICT(user_id,milestone_key) DO UPDATE SET status=EXCLUDED.status,updated_at=now()`,
    [userId, stage.key, stage.title, stage.order * 10, status],
  );
  return status;
}

router.get('/documents', asyncRoute(async (req, res) => {
  const documents = await pool.query(
    'SELECT id,file_name,category,size_bytes,expires_at,created_at FROM student_documents WHERE user_id=$1 AND deleted_at IS NULL ORDER BY created_at DESC,id LIMIT 200',
    [req.user!.id],
  );
  res.json({ documents: documents.rows, limit: 200, truncated: documents.rowCount === 200 });
}));

router.get('/', asyncRoute(async (req, res) => {
  let stageKey: string | null = null;
  if (typeof req.query.stageKey === 'string') {
    const parsed = stageKeySchema.safeParse(req.query.stageKey);
    if (!parsed.success) throw badRequest('Select a valid Pathfinder stage.');
    stageKey = parsed.data;
  }
  const result = await pool.query(
    `SELECT task.*,
            (SELECT jsonb_build_object('id',document.id,'file_name',document.file_name,'category',document.category,'size_bytes',document.size_bytes,'expires_at',document.expires_at,'created_at',document.created_at)
               FROM pathfinder_task_documents attachment
               JOIN student_documents document ON document.id=attachment.document_id AND document.user_id=attachment.user_id
              WHERE attachment.user_id=task.user_id AND attachment.task_id=task.id AND document.deleted_at IS NULL) AS evidence_document,
            coalesce((SELECT jsonb_agg(jsonb_build_object('id',prerequisite.id,'stage_key',prerequisite.stage_key,'title',prerequisite.title,'status',prerequisite.status) ORDER BY prerequisite.stage_order,prerequisite.created_at)
                        FROM pathfinder_task_dependencies dependency
                        JOIN pathfinder_tasks prerequisite ON prerequisite.id=dependency.prerequisite_task_id AND prerequisite.user_id=dependency.user_id
                       WHERE dependency.user_id=task.user_id AND dependency.task_id=task.id),'[]'::jsonb) AS prerequisites,
            NOT EXISTS (SELECT 1 FROM pathfinder_task_dependencies dependency
                         JOIN pathfinder_tasks prerequisite ON prerequisite.id=dependency.prerequisite_task_id AND prerequisite.user_id=dependency.user_id
                        WHERE dependency.user_id=task.user_id AND dependency.task_id=task.id AND prerequisite.status <> 'completed') AS is_available
       FROM pathfinder_tasks task
      WHERE task.user_id=$1 AND ($2::text IS NULL OR task.stage_key=$2)
      ORDER BY task.stage_order,task.due_date NULLS LAST,task.created_at,task.id
      LIMIT 500`,
    [req.user!.id, stageKey],
  );
  const progress = await pool.query(
    `SELECT stage_key,count(*) FILTER (WHERE status <> 'cancelled')::int AS active_count,
            count(*) FILTER (WHERE status='completed')::int AS completed_count,
            count(*) FILTER (WHERE status='blocked')::int AS blocked_count,
            min(due_date) FILTER (WHERE status NOT IN ('completed','cancelled')) AS next_due_date
       FROM pathfinder_tasks WHERE user_id=$1 GROUP BY stage_key`,
    [req.user!.id],
  );
  res.json({ tasks: result.rows, stageProgress: progress.rows, limit: 500, truncated: result.rowCount === 500 });
}));

router.post('/', requireCsrf, asyncRoute(async (req, res) => {
  const schema = z.object({
    stageKey: stageKeySchema,
    title: z.string().trim().min(2).max(180),
    description: z.string().trim().max(1200).default(''),
    priority: prioritySchema.default('normal'),
    dueDate: z.string().date().nullable().optional(),
    evidenceTitle: z.string().trim().min(2).max(240).nullable().optional(),
    evidenceUrl: evidenceSchema.nullable().optional(),
    evidenceDocumentId: z.string().uuid().nullable().optional(),
    dependsOnTaskIds: z.array(z.string().uuid()).max(20).default([]),
  }).strict().superRefine((value, context) => {
    if (new Set(value.dependsOnTaskIds).size !== value.dependsOnTaskIds.length) context.addIssue({ code: 'custom', path: ['dependsOnTaskIds'], message: 'A prerequisite task can only be selected once.' });
    const hasReference = value.evidenceTitle != null || value.evidenceUrl != null;
    if ((value.evidenceDocumentId != null) && hasReference) context.addIssue({ code: 'custom', path: ['evidenceDocumentId'], message: 'Choose either a private document or an HTTPS reference.' });
    if (value.evidenceDocumentId == null && (value.evidenceTitle == null) !== (value.evidenceUrl == null)) context.addIssue({ code: 'custom', path: ['evidenceTitle'], message: 'Provide both an evidence title and an HTTPS reference.' });
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Check the task, due date, prerequisites, and choose one evidence source.');
  const input = parsed.data;
  const stage = stageByKey.get(input.stageKey)!;
  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query('BEGIN'); inTransaction = true;
    const prerequisites = input.dependsOnTaskIds.length ? await client.query(
      'SELECT id,stage_order,status FROM pathfinder_tasks WHERE user_id=$1 AND id=ANY($2::uuid[]) FOR UPDATE',
      [req.user!.id, input.dependsOnTaskIds],
    ) : { rows: [] as Array<{ id: string; stage_order: number; status: string }> };
    if (prerequisites.rows.length !== input.dependsOnTaskIds.length) throw badRequest('Prerequisite tasks must belong to your account.');
    if (prerequisites.rows.some(task => Number(task.stage_order) > stage.order)) throw badRequest('A task can depend only on the same or an earlier Pathfinder stage.');
    const evidenceDocument = input.evidenceDocumentId ? await client.query(
      'SELECT id,file_name,category,size_bytes,expires_at,created_at FROM student_documents WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL FOR SHARE',
      [input.evidenceDocumentId, req.user!.id],
    ) : { rows: [] as any[] };
    if (input.evidenceDocumentId && !evidenceDocument.rows.length) throw badRequest('Choose an active file from your private Document Vault.');
    const created = await client.query(
      `INSERT INTO pathfinder_tasks(user_id,stage_key,stage_order,title,description,priority,due_date,evidence_title,evidence_url)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [req.user!.id, stage.key, stage.order, input.title, input.description, input.priority, input.dueDate ?? null, input.evidenceTitle ?? null, input.evidenceUrl ?? null],
    );
    const task = created.rows[0];
    if (input.evidenceDocumentId) await client.query('INSERT INTO pathfinder_task_documents(user_id,task_id,document_id) VALUES($1,$2,$3)', [req.user!.id, task.id, input.evidenceDocumentId]);
    if (input.dependsOnTaskIds.length) await client.query(
      `INSERT INTO pathfinder_task_dependencies(user_id,task_id,prerequisite_task_id)
       SELECT $1,$2,prerequisite_id FROM unnest($3::uuid[]) AS prerequisite_id`,
      [req.user!.id, task.id, input.dependsOnTaskIds],
    );
    const stageStatus = await updateStageProgress(client, req.user!.id, stage.key);
    await client.query(
      `INSERT INTO pathfinder_task_events(user_id,task_id,actor_user_id,event_type,to_status,changes)
       VALUES($1,$2,$1,'task.created',$3,$4::jsonb)`,
      [req.user!.id, task.id, task.status, JSON.stringify({ priority: task.priority, dueDate: task.due_date, prerequisiteTaskIds: input.dependsOnTaskIds, evidenceTitle: task.evidence_title, evidenceUrl: task.evidence_url, evidenceDocumentId: input.evidenceDocumentId ?? null, stageStatus })],
    );
    await client.query('COMMIT'); inTransaction = false;
    res.status(201).json({ task: { ...task, evidence_document: evidenceDocument.rows[0] ?? null, prerequisites: prerequisites.rows.map(row => ({ id: row.id, status: row.status })), is_available: prerequisites.rows.every(row => row.status === 'completed') }, stageStatus });
  } catch (error) {
    if (inTransaction) await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

router.get('/:id/events', asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const owned = await pool.query('SELECT id FROM pathfinder_tasks WHERE id=$1 AND user_id=$2', [id, req.user!.id]);
  if (!owned.rowCount) throw notFound('Pathfinder task not found.');
  const events = await pool.query('SELECT id,event_type,from_status,to_status,changes,created_at FROM pathfinder_task_events WHERE task_id=$1 AND user_id=$2 ORDER BY id', [id, req.user!.id]);
  res.json({ events: events.rows });
}));

router.patch('/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const parsed = z.object({
    title: z.string().trim().min(2).max(180).optional(),
    description: z.string().trim().max(1200).optional(),
    priority: prioritySchema.optional(),
    status: z.enum(statuses).optional(),
    dueDate: z.string().date().nullable().optional(),
    evidenceTitle: z.string().trim().min(2).max(240).nullable().optional(),
    evidenceUrl: evidenceSchema.nullable().optional(),
    evidenceDocumentId: z.string().uuid().nullable().optional(),
  }).strict().superRefine((value, context) => {
    if ((value.evidenceTitle === null) !== (value.evidenceUrl === null) && (value.evidenceTitle !== undefined || value.evidenceUrl !== undefined)) context.addIssue({ code: 'custom', path: ['evidenceTitle'], message: 'Clear or provide both the evidence title and HTTPS reference.' });
    if (value.evidenceDocumentId != null && (value.evidenceTitle != null || value.evidenceUrl != null)) context.addIssue({ code: 'custom', path: ['evidenceDocumentId'], message: 'Choose either a private document or an HTTPS reference.' });
  }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data).length) throw badRequest('Provide a valid Pathfinder task update.');
  const input = parsed.data;
  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query('BEGIN'); inTransaction = true;
    const found = await client.query('SELECT task.*,attachment.document_id AS evidence_document_id FROM pathfinder_tasks task LEFT JOIN pathfinder_task_documents attachment ON attachment.task_id=task.id AND attachment.user_id=task.user_id WHERE task.id=$1 AND task.user_id=$2 FOR UPDATE OF task', [id, req.user!.id]);
    if (!found.rowCount) throw notFound('Pathfinder task not found.');
    const before = found.rows[0];
    const nextStatus = input.status ?? before.status;
    if (['in_progress', 'completed'].includes(nextStatus)) {
      const unmet = await client.query(
        `SELECT prerequisite.id FROM pathfinder_task_dependencies dependency
         JOIN pathfinder_tasks prerequisite ON prerequisite.id=dependency.prerequisite_task_id AND prerequisite.user_id=dependency.user_id
         WHERE dependency.user_id=$1 AND dependency.task_id=$2 AND prerequisite.status <> 'completed'`,
        [req.user!.id, id],
      );
      if (unmet.rowCount) throw badRequest('Complete every prerequisite task before starting or completing this task.');
    }
    if (before.status === 'completed' && nextStatus !== 'completed') {
      const activeDependents = await client.query(
        `SELECT task.id FROM pathfinder_task_dependencies dependency
         JOIN pathfinder_tasks task ON task.id=dependency.task_id AND task.user_id=dependency.user_id
         WHERE dependency.user_id=$1 AND dependency.prerequisite_task_id=$2 AND task.status IN ('in_progress','completed')`,
        [req.user!.id, id],
      );
      if (activeDependents.rowCount) throw badRequest('Reopen dependent tasks before changing this completed prerequisite.');
    }
    let nextEvidenceDocumentId = input.evidenceDocumentId === undefined
      ? (input.evidenceTitle !== undefined || input.evidenceUrl !== undefined ? null : before.evidence_document_id)
      : input.evidenceDocumentId;
    if (input.evidenceDocumentId && input.evidenceDocumentId !== before.evidence_document_id) {
      const evidenceDocument = await client.query('SELECT id FROM student_documents WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL FOR SHARE', [input.evidenceDocumentId, req.user!.id]);
      if (!evidenceDocument.rowCount) throw badRequest('Choose an active file from your private Document Vault.');
    }
    const next = {
      title: input.title ?? before.title,
      description: input.description ?? before.description,
      priority: input.priority ?? before.priority,
      status: nextStatus,
      dueDate: input.dueDate === undefined ? before.due_date : input.dueDate,
      evidenceTitle: nextEvidenceDocumentId ? null : input.evidenceTitle === undefined ? before.evidence_title : input.evidenceTitle,
      evidenceUrl: nextEvidenceDocumentId ? null : input.evidenceUrl === undefined ? before.evidence_url : input.evidenceUrl,
    };
    if ((next.evidenceTitle == null) !== (next.evidenceUrl == null)) throw badRequest('Provide both an evidence title and an HTTPS reference, or clear both.');
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const [key, value, previous] of [
      ['title', next.title, before.title], ['description', next.description, before.description], ['priority', next.priority, before.priority],
      ['status', next.status, before.status], ['dueDate', next.dueDate, before.due_date], ['evidenceTitle', next.evidenceTitle, before.evidence_title], ['evidenceUrl', next.evidenceUrl, before.evidence_url],
      ['evidenceDocumentId', nextEvidenceDocumentId, before.evidence_document_id],
    ] as const) if (value !== previous) changes[key] = { from: previous, to: value };
    if (!Object.keys(changes).length) { await client.query('ROLLBACK'); inTransaction = false; throw badRequest('The task already has those values.'); }
    const updated = await client.query(
      `UPDATE pathfinder_tasks SET title=$1,description=$2,priority=$3,status=$4,due_date=$5,evidence_title=$6,evidence_url=$7,
              completed_at=CASE WHEN $4='completed' THEN coalesce(completed_at,now()) ELSE NULL END,updated_at=now()
        WHERE id=$8 AND user_id=$9 RETURNING *`,
      [next.title, next.description, next.priority, next.status, next.dueDate, next.evidenceTitle, next.evidenceUrl, id, req.user!.id],
    );
    if (nextEvidenceDocumentId !== before.evidence_document_id) {
      await client.query('DELETE FROM pathfinder_task_documents WHERE user_id=$1 AND task_id=$2', [req.user!.id, id]);
      if (nextEvidenceDocumentId) await client.query('INSERT INTO pathfinder_task_documents(user_id,task_id,document_id) VALUES($1,$2,$3)', [req.user!.id, id, nextEvidenceDocumentId]);
    }
    const stageStatus = await updateStageProgress(client, req.user!.id, before.stage_key);
    await client.query(
      `INSERT INTO pathfinder_task_events(user_id,task_id,actor_user_id,event_type,from_status,to_status,changes)
       VALUES($1,$2,$1,'task.updated',$3,$4,$5::jsonb)`,
      [req.user!.id, id, before.status, next.status, JSON.stringify({ ...changes, stageStatus })],
    );
    await client.query('COMMIT'); inTransaction = false;
    res.json({ task: updated.rows[0], stageStatus });
  } catch (error) {
    if (inTransaction) await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

export default router;
