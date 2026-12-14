import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, forbidden, notFound, requireUuid } from '../../lib.js';

const router = Router();
router.use(requireAuth);
router.use((_req,res,next)=>{res.setHeader('cache-control','private, no-store');next();});

const writeLimit = rateLimit({ windowMs: 15 * 60_000, limit: 80, standardHeaders: true, legacyHeaders: false });
const stages = ['new', 'contacted', 'qualified', 'consultation', 'application_support', 'converted', 'lost'] as const;
const priorities = ['low', 'normal', 'high'] as const;
const contactPermissions = ['unconfirmed', 'requested_contact', 'do_not_contact'] as const;
const leadSources = ['referral', 'agency_website', 'event', 'manual', 'other'] as const;
const roles = ['owner', 'admin', 'manager', 'counsellor', 'staff', 'analyst', 'student'] as const;
type WorkspaceRole = typeof roles[number];
type Access = { workspaceId: string; workspaceType: 'agency' | 'institution'; role: WorkspaceRole };
type Queryable = { query: (text: string, values?: any[]) => Promise<any> };

async function workspaceAccess(workspaceId: string, userId: string, runner: Queryable = pool, lock = false): Promise<Access> {
  const result = await runner.query(
    `SELECT w.id AS workspace_id,w.workspace_type,m.role
       FROM customer_workspaces w JOIN workspace_memberships m ON m.workspace_id=w.id
      WHERE w.id=$1 AND w.status='active' AND m.user_id=$2 AND m.status='active'
      ${lock ? 'FOR UPDATE OF w,m' : ''}`,
    [workspaceId, userId],
  );
  if (!result.rowCount) throw notFound('Workspace not found.');
  return { workspaceId: result.rows[0].workspace_id, workspaceType: result.rows[0].workspace_type, role: result.rows[0].role };
}

function requireAgency(access: Access) {
  if (access.workspaceType !== 'agency') throw forbidden('Agency CRM is available only in agency workspaces.');
}

function requireLeadAccess(access: Access) {
  if (!['owner', 'admin', 'manager', 'staff', 'counsellor'].includes(access.role)) throw forbidden('This workspace role cannot access individual lead records.');
}

function requireManager(access: Access) {
  if (!['owner', 'admin', 'manager'].includes(access.role)) throw forbidden('Workspace owner, admin, or manager role required.');
}

