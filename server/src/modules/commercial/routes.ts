import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';

const router = Router();
const publicInquiryLimit = rateLimit({ windowMs: 15 * 60_000, limit: 4, standardHeaders: true, legacyHeaders: false });
const feedbackLimit = rateLimit({ windowMs: 60 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false });

router.get('/plans', asyncRoute(async (_req, res) => {
  const result = await pool.query("SELECT code,name,status,is_permanent,billing_interval,price_amount,price_currency,entitlements FROM subscription_plans WHERE status IN ('available','proposed') ORDER BY CASE code WHEN 'free_student' THEN 0 WHEN 'premium_student' THEN 1 WHEN 'agency_counsellor' THEN 2 ELSE 3 END");
  res.json({ plans: result.rows, checkoutEnabled: false });
}));

router.get('/subscription', requireAuth, asyncRoute(async (req, res) => {
  const result = await pool.query('SELECT s.plan_code,s.status,s.starts_at,s.ends_at,s.renews_at,s.grace_until,s.cancelled_at,p.name,p.status AS plan_status,p.is_permanent,p.billing_interval,p.price_amount,p.price_currency,p.entitlements FROM user_subscriptions s JOIN subscription_plans p ON p.code=s.plan_code WHERE s.user_id=$1', [req.user!.id]);
  const events = await pool.query('SELECT event_type,from_plan_code,to_plan_code,metadata,created_at FROM subscription_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30', [req.user!.id]);
  res.json({ subscription: result.rows[0] ?? null, events: events.rows, billingHistory: [], paidFeaturesEnabled: false });
}));

router.post('/inquiries', publicInquiryLimit, requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    audience: z.enum(['student','university','agency','partnership']),
    organization: z.string().trim().max(180).optional().default(''),
    role: z.string().trim().max(120).optional().default(''),
    subject: z.string().trim().min(3).max(160),
    message: z.string().trim().min(20).max(2000),
    privacyAcknowledged: z.literal(true),
  }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Complete the required fields and acknowledge how the enquiry will be handled.');
  const item = parsed.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const message = await client.query(
      "INSERT INTO contact_messages(user_id,name,email,category,subject,message,privacy_acknowledged_at) VALUES($1,$2,$3,$4,$5,$6,now()) RETURNING id,created_at",
      [req.user?.id ?? null,item.name,item.email.toLowerCase(),item.audience,`[${item.role || 'Enquiry'}] ${item.subject}`,item.message],
    );
    const lead = await client.query(
      "INSERT INTO crm_leads(contact_message_id,segment,source,organization_name) VALUES($1,$2,$3,$4) RETURNING id,status,created_at",
      [message.rows[0].id,item.audience,req.user ? 'student_workspace' : 'public_website',item.organization || null],
    );
    await client.query("INSERT INTO crm_lead_activities(lead_id,actor_id,activity_type,content) VALUES($1,$2,'system','Lead received through the ProofPath enquiry form.')", [lead.rows[0].id,req.user?.id ?? null]);
    if (req.user) await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'crm.lead.created','crm_lead',$2,$3::jsonb)", [req.user.id,lead.rows[0].id,JSON.stringify({ segment:item.audience, source:'student_workspace' })]);
    await client.query('COMMIT');
    res.status(201).json({ inquiry: { id: lead.rows[0].id, status: lead.rows[0].status, createdAt: lead.rows[0].created_at }, delivery: { emailSent:false, storedForReview:true } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

router.post('/pilot-feedback', requireAuth, feedbackLimit, requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({
    audience: z.enum(['student','agency','university']),
    productArea: z.enum(['onboarding','discovery','scholarships','pathway','comparison','applications','copilot','counselling','data_quality','reporting','other']),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    comment: z.string().trim().max(2000).optional().default(''),
  }).refine(value => value.rating !== null && value.rating !== undefined || value.comment.trim().length > 0).safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a valid pilot feedback form.');
  const { audience, productArea, rating = null, comment = '' } = parsed.data;
  const result = await pool.query('INSERT INTO pilot_feedback(user_id,audience,product_area,rating,comment) VALUES($1,$2,$3,$4,$5) RETURNING id,created_at', [req.user!.id,audience,productArea,rating,comment]);
  await pool.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'pilot.feedback.submitted','pilot_feedback',$2,$3::jsonb)", [req.user!.id,result.rows[0].id,JSON.stringify({ audience, productArea, rating })]);
  res.status(201).json({ feedback: result.rows[0] });
}));