async function inWorkspaceTransaction<T>(workspaceId: string, userId: string, work: (client: PoolClient, access: Access) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const access = await workspaceAccess(workspaceId, userId, client, true);
    requireAgency(access);
    const result = await work(client, access);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function recordWorkspaceEvent(client: PoolClient, workspaceId: string, actorId: string, eventType: string, targetType: string, targetId: string, metadata: Record<string, unknown> = {}) {
  await client.query(
    'INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata) VALUES($1,$2,$3,$4,$5,$6::jsonb)',
    [workspaceId, actorId, eventType, targetType, targetId, JSON.stringify(metadata)],
  );
}

async function recordLeadActivity(client: PoolClient, workspaceId: string, leadId: string, actorId: string, activityType: string, content: string) {
  await client.query(
    'INSERT INTO workspace_agency_lead_activities(workspace_id,lead_id,actor_id,activity_type,content) VALUES($1,$2,$3,$4,$5)',
    [workspaceId, leadId, actorId, activityType, content],
  );
}

async function validateCounsellor(client: PoolClient, workspaceId: string, counsellorId: string | null) {
  if (!counsellorId) return;
  const result = await client.query(
    "SELECT 1 FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 AND role='counsellor' AND status='active' FOR SHARE",
    [workspaceId, counsellorId],
  );
  if (!result.rowCount) throw badRequest('Choose an active counsellor in this agency workspace.');
}

const leadProjection = `
  SELECT l.id,l.workspace_id,l.contact_name,l.contact_email,l.organization_name,l.source,l.stage,l.priority,
         l.contact_permission,l.interest_country,l.interest_area,l.assigned_counsellor_id,
         coalesce(nullif(p.display_name,''),split_part(u.email,'@',1)) AS assigned_counsellor_name,
         l.created_by,l.created_at,l.updated_at,
         coalesce((SELECT count(*)::int FROM workspace_agency_follow_up_tasks t WHERE t.workspace_id=l.workspace_id AND t.lead_id=l.id AND t.completed_at IS NULL),0) AS open_follow_up_count,
         coalesce((SELECT json_agg(row_to_json(recent_activity)) FROM (
           SELECT a.id,a.activity_type,a.content,a.created_at,coalesce(nullif(ap.display_name,''),split_part(au.email,'@',1)) AS actor_name
             FROM workspace_agency_lead_activities a LEFT JOIN users au ON au.id=a.actor_id LEFT JOIN student_profiles ap ON ap.user_id=au.id
            WHERE a.workspace_id=l.workspace_id AND a.lead_id=l.id ORDER BY a.created_at DESC LIMIT 8
         ) recent_activity),'[]'::json) AS activities,
         coalesce((SELECT json_agg(row_to_json(open_task)) FROM (
           SELECT t.id,t.title,t.due_at,t.completed_at,t.assigned_counsellor_id,
                  coalesce(nullif(tp.display_name,''),split_part(tu.email,'@',1)) AS assigned_counsellor_name
             FROM workspace_agency_follow_up_tasks t LEFT JOIN users tu ON tu.id=t.assigned_counsellor_id LEFT JOIN student_profiles tp ON tp.user_id=tu.id
            WHERE t.workspace_id=l.workspace_id AND t.lead_id=l.id ORDER BY t.completed_at NULLS FIRST,t.due_at NULLS LAST,t.created_at DESC LIMIT 15
         ) open_task),'[]'::json) AS follow_up_tasks
    FROM workspace_agency_leads l LEFT JOIN users u ON u.id=l.assigned_counsellor_id LEFT JOIN student_profiles p ON p.user_id=u.id`;

async function findLead(runner: Queryable, workspaceId: string, leadId: string) {
  const result = await runner.query(`${leadProjection} WHERE l.workspace_id=$1 AND l.id=$2`, [workspaceId, leadId]);
  return result.rows[0] ?? null;
}

async function ensureLeadVisible(runner: Queryable, access: Access, userId: string, leadId: string, lock = false) {
  requireLeadAccess(access);
  const result = await runner.query(
    `SELECT id,assigned_counsellor_id,contact_permission FROM workspace_agency_leads
      WHERE workspace_id=$1 AND id=$2 ${lock ? 'FOR UPDATE' : ''}`,
    [access.workspaceId, leadId],
  );
  const lead = result.rows[0];
  if (!lead || (access.role === 'counsellor' && lead.assigned_counsellor_id !== userId)) throw notFound('Agency lead not found.');
  return lead;
}

async function reportData(workspaceId: string, role: WorkspaceRole, userId: string) {
  const scoped = role === 'counsellor';
  const manager = ['owner','admin','manager'].includes(role);
  const filter = scoped ? ' AND l.assigned_counsellor_id=$2' : '';
  const values = scoped ? [workspaceId, userId] : [workspaceId];
  const [metrics, byStage, workload] = await Promise.all([
    pool.query(
      `SELECT count(*)::int AS total_leads,
              count(*) FILTER (WHERE stage NOT IN ('converted','lost'))::int AS active_leads,
              count(*) FILTER (WHERE assigned_counsellor_id IS NULL AND stage NOT IN ('converted','lost'))::int AS unassigned_active_leads
         FROM workspace_agency_leads l WHERE workspace_id=$1${filter}`,
      values,
    ),
    pool.query(
      `SELECT stage,count(*)::int AS lead_count FROM workspace_agency_leads l WHERE workspace_id=$1${filter} GROUP BY stage ORDER BY stage`,
      values,
    ),
    !manager ? Promise.resolve({ rows: [] }) : pool.query(
      `SELECT coalesce(nullif(p.display_name,''),split_part(u.email,'@',1)) AS counsellor_name,
              m.user_id AS counsellor_user_id,
              count(DISTINCT l.id)::int AS assigned_leads,
              count(DISTINCT t.id) FILTER (WHERE t.completed_at IS NULL)::int AS open_follow_ups,
              count(DISTINCT t.id) FILTER (WHERE t.completed_at IS NULL AND t.due_at<now())::int AS overdue_follow_ups
         FROM workspace_memberships m JOIN users u ON u.id=m.user_id LEFT JOIN student_profiles p ON p.user_id=u.id
         LEFT JOIN workspace_agency_leads l ON l.workspace_id=m.workspace_id AND l.assigned_counsellor_id=m.user_id
         LEFT JOIN workspace_agency_follow_up_tasks t ON t.workspace_id=l.workspace_id AND t.lead_id=l.id AND t.assigned_counsellor_id=m.user_id
        WHERE m.workspace_id=$1 AND m.role='counsellor' AND m.status='active'
        GROUP BY m.user_id,u.email,p.display_name ORDER BY counsellor_name`,
      [workspaceId],
    ),
  ]);
  const taskScope = scoped ? ' AND l.assigned_counsellor_id=$2' : '';
  const taskValues = scoped ? [workspaceId, userId] : [workspaceId];
  const taskMetrics = await pool.query(
    `SELECT count(*) FILTER (WHERE t.completed_at IS NULL AND t.due_at<now())::int AS overdue_follow_ups,
            count(*) FILTER (WHERE t.completed_at IS NULL AND t.due_at>=now() AND t.due_at<now()+interval '7 days')::int AS follow_ups_due_7_days,
            count(*) FILTER (WHERE t.completed_at>=now()-interval '30 days')::int AS completed_follow_ups_30_days
       FROM workspace_agency_follow_up_tasks t JOIN workspace_agency_leads l ON l.workspace_id=t.workspace_id AND l.id=t.lead_id
      WHERE t.workspace_id=$1${taskScope}`,
    taskValues,
  );
  const stageCounts = Object.fromEntries(stages.map(stage => [stage, 0]));
  for (const row of byStage.rows) stageCounts[row.stage] = row.lead_count;
  return {
    metrics: { ...metrics.rows[0], ...taskMetrics.rows[0] },
    stages: stageCounts,
    counsellorWorkload: manager ? workload.rows : undefined,
    definitions: {
      converted: 'A workspace-entered pipeline stage; it does not confirm account creation, enrolment, revenue, or an external outcome.',
      contactPermission: 'Agency-entered contact preference; ProofPath does not validate its legal basis or send messages.',
      reportScope: scoped ? 'Assigned leads only.' : 'This workspace only; counts are operational and do not predict admissions or revenue.',
    },
    generatedAt: new Date().toISOString(),
  };
}

router.get('/:workspaceId/agency/crm/leads', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await workspaceAccess(workspaceId, req.user!.id);
  requireAgency(access);
  requireLeadAccess(access);
  const filters = z.object({ stage: z.enum(stages).optional(), q: z.string().trim().max(120).optional(), assignedTo: z.string().uuid().optional() }).safeParse(req.query);
  if (!filters.success) throw badRequest('Lead filters are invalid.');
  const clauses = ['l.workspace_id=$1'];
  const values: unknown[] = [workspaceId];
  if (access.role === 'counsellor') { values.push(req.user!.id); clauses.push(`l.assigned_counsellor_id=$${values.length}`); }
  if (filters.data.stage) { values.push(filters.data.stage); clauses.push(`l.stage=$${values.length}`); }
  if (filters.data.q) { values.push(`%${filters.data.q}%`); clauses.push(`(l.contact_name ILIKE $${values.length} OR coalesce(l.contact_email,'') ILIKE $${values.length} OR coalesce(l.organization_name,'') ILIKE $${values.length} OR coalesce(l.interest_area,'') ILIKE $${values.length})`); }
  if (filters.data.assignedTo && ['owner','manager'].includes(access.role)) { values.push(filters.data.assignedTo); clauses.push(`l.assigned_counsellor_id=$${values.length}`); }
  const leads = await pool.query(
    `${leadProjection} WHERE ${clauses.join(' AND ')} ORDER BY CASE l.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,l.updated_at DESC LIMIT 100`,
    values,
  );
  let counsellors: Array<{ user_id: string; display_name: string }> = [];
  if (['owner','admin','manager'].includes(access.role)) {
    const result = await pool.query(
      `SELECT m.user_id,coalesce(nullif(p.display_name,''),split_part(u.email,'@',1)) AS display_name
         FROM workspace_memberships m JOIN users u ON u.id=m.user_id LEFT JOIN student_profiles p ON p.user_id=u.id
        WHERE m.workspace_id=$1 AND m.role='counsellor' AND m.status='active' ORDER BY display_name`,
      [workspaceId],
    );
    counsellors = result.rows;
  }
  res.json({ leads: leads.rows, counsellors, limit: 100, outboundMessagingEnabled: false });
}));

router.get('/:workspaceId/agency/crm/report', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await workspaceAccess(workspaceId, req.user!.id);
  requireAgency(access);
  if (!['owner','admin','manager','counsellor','staff','analyst'].includes(access.role)) throw forbidden('This workspace role cannot access CRM reports.');
  res.json(await reportData(workspaceId, access.role, req.user!.id));
}));

router.get('/:workspaceId/agency/crm/report.csv', asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const access = await workspaceAccess(workspaceId, req.user!.id);
  requireAgency(access);
  requireManager(access);
  const report = await reportData(workspaceId, access.role, req.user!.id);
  const lines = ['metric,value', ...Object.entries(report.metrics).map(([key,value]) => `${key},${value ?? 0}`), ...Object.entries(report.stages).map(([key,value]) => `stage_${key},${value}`)];
  res.setHeader('content-type','text/csv; charset=utf-8');
  res.setHeader('content-disposition','attachment; filename="agency-crm-summary.csv"');
  res.setHeader('cache-control','private, no-store');
  res.send(`${lines.join('\r\n')}\r\n`);
}));

router.post('/:workspaceId/agency/crm/leads', writeLimit, requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const parsed = z.object({
    contactName: z.string().trim().min(2).max(160), contactEmail: z.union([z.string().trim().email().max(254),z.literal(''),z.null()]).optional(),
    organizationName: z.string().trim().max(160).nullable().optional(), source: z.enum(leadSources).default('manual'),
    contactPermission: z.enum(contactPermissions).default('unconfirmed'), interestCountry: z.preprocess(value => typeof value==='string'&&value?value.toUpperCase():value,z.string().regex(/^[A-Z]{2}$/).nullable().optional()),
    interestArea: z.string().trim().max(160).nullable().optional(), assignedCounsellorId: z.string().uuid().nullable().optional(),
  }).strict().safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a lead name and valid optional contact and interest details.');
  try {
    const id = await inWorkspaceTransaction(workspaceId, req.user!.id, async (client, access) => {
      requireLeadAccess(access);
      const input = parsed.data;
      if (access.role === 'counsellor' && input.assignedCounsellorId && input.assignedCounsellorId !== req.user!.id) throw forbidden('Counsellors can only assign a new lead to themselves.');
      const assignedTo = access.role === 'counsellor' ? req.user!.id : input.assignedCounsellorId ?? null;
      await validateCounsellor(client, workspaceId, assignedTo);
      const result = await client.query(
        `INSERT INTO workspace_agency_leads(workspace_id,contact_name,contact_email,organization_name,source,contact_permission,interest_country,interest_area,assigned_counsellor_id,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [workspaceId,input.contactName,input.contactEmail?input.contactEmail.toLowerCase():null,input.organizationName||null,input.source,input.contactPermission,input.interestCountry??null,input.interestArea||null,assignedTo,req.user!.id],
      );
      const leadId = result.rows[0].id as string;
      await recordLeadActivity(client,workspaceId,leadId,req.user!.id,'system','Lead added to this agency workspace.');
      await recordWorkspaceEvent(client,workspaceId,req.user!.id,'agency.crm.lead_created','agency_crm_lead',leadId,{source:input.source,assigned:assignedTo!==null});
      return leadId;
    });
    const lead = await findLead(pool,workspaceId,id);
    res.status(201).json({ lead, outboundMessageSent: false });
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw Object.assign(new Error('A lead with that email already exists in this workspace.'),{status:409});
    throw error;
  }
}));

router.patch('/:workspaceId/agency/crm/leads/:leadId', writeLimit, requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const leadId = requireUuid(req.params.leadId);
  const parsed = z.object({ stage: z.enum(stages).optional(), priority: z.enum(priorities).optional(), contactPermission: z.enum(contactPermissions).optional(), assignedCounsellorId: z.string().uuid().nullable().optional() }).strict().safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data??{}).length===0) throw badRequest('Choose at least one valid lead update.');
  await inWorkspaceTransaction(workspaceId,req.user!.id,async(client,access)=>{
    requireLeadAccess(access);
    const current = await ensureLeadVisible(client,access,req.user!.id,leadId,true);
    if (access.role==='counsellor'&&parsed.data.assignedCounsellorId!==undefined) throw forbidden('Counsellors cannot reassign leads.');
    const assignedTo = parsed.data.assignedCounsellorId===undefined?current.assigned_counsellor_id:parsed.data.assignedCounsellorId;
    await validateCounsellor(client,workspaceId,assignedTo);
    const updated = await client.query(
      `UPDATE workspace_agency_leads SET stage=coalesce($1,stage),priority=coalesce($2,priority),contact_permission=coalesce($3,contact_permission),assigned_counsellor_id=$4,updated_at=now()
        WHERE workspace_id=$5 AND id=$6 RETURNING stage,priority,contact_permission,assigned_counsellor_id`,
      [parsed.data.stage??null,parsed.data.priority??null,parsed.data.contactPermission??null,assignedTo,workspaceId,leadId],
    );
    if (updated.rows[0].stage!==current.stage) await recordLeadActivity(client,workspaceId,leadId,req.user!.id,'stage_change',`Pipeline stage changed from ${current.stage} to ${updated.rows[0].stage}.`);
    if (updated.rows[0].assigned_counsellor_id!==current.assigned_counsellor_id) await recordLeadActivity(client,workspaceId,leadId,req.user!.id,'assignment',updated.rows[0].assigned_counsellor_id?'Lead assigned to a workspace counsellor.':'Counsellor assignment cleared.');
    if (updated.rows[0].contact_permission!==current.contact_permission) await recordLeadActivity(client,workspaceId,leadId,req.user!.id,'system',`Agency-recorded contact preference changed to ${updated.rows[0].contact_permission}.`);
    await recordWorkspaceEvent(client,workspaceId,req.user!.id,'agency.crm.lead_updated','agency_crm_lead',leadId,{changed:Object.keys(parsed.data)});
  });
  res.json({ lead: await findLead(pool,workspaceId,leadId), outboundMessageSent: false });
}));

router.post('/:workspaceId/agency/crm/leads/:leadId/activities', writeLimit, requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const leadId = requireUuid(req.params.leadId);
  const parsed = z.object({ type: z.enum(['note','call','meeting','email']), content: z.string().trim().min(1).max(4000) }).strict().safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a valid activity type and note.');
  const activity = await inWorkspaceTransaction(workspaceId,req.user!.id,async(client,access)=>{
    const lead = await ensureLeadVisible(client,access,req.user!.id,leadId,true);
    if (['call','meeting','email'].includes(parsed.data.type) && lead.contact_permission!=='requested_contact') throw badRequest('Record call, meeting, or email activity only when the agency has recorded a contact request.');
    const result = await client.query(
      'INSERT INTO workspace_agency_lead_activities(workspace_id,lead_id,actor_id,activity_type,content) VALUES($1,$2,$3,$4,$5) RETURNING id,activity_type,content,created_at',
      [workspaceId,leadId,req.user!.id,parsed.data.type,parsed.data.content],
    );
    await recordWorkspaceEvent(client,workspaceId,req.user!.id,'agency.crm.activity_added','agency_crm_lead',leadId,{type:parsed.data.type});
    return result.rows[0];
  });
  res.status(201).json({ activity, outboundMessageSent: false });
}));

router.post('/:workspaceId/agency/crm/leads/:leadId/tasks', writeLimit, requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const leadId = requireUuid(req.params.leadId);
  const parsed = z.object({ title: z.string().trim().min(2).max(180), dueAt: z.string().datetime().nullable().optional(), assignedCounsellorId: z.string().uuid().nullable().optional() }).strict().safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a task title, an optional valid due date, and an active counsellor.');
  const task = await inWorkspaceTransaction(workspaceId,req.user!.id,async(client,access)=>{
    await ensureLeadVisible(client,access,req.user!.id,leadId,true);
    if (access.role==='counsellor'&&parsed.data.assignedCounsellorId&&parsed.data.assignedCounsellorId!==req.user!.id) throw forbidden('Counsellors can assign follow-ups only to themselves.');
    const assignedTo = access.role==='counsellor'?req.user!.id:parsed.data.assignedCounsellorId??null;
    await validateCounsellor(client,workspaceId,assignedTo);
    const result=await client.query(
      `INSERT INTO workspace_agency_follow_up_tasks(workspace_id,lead_id,assigned_counsellor_id,created_by,title,due_at)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING id,title,due_at,completed_at,assigned_counsellor_id,created_at`,
      [workspaceId,leadId,assignedTo,req.user!.id,parsed.data.title,parsed.data.dueAt??null],
    );
    await recordLeadActivity(client,workspaceId,leadId,req.user!.id,'system','A follow-up task was added.');
    await recordWorkspaceEvent(client,workspaceId,req.user!.id,'agency.crm.follow_up_created','agency_crm_task',result.rows[0].id,{leadId,dueAt:result.rows[0].due_at});
    return result.rows[0];
  });
  res.status(201).json({ task });
}));

router.patch('/:workspaceId/agency/crm/tasks/:taskId', writeLimit, requireCsrf, asyncRoute(async (req, res) => {
  const workspaceId = requireUuid(req.params.workspaceId);
  const taskId = requireUuid(req.params.taskId);
  const parsed = z.object({ completed: z.boolean() }).strict().safeParse(req.body);
  if (!parsed.success) throw badRequest('Choose whether this follow-up is complete.');
  const task = await inWorkspaceTransaction(workspaceId,req.user!.id,async(client,access)=>{
    requireLeadAccess(access);
    const result=await client.query(
      `SELECT t.id,t.lead_id,t.completed_at,t.assigned_counsellor_id,l.assigned_counsellor_id AS lead_assignee
         FROM workspace_agency_follow_up_tasks t JOIN workspace_agency_leads l ON l.workspace_id=t.workspace_id AND l.id=t.lead_id
        WHERE t.workspace_id=$1 AND t.id=$2 FOR UPDATE OF t,l`,
      [workspaceId,taskId],
    );
    const current=result.rows[0];
    if (!current||(access.role==='counsellor'&&(current.lead_assignee!==req.user!.id||(current.assigned_counsellor_id&&current.assigned_counsellor_id!==req.user!.id)))) throw notFound('Follow-up task not found.');
    const updated=await client.query(
      `UPDATE workspace_agency_follow_up_tasks SET completed_at=CASE WHEN $1 THEN coalesce(completed_at,now()) ELSE NULL END,updated_at=now()
        WHERE workspace_id=$2 AND id=$3 RETURNING id,lead_id,title,due_at,completed_at,assigned_counsellor_id`,
      [parsed.data.completed,workspaceId,taskId],
    );
    await recordLeadActivity(client,workspaceId,current.lead_id,req.user!.id,'system',parsed.data.completed?'A follow-up task was completed.':'A follow-up task was reopened.');
    await recordWorkspaceEvent(client,workspaceId,req.user!.id,'agency.crm.follow_up_updated','agency_crm_task',taskId,{completed:parsed.data.completed});
    return updated.rows[0];
  });
  res.json({ task });
}));

export default router;