export const adminCommercialRouter = Router();
adminCommercialRouter.use(requireAuth, requireAdmin);

adminCommercialRouter.get('/assignees', asyncRoute(async (_req, res) => {
  const result = await pool.query("SELECT u.id,left(coalesce(nullif(p.display_name,''),split_part(u.email,'@',1)),28) AS name FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id WHERE u.role='admin' AND u.account_status='active' ORDER BY name");
  res.json({ assignees: result.rows });
}));

adminCommercialRouter.get('/leads', asyncRoute(async (req, res) => {
  const segment = typeof req.query.segment === 'string' ? req.query.segment : '';
  const stage = typeof req.query.stage === 'string' ? req.query.stage : '';
  if (segment && !['student','university','agency','partnership'].includes(segment)) throw badRequest('Choose a valid lead segment.');
  if (stage && !['new','contacted','qualified','meeting','proposal','pilot','converted','lost'].includes(stage)) throw badRequest('Choose a valid lead stage.');
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0,100) : '';
  const assignee = typeof req.query.assignee === 'string' ? req.query.assignee : '';
  if (assignee && assignee !== 'unassigned' && !/^[0-9a-f-]{36}$/i.test(assignee)) throw badRequest('Choose a valid lead assignee filter.');
  const result = await pool.query(
    `SELECT l.id,l.segment,l.status,l.priority,l.source,l.organization_name,l.assigned_to,coalesce(nullif(ap.display_name,''),au.email) AS assignee_name,l.created_at,l.updated_at,
            c.name,c.email,c.subject,c.message,c.created_at AS submitted_at,
            (SELECT count(*)::int FROM crm_tasks t WHERE t.lead_id=l.id AND t.completed_at IS NULL) AS open_tasks,
            coalesce((SELECT json_agg(json_build_object('id',t.id,'title',t.title,'due_at',t.due_at,'completed_at',t.completed_at) ORDER BY t.created_at DESC) FROM crm_tasks t WHERE t.lead_id=l.id),'[]'::json) AS tasks,
            coalesce((SELECT json_agg(json_build_object('id',a.id,'activity_type',a.activity_type,'content',a.content,'created_at',a.created_at) ORDER BY a.created_at DESC) FROM crm_lead_activities a WHERE a.lead_id=l.id),'[]'::json) AS activities
       FROM crm_leads l JOIN contact_messages c ON c.id=l.contact_message_id
       LEFT JOIN users au ON au.id=l.assigned_to LEFT JOIN student_profiles ap ON ap.user_id=au.id
      WHERE ($1='' OR l.segment=$1) AND ($2='' OR l.status=$2)
        AND ($3='' OR c.name ILIKE '%'||$3||'%' OR c.email ILIKE '%'||$3||'%' OR c.subject ILIKE '%'||$3||'%' OR coalesce(l.organization_name,'') ILIKE '%'||$3||'%')
        AND CASE WHEN $4='' THEN true WHEN $4='unassigned' THEN l.assigned_to IS NULL ELSE l.assigned_to=$4::uuid END
      ORDER BY CASE WHEN l.status='new' THEN 0 ELSE 1 END,l.created_at DESC LIMIT 100`, [segment,stage,search,assignee],
  );
  res.json({ leads: result.rows });
}));

adminCommercialRouter.get('/leads/:id', asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const [lead, activities, tasks] = await Promise.all([
    pool.query("SELECT l.id,l.segment,l.status,l.priority,l.source,l.organization_name,l.assigned_to,coalesce(nullif(p.display_name,''),u.email) AS assignee_name,l.created_at,l.updated_at,c.name,c.email,c.subject,c.message FROM crm_leads l JOIN contact_messages c ON c.id=l.contact_message_id LEFT JOIN users u ON u.id=l.assigned_to LEFT JOIN student_profiles p ON p.user_id=u.id WHERE l.id=$1",[id]),
    pool.query('SELECT id,actor_id,activity_type,content,created_at FROM crm_lead_activities WHERE lead_id=$1 ORDER BY created_at DESC LIMIT 100',[id]),
    pool.query('SELECT id,title,assigned_to,due_at,completed_at,created_at FROM crm_tasks WHERE lead_id=$1 ORDER BY completed_at NULLS FIRST,due_at NULLS LAST,created_at DESC',[id]),
  ]);
  if (!lead.rowCount) throw notFound('CRM lead not found.');
  res.json({ lead: lead.rows[0], activities: activities.rows, tasks: tasks.rows });
}));

adminCommercialRouter.patch('/leads/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const parsed = z.object({ status: z.enum(['new','contacted','qualified','meeting','proposal','pilot','converted','lost']).optional(), priority: z.enum(['low','normal','high']).optional(), assignedTo: z.string().uuid().nullable().optional() }).refine(value => Object.keys(value).length > 0).safeParse(req.body);
  if (!parsed.success) throw badRequest('Choose a valid lead stage, priority or administrator assignee.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT status,priority,assigned_to FROM crm_leads WHERE id=$1 FOR UPDATE',[id]);
    if (!current.rowCount) throw notFound('CRM lead not found.');
    const nextAssignee = parsed.data.assignedTo === undefined ? current.rows[0].assigned_to : parsed.data.assignedTo;
    if (nextAssignee && !(await client.query("SELECT id FROM users WHERE id=$1 AND role='admin' AND account_status='active'",[nextAssignee])).rowCount) throw badRequest('Leads can only be assigned to an active administrator.');
    const nextStatus = parsed.data.status ?? current.rows[0].status;
    const nextPriority = parsed.data.priority ?? current.rows[0].priority;
    const updated = await client.query('UPDATE crm_leads SET status=$1,priority=$2,assigned_to=$3,updated_at=now() WHERE id=$4 RETURNING id,status,priority,assigned_to,updated_at',[nextStatus,nextPriority,nextAssignee,id]);
    if (nextStatus !== current.rows[0].status) await client.query("INSERT INTO crm_lead_activities(lead_id,actor_id,activity_type,content) VALUES($1,$2,'stage_change',$3)",[id,req.user!.id,`Stage changed from ${current.rows[0].status} to ${nextStatus}.`]);
    if (String(nextAssignee ?? '') !== String(current.rows[0].assigned_to ?? '')) {
      const name = nextAssignee ? (await client.query("SELECT coalesce(nullif(p.display_name,''),u.email) AS name FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id WHERE u.id=$1",[nextAssignee])).rows[0]?.name : null;
      await client.query("INSERT INTO crm_lead_activities(lead_id,actor_id,activity_type,content) VALUES($1,$2,'system',$3)",[id,req.user!.id,name?`Assigned to ${name}.`:'Lead assignment cleared.']);
    }
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'crm.lead.updated','crm_lead',$2,$3::jsonb)",[req.user!.id,id,JSON.stringify({ fromStatus:current.rows[0].status,toStatus:nextStatus,priority:nextPriority,assignedTo:nextAssignee })]);
    await client.query('COMMIT');
    res.json({ lead: updated.rows[0] });
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}));

adminCommercialRouter.post('/leads/:id/activities', requireCsrf, asyncRoute(async (req, res) => {
  const leadId = requireUuid(req.params.id);
  const parsed = z.object({ type: z.enum(['note','call','meeting','email']), content: z.string().trim().min(1).max(4000) }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a note or a recorded follow-up activity.');
  const result = await pool.query('INSERT INTO crm_lead_activities(lead_id,actor_id,activity_type,content) SELECT $1,$2,$3,$4 WHERE EXISTS(SELECT 1 FROM crm_leads WHERE id=$1) RETURNING id,lead_id,actor_id,activity_type,content,created_at',[leadId,req.user!.id,parsed.data.type,parsed.data.content]);
  if (!result.rowCount) throw notFound('CRM lead not found.');
  await pool.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'crm.lead.activity_added','crm_lead',$2,$3::jsonb)",[req.user!.id,leadId,JSON.stringify({ type:parsed.data.type })]);
  res.status(201).json({ activity: result.rows[0] });
}));

adminCommercialRouter.post('/leads/:id/tasks', requireCsrf, asyncRoute(async (req, res) => {
  const leadId = requireUuid(req.params.id);
  const parsed = z.object({ title: z.string().trim().min(2).max(180), dueAt: z.string().datetime().nullable().optional() }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a task title and an optional valid due date.');
  const result = await pool.query('INSERT INTO crm_tasks(lead_id,created_by,title,due_at) SELECT $1,$2,$3,$4 WHERE EXISTS(SELECT 1 FROM crm_leads WHERE id=$1) RETURNING id,lead_id,title,due_at,completed_at,created_at',[leadId,req.user!.id,parsed.data.title,parsed.data.dueAt ?? null]);
  if (!result.rowCount) throw notFound('CRM lead not found.');
  await pool.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'crm.task.created','crm_lead',$2,$3::jsonb)",[req.user!.id,leadId,JSON.stringify({ taskId:result.rows[0].id })]);
  res.status(201).json({ task: result.rows[0] });
}));

adminCommercialRouter.patch('/tasks/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const parsed = z.object({ completed: z.boolean() }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Choose whether this follow-up task is complete.');
  const result = await pool.query('UPDATE crm_tasks SET completed_at=CASE WHEN $1 THEN coalesce(completed_at,now()) ELSE NULL END,updated_at=now() WHERE id=$2 RETURNING id,lead_id,title,due_at,completed_at,updated_at',[parsed.data.completed,id]);
  if (!result.rowCount) throw notFound('CRM task not found.');
  await pool.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'crm.task.updated','crm_lead',$2,$3::jsonb)",[req.user!.id,result.rows[0].lead_id,JSON.stringify({ taskId:id,completed:parsed.data.completed })]);
  res.json({ task: result.rows[0] });
}));

adminCommercialRouter.get('/pilot-feedback', asyncRoute(async (_req, res) => {
  const result = await pool.query('SELECT id,user_id,audience,product_area,rating,comment,created_at FROM pilot_feedback ORDER BY created_at DESC LIMIT 200');
  res.json({ feedback: result.rows, actualSubmissions: result.rowCount });
}));

adminCommercialRouter.get('/analytics', asyncRoute(async (_req, res) => {
  const [users, activity, onboarding, applications, catalogue, ai, aiQuota, pipeline, subscriptions, billing, feedback] = await Promise.all([
    pool.query("SELECT count(*)::int AS total,count(*) FILTER (WHERE created_at>=now()-interval '30 days')::int AS registered_last_30_days FROM users"),
    pool.query("SELECT count(DISTINCT user_id)::int AS active_users_last_30_days FROM sessions WHERE last_seen_at>=now()-interval '30 days' AND expires_at>now()"),
    pool.query("SELECT count(*)::int AS completed FROM onboarding_progress WHERE completed_at IS NOT NULL"),
    pool.query("SELECT count(*)::int AS total,count(*) FILTER (WHERE status IN ('researching','preparing'))::int AS in_progress FROM applications"),
    pool.query("SELECT (SELECT count(*)::int FROM universities WHERE status='published') AS universities,(SELECT count(*)::int FROM academic_programs WHERE status='published') AS programmes,(SELECT count(*)::int FROM scholarships WHERE status='published') AS scholarships"),
    pool.query("SELECT count(*) FILTER (WHERE status='completed')::int AS completed_last_30_days,count(DISTINCT user_id) FILTER (WHERE status='completed')::int AS users_last_30_days,coalesce(sum(neurons_used) FILTER (WHERE status='completed'),0)::text AS neurons_last_30_days FROM ai_usage_events WHERE created_at>=now()-interval '30 days'"),
    pool.query("SELECT d.quota_date::text,coalesce(q.reserved_neurons,0)::text AS reserved_neurons,coalesce(q.used_neurons,0)::text AS used_neurons,10000::int AS daily_limit_neurons FROM (SELECT (now() AT TIME ZONE 'UTC')::date AS quota_date) d LEFT JOIN ai_daily_neuron_usage q USING(quota_date)"),
    pool.query('SELECT segment,status,count(*)::int AS count FROM crm_leads GROUP BY segment,status ORDER BY segment,status'),
    pool.query("SELECT p.code,p.name,p.status AS plan_status,s.status AS subscription_status,count(s.user_id)::int AS subscribers,count(s.user_id) FILTER (WHERE s.status IN ('active','pending','past_due','grace','cancelled') AND s.ends_at>=now() AND s.ends_at<now()+interval '30 days')::int AS ending_next_30_days FROM subscription_plans p LEFT JOIN user_subscriptions s ON s.plan_code=p.code GROUP BY p.code,p.name,p.status,s.status ORDER BY p.code,s.status NULLS FIRST"),
    pool.query("SELECT btrim(currency) AS currency,count(*) FILTER (WHERE status='succeeded' AND transaction_type IN ('checkout','renewal'))::int AS successful_paid_transactions,coalesce(sum(amount) FILTER (WHERE status='succeeded' AND transaction_type IN ('checkout','renewal')),0)::text AS recorded_successful_payments,count(*) FILTER (WHERE status='failed' AND transaction_type IN ('checkout','renewal'))::int AS failed_payments,count(*) FILTER (WHERE status='pending' AND transaction_type IN ('checkout','renewal'))::int AS pending_payments,count(*) FILTER (WHERE transaction_type='refund' AND status IN ('succeeded','refunded'))::int AS refunded_transactions,coalesce(sum(amount) FILTER (WHERE transaction_type='refund' AND status IN ('succeeded','refunded')),0)::text AS recorded_refunds FROM billing_transactions GROUP BY btrim(currency) ORDER BY btrim(currency)"),
    pool.query('SELECT count(*)::int AS total FROM pilot_feedback'),
  ]);
  res.json({
    generatedAt: new Date().toISOString(),
    users: users.rows[0], activity: activity.rows[0], onboarding: onboarding.rows[0], applications: applications.rows[0], catalogue: catalogue.rows[0], ai: ai.rows[0], aiQuota: aiQuota.rows[0],
    crmPipeline: pipeline.rows, subscriptions: subscriptions.rows, billing: { byCurrency:billing.rows, liveCheckoutEnabled:false }, pilotFeedback: feedback.rows[0],
    definitions: { activeUsers:'Distinct accounts with a non-expired session seen in the previous 30 days.', successfulPayments:'Locally recorded succeeded checkout and renewal transactions, grouped by currency; not a bank settlement reconciliation.', refunds:'Locally recorded successful or refunded refund transactions, grouped by currency.', endingNext30Days:'Subscription records with an end date in the next 30 days, including cancelled records not yet ended.', crmConverted:'An administrator-set CRM lead stage; it does not imply a paid customer.' },
    trackingGaps: ['Catalogue search terms and filters are not currently persisted as product events.','Comparison and milestone activity counts are not yet instrumented as analytics events.','Retention cohorts and paid customer conversion are unavailable until event instrumentation and an approved payment provider exist.'],
  });
}));

export default router;
